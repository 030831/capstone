// 교사 앱 회차 상세 순수 함수(src/teacherapp/session/sessionLogic.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAPER_NO_SCREEN_TEXT,
  allItemsText,
  answerText,
  attemptView,
  choiceName,
  evidenceView,
  initialLabel,
  isNotable,
  isSafetyRow,
  moveIndex,
  pageTitle,
  paperValueView,
  reasonSplit,
  reasonToggleText,
  resolveSelected,
  safetyChoiceText,
  sentenceIconName,
  statusText,
  supportNotice,
  tabletFacts,
  wrongView,
} from '../src/teacherapp/session/sessionLogic.js';
import { findForbidden } from '../src/teacherapp/labels.js';

const mathRow = (extra = {}) => ({
  itemId: 4,
  seq: 4,
  label: '가4',
  kind: 'mul',
  perGroup: 2,
  groupCount: 6,
  status: 'CORRECT',
  supportLevel: 'NOT_OBSERVED',
  wrongCount: 2,
  tapCount: 3,
  hintOpened: true,
  blanks: [{ seq: 0, slot: 'b', answer: 12 }],
  picture: { pic: 'bag', obj: 'tangerine', perGroup: 2, groupCount: 6, handle: false },
  attempts: [
    { blankSeq: 0, value: 10, correct: false },
    { blankSeq: 0, value: 14, correct: false },
    { blankSeq: 0, value: 12, correct: true },
  ],
  wrongChoices: [
    { blankSeq: 0, value: 10, reasons: [{ code: 'A', description: '묶음 하나를 덜 센 값' }, { code: 'B', description: '더하기로 센 값' }, { code: 'C', description: '다른 규칙의 값' }] },
    { blankSeq: 0, value: 14, reasons: [{ code: 'UNCLASSIFIED', description: '' }] },
  ],
  paperAnswers: null,
  ...extra,
});

const OPTIONS = ['손으로 막는다', '젖은 수건으로 코와 입을 막는다', '엘리베이터를 탄다', '창문 밖을 본다'];
const safetyRow = (extra = {}) => ({
  itemId: 9,
  seq: 2,
  label: '안2',
  kind: 'safety',
  status: 'CORRECT',
  supportLevel: 'INDEPENDENT',
  wrongCount: 1,
  tapCount: 0,
  hintOpened: false,
  factId: 'SAFE-FIRE-01',
  role: 'SAFE-01',
  blanks: [{ seq: 0, slot: 'c', answer: 1, optionLabels: OPTIONS }],
  picture: { pic: 'safety', obj: 'scene_fire', perGroup: 0, groupCount: 0, handle: false },
  attempts: [
    { blankSeq: 0, value: 0, correct: false, optionLabel: OPTIONS[0] },
    { blankSeq: 0, value: 1, correct: true, optionLabel: OPTIONS[1] },
  ],
  wrongChoices: [{ blankSeq: 0, value: 0, reasons: [], optionLabel: OPTIONS[0] }],
  paperAnswers: null,
  ...extra,
});

test('안전 문항 판별: kind 또는 그림 종류', () => {
  assert.equal(isSafetyRow(safetyRow()), true);
  assert.equal(isSafetyRow({ kind: 'mul', picture: { pic: 'safety' } }), true);
  assert.equal(isSafetyRow(mathRow()), false);
});

test('수학 낸 답: 10 → 14 → 12 맞힘', () => {
  const lines = attemptView(mathRow());
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0].steps.map((s) => s.text), ['10', '14', '12']);
  assert.equal(lines[0].solved, true);
  assert.equal(lines[0].slotName, '');
  assert.equal(lines[0].readText, '10 다음 14 다음 12, 맞힘');
});

test('수학 낸 답: 빈칸이 여럿이면 빈칸별 줄과 빈칸 이름', () => {
  const row = mathRow({
    blanks: [{ seq: 0, slot: 'm', answer: 4 }, { seq: 1, slot: 'g', answer: 2 }, { seq: 2, slot: 'b', answer: 8 }],
    attempts: [
      { blankSeq: 0, value: 4, correct: true },
      { blankSeq: 1, value: 3, correct: false },
      { blankSeq: 1, value: 2, correct: true },
      { blankSeq: 2, value: 8, correct: true },
    ],
  });
  const lines = attemptView(row);
  assert.deepEqual(lines.map((l) => l.slotName), ['한 묶음의 수', '묶음 수', '모두']);
  assert.deepEqual(lines[1].steps.map((s) => s.text), ['3', '2']);
});

test('낸 답: 아직 맞히지 못했으면 맞힘 표시 없음, 낸 답이 없으면 줄 없음', () => {
  const row = mathRow({ attempts: [{ blankSeq: 0, value: 10, correct: false }] });
  assert.equal(attemptView(row)[0].solved, false);
  assert.ok(!attemptView(row)[0].readText.includes('맞힘'));
  assert.deepEqual(attemptView(mathRow({ attempts: [] })), []);
  assert.deepEqual(attemptView(mathRow({ attempts: null })), []);
});

test('안전 낸 답: 숫자 인덱스 없이 N번째 보기 문장(값 + 1)', () => {
  const [line] = attemptView(safetyRow());
  assert.deepEqual(line.steps.map((s) => s.text), [
    '1번째 보기 "손으로 막는다"',
    '2번째 보기 "젖은 수건으로 코와 입을 막는다"',
  ]);
  assert.equal(line.solved, true);
  for (const s of line.steps) assert.ok(!/^[0-9]+$/.test(s.text));
});

test('안전 낸 답: 서버가 optionLabel 을 아직 안 주면 보기 목록에서, 그것도 없으면 N번째 보기만', () => {
  const noLabel = safetyRow({
    attempts: [{ blankSeq: 0, value: 0, correct: false }, { blankSeq: 0, value: 1, correct: true }],
  });
  assert.equal(attemptView(noLabel)[0].steps[0].text, '1번째 보기 "손으로 막는다"');
  const bare = safetyRow({
    blanks: [{ seq: 0, slot: 'c', answer: 1 }],
    attempts: [{ blankSeq: 0, value: 0, correct: false }, { blankSeq: 0, value: 3, correct: true }],
  });
  assert.deepEqual(attemptView(bare)[0].steps.map((s) => s.text), ['1번째 보기', '4번째 보기']);
});

test('choiceName: 문장이 없거나 공백이면 서수만', () => {
  assert.equal(choiceName(0, '  '), '1번째 보기');
  assert.equal(choiceName(2, '창문'), '3번째 보기 "창문"');
  assert.equal(choiceName(-1, null), '보기');
  assert.equal(safetyChoiceText(safetyRow(), 0, 2, null), '3번째 보기 "엘리베이터를 탄다"');
});

test('정답 글: 수학은 식, 안전은 정답 보기 문장(1부터)', () => {
  assert.equal(answerText(mathRow()), '2 × 6 = 12');
  assert.equal(answerText(safetyRow()), '2번째 보기 "젖은 수건으로 코와 입을 막는다"');
  assert.equal(answerText(safetyRow({ blanks: [{ seq: 0, slot: 'c', answer: 3 }] })), '4번째 보기');
});

test('틀린 값: 수학은 은/는 + 이유 문장, 같은 값은 times 로 합침', () => {
  const row = mathRow({
    wrongChoices: [
      ...mathRow().wrongChoices,
      { blankSeq: 0, value: 10, reasons: [] },
    ],
  });
  const groups = wrongView(row, 'WEB');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].lead, '10은');
  assert.equal(groups[0].times, 2);
  assert.equal(groups[0].sentences[0], '묶음 하나를 덜 센 값과 같습니다.');
  assert.equal(groups[1].lead, '14는');
  assert.equal(groups[1].sentences[0], '규칙으로 설명되지 않는 값입니다.');
});

test('틀린 값: 안전은 이유 문장 없이 고른 보기만(설명되지 않는다는 문장 금지)', () => {
  const groups = wrongView(safetyRow(), 'WEB');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].kind, 'safety');
  assert.equal(groups[0].text, '1번째 보기 "손으로 막는다"');
  assert.deepEqual(groups[0].sentences, []);
  assert.ok(!JSON.stringify(groups).includes('규칙으로 설명되지 않는'));
});

test('틀린 값: 안전 종이 값은 보기 번호 1부터', () => {
  const row = safetyRow({
    attempts: null,
    wrongChoices: null,
    paperAnswers: [{ blankSeq: 0, writtenValue: 3, correct: false, reasons: [], optionLabel: OPTIONS[2] }],
  });
  const groups = wrongView(row, 'PAPER');
  assert.equal(groups[0].text, '3번째 보기 "엘리베이터를 탄다"');
  const paper = paperValueView(row);
  assert.equal(paper[0].text, '3번째 보기 "엘리베이터를 탄다"');
  assert.equal(paper[0].correct, false);
});

test('종이 값: 수학은 적은 값, 적지 않은 칸은 적지 않음', () => {
  const row = mathRow({
    wrongCount: null,
    tapCount: null,
    hintOpened: null,
    attempts: null,
    wrongChoices: null,
    blanks: [{ seq: 0, slot: 'm', answer: 4 }, { seq: 1, slot: 'g', answer: 2 }, { seq: 2, slot: 'b', answer: 8 }],
    paperAnswers: [{ blankSeq: 0, writtenValue: 4, correct: true, reasons: [] }, { blankSeq: 2, writtenValue: 6, correct: false, reasons: [] }],
  });
  const v = paperValueView(row);
  assert.deepEqual(v.map((x) => x.text), ['4', '적지 않음', '6']);
  assert.deepEqual(v.map((x) => x.written), [true, false, true]);
  assert.equal(v[1].slotName, '묶음 수');
  assert.equal(PAPER_NO_SCREEN_TEXT, '종이로 풀어 화면 기록이 없습니다');
  assert.deepEqual(tabletFacts(row), []);
});

test('이유 나누기: 2개까지 보이고 나머지는 접음, 문구', () => {
  const s = ['가', '나', '다', '라'];
  const r = reasonSplit(s);
  assert.deepEqual(r.shown, ['가', '나']);
  assert.deepEqual(r.hidden, ['다', '라']);
  assert.equal(r.hiddenCount, 2);
  assert.equal(reasonSplit(['가']).hiddenCount, 0);
  assert.equal(reasonToggleText(2, false), '다른 이유 2개 펼치기');
  assert.equal(reasonToggleText(2, true), '다른 이유 접기');
});

test('태블릿 기록: 안전 문항은 그림 누른 횟수 줄이 없다', () => {
  assert.deepEqual(tabletFacts(mathRow()).map((f) => f.key), ['wrong', 'tap', 'hint']);
  assert.equal(tabletFacts(mathRow())[0].value, '2번');
  assert.equal(tabletFacts(mathRow())[2].value, '열림');
  assert.deepEqual(tabletFacts(safetyRow()).map((f) => f.key), ['wrong', 'hint']);
  assert.equal(tabletFacts(safetyRow())[1].value, '열지 않음');
});

test('처음 펼칠 문항: 살펴볼 만한 첫 문항, 없으면 첫 문항', () => {
  const quiet = { label: '가1', seq: 1, wrongChoices: [], hintOpened: false, paperAnswers: null };
  const noisy = { label: '가3', seq: 3, wrongChoices: [{ blankSeq: 0, value: 1 }], hintOpened: false };
  const hint = { label: '가2', seq: 2, wrongChoices: [], hintOpened: true };
  assert.equal(initialLabel([noisy, quiet, hint]), '가2');
  assert.equal(initialLabel([quiet, { ...quiet, label: '가2', seq: 2 }]), '가1');
  assert.equal(initialLabel([]), null);
  assert.equal(isNotable({ paperAnswers: [{ writtenValue: 5, correct: false }] }), true);
  assert.equal(isNotable({ paperAnswers: [{ writtenValue: 5, correct: true }] }), false);
  assert.equal(resolveSelected([quiet, hint], '가9'), '가2');
  assert.equal(resolveSelected([quiet, hint], '가1'), '가1');
});

test('화살표 키 이동: 끝에서 멈추고 다른 키는 무시', () => {
  assert.equal(moveIndex(2, 'ArrowRight', 5), 3);
  assert.equal(moveIndex(2, 'ArrowDown', 5), 3);
  assert.equal(moveIndex(2, 'ArrowLeft', 5), 1);
  assert.equal(moveIndex(0, 'ArrowUp', 5), 0);
  assert.equal(moveIndex(4, 'ArrowRight', 5), 4);
  assert.equal(moveIndex(2, 'Home', 5), 0);
  assert.equal(moveIndex(2, 'End', 5), 4);
  assert.equal(moveIndex(2, 'a', 5), null);
  assert.equal(moveIndex(0, 'ArrowRight', 0), null);
});

test('도움 기록 알림 글', () => {
  assert.equal(supportNotice('가4', 'INDEPENDENT'), '가4에 혼자 풂을 기록했습니다.');
  assert.equal(supportNotice('가4', 'VERBAL'), '가4에 말로 안내함을 기록했습니다.');
  assert.equal(supportNotice('가4', 'MODELED'), '가4에 시범을 보임을 기록했습니다.');
  assert.equal(supportNotice('가4', 'NOT_OBSERVED'), '가4의 도움 기록을 지웠습니다.');
});

test('근거 칩: 모든 문항을 센 문장은 전체 N문항 하나로', () => {
  const labels = ['가1', '가2', '가3'];
  assert.deepEqual(evidenceView({ itemLabels: labels }, 3), { all: true, count: 3, labels });
  assert.equal(allItemsText(3), '전체 3문항');
  assert.deepEqual(evidenceView({ itemLabels: ['가2'] }, 3), { all: false, count: 1, labels: ['가2'] });
  assert.deepEqual(evidenceView({ itemLabels: [] }, 3), { all: false, count: 0, labels: [] });
  assert.equal(evidenceView({ itemLabels: ['가1'] }, 1).all, false);
  assert.deepEqual(evidenceView({ itemLabels: ['가1', '가1'] }, 3).labels, ['가1']);
});

test('문장 종류별 아이콘 이름과 머리 글', () => {
  assert.equal(sentenceIconName('SCREEN_HINT'), 'Lightbulb');
  assert.equal(sentenceIconName('SUPPORT_VERBAL'), 'HandHelping');
  assert.equal(sentenceIconName('???'), 'ClipboardList');
  assert.equal(statusText('COMPLETED'), '마침');
  assert.equal(statusText('IN_PROGRESS'), '푸는 중');
  assert.equal(pageTitle('별님'), '별님의 회차');
  assert.equal(pageTitle(''), '회차');
});

test('만든 글에 금지어가 없다', () => {
  const texts = [
    PAPER_NO_SCREEN_TEXT,
    answerText(mathRow()),
    answerText(safetyRow()),
    ...attemptView(mathRow()).map((l) => l.readText),
    ...attemptView(safetyRow()).map((l) => l.readText),
    ...wrongView(mathRow(), 'WEB').flatMap((w) => [w.lead, ...w.sentences]),
    ...wrongView(safetyRow(), 'WEB').map((w) => w.text),
    ...tabletFacts(mathRow()).flatMap((f) => [f.name, f.value]),
    supportNotice('가4', 'INDEPENDENT'),
    reasonToggleText(2, false),
    allItemsText(7),
  ];
  for (const t of texts) assert.deepEqual(findForbidden(t), [], t);
});
