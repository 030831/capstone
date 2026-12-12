// 오답 원인 진단·처방 엔진(설계서 4-3절).
// 풀이 기록(AttemptRecord[])에서 병목 원인을 판정 규칙 8개(RX-*)로 찾고, 결정표 5행으로 다음 세트 요청을 정하고,
// 공식 문서체(~함. ~음. ~임. ~됨.) 기록 문장을 사실 값만 끼워 만든다.
// 순수 함수: 같은 입력이면 같은 출력. 시계·난수·네트워크를 쓰지 않는다.
import { SPEC } from './spec.data.js';

/**
 * @typedef {Object} AttemptRecord
 * @property {number} problemIndex
 * @property {string} form
 * @property {string|null} ask
 * @property {string|null} errorCode      첫 오답 보기의 errorCodes 값. 첫 시도에 맞혔으면 null
 * @property {0|1|2|3} promptStage
 * @property {string|null} sceneLayout
 * @property {'혼'|'말'|'시'|null} supportStamp
 * @property {number} n
 * @property {{taps:number, expected:number}|null} countTaps
 */
/** @typedef {'COUNT_SEQUENCE'|'LAYOUT_SENSITIVITY'|'RANGE_CEILING'|'QUESTION_POLARITY'|'CATEGORY_DISCRIMINATION'|'ATTRIBUTE_ATTENTION'|'QUANTITY_CONCEPT'|'PROMPT_DEPENDENCE'|'NONE'} Cause */

export const PRESCRIBER_VERSION = 'vm-prescriber-1';
export const RULE_IDS = Object.freeze(['RX-COUNT-SEQ', 'RX-LAYOUT', 'RX-RANGE', 'RX-POLARITY', 'RX-CATEGORY', 'RX-ATTRIBUTE', 'RX-QUANTITY', 'RX-PROMPT']);
export const MOVES = Object.freeze(['step_up', 'hold', 'hold_restructure', 'step_down']);
export const FORMAL_ENDING = /(함|음|임|됨)\.$/;

const ORDERED = [...SPEC.standards].sort((a, b) => a.order - b.order).filter((s) => s.generated).map((s) => s.code);
const STD_MAP = new Map(SPEC.standards.map((s) => [s.code, s]));
const RANGE_FIELD = { count: 'n', match: 'n', compare: 'n', split: 'total', join: 'sum', make10: 'a', exist: 'many' };
const SCATTERED = new Set(['scatter', 'row_wide']);
const STRUCTURED = new Set(['frame5', 'frame10', 'row_narrow', 'grid3']);
const FRAME_LAYOUTS = ['frame5', 'frame10'];
const DIFF_MIN = 0.25;
const EPS = 1e-9;
const RESTRUCTURE_NMAX = 5;

const stampOf = (r) => r.supportStamp ?? (r.promptStage === 0 ? '혼' : r.promptStage === 3 ? '시' : '말');
const isWrong = (r) => r.errorCode !== null && r.errorCode !== undefined;
const countCode = (records, code) => records.filter((r) => r.errorCode === code).length;
const wrongIn = (list) => list.filter(isWrong).length;

/**
 * 문항 DSL 객체에서 풀이 기록용 sceneLayout 을 결정론적으로 추출한다(설계서 4-3절 결함 7 보완).
 * 장면이 있는 문제는 scene.layout, 장면이 없는 문제(비교 등)는 정답 보기의 layout(없으면 첫 보기 또는 'single')으로 고정한다.
 */
export function attemptSceneLayout(problem) {
  if (!problem || typeof problem !== 'object') return 'single';
  if (problem.scene?.layout) return problem.scene.layout;
  const ansOpt = Array.isArray(problem.options) ? problem.options[problem.answer] : null;
  return ansOpt?.layout ?? problem.options?.[0]?.layout ?? 'single';
}

function levelUsesFrame(lv) {
  const used = [lv.sceneLayout, lv.refLayout, ...(lv.groupLayouts ?? []), ...(lv.optionLayouts ?? [])];
  return used.some((l) => FRAME_LAYOUTS.includes(l));
}

function hasValidComparePair(lv, lo, hi) {
  for (let a = lo; a <= hi; a++) {
    for (let b = lo; b <= hi; b++) {
      const d = Math.abs(a - b);
      if (d >= lv.minDiff && (lv.maxDiff == null || d <= lv.maxDiff)) return true;
    }
  }
  return false;
}

function levelSupportsRangeCap(standard, levelNum, cap) {
  const std = STD_MAP.get(standard);
  const lv = SPEC.levels[standard]?.[String(levelNum)];
  if (!std || !lv) return false;
  const field = RANGE_FIELD[std.form];
  const range = field ? lv[field] : null;
  if (!Array.isArray(range)) return false;
  const lo = range[0];
  const hi = Math.min(range[1], cap);
  if (hi - lo + 1 < 3) return false;
  if (std.form === 'compare' && !hasValidComparePair(lv, lo, hi)) return false;
  return true;
}

/** 판정 규칙 8개. 해당하는 것을 모두 모은다.
 *  현재 회차 단일 세트에 배치/수 범위 대조군이 한쪽뿐일 때(예: 2단계 틀 배치 수료 직후 3단계 자유 배치 진급)는
 *  같은 성취기준의 직전 회차 기록(priorRecords)을 병목 비교 표본에만 합산한다(점수·문장 집계는 현재 회차만 유지).
 */
function diagnose(records, c, m, priorRecords = []) {
  const total = records.length;
  const out = [];
  const share = (k) => (total ? k / total : 0);

  const off1 = countCode(records, 'COUNT_OFF_BY_ONE');
  const tapMismatch = records.filter((r) => r.errorCode === 'COUNT_OFF_BY_ONE' && r.countTaps && r.countTaps.taps !== r.countTaps.expected).length;
  if (off1 >= 2 && tapMismatch >= 1) out.push({ cause: 'COUNT_SEQUENCE', score: share(off1), evidence: { rule: 'RX-COUNT-SEQ', counts: { COUNT_OFF_BY_ONE: off1, tapMismatch } } });

  let sc = records.filter((r) => SCATTERED.has(r.sceneLayout));
  let st = records.filter((r) => STRUCTURED.has(r.sceneLayout));
  let layoutUsedPrior = false;
  if ((sc.length < 2 || st.length < 2) && priorRecords.length > 0) {
    const pooled = [...priorRecords, ...records];
    sc = pooled.filter((r) => SCATTERED.has(r.sceneLayout));
    st = pooled.filter((r) => STRUCTURED.has(r.sceneLayout));
    layoutUsedPrior = true;
  }
  if (sc.length >= 2 && st.length >= 2) {
    const d = wrongIn(sc) / sc.length - wrongIn(st) / st.length;
    if (d >= DIFF_MIN - EPS) {
      out.push({
        cause: 'LAYOUT_SENSITIVITY',
        score: d,
        usedPrior: layoutUsedPrior,
        evidence: { rule: 'RX-LAYOUT', counts: { scatteredItems: sc.length, scatteredWrong: wrongIn(sc), structuredItems: st.length, structuredWrong: wrongIn(st) } },
      });
    }
  }

  let hi = records.filter((r) => r.n >= 6);
  let lo = records.filter((r) => r.n >= 1 && r.n <= 5);
  let rangeUsedPrior = false;
  if ((hi.length < 2 || lo.length < 2) && priorRecords.length > 0) {
    const pooled = [...priorRecords, ...records];
    hi = pooled.filter((r) => r.n >= 6);
    lo = pooled.filter((r) => r.n >= 1 && r.n <= 5);
    rangeUsedPrior = true;
  }
  if (hi.length >= 2 && lo.length >= 2) {
    const d = wrongIn(hi) / hi.length - wrongIn(lo) / lo.length;
    if (d >= DIFF_MIN - EPS) {
      out.push({
        cause: 'RANGE_CEILING',
        score: d,
        usedPrior: rangeUsedPrior,
        evidence: { rule: 'RX-RANGE', counts: { highItems: hi.length, highWrong: wrongIn(hi), lowItems: lo.length, lowWrong: wrongIn(lo) } },
      });
    }
  }

  const polarity = countCode(records, 'COMPARE_OTHER_GROUP');
  if (polarity >= 2) out.push({ cause: 'QUESTION_POLARITY', score: share(polarity), evidence: { rule: 'RX-POLARITY', counts: { COMPARE_OTHER_GROUP: polarity } } });

  const sameCat = countCode(records, 'OBJECT_SAME_CATEGORY');
  if (sameCat >= 2) out.push({ cause: 'CATEGORY_DISCRIMINATION', score: share(sameCat), evidence: { rule: 'RX-CATEGORY', counts: { OBJECT_SAME_CATEGORY: sameCat } } });

  const otherCat = countCode(records, 'OBJECT_OTHER_CATEGORY');
  const sameNot = countCode(records, 'SAME_NOT_DIFFERENT');
  if (otherCat + sameNot >= 2) out.push({ cause: 'ATTRIBUTE_ATTENTION', score: share(otherCat + sameNot), evidence: { rule: 'RX-ATTRIBUTE', counts: { OBJECT_OTHER_CATEGORY: otherCat, SAME_NOT_DIFFERENT: sameNot } } });

  const qty = countCode(records, 'QUANTITY_KIND_MIXED');
  if (qty >= 2) out.push({ cause: 'QUANTITY_CONCEPT', score: share(qty), evidence: { rule: 'RX-QUANTITY', counts: { QUANTITY_KIND_MIXED: qty } } });

  if (c >= 6 && m >= 3) out.push({ cause: 'PROMPT_DEPENDENCE', score: share(m), evidence: { rule: 'RX-PROMPT', counts: { firstTryCorrect: c, modelStamps: m } } });

  // 점수 내림차순, 같으면 규칙 순서(안정 정렬)
  return out.map((b, i) => [b, i]).sort((a, b) => b[0].score - a[0].score || a[1] - b[1]).map(([b]) => ({ ...b, score: Math.round(b.score * 1000) / 1000 }));
}

function baseNext(current, standard, level, constraints) {
  const next = { standard, level, seed: current.seed + 1, favorites: [...(current.favorites ?? [])], constraints, plan: null };
  if (Array.isArray(current.library)) next.library = [...current.library];
  if (current.assetPolicy) next.assetPolicy = current.assetPolicy;
  if (current.viewport) next.viewport = { ...current.viewport };
  return next;
}

function stepDownDecision(current, idx, keep) {
  const { standard, level } = current;
  if (level > 1) return { move: 'step_down', next: baseNext(current, standard, level - 1, keep), detail: 'down' };
  if (idx > 0) return { move: 'step_down', next: baseNext(current, ORDERED[idx - 1], 3, keep), detail: 'down' };
  return { move: 'step_down', next: baseNext(current, standard, level, keep), detail: 'bottom' };
}

/** 결정표 5행(위에서부터 처음 맞는 행 하나 — 단조성 역전 0쌍 보장) */
function decide(current, c, m, primary) {
  const { standard, level } = current;
  const idx = ORDERED.indexOf(standard);
  const keep = { ...(current.constraints ?? {}) };
  if (c >= 7 && m === 0) {
    const { nMax: _n, ...up } = keep;
    if (level < 3) return { move: 'step_up', next: baseNext(current, standard, level + 1, up), detail: 'up' };
    if (idx >= 0 && idx < ORDERED.length - 1) return { move: 'step_up', next: baseNext(current, ORDERED[idx + 1], 1, up), detail: 'up' };
    return { move: 'step_up', next: baseNext(current, standard, level, up), detail: 'top' };
  }
  if (c >= 5 && c <= 6 && m < 3) return { move: 'hold', next: baseNext(current, standard, level, keep), detail: 'same' };
  if (c <= 4 && m < 3 && (primary === 'LAYOUT_SENSITIVITY' || primary === 'RANGE_CEILING')) {
    if (primary === 'RANGE_CEILING') {
      for (let l = level; l >= 1; l--) {
        if (levelSupportsRangeCap(standard, l, RESTRUCTURE_NMAX)) {
          return {
            move: 'hold_restructure',
            next: baseNext(current, standard, l, { ...keep, nMax: RESTRUCTURE_NMAX }),
            detail: l === level ? 'range_same' : 'range_down',
          };
        }
      }
      return stepDownDecision(current, idx, keep);
    }
    for (let l = level - 1; l >= 1; l--) {
      if (levelUsesFrame(SPEC.levels[standard][String(l)])) return { move: 'hold_restructure', next: baseNext(current, standard, l, keep), detail: 'layout_down' };
    }
    return { move: 'hold_restructure', next: baseNext(current, standard, level, keep), detail: 'layout_same' };
  }
  if (c <= 3 || m >= 3) {
    return stepDownDecision(current, idx, keep);
  }
  return { move: 'hold', next: baseNext(current, standard, level, keep), detail: 'same' };
}

function causeSentence(b, facts) {
  if (!b) return '반복되는 오답 유형은 관찰되지 않았음.';
  const k = b.evidence.counts;
  switch (b.cause) {
    case 'COUNT_SEQUENCE': return `하나 차이 오답이 ${k.COUNT_OFF_BY_ONE}회 관찰되었으며 세기 누름 수가 목표 수와 다른 문항이 ${k.tapMismatch}개였음.`;
    case 'LAYOUT_SENSITIVITY': return `${b.usedPrior ? '직전 회차를 포함한 ' : ''}흩어진 배치 ${k.scatteredItems}문항 중 ${k.scatteredWrong}문항, 틀 배치 ${k.structuredItems}문항 중 ${k.structuredWrong}문항에서 오답이 관찰되었음.`;
    case 'RANGE_CEILING': return `${b.usedPrior ? '직전 회차를 포함한 ' : ''}여섯 이상의 수 ${k.highItems}문항 중 ${k.highWrong}문항, 다섯 이하의 수 ${k.lowItems}문항 중 ${k.lowWrong}문항에서 오답이 관찰되었음.`;
    case 'QUESTION_POLARITY': return `묻는 쪽과 반대 모음을 고른 오답이 ${k.COMPARE_OTHER_GROUP}회 관찰되었음.`;
    case 'CATEGORY_DISCRIMINATION': return `같은 분류의 다른 사물을 고른 오답이 ${k.OBJECT_SAME_CATEGORY}회 관찰되었음.`;
    case 'ATTRIBUTE_ATTENTION': return `다른 분류의 사물이나 서로 같은 사물을 고른 오답이 ${k.OBJECT_OTHER_CATEGORY + k.SAME_NOT_DIFFERENT}회 관찰되었음.`;
    case 'QUANTITY_CONCEPT': return `없음, 하나, 여럿을 바꾸어 고른 오답이 ${k.QUANTITY_KIND_MIXED}회 관찰되었음.`;
    case 'PROMPT_DEPENDENCE': return `첫 시도 해결은 ${facts.firstTryCorrect}문항이었으나 시범 도움이 ${k.modelStamps}회 기록되었음.`;
    default: return '반복되는 오답 유형은 관찰되지 않았음.';
  }
}

function moveSentence(d) {
  const n = d.next;
  switch (d.detail) {
    case 'up': return `다음 차시에는 ${n.standard} ${n.level}단계로 올려 제시할 예정임.`;
    case 'top': return `다음 차시에는 가장 높은 단계인 ${n.standard} ${n.level}단계를 새 문항으로 유지할 예정임.`;
    case 'range_same': return `다음 차시에는 같은 단계에서 ${n.constraints.nMax} 이하의 수로 다시 제시할 예정임.`;
    case 'range_down': return `다음 차시에는 ${n.level}단계에서 ${n.constraints.nMax} 이하의 수로 다시 제시할 예정임.`;
    case 'layout_down': return `다음 차시에는 틀 배치를 쓰는 ${n.level}단계로 다시 제시할 예정임.`;
    case 'layout_same': return '다음 차시에는 같은 단계에서 새 문항으로 다시 제시하고 배치에 따른 차이를 다시 확인할 예정임.';
    case 'down': return `다음 차시에는 ${n.standard} ${n.level}단계로 낮추어 제시할 예정임.`;
    case 'bottom': return `다음 차시에는 가장 쉬운 단계인 ${n.standard} ${n.level}단계를 새 문항으로 다시 제시할 예정임.`;
    default: return '다음 차시에는 같은 단계에서 새 문항으로 다시 제시할 예정임.';
  }
}

/**
 * @param {AttemptRecord[]} records
 * @param {import('./compiler.js').CompileRequest} current
 * @param {{ priorRecords?: AttemptRecord[] }} [options]
 */
export function prescribe(records, current, options = {}) {
  if (!Array.isArray(records)) throw new TypeError('records 는 배열이어야 함');
  if (!current || !ORDERED.includes(current.standard) || ![1, 2, 3].includes(current.level) || !Number.isSafeInteger(current.seed) || current.seed < 0) {
    throw new TypeError('current 는 생성형 성취기준·수준·0 이상의 안전 정수 씨앗을 가진 CompileRequest 여야 함');
  }
  const priorRecords = Array.isArray(options?.priorRecords) ? options.priorRecords : [];
  const total = records.length;
  const c = records.filter((r) => !isWrong(r)).length;
  const stamps = { 혼: 0, 말: 0, 시: 0 };
  for (const r of records) stamps[stampOf(r)]++;
  const m = stamps.시;
  const errorCounts = {};
  for (const r of records) if (isWrong(r)) errorCounts[r.errorCode] = (errorCounts[r.errorCode] ?? 0) + 1;
  const sortedCounts = Object.fromEntries(Object.entries(errorCounts).sort(([a], [b]) => a.localeCompare(b)));

  const rawBottlenecks = diagnose(records, c, m, priorRecords);
  const bottlenecks = rawBottlenecks.map(({ usedPrior: _u, ...rest }) => rest);
  const primaryCause = bottlenecks[0]?.cause ?? 'NONE';
  const d = decide(current, c, m, primaryCause);
  const recordFacts = { standard: current.standard, level: current.level, total, firstTryCorrect: c, stamps, errorCounts: sortedCounts, primaryCause, move: d.move };
  const sentences = [
    `${current.standard} ${current.level}단계 ${total}문항 중 ${c}문항을 첫 시도에 해결함.`,
    `도움 기록은 혼자 해결 ${stamps.혼}회, 말로 안내 ${stamps.말}회, 시범 ${stamps.시}회로 집계됨.`,
    causeSentence(rawBottlenecks[0], recordFacts),
    moveSentence(d),
  ];
  return { bottlenecks, move: d.move, next: d.next, recordFacts, sentences };
}
