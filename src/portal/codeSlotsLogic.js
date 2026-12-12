// 학급 코드 6칸 키캡 입력의 순수 로직(화면 없음). 테스트: tests/portal-code-slots.test.mjs
// 규칙: 영문 대문자와 숫자만 받고(소문자는 대문자로), 그 밖의 글자는 무시한다. 학생 앱 코드 규칙(portalLogic.normalizeCode)과 같다.

export const SLOT_COUNT = 6;

/** 한 글자 정리: 영숫자면 대문자로, 아니면 ''. */
export function cleanChar(ch) {
  const c = String(ch ?? '').toUpperCase();
  return /^[A-Z0-9]$/.test(c) ? c : '';
}

/** 문자열에서 영숫자만 대문자로 뽑는다(길이 제한 없음). */
export function cleanChars(text) {
  return String(text ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function emptySlots() {
  return Array.from({ length: SLOT_COUNT }, () => '');
}

/** 코드 문자열(최대 6자)을 칸 배열로. */
export function slotsFromCode(code) {
  const chars = cleanChars(code).slice(0, SLOT_COUNT).split('');
  return Array.from({ length: SLOT_COUNT }, (_, i) => chars[i] || '');
}

/** 칸 배열을 코드 문자열로(빈 칸은 건너뛰지 않고 이어 붙인다: 채워진 글자만). */
export function slotsToCode(slots) {
  return slots.join('');
}

export function isComplete(slots) {
  return slots.length === SLOT_COUNT && slots.every((c) => c.length === 1);
}

export function firstEmptyIndex(slots) {
  const i = slots.findIndex((c) => !c);
  return i < 0 ? -1 : i;
}

const clampIndex = (i) => Math.max(0, Math.min(SLOT_COUNT - 1, i));

/**
 * 칸 하나의 입력값이 바뀌었을 때(타자·자동 완성·붙여 넣기 후 input 이벤트 모두).
 * - 값이 비었으면 그 칸을 지운다(제자리).
 * - 영숫자가 하나도 없으면(예: "!") 아무것도 바꾸지 않는다.
 * - 칸에 이미 글자가 있는 채로 한 글자가 더 들어와 두 글자가 되면 새로 들어온 글자를 쓴다.
 * - 한 글자면 그 칸을 채우고 다음 칸으로. 여러 글자면(자동 완성 등) 그 칸부터 차례로 채운다. 6자 이상이면 0번 칸부터 전부 채운다.
 * 반환: { slots, focus }  focus 는 다음에 포커스를 둘 칸 번호.
 */
export function applyInput(slots, index, rawValue) {
  const raw = String(rawValue ?? '');
  const next = slots.slice();
  if (raw === '') {
    next[index] = '';
    return { slots: next, focus: index };
  }
  let chars = cleanChars(raw);
  if (!chars) return { slots: next, focus: index };
  const prev = slots[index];
  if (prev && chars.length === 2) {
    const at = chars.indexOf(prev);
    chars = at >= 0 ? chars.slice(0, at) + chars.slice(at + 1) : chars.slice(1);
  }
  return pasteChars(slots, index, chars);
}

/** 붙여 넣기. 6자 이상이면 어느 칸에 붙여도 0번 칸부터 전부 채운다. 6자 미만이면 그 칸부터 이어서 채운다. */
export function applyPaste(slots, index, text) {
  const chars = cleanChars(text);
  if (!chars) return { slots: slots.slice(), focus: index };
  return pasteChars(slots, index, chars);
}

function pasteChars(slots, index, chars) {
  const next = slots.slice();
  if (chars.length >= SLOT_COUNT) {
    const six = chars.slice(0, SLOT_COUNT).split('');
    return { slots: six, focus: SLOT_COUNT - 1 };
  }
  let i = index;
  for (const ch of chars) {
    if (i >= SLOT_COUNT) break;
    next[i] = ch;
    i += 1;
  }
  return { slots: next, focus: clampIndex(i) };
}

/** Backspace: 칸에 글자가 있으면 그 칸을 지우고 제자리, 빈 칸이면 앞 칸을 지우고 앞 칸으로. */
export function applyBackspace(slots, index) {
  const next = slots.slice();
  if (next[index]) {
    next[index] = '';
    return { slots: next, focus: index };
  }
  if (index > 0) {
    next[index - 1] = '';
    return { slots: next, focus: index - 1 };
  }
  return { slots: next, focus: 0 };
}

/** Delete: 그 칸만 지우고 제자리. */
export function applyDelete(slots, index) {
  const next = slots.slice();
  next[index] = '';
  return { slots: next, focus: index };
}

/** 키 이동. ArrowLeft/ArrowRight/Home/End 만 받고 모르는 키는 null. 끝에서 멈춘다(돌지 않음). */
export function moveFocus(index, key) {
  if (key === 'ArrowLeft') return clampIndex(index - 1);
  if (key === 'ArrowRight') return clampIndex(index + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return SLOT_COUNT - 1;
  return null;
}

/** 입장하기를 눌렀을 때 안내 문장. 6자가 아니면 부족한 글자 수를 차분하게 알린다. */
export function incompleteHint(slots) {
  const filled = slots.filter(Boolean).length;
  if (filled === 0) return '학급 코드 6자리를 입력해 주세요.';
  return `학급 코드 ${SLOT_COUNT - filled}자를 더 입력해 주세요.`;
}
