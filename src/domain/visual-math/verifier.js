// 세트 검증기(설계서 4-2절). 잠긴 검사기 check-problems.mjs 의 세트 단위 검사(checkSet)와 같은 판정을 낸다.
// rule id·where·msg 모양과 순서가 같아야 한다(tests/visual-math-verifier.test.mjs 가 변이 세트로 대조).
// 모아 보기(--aggregate)와 표준 입력(--expect standard) 검사는 옮기지 않는다 — 잠긴 검사기를 직접 실행한다.
// 순수 ESM — node:* 를 쓰지 않는다.
import { SPEC, VERIFIER_VERSION } from './spec.data.js';

export { VERIFIER_VERSION };

const POOL_MIN = 4;
const MIN_MAIN_KINDS = 3;
const SET_SIZE = 8;
const ASKS = { count: [null], match: [null], split: [null], join: [null], make10: [null], compare: ['more', 'fewer'], same: ['same', 'different'], exist: ['none', 'some', 'one', 'many'] };
const LAYOUTS = ['single', 'row_wide', 'row_narrow', 'frame5', 'frame10', 'scatter', 'split', 'pair'];
const KEYS = {
  set: ['standard', 'level', 'seed', 'favorites', 'library', 'problems'],
  problem: ['form', 'ask', 'mainObj', 'text', 'scene', 'options', 'answer', 'errorCodes'],
  scene: ['layout', 'equation', 'groups'],
  option: { dots: ['kind', 'n'], numeral: ['kind', 'n'], group: ['kind', 'obj', 'n', 'layout'], object: ['kind', 'obj'], tray: ['kind', 'obj', 'n'] },
};

/** 스펙 원본(SPEC)을 검증기가 쓰는 색인 모양(Map)으로 바꾼다. 잠긴 검사기 loadSpec 의 반환 모양과 같다(dir 제외). */
export function buildSpecIndex(spec = SPEC) {
  const confusable = new Map();
  spec.confusable.forEach((group, gi) => group.forEach((id) => confusable.set(id, gi)));
  return {
    standards: new Map(spec.standards.map((s) => [s.code, s])),
    generatedCodes: spec.standards.filter((s) => s.generated).map((s) => s.code),
    levels: spec.levels,
    sentences: spec.sentences,
    errorCodes: spec.errorCodes,
    objects: new Map(spec.objects.map((o) => [o.id, o])),
    objectOrder: spec.objects.map((o) => o.id),
    confusable,
  };
}
const DEFAULT_INDEX = buildSpecIndex(SPEC);
const asIndex = (spec) => (!spec ? DEFAULT_INDEX : spec.objects instanceof Map ? spec : buildSpecIndex(spec));

// ---------- 작은 도구 ----------
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isStr = (x) => typeof x === 'string' && x.length > 0;
const isInt = (x) => typeof x === 'number' && Number.isInteger(x);
const inRange = (v, [lo, hi]) => isInt(v) && v >= lo && v <= hi;
const innerLayout = (n) => (n <= 5 ? 'row_narrow' : 'frame10');

function hasBatchim(word) {
  const ch = word.charCodeAt(word.length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return false;
  return (ch - 0xac00) % 28 !== 0;
}
const iga = (word) => (hasBatchim(word) ? '이' : '가');
function renderSentence(template, obj) {
  return template
    .replaceAll('{obj}{iga}', obj.ko + iga(obj.ko))
    .replaceAll('{unit}{iga}', obj.unit + iga(obj.unit))
    .replaceAll('{obj}', obj.ko)
    .replaceAll('{unit}', obj.unit);
}
function favoritesInLibrary(favorites, library) {
  const lib = new Set(library);
  const fav = [];
  for (const id of favorites) if (lib.has(id) && !fav.includes(id)) fav.push(id);
  return fav;
}
export function computePool(favorites, library) {
  const fav = favoritesInLibrary(favorites, library);
  return fav.length >= POOL_MIN ? fav : library.slice();
}
const extraKeys = (obj, allowed) => Object.keys(obj).filter((k) => !allowed.includes(k));
const missingKeys = (obj, required) => required.filter((k) => !(k in obj));

// ---------- 1. 모양 검사 ----------
function shapeOfProblem(p, spec, lib, add) {
  if (!isObj(p)) { add('T1', '문제가 객체가 아니다'); return false; }
  let ok = true;
  const bad = (rule, msg) => { ok = false; add(rule, msg); };
  for (const k of extraKeys(p, KEYS.problem)) bad('K1', `문제에 정해지지 않은 칸이 있다: ${k}`);
  for (const k of missingKeys(p, KEYS.problem)) bad('T2', `문제에 칸이 없다: ${k}`);
  if (!ok) return false;
  if (!(p.form in ASKS)) { bad('P1', `모르는 형식: ${p.form}`); return false; }
  if (!ASKS[p.form].includes(p.ask)) bad('T3', `형식 ${p.form}의 ask 로 쓸 수 없는 값: ${JSON.stringify(p.ask)}`);
  const objOk = (id, where) => {
    if (!isStr(id)) return bad('T4', `${where}의 obj 가 비어 있거나 문자열이 아니다`);
    if (!spec.objects.has(id)) return bad('T4', `${where}의 obj ${id} 가 objects.json 에 없다`);
    if (!lib.has(id)) bad('S6', `${where}의 사물 ${id} 가 쓸 수 있는 사물 목록에 없다`);
  };
  objOk(p.mainObj, 'mainObj');
  if (typeof p.text !== 'string') bad('T5', 'text 가 문자열이 아니다');
  if (p.scene !== null) {
    if (!isObj(p.scene)) bad('T6', 'scene 은 null 이거나 객체여야 한다');
    else {
      for (const k of extraKeys(p.scene, KEYS.scene)) bad('K1', `장면에 정해지지 않은 칸이 있다: ${k}`);
      for (const k of missingKeys(p.scene, KEYS.scene)) bad('T2', `장면에 칸이 없다: ${k}`);
      if (!LAYOUTS.includes(p.scene.layout)) bad('T7', `모르는 장면 배치: ${p.scene.layout}`);
      if (!(p.scene.equation === null || typeof p.scene.equation === 'string')) bad('T5', 'equation 은 null 이거나 문자열이어야 한다');
      if (!Array.isArray(p.scene.groups) || p.scene.groups.length === 0) bad('T6', 'groups 는 비어 있지 않은 배열이어야 한다');
      else p.scene.groups.forEach((g, i) => {
        const where = `장면 모음 ${i + 1}`;
        if (!isObj(g)) return bad('T6', `${where}가 객체가 아니다`);
        if (g.role === 'blank') { if (Object.keys(g).length !== 1) bad('K2', '빈 곳(blank)에는 role 말고 다른 칸이 있으면 안 된다'); return; }
        const allowed = g.layout === 'scatter' ? ['role', 'obj', 'n', 'layout', 'seed'] : ['role', 'obj', 'n', 'layout'];
        for (const k of extraKeys(g, allowed)) bad('K1', `${where}에 정해지지 않은 칸이 있다: ${k}`);
        for (const k of missingKeys(g, allowed)) bad('T2', `${where}에 칸이 없다: ${k}`);
        if (!isStr(g.role)) bad('T5', `${where}의 role 이 없다`);
        objOk(g.obj, where);
        if (!isInt(g.n) || g.n < 1) bad('T8', `${where}의 n 은 1 이상의 정수여야 한다: ${JSON.stringify(g.n)}`);
        if (!LAYOUTS.includes(g.layout)) bad('T7', `${where}의 배치를 모른다: ${g.layout}`);
        if (g.layout === 'scatter' && !isInt(g.seed)) bad('T9', `${where}는 흩어짐이므로 정수 seed 가 있어야 한다`);
      });
    }
  }
  if (!Array.isArray(p.options) || p.options.length < 2) bad('T6', 'options 는 2개 이상의 배열이어야 한다');
  else p.options.forEach((o, i) => {
    const where = `보기 ${i + 1}`;
    if (!isObj(o)) return bad('T6', `${where}가 객체가 아니다`);
    const base = KEYS.option[o.kind];
    if (!base) return bad('T7', `${where}의 kind 를 모른다: ${o.kind}`);
    const allowed = o.kind === 'group' && o.layout === 'scatter' ? [...base, 'seed'] : base;
    for (const k of extraKeys(o, allowed)) bad('K1', `${where}에 정해지지 않은 칸이 있다: ${k}`);
    for (const k of missingKeys(o, allowed)) bad('T2', `${where}에 칸이 없다: ${k}`);
    if ('obj' in o || o.kind === 'group' || o.kind === 'object' || o.kind === 'tray') objOk(o.obj, where);
    if (o.kind !== 'object') {
      const min = o.kind === 'tray' ? 0 : 1;
      if (!isInt(o.n) || o.n < min) bad('T8', `${where}의 n 은 ${min} 이상의 정수여야 한다: ${JSON.stringify(o.n)}`);
    }
    if (o.kind === 'group') {
      if (!LAYOUTS.includes(o.layout)) bad('T7', `${where}의 배치를 모른다: ${o.layout}`);
      if (o.layout === 'scatter' && !isInt(o.seed)) bad('T9', `${where}는 흩어짐이므로 정수 seed 가 있어야 한다`);
    }
  });
  if (!isInt(p.answer) || !Array.isArray(p.options) || p.answer < 0 || p.answer >= p.options.length) bad('P4', `정답 자리가 보기 범위 밖이거나 정수가 아니다: ${JSON.stringify(p.answer)}`);
  if (!Array.isArray(p.errorCodes) || (Array.isArray(p.options) && p.errorCodes.length !== p.options.length)) bad('P4', '오답 이유 칸 수가 보기 수와 다르다');
  else p.errorCodes.forEach((c, i) => { if (!(c === null || (isStr(c) && spec.errorCodes[c]))) bad('P4', `보기 ${i + 1}의 오답 이유가 null 도 아니고 아는 코드도 아니다: ${JSON.stringify(c)}`); });
  return ok;
}

const optKey = (o) => [o.kind, o.obj ?? '', o.n ?? '', o.layout ?? ''].join(':');

function checkNumeric(ans, values, answerIndex, range, add) {
  if (!inRange(ans, range)) add('N0', `정답 값 ${ans}가 보기 범위 ${range} 밖이다`);
  const wrong = values.filter((_, i) => i !== answerIndex);
  const d1 = [ans - 1, ans + 1].filter((v) => inRange(v, range));
  const d2 = [ans - 2, ans + 2].filter((v) => inRange(v, range));
  for (const v of wrong) {
    if (!inRange(v, range)) add('N1', `오답 값 ${v}가 보기 범위 ${range} 밖이다`);
    if (!d1.includes(v) && !d2.includes(v)) add('N2', `오답 값 ${v}가 정답 ${ans}의 ±1, ±2가 아니다`);
  }
  if (wrong.length <= d1.length) {
    if (!wrong.every((v) => d1.includes(v))) add('N3', `±1(${d1})을 쓸 수 있는데 ±2를 썼다: 오답 ${wrong}`);
  } else if (!d1.every((v) => wrong.includes(v))) add('N3', `±1(${d1})을 모두 써야 한다: 오답 ${wrong}`);
}
const numericCode = (ans, v) => (Math.abs(ans - v) === 1 ? 'COUNT_OFF_BY_ONE' : Math.abs(ans - v) === 2 ? 'COUNT_OFF_BY_TWO' : null);

// ---------- 2. 뜻 검사 ----------
function checkProblem(p, ctx, add) {
  const { std, lv, spec } = ctx;
  const obj = spec.objects.get(p.mainObj);
  if (p.form !== std.form) return add('P1', `형식이 ${p.form}인데 ${std.code}는 ${std.form}이다`);

  const tkey = ['compare', 'same', 'exist'].includes(p.form) ? `${p.form}.${p.ask}` : p.form;
  const want = renderSentence(spec.sentences[tkey], obj);
  if (p.text !== want) add('P2', `문장이 다르다: "${p.text}" ≠ "${want}"`);

  const opts = p.options; const codes = p.errorCodes;
  if (opts.length !== lv.optionCount) add('P3', `보기 수 ${opts.length} ≠ ${lv.optionCount}`);
  if (codes[p.answer] !== null) add('P4', '정답 보기에 오답 이유가 붙어 있다');
  codes.forEach((c, i) => { if (i !== p.answer && c === null) add('P4', `틀린 보기 ${i + 1}에 오답 이유가 없다`); });

  if (!std.numerals) {
    if (/[0-9０-９]/.test(p.text)) add('P5', '초등 1~2학년군 문장에 숫자 기호가 있다');
    if (opts.some((o) => o.kind === 'numeral')) add('P5', '초등 1~2학년군에 숫자 보기가 있다');
    if (p.scene?.equation) add('P5', '초등 1~2학년군에 식이 있다');
  }

  const keys = opts.map(optKey);
  if (!(p.form === 'same' && p.ask === 'different') && new Set(keys).size !== keys.length) add('P6', '같은 보기가 둘 이상 있다');

  const used = new Set([p.mainObj, ...(p.scene?.groups ?? []).map((g) => g.obj), ...opts.map((o) => o.obj)].filter(Boolean));
  const seenGroup = new Map();
  for (const id of used) {
    const gi = spec.confusable.get(id);
    if (gi === undefined) continue;
    if (seenGroup.has(gi)) add('P7', `헷갈리는 짝이 한 문제에 함께 있다: ${seenGroup.get(gi)}, ${id}`);
    else seenGroup.set(gi, id);
  }

  const expectCodes = (fn) => opts.forEach((o, i) => { if (i !== p.answer && codes[i] !== fn(o, i)) add('P4', `보기 ${i + 1}의 오답 이유 ${codes[i]} ≠ ${fn(o, i)}`); });
  const g = p.scene?.groups ?? [];
  const role = (r) => g.find((x) => x.role === r);
  const needScene = (rolesWanted) => {
    if (p.scene === null) { add('F1', `${p.form}에는 장면이 있어야 한다`); return false; }
    const roles = g.map((x) => x.role);
    if (roles.length !== rolesWanted.length || !rolesWanted.every((r, i) => roles[i] === r)) { add('F1', `장면의 모음이 ${rolesWanted} 순서여야 한다: ${roles}`); return false; }
    return true;
  };
  const noScene = () => { if (p.scene !== null) add('F1', `${p.form}${p.ask ? '(' + p.ask + ')' : ''}에는 장면이 없다`); };
  const noEquation = () => { if (p.scene && p.scene.equation !== null) add('F5', '이 형식에는 식이 없어야 한다'); };
  const optionKinds = (kind) => { if (opts.some((o) => o.kind !== kind)) { add('F6', `보기 모양이 ${kind}가 아니다`); return false; } return true; };

  switch (p.form) {
    case 'count': {
      if (!needScene(['main'])) break;
      const m = role('main');
      if (p.scene.layout !== lv.sceneLayout || m.layout !== lv.sceneLayout) add('F2', `배치가 ${lv.sceneLayout}가 아니다`);
      if (m.obj !== p.mainObj) add('F3', '장면의 사물이 mainObj와 다르다');
      if (!inRange(m.n, lv.n)) add('F4', `개수 ${m.n}가 범위 ${lv.n} 밖이다`);
      noEquation();
      if (!optionKinds(lv.optionKind)) break;
      if (opts[p.answer].n !== m.n) add('F7', `정답 보기 ${opts[p.answer].n} ≠ 장면의 개수 ${m.n}`);
      checkNumeric(m.n, opts.map((o) => o.n), p.answer, lv.optionRange, add);
      expectCodes((o) => numericCode(m.n, o.n));
      break;
    }
    case 'match': {
      if (!needScene(['ref'])) break;
      const r = role('ref');
      if (p.scene.layout !== lv.refLayout || r.layout !== lv.refLayout) add('F2', `기준 배치가 ${lv.refLayout}가 아니다`);
      if (r.obj !== p.mainObj) add('F3', '기준 모음의 사물이 mainObj와 다르다');
      if (!inRange(r.n, lv.n)) add('F4', `기준 개수 ${r.n}가 범위 ${lv.n} 밖이다`);
      noEquation();
      if (!optionKinds('group')) break;
      if (opts.some((o) => !lv.optionLayouts.includes(o.layout))) add('F2', `보기 배치가 ${lv.optionLayouts}에 없다`);
      const objs = new Set(opts.map((o) => o.obj));
      if (lv.optionObj === 'same' && !(objs.size === 1 && objs.has(r.obj))) add('F8', '보기의 사물이 기준과 같아야 한다');
      if (lv.optionObj === 'different' && !(objs.size === 1 && !objs.has(r.obj))) add('F8', '보기들은 모두 같은 한 사물이고 그 사물은 기준과 달라야 한다');
      if (opts.filter((o) => o.n === r.n).length !== 1 || opts[p.answer].n !== r.n) add('F7', '기준과 개수가 같은 보기가 정확히 하나이고 그것이 정답이어야 한다');
      checkNumeric(r.n, opts.map((o) => o.n), p.answer, lv.optionRange, add);
      expectCodes((o) => numericCode(r.n, o.n));
      break;
    }
    case 'compare': {
      noScene();
      if (opts.length !== 2 || !optionKinds('group')) { add('F6', 'compare의 보기는 모음 둘이어야 한다'); break; }
      const [a, b] = opts;
      if (!lv.asks.includes(p.ask)) add('F9', `묻는 말 ${p.ask}가 ${lv.asks}에 없다`);
      if (!inRange(a.n, lv.n) || !inRange(b.n, lv.n)) add('F4', `개수 ${a.n}, ${b.n}가 범위 ${lv.n} 밖이다`);
      const diff = Math.abs(a.n - b.n);
      if (diff < lv.minDiff) add('F10', `차이 ${diff} < ${lv.minDiff}`);
      if (lv.maxDiff != null && diff > lv.maxDiff) add('F10', `차이 ${diff} > ${lv.maxDiff}`);
      if (a.obj !== p.mainObj) add('F3', '첫 모음의 사물이 mainObj와 다르다');
      if (lv.groupObjs === 'same' && a.obj !== b.obj) add('F8', '두 모음의 사물이 같아야 한다');
      if (lv.groupObjs === 'different' && a.obj === b.obj) add('F8', '두 모음의 사물이 달라야 한다');
      if (!lv.groupLayouts.includes(a.layout) || !lv.groupLayouts.includes(b.layout)) add('F2', `배치가 ${lv.groupLayouts}에 없다`);
      if (lv.layoutsDiffer && a.layout === b.layout) add('F2', '두 모음의 배치가 달라야 한다');
      if (!lv.layoutsDiffer && a.layout !== b.layout) add('F2', '두 모음의 배치가 같아야 한다');
      const wantIdx = p.ask === 'more' ? (a.n > b.n ? 0 : 1) : (a.n < b.n ? 0 : 1);
      if (p.answer !== wantIdx) add('F7', '정답이 묻는 쪽(많은/적은)과 다르다');
      expectCodes(() => 'COMPARE_OTHER_GROUP');
      break;
    }
    case 'split': {
      if (!needScene(['whole', 'part', 'blank'])) break;
      const w = role('whole'); const part = role('part');
      if (p.scene.layout !== 'split') add('F2', 'split 장면의 배치는 split이어야 한다');
      if (w.obj !== p.mainObj || part.obj !== p.mainObj) add('F3', '장면의 사물이 mainObj와 다르다');
      if (!inRange(w.n, lv.total)) add('F4', `전체 ${w.n}가 범위 ${lv.total} 밖이다`);
      if (!(part.n >= 1 && part.n <= w.n - 1)) add('F4', `보여 준 쪽 ${part.n}은 1 이상 전체-1 이하여야 한다`);
      if (w.layout !== innerLayout(w.n) || part.layout !== innerLayout(part.n)) add('F2', '모음 안의 배치가 규칙과 다르다');
      noEquation();
      if (!optionKinds(lv.optionKind)) break;
      const ans = w.n - part.n;
      if (opts[p.answer].n !== ans) add('F7', `정답 보기 ${opts[p.answer].n} ≠ ${ans}`);
      checkNumeric(ans, opts.map((o) => o.n), p.answer, lv.optionRange, add);
      expectCodes((o) => numericCode(ans, o.n));
      break;
    }
    case 'join': {
      if (!needScene(['left', 'right'])) break;
      const l = role('left'); const r = role('right');
      if (p.scene.layout !== 'pair') add('F2', 'join 장면의 배치는 pair여야 한다');
      if (l.obj !== p.mainObj || r.obj !== p.mainObj) add('F3', '장면의 사물이 mainObj와 다르다');
      const ans = l.n + r.n;
      if (!inRange(ans, lv.sum)) add('F4', `합 ${ans}가 범위 ${lv.sum} 밖이다`);
      if (l.layout !== innerLayout(l.n) || r.layout !== innerLayout(r.n)) add('F2', '모음 안의 배치가 규칙과 다르다');
      const eq = lv.equation ? `${l.n} + ${r.n} = □` : null;
      if (p.scene.equation !== eq) add('F5', `식이 ${JSON.stringify(p.scene.equation)}인데 ${JSON.stringify(eq)}여야 한다`);
      if (!optionKinds(lv.optionKind)) break;
      if (opts[p.answer].n !== ans) add('F7', `정답 보기 ${opts[p.answer].n} ≠ ${ans}`);
      checkNumeric(ans, opts.map((o) => o.n), p.answer, lv.optionRange, add);
      expectCodes((o) => numericCode(ans, o.n));
      break;
    }
    case 'make10': {
      if (!needScene(['main'])) break;
      const m = role('main');
      if (p.scene.layout !== lv.sceneLayout || m.layout !== lv.sceneLayout) add('F2', `배치가 ${lv.sceneLayout}가 아니다`);
      if (m.obj !== p.mainObj) add('F3', '장면의 사물이 mainObj와 다르다');
      if (!inRange(m.n, lv.a)) add('F4', `놓인 개수 ${m.n}가 범위 ${lv.a} 밖이다`);
      const ans = 10 - m.n;
      const eq = lv.equation ? `${m.n} + □ = 10` : null;
      if (p.scene.equation !== eq) add('F5', `식이 ${JSON.stringify(p.scene.equation)}인데 ${JSON.stringify(eq)}여야 한다`);
      if (!optionKinds(lv.optionKind)) break;
      if (opts[p.answer].n !== ans) add('F7', `정답 보기 ${opts[p.answer].n} ≠ ${ans}`);
      checkNumeric(ans, opts.map((o) => o.n), p.answer, lv.optionRange, add);
      expectCodes((o) => numericCode(ans, o.n));
      break;
    }
    case 'same': {
      if (!lv.asks.includes(p.ask)) add('F9', `묻는 말 ${p.ask}가 ${lv.asks}에 없다`);
      if (!optionKinds('object')) break;
      const catOf = (id) => spec.objects.get(id).category;
      const mainCat = catOf(p.mainObj);
      const wantSameCat = lv.distractor === 'same_category';
      if (p.ask === 'same') {
        if (!needScene(['ref'])) break;
        const r = role('ref');
        if (p.scene.layout !== 'single' || r.layout !== 'single' || r.n !== 1) add('F2', '같은 것 찾기의 장면은 single 배치의 사물 하나여야 한다');
        if (r.obj !== p.mainObj) add('F3', '기준 사물이 mainObj와 다르다');
        noEquation();
        if (opts.filter((o) => o.obj === p.mainObj).length !== 1 || opts[p.answer].obj !== p.mainObj) add('F7', '기준과 같은 보기가 정확히 하나이고 그것이 정답이어야 한다');
        opts.forEach((o, i) => { if (i !== p.answer && (catOf(o.obj) === mainCat) !== wantSameCat) add('F11', `오답 사물 ${o.obj}의 분류가 규칙(${lv.distractor})과 다르다`); });
        expectCodes(() => (wantSameCat ? 'OBJECT_SAME_CATEGORY' : 'OBJECT_OTHER_CATEGORY'));
      } else {
        noScene();
        const odd = opts[p.answer];
        if (!opts.every((o, i) => i === p.answer || o.obj === p.mainObj)) add('F7', '정답이 아닌 보기는 모두 mainObj여야 한다');
        if (odd.obj === p.mainObj) add('F7', '정답 보기는 mainObj와 다른 사물이어야 한다');
        else if ((catOf(odd.obj) === mainCat) !== wantSameCat) add('F11', `다른 사물 ${odd.obj}의 분류가 규칙(${lv.distractor})과 다르다`);
        expectCodes(() => 'SAME_NOT_DIFFERENT');
      }
      break;
    }
    case 'exist': {
      noScene();
      if (!lv.asks.includes(p.ask)) add('F9', `묻는 말 ${p.ask}가 ${lv.asks}에 없다`);
      if (!optionKinds('tray')) break;
      if (opts.some((o) => o.obj !== p.mainObj)) add('F3', '칸의 사물이 mainObj와 다르다');
      const ns = opts.map((o) => o.n).sort((x, y) => x - y);
      const many = (n) => lv.many !== null && inRange(n, lv.many);
      const a1 = lv.asks.join(',');
      const ok = a1 === 'none,some' ? ns.length === 2 && ns[0] === 0 && ns[1] === 1
        : a1 === 'one,many' ? ns.length === 2 && ns[0] === 1 && many(ns[1])
          : ns.length === 3 && ns[0] === 0 && ns[1] === 1 && many(ns[2]);
      if (!ok) add('F4', `칸의 개수 ${ns}가 이 수준의 구성과 다르다`);
      const n = opts[p.answer].n;
      const right = p.ask === 'none' ? n === 0 : p.ask === 'some' ? n >= 1 : p.ask === 'one' ? n === 1 : many(n);
      if (!right) add('F7', `정답 칸의 개수 ${n}가 묻는 말 ${p.ask}와 맞지 않는다`);
      expectCodes(() => 'QUANTITY_KIND_MIXED');
      break;
    }
  }
}

export const problemKey = (p) => [
  p.mainObj, p.ask ?? '',
  (p.scene?.groups ?? []).map((g) => `${g.role}:${g.obj ?? ''}:${g.n ?? ''}`).join(','),
  p.options.map(optKey).sort().join(','),
].join('|');

/** 잠긴 검사기 checkSet 과 같은 위반 목록 */
export function collectViolations(set, specIn) {
  const spec = asIndex(specIn);
  const violations = [];
  const addAt = (where) => (rule, msg) => violations.push({ rule, where, msg });
  const add = addAt('세트');
  if (!isObj(set)) return [{ rule: 'T1', where: '세트', msg: '세트가 객체가 아니다' }];
  for (const k of extraKeys(set, KEYS.set)) add('K1', `세트에 정해지지 않은 칸이 있다: ${k}`);
  for (const k of missingKeys(set, KEYS.set)) add('T2', `세트에 칸이 없다: ${k}`);
  if (violations.length) return violations;
  const std = spec.standards.get(set.standard);
  if (!std || !std.generated) return [{ rule: 'S2', where: '세트', msg: `만드는 성취기준이 아니다: ${set.standard}` }];
  if (!isInt(set.level) || set.level < 1 || set.level > 3) return [{ rule: 'S2', where: '세트', msg: `수준은 1, 2, 3 가운데 하나인 정수여야 한다: ${JSON.stringify(set.level)}` }];
  if (!isInt(set.seed)) add('T9', `세트 씨앗은 정수여야 한다: ${JSON.stringify(set.seed)}`);
  const strList = (x) => Array.isArray(x) && x.every((id) => isStr(id) && spec.objects.has(id)) && new Set(x).size === x.length;
  if (!strList(set.favorites)) return [{ rule: 'T4', where: '세트', msg: 'favorites 는 objects.json 에 있는 사물 id 의 배열(겹침 없음)이어야 한다' }];
  if (!strList(set.library) || set.library.length === 0) return [{ rule: 'S6', where: '세트', msg: 'library 는 objects.json 에 있는 사물 id 의 비어 있지 않은 배열(겹침 없음)이어야 한다' }];
  if (!Array.isArray(set.problems)) return [{ rule: 'T6', where: '세트', msg: 'problems 가 배열이 아니다' }];
  const lv = spec.levels[set.standard][String(set.level)];
  const problems = set.problems;
  if (problems.length !== SET_SIZE) add('S1', `문제 수 ${problems.length} ≠ ${SET_SIZE}`);

  const lib = new Set(set.library);
  const pool = computePool(set.favorites, set.library);
  const good = problems.map((p, i) => shapeOfProblem(p, spec, lib, addAt(`문제 ${i + 1}`)));
  problems.forEach((p, i) => {
    if (!good[i]) return;
    const addP = addAt(`문제 ${i + 1}`);
    checkProblem(p, { std, lv, spec }, addP);
    if (!pool.includes(p.mainObj)) addP('S5', `주 사물 ${p.mainObj}가 쓸 수 있는 주 사물에 없다`);
    if (i >= 1 && good[i - 1] && problemKey(p) === problemKey(problems[i - 1])) addP('S3', '바로 앞 문제와 같은 문제다');
    if (i >= 2 && good[i - 1] && good[i - 2] && p.answer === problems[i - 1].answer && p.answer === problems[i - 2].answer) addP('S4', `정답 자리 ${p.answer + 1}이 세 번 연달아 나왔다`);
  });
  if (good.every(Boolean)) {
    const mains = new Set(problems.map((p) => p.mainObj));
    if (mains.size < MIN_MAIN_KINDS) add('S7', `주 사물이 ${mains.size}가지뿐이다(세 가지 이상이어야 한다)`);
    const fav = favoritesInLibrary(set.favorites, set.library);
    if (fav.length > 0 && fav.length < POOL_MIN) for (const id of fav) if (!mains.has(id)) add('S8', `좋아하는 사물 ${id}가 한 번도 주 사물로 나오지 않았다`);
  }
  return violations;
}

/**
 * @returns {{passed:boolean, verifierVersion:string, violations:Array<{rule:string, where:string, msg:string}>}}
 */
export function verify(dsl, spec) {
  const violations = collectViolations(dsl, spec);
  return { passed: violations.length === 0, verifierVersion: VERIFIER_VERSION, violations };
}
