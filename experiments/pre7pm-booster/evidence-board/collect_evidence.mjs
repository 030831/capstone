// 실패 증거 수집기 (읽기 전용). 사용: node collect_evidence.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..'); // capstone/
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

const SRC = {
  visual_pipeline: path.join(ROOT, 'experiments/visual-pipeline/results'),
  count_check: path.join(ROOT, 'experiments/count-check/results'),
  pipeline_benchmark: path.join(ROOT, 'experiments/pipeline-benchmark/results'),
  pipeline_benchmark_infra: path.join(ROOT, 'experiments/pipeline-benchmark'),
  thursday_marathon: path.join(ROOT, 'logs/thursday-marathon'),
};

// ---------- 유틸 ----------
const readText = (p) => fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
const readJson = (p) => JSON.parse(readText(p));
const readJsonl = (p) => readText(p).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const [h, ...b] = rows;
  return b.filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
}
const readCsv = (p) => parseCsv(readText(p));
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name);
    return e.isDirectory() ? (e.name === '__pycache__' ? [] : walk(f)) : [f];
  });
}
const trunc = (s, n = 600) => (typeof s === 'string' && s.length > n ? s.slice(0, n) + '…(생략)' : s);

const items = [];
let seq = 0;
function add(o) {
  const id = 'EVD-' + String(++seq).padStart(3, '0');
  const it = { id, linked_evidence: [], ...o };
  items.push(it);
  return it;
}
const link = (a, b) => {
  if (a === b) return;
  if (!a.linked_evidence.includes(b.id)) a.linked_evidence.push(b.id);
  if (!b.linked_evidence.includes(a.id)) b.linked_evidence.push(a.id);
};

// ---------- 1. 시각 파이프라인 ----------
const vpDir = SRC.visual_pipeline;
const vpSummary = {};
{
  const rowsFile = path.join(vpDir, 'ablation_rows.csv');
  const rows = readCsv(rowsFile);
  const abl = readJson(path.join(vpDir, 'ablation_summary.json'));
  const judgeScored = readJson(path.join(vpDir, 'independent_judge_scored.json'));
  const judgeSum = readJson(path.join(vpDir, 'independent_judge_summary.json'));
  const blindKey = readJson(path.join(vpDir, 'blind_key.json'));
  const blindQ = readJson(path.join(vpDir, 'blind_questions.json'));
  const judgeRaw = readJson(path.join(vpDir, 'independent_judge_raw.json'));
  vpSummary.rows = rows.length; vpSummary.judge = judgeSum; vpSummary.arms = Object.keys(abl);
  const T = (v) => v === 'True';
  const byFact = {};
  const blindByFactArm = {};
  for (const [no, k] of Object.entries(blindKey)) blindByFactArm[`${k.arm}|${k.fact}`] = { no, ...k };
  rows.forEach((r, i) => {
    const gate = T(r.gate_pass), judgeOk = r.judge_ok === '' ? true : T(r.judge_ok), vlmOk = T(r.vlm_ok), ocr = T(r.ocr_contaminated);
    const reasons = [];
    if (!gate) reasons.push(ocr ? 'OCR 글자 오염(구 게이트)' : '게이트 미통과');
    if (!judgeOk) reasons.push('독립 심판이 정답을 못 맞힘');
    if (!vlmOk) reasons.push('VLM 정답 불일치');
    if (!reasons.length) return;
    const bk = blindByFactArm[`${r.arm}|${r.fact}`];
    const jr = bk ? judgeRaw[bk.no] : null;
    const bq = bk ? blindQ[bk.no] : null;
    let cat, sev, act;
    if (!judgeOk || !vlmOk) { cat = 'visual_judge_mismatch'; sev = !judgeOk && gate ? 'critical' : 'high'; act = gate ? 'passed_incorrectly' : 'blocked'; }
    else { cat = 'visual_gate_block'; sev = 'medium'; act = 'blocked'; }
    const imgRel = r.file.replace(/\\/g, '/');
    const it = add({
      category: cat,
      source_file: rel(rowsFile),
      line_or_key: `행 ${i + 2} (fact=${r.fact}, arm=${r.arm})`,
      description: `[${r.fact} / ${r.arm}팔] ${reasons.join(', ')}`,
      raw_data: { ...r, judge_answer: jr, blind_no: bk?.no ?? null, blind_options: bq ?? null, blind_correct: bk?.correct ?? null, judge_scored_key: judgeScored[`${r.arm}|${r.fact}`] },
      severity: sev, gate_action: act,
      image_paths: [`experiments/visual-pipeline/${imgRel}`],
      image_note: '로컬에 원본 이미지가 없을 수 있음(ComfyUI PC 산출물). 경로만 기록.',
    });
    (byFact[r.fact] ||= []).push({ it, arm: r.arm, row: r });
  });
  // 같은 fact의 다른 팔과 연결 + 비교쌍
  const allByFact = {};
  rows.forEach((r) => (allByFact[r.fact] ||= {})[r.arm] = r);
  for (const [fact, list] of Object.entries(byFact)) {
    for (const x of list) {
      for (const y of list) link(x.it, y.it);
      const other = Object.entries(allByFact[fact]).filter(([a]) => a !== x.arm);
      const better = other.find(([, rr]) => T(rr.judge_ok) && T(rr.gate_pass)) || other[0];
      if (better) {
        x.it.pair = {
          label: `같은 문항(${fact}) 다른 팔 비교`,
          before: { title: `${x.arm}팔 (실패)`, image: x.it.image_paths[0], data: { arm: x.arm, gate_pass: x.row.gate_pass, judge_ok: x.row.judge_ok, clip_person_cos: x.row.clip_person_cos, ocr_chars: x.row.ocr_chars } },
          after: { title: `${better[0]}팔`, image: `experiments/visual-pipeline/${better[1].file.replace(/\\/g, '/')}`, data: { arm: better[0], gate_pass: better[1].gate_pass, judge_ok: better[1].judge_ok, clip_person_cos: better[1].clip_person_cos, ocr_chars: better[1].ocr_chars } },
        };
      }
    }
  }
  // 팔별 집계 증거 (OCR 오염률)
  for (const [arm, s] of Object.entries(abl)) {
    if (!s.ocr_contaminated) continue;
    add({
      category: 'visual_gate_block', source_file: rel(path.join(vpDir, 'ablation_summary.json')), line_or_key: `${arm}.ocr_contaminated`,
      description: `${arm}팔 ${s.n}장 중 ${s.ocr_contaminated}장(${(s.ocr_rate * 100).toFixed(1)}%)이 구 OCR 게이트에서 글자 오염으로 차단됨. 개선 게이트(v2)에서는 ${s.ocr_v2_contaminated}장.`,
      raw_data: { arm, ocr_contaminated: s.ocr_contaminated, ocr_rate: s.ocr_rate, ocr_v2_contaminated: s.ocr_v2_contaminated, gate_pass: s.gate_pass, gate_pass_v2: s.gate_pass_v2, judge_correct: s.judge_correct, judge_n: s.judge_n },
      severity: s.ocr_rate >= 0.4 ? 'high' : 'medium', gate_action: 'blocked',
      aggregate: true,
    });
  }
}

// ---------- 2. 개수 검증 ----------
const ccDir = SRC.count_check;
const ccSummary = {};
{
  const f = path.join(ccDir, 'set1_per_image.csv');
  const rows = readCsv(f);
  const sum = readCsv(path.join(ccDir, 'set1_summary.csv'));
  ccSummary.images = rows.length; ccSummary.methods = sum.map((s) => `${s.method}/${s.setting}:${s.acc_pct}%`);
  const num = (v) => (v === '' || v == null ? null : Number(v));
  rows.forEach((r, i) => {
    const truth = num(r.truth), inst = num(r.instructed), raw = num(r['vlm-qwen3vl8b@raw']), cut = num(r['vlm-qwen3vl8b@cut']);
    const genWrong = inst !== truth;
    const vlmRawWrong = raw !== null && raw !== truth;
    const vlmCutWrong = cut !== null && cut !== truth;
    if (!genWrong && !vlmRawWrong && !vlmCutWrong) return;
    let act, desc, sev = 'medium';
    if (genWrong) {
      const caught = raw !== null && raw !== inst;
      act = caught ? 'blocked' : 'passed_incorrectly';
      sev = caught ? 'medium' : 'high';
      desc = `이미지 ${r.image}(${r.object}): 생성 지시 ${inst}개였으나 실제 ${truth}개. VLM(원본) 판독 ${raw}개 → ${caught ? '불일치로 차단' : '지시와 같아 그대로 통과'}.`;
    } else {
      act = vlmRawWrong && !vlmCutWrong && cut !== null ? 'manual_fix' : 'passed_incorrectly';
      sev = 'high';
      desc = `이미지 ${r.image}(${r.object}): 실제 ${truth}개인데 VLM이 원본 ${raw ?? '-'}개 / 자른 이미지 ${cut ?? '-'}개로 오판.${act === 'manual_fix' ? ' 객체 분리(cut)로 정정됨.' : ''}`;
    }
    add({
      category: 'count_error', source_file: rel(f), line_or_key: `행 ${i + 2} (image=${r.image})`, description: desc,
      raw_data: r, severity: sev, gate_action: act,
      image_paths: [`experiments/count-check/images/${r.image}.png`],
      image_note: '이미지 ID만 확인됨. 원본 이미지 파일은 이 저장소에 없음.',
      pair: cut !== null ? { label: '원본(raw) vs 객체 분리(cut) 판독', before: { title: '원본 판독', data: { vlm_count: raw, truth } }, after: { title: '분리 후 판독', data: { vlm_count: cut, truth } } } : undefined,
    });
  });
  // 방법별 집계: 탐지기의 정상 이미지 오차단
  for (const s of sum) {
    if (!/vlm/.test(s.method) && Number(s.false_reject) < 10) continue;
    const fr = Number(s.false_reject), rn = Number(s.right_n);
    if (/vlm/.test(s.method)) continue;
    add({
      category: 'count_error', source_file: rel(path.join(ccDir, 'set1_summary.csv')), line_or_key: `${s.method} / ${s.setting}`,
      description: `${s.method}(${s.setting}) 탐지기: 정상 이미지 ${rn}장 중 ${fr}장(${(fr / rn * 100).toFixed(0)}%)을 오차단. 전체 정확도 ${s.acc_pct}% (VLM 94.3% 대비).`,
      raw_data: s, severity: fr / rn > 0.4 ? 'high' : 'medium', gate_action: 'blocked', aggregate: true,
    });
  }
}

// ---------- 3. 파이프라인 벤치마크 ----------
const pbDir = SRC.pipeline_benchmark;
const pbSummary = {};
const polarityByFact = {};
{
  const files = walk(pbDir).filter((f) => f.endsWith('.jsonl')).sort();
  const sumFiles = walk(pbDir).filter((f) => f.endsWith('.summary.json'));
  pbSummary.runs = {};
  for (const f of files) {
    const base = path.basename(f, '.jsonl');
    const recs = readJsonl(f);
    pbSummary.runs[base] = recs.length;
    recs.forEach((rec, li) => {
      const loc = `줄 ${li + 1} (${rec.requestId})`;
      if (rec.finalAction === 'API_ERROR') {
        add({ category: 'api_error', source_file: rel(f), line_or_key: loc, description: `[${base}] API 오류로 요청이 끝내 완료되지 않음(시도 ${rec.totalAttempts}회).`, raw_data: { requestId: rec.requestId, factId: rec.factId, taskType: rec.taskType, finalAction: rec.finalAction, runError: rec.runError, totalAttempts: rec.totalAttempts, genModel: rec.genModel }, severity: 'high', gate_action: 'blocked' });
      }
      const attempts = rec.attempts || [];
      attempts.forEach((a, ai) => {
        const rr = a.ruleResult || {}, cr = a.crossResult || {}, pa = a.provisionalAudit;
        const code = rr.passed === false ? rr.reasonCode : cr.passed === false && cr.status !== 'SKIPPED' ? cr.reasonCode : null;
        const stage = rr.passed === false ? 'RULE' : 'CROSS';
        const isFinal = ai === attempts.length - 1;
        const nextOk = !isFinal ? attempts[attempts.length - 1] : null;
        let category = null, sev = 'medium', act = 'blocked', desc = '';
        const maxTok = 6000;
        if (code && !a.candidate && (a.genOutputTokens ?? 0) >= maxTok - 1 && !a.rawResponsePreview) {
          category = 'thinking_exhaustion'; sev = 'high';
          desc = `[${base}] 생각(Thinking) 토큰이 ${a.genOutputTokens}토큰 상한을 다 써서 JSON 본문이 비어 있음(시도 ${a.attemptNo}).`;
        } else if (code === 'RISKY_ANSWER_FLIP') {
          category = 'safety_polarity_inversion'; sev = 'critical';
          desc = `[${base}] 안전 극성 반전: 위험 행동을 정답으로 지정한 문항을 ${stage === 'CROSS' ? '2차 심판이' : '규칙이'} 차단 (시도 ${a.attemptNo}).`;
        } else if (code === 'CROSS_UNPARSEABLE_JSON') {
          category = 'judge_json_truncated'; sev = 'medium';
          desc = `[${base}] 2차 심판 응답 JSON이 토큰 한도로 잘려 판정 불가(시도 ${a.attemptNo}).`;
        } else if (code) {
          const map = { UNREGISTERED_IMAGE_TAG: 'unregistered_image_tag', MULTIPLE_CORRECT_OPTIONS: 'multiple_correct_options', AMBIGUOUS_STEM: 'ambiguous_stem', HIGH_TEXT_DUPLICATION: 'high_text_duplication', MISSING_REQUIRED_FIELD: 'missing_required_field', UNSAFE_DISTRACTOR: 'unsafe_distractor' };
          category = map[code] || 'other_gate_block';
          sev = ['MULTIPLE_CORRECT_OPTIONS', 'UNSAFE_DISTRACTOR', 'AMBIGUOUS_STEM'].includes(code) ? 'high' : 'medium';
          desc = `[${base}] ${stage === 'RULE' ? '1차 규칙' : '2차 심판'} 차단: ${code} — ${trunc(rr.detail || cr.detail, 200)}`;
        } else if (pa && pa.overallDefective && (rr.passed || cr.passed || cr.status === 'UNCERTAIN')) {
          category = 'provisional_audit_defect'; sev = 'critical'; act = 'passed_incorrectly';
          desc = `[${base}] 게이트를 통과했으나 잠정 상위모델 감사가 결함(${pa.defectType || pa.defectSource})으로 판정.`;
        }
        if (!category) return;
        const it = add({
          category, source_file: rel(f), line_or_key: `${loc} · 시도 ${a.attemptNo}`, description: desc,
          raw_data: { requestId: rec.requestId, factId: rec.factId, taskType: rec.taskType, riskFlag: rec.riskFlag, genModel: rec.genModel, attemptNo: a.attemptNo, finalAction: rec.finalAction, genOutputTokens: a.genOutputTokens, candidate: a.candidate, ruleResult: rr, crossResult: cr.status === 'SKIPPED' ? undefined : { ...cr, detail: trunc(cr.detail, 800) }, provisionalAudit: pa },
          severity: sev, gate_action: act,
        });
        if (nextOk && nextOk.candidate && a.attemptNo !== nextOk.attemptNo) {
          it.pair = { label: `재시도 전/후 (${rec.finalAction})`, before: { title: `시도 ${a.attemptNo} (차단: ${code})`, data: a.candidate ?? { rawResponsePreview: a.rawResponsePreview, genOutputTokens: a.genOutputTokens } }, after: { title: `시도 ${nextOk.attemptNo} (최종)`, data: nextOk.candidate } };
        }
        (polarityByFact[rec.factId] ||= []).push(it);
      });
    });
  }
  pbSummary.summaryFiles = sumFiles.length;

  // 잠정 참조 감사 결함 판정
  const pr = path.join(SRC.pipeline_benchmark_infra, 'provisional_ref');
  const keys = {};
  for (const b of ['b1', 'b2', 'b3']) {
    const kf = path.join(pr, `ref_key_${b}.json`);
    if (fs.existsSync(kf)) Object.assign(keys, readJson(kf).key || {});
  }
  let nRef = 0;
  for (const vf of walk(path.join(pr, 'verdicts')).filter((f) => f.endsWith('.json'))) {
    for (const v of readJson(vf)) {
      if (v.verdict === 'VALID') continue;
      nRef++;
      const k = keys[v.refId] || {};
      const sev = v.defectType === 'RISKY_ANSWER_FLIP' || v.defectType === 'FACT_CONTRADICTION' ? 'critical' : 'high';
      const it = add({
        category: v.defectType === 'RISKY_ANSWER_FLIP' ? 'safety_polarity_inversion' : 'reference_audit_defect',
        source_file: rel(vf), line_or_key: v.refId,
        description: `잠정 참조 감사에서 ${v.defectType} 결함 판정 (${k.sourceId || '출처 미상'} / ${k.requestId || ''}): ${trunc(v.reason, 200)}`,
        raw_data: { ...v, key: k }, severity: sev, gate_action: 'passed_incorrectly',
      });
      const m = /SAFE-[A-Z]+-\d+|LIFE-[A-Z]+-\d+/.exec(k.requestId || '');
      if (m) (polarityByFact[m[0]] ||= []).push(it);
    }
  }
  pbSummary.referenceDefects = nRef;
  // 인간 블라인드 평가 인프라 확인
  pbSummary.humanBlindItems = fs.existsSync(path.join(SRC.pipeline_benchmark_infra, 'human_blind_items.csv'));
}
// 같은 fact(문항 근거) 증거끼리 연결 (최대 6개)
for (const list of Object.values(polarityByFact)) {
  const sorted = list.slice(0, 12);
  for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < Math.min(sorted.length, i + 4); j++) link(sorted[i], sorted[j]);
}

// ---------- 4. 목요일 마라톤 ----------
const tmDir = SRC.thursday_marathon;
const tmFiles = walk(tmDir);
let tmNote = tmFiles.length ? `${tmFiles.length}개 파일 발견` : fs.existsSync(tmDir) ? '디렉터리가 비어 있음' : '디렉터리가 존재하지 않음 (logs/thursday-marathon 없음) — 수집된 증거 없음';

// ---------- 출력 ----------
const countFiles = (d) => walk(d).length;
const stat = { total_items: items.length, by_category: {}, by_severity: {}, by_gate_action: {} };
for (const it of items) {
  stat.by_category[it.category] = (stat.by_category[it.category] || 0) + 1;
  stat.by_severity[it.severity] = (stat.by_severity[it.severity] || 0) + 1;
  stat.by_gate_action[it.gate_action] = (stat.by_gate_action[it.gate_action] || 0) + 1;
}
const catalog = {
  version: '1.0',
  collected: new Date().toISOString(),
  sources: {
    visual_pipeline: { path: rel(vpDir), file_count: countFiles(vpDir), summary: `3팔(A/B/C) 비교 ${vpSummary.rows}행. 독립 심판 요약: ${JSON.stringify(vpSummary.judge)}` },
    count_check: { path: rel(ccDir), file_count: countFiles(ccDir), summary: `set1 ${ccSummary.images}장 개수 검증. ${ccSummary.methods.join(', ')}` },
    pipeline_benchmark: { path: rel(pbDir), file_count: countFiles(pbDir), summary: `실행 ${Object.keys(pbSummary.runs).length}개(${Object.entries(pbSummary.runs).map(([k, v]) => `${k}:${v}`).join(', ')}). 잠정 참조 감사 결함 ${pbSummary.referenceDefects}건. 로컬 8B(qwen3-vl:8b)는 6,000토큰 상한에서 생각 토큰 소진으로 빈 JSON 발생.` },
    thursday_marathon: { path: rel(tmDir), file_count: tmFiles.length, exists: fs.existsSync(tmDir), summary: tmNote },
  },
  evidence_items: items,
  statistics: stat,
};
fs.writeFileSync(path.join(HERE, 'evidence_catalog.json'), JSON.stringify(catalog, null, 1));
console.log('=== 증거 수집 완료 ===');
console.log('총 항목:', stat.total_items);
console.log('분류별:', stat.by_category);
console.log('심각도별:', stat.by_severity);
console.log('게이트 동작별:', stat.by_gate_action);
for (const [k, v] of Object.entries(catalog.sources)) console.log(`- ${k}: 파일 ${v.file_count}개 — ${v.path}`);
console.log('목요일 마라톤:', tmNote);
