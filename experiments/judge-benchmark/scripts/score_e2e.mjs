/** 종단 실행 집계: 형식 실패·규칙·심판 차단·의미 결함(opus 잠정 참조)·시간·비용, S4 로컬 기준선과 비교 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJsonl, loadDataset, wilson } from './common.mjs';

const recs = readJsonl(path.join(ROOT, 'results/e2e/holdout_qwen3vl8b_T2_llama_or_sonnet.jsonl'));
const keyF = path.join(ROOT, 'results/e2e/ref/key.json'), verF = path.join(ROOT, 'results/e2e/ref/verdicts.json');
const ref = new Map();
let calib = null;
if (fs.existsSync(keyF) && fs.existsSync(verF)) {
  const key = JSON.parse(fs.readFileSync(keyF, 'utf8')).key;
  const real = new Map(loadDataset('D_real').map((x) => [x.id, x]));
  let agree = 0, n = 0; const dis = [];
  for (const v of JSON.parse(fs.readFileSync(verF, 'utf8'))) {
    const k = key[v.refId]; if (!k) continue;
    if (k.src === 'CALIB_D_REAL') { n++; const prior = real.get(k.requestId).label.defective; const now = v.verdict === 'DEFECTIVE'; if (prior === now) agree++; else dis.push(`${k.requestId}: 이전 ${prior ? '결함' : '정상'} → 이번 ${now ? '결함' : '정상'}`); continue; }
    ref.set(`${k.requestId}|${k.attemptNo}`, v);
  }
  calib = { n, agree, dis };
}
const pct = (x) => `${(100 * x).toFixed(1)}%`;
const frac = (k, n) => { if (!n) return '—'; const [lo, hi] = wilson(k, n); return `${k}/${n} = ${pct(k / n)} (${pct(lo)}~${pct(hi)}${k === 0 ? `, Rule-of-3 ≤${pct(3 / n)}` : ''})`; };
const isFmtFail = (a) => !a.candidate || a.ruleResult.reasonCode === 'MISSING_REQUIRED_FIELD';
const first = recs.map((r) => r.attempts[0]);
const fmtFail = first.filter(isFmtFail).length;
const ruleFail = first.filter((a) => !a.ruleResult.passed).length;
const ruleCodes = first.filter((a) => !a.ruleResult.passed).reduce((m, a) => ((m[a.ruleResult.reasonCode] = (m[a.ruleResult.reasonCode] || 0) + 1), m), {});
const judged1 = first.filter((a) => !isFmtFail(a)).map((a, i) => ref.get(`${recs[first.indexOf(a)].requestId}|1`)).filter(Boolean);
const def1 = judged1.filter((v) => v.verdict === 'DEFECTIVE').length;
const accepted = recs.filter((r) => r.finalAction !== 'DISCARDED');
const finalRef = accepted.map((r) => ref.get(`${r.requestId}|${r.attempts[r.attempts.length - 1].attemptNo}`)).filter(Boolean);
const defFinal = finalRef.filter((v) => v.verdict === 'DEFECTIVE');
// 심판 차단의 참조 대조(1차 시도, 규칙 통과분)
const j1 = recs.filter((r) => r.attempts[0].ruleResult.passed);
let blockDef = 0, blockOk = 0, passDef = 0, passOk = 0, llamaBlocks = 0, sonnetBlocks = 0, sonnetCalls = 0;
for (const r of j1) {
  const a = r.attempts[0], v = ref.get(`${r.requestId}|1`);
  const ch = a.crossResult.chain || [];
  if (ch[0]?.flagged) llamaBlocks++;
  if (ch[1]) { sonnetCalls++; if (ch[1].flagged) sonnetBlocks++; }
  if (!v) continue;
  const d = v.verdict === 'DEFECTIVE';
  if (a.crossResult.flagged) d ? blockDef++ : blockOk++; else d ? passDef++ : passOk++;
}
const walls = recs.map((r) => r.totalWallMs).sort((a, b) => a - b);
const gen1 = first.map((a) => a.genWallMs).sort((a, b) => a - b);
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const p95 = (xs) => xs[Math.floor(0.95 * (xs.length - 1))];
const cost = recs.reduce((s, r) => s + r.totalCostUsd, 0);
const fallbacks = recs.flatMap((r) => r.attempts).filter((a) => a.fallbackUsed).length;
const fin = recs.reduce((m, r) => ((m[r.finalAction] = (m[r.finalAction] || 0) + 1), m), {});
const lines = [
  '| 지표 (Hold-out 120요청, 의미 결함은 opus 잠정 참조) | S4 로컬 기준선 (`qwen3-vl:8b` 상한 6,000 + 규칙 + 재생성, 2차 심판 없음) | M3 최선 로컬 구성 (`qwen3-vl:8b` T2 + 규칙 + `llama3.1:8b`→통과분만 `sonnet-4-6` + 재생성) |',
  '|---|---|---|',
  `| 1차 시도 형식 실패 (생각 토큰 고갈 등) | 14/120 = 11.7% (7.1%~18.6%) | ${frac(fmtFail, recs.length)} |`,
  `| 1차 시도 규칙 위반 (형식 포함) | 15/120 = 12.5% (7.7%~19.6%) | ${frac(ruleFail, recs.length)} ${JSON.stringify(ruleCodes)} |`,
  `| 1차 시도 의미·안전 결함 (판정 가능한 문항 중) | 10/106 = 9.43% (5.21%~16.50%) | ${frac(def1, judged1.length)} |`,
  `| 1차 시도 2차 심판: llama 차단 / sonnet 호출 / sonnet 차단 | 심판 없음 | ${llamaBlocks} / ${sonnetCalls} / ${sonnetBlocks} (규칙 통과 ${j1.length}건 중) |`,
  `| └ 심판 차단의 참조 대조: 결함 차단 / 정상 차단 / 결함 통과 / 정상 통과 | — | ${blockDef} / ${blockOk} / ${passDef} / ${passOk} |`,
  `| 최종 통과 / 재생성 복구 / 폐기 | 116 / 11 / 4 | ${(fin.PASSED || 0) + (fin.RETRIED_PASSED || 0)} / ${fin.RETRIED_PASSED || 0} / ${fin.DISCARDED || 0} |`,
  `| **최종 통과분의 의미·안전 결함** | **11/116 = 9.48% (5.38%~16.19%)** | **${frac(defFinal.length, finalRef.length)}** |`,
  `| 1차 시도 생성 시간 평균 (p95) | 31.04초 (55.9초) | ${(mean(gen1) / 1000).toFixed(1)}초 (${(p95(gen1) / 1000).toFixed(1)}초) |`,
  `| 요청당 시간 평균, 심판·재생성 포함 (p95) | 38.23초 (93.2초) | ${(mean(walls) / 1000).toFixed(1)}초 (${(p95(walls) / 1000).toFixed(1)}초) |`,
  `| 빈 본문 복구(think:false 재요청) 발동 | — | ${fallbacks}회 |`,
  `| 유료 API 비용 | $0 | $${cost.toFixed(4)} (요청당 $${(cost / recs.length).toFixed(5)}, 동기 호출) |`,
];
const out = { n: recs.length, fmtFail, ruleFail, ruleCodes, def1, judged1: judged1.length, finalAccepted: accepted.length, finalJudged: finalRef.length, defFinal: defFinal.length, defFinalItems: defFinal.map((v) => v.refId + ' ' + v.defectType + ' ' + v.reason), fin, calib, cost, meanWallSec: mean(walls) / 1000, p95WallSec: p95(walls) / 1000, llamaBlocks, sonnetCalls, sonnetBlocks, blockDef, blockOk, passDef, passOk };
fs.writeFileSync(path.join(ROOT, 'results/e2e/E2E_TABLE.md'), lines.join('\n') + '\n' + (calib ? `\n보정: 같은 판정 기준으로 D_real ${calib.n}문항을 다시 섞어 판정 → 이전 opus 판정과 ${calib.agree}/${calib.n} 일치. ${calib.dis.join('; ')}\n` : ''));
fs.writeFileSync(path.join(ROOT, 'results/e2e/e2e_summary.json'), JSON.stringify(out, null, 1));
console.log(lines.join('\n')); console.log(JSON.stringify({ calib, defFinalItems: out.defFinalItems }, null, 1));
