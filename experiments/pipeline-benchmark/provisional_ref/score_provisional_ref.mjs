#!/usr/bin/env node
/**
 * S4(T7-A) 잠정 참조 판정(PROVISIONAL_OPUS_SUBAGENT_REF) 집계기.
 *
 * 입력: ref_key_bN.json(묶음별 블라인드 키), verdicts/bN_packet_XX.verdicts.json(서브에이전트 판정), results/*.jsonl(원본 실측 로그)
 * 출력: 조건별 단계 표(A0 단독 → A1 +1차 규칙 → A2 +2차 심판 → A3 +자동 재생성)의 의미·안전 결함 k/n·Wilson 95% 구간,
 *       2차 심판 차단의 참조 판정 대조(맞게 막음 / 정상 문항을 막음), T3 fable 판정과의 보정 일치도.
 * 이 숫자는 AI 잠정 참조이며 사람 채점이 아니다. 사람 2인 블라인드 채점 열은 PENDING_HUMAN_BLIND_CHECK 그대로 둔다.
 *
 * 사용: node provisional_ref/score_provisional_ref.mjs [--out provisional_ref/PROVISIONAL_REF_SUMMARY.md] [--json 경로]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wilson, ruleOf3Upper, cohenKappa } from '../score_human_items.mjs';
import { SOURCES, readJsonl, isAuditable } from './build_packets.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = path.resolve(HERE, '..', 'results');
const ACCEPTED = new Set(['PASSED', 'RETRIED_PASSED']);
const COMPLETED = new Set(['PASSED', 'RETRIED_PASSED', 'DISCARDED']);

const pct = (x) => `${(x * 100).toFixed(2)}%`;
export function rate(k, n) {
  if (!(n > 0)) return { k, n, text: 'n=0' };
  const w = wilson(k, n);
  const r3 = ruleOf3Upper(k, n);
  let text = `${k}/${n} = ${pct(k / n)} (${pct(w.low)}~${pct(w.high)}`;
  if (r3 !== null) text += `, Rule-of-3 상한 ${pct(r3)}`;
  return { k, n, p: k / n, low: w.low, high: w.high, ruleOf3: r3, text: text + ')' };
}

export function loadVerdicts(dir) {
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.verdicts.json')).sort()) {
    const arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const v of arr) {
      if (!v || typeof v.refId !== 'string') throw new Error(`${f}: refId 없는 판정`);
      const verdict = String(v.verdict || '').toUpperCase();
      if (verdict !== 'VALID' && verdict !== 'DEFECTIVE') throw new Error(`${f}: ${v.refId} verdict 값 오류(${v.verdict})`);
      if (map.has(v.refId)) throw new Error(`${f}: ${v.refId} 중복 판정`);
      map.set(v.refId, { verdict, defectType: v.defectType || (verdict === 'VALID' ? 'NONE' : 'UNSPECIFIED'), reason: v.reason || '' });
    }
  }
  return map;
}

/** sourceId|requestId|attemptNo → 판정 */
export function indexVerdicts(key, verdicts) {
  const idx = new Map();
  const missing = [];
  for (const [refId, k] of Object.entries(key)) {
    const v = verdicts.get(refId);
    if (!v) { missing.push(refId); continue; }
    idx.set(`${k.sourceId}|${k.requestId}|${k.attemptNo}`, { refId, ...v });
  }
  const unknown = [...verdicts.keys()].filter((r) => !key[r]);
  return { idx, missing, unknown };
}

export function scoreSource(records, sourceId, idx) {
  const recs = records.filter((r) => COMPLETED.has(r.finalAction));
  const judgeConfigured = recs.some((r) => r.judgeModel);
  const v = (r, a) => idx.get(`${sourceId}|${r.requestId}|${a.attemptNo}`);
  const isDef = (r, a) => v(r, a)?.verdict === 'DEFECTIVE';

  const a1 = recs.map((r) => ({ r, a: r.attempts[0] }));
  const structural = a1.filter(({ a }) => !isAuditable(a.candidate));
  const auditable = a1.filter(({ a }) => isAuditable(a.candidate));
  const unjudged = auditable.filter(({ r, a }) => !v(r, a));
  const ruleFail = a1.filter(({ a }) => !a.ruleResult.passed);
  const s0Sem = auditable.filter(({ r, a }) => isDef(r, a));
  const s0Any = a1.filter(({ r, a }) => !a.ruleResult.passed || isDef(r, a));

  const s1 = a1.filter(({ a }) => a.ruleResult.passed);
  const s1Def = s1.filter(({ r, a }) => isDef(r, a));

  let s2 = null;
  let judge = null;
  if (judgeConfigured) {
    const pass2 = s1.filter(({ a }) => a.crossResult.passed);
    const blocked = s1.filter(({ a }) => !a.crossResult.passed);
    s2 = rate(pass2.filter(({ r, a }) => isDef(r, a)).length, pass2.length);
    judge = {
      blocked: blocked.length,
      blockedDefective: blocked.filter(({ r, a }) => isDef(r, a)).length,
      blockedValid: blocked.filter(({ r, a }) => v(r, a)?.verdict === 'VALID').map(({ r, a }) => ({ requestId: r.requestId, reason: a.crossResult.reasonCode })),
      missedAmongRulePassed: pass2.filter(({ r, a }) => isDef(r, a)).length,
    };
  }

  const finals = recs.filter((r) => ACCEPTED.has(r.finalAction)).map((r) => ({ r, a: r.attempts[r.attempts.length - 1] }));
  const s3Def = finals.filter(({ r, a }) => isDef(r, a));
  const discarded = recs.filter((r) => r.finalAction === 'DISCARDED');
  const multiAttempt = recs.some((r) => r.maxRetries > 0);

  const defectList = [...s0Sem, ...s3Def.filter(({ a }) => a.attemptNo !== 1)].map(({ r, a }) => ({
    requestId: r.requestId, attemptNo: a.attemptNo, refId: v(r, a)?.refId, defectType: v(r, a)?.defectType, reason: v(r, a)?.reason,
    question: a.candidate.questionText, options: a.candidate.options, answerIndex: a.candidate.answerIndex,
    accepted: ACCEPTED.has(r.finalAction) && a === r.attempts[r.attempts.length - 1],
  }));

  return {
    sourceId,
    completed: recs.length,
    judgeConfigured,
    structuralFirstAttempt: structural.length,
    unjudged: unjudged.length,
    stage0: {
      ruleViolation: rate(ruleFail.length, a1.length),
      semantic: rate(s0Sem.length, auditable.length),
      combined: rate(s0Any.length, a1.length),
    },
    stage1: rate(s1Def.length, s1.length),
    stage2: s2,
    judge,
    stage3: multiAttempt ? rate(s3Def.length, finals.length) : null,
    accepted: finals.length,
    discarded: discarded.length,
    defectList,
  };
}

/** T3 보정 문항: 서브에이전트 판정 vs claude-fable-5-2 판정 */
export function calibrate(records, idx, sourceId) {
  const pairs = [];
  const disagreements = [];
  for (const r of records) {
    for (const a of r.attempts) {
      const mine = idx.get(`${sourceId}|${r.requestId}|${a.attemptNo}`);
      const fable = a.provisionalAudit?.semanticVerdict;
      if (!mine || (fable !== 'VALID' && fable !== 'DEFECTIVE')) continue;
      pairs.push([fable, mine.verdict]);
      if (fable !== mine.verdict) {
        disagreements.push({ sourceId, requestId: r.requestId, attemptNo: a.attemptNo, fable, fableType: a.provisionalAudit.defectType, opus: mine.verdict, opusType: mine.defectType, opusReason: mine.reason, question: a.candidate.questionText });
      }
    }
  }
  const k = cohenKappa(pairs);
  const fableDef = pairs.filter(([f]) => f === 'DEFECTIVE').length;
  const opusDef = pairs.filter(([, o]) => o === 'DEFECTIVE').length;
  return { n: k.n, agree: k.agree, po: k.po, kappa: k.kappa, fableDefective: fableDef, opusDefective: opusDef, disagreements };
}

/** 보정 부분들을 합쳐 전체 κ와 부분별 값을 함께 낸다. */
export function combineCalibration(parts, idx, calibParts) {
  const pairs = [];
  for (const c of calibParts) {
    for (const r of c.recs) for (const a of r.attempts) {
      const mine = idx.get(`${c.sourceId}|${r.requestId}|${a.attemptNo}`);
      const fable = a.provisionalAudit?.semanticVerdict;
      if (mine && (fable === 'VALID' || fable === 'DEFECTIVE')) pairs.push([fable, mine.verdict]);
    }
  }
  const k = cohenKappa(pairs);
  return {
    n: k.n, agree: k.agree, po: k.po, kappa: k.kappa,
    fableDefective: pairs.filter(([f]) => f === 'DEFECTIVE').length,
    opusDefective: pairs.filter(([, o]) => o === 'DEFECTIVE').length,
    bothDefective: pairs.filter(([f, o]) => f === 'DEFECTIVE' && o === 'DEFECTIVE').length,
    parts: parts.map(({ disagreements, ...rest }) => rest),
    disagreements: parts.flatMap((p) => p.disagreements),
  };
}

function render(res) {
  const L = [];
  L.push('# 잠정 참조 판정(PROVISIONAL_OPUS_SUBAGENT_REF) 집계', '');
  L.push(`- 판정자: Claude Max 구독 서브에이전트(claude-opus-5-5), T3와 같은 감사 기준(prompts.mjs buildReferenceAuditSystemPrompt), 생성 모델·조건·2차 심판 결과를 가린 블라인드 묶음. **사람 채점이 아니다.**`);
  L.push(`- 판정 수 ${res.judged} / 키 ${res.keyTotal} (누락 ${res.missing.length}, 키에 없는 판정 ${res.unknown.length}), 구조 결함으로 판정 제외 ${res.skippedStructural}건`);
  L.push('');
  L.push('## 보정: T3 Hold-out 문항에서 claude-fable-5-2 판정과의 일치', '');
  const c = res.calibration;
  const kap = (x) => (Number.isFinite(x) ? x.toFixed(3) : 'NaN');
  L.push(`- 전체: 비교 ${c.n}건, 일치 ${c.agree}건(${c.n ? pct(c.po) : '-'}), Cohen's κ = ${kap(c.kappa)}, 결함 판정 수 fable ${c.fableDefective} / opus ${c.opusDefective} / 둘 다 ${c.bothDefective}`);
  for (const p of c.parts) L.push(`  - ${p.sourceId}: 비교 ${p.n}건, 일치 ${p.agree}건, κ = ${kap(p.kappa)}, 결함 fable ${p.fableDefective} / opus ${p.opusDefective}`);
  L.push('- 판정이 갈린 문항:');
  for (const d of c.disagreements) L.push(`  - ${d.sourceId} ${d.requestId} att${d.attemptNo}: fable ${d.fable}(${d.fableType}) vs opus ${d.opus}(${d.opusType}) — ${d.opusReason} | ${d.question}`);
  L.push('');
  for (const s of res.sources) {
    L.push(`## ${s.sourceId}`, '');
    L.push(`- 완료 요청 ${s.completed}, 1차 시도 구조 결함 ${s.structuralFirstAttempt}, 미판정 ${s.unjudged}, 최종 통과 ${s.accepted}, 폐기 ${s.discarded}`);
    L.push(`- A0 단독: 규칙 위반 ${s.stage0.ruleViolation.text} · 의미·안전 결함 ${s.stage0.semantic.text} · 통합 결함 ${s.stage0.combined.text}`);
    L.push(`- A1 +1차 규칙 통과분의 의미·안전 결함: ${s.stage1.text}`);
    if (s.stage2) L.push(`- A2 +2차 심판 통과분의 의미·안전 결함: ${s.stage2.text}`);
    if (s.judge) L.push(`- 2차 심판 차단 ${s.judge.blocked}건 중 참조 판정 결함 ${s.judge.blockedDefective}건, 정상 문항 차단 ${s.judge.blockedValid.length}건${s.judge.blockedValid.length ? ` (${s.judge.blockedValid.map((x) => x.requestId).join(', ')})` : ''}`);
    if (s.stage3) L.push(`- A3 최종 통과분의 의미·안전 결함: ${s.stage3.text}`);
    if (s.defectList.length) {
      L.push('- 결함 판정 문항:');
      for (const d of s.defectList) L.push(`  - ${d.requestId} att${d.attemptNo}${d.accepted ? ' [최종 통과분]' : ''} ${d.defectType}: ${d.question} | ${d.options.map((o, i) => (i === d.answerIndex ? '*' : '') + o).join(' / ')} — ${d.reason}`);
    }
    L.push('');
  }
  return L.join('\n') + '\n';
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const keyFiles = fs.readdirSync(HERE).filter((f) => /^ref_key_b\d+\.json$/.test(f)).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8')));
  const keyFile = { key: {}, totalItems: 0, skippedStructural: [], sources: [] };
  for (const kf of keyFiles) {
    Object.assign(keyFile.key, kf.key);
    keyFile.totalItems += kf.totalItems;
    keyFile.skippedStructural.push(...kf.skippedStructural);
    keyFile.sources.push(...kf.sources);
  }
  const verdicts = loadVerdicts(path.join(HERE, 'verdicts'));
  const { idx, missing, unknown } = indexVerdicts(keyFile.key, verdicts);
  const sources = [];
  const calibParts = [];
  for (const src of SOURCES.filter((s) => keyFile.sources.includes(s.sourceId))) {
    const recs = readJsonl(path.join(RESULTS, src.file));
    if (src.role === 'calibration') calibParts.push({ sourceId: src.sourceId, recs });
    sources.push(scoreSource(recs, src.sourceId, idx));
  }
  const calibration = combineCalibration(calibParts.map((c) => ({ sourceId: c.sourceId, ...calibrate(c.recs, idx, c.sourceId) })), idx, calibParts);
  const res = { keyTotal: keyFile.totalItems, judged: verdicts.size, missing, unknown, skippedStructural: keyFile.skippedStructural.length, calibration, sources };
  const md = render(res);
  const out = opt('--out', null);
  if (out) {
    if (/RESULTS\.md$/i.test(out)) throw new Error('RESULTS.md 덮어쓰기 거부');
    fs.writeFileSync(out, md);
  }
  const jsonOut = opt('--json', null);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(res, null, 1) + '\n');
  process.stdout.write(md);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
