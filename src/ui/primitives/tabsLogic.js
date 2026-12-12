// SegmentedTabs 의 순수 로직(로빙 tabindex, 화살표 이동). 화면 없이 tests/ui-primitives.test.mjs 로 시험합니다.

/** 현재 값이 가리키는 탭의 위치. 값이 없거나 모르는 값이면 첫 탭(탭이 하나도 선택 안 된 채 Tab 이 갇히지 않게). */
export function activeTabIndex(tabs, value) {
  const i = tabs.findIndex((t) => t.id === value);
  return i >= 0 ? i : 0;
}

/** 로빙 tabindex: 선택된 탭만 0, 나머지는 -1. */
export function tabIndexFor(tabs, value, index) {
  return index === activeTabIndex(tabs, value) ? 0 : -1;
}

/**
 * 키에 따라 이동할 탭 위치. 이동하면 곧바로 선택(자동 활성)된다.
 * 좌우는 끝에서 반대쪽 끝으로 돈다(탭 목록은 몇 개 안 되고 순환이 표준). 세로 배치(vertical)면 위아래 키도 받는다.
 * 모르는 키는 null.
 */
export function nextTabIndex(count, current, key, { vertical = false } = {}) {
  if (count <= 0) return null;
  const prev = vertical ? ['ArrowUp', 'ArrowLeft'] : ['ArrowLeft'];
  const next = vertical ? ['ArrowDown', 'ArrowRight'] : ['ArrowRight'];
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (next.includes(key)) return (current + 1) % count;
  if (prev.includes(key)) return (current - 1 + count) % count;
  return null;
}

export const tabId = (idPrefix, id) => `${idPrefix}-tab-${id}`;
export const panelId = (idPrefix, id) => `${idPrefix}-panel-${id}`;
