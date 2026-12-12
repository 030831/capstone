// 교사 화면의 요약·기준·살펴볼 것에 쓰는 순수 함수(src/teacher/labels.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerFormula,
  CRITERION_BASIS_OPTIONS,
  CRITERION_HELP,
  criterionFormInitial,
  groupOverview,
  itemCardId,
  itemSetBriefName,
  meetsLabel,
  OVERVIEW_KINDS,
  overviewHref,
  parseCriterionForm,
  reviewDueLine,
  reviewIntervalLine,
  splitReasons,
} from '../src/teacher/labels.js';

const one = (answer) => [{ seq: 0, slot: 'b', answer }];

test('정답 식: 빈칸 하나짜리도 식으로 — 세는 문제 "2개씩 3묶음 → 6", 더하기 식 문제 "3 + 3 = 6", 그 밖 "2 × 3 = 6"', () => {
  assert.equal(answerFormula({ blanks: one(6), perGroup: 2, groupCount: 3, kind: 'count' }), '2개씩 3묶음 → 6');
  assert.equal(
    answerFormula({ blanks: one(6), perGroup: 3, groupCount: 2, kind: 'build', form: 'add' }),
    '3 + 3 = 6',
  );
  assert.equal(
    answerFormula({ blanks: one(21), perGroup: 3, groupCount: 7, kind: 'build', form: 'add' }),
    '3 × 7 = 21',
    '묶음이 너무 많으면 더하기 식이 길어져 곱하기 식',
  );
  assert.equal(answerFormula({ blanks: one(6), perGroup: 2, groupCount: 3, kind: 'table' }), '2 × 3 = 6');
  assert.equal(answerFormula({ blanks: one(21), perGroup: 3, groupCount: 7, kind: 'build', form: 'mul' }), '3 × 7 = 21');
  // 빈칸 셋이면 빈칸의 정답으로
  const three = [
    { seq: 0, slot: 'm', answer: 4 },
    { seq: 1, slot: 'g', answer: 2 },
    { seq: 2, slot: 'b', answer: 8 },
  ];
  assert.equal(answerFormula({ blanks: three, perGroup: 4, groupCount: 2, kind: 'mul' }), '4 × 2 = 8');
  // perGroup·groupCount 가 없는 옛 응답이면 예전처럼 수만
  assert.equal(answerFormula({ blanks: one(4) }), '4');
});

test('가능한 이유 접기: 2개 이하는 모두 보이고, 3개 이상이면 처음 2개만 보이고 나머지는 접힘', () => {
  assert.deepEqual(splitReasons(['a', 'b']), { shown: ['a', 'b'], more: [] });
  assert.deepEqual(splitReasons(['a', 'b', 'c', 'd', 'e']), { shown: ['a', 'b'], more: ['c', 'd', 'e'] });
  assert.deepEqual(splitReasons([]), { shown: [], more: [] });
});

test('기준 폼: 문자열을 서버 값으로, 범위 밖이면 오류 문구', () => {
  const ok = parseCriterionForm(
    { basis: 'INDEPENDENT_CORRECT', minItems: ' 6 ', consecutiveSessions: '2', reviewIntervalDays: '7' },
    7,
  );
  assert.deepEqual(ok.value, {
    basis: 'INDEPENDENT_CORRECT',
    minItems: 6,
    consecutiveSessions: 2,
    reviewIntervalDays: 7,
  });
  const blankReview = parseCriterionForm(
    { basis: 'CORRECT', minItems: '7', consecutiveSessions: '1', reviewIntervalDays: '' },
    7,
  );
  assert.equal(blankReview.value.reviewIntervalDays, null);

  const base = { basis: 'CORRECT', minItems: '5', consecutiveSessions: '1', reviewIntervalDays: '' };
  assert.match(parseCriterionForm({ ...base, minItems: '8' }, 7).error, /1부터 7까지/);
  assert.match(parseCriterionForm({ ...base, minItems: '0' }, 7).error, /1부터 7까지/);
  assert.match(parseCriterionForm({ ...base, consecutiveSessions: '11' }, 7).error, /1부터 10까지/);
  assert.match(parseCriterionForm({ ...base, reviewIntervalDays: '366' }, 7).error, /1부터 365까지/);
  assert.match(parseCriterionForm({ ...base, reviewIntervalDays: '2.5' }, 7).error, /복습 간격/);
  assert.match(parseCriterionForm({ ...base, basis: 'X' }, 7).error, /무엇을 셀지/);
});

test('기준 폼 처음 값: 기준이 없으면 맞힌 문항 수·문항 수만큼·1번·복습 비움, 있으면 그 값', () => {
  assert.deepEqual(criterionFormInitial(null, 7), {
    basis: 'CORRECT',
    minItems: '7',
    consecutiveSessions: '1',
    reviewIntervalDays: '',
  });
  assert.deepEqual(
    criterionFormInitial({ basis: 'INDEPENDENT_CORRECT', minItems: 6, consecutiveSessions: 2, reviewIntervalDays: null }, 7),
    { basis: 'INDEPENDENT_CORRECT', minItems: '6', consecutiveSessions: '2', reviewIntervalDays: '' },
  );
});

test('기준 표·복습 문구: 기준 이상 여부는 글자로, 복습은 간격이 지났을 때만 한 줄', () => {
  assert.equal(meetsLabel(true), '기준 이상');
  assert.equal(meetsLabel(false), '기준보다 적음');
  assert.equal(meetsLabel(null), '');
  assert.equal(reviewDueLine({ intervalDays: 7, daysSince: 9, due: true }), '마지막으로 마친 지 9일 지났습니다.');
  assert.equal(reviewDueLine({ intervalDays: 7, daysSince: 6, due: false }), '');
  assert.equal(reviewDueLine({ intervalDays: 7, daysSince: null, due: false }), '');
  assert.equal(reviewDueLine(null), '');
  assert.equal(reviewIntervalLine({ reviewIntervalDays: 7 }), '복습 간격 7일');
  assert.equal(reviewIntervalLine({ reviewIntervalDays: null }), '');
});

test('살펴볼 것: 종류 순서로 묶고 빈 종류는 빼며, 회차 항목은 회차 결과로·활동 항목은 학생 화면으로 간다', () => {
  const items = [
    { kind: 'PAPER_NOT_FINISHED', studentId: 1, sessionId: 30 },
    { kind: 'CRITERION_MET', studentId: 2, sessionId: 10 },
    { kind: 'OBSERVATION_MISSING', studentId: 1, sessionId: 20 },
    { kind: 'CRITERION_MET', studentId: 3, sessionId: 11 },
  ];
  const groups = groupOverview(items);
  assert.deepEqual(
    groups.map((g) => [g.kind, g.items.length]),
    [
      ['CRITERION_MET', 2],
      ['OBSERVATION_MISSING', 1],
      ['PAPER_NOT_FINISHED', 1],
    ],
  );
  assert.deepEqual(groupOverview([]), []);
  assert.equal(overviewHref(items[0]), '#/teacher/r/30');
  assert.equal(overviewHref(items[2]), '#/teacher/r/20');
  assert.equal(overviewHref(items[1]), '#/teacher/s/2');
  assert.equal(overviewHref({ kind: 'REVIEW_DUE', studentId: 5, sessionId: 9 }), '#/teacher/s/5');
});

test('묶음 정보 이름과 문항 카드 id', () => {
  assert.equal(
    itemSetBriefName({ code: 'mult-다-3', dan: 3, variant: false, unitLabel: '다', unitPlace: '빵집', unitTitle: '도넛' }),
    '묶음 다 · 빵집 · 도넛 (3단)',
  );
  assert.equal(
    itemSetBriefName({ code: 'mult-가-v', dan: null, variant: true, unitLabel: '가', unitPlace: '과일 가게', unitTitle: '귤' }),
    '묶음 가 · 과일 가게 · 귤 (한 번 더)',
  );
  assert.equal(itemSetBriefName(null), '');
  assert.equal(itemCardId('가2'), 'tc-card-가2');
});

test('새 문구에는 판정 낱말(숙달·통과·미달·우수·미흡·잘함·부족)과 %·점수·등급이 없다', () => {
  const texts = [
    CRITERION_HELP,
    ...CRITERION_BASIS_OPTIONS.flatMap((o) => [o.label, o.note]),
    ...OVERVIEW_KINDS.map((k) => k.label),
    meetsLabel(true),
    meetsLabel(false),
    reviewDueLine({ daysSince: 9, due: true }),
  ];
  for (const t of texts) {
    assert.doesNotMatch(t, /숙달|통과|미달|우수|미흡|잘함|부족|%|점수|등급/, t);
  }
});
