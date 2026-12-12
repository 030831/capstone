// 교사 앱 「학생 명단 관리」 순수 함수(src/teacherapp/students/rosterLogic.js)와 아바타 12종 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AVATARS, avatarName, findForbidden } from '../src/teacherapp/labels.js';
import { AVATARS as STUDENT_AVATARS, avatarName as studentAvatarName } from '../src/student/logic.js';
import {
  ARCHIVE_BODY,
  CLEAR_PIN_BODY,
  PIN_CLEAR_CONFIRM,
  PIN_HELP,
  RESTORE_BODY,
  avatarIndex,
  buildEditPatch,
  buildPinPatch,
  describeUpdateError,
  filterRoster,
  isCompletePin,
  mergeRoster,
  onlyDigits,
  patchRosterRow,
  pinArrow,
  pinBackspace,
  pinBadgeText,
  pinPasted,
  pinTyped,
  rosterCounts,
  rosterMessages,
} from '../src/teacherapp/students/rosterLogic.js';

const TWELVE = ['rabbit', 'bear', 'cat', 'dog', 'bird', 'fish', 'turtle', 'squirrel', 'penguin', 'frog', 'owl', 'deer'];

test('아바타 12종: 번호표 · 한국어 이름 · 학생 앱 표와 같다', () => {
  assert.deepEqual(AVATARS.map((a) => a.id), TWELVE);
  assert.deepEqual(STUDENT_AVATARS.map((a) => a.id), TWELVE);
  assert.equal(avatarName('penguin'), '펭귄');
  assert.equal(avatarName('frog'), '개구리');
  assert.equal(avatarName('owl'), '부엉이');
  assert.equal(avatarName('deer'), '사슴');
  assert.equal(studentAvatarName('deer'), '사슴');
  assert.equal(avatarIndex('deer'), 11);
  assert.equal(avatarIndex('없음'), null);
});

test('아바타 그림: 12종 모두 80×80 그림이 있고 기존 8종 코드는 그대로', () => {
  const src = readFileSync(new URL('../src/student/avatars.jsx', import.meta.url), 'utf8');
  for (const id of TWELVE) assert.match(src, id === 'rabbit' ? /case 'rabbit':/ : new RegExp(`case '${id}':`), id);
  assert.match(src, /viewBox="0 0 80 80"/);
  for (const id of ['penguin', 'frog', 'owl', 'deer']) assert.match(src, new RegExp(`${id}: '#`), `${id} 바탕색`);
});

test('PIN 칸: 숫자만, 다음 칸으로, 4자리까지', () => {
  assert.equal(onlyDigits('a1-2 ３'), '123');
  assert.deepEqual(pinTyped('', 0, '1'), { pin: '1', focus: 1 });
  assert.deepEqual(pinTyped('1', 1, '2'), { pin: '12', focus: 2 });
  assert.deepEqual(pinTyped('123', 3, '4'), { pin: '1234', focus: 3 });
  assert.deepEqual(pinTyped('', 0, 'x'), { pin: '', focus: 0 }, '숫자가 아니면 무시');
  assert.deepEqual(pinTyped('', 3, '5'), { pin: '5', focus: 1 }, '앞 칸이 비면 앞에서부터 채운다');
  assert.deepEqual(pinTyped('1234', 1, '9'), { pin: '1934', focus: 2 }, '칸의 숫자를 바꾼다');
  assert.deepEqual(pinTyped('1234', 1, '29'), { pin: '1934', focus: 2 }, '이미 있는 칸에 더 치면 새 글자만');
  assert.deepEqual(pinTyped('12', 1, ''), { pin: '1', focus: 1 }, '비우면 그 칸 숫자를 지운다');
});

test('PIN 칸: 지우기 키는 칸의 숫자, 비었으면 앞 칸의 숫자', () => {
  assert.deepEqual(pinBackspace('123', 2), { pin: '12', focus: 2 });
  assert.deepEqual(pinBackspace('12', 2), { pin: '1', focus: 1 });
  assert.deepEqual(pinBackspace('', 0), { pin: '', focus: 0 });
  assert.deepEqual(pinBackspace('1', 0), { pin: '', focus: 0 });
});

test('PIN 칸: 붙여넣기는 숫자만 4자리, 화살표 이동', () => {
  assert.deepEqual(pinPasted('', 0, '1234'), { pin: '1234', focus: 3 });
  assert.deepEqual(pinPasted('9', 2, ' 12-34 56'), { pin: '1234', focus: 3 }, '4자리 넘으면 처음부터');
  assert.deepEqual(pinPasted('1', 1, '23'), { pin: '123', focus: 3 });
  assert.deepEqual(pinPasted('1', 0, 'abc'), { pin: '1', focus: 0 });
  assert.equal(pinArrow(0, 'ArrowLeft'), 0);
  assert.equal(pinArrow(1, 'ArrowRight'), 2);
  assert.equal(pinArrow(3, 'ArrowRight'), 3);
  assert.equal(pinArrow(2, 'Home'), 0);
  assert.equal(pinArrow(0, 'End'), 3);
  assert.equal(pinArrow(0, 'a'), null);
});

test('PIN 요청: 4자리만 보내고, 해제·보관·복원 본문 모양', () => {
  assert.equal(isCompletePin('0042'), true);
  assert.equal(isCompletePin('042'), false);
  assert.deepEqual(buildPinPatch('0042'), { body: { pin: '0042' } });
  assert.match(buildPinPatch('12').error, /4자리/);
  assert.deepEqual(CLEAR_PIN_BODY, { clearPin: true });
  assert.deepEqual(ARCHIVE_BODY, { active: false });
  assert.deepEqual(RESTORE_BODY, { active: true });
  assert.ok(!('pin' in CLEAR_PIN_BODY));
});

test('편집 요청: 바뀐 것만 담고, 빈 가명·모르는 그림·변화 없음을 가려낸다', () => {
  const orig = { id: 1, alias: '별님', avatar: 'rabbit' };
  assert.deepEqual(buildEditPatch(orig, { alias: ' 달님 ', avatar: 'rabbit' }), { body: { alias: '달님' } });
  assert.deepEqual(buildEditPatch(orig, { alias: '별님', avatar: 'owl' }), { body: { avatar: 'owl' } });
  assert.deepEqual(buildEditPatch(orig, { alias: '달님', avatar: 'deer' }), { body: { alias: '달님', avatar: 'deer' } });
  assert.deepEqual(buildEditPatch(orig, { alias: '별님', avatar: 'rabbit' }), { unchanged: true });
  assert.ok(buildEditPatch(orig, { alias: '  ', avatar: 'rabbit' }).error);
  assert.ok(buildEditPatch(orig, { alias: 'a'.repeat(31), avatar: 'rabbit' }).error);
  assert.ok(buildEditPatch(orig, { alias: '별님', avatar: 'dragon' }).error);
});

test('명단: 사용 중 줄 + 보관 학생을 합치고 나누고 세고, 서버 응답으로 줄을 고친다', () => {
  const records = [
    { id: 1, alias: '별님', avatar: 'rabbit', hasPin: false, active: true, assignmentCount: 2, latestSession: null },
    { id: 2, alias: '하늘', avatar: 'bear', hasPin: true, active: true, assignmentCount: 0, latestSession: null },
  ];
  const all = [
    { id: 1, alias: '별님', avatar: 'rabbit', hasPin: false, active: true },
    { id: 2, alias: '하늘', avatar: 'bear', hasPin: true, active: true },
    { id: 3, alias: '구름', avatar: 'cat', hasPin: true, active: false },
  ];
  const rows = mergeRoster(records, all);
  assert.deepEqual(rows.map((r) => [r.id, r.archived]), [[1, false], [2, false], [3, true]]);
  assert.equal(rows[2].assignmentCount, 0);
  assert.deepEqual(rosterCounts(rows), { active: 2, archived: 1 });
  assert.deepEqual(filterRoster(rows, 'archived').map((r) => r.id), [3]);
  assert.deepEqual(filterRoster(rows, 'active').map((r) => r.id), [1, 2]);
  const patched = patchRosterRow(rows, { id: 1, alias: '달님', avatar: 'owl', hasPin: true, active: true });
  assert.equal(patched[0].alias, '달님');
  assert.equal(patched[0].hasPin, true);
  assert.equal(patched[0].assignmentCount, 2, '받은 활동 수는 그대로');
  assert.deepEqual(mergeRoster(null, null), []);
  assert.equal(pinBadgeText(true), 'PIN 있음');
  assert.equal(pinBadgeText(false), 'PIN 없음');
});

test('시연 보호 409 는 오류가 아니라 차분한 주의 안내', () => {
  const server = '시연반의 기본 학생은 이름을 바꾸거나 보관할 수 없습니다.';
  const err = Object.assign(new Error(server), { kind: 'http', status: 409, code: 'DEMO_STUDENT_PROTECTED' });
  assert.deepEqual(describeUpdateError(err), { tone: 'caution', text: server });
  assert.equal(describeUpdateError(Object.assign(new Error('다른 문제'), { status: 500 })).tone, 'error');
  assert.ok(describeUpdateError({}).text.length > 0);
});

test('안내 문장에 금지어가 없고 PIN 숫자를 말하지 않는다', () => {
  const texts = [
    PIN_HELP,
    PIN_CLEAR_CONFIRM,
    ...Object.values(rosterMessages).map((f) => f('하늘')),
  ];
  for (const t of texts) assert.deepEqual(findForbidden(t), [], t);
  assert.equal(rosterMessages.added('새싹'), '새싹을 추가했습니다.');
  assert.equal(rosterMessages.archived('하늘'), '하늘을 보관함으로 옮겼습니다. 기록은 그대로 남습니다.');
  assert.ok(!/\d/.test(rosterMessages.pinSet('하늘')));
});
