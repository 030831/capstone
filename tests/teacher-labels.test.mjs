// 교사 화면 순수 함수(src/teacher/labels.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerExpression,
  assignResultMessage,
  correctCountLine,
  countOrNotApplicable,
  endsWithBatchim,
  formatDateTime,
  groupItemSets,
  groupWrongChoices,
  hintLabel,
  isValidPin,
  itemSetFullName,
  itemSetTitle,
  itemSetVariantLabel,
  itemStatus,
  paperBlankLabel,
  paperInputsFromRow,
  parsePaperInputs,
  parseTeacherRoute,
  reasonSentence,
  reasonSentences,
  selfReportLabel,
  SUPPORT_LEVELS,
  supportCountsLine,
  supportLevelLabel,
  teacherHref,
} from '../src/teacher/labels.js';

test('주소 해석: 학급 목록·학급·학생·회차, 모르는 주소는 학급 목록', () => {
  assert.deepEqual(parseTeacherRoute('#/teacher'), { view: 'classes' });
  assert.deepEqual(parseTeacherRoute('#/teacher/'), { view: 'classes' });
  assert.deepEqual(parseTeacherRoute('#/teacher/c/12'), { view: 'classroom', id: 12 });
  assert.deepEqual(parseTeacherRoute('#/teacher/s/3'), { view: 'student', id: 3 });
  assert.deepEqual(parseTeacherRoute('#/teacher/r/56'), { view: 'result', id: 56 });
  assert.deepEqual(parseTeacherRoute('#/teacher/r/abc'), { view: 'classes' });
  assert.deepEqual(parseTeacherRoute('#/teacher/x/1'), { view: 'classes' });
  assert.equal(teacherHref('result', 5), '#/teacher/r/5');
  assert.equal(teacherHref('classroom', 2), '#/teacher/c/2');
  assert.equal(teacherHref('classes'), '#/teacher');
});

test('정답 식: 빈칸 셋(m·g·b)이면 "4 × 2 = 8", 빈칸 하나면 그 수', () => {
  // 서버 응답 순서와 상관없이 빈칸 번호(seq) 순서로 읽습니다.
  const three = [
    { seq: 2, slot: 'b', answer: 8 },
    { seq: 0, slot: 'm', answer: 4 },
    { seq: 1, slot: 'g', answer: 2 },
  ];
  assert.equal(answerExpression(three), '4 × 2 = 8');
  assert.equal(answerExpression([{ seq: 0, slot: 'b', answer: 4 }]), '4');
  assert.equal(answerExpression([]), '');
});

test('가능한 이유: 단정하지 않는 문장, 받침에 맞는 조사, UNCLASSIFIED 는 따로', () => {
  assert.equal(
    reasonSentence({ code: 'ONE_GROUP_LESS', description: '묶음 하나를 덜 센 값' }),
    '묶음 하나를 덜 센 값과 같습니다',
  );
  assert.equal(
    reasonSentence({ code: 'X', description: '하나 차이 나는 수' }),
    '하나 차이 나는 수와 같습니다',
  );
  assert.equal(
    reasonSentence({ code: 'UNCLASSIFIED', description: '규칙으로 설명되지 않는 값' }),
    '규칙으로 설명되지 않는 값',
  );
  // 여러 개면 모두, 없으면 "규칙으로 설명되지 않는 값" 한 줄
  assert.deepEqual(
    reasonSentences([
      { code: 'ONE_GROUP_LESS', description: '묶음 하나를 덜 센 값' },
      { code: 'PER_GROUP_ONLY', description: '한 묶음의 수만 답한 값' },
    ]),
    ['묶음 하나를 덜 센 값과 같습니다', '한 묶음의 수만 답한 값과 같습니다'],
  );
  assert.deepEqual(reasonSentences([]), ['규칙으로 설명되지 않는 값']);
  // 판정처럼 들리는 말로 끝나지 않습니다.
  for (const s of reasonSentences([{ code: 'A', description: '곱하지 않고 두 수를 더한 값' }])) {
    assert.ok(!/(입니다|했습니다|틀렸습니다)$/.test(s), s);
  }
  assert.equal(endsWithBatchim('값'), true);
  assert.equal(endsWithBatchim('수'), false);
  assert.equal(endsWithBatchim('A'), false);
});

test('문항 상태: 맞힘 / 푸는 중 / (종이) 틀림·입력 안 함·일부만 적음', () => {
  assert.equal(itemStatus({ status: 'CORRECT' }, 'WEB').label, '맞힘');
  assert.equal(itemStatus({ status: 'IN_PROGRESS' }, 'WEB').label, '푸는 중');
  assert.equal(itemStatus({ status: 'INCORRECT', paperAnswers: [] }, 'PAPER').label, '틀림');
  assert.equal(
    itemStatus({ status: 'IN_PROGRESS', paperAnswers: [] }, 'PAPER').label,
    '입력 안 함',
  );
  assert.equal(
    itemStatus(
      { status: 'IN_PROGRESS', paperAnswers: [{ blankSeq: 0, writtenValue: null }] },
      'PAPER',
    ).label,
    '입력 안 함',
  );
  assert.equal(
    itemStatus(
      {
        status: 'IN_PROGRESS',
        paperAnswers: [
          { blankSeq: 0, writtenValue: 4, correct: true },
          { blankSeq: 1, writtenValue: null, correct: false },
        ],
      },
      'PAPER',
    ).label,
    '일부만 적음',
  );
  assert.equal(itemStatus({ status: 'CORRECT', paperAnswers: [] }, 'PAPER').label, '맞힘');
});

test('종이 빈칸 결과: 맞음 / 틀림 / 안 적음', () => {
  assert.equal(paperBlankLabel({ writtenValue: 4, correct: true }).label, '맞음');
  assert.equal(paperBlankLabel({ writtenValue: 5, correct: false }).label, '틀림');
  assert.equal(paperBlankLabel({ writtenValue: null, correct: false }).label, '안 적음');
  assert.equal(paperBlankLabel(undefined).label, '안 적음');
});

test('태블릿 전용 칸: 종이(null)는 "해당 없음", 0 은 0', () => {
  assert.equal(countOrNotApplicable(null), '해당 없음');
  assert.equal(countOrNotApplicable(undefined), '해당 없음');
  assert.equal(countOrNotApplicable(0), '0번');
  assert.equal(countOrNotApplicable(2), '2번');
  assert.equal(hintLabel(null), '해당 없음');
  assert.equal(hintLabel(true), '열림');
  assert.equal(hintLabel(false), '안 열림');
});

test('사람의 도움: 기록 없음은 혼자 풂과 다른 문구, 센 수 한 줄', () => {
  assert.equal(supportLevelLabel('NOT_OBSERVED'), '기록 없음');
  assert.equal(supportLevelLabel('INDEPENDENT'), '혼자 풂');
  assert.equal(supportLevelLabel('VERBAL'), '말로 안내함');
  assert.equal(supportLevelLabel('MODELED'), '시범을 보임');
  assert.equal(SUPPORT_LEVELS[0].value, 'NOT_OBSERVED');
  assert.equal(
    supportCountsLine({ independent: 2, verbal: 1, modeled: 0, notObserved: 4 }),
    '혼자 풂 2 · 말로 안내함 1 · 시범을 보임 0 · 기록 없음 4',
  );
});

test('센 수만: "7문항 중 5문항 맞힘", 비율·점수 없음', () => {
  const line = correctCountLine(5, 7);
  assert.equal(line, '7문항 중 5문항 맞힘');
  assert.ok(!/%|점|등급|순위/.test(line));
});

test('돌아보기 문구', () => {
  assert.equal(selfReportLabel('ALONE'), '혼자서 했습니다');
  assert.equal(selfReportLabel('HELPED'), '도움을 받아 했습니다');
  assert.equal(selfReportLabel(null), '없음');
});

test('틀리게 고른 값 묶기: 같은 빈칸·같은 값은 횟수로', () => {
  const r = [{ code: 'A', description: 'a 값' }];
  assert.deepEqual(
    groupWrongChoices([
      { blankSeq: 0, value: 2, reasons: r },
      { blankSeq: 0, value: 3, reasons: [] },
      { blankSeq: 0, value: 2, reasons: r },
    ]),
    [
      { blankSeq: 0, value: 2, times: 2, reasons: r },
      { blankSeq: 0, value: 3, times: 1, reasons: [] },
    ],
  );
  assert.deepEqual(groupWrongChoices(null), []);
});

test('종이 값 입력: 빈칸은 null, 0~9999 정수만', () => {
  assert.deepEqual(parsePaperInputs(['4', '', ' 8 ']), { values: [4, null, 8] });
  assert.deepEqual(parsePaperInputs(['0']), { values: [0] });
  assert.ok(parsePaperInputs(['-1']).error);
  assert.ok(parsePaperInputs(['3.5']).error);
  assert.ok(parsePaperInputs(['10000']).error);
  assert.ok(parsePaperInputs(['가']).error);
  const row = {
    blanks: [
      { seq: 0, slot: 'm', answer: 4 },
      { seq: 1, slot: 'g', answer: 2 },
    ],
    paperAnswers: [
      { blankSeq: 0, writtenValue: 4 },
      { blankSeq: 1, writtenValue: null },
    ],
  };
  assert.deepEqual(paperInputsFromRow(row), ['4', '']);
  assert.deepEqual(paperInputsFromRow({ blanks: row.blanks, paperAnswers: [] }), ['', '']);
});

test('문항 묶음 이름과 묶기: 기본 → 한 번 더 → 단 순서', () => {
  const unit = { label: '다', place: '빵집', title: '도넛의 수를 표로 알아봅시다' };
  const sets = [
    { id: 3, code: 'mult-다-3', dan: 3, variant: false, itemCount: 7, unit },
    { id: 1, code: 'mult-다-1', dan: 1, variant: false, itemCount: 7, unit },
    {
      id: 9,
      code: 'mult-가-v',
      dan: null,
      variant: true,
      itemCount: 7,
      unit: { label: '가', place: '과일 가게', title: '귤' },
    },
    {
      id: 8,
      code: 'mult-가',
      dan: null,
      variant: false,
      itemCount: 7,
      unit: { label: '가', place: '과일 가게', title: '귤' },
    },
  ];
  const groups = groupItemSets(sets);
  assert.deepEqual(
    groups.map((g) => g.label),
    ['가', '다'],
  );
  assert.deepEqual(
    groups[0].sets.map((s) => s.code),
    ['mult-가', 'mult-가-v'],
  );
  assert.deepEqual(
    groups[1].sets.map((s) => s.code),
    ['mult-다-1', 'mult-다-3'],
  );
  assert.equal(itemSetTitle(sets[0]), '묶음 다 · 빵집 · 도넛의 수를 표로 알아봅시다');
  assert.equal(itemSetVariantLabel(sets[0]), '3단');
  assert.equal(itemSetVariantLabel(sets[2]), '한 번 더');
  assert.equal(itemSetVariantLabel(sets[3]), '기본');
  assert.equal(itemSetFullName(sets[3]), '묶음 가 · 과일 가게 · 귤 (기본)');
});

test('PIN 은 비우거나 숫자 4자리', () => {
  assert.equal(isValidPin(''), true);
  assert.equal(isValidPin('1234'), true);
  assert.equal(isValidPin('123'), false);
  assert.equal(isValidPin('12a4'), false);
});

test('활동 주기 결과: 준 학생과 건너뛴 학생을 모두 알림', () => {
  const names = { 1: '하늘', 2: '바다', 3: '별' };
  assert.equal(
    assignResultMessage(
      { created: [{ studentId: 1, studentAlias: '하늘' }], skippedStudentIds: [2, 3] },
      names,
    ),
    '하늘에게 활동을 주었습니다. 바다, 별은 이미 받은 활동이라 건너뛰었습니다.',
  );
  assert.equal(
    assignResultMessage({ created: [], skippedStudentIds: [2] }, names),
    '바다는 이미 받은 활동이라 건너뛰었습니다.',
  );
});

test('날짜: 한국 시간으로, 값이 없으면 빈 문자열', () => {
  assert.equal(formatDateTime(null), '');
  assert.equal(formatDateTime('nope'), '');
  const s = formatDateTime('2026-12-08T05:03:00Z'); // 한국 시간 14:03
  assert.match(s, /2026/);
  assert.match(s, /12/);
  assert.match(s, /2:03|14:03/);
});
