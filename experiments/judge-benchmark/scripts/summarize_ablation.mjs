import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJsonl, wilson } from './common.mjs';
const D = path.join(ROOT, 'results/thinking_ablation');
const sel = JSON.parse(fs.readFileSync(path.join(D, 'selected_requests.json'), 'utf8'));
const pct = (x) => `${(100 * x).toFixed(1)}%`;
const rows = [];
const DESC = { T0: 'S4 설정 재현: 생각 켬, 출력 상한 6,000, 문맥 8,192', T1: '`think:false` + JSON 스키마 강제 + 상한 1,024', T2: '생각 유지, 문맥 16,384·상한 12,000 + 빈 본문이면 `think:false` 1회 복구', L: '비교: 비사고 `llama3.1:8b` + JSON 스키마 강제 + 상한 1,024' };
const out = { arms: {} };
for (const arm of ['T0', 'T1', 'T2', 'L']) {
  const r = readJsonl(path.join(D, `${arm}.jsonl`));
  if (!r.length) continue;
  const ok = r.filter((x) => x.finalFormatOk).length, len = r.filter((x) => x.doneReason === 'length').length;
  const th = r.filter((x) => x.thinkingChars > 0).length;
  const ev = r.map((x) => x.evalCount || 0), wall = r.map((x) => x.totalWallMs || x.wallMs || 0);
  const rulePass = r.filter((x) => x.ruleCode === 'PASS').length;
  const fb = r.filter((x) => x.fallback).length;
  const [lo, hi] = wilson(ok, r.length);
  out.arms[arm] = { n: r.length, formatOk: ok, lengthStops: len, withThinking: th, meanEval: ev.reduce((a, b) => a + b, 0) / r.length, maxEval: Math.max(...ev), meanWallSec: wall.reduce((a, b) => a + b, 0) / r.length / 1000, maxWallSec: Math.max(...wall) / 1000, rulePass, fallbacks: fb };
  rows.push(`| ${arm} | ${DESC[arm]} | **${ok}/${r.length}** (${pct(lo)}~${pct(hi)}) | ${len}/${r.length} | ${th}/${r.length} | ${Math.round(out.arms[arm].meanEval)} (최대 ${out.arms[arm].maxEval}) | ${out.arms[arm].meanWallSec.toFixed(1)}초 (최대 ${out.arms[arm].maxWallSec.toFixed(0)}초) | ${rulePass}/${r.length} | ${fb} |`);
}
const md = ['| arm | 설정 | 형식 정상 (95% 구간) | 출력 상한에서 끊김 | 생각 토큰 발생 | 생성 토큰 평균 | 요청당 시간 평균 | 1차 규칙 7종 통과 | 복구 발동 |', '|---|---|---|---|---|---|---|---|---|', ...rows].join('\n');
fs.writeFileSync(path.join(D, 'ABLATION_TABLE.md'), md + '\n');
fs.writeFileSync(path.join(D, 'ablation_summary.json'), JSON.stringify(out, null, 1));
console.log(md);
// S4 입력 토큰과 재구성 프롬프트 토큰 비교(재구성 정확성 확인)
const t0 = readJsonl(path.join(D, 'T0.jsonl'));
console.log('T0 promptEvalCount:', t0.map((x) => x.promptEvalCount).join(','));
