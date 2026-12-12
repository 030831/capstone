// Toast 의 순수 로직(큐, 자동 닫기 시간, 멈춤 계산). 화면 없이 tests/ui-primitives.test.mjs 로 시험합니다.

export const MAX_TOASTS = 3;
export const AUTO_DISMISS_MS = 6000;
export const TONES = Object.freeze(['success', 'info', 'caution']);

export function normalizeTone(tone) {
  return TONES.includes(tone) ? tone : 'info';
}

/** 자동으로 닫히는 시간(ms). caution 은 사용자가 닫기 전까지 남으므로 null. */
export function autoDismissMs(tone) {
  return normalizeTone(tone) === 'caution' ? null : AUTO_DISMISS_MS;
}

/**
 * 큐에 토스트를 더한다. 최대 개수를 넘으면 오래된 것부터 뺀다(caution 이어도 가장 오래됐으면 빠진다:
 * 화면이 알림으로 덮이는 것을 막는 쪽이 우선). 같은 id 가 이미 있으면 내용을 갈아 끼우고 맨 뒤로 보낸다.
 */
export function enqueueToast(list, toast, max = MAX_TOASTS) {
  const rest = list.filter((t) => t.id !== toast.id);
  const next = [...rest, { ...toast, tone: normalizeTone(toast.tone) }];
  return next.length > max ? next.slice(next.length - max) : next;
}

export function removeToast(list, id) {
  return list.filter((t) => t.id !== id);
}

/**
 * 멈췄다 다시 시작할 때 남은 시간. 멈춘 동안은 줄어들지 않고, 다시 시작해도 너무 짧게 사라지지 않도록 최소 1.5초를 준다.
 * startedAt: 타이머를 마지막으로 시작한 시각, remaining: 그때 남아 있던 시간.
 */
export function remainingAfterPause(remaining, startedAt, now, min = 1500) {
  const left = remaining - Math.max(0, now - startedAt);
  return Math.max(min, left);
}

/** 화면 낭독기에 읽히는 이름. 색만으로 뜻을 전하지 않으려고 종류를 글자로도 붙인다. */
export const TONE_LABEL = Object.freeze({ success: '완료', info: '안내', caution: '주의' });
