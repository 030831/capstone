// 학급 코드 6칸 키캡 입력 순수 로직 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBackspace,
  applyDelete,
  applyInput,
  applyPaste,
  cleanChar,
  cleanChars,
  emptySlots,
  firstEmptyIndex,
  incompleteHint,
  isComplete,
  moveFocus,
  slotsFromCode,
  slotsToCode,
} from '../src/portal/codeSlotsLogic.js';
import { normalizeCode } from '../src/portal/portalLogic.js';

test('영숫자만 받고 소문자는 대문자로 바꾼다', () => {
  assert.equal(cleanChar('a'), 'A');
  assert.equal(cleanChar('7'), '7');
  assert.equal(cleanChar('-'), '');
  assert.equal(cleanChar('가'), '');
  assert.equal(cleanChars(' 6e-t8 fz!'), '6ET8FZ');
  // 학생 앱 코드 규칙과 같다
  for (const raw of ['abc123', 'AB C1-23', 'zz9999extra']) assert.equal(cleanChars(raw).slice(0, 6), normalizeCode(raw));
});

test('한 글자를 치면 그 칸을 채우고 다음 칸으로 간다', () => {
  let r = applyInput(emptySlots(), 0, 'a');
  assert.deepEqual(r.slots, ['A', '', '', '', '', '']);
  assert.equal(r.focus, 1);
  r = applyInput(r.slots, 1, '9');
  assert.equal(slotsToCode(r.slots), 'A9');
  assert.equal(r.focus, 2);
});

test('영숫자가 아닌 글자는 무시하고 칸과 포커스를 그대로 둔다', () => {
  const start = slotsFromCode('AB');
  const r = applyInput(start, 2, '!');
  assert.deepEqual(r.slots, start);
  assert.equal(r.focus, 2);
});

test('마지막 칸에서는 앞으로 더 가지 않는다', () => {
  const r = applyInput(slotsFromCode('ABCDE'), 5, 'f');
  assert.equal(slotsToCode(r.slots), 'ABCDEF');
  assert.equal(r.focus, 5);
});

test('글자가 있는 칸에 다른 글자를 치면 새 글자로 바뀐다', () => {
  const start = slotsFromCode('AB');
  // 칸에 A 가 있고 B 를 더 쳐서 "AB" 가 들어온 경우, 새 글자 B 를 쓴다.
  const r = applyInput(start, 0, 'AB');
  assert.equal(r.slots[0], 'B');
  assert.equal(r.focus, 1);
  // 선택한 채로 치면 한 글자만 들어온다.
  assert.equal(applyInput(start, 0, 'z').slots[0], 'Z');
});

test('칸 값이 비면 그 칸을 지운다', () => {
  const r = applyInput(slotsFromCode('ABC'), 1, '');
  assert.deepEqual(r.slots, ['A', '', 'C', '', '', '']);
  assert.equal(r.focus, 1);
});

test('Backspace: 글자가 있으면 그 칸만 지우고, 빈 칸이면 앞 칸을 지우고 앞으로 간다', () => {
  let r = applyBackspace(slotsFromCode('ABC'), 2);
  assert.equal(slotsToCode(r.slots), 'AB');
  assert.equal(r.focus, 2);
  r = applyBackspace(r.slots, 2); // 이제 2번 칸이 비었다
  assert.equal(slotsToCode(r.slots), 'A');
  assert.equal(r.focus, 1);
  r = applyBackspace(emptySlots(), 0);
  assert.equal(r.focus, 0);
});

test('Delete 는 그 칸만 지우고 제자리', () => {
  const r = applyDelete(slotsFromCode('ABC'), 0);
  assert.deepEqual(r.slots, ['', 'B', 'C', '', '', '']);
  assert.equal(r.focus, 0);
});

test('좌우 화살표·Home·End 로 이동하고 끝에서 멈춘다', () => {
  assert.equal(moveFocus(3, 'ArrowLeft'), 2);
  assert.equal(moveFocus(3, 'ArrowRight'), 4);
  assert.equal(moveFocus(0, 'ArrowLeft'), 0);
  assert.equal(moveFocus(5, 'ArrowRight'), 5);
  assert.equal(moveFocus(3, 'Home'), 0);
  assert.equal(moveFocus(3, 'End'), 5);
  assert.equal(moveFocus(3, 'ArrowUp'), null);
});

test('붙여 넣기: 6자 이상이면 어느 칸에 붙여도 전부 채운다(소문자·기호 정리)', () => {
  for (const index of [0, 2, 5]) {
    const r = applyPaste(slotsFromCode('ZZ'), index, ' 6et-8fz ');
    assert.equal(slotsToCode(r.slots), '6ET8FZ');
    assert.equal(r.focus, 5);
    assert.equal(isComplete(r.slots), true);
  }
  assert.equal(slotsToCode(applyPaste(emptySlots(), 3, 'abcdefghij').slots), 'ABCDEF');
});

test('붙여 넣기: 6자 미만이면 그 칸부터 이어서 채운다', () => {
  const r = applyPaste(emptySlots(), 2, 'ab1');
  assert.deepEqual(r.slots, ['', '', 'A', 'B', '1', '']);
  assert.equal(r.focus, 5);
  const none = applyPaste(slotsFromCode('AB'), 2, '---');
  assert.equal(slotsToCode(none.slots), 'AB');
});

test('입력 이벤트로 여러 글자가 한꺼번에 들어와도(자동 완성) 같은 규칙으로 채운다', () => {
  assert.equal(slotsToCode(applyInput(emptySlots(), 0, '6et8fz').slots), '6ET8FZ');
  assert.equal(slotsToCode(applyInput(emptySlots(), 3, 'ab').slots), 'AB');
});

test('완성 여부, 첫 빈 칸, 안내 문장', () => {
  assert.equal(isComplete(slotsFromCode('ABC12')), false);
  assert.equal(isComplete(slotsFromCode('ABC123')), true);
  assert.equal(firstEmptyIndex(slotsFromCode('AB')), 2);
  assert.equal(firstEmptyIndex(slotsFromCode('ABC123')), -1);
  assert.equal(incompleteHint(emptySlots()), '학급 코드 6자리를 입력해 주세요.');
  assert.equal(incompleteHint(slotsFromCode('ABC')), '학급 코드 3자를 더 입력해 주세요.');
  assert.equal(slotsFromCode('abc-123xyz').join(''), 'ABC123');
});
