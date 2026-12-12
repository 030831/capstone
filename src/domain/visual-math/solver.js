// 결정론 솔버(설계서 4-2절). 계획 없이 세트를 만들거나(solve), 계획이 정한 칸은 그대로 두고 나머지를 씨앗으로 채운다(fill).
// 동작 기준은 계획 부속의 참고 생성기다(같은 출력일 필요는 없고 잠긴 검사기를 통과하는 것이 조건).
// 순수 ESM — 시계·네트워크·node:* 를 쓰지 않는다. 같은 입력이면 같은 출력.
import { SPEC } from './spec.data.js';
import { verifiedLibrary } from './assetRegistry.js';

export const SET_SIZE = 8;
const POOL_MIN = 4;
const MIN_MAIN_KINDS = 3;
const MAX_ATTEMPTS = 400;

const OBJ = new Map(SPEC.objects.map((o) => [o.id, o]));
const STD = new Map(SPEC.standards.map((s) => [s.code, s]));
const CONF = new Map();
SPEC.confusable.forEach((group, i) => group.forEach((id) => CONF.set(id, i)));
const clash = (a, b) => a !== b && CONF.has(a) && CONF.get(a) === CONF.get(b);

/** 솔버가 세트를 만들 수 없을 때. code: NOT_ENOUGH_OBJECTS | FAVORITE_UNUSABLE | CONSTRAINT_UNSAT | GENERATION_FAILED | BAD_REQUEST */
export class SolveError extends Error {
  constructor(code, message, objectIds = null) {
    super(message);
    this.name = 'SolveError';
    this.code = code;
    if (objectIds) this.objectIds = objectIds;
  }
}

// ----- 씨앗으로 정해지는 난수 -----
function hash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function rngOf(seed, index, attempt) {
  let a = hash(`${seed}:${index}:${attempt}`);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const sample = (rng, arr, k) => shuffle(rng, arr).slice(0, k);
const scatterSeed = (rng) => int(rng, 1, 2147483646);
const withSeed = (rng, g) => (g.layout === 'scatter' ? { ...g, seed: scatterSeed(rng) } : g);

// ----- 문장 -----
function batchim(w) { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0; }
const josa = (w) => (batchim(w) ? '이' : '가');
export function renderSentence(key, o) {
  return SPEC.sentences[key]
    .replaceAll('{obj}{iga}', o.ko + josa(o.ko))
    .replaceAll('{unit}{iga}', o.unit + josa(o.unit))
    .replaceAll('{obj}', o.ko)
    .replaceAll('{unit}', o.unit);
}
/** 모르는 사물 id 가 계획에 들어와도 세트 모양은 만든다(검증기가 T4 로 잡는다). */
const objOf = (id) => OBJ.get(id) ?? { id, ko: String(id), unit: '개', category: null, art: null, en: '' };

// ----- 주 사물 -----
function favOf(favorites, library) {
  const lib = new Set(library);
  return favorites.filter((id, i) => lib.has(id) && favorites.indexOf(id) === i);
}
function canBeMain(id, std, lv, library) {
  const o = objOf(id);
  const others = library.filter((x) => x !== id && !clash(x, id));
  if (std.form === 'same') {
    const sameCat = lv.distractor === 'same_category';
    const cands = others.filter((x) => (objOf(x).category === o.category) === sameCat);
    return cands.length >= lv.optionCount - 1;
  }
  if ((std.form === 'match' && lv.optionObj === 'different') || (std.form === 'compare' && lv.groupObjs === 'different')) return others.length >= 1;
  return true;
}

// ----- 수를 고르는 보기 -----
// 범위 안의 ±1 을 먼저, 모자라면 ±2. 계획이 범위 밖 정답을 주면 범위 밖 값으로라도 채워 검증기가 잡게 한다.
function numericOptions(rng, ans, count, range) {
  const ok = (v) => v >= range[0] && v <= range[1];
  const d1 = [ans - 1, ans + 1].filter(ok);
  const d2 = [ans - 2, ans + 2].filter(ok);
  const need = count - 1;
  let wrong;
  if (need <= d1.length) wrong = sample(rng, d1, need);
  else if (d1.length + d2.length >= need) wrong = [...d1, ...sample(rng, d2, need - d1.length)];
  else {
    const extra = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 3, ans + 4].filter((v) => v >= 1 && !d1.includes(v) && !d2.includes(v));
    wrong = [...d1, ...d2, ...extra].slice(0, need);
  }
  const values = shuffle(rng, [ans, ...wrong]);
  return {
    values,
    answer: values.indexOf(ans),
    codes: values.map((v) => (v === ans ? null : Math.abs(v - ans) === 1 ? 'COUNT_OFF_BY_ONE' : Math.abs(v - ans) === 2 ? 'COUNT_OFF_BY_TWO' : null)),
  };
}
const inner = (n) => (n <= 5 ? 'row_narrow' : 'frame10');

function comparePairs(lv) {
  const pairs = [];
  for (let a = lv.n[0]; a <= lv.n[1]; a++) for (let b = lv.n[0]; b <= lv.n[1]; b++) {
    const d = Math.abs(a - b);
    if (d >= lv.minDiff && (lv.maxDiff == null || d <= lv.maxDiff)) pairs.push([a, b]);
  }
  return pairs;
}

// ----- 제약(nMax · asks) 적용 -----
const RANGE_FIELD = { count: 'n', match: 'n', compare: 'n', split: 'total', join: 'sum', make10: 'a', exist: 'many' };
function constrainLevel(std, lv, constraints) {
  const out = { ...lv };
  const nMax = constraints?.nMax;
  if (nMax != null) {
    if (!Number.isInteger(nMax) || nMax < 1) throw new SolveError('CONSTRAINT_UNSAT', `nMax 는 1 이상의 정수여야 함: ${nMax}`);
    const field = RANGE_FIELD[std.form];
    const range = field ? lv[field] : null;
    if (Array.isArray(range)) {
      if (nMax < range[0]) throw new SolveError('CONSTRAINT_UNSAT', `nMax ${nMax} < ${field} 최솟값 ${range[0]}`);
      out[field] = [range[0], Math.min(range[1], nMax)];
    }
    if (std.form === 'compare' && comparePairs(out).length === 0) throw new SolveError('CONSTRAINT_UNSAT', `nMax ${nMax} 에서 차이 ${lv.minDiff} 이상인 두 모음을 만들 수 없음`);
  }
  let askChoices = lv.asks ?? [null];
  const asks = constraints?.asks;
  if (Array.isArray(asks) && asks.length && lv.asks) {
    askChoices = lv.asks.filter((a) => asks.includes(a));
    if (askChoices.length === 0) throw new SolveError('CONSTRAINT_UNSAT', `묻는 말 ${asks} 가 이 수준(${lv.asks})에 없음`);
  }
  return { lv: out, askChoices };
}

// ----- 문제 하나 -----
function makeProblem(rng, ctx, mainObj, forcedN) {
  const { std, lv, askChoices, lib: library, existKey } = ctx;
  const o = objOf(mainObj);
  const others = library.filter((id) => id !== mainObj && !clash(id, mainObj));
  const base = { form: std.form, ask: null, mainObj };
  const has = forcedN !== undefined && forcedN !== null;

  switch (std.form) {
    case 'count': {
      const n = has ? forcedN : int(rng, ...lv.n);
      const q = numericOptions(rng, n, lv.optionCount, lv.optionRange);
      return { ...base, text: renderSentence('count', o),
        scene: { layout: lv.sceneLayout, equation: null, groups: [withSeed(rng, { role: 'main', obj: mainObj, n, layout: lv.sceneLayout })] },
        options: q.values.map((v) => ({ kind: lv.optionKind, n: v })), answer: q.answer, errorCodes: q.codes };
    }
    case 'match': {
      const n = has ? forcedN : int(rng, ...lv.n);
      const q = numericOptions(rng, n, lv.optionCount, lv.optionRange);
      const optObj = lv.optionObj === 'same' ? mainObj : pick(rng, others);
      return { ...base, text: renderSentence('match', o),
        scene: { layout: lv.refLayout, equation: null, groups: [{ role: 'ref', obj: mainObj, n, layout: lv.refLayout }] },
        options: q.values.map((v) => withSeed(rng, { kind: 'group', obj: optObj, n: v, layout: pick(rng, lv.optionLayouts) })),
        answer: q.answer, errorCodes: q.codes };
    }
    case 'compare': {
      const all = comparePairs(lv);
      const pairs = has ? all.filter(([a]) => a === forcedN) : all;
      const [a, b] = pairs.length ? pick(rng, pairs) : [forcedN, forcedN + lv.minDiff];
      const ask = pick(rng, askChoices);
      const obj2 = lv.groupObjs === 'same' ? mainObj : pick(rng, others);
      const layouts = lv.layoutsDiffer ? shuffle(rng, lv.groupLayouts).slice(0, 2) : [lv.groupLayouts[0], lv.groupLayouts[0]];
      const answer = ask === 'more' ? (a > b ? 0 : 1) : (a < b ? 0 : 1);
      return { ...base, ask, text: renderSentence(`compare.${ask}`, o), scene: null,
        options: [withSeed(rng, { kind: 'group', obj: mainObj, n: a, layout: layouts[0] }), withSeed(rng, { kind: 'group', obj: obj2, n: b, layout: layouts[1] })],
        answer, errorCodes: [0, 1].map((i) => (i === answer ? null : 'COMPARE_OTHER_GROUP')) };
    }
    case 'split': {
      const total = has ? forcedN : int(rng, ...lv.total);
      const shown = total >= 2 ? int(rng, 1, total - 1) : 1;
      const q = numericOptions(rng, total - shown, lv.optionCount, lv.optionRange);
      return { ...base, text: renderSentence('split', o),
        scene: { layout: 'split', equation: null, groups: [
          { role: 'whole', obj: mainObj, n: total, layout: inner(total) },
          { role: 'part', obj: mainObj, n: shown, layout: inner(shown) },
          { role: 'blank' }] },
        options: q.values.map((v) => ({ kind: lv.optionKind, n: v })), answer: q.answer, errorCodes: q.codes };
    }
    case 'join': {
      const sum = has ? forcedN : int(rng, ...lv.sum);
      const a = sum >= 2 ? int(rng, 1, sum - 1) : 1;
      const b = sum - a;
      const q = numericOptions(rng, sum, lv.optionCount, lv.optionRange);
      return { ...base, text: renderSentence('join', o),
        scene: { layout: 'pair', equation: lv.equation ? `${a} + ${b} = □` : null, groups: [
          { role: 'left', obj: mainObj, n: a, layout: inner(a) },
          { role: 'right', obj: mainObj, n: b, layout: inner(b) }] },
        options: q.values.map((v) => ({ kind: lv.optionKind, n: v })), answer: q.answer, errorCodes: q.codes };
    }
    case 'make10': {
      const a = has ? forcedN : int(rng, ...lv.a);
      const q = numericOptions(rng, 10 - a, lv.optionCount, lv.optionRange);
      return { ...base, text: renderSentence('make10', o),
        scene: { layout: lv.sceneLayout, equation: lv.equation ? `${a} + □ = 10` : null,
          groups: [withSeed(rng, { role: 'main', obj: mainObj, n: a, layout: lv.sceneLayout })] },
        options: q.values.map((v) => ({ kind: lv.optionKind, n: v })), answer: q.answer, errorCodes: q.codes };
    }
    case 'same': {
      const ask = pick(rng, askChoices);
      const sameCat = lv.distractor === 'same_category';
      const cands = others.filter((id) => (objOf(id).category === o.category) === sameCat);
      if (ask === 'same') {
        const chosen = [];
        for (const id of shuffle(rng, cands)) { if (chosen.length === lv.optionCount - 1) break; if (!chosen.some((c) => clash(c, id))) chosen.push(id); }
        const ids = shuffle(rng, [mainObj, ...chosen]);
        const answer = ids.indexOf(mainObj);
        return { ...base, ask, text: renderSentence('same.same', o),
          scene: { layout: 'single', equation: null, groups: [{ role: 'ref', obj: mainObj, n: 1, layout: 'single' }] },
          options: ids.map((id) => ({ kind: 'object', obj: id })), answer,
          errorCodes: ids.map((id) => (id === mainObj ? null : sameCat ? 'OBJECT_SAME_CATEGORY' : 'OBJECT_OTHER_CATEGORY')) };
      }
      const odd = cands.length ? pick(rng, cands) : (others[0] ?? mainObj);
      const ids = shuffle(rng, [odd, ...Array(lv.optionCount - 1).fill(mainObj)]);
      const answer = ids.indexOf(odd);
      return { ...base, ask, text: renderSentence('same.different', o), scene: null,
        options: ids.map((id) => ({ kind: 'object', obj: id })), answer,
        errorCodes: ids.map((_, i) => (i === answer ? null : 'SAME_NOT_DIFFERENT')) };
    }
    case 'exist': {
      const ask = pick(rng, askChoices);
      const k = lv.many ? (has ? forcedN : int(rng, ...lv.many)) : null;
      const set = existKey === 'none,some' ? [0, 1] : existKey === 'one,many' ? [1, k] : [0, 1, k];
      const ns = shuffle(rng, set);
      const want = ask === 'none' ? 0 : ask === 'one' || ask === 'some' ? 1 : k;
      const answer = ns.indexOf(want);
      return { ...base, ask, text: renderSentence(`exist.${ask}`, o), scene: null,
        options: ns.map((n) => ({ kind: 'tray', obj: mainObj, n })), answer,
        errorCodes: ns.map((_, i) => (i === answer ? null : 'QUANTITY_KIND_MIXED')) };
    }
    default: throw new SolveError('BAD_REQUEST', `모르는 형식: ${std.form}`);
  }
}
// 같은 문제인지 가리는 열쇠(흩어짐의 seed 는 보지 않는다)
const optKey = (x) => [x.kind, x.obj ?? '', x.n ?? '', x.layout ?? ''].join(':');
const keyOf = (p) => JSON.stringify([p.mainObj, p.ask, (p.scene?.groups ?? []).map((g) => [g.role, g.obj, g.n]), p.options.map(optKey).sort()]);

function normalize(request) {
  if (!request || typeof request !== 'object') throw new SolveError('BAD_REQUEST', '요청이 객체가 아님');
  const std = STD.get(request.standard);
  if (!std || !std.generated) throw new SolveError('BAD_REQUEST', `만드는 성취기준이 아님: ${request.standard}`);
  const level = request.level;
  if (![1, 2, 3].includes(level)) throw new SolveError('BAD_REQUEST', `수준은 1, 2, 3 가운데 하나: ${level}`);
  const seed = request.seed;
  if (!Number.isInteger(seed)) throw new SolveError('BAD_REQUEST', `씨앗은 정수: ${seed}`);
  const favorites = Array.isArray(request.favorites) ? request.favorites.slice() : [];
  const library = Array.isArray(request.library) ? request.library.slice() : verifiedLibrary({ allowLegacy: true });
  const constraints = request.constraints ?? {};
  return { std, level, seed, favorites, library, constraints };
}

function planEntries(plan) {
  const map = new Map();
  for (const p of plan?.problems ?? []) {
    if (p && Number.isInteger(p.index) && p.index >= 0 && p.index < SET_SIZE && !map.has(p.index)) map.set(p.index, p);
  }
  return map;
}

function build(request, plan) {
  const { std, level, seed, favorites, library, constraints } = normalize(request);
  const lv0 = SPEC.levels[std.code][String(level)];
  const avoid = new Set(constraints.avoidObjects ?? []);
  const lib = library.filter((id) => !avoid.has(id));
  if (lib.length === 0) throw new SolveError('CONSTRAINT_UNSAT', '피할 사물을 빼고 나니 쓸 수 있는 사물이 없음');
  const { lv, askChoices } = constrainLevel(std, lv0, constraints);
  // exist 의 칸 구성은 제약으로 asks 를 좁혀도 원래 수준의 구성(lv0.asks)을 따른다.
  const ctx = { std, lv, askChoices, lib, existKey: (lv0.asks ?? []).join(',') };
  const fav = favOf(favorites, lib);
  const usable = lib.filter((id) => canBeMain(id, std, lv, lib));
  if (usable.length < MIN_MAIN_KINDS) {
    const code = avoid.size ? 'CONSTRAINT_UNSAT' : 'NOT_ENOUGH_OBJECTS';
    throw new SolveError(code, `주 사물로 쓸 수 있는 사물이 ${usable.length}가지뿐임(세 가지 이상 필요)`);
  }
  const unusableFav = fav.filter((id) => !usable.includes(id));
  const pool = fav.length >= POOL_MIN ? fav.filter((id) => usable.includes(id)) : usable;
  if (unusableFav.length > 0 && (fav.length < POOL_MIN || pool.length < MIN_MAIN_KINDS)) {
    throw new SolveError('FAVORITE_UNUSABLE', `관심 사물 ${unusableFav.join(', ')}로는 이 수준의 문제를 만들 수 없음`, unusableFav);
  }
  const forced = fav.length > 0 && fav.length < POOL_MIN ? fav : [];
  const planned = planEntries(plan);

  const problems = [];
  for (let i = 0; i < SET_SIZE; i++) {
    const entry = planned.get(i);
    let chosen = null;
    let firstTry = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !chosen; attempt++) {
      const rng = rngOf(seed, i, attempt);
      const mainObj = entry?.mainObj ?? forced[i] ?? pick(rng, pool);
      const p = makeProblem(rng, ctx, mainObj, entry?.n);
      if (!firstTry) firstTry = p;
      const prev = problems[i - 1]; const prev2 = problems[i - 2];
      if (prev && keyOf(prev) === keyOf(p)) continue;
      if (prev && prev2 && prev.answer === p.answer && prev2.answer === p.answer) continue;
      const used = new Set(problems.map((x) => x.mainObj));
      if (!entry?.mainObj && !forced[i] && used.size < MIN_MAIN_KINDS && SET_SIZE - i <= MIN_MAIN_KINDS - used.size && used.has(p.mainObj)) continue;
      chosen = p;
    }
    if (!chosen) {
      // 계획이 고정한 칸 때문에 세트 규칙을 지킬 수 없으면 첫 시도를 그대로 둔다(검증기가 위반으로 잡아 재계획·폴백으로 넘어간다).
      if (entry) chosen = firstTry;
      else throw new SolveError('GENERATION_FAILED', `문제 ${i + 1}을 만들지 못함: ${std.code} 수준 ${level} 씨앗 ${seed}`);
    }
    problems.push(chosen);
  }
  return { standard: std.code, level, seed, favorites, library: lib, problems };
}

/** 계획 없이 결정론으로 세트를 만든다. @returns {import('./compiler.js').VisualProblemSetDSL} */
export function solve(request) {
  return build(request, null);
}

/** 계획(PlanHint 또는 PlanResult)이 준 칸(mainObj, n)은 그대로 두고 나머지는 씨앗으로 채운다. */
export function fill(request, plan) {
  return build(request, plan);
}
