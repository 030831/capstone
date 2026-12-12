// 교사 앱 「오늘(수업 중)」 순수 함수(src/teacherapp/today/todayLogic.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REFRESH_MS,
  attemptSummary,
  countLook,
  hintLine,
  liveRowModel,
  overviewHref,
  overviewKindLabel,
  overviewShown,
  OVERVIEW_SHOWN,
  pickItem,
  recordedMessage,
  refreshDelay,
  refreshErrorLine,
  refreshNote,
  stampView,
  SUPPORT_BUTTONS,
} from '../src/teacherapp/today/todayLogic.js';
import { findForbidden } from '../src/teacherapp/labels.js';

const item = (id, label, o = {}) => ({
  itemId: id,
  label,
  status: 'IN_PROGRESS',
  supportLevel: 'NOT_OBSERVED',
  hintOpened: false,
  wrongCount: 0,
  ...o,
});
const set = { id: 1, code: 'a', dan: null, variant: false, unitLabel: '가', unitPlace: '과일 가게', unitTitle: '' };
const web = (items, currentItemId, extra = {}) => ({
  sessionId: 90,
  assignmentId: 5,
  itemSet: set,
  startedAt: '2026-12-10T05:00:00Z',
  items,
  currentItemId,
  lastAnsweredAt: '2026-12-10T05:01:00Z',
  ...extra,
});
const student = (o = {}) => ({
  studentId: 1,
  alias: '별님',
  avatar: 'bear',
  assignmentCount: 1,
  webSession: null,
  paperSession: null,
  hintOpenOnCurrentItem: false,
  idleSeconds: null,
  ...o,
});

test('refreshDelay: 마지막 시도에서 10초 뒤, 지났으면 0, 모르면 0', () => {
  assert.equal(REFRESH_MS, 10000);
  assert.equal(refreshDelay(1000, 1000), 10000);
  assert.equal(refreshDelay(1000, 4000), 7000);
  assert.equal(refreshDelay(1000, 12000), 0);
  assert.equal(refreshDelay(NaN, 5000), 0);
  assert.equal(refreshDelay(undefined, 5000), 0);
  // 시계가 거꾸로 가도 10초를 넘기지 않는다
  assert.equal(refreshDelay(10000, 1000), 10000);
});

test('refreshNote: 10초마다 새로 고침 + 마지막 시각', () => {
  assert.equal(refreshNote(null), '10초마다 새로 고침');
  const t = refreshNote(new Date('2026-12-10T05:05:10Z')); // 한국 14:05:10
  assert.match(t, /^10초마다 새로 고침 · 마지막 /);
  assert.match(t, /2:05:10/);
  assert.match(t, /오후/);
});

test('refreshErrorLine: 무슨 일 + 이전 자료 + 다시 시도 안내, 금지어 없음', () => {
  const t = refreshErrorLine('서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인한 뒤 다시 시도하세요.', new Date('2026-12-10T05:05:10Z'));
  assert.match(t, /새로 고치지 못했습니다/);
  assert.match(t, /불러온 자료를 보여 줍니다/);
  assert.match(t, /지금 새로 고침/);
  assert.deepEqual(findForbidden(t), []);
  assert.match(refreshErrorLine('', null), /이전 자료를 보여 줍니다/);
});

test('stampView: 지금 푸는 문항은 current, 손대지 않은 문항은 empty(누를 수 없음)', () => {
  const cur = stampView(item(2, '가2'), 2);
  assert.equal(cur.current, true);
  assert.equal(cur.empty, false);
  assert.equal(cur.clickable, true);

  const untouched = stampView(item(3, '가3'), 2);
  assert.equal(untouched.empty, true);
  assert.equal(untouched.clickable, false);

  assert.equal(stampView(item(1, '가1', { status: 'CORRECT' }), 2).empty, false);
  assert.equal(stampView(item(4, '가4', { wrongCount: 1 }), 2).empty, false);
  assert.equal(stampView(item(5, '가5', { hintOpened: true }), 2).empty, false);
  assert.equal(stampView(item(6, '가6', { supportLevel: 'VERBAL' }), 2).empty, false);
  assert.deepEqual(stampView(item(1, '가1', { status: 'CORRECT', supportLevel: 'VERBAL', hintOpened: true }), 2).stamp, {
    label: '가1',
    status: 'CORRECT',
    supportLevel: 'VERBAL',
    hintOpened: true,
  });
});

test('liveRowModel: 태블릿·종이·활동 없음·진행 중 회차 없음', () => {
  const items = [item(1, '가1', { status: 'CORRECT' }), item(2, '가2'), item(3, '가3')];
  const w = liveRowModel(student({ webSession: web(items, 2) }));
  assert.equal(w.kind, 'web');
  assert.equal(w.activity, '가 과일 가게');
  assert.equal(w.stamps.length, 3);
  assert.equal(w.stamps[1].current, true);
  assert.equal(w.stamps[2].empty, true);
  assert.equal(w.statusText, '가2 푸는 중');
  assert.equal(w.action, null);
  assert.equal(w.sessionId, 90);

  const paper = liveRowModel(
    student({ studentId: 2, paperSession: { sessionId: 7, assignmentId: 5, itemSet: set, startedAt: 'x' } }),
  );
  assert.equal(paper.kind, 'paper');
  assert.equal(paper.activity, '가 과일 가게');
  assert.equal(paper.stampNote, '종이로 푸는 중');
  assert.equal(paper.action.text, '결과 넣기 →');
  assert.equal(paper.action.href, '#/students/2');
  assert.equal(paper.stamps.length, 0);

  const none = liveRowModel(student({ studentId: 3, assignmentCount: 0 }));
  assert.equal(none.kind, 'none');
  assert.equal(none.stampNote, '받은 활동이 없습니다');
  assert.equal(none.action.text, '활동 주기 →');
  assert.equal(none.action.href, '#/activities?student=3');
  assert.equal(none.activity, '');

  const idle = liveRowModel(student({ studentId: 4, assignmentCount: 2 }));
  assert.equal(idle.kind, 'idle');
  assert.equal(idle.statusText, '지금 푸는 활동이 없습니다');
  assert.equal(idle.action.href, '#/activities?student=4');
});

test('liveRowModel / countLook: 도움말이 열린 채 풀이 중, 3분 넘게 무응답만 살펴볼 것', () => {
  const items = [item(1, '가1'), item(2, '가2')];
  const hint = student({ webSession: web(items, 1), hintOpenOnCurrentItem: true, idleSeconds: 20 });
  const idle = student({ studentId: 2, webSession: web(items, 1), idleSeconds: 200 });
  const calm = student({ studentId: 3, webSession: web(items, 1), idleSeconds: 179 });
  assert.equal(liveRowModel(hint).look, true);
  assert.match(liveRowModel(hint).statusText, /화면 도움말이 열린 채/);
  assert.equal(liveRowModel(idle).look, true);
  assert.match(liveRowModel(idle).statusText, /3분 넘게 답이 없습니다/);
  assert.equal(liveRowModel(calm).look, false);
  assert.equal(countLook([hint, idle, calm]), 2);
  assert.equal(countLook([]), 0);
  assert.equal(countLook(undefined), 0);
});

test('SUPPORT_BUTTONS: 네 개, 기록 없음은 NOT_OBSERVED', () => {
  assert.deepEqual(
    SUPPORT_BUTTONS.map((b) => [b.label, b.value]),
    [
      ['혼자 풂', 'INDEPENDENT'],
      ['말로 안내함', 'VERBAL'],
      ['시범을 보임', 'MODELED'],
      ['기록 없음', 'NOT_OBSERVED'],
    ],
  );
});

test('recordedMessage: 가2에 말로 안내함을 기록했습니다.', () => {
  assert.equal(recordedMessage('가2', 'VERBAL'), '가2에 말로 안내함을 기록했습니다.');
  assert.equal(recordedMessage('가2', 'INDEPENDENT'), '가2에 혼자 풂을 기록했습니다.');
  assert.equal(recordedMessage('가3', 'MODELED'), '가3에 시범을 보임을 기록했습니다.');
  assert.equal(recordedMessage('가4', 'NOT_OBSERVED'), '가4의 도움 기록을 지웠습니다.');
  for (const b of SUPPORT_BUTTONS) assert.deepEqual(findForbidden(recordedMessage('가2', b.value)), []);
});

test('attemptSummary: 수학은 낸 순서대로 "10 → 14 → 12"', () => {
  const row = {
    kind: 'multiply',
    blanks: [{ seq: 1, slot: 'b', answer: 12 }],
    attempts: [
      { blankSeq: 1, value: 10, correct: false },
      { blankSeq: 1, value: 14, correct: false },
      { blankSeq: 1, value: 12, correct: true },
    ],
  };
  assert.deepEqual(attemptSummary(row), [{ blankSeq: 1, slotLabel: '', text: '10 → 14 → 12', solved: true }]);
});

test('attemptSummary: 빈칸이 여럿이면 빈칸 이름을 붙이고 순서대로', () => {
  const row = {
    blanks: [
      { seq: 1, slot: 'm', answer: 4 },
      { seq: 2, slot: 'g', answer: 2 },
    ],
    attempts: [
      { blankSeq: 2, value: 3, correct: false },
      { blankSeq: 1, value: 4, correct: true },
    ],
  };
  const lines = attemptSummary(row);
  assert.deepEqual(
    lines.map((l) => [l.blankSeq, l.slotLabel, l.text, l.solved]),
    [
      [1, '한 묶음의 수', '4', true],
      [2, '묶음 수', '3', false],
    ],
  );
});

test('attemptSummary: 안전 문항은 "2번째 보기 “…”", 보기 문장이 없으면 번호만', () => {
  const row = {
    kind: 'safety',
    picture: { pic: 'safety', obj: 'fire_exit' },
    blanks: [{ seq: 1, slot: 'c', answer: 2, optionLabels: ['a', 'b', 'c'] }],
    attempts: [
      { blankSeq: 1, value: 1, correct: false, optionLabel: '엘리베이터를 탄다' },
      { blankSeq: 1, value: 2, correct: true, optionLabel: '계단으로 내려간다' },
    ],
  };
  assert.deepEqual(attemptSummary(row), [
    { blankSeq: 1, slotLabel: '', text: '2번째 보기 “엘리베이터를 탄다” → 3번째 보기 “계단으로 내려간다”', solved: true },
  ]);
  const old = { picture: { pic: 'safety' }, blanks: [{ seq: 1, slot: 'c' }], attempts: [{ blankSeq: 1, value: 0, correct: false }] };
  assert.equal(attemptSummary(old)[0].text, '1번째 보기');
  assert.deepEqual(attemptSummary({ attempts: [] }), []);
  assert.deepEqual(attemptSummary(null), []);
});

test('hintLine / pickItem', () => {
  assert.equal(hintLine(true), '화면 도움말이 열렸습니다.');
  assert.equal(hintLine(false), '화면 도움말은 열리지 않았습니다.');
  assert.equal(pickItem({ items: [{ itemId: 1 }, { itemId: 2, x: 1 }] }, 2).x, 1);
  assert.equal(pickItem({ items: [] }, 2), null);
  assert.equal(pickItem(null, 2), null);
});

test('overview: 종류 이름, 가는 곳, 줄여 보기', () => {
  assert.equal(overviewKindLabel('CRITERION_MET'), '기준에 닿음');
  assert.equal(overviewKindLabel('REVIEW_DUE'), '복습할 때');
  assert.equal(overviewKindLabel('OBSERVATION_MISSING'), '도움 기록 없음');
  assert.equal(overviewKindLabel('PAPER_NOT_FINISHED'), '종이 결과 입력 전');
  assert.equal(overviewKindLabel('NEW'), '확인할 기록');
  for (const k of ['CRITERION_MET', 'REVIEW_DUE', 'OBSERVATION_MISSING', 'PAPER_NOT_FINISHED']) {
    assert.deepEqual(findForbidden(overviewKindLabel(k)), []);
  }
  assert.equal(overviewHref({ studentId: 12, sessionId: 34 }), '#/students/12/s/34');
  assert.equal(overviewHref({ studentId: 12, sessionId: null }), '#/students/12');
  const many = Array.from({ length: OVERVIEW_SHOWN + 3 }, (_, i) => i);
  assert.equal(overviewShown(many, false).length, OVERVIEW_SHOWN);
  assert.equal(overviewShown(many, true).length, many.length);
  assert.deepEqual(overviewShown(null, false), []);
});

test('화면 글에 금지어가 없다', () => {
  const texts = [
    '아직 학생이 없습니다. 학생을 추가하면 입장 카드를 인쇄할 수 있습니다.',
    liveRowModel(student({ webSession: web([item(1, '가1')], 1), hintOpenOnCurrentItem: true })).statusText,
    liveRowModel(student({ webSession: web([item(1, '가1')], 1), idleSeconds: 400 })).statusText,
    liveRowModel(student({ assignmentCount: 0 })).stampNote,
    hintLine(true),
    hintLine(false),
  ];
  for (const t of texts) assert.deepEqual(findForbidden(t), [], t);
});
