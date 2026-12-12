// StatusBadge · LiveDot · EmptyState 가 함께 쓰는 이름표. 화면 없이 tests/ui-primitives.test.mjs 로 시험합니다.

export const BADGE_TONES = Object.freeze(['neutral', 'leaf', 'water', 'plum', 'tangerine', 'ink', 'blocked']);

export function normalizeBadgeTone(tone) {
  return BADGE_TONES.includes(tone) ? tone : 'neutral';
}

export const LIVE_STATES = Object.freeze(['live', 'connecting', 'offline']);

export function normalizeLiveState(state) {
  return LIVE_STATES.includes(state) ? state : 'offline';
}

/** label 을 안 줬을 때 쓰는 기본 이름 */
export const LIVE_DEFAULT_LABEL = Object.freeze({
  live: '실시간으로 연결됨',
  connecting: '연결하는 중',
  offline: '연결 끊김',
});

export const ILLUSTRATIONS = Object.freeze(['classroom', 'students', 'records', 'search', 'server', 'items']);

export function normalizeIllustration(name) {
  return ILLUSTRATIONS.includes(name) ? name : 'items';
}

/** Skeleton 크기 값: 숫자는 px, 문자열은 그대로(100% 등). */
export function cssSize(v, fallback) {
  if (v === undefined || v === null) return fallback;
  return typeof v === 'number' ? `${v}px` : v;
}

/** 여러 줄 스켈레톤: 마지막 줄은 짧게 해 글이 끝나는 모양을 낸다. 줄마다 폭(%) 배열 */
export function lineWidths(lines) {
  const n = Math.max(1, Math.floor(lines) || 1);
  return Array.from({ length: n }, (_, i) => (n > 1 && i === n - 1 ? 62 : 100));
}
