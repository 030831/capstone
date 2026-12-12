#!/usr/bin/env node
/**
 * S4(T7-A) 잠정 참조 판정용 블라인드 묶음 생성기.
 *
 * 왜 필요한가: 공정 조건 실측(per-fact)은 유료 API 상한($2.30) 때문에 claude-fable-5-2 잠정 참조 감사를 붙이지 못했다.
 * 그래서 생성 모델·2차 심판·조건을 가린 블라인드 묶음을 만들고, Claude Max 구독 서브에이전트(claude-opus-5-5)가
 * T3와 같은 감사 기준(prompts.mjs buildReferenceAuditSystemPrompt)으로 의미·안전 결함을 판정한다.
 * 이 판정은 사람 채점이 아니라 AI 잠정 참조(PROVISIONAL_OPUS_SUBAGENT_REF)이며, 사람 채점 열은 PENDING 그대로다.
 *
 * 보정(calibration): T3 Hold-out 271문항(Haiku 1차 120 + 재시도 최종 31 + Sonnet 5.5 단독 120, 사람 채점 시트와 같은 문항)을
 * 섞어 넣어, 같은 문항에 대한 claude-fable-5-2 판정과의 일치도를 함께 잰다. 이 판정은 전역 조건 행의 같은 기준 비교에도 쓴다.
 *
 * 사용: node provisional_ref/build_packets.mjs --batch b1 --sources T3_HAIKU_GLOBAL,FAIR_HAIKU,FAIR_SONNET55 [--packets 3] [--seed 20261210]
 *   묶음(batch)마다 refId 접두가 달라(REF-B1-0001 …) 여러 묶음의 판정을 함께 집계할 수 있다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.resolve(HERE, '..');
const RESULTS = path.join(BENCH, 'results');

export const SOURCES = [
  { sourceId: 'T3_HAIKU_GLOBAL', file: 'holdout_v2_haiku_pipeline.jsonl', role: 'calibration' },
  { sourceId: 'T3_SONNET55_GLOBAL', file: 'holdout_v2_sonnet55_standalone.jsonl', role: 'calibration' },
  { sourceId: 'FAIR_HAIKU', file: 'holdout_v2_fairtags_haiku_pipeline.jsonl', role: 'measure' },
  { sourceId: 'FAIR_SONNET55', file: 'holdout_v2_fairtags_sonnet55_standalone.jsonl', role: 'measure' },
  { sourceId: 'QWEN_FAIR', file: 'holdout_local_qwen3vl8b_fairtags_rules_retry.jsonl', role: 'measure' },
  { sourceId: 'QWEN_GLOBAL', file: 'holdout_local_qwen3vl8b_global_rules_retry.jsonl', role: 'measure' },
];

export function readJsonl(file) {
  return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

export function isAuditable(c) {
  return Boolean(
    c && typeof c.questionText === 'string' && c.questionText.trim() &&
    Array.isArray(c.options) && c.options.length >= 2 &&
    Number.isInteger(c.answerIndex) && c.answerIndex >= 0 && c.answerIndex < c.options.length
  );
}

/** 한 요청에서 판정할 시도: 1차 시도 + (재생성으로 통과·폐기된) 마지막 시도. */
export function selectAttempts(record) {
  const picks = [];
  if (!record.attempts || record.attempts.length === 0) return picks;
  picks.push({ attemptNo: 1, attempt: record.attempts[0], why: 'FIRST' });
  const last = record.attempts[record.attempts.length - 1];
  if (last.attemptNo !== 1) picks.push({ attemptNo: last.attemptNo, attempt: last, why: 'FINAL' });
  return picks;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const packets = Number(opt('--packets', '3'));
  const seed = Number(opt('--seed', '20261210'));
  const batch = String(opt('--batch', '')).toLowerCase();
  if (!/^b\d+$/.test(batch)) throw new Error('--batch b1 형식이 필요합니다.');
  const wanted = String(opt('--sources', '')).split(',').map((x) => x.trim()).filter(Boolean);
  const chosen = SOURCES.filter((s) => wanted.includes(s.sourceId));
  if (chosen.length !== wanted.length || chosen.length === 0) throw new Error(`--sources 값 오류: ${wanted.join(',')}`);
  const keyPath = path.join(HERE, `ref_key_${batch}.json`);
  if (fs.existsSync(keyPath)) throw new Error(`이미 만든 묶음입니다(덮어쓰기 거부): ${keyPath}`);

  const facts = JSON.parse(fs.readFileSync(path.resolve(BENCH, '../../server/src/main/resources/seed/seed_facts.json'), 'utf8'));
  const factMap = new Map(facts.map((f) => [f.factId, f]));

  const items = [];
  const key = {};
  const skipped = [];
  for (const src of chosen) {
    const file = path.join(RESULTS, src.file);
    if (!fs.existsSync(file)) throw new Error(`결과 파일 없음: ${src.file}`);
    for (const rec of readJsonl(file)) {
      for (const pick of selectAttempts(rec)) {
        const c = pick.attempt.candidate;
        if (!isAuditable(c)) {
          skipped.push({ sourceId: src.sourceId, requestId: rec.requestId, attemptNo: pick.attemptNo, why: 'STRUCTURAL' });
          continue;
        }
        const fact = factMap.get(rec.factId);
        items.push({
          _src: src.sourceId, _req: rec.requestId, _att: pick.attemptNo, _why: pick.why,
          fact: {
            factId: fact.factId, sourceOrg: fact.sourceOrg, riskFlag: fact.riskFlag,
            factText: fact.factText, safeActionHint: fact.safeActionHint || '', dangerActionHint: fact.dangerActionHint || '',
          },
          questionText: c.questionText,
          options: c.options,
          answerIndex: c.answerIndex,
        });
      }
    }
  }

  // 시드 고정 셔플 후 refId 부여(출처·모델·조건을 알 수 없게)
  const rand = mulberry32(seed);
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  const outDir = path.join(HERE, 'packets');
  fs.mkdirSync(outDir, { recursive: true });
  const per = Math.ceil(items.length / packets);
  items.forEach((it, idx) => {
    const refId = `REF-${batch.toUpperCase()}-${String(idx + 1).padStart(4, '0')}`;
    key[refId] = { sourceId: it._src, requestId: it._req, attemptNo: it._att, why: it._why, packet: Math.floor(idx / per) + 1 };
    it.refId = refId;
  });
  for (let p = 0; p < packets; p++) {
    const slice = items.slice(p * per, (p + 1) * per).map(({ refId, fact, questionText, options, answerIndex }) => ({
      refId, fact, questionText, options, answerIndex,
    }));
    fs.writeFileSync(path.join(outDir, `${batch}_packet_${String(p + 1).padStart(2, '0')}.json`), JSON.stringify(slice, null, 1) + '\n');
  }
  fs.writeFileSync(
    keyPath,
    JSON.stringify({ batch, seed, packets, sources: wanted, totalItems: items.length, skippedStructural: skipped, key }, null, 1) + '\n'
  );
  const bySrc = {};
  for (const v of Object.values(key)) bySrc[v.sourceId] = (bySrc[v.sourceId] || 0) + 1;
  console.log(JSON.stringify({ totalItems: items.length, perPacket: per, bySource: bySrc, skippedStructural: skipped.length }, null, 1));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
