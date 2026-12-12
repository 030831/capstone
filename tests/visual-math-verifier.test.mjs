// 검증기(verify) ↔ 잠긴 검사기(checkSet) 판정 일치: npm test
//  (가) 유효 세트 1,650개(레지스트리 사물) + 표준 입력 4,950개 → 둘 다 위반 0
//  (나) 변이 연산 41종 × 각 20세트 → 세트마다 위반 목록(rule·where·msg·순서)이 같고, 연산이 노린 rule 이 실제로 나온다
//  (다) 검사기 소스의 rule id 51개 가운데 변이로 유발하지 못한 id = 세트 단위 검사 밖(모아 보기·표준 입력) 목록(줄 번호 포함)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkSet, loadSpec } from './vendor/visual-math/check-problems.mjs';
import { verify } from '../src/domain/visual-math/verifier.js';
import { compile } from '../src/domain/visual-math/compiler.js';
import { SPEC } from '../src/domain/visual-math/spec.data.js';
import { standardRequests, registryRequests } from '../scripts/visual-math/emit-sets.mjs';

const ROOT = new URL('../', import.meta.url);
const spec = loadSpec(fileURLToPath(new URL('src/domain/visual-math/spec', ROOT)));
const STANDARD = standardRequests().map((r) => compile(r).dsl);
const REGISTRY = registryRequests().map((r) => compile(r).dsl);
const clone = (x) => structuredClone(x);
const LV = (s) => SPEC.levels[s.standard][String(s.level)];
const STD = new Map(SPEC.standards.map((s) => [s.code, s]));
const OBJ = new Map(SPEC.objects.map((o) => [o.id, o]));
const CONF = new Set(SPEC.confusable.flat());
const formOf = (s) => STD.get(s.standard).form;
const SCENE_FORMS = ['count', 'match', 'split', 'join', 'make10'];
const NULL_ASK_FORMS = ['count', 'match', 'split', 'join', 'make10'];
const plainOther = (s, not) => s.library.find((id) => !not.includes(id) && !CONF.has(id));
const wrongIdx = (p) => p.options.map((_, i) => i).filter((i) => i !== p.answer);
const swapToFirst = (p) => {
  const a = p.answer;
  [p.options[0], p.options[a]] = [p.options[a], p.options[0]];
  [p.errorCodes[0], p.errorCodes[a]] = [p.errorCodes[a], p.errorCodes[0]];
  p.answer = 0;
};

/** 변이 연산: rule = 노리는 규칙, when = 대상 세트 조건, mutate = 복사본을 고친다 */
const MUTATIONS = [
  { name: '문제 자리에 문자열', rule: 'T1', mutate: (s) => { s.problems[3] = 'x'; } },
  { name: '문제의 text 칸 삭제', rule: 'T2', mutate: (s) => { delete s.problems[2].text; } },
  { name: 'ask 가 없는 형식에 ask', rule: 'T3', when: (s) => NULL_ASK_FORMS.includes(formOf(s)), mutate: (s) => { s.problems[1].ask = 'more'; } },
  { name: '모르는 주 사물', rule: 'T4', mutate: (s) => { s.problems[0].mainObj = 'dragon'; } },
  { name: 'text 가 숫자', rule: 'T5', mutate: (s) => { s.problems[0].text = 42; } },
  { name: '보기 하나뿐', rule: 'T6', mutate: (s) => { const p = s.problems[0]; p.options = [p.options[p.answer]]; p.errorCodes = [null]; p.answer = 0; } },
  { name: '모르는 장면 배치', rule: 'T7', when: (s) => SCENE_FORMS.includes(formOf(s)), mutate: (s) => { s.problems[0].scene.layout = 'zigzag'; } },
  { name: '장면 모음 개수 0', rule: 'T8', when: (s) => SCENE_FORMS.includes(formOf(s)), mutate: (s) => { s.problems[0].scene.groups[0].n = 0; } },
  { name: '세트 씨앗이 소수', rule: 'T9', mutate: (s) => { s.seed = 1.5; } },
  { name: '문제에 정해지지 않은 칸', rule: 'K1', mutate: (s) => { s.problems[0].hint = '도움'; } },
  { name: '빈 곳에 사물 칸', rule: 'K2', when: (s) => formOf(s) === 'split', mutate: (s) => { s.problems[0].scene.groups[2].obj = s.problems[0].mainObj; } },
  { name: '형식 바꿔치기', rule: 'P1', when: (s) => formOf(s) === 'count', mutate: (s) => { s.problems[0].form = 'match'; } },
  { name: '문장 끝에 공백', rule: 'P2', mutate: (s) => { s.problems[0].text += ' '; } },
  { name: '보기 하나 빼기', rule: 'P3', when: (s) => LV(s).optionCount === 3 && ['count', 'split', 'join', 'make10'].includes(formOf(s)),
    mutate: (s) => { const p = s.problems[0]; const w = wrongIdx(p)[0]; p.options.splice(w, 1); p.errorCodes.splice(w, 1); if (w < p.answer) p.answer--; } },
  { name: '정답 보기에 오답 이유', rule: 'P4', mutate: (s) => { const p = s.problems[0]; p.errorCodes[p.answer] = 'COUNT_OFF_BY_ONE'; } },
  { name: '1~2학년군 문장에 숫자', rule: 'P5', when: (s) => !STD.get(s.standard).numerals, mutate: (s) => { s.problems[0].text += '3'; } },
  { name: '같은 보기 둘', rule: 'P6', when: (s) => formOf(s) === 'count' && LV(s).optionCount === 3,
    mutate: (s) => { const p = s.problems[0]; const [w1, w2] = wrongIdx(p); p.options[w2] = clone(p.options[w1]); p.errorCodes[w2] = p.errorCodes[w1]; } },
  { name: '헷갈리는 짝(car·taxi)', rule: 'P7', when: (s) => formOf(s) === 'compare' && LV(s).groupObjs === 'different',
    mutate: (s) => { const p = s.problems[0]; p.mainObj = 'car'; p.options[0].obj = 'car'; p.options[1].obj = 'taxi'; } },
  { name: '문제 7개', rule: 'S1', mutate: (s) => { s.problems.pop(); } },
  { name: '만들지 않는 성취기준', rule: 'S2', mutate: (s) => { s.standard = '[9수학01-08]'; } },
  { name: '앞 문제 그대로 반복', rule: 'S3', mutate: (s) => { s.problems[1] = clone(s.problems[0]); } },
  { name: '정답 자리 세 번 연속', rule: 'S4', when: (s) => formOf(s) === 'count', mutate: (s) => { for (const i of [0, 1, 2]) swapToFirst(s.problems[i]); } },
  { name: '관심 사물 4개 밖의 주 사물', rule: 'S5',
    mutate: (s) => { const mains = new Set(s.problems.map((p) => p.mainObj)); s.favorites = s.library.filter((id) => !mains.has(id)).slice(0, 4); } },
  { name: '주 사물을 library 에서 빼기', rule: 'S6', mutate: (s) => { s.library = s.library.filter((id) => id !== s.problems[0].mainObj); } },
  { name: '주 사물 한 가지뿐', rule: 'S7', when: (s) => s.standard === '[2수학01-08]' && s.level === 1,
    mutate: (s) => { const x = s.problems[0].mainObj; for (const p of s.problems) { p.mainObj = x; p.scene.groups[0].obj = x; for (const o of p.options) o.obj = x; } } },
  { name: '관심 사물 1개가 주 사물로 안 나옴', rule: 'S8',
    mutate: (s) => { const mains = new Set(s.problems.map((p) => p.mainObj)); s.favorites = [s.library.find((id) => !mains.has(id))]; } },
  { name: '장면 지우기', rule: 'F1', when: (s) => formOf(s) === 'count', mutate: (s) => { s.problems[0].scene = null; } },
  { name: '장면 배치 바꾸기', rule: 'F2', when: (s) => formOf(s) === 'count',
    mutate: (s) => { const sc = s.problems[0].scene; const l = sc.layout === 'row_narrow' ? 'row_wide' : 'row_narrow'; sc.layout = l; const g = sc.groups[0]; delete g.seed; g.layout = l; } },
  { name: '장면 사물이 주 사물과 다름', rule: 'F3', when: (s) => formOf(s) === 'count',
    mutate: (s) => { const p = s.problems[0]; p.scene.groups[0].obj = plainOther(s, [p.mainObj]); } },
  { name: '장면 개수가 범위 밖', rule: 'F4', when: (s) => formOf(s) === 'count', mutate: (s) => { const p = s.problems[0]; p.scene.groups[0].n = LV(s).n[1] + 1; } },
  { name: '식이 없어야 할 곳에 식', rule: 'F5', when: (s) => s.standard === '[4수학01-08]' && s.level < 3, mutate: (s) => { s.problems[0].scene.equation = '1 + 1 = □'; } },
  { name: '점 보기를 숫자 보기로', rule: 'F6', when: (s) => s.standard === '[4수학01-01]' && s.level < 3, mutate: (s) => { for (const o of s.problems[0].options) o.kind = 'numeral'; } },
  { name: '정답 자리 옮기기', rule: 'F7', when: (s) => formOf(s) === 'count', mutate: (s) => { const p = s.problems[0]; p.answer = (p.answer + 1) % p.options.length; } },
  { name: '같아야 할 두 모음 사물 다르게', rule: 'F8', when: (s) => formOf(s) === 'compare' && LV(s).groupObjs === 'same',
    mutate: (s) => { const p = s.problems[0]; p.options[1].obj = plainOther(s, [p.mainObj]); } },
  { name: '수준에 없는 묻는 말', rule: 'F9', when: (s) => s.standard === '[2수학01-03]' && s.level === 1,
    mutate: (s) => { const p = s.problems[0]; p.ask = 'fewer'; p.text = SPEC.sentences['compare.fewer']; } },
  { name: '두 모음 개수 같게', rule: 'F10', when: (s) => formOf(s) === 'compare', mutate: (s) => { const p = s.problems[0]; p.options[1].n = p.options[0].n; } },
  { name: '오답 사물 분류 규칙 어김', rule: 'F11', when: (s) => s.standard === '[2수학01-02]' && s.level === 1,
    mutate: (s) => {
      const p = s.problems[0]; const cat = OBJ.get(p.mainObj).category;
      const same = s.library.find((id) => id !== p.mainObj && OBJ.get(id).category === cat && !CONF.has(id) && !p.options.some((o) => o.obj === id));
      p.options[wrongIdx(p)[0]].obj = same;
    } },
  { name: '정답 값이 보기 범위 밖', rule: 'N0', when: (s) => s.standard === '[2수학01-07]' && s.level === 2,
    mutate: (s) => { const p = s.problems[0]; p.scene.groups[0].n = 6; p.options[p.answer].n = 6; } },
  { name: '오답 값이 보기 범위 밖', rule: 'N1', when: (s) => s.standard === '[2수학01-07]', mutate: (s) => { const p = s.problems[0]; p.options[wrongIdx(p)[0]].n = 6; } },
  { name: '오답이 ±1·±2 가 아님', rule: 'N2', when: (s) => s.standard === '[4수학01-01]' && s.level === 1,
    mutate: (s) => { const p = s.problems[0]; const ans = p.options[p.answer].n; p.options[wrongIdx(p)[0]].n = ans + 3; } },
  { name: '±1 대신 ±2', rule: 'N3', when: (s) => s.standard === '[4수학01-01]' && s.level === 1,
    mutate: (s) => { const p = s.problems[0]; const ans = p.options[p.answer].n; const w = wrongIdx(p).find((i) => p.options[i].n === ans + 1); p.options[w].n = ans + 2; } },
];

const PER_MUTATION = 20;
function targets(when) {
  const pool = STANDARD.filter((s) => (when ? when(s) : true));
  const step = Math.max(1, Math.floor(pool.length / PER_MUTATION));
  const out = [];
  for (let i = 0; i < pool.length && out.length < PER_MUTATION; i += step) out.push(pool[i]);
  return out;
}

test('(가) 유효 세트 1,650개(레지스트리) + 표준 입력 4,950개: verify 위반 0, 잠긴 checkSet 위반 0', () => {
  assert.equal(REGISTRY.length, 1650);
  assert.equal(STANDARD.length, 4950);
  for (const s of [...REGISTRY, ...STANDARD]) {
    const v = verify(s);
    assert.equal(v.passed, true, JSON.stringify(v.violations.slice(0, 3)));
    assert.equal(checkSet(s, spec).length, 0);
  }
});

const triggered = new Set();
test(`(나) 변이 연산 ${MUTATIONS.length}종 × ${PER_MUTATION}세트: verify 와 checkSet 의 위반 목록이 세트마다 같다`, () => {
  assert.ok(MUTATIONS.length >= 12);
  for (const m of MUTATIONS) {
    const list = targets(m.when);
    assert.equal(list.length, PER_MUTATION, `${m.name}: 대상 세트 ${list.length}개`);
    for (const base of list) {
      const s = clone(base);
      m.mutate(s);
      const mine = verify(s).violations;
      const locked = checkSet(s, spec);
      assert.deepStrictEqual(mine, locked, `${m.name} (${base.standard} ${base.level} 씨앗 ${base.seed})`);
      assert.ok(locked.some((v) => v.rule === m.rule), `${m.name}: ${m.rule} 이 나오지 않음 → ${locked.map((v) => v.rule)}`);
      for (const v of locked) triggered.add(v.rule);
    }
  }
});

// 세트 단위 검사(checkSet) 밖에서만 나오는 id 와 잠긴 검사기 줄 번호
const NOT_SET_LEVEL = {
  X3: [427], X1: [432], X2: [433, 434],
  A0: [453], A1: [463], A3: [468], A5: [479, 481], A2: [490], A6: [496, 498, 500], A4: [504],
};

test('(다) 검사기 rule id 51개 = 변이로 유발한 41개 + 세트 단위 검사 밖 10개(줄 번호 대조)', () => {
  const lines = readFileSync(new URL('tests/vendor/visual-math/check-problems.mjs', ROOT), 'utf8').split('\n');
  const where = new Map();
  lines.forEach((line, i) => { for (const m of line.matchAll(/'([A-Z]\d+)'/g)) { if (!where.has(m[1])) where.set(m[1], []); if (!where.get(m[1]).includes(i + 1)) where.get(m[1]).push(i + 1); } });
  assert.equal(where.size, 51, [...where.keys()].sort().join(','));
  const untriggered = [...where.keys()].filter((id) => !triggered.has(id)).sort();
  assert.deepEqual(untriggered, Object.keys(NOT_SET_LEVEL).sort(), `유발하지 못한 id: ${untriggered}`);
  const checkSetStart = lines.findIndex((l) => l.startsWith('export function checkSet')) + 1;
  const checkSetEnd = lines.findIndex((l) => l.startsWith('export function checkExpected')) + 1;
  assert.ok(checkSetStart > 0 && checkSetEnd > checkSetStart);
  for (const [id, expected] of Object.entries(NOT_SET_LEVEL)) {
    assert.deepEqual(where.get(id), expected, `${id} 줄 번호`);
    for (const n of expected) assert.ok(n > checkSetEnd, `${id} 가 checkSet(${checkSetStart}~${checkSetEnd}) 안에 있음`);
  }
  assert.equal(triggered.size, 41);
});
