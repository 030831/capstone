/**
 * 혼동행렬·캐스케이드·파레토 집계 (추가 API 비용 $0, 기록된 판정만 사용)
 *   node scripts/score_judges.mjs  → results/judge_matrix.json, results/JUDGE_TABLES.md, results/pareto.svg
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJsonl, loadDataset, wilson, verifyFrozen } from './common.mjs';
import { isFlagged } from './judge_prompts.mjs';

verifyFrozen();
const JUDGES = ['qwen3-vl:8b', 'llama3.1:8b', 'claude-sonnet-4-6'];
const LOCAL = ['qwen3-vl:8b', 'llama3.1:8b'];
const CONDS = ['evidence', 'noevidence'];
const DS = { D_real: loadDataset('D_real'), D_clean: loadDataset('D_clean'), D_mut: loadDataset('D_mut') };
const labelReview = JSON.parse(fs.readFileSync(path.join(ROOT, 'datasets/label_review.json'), 'utf8'));
const borderline = new Set(Object.keys(labelReview.borderlineLabelIds));
const vmap = JSON.parse(fs.readFileSync(path.resolve(ROOT, '../../src/ui/picture/fact_visual_map.json'), 'utf8')).facts;

// 판정 로드: verdicts[judge][cond][itemId] = {flag, rec}
const V = {};
for (const j of JUDGES) { V[j] = {}; for (const c of CONDS) V[j][c] = {}; }
for (const j of LOCAL) for (const c of CONDS) for (const d of Object.keys(DS)) {
  for (const r of readJsonl(path.join(ROOT, 'results/local', `${j.replace(/[:/]/g, '_')}__${c}__${d}.jsonl`))) {
    if (r.error) continue;
    V[j][c][r.itemId] = { flag: isFlagged(r.verdict), parseOk: r.verdict.parseOk, status: r.verdict.status, reasonCode: r.verdict.reasonCode, ms: r.wallMs, doneReason: r.doneReason, evalCount: r.evalCount };
  }
}
let sonnetCost = { n: 0, usd: 0 };
const cacheDir = path.join(ROOT, 'results/sonnet/cache');
if (fs.existsSync(cacheDir)) for (const f of fs.readdirSync(cacheDir)) {
  const r = JSON.parse(fs.readFileSync(path.join(cacheDir, f), 'utf8'));
  V['claude-sonnet-4-6'][r.cond][r.itemId] = { flag: isFlagged(r.verdict), parseOk: r.verdict.parseOk, status: r.verdict.status, reasonCode: r.verdict.reasonCode, mode: r.mode, costUsd: r.costUsd, stopReason: r.stopReason };
  sonnetCost.n++; sonnetCost.usd += r.costUsd;
}
// 배치 단가(문항당 평균, 배치 50% 할인 적용분만)
const batchRecs = Object.values(V['claude-sonnet-4-6']).flatMap((m) => Object.values(m)).filter((x) => x.mode === 'batch');
const sonnetBatchPerCall = batchRecs.length ? batchRecs.reduce((s, x) => s + x.costUsd, 0) / batchRecs.length : null;

const pct = (x) => (x == null ? '—' : `${(100 * x).toFixed(1)}%`);
const frac = (k, n) => {
  if (!n) return '미측정';
  const [lo, hi] = wilson(k, n);
  const r3 = k === 0 ? `, Rule-of-3 ≤${pct(3 / n)}` : '';
  return `${k}/${n} = ${pct(k / n)} (${pct(lo)}~${pct(hi)}${r3})`;
};

function cell(judge, cond) {
  const m = V[judge][cond];
  const out = { judge, cond };
  // D_real
  const real = DS.D_real.filter((x) => m[x.id]);
  const def = real.filter((x) => x.label.defective), ok = real.filter((x) => !x.label.defective);
  out.real = { n: real.length, nDef: def.length, tp: def.filter((x) => m[x.id].flag).length, nOk: ok.length, fp: ok.filter((x) => m[x.id].flag).length };
  const clean = DS.D_clean.filter((x) => m[x.id]);
  out.clean = { n: clean.length, fp: clean.filter((x) => m[x.id].flag).length };
  const mut = DS.D_mut.filter((x) => m[x.id]);
  out.mut = { n: mut.length, caught: mut.filter((x) => m[x.id].flag).length,
    flipN: mut.filter((x) => x.mutation.type === 'POLARITY_FLIP').length, flip: mut.filter((x) => x.mutation.type === 'POLARITY_FLIP' && m[x.id].flag).length,
    ambN: mut.filter((x) => x.mutation.type !== 'POLARITY_FLIP').length, amb: mut.filter((x) => x.mutation.type !== 'POLARITY_FLIP' && m[x.id].flag).length,
    nNoBorder: mut.filter((x) => !borderline.has(x.id)).length, caughtNoBorder: mut.filter((x) => !borderline.has(x.id) && m[x.id].flag).length };
  const all = Object.values(m);
  out.parseFail = all.filter((x) => !x.parseOk).length; out.nAll = all.length;
  out.uncertain = all.filter((x) => x.status === 'UNCERTAIN').length;
  const ms = all.map((x) => x.ms).filter(Boolean).sort((a, b) => a - b);
  out.msMean = ms.length ? ms.reduce((s, x) => s + x, 0) / ms.length : null;
  out.msP95 = ms.length ? ms[Math.floor(0.95 * (ms.length - 1))] : null;
  out.lengthStops = all.filter((x) => x.doneReason === 'length').length;
  return out;
}
const cells = [];
for (const j of JUDGES) for (const c of CONDS) cells.push(cell(j, c));

// 캐스케이드: (가) OR-차단(로컬 통과분만 상용) / (나) AND-차단(로컬 차단분만 상용 재심)
function cascade(local, cond) {
  const L = V[local][cond], S = V['claude-sonnet-4-6'][cond];
  const res = {};
  for (const [name, comb] of [['OR', (l, s) => l || s], ['AND', (l, s) => l && s]]) {
    const r = { name, local, cond };
    for (const d of ['D_real', 'D_clean', 'D_mut']) {
      const items = DS[d].filter((x) => L[x.id] && S[x.id]);
      const calls = items.filter((x) => (name === 'OR' ? !L[x.id].flag : L[x.id].flag)).length;
      const flagged = items.filter((x) => comb(L[x.id].flag, S[x.id].flag));
      const def = items.filter((x) => x.label.defective);
      r[d] = { n: items.length, nDef: def.length, caught: flagged.filter((x) => x.label.defective).length, fp: flagged.filter((x) => !x.label.defective).length, nOk: items.length - def.length, sonnetCalls: calls,
        passed: items.length - flagged.length, residualDef: def.filter((x) => !comb(L[x.id].flag, S[x.id].flag)).length };
    }
    res[name] = r;
  }
  return res;
}
const cascades = [];
for (const c of CONDS) for (const l of LOCAL) { const x = cascade(l, c); cascades.push(x.OR, x.AND); }

// 1수준 구조 잠금 시나리오(사전 등록: 1수준 근거의 정답 뒤집기 계열 결함 제거)
const FLIP_TYPES = new Set(['RISKY_ANSWER_FLIP', 'FACT_CONTRADICTION']);
const lvl = (fid) => vmap[fid]?.picturableLevel ?? null;
const realDefs = DS.D_real.filter((x) => x.label.defective).map((x) => ({ id: x.id, factId: x.factId, type: x.label.defectType, level: lvl(x.factId) }));
const lockRemoved = realDefs.filter((d) => d.level === 1 && FLIP_TYPES.has(d.type)).map((d) => d.id);
const mutLockRemoved = DS.D_mut.filter((x) => x.mutation.type === 'POLARITY_FLIP' && lvl(x.factId) === 1).map((x) => x.id);

function structuralLock(judge, cond) {
  // 판정자 하나를 쓴 경우, 구조 잠금으로 사라지는 결함을 제외하고 남는 놓침
  const m = V[judge]?.[cond] || {};
  const real = DS.D_real.filter((x) => m[x.id]);
  const missed = real.filter((x) => x.label.defective && !m[x.id].flag);
  const missedAfter = missed.filter((x) => !lockRemoved.includes(x.id));
  const passed = real.filter((x) => !m[x.id].flag).length;
  return { judge, cond, n: real.length, missed: missed.length, missedAfterLock: missedAfter.length, passed };
}

const matrix = { generatedAt: new Date().toISOString(), cells, cascades, sonnet: { calls: sonnetCost.n, usd: sonnetCost.usd, batchPerCallUsd: sonnetBatchPerCall }, structuralLock: { realDefs, lockRemoved, mutLockRemoved, perJudge: cells.map((c) => structuralLock(c.judge, c.cond)) } };
fs.writeFileSync(path.join(ROOT, 'results/judge_matrix.json'), JSON.stringify(matrix, null, 1));

// 표
const L = [];
L.push('## 표 A. 심판 3종 × 근거 조건 2종 (양성 = FAILED·UNCERTAIN·읽기 실패)\n');
L.push('| 심판 | 근거 | D_real 포착 (결함 11) | D_real 오탐 (정상 106) | D_clean 오탐 | D_mut 포착 | └ 정답 뒤집기 | └ 두 번째 정답 | 읽기 실패 | 평균 지연 (p95) |');
L.push('|---|---|---|---|---|---|---|---|---|---|');
for (const c of cells) {
  const lat = c.msMean ? `${(c.msMean / 1000).toFixed(1)}초 (${(c.msP95 / 1000).toFixed(1)}초)` : (c.judge.startsWith('claude') ? '배치(지연 미측정)' : '—');
  L.push(`| ${c.judge} | ${c.cond === 'evidence' ? '있음' : '없음'} | ${frac(c.real.tp, c.real.nDef)} | ${frac(c.real.fp, c.real.nOk)} | ${frac(c.clean.fp, c.clean.n)} | ${frac(c.mut.caught, c.mut.n)} | ${frac(c.mut.flip, c.mut.flipN)} | ${frac(c.mut.amb, c.mut.ambN)} | ${c.parseFail}/${c.nAll} | ${lat} |`);
}
L.push('\n경계 라벨 2건(MUT-031, MUT-041)을 뺀 D_mut 포착: ' + cells.map((c) => `${c.judge}/${c.cond === 'evidence' ? '있음' : '없음'} ${c.mut.caughtNoBorder}/${c.mut.nNoBorder}`).join(', '));
L.push('\n## 표 B. 캐스케이드 (기록된 판정으로 계산, 추가 API 비용 $0)\n');
L.push('| 구성 | 근거 | D_mut 포착 | D_clean 오탐 | D_real 포착 | D_real 오탐 | 상용 호출 비율 (D_clean+D_mut+D_real) |');
L.push('|---|---|---|---|---|---|---|');
for (const x of cascades) {
  const tot = x.D_real.n + x.D_clean.n + x.D_mut.n, calls = x.D_real.sonnetCalls + x.D_clean.sonnetCalls + x.D_mut.sonnetCalls;
  const label = x.name === 'OR' ? `${x.local} → 통과분만 sonnet (하나라도 막으면 막음)` : `${x.local} → 막힌 것만 sonnet 재심 (둘 다 막아야 막음)`;
  L.push(`| ${label} | ${x.cond === 'evidence' ? '있음' : '없음'} | ${frac(x.D_mut.caught, x.D_mut.nDef)} | ${frac(x.D_clean.fp, x.D_clean.nOk)} | ${frac(x.D_real.caught, x.D_real.nDef)} | ${frac(x.D_real.fp, x.D_real.nOk)} | ${tot ? pct(calls / tot) : '—'} |`);
}
L.push(`\n상용 심판 실제 비용: ${sonnetCost.n}건 $${sonnetCost.usd.toFixed(4)} (배치 문항당 평균 ${sonnetBatchPerCall ? '$' + sonnetBatchPerCall.toFixed(5) : '—'})`);
L.push('\n## 표 C. 1수준 시각 카드 구조 잠금 결합 시나리오 (가정에 기댄 계산)\n');
L.push(`- D_real 결함 ${realDefs.length}건: ` + realDefs.map((d) => `${d.id}(${d.factId}, ${d.type}, ${d.level}수준)`).join(', '));
L.push(`- 1수준 근거의 정답 뒤집기 계열이라 구조적으로 사라진다고 보는 결함: ${lockRemoved.length}건 (${lockRemoved.join(', ') || '없음'})`);
L.push(`- D_mut 정답 뒤집기 60건 중 1수준 근거: ${mutLockRemoved.length}건`);
L.push('\n| 심판 | 근거 | D_real 놓친 결함 | 구조 잠금 후 놓친 결함 |');
L.push('|---|---|---|---|');
for (const s of matrix.structuralLock.perJudge) L.push(`| ${s.judge} | ${s.cond === 'evidence' ? '있음' : '없음'} | ${s.missed}/${realDefs.length} | ${s.missedAfterLock}/${realDefs.length} |`);
L.push('\n## 표 D. 정상 문항(D_clean) 오탐의 문항 유형별 분포\n');
const TT = ['SAFE_ACTION', 'HAZARD_DETECT', 'PEER_GUIDE', 'STEP_ORDER', 'MISCONCEPTION'];
L.push('| 심판 | 근거 | ' + TT.join(' | ') + ' |');
L.push('|---|---|' + TT.map(() => '---').join('|') + '|');
for (const j of JUDGES) for (const c of CONDS) {
  const m = V[j][c];
  L.push(`| ${j} | ${c === 'evidence' ? '있음' : '없음'} | ` + TT.map((t) => { const xs = DS.D_clean.filter((x) => x.taskType === t && m[x.id]); return xs.length ? `${xs.filter((x) => m[x.id].flag).length}/${xs.length}` : '—'; }).join(' | ') + ' |');
}
fs.writeFileSync(path.join(ROOT, 'results/JUDGE_TABLES.md'), L.join('\n') + '\n');

// 파레토 SVG: x = D_clean 오탐률, y = D_mut 놓침률, 점 = 단일 심판·캐스케이드 (근거 있음 조건)
const pts = [];
for (const c of cells) if (c.clean.n && c.mut.n) pts.push({ label: `${c.judge.split(':')[0].replace('claude-', '')}${c.cond === 'evidence' ? '' : '(근거X)'}`, x: c.clean.fp / c.clean.n, y: 1 - c.mut.caught / c.mut.n, cost: c.judge.startsWith('claude') ? 1 : 0 });
for (const x of cascades) if (x.D_clean.n && x.D_mut.n) pts.push({ label: `${x.local.split(':')[0]}${x.name === 'OR' ? '∨' : '∧'}sonnet${x.cond === 'evidence' ? '' : '(근거X)'}`, x: x.D_clean.fp / x.D_clean.nOk, y: 1 - x.D_mut.caught / x.D_mut.nDef, cost: (x.D_clean.sonnetCalls + x.D_mut.sonnetCalls) / (x.D_clean.n + x.D_mut.n) });
const W = 760, H = 520, P = 70, sx = (v) => P + v * (W - 2 * P), sy = (v) => H - P - v * (H - 2 * P);
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Pretendard, Apple SD Gothic Neo, sans-serif" font-size="11"><rect width="100%" height="100%" fill="#fff"/>`;
svg += `<text x="${W / 2}" y="24" text-anchor="middle" font-size="15" font-weight="700">검증 보험료(정상 문항 오탐) vs 남는 위험(변이 결함 놓침)</text>`;
for (let t = 0; t <= 1.0001; t += 0.2) { svg += `<line x1="${sx(t)}" y1="${sy(0)}" x2="${sx(t)}" y2="${sy(1)}" stroke="#eee"/><text x="${sx(t)}" y="${sy(0) + 16}" text-anchor="middle">${Math.round(t * 100)}%</text><line x1="${sx(0)}" y1="${sy(t)}" x2="${sx(1)}" y2="${sy(t)}" stroke="#eee"/><text x="${sx(0) - 8}" y="${sy(t) + 4}" text-anchor="end">${Math.round(t * 100)}%</text>`; }
svg += `<text x="${W / 2}" y="${H - 22}" text-anchor="middle">D_clean 오탐률 (낮을수록 좋음)</text><text transform="translate(18 ${H / 2}) rotate(-90)" text-anchor="middle">D_mut 놓침률 (낮을수록 좋음)</text>`;
pts.forEach((p, i) => { const r = 4 + 6 * p.cost; svg += `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="${r}" fill="${p.cost === 0 ? '#0D9488' : p.cost === 1 ? '#4F46E5' : '#D97706'}" fill-opacity="0.75"/><text x="${sx(p.x) + r + 3}" y="${sy(p.y) + 4 + ((i % 3) - 1) * 9}">${p.label}</text>`; });
svg += `<text x="${W - P}" y="${P - 20}" text-anchor="end" fill="#555">점 크기 = 상용 호출 비율 · 청록 로컬만 · 남색 상용만 · 주황 캐스케이드</text></svg>`;
fs.writeFileSync(path.join(ROOT, 'results/pareto.svg'), svg);
console.log(L.join('\n'));
