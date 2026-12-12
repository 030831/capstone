// PopoverSelect 의 순수 로직(키보드 이동, 글자 입력으로 찾기, 펼침 위치). 화면 없이 tests/ui-primitives.test.mjs 로 시험합니다.

/** 고를 수 있는 항목인가 */
export function isEnabled(option) {
  return Boolean(option) && !option.disabled;
}

export function firstEnabled(options) {
  return options.findIndex(isEnabled);
}

export function lastEnabled(options) {
  for (let i = options.length - 1; i >= 0; i -= 1) if (isEnabled(options[i])) return i;
  return -1;
}

/** 현재 값과 같은 항목의 위치(없으면 -1). 값은 === 로 비교해 숫자와 문자를 섞지 않는다. */
export function findSelectedIndex(options, value) {
  return options.findIndex((o) => o.value === value);
}

/**
 * from 에서 dir(+1/-1) 방향으로 다음 고를 수 있는 항목. 비활성 항목은 건너뛴다.
 * 끝에 닿으면 멈춘다(처음으로 돌아가지 않음): 목록이 짧아 한 바퀴 도는 느낌이 오히려 헷갈린다.
 * from 이 -1 이면 dir 이 +1 일 때 첫 항목, -1 일 때 마지막 항목에서 시작한다.
 */
export function nextEnabled(options, from, dir) {
  if (options.length === 0) return -1;
  if (from < 0) return dir > 0 ? firstEnabled(options) : lastEnabled(options);
  for (let i = from + dir; i >= 0 && i < options.length; i += dir) {
    if (isEnabled(options[i])) return i;
  }
  return isEnabled(options[from]) ? from : -1;
}

/** 목록을 열 때 처음 활성으로 둘 위치: 고른 항목, 비활성이거나 없으면 첫 활성 항목 */
export function initialActiveIndex(options, value) {
  const sel = findSelectedIndex(options, value);
  return sel >= 0 && isEnabled(options[sel]) ? sel : firstEnabled(options);
}

export const TYPEAHEAD_RESET_MS = 700;

export const EMPTY_TYPEAHEAD = Object.freeze({ buffer: '', at: 0 });

function startsWith(label, prefix) {
  return String(label ?? '').trim().toLocaleLowerCase('ko').startsWith(prefix);
}

/**
 * 글자 하나를 받아 이동할 항목을 정한다.
 * - 0.7초 안에 이어서 친 글자는 한 단어로 모은다("서울" → "서" 뒤 "울").
 * - 같은 글자만 반복해 치면 그 글자로 시작하는 항목을 차례로 돈다.
 * - 한 글자짜리가 아닌 키(Enter, Arrow 등)와 Ctrl/Meta/Alt 조합은 무시한다.
 * 반환: { state, index } — index 가 null 이면 움직이지 않는다.
 */
export function typeaheadStep(state, key, now, options, activeIndex) {
  if (typeof key !== 'string' || [...key].length !== 1 || (key === ' ' && state.buffer === '')) {
    return { state, index: null };
  }
  const fresh = now - state.at > TYPEAHEAD_RESET_MS ? '' : state.buffer;
  const buffer = (fresh + key).toLocaleLowerCase('ko');
  const next = { buffer, at: now };
  const total = options.length;
  if (total === 0) return { state: next, index: null };
  const repeated = [...buffer].every((c) => c === buffer[0]);
  const needle = repeated ? buffer[0] : buffer;
  // 반복 입력이면 현재 항목 다음부터, 새 단어면 현재 항목부터 찾는다(이미 맞으면 그대로 있는다).
  const startOffset = repeated && buffer.length > 1 ? 1 : 0;
  const base = activeIndex >= 0 ? activeIndex : 0;
  for (let step = 0; step < total; step += 1) {
    const i = (base + startOffset + step) % total;
    if (isEnabled(options[i]) && startsWith(options[i].label, needle)) {
      return { state: next, index: i };
    }
  }
  return { state: next, index: null };
}

/**
 * 트리거 버튼에서 키를 눌렀을 때 목록을 열어야 하는가, 열면서 어디를 활성으로 둘 것인가.
 * 반환: null(아무 일 없음) | { open: true, active: 'selected' | 'first' | 'last' }
 */
export function triggerKeyAction(key) {
  switch (key) {
    case 'ArrowDown':
    case 'Enter':
    case ' ':
      return { open: true, active: 'selected' };
    case 'ArrowUp':
      return { open: true, active: 'selected' };
    case 'Home':
      return { open: true, active: 'first' };
    case 'End':
      return { open: true, active: 'last' };
    default:
      return null;
  }
}

/**
 * 열린 목록에서 키 하나를 처리한다.
 * 반환: { active, commit, close, focusTrigger, preventDefault }
 *  - commit: true 면 active 항목을 고른다.
 *  - close: true 면 닫는다. focusTrigger 가 true 면 트리거로 포커스를 돌려준다(Tab 은 돌려주지 않고 흐름대로 넘긴다).
 */
export function listKeyAction({ key, options, active }) {
  const same = { active, commit: false, close: false, focusTrigger: false, preventDefault: false };
  switch (key) {
    case 'ArrowDown':
      return { ...same, active: nextEnabled(options, active, 1), preventDefault: true };
    case 'ArrowUp':
      return { ...same, active: nextEnabled(options, active, -1), preventDefault: true };
    case 'Home':
      return { ...same, active: firstEnabled(options), preventDefault: true };
    case 'End':
      return { ...same, active: lastEnabled(options), preventDefault: true };
    case 'Enter':
    case ' ':
      return { ...same, commit: active >= 0 && isEnabled(options[active]), close: true, focusTrigger: true, preventDefault: true };
    case 'Escape':
      return { ...same, close: true, focusTrigger: true, preventDefault: true };
    case 'Tab':
      return { ...same, close: true };
    default:
      return same;
  }
}

/**
 * 목록을 화면 어디에 둘지 정한다(position: fixed 좌표).
 * - 아래 공간이 목록 높이보다 모자라고 위가 더 넓으면 위로 펼친다.
 * - 가로는 align 쪽에 맞추되 화면 가장자리(margin)를 넘지 않는다. 360px 폭에서도 밖으로 나가지 않는다.
 * - maxHeight 는 펼친 쪽 남은 공간까지만이라 목록이 화면을 넘으면 안에서 스크롤된다.
 */
export function computePlacement({
  triggerRect,
  viewport,
  contentHeight,
  contentWidth,
  align = 'start',
  gap = 6,
  margin = 8,
  minWidth = 0,
}) {
  const below = viewport.height - triggerRect.bottom - gap - margin;
  const above = triggerRect.top - gap - margin;
  const side = contentHeight > below && above > below ? 'top' : 'bottom';
  const room = side === 'bottom' ? below : above;
  const maxHeight = Math.max(96, Math.floor(room));
  const height = Math.min(contentHeight, maxHeight);
  const maxWidth = Math.max(0, viewport.width - margin * 2);
  const width = Math.min(Math.max(contentWidth, triggerRect.width, minWidth), maxWidth);
  let left = align === 'end' ? triggerRect.right - width : triggerRect.left;
  left = Math.min(Math.max(left, margin), Math.max(margin, viewport.width - margin - width));
  const top = side === 'bottom' ? triggerRect.bottom + gap : triggerRect.top - gap - height;
  return { side, top: Math.round(top), left: Math.round(left), width: Math.round(width), maxHeight };
}
