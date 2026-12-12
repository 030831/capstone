// 교사 앱 「활동」 순수 함수(src/teacherapp/activities/) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeStudents,
  answerText,
  blankChoices,
  buildShelves,
  cardOfSet,
  countText,
  effectiveSelection,
  eligibleIds,
  equationTokens,
  isSafetyItem,
  isSafetySet,
  namesById,
  openedTitle,
  optionMark,
  preselectedIds,
  receivedStudentIds,
  safetyTitle,
  selectionText,
  toggleAll,
  toggleId,
  visibleSets,
} from '../src/teacherapp/activities/activityLogic.js';
import { answerBoxCount } from '../src/teacherapp/activities/itemShape.js';
import { findForbidden } from '../src/teacherapp/labels.js';

const UNIT_GA = { label: '가', place: '과일 가게', title: '귤은 모두 몇 개인지 세어 봅시다' };
const UNIT_DA = { label: '다', place: '빵집', title: '빵을 세어 봅시다' };
const SAFETY_UNIT = { label: '안', place: '생활·안전', title: '생활 속 안전을 지켜 봅시다' };

const SETS = [
  { id: 3, code: 'mult-가-v', dan: null, variant: true, itemCount: 7, unit: UNIT_GA },
  { id: 1, code: 'mult-가', dan: null, variant: false, itemCount: 7, unit: UNIT_GA },
  { id: 4, code: 'mult-다-2', dan: 2, variant: false, itemCount: 5, unit: UNIT_DA },
  { id: 5, code: 'mult-다', dan: null, variant: false, itemCount: 6, unit: UNIT_DA },
  { id: 8, code: 'safety-life', dan: null, variant: false, itemCount: 3, unit: SAFETY_UNIT },
  { id: 9, code: 'safety-c1', dan: null, variant: false, itemCount: 2, unit: SAFETY_UNIT },
  { id: 10, code: 'safety-c2', dan: null, variant: false, itemCount: 4, unit: SAFETY_UNIT },
];

test('안전 묶음은 코드가 safety- 로 시작하는 것', () => {
  assert.equal(isSafetySet({ code: 'safety-life' }), true);
  assert.equal(isSafetySet({ code: 'mult-가' }), false);
  assert.equal(isSafetySet({}), false);
});

test('다른 학급의 안전 묶음은 빼고 공용과 수학은 남긴다', () => {
  const codes = visibleSets(SETS, 1).map((s) => s.code);
  assert.ok(codes.includes('safety-life'));
  assert.ok(codes.includes('safety-c1'));
  assert.ok(!codes.includes('safety-c2'));
  assert.ok(codes.includes('mult-가'));
  // 학급 번호가 두 자리일 때 앞자리만 같은 학급과 헷갈리지 않는다
  assert.deepEqual(visibleSets([{ code: 'safety-c12' }], 1), []);
  assert.equal(visibleSets([{ code: 'safety-c12' }], 12).length, 1);
});

test('선반: 수학은 묶음마다 카드 하나(변형은 칩), 안전은 묶음마다 카드 하나', () => {
  const shelves = buildShelves(SETS, 1);
  assert.deepEqual(
    shelves.math.map((c) => c.title),
    ['가 과일 가게', '다 빵집'],
  );
  const ga = shelves.math[0];
  assert.equal(ga.code, 'mult-가', '카드 코드는 기본 묶음');
  assert.deepEqual(
    ga.sets.map((s) => s.chip),
    ['기본', '한 번 더'],
  );
  assert.equal(ga.itemCount, 7);
  assert.equal(ga.art, 'scene_fruit');
  assert.deepEqual(
    shelves.math[1].sets.map((s) => s.chip),
    ['기본', '2단'],
  );
  assert.deepEqual(
    shelves.safety.map((c) => [c.code, c.title, c.safety]),
    [
      ['safety-c1', '우리 학급 생활·안전', true],
      ['safety-life', '공용 생활·안전', true],
    ],
  );
  assert.deepEqual(buildShelves([], 1), { math: [], safety: [] });
});

test('묶음 id 로 카드와 열린 제목 찾기', () => {
  const shelves = buildShelves(SETS, 1);
  const card = cardOfSet(shelves, 3);
  assert.equal(card.title, '가 과일 가게');
  const set = card.sets.find((s) => s.id === 3);
  assert.equal(openedTitle(card, set), '가 과일 가게 (한 번 더)');
  assert.equal(openedTitle(card, card.sets[0]), '가 과일 가게');
  assert.equal(cardOfSet(shelves, 999), null);
});

test('이미 받은 학생: 그 묶음을 받은 학생만', () => {
  const assignments = [
    { itemSetId: 1, studentId: 11 },
    { itemSetId: 1, studentId: 12 },
    { itemSetId: 2, studentId: 13 },
  ];
  assert.deepEqual([...receivedStudentIds(assignments, 1)].sort(), [11, 12]);
  assert.equal(receivedStudentIds(assignments, 5).size, 0);
  assert.equal(receivedStudentIds(null, 1).size, 0);
});

test('고를 수 있는 학생과 미리 고르기', () => {
  const students = [
    { id: 11, alias: '별님', avatar: 'bear' },
    { id: 12, alias: '하늘', avatar: 'cat' },
    { id: 13, alias: '바다', avatar: 'dog', active: false },
  ];
  assert.equal(activeStudents(students).length, 2);
  assert.deepEqual(eligibleIds(students, new Set([11])), [12]);
  assert.deepEqual(preselectedIds('12', students), [12]);
  assert.deepEqual(preselectedIds('13', students), [], '사용하지 않는 학생은 고르지 않음');
  assert.deepEqual(preselectedIds('99', students), []);
  assert.deepEqual(preselectedIds(undefined, students), []);
  assert.deepEqual(preselectedIds('abc', students), []);
  assert.deepEqual(namesById(students), { 11: '별님', 12: '하늘', 13: '바다' });
});

test('학생 고르기 조작', () => {
  assert.deepEqual(toggleId([1, 2], 2), [1]);
  assert.deepEqual(toggleId([1], 3), [1, 3]);
  assert.deepEqual(toggleAll([], [1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(toggleAll([1], [1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(toggleAll([1, 2, 3], [1, 2, 3]), [], '다 골라져 있으면 모두 뺌');
  assert.deepEqual(toggleAll([], []), []);
  assert.deepEqual(effectiveSelection([5, 2, 9], [2, 5, 7]), [2, 5], '고를 수 없는 학생은 빠짐');
});

test('문항 수·고른 수 글에 금지어가 없다', () => {
  assert.equal(countText(7), '7문항');
  assert.equal(countText(undefined), '0문항');
  assert.equal(selectionText(0), '고른 학생이 없습니다');
  assert.equal(selectionText(3), '3명을 골랐습니다');
  for (const t of [
    countText(7),
    selectionText(0),
    selectionText(3),
    safetyTitle({ code: 'safety-life' }),
    safetyTitle({ code: 'safety-c3' }),
  ]) {
    assert.deepEqual(findForbidden(t), []);
  }
});

// ---------- 문항 모양 ----------

const COUNT_ITEM = {
  itemId: 1,
  label: '가1',
  kind: 'count',
  form: null,
  text: '귤이 한 봉지에 2개씩 들어 있습니다. 6봉지가 있습니다.',
  picture: { pic: 'bag', obj: 'tangerine', perGroup: 2, groupCount: 6, handle: false },
  blanks: [{ seq: 0, slot: 'b', answer: 12, options: [10, 12, 13, 14] }],
};
const MUL_ITEM = {
  itemId: 2,
  label: '가5',
  kind: 'mul',
  form: 'mul',
  text: '식을 완성해 봅시다.',
  picture: { pic: 'bag', obj: 'tangerine', perGroup: 2, groupCount: 6, handle: false },
  blanks: [
    { seq: 0, slot: 'm', answer: 2, options: [2, 3, 4] },
    { seq: 1, slot: 'g', answer: 6, options: [4, 5, 6] },
    { seq: 2, slot: 'b', answer: 12, options: [10, 12, 14] },
  ],
};
const SAFETY_ITEM = {
  itemId: 3,
  label: '안1',
  kind: 'safety',
  form: null,
  text: '불이 났습니다. 어떻게 해야 할까요?',
  factId: 'fact-fire-1',
  picture: { pic: 'safety', obj: 'fire_exit', perGroup: 1, groupCount: 1, handle: false },
  blanks: [
    {
      seq: 0,
      slot: 'c',
      answer: 1,
      options: [0, 1, 2],
      optionLabels: ['숨는다', '젖은 수건으로 코와 입을 막고 나간다', '엘리베이터를 탄다'],
    },
  ],
};

test('보기 번호 기호 ①~⑧', () => {
  assert.equal(optionMark(0), '①');
  assert.equal(optionMark(3), '④');
  assert.equal(optionMark(7), '⑧');
  assert.equal(optionMark(8), '(9)');
  assert.equal(optionMark(-1), '');
  assert.equal(optionMark(null), '');
  assert.equal(optionMark(undefined), '');
});

test('안전 문항 판별: kind 또는 그림 종류', () => {
  assert.equal(isSafetyItem(SAFETY_ITEM), true);
  assert.equal(isSafetyItem({ picture: { pic: 'safety' } }), true);
  assert.equal(isSafetyItem(COUNT_ITEM), false);
  assert.equal(isSafetyItem(null), false);
});

test('수학 식: 빈칸은 비워 두고 학생 화면과 같은 모양', () => {
  const count = equationTokens(COUNT_ITEM);
  assert.deepEqual(
    count.map((t) => t.type),
    ['text', 'blank', 'unit'],
  );
  assert.equal(count[1].value, '');
  const mul = equationTokens(MUL_ITEM);
  assert.equal(mul.filter((t) => t.type === 'blank').length, 3);
  assert.deepEqual(equationTokens(SAFETY_ITEM), []);
  assert.deepEqual(equationTokens(null), []);
  assert.equal(answerBoxCount(COUNT_ITEM), 1);
  assert.equal(answerBoxCount(MUL_ITEM), 3);
  assert.equal(answerBoxCount(SAFETY_ITEM), 1);
});

test('보기와 교사용 정답 표시', () => {
  const [b] = blankChoices(SAFETY_ITEM);
  assert.deepEqual(
    b.options.map((o) => [o.mark, o.isAnswer]),
    [
      ['①', false],
      ['②', true],
      ['③', false],
    ],
  );
  const [c] = blankChoices(COUNT_ITEM);
  assert.deepEqual(
    c.options.map((o) => [o.label, o.isAnswer]),
    [
      ['10', false],
      ['12', true],
      ['13', false],
      ['14', false],
    ],
  );
  assert.equal(blankChoices(MUL_ITEM).length, 3);
  // 보기가 오지 않은 옛 서버 응답
  assert.deepEqual(blankChoices({ blanks: [{ seq: 0, slot: 'b', answer: 4 }] })[0].options, []);
  assert.equal(answerText(SAFETY_ITEM), '정답 보기 ② 젖은 수건으로 코와 입을 막고 나간다');
  assert.equal(answerText(COUNT_ITEM), '정답 2개씩 6묶음 → 12');
  assert.equal(answerText(MUL_ITEM), '정답 2 × 6 = 12');
  for (const it of [SAFETY_ITEM, COUNT_ITEM, MUL_ITEM])
    assert.deepEqual(findForbidden(answerText(it)), []);
});
