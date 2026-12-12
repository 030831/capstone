// 교사 앱 「학생」 화면 순수 함수(src/teacherapp/students/gridLogic.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { findForbidden } from '../src/teacherapp/labels.js';
import {
  activePaperSession,
  allFilled,
  cellNote,
  compareSessions,
  findSessionGroup,
  gridColumns,
  gridRow,
  initialPaperCell,
  isSafetyItem,
  mergeAssignments,
  paperInputLabel,
  paperSavedMessage,
  paperFailedMessage,
  paperSlotCaption,
  paperValuesFor,
  planPaperCommit,
  recordRowOfStudent,
  selfReportShort,
  showsInputs,
  studentAddedMessage,
  validateNewStudent,
} from '../src/teacherapp/students/gridLogic.js';

const sess = (id, assignmentId, startedAt, extra = {}) => ({
  sessionId: id,
  assignmentId,
  medium: 'WEB',
  status: 'COMPLETED',
  selfReport: null,
  startedAt,
  completedAt: startedAt,
  items: [],
  ...extra,
});

const stamps = (labels, supportLevel = 'INDEPENDENT') =>
  labels.map((label, i) => ({
    itemId: 100 + i,
    seq: i + 1,
    label,
    status: 'CORRECT',
    supportLevel,
    hintOpened: false,
  }));

test('mergeAssignments: 활동마다 회차를 묶고 오래된 회차가 위, 가장 최근이 아래', () => {
  const assignments = [{ assignmentId: 1 }, { assignmentId: 2 }];
  const sessions = [
    sess(30, 1, '2026-12-08T01:00:00Z'),
    sess(10, 1, '2026-12-01T01:00:00Z'),
    sess(20, 1, '2026-12-03T01:00:00Z'),
    sess(40, 2, '2026-12-02T01:00:00Z'),
    sess(99, 7, '2026-12-02T01:00:00Z'), // 받은 활동에 없는 회차는 버린다
  ];
  const groups = mergeAssignments(assignments, sessions);
  assert.deepEqual(
    groups.map((g) => g.assignmentId),
    [1, 2],
  );
  assert.deepEqual(
    groups[0].sessions.map((s) => s.sessionId),
    [10, 20, 30],
  );
  assert.deepEqual(
    groups[1].sessions.map((s) => s.sessionId),
    [40],
  );
  assert.deepEqual(mergeAssignments(null, null), []);
});

test('compareSessions: 마친 시각이 없는 진행 중 회차는 시작 시각으로, 같으면 회차 번호 순', () => {
  const done = sess(1, 1, '2026-12-01T00:00:00Z', { completedAt: '2026-12-08T00:00:00Z' });
  const running = sess(2, 1, '2026-12-05T00:00:00Z', { status: 'IN_PROGRESS', completedAt: null });
  assert.ok(compareSessions(running, done) < 0);
  const a = sess(5, 1, '2026-12-05T00:00:00Z');
  const b = sess(6, 1, '2026-12-05T00:00:00Z');
  assert.ok(compareSessions(a, b) < 0);
});

test('같은 문항의 도장이 세로로 말 → 혼으로 읽힌다(행 순서와 칸 도장)', () => {
  const first = sess(1, 1, '2026-12-01T00:00:00Z', { items: stamps(['가1', '가2'], 'VERBAL') });
  const last = sess(2, 1, '2026-12-08T00:00:00Z', { items: stamps(['가1', '가2'], 'INDEPENDENT') });
  const [group] = mergeAssignments([{ assignmentId: 1 }], [last, first]);
  const columns = gridColumns(group);
  const rows = group.sessions.map((s) => gridRow(s, columns));
  assert.deepEqual(
    rows.map((r) => r.cells[0].stamp.supportLevel),
    ['VERBAL', 'INDEPENDENT'],
  );
});

test('gridColumns: 회차 문항을 번호 순으로 합치고, 회차가 없으면 문항 수로 이름을 만든다', () => {
  const group = {
    assignment: { itemCount: 3, itemSet: { unitLabel: '가' } },
    sessions: [
      sess(1, 1, '2026-12-01T00:00:00Z', { items: stamps(['가1', '가2', '가3']).reverse() }),
    ],
  };
  assert.deepEqual(
    gridColumns(group).map((c) => c.label),
    ['가1', '가2', '가3'],
  );
  const empty = { assignment: { itemCount: 3, itemSet: { unitLabel: '가' } }, sessions: [] };
  assert.deepEqual(
    gridColumns(empty).map((c) => c.label),
    ['가1', '가2', '가3'],
  );
  assert.deepEqual(
    gridColumns(empty, [{ seq: 1, label: '나1' }]).map((c) => c.label),
    ['나1'],
  );
});

test('gridRow: 없는 문항 칸은 null, 진행 중이면 "푸는 중", 돌아보기는 짧은 글', () => {
  const s = sess(1, 1, '2026-12-01T00:00:00Z', {
    items: stamps(['가1']),
    status: 'IN_PROGRESS',
    completedAt: null,
  });
  const row = gridRow(s, [
    { seq: 1, label: '가1' },
    { seq: 2, label: '가2' },
  ]);
  assert.equal(row.inProgress, true);
  assert.equal(row.cells[1].stamp, null);
  assert.equal(row.date, s.startedAt);
  assert.equal(selfReportShort(row), '푸는 중');
  assert.equal(selfReportShort({ inProgress: false, selfReport: 'ALONE' }), '혼자');
  assert.equal(selfReportShort({ inProgress: false, selfReport: 'HELPED' }), '도움 받음');
  assert.equal(selfReportShort({ inProgress: false, selfReport: null }), '');
});

test('activePaperSession / findSessionGroup', () => {
  const sessions = [
    sess(1, 1, '2026-12-01T00:00:00Z', {
      medium: 'PAPER',
      status: 'IN_PROGRESS',
      completedAt: null,
    }),
    sess(2, 1, '2026-12-03T00:00:00Z', {
      medium: 'PAPER',
      status: 'IN_PROGRESS',
      completedAt: null,
    }),
    sess(3, 1, '2026-12-05T00:00:00Z', { medium: 'WEB', status: 'IN_PROGRESS', completedAt: null }),
    sess(4, 1, '2026-12-06T00:00:00Z', { medium: 'PAPER' }),
  ];
  assert.equal(activePaperSession(sessions).sessionId, 2);
  assert.equal(activePaperSession([sessions[3]]), null);
  const groups = mergeAssignments([{ assignmentId: 1 }, { assignmentId: 2 }], sessions);
  assert.equal(findSessionGroup(groups, 3).assignmentId, 1);
  assert.equal(findSessionGroup(groups, 77), null);
  assert.equal(findSessionGroup(groups, null), null);
});

const mathItem = {
  itemId: 1,
  seq: 1,
  label: '가1',
  blanks: [{ seq: 0, slot: 'b', answer: 12 }],
  paperAnswers: [],
};
const threeBlank = {
  itemId: 2,
  seq: 2,
  label: '나2',
  blanks: [
    { seq: 0, slot: 'm', answer: 4 },
    { seq: 1, slot: 'g', answer: 2 },
    { seq: 2, slot: 'b', answer: 8 },
  ],
  paperAnswers: [],
};
const safetyItem = {
  itemId: 3,
  seq: 1,
  label: '안1',
  kind: 'safety',
  blanks: [{ seq: 0, slot: 'c', answer: 1, optionLabels: ['가', '나', '다'] }],
  paperAnswers: [],
};

test('입력칸 이름: 수학은 빈칸 자리 이름, 안전 문항은 보기 번호', () => {
  assert.equal(paperInputLabel(mathItem, mathItem.blanks[0]), '가1 모두');
  assert.equal(paperInputLabel(threeBlank, threeBlank.blanks[0]), '나2 한 묶음의 수');
  assert.equal(paperInputLabel(threeBlank, threeBlank.blanks[1]), '나2 묶음 수');
  assert.equal(paperInputLabel(safetyItem, safetyItem.blanks[0]), '안1 보기 번호');
  assert.equal(isSafetyItem(safetyItem), true);
  assert.equal(isSafetyItem(mathItem), false);
  assert.equal(paperSlotCaption(mathItem, mathItem.blanks[0]), '');
  assert.equal(paperSlotCaption(threeBlank, threeBlank.blanks[2]), '모두');
});

test('paperValuesFor: 수 검사와 안전 문항 보기 번호 범위', () => {
  assert.deepEqual(paperValuesFor(mathItem, ['12']), { values: [12] });
  assert.deepEqual(paperValuesFor(threeBlank, ['4', '', '8']), { values: [4, null, 8] });
  assert.ok(paperValuesFor(mathItem, ['12345']).error);
  assert.deepEqual(paperValuesFor(safetyItem, ['3']), { values: [3] });
  assert.match(paperValuesFor(safetyItem, ['0']).error, /1부터 3까지/);
  assert.match(paperValuesFor(safetyItem, ['4']).error, /1부터 3까지/);
  assert.deepEqual(paperValuesFor(safetyItem, ['']), { values: [null] });
});

test('allFilled', () => {
  assert.equal(allFilled(['4', '2', '8']), true);
  assert.equal(allFilled(['4', '', '8']), false);
  assert.equal(allFilled([]), false);
});

test('planPaperCommit: 안 건드린 칸은 저장하지 않고, 바뀐 칸만 저장하고, 잘못된 값은 오류', () => {
  const fresh = initialPaperCell(mathItem);
  assert.equal(fresh.savedKey, null);
  assert.equal(planPaperCommit(mathItem, fresh).action, 'skip');

  const typed = { ...fresh, inputs: ['12'] };
  const plan = planPaperCommit(mathItem, typed);
  assert.equal(plan.action, 'save');
  assert.deepEqual(plan.values, [12]);

  const saved = { ...typed, savedKey: plan.key };
  assert.equal(planPaperCommit(mathItem, saved).action, 'skip');
  assert.equal(planPaperCommit(mathItem, { ...saved, inputs: [''] }).action, 'save'); // 지우기도 저장
  assert.equal(planPaperCommit(mathItem, { ...saved, inputs: ['x'] }).action, 'error');
});

test('initialPaperCell: 서버에 저장된 종이 값으로 칸을 채운다', () => {
  const row = {
    ...threeBlank,
    status: 'CORRECT',
    supportLevel: 'NOT_OBSERVED',
    paperAnswers: [
      { blankSeq: 0, writtenValue: 4, correct: true, reasons: [] },
      { blankSeq: 1, writtenValue: 2, correct: true, reasons: [] },
      { blankSeq: 2, writtenValue: 8, correct: true, reasons: [] },
    ],
  };
  const cell = initialPaperCell(row);
  assert.deepEqual(cell.inputs, ['4', '2', '8']);
  assert.equal(cell.stamp.status, 'CORRECT');
  assert.equal(showsInputs(cell), false);
  assert.equal(planPaperCommit(row, cell).action, 'skip');
  assert.equal(showsInputs({ ...cell, editing: true }), true);
  assert.equal(showsInputs({ ...cell, status: 'saving' }), true);
  assert.equal(showsInputs(initialPaperCell(mathItem)), true);
});

test('cellNote와 알림 문장', () => {
  assert.equal(cellNote({ status: 'idle' }), '');
  assert.equal(cellNote({ status: 'saving' }), '저장 중');
  assert.equal(cellNote({ status: 'error' }), '저장 안 됨');
  assert.equal(paperSavedMessage('가1'), '가1 저장했습니다.');
  assert.equal(
    paperFailedMessage('가1', '서버에 연결하지 못했습니다.'),
    '가1을 저장하지 못했습니다. 서버에 연결하지 못했습니다.',
  );
});

test('validateNewStudent: 가명·그림·PIN 검사', () => {
  assert.deepEqual(validateNewStudent({ alias: ' 별님 ', avatar: 'bear', pin: '' }), {
    value: { alias: '별님', avatar: 'bear' },
  });
  assert.deepEqual(validateNewStudent({ alias: '별님', avatar: 'cat', pin: '1234' }), {
    value: { alias: '별님', avatar: 'cat', pin: '1234' },
  });
  assert.ok(validateNewStudent({ alias: ' ', avatar: 'bear', pin: '' }).error);
  assert.ok(validateNewStudent({ alias: 'a'.repeat(31), avatar: 'bear', pin: '' }).error);
  assert.ok(validateNewStudent({ alias: '별님', avatar: '', pin: '' }).error);
  assert.ok(validateNewStudent({ alias: '별님', avatar: 'ufo', pin: '' }).error);
  assert.ok(validateNewStudent({ alias: '별님', avatar: 'bear', pin: '12' }).error);
});

test('studentAddedMessage와 새 줄', () => {
  assert.equal(studentAddedMessage('별님'), '별님을 추가했습니다.');
  assert.equal(studentAddedMessage('하늘'), '하늘을 추가했습니다.');
  assert.equal(studentAddedMessage('바다'), '바다를 추가했습니다.');
  const row = recordRowOfStudent({
    id: 5,
    alias: '별님',
    avatar: 'bear',
    hasPin: false,
    active: true,
  });
  assert.equal(row.assignmentCount, 0);
  assert.equal(row.latestSession, null);
});

test('이 화면의 글에 금지어가 없다(소스 전체 검사)', () => {
  const dir = new URL('../src/teacherapp/students/', import.meta.url);
  for (const name of readdirSync(dir).filter((n) => /\.(jsx?|mjs)$/.test(n))) {
    const text = readFileSync(new URL(name, dir), 'utf8');
    assert.deepEqual(findForbidden(text), [], `${name} 에 금지어가 있습니다`);
  }
});
