// 실시간 연결(SSE)의 순수 규칙. React·브라우저를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-live.test.mjs).
// 계약: 서버는 hello 한 번, 15초마다 ping, 변화가 있으면 classroom 신호를 보냅니다. 신호에는 값이 아니라 종류와 번호만 있습니다.

/** 신호를 받은 뒤 화면을 다시 읽기 전에 묶는 시간(밀리초). 같은 순간의 신호를 한 번에 읽습니다. */
export const COALESCE_MS = 200;
/** 이 시간 동안 ping 도 신호도 없으면 연결이 죽은 것으로 보고 닫습니다(서버 ping 은 15초). */
export const PING_TIMEOUT_MS = 40_000;
/** 다시 연결하기까지의 기다림: 3초 → 6초 → 12초 … 최대 60초 */
export const BACKOFF_BASE_MS = 3_000;
export const BACKOFF_MAX_MS = 60_000;
/** 서버가 연결을 30분 뒤에 닫으므로, 이 시간 넘게 이어진 연결이 끝난 것은 오류가 아니라 정해진 교체로 봅니다. */
export const ROTATE_AFTER_MS = 25 * 60_000;

export const SIGNAL_TYPES = Object.freeze([
  'SESSION_STARTED',
  'ANSWER_SUBMITTED',
  'SESSION_COMPLETED',
  'SUPPORT_RECORDED',
  'PAPER_UPDATED',
  'NOTE_ADDED',
  'ROSTER_CHANGED',
  'CLASSROOM_UPDATED',
  'ASSIGNMENT_CHANGED',
]);

/** 학급 전체에 영향을 주는 신호(학생 번호가 없어도 열린 학생 창이 다시 읽는다). */
const CLASSROOM_WIDE = new Set(['ROSTER_CHANGED', 'CLASSROOM_UPDATED', 'ASSIGNMENT_CHANGED']);

/** 연결 상태 → 화면 글자 */
export const STREAM_LABEL = Object.freeze({
  live: '실시간 연결됨',
  connecting: '연결하는 중',
  offline: '10초마다 새로 고침 중',
});

export function streamLabel(state) {
  return STREAM_LABEL[state] || STREAM_LABEL.offline;
}

/** 서버가 보낸 data 문자열 → 신호 객체. 모양이 틀리면 null. */
export function parseSignal(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || typeof data.type !== 'string') return null;
  if (!SIGNAL_TYPES.includes(data.type)) return null;
  const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
  return {
    type: data.type,
    classroomId: num(data.classroomId),
    studentId: num(data.studentId),
    sessionId: num(data.sessionId),
    itemId: num(data.itemId),
    at: typeof data.at === 'string' ? data.at : null,
  };
}

/** 몇 번째 실패인지(0부터)에 따른 기다림: 0 → 3초, 1 → 6초, 2 → 12초 … 60초에서 멈춤 */
export function backoffDelay(attempt) {
  const n = Math.max(0, Math.floor(Number(attempt) || 0));
  return Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.min(n, 10));
}

/**
 * 연결이 끝났을 때 다음에 할 일.
 *  - 오래 이어진 연결(교체 시각)이 끝났으면 바로 새 티켓으로 다시 연결하고, 실패 횟수는 0으로 둡니다.
 *  - 그 밖에는 실패로 보고 backoffDelay 만큼 기다립니다(그동안 화면은 10초 새로 고침으로 지냅니다).
 */
export function planReconnect(attempt, uptimeMs) {
  if (Number.isFinite(uptimeMs) && uptimeMs >= ROTATE_AFTER_MS) {
    return { delay: 0, nextAttempt: 0, rotated: true };
  }
  const a = Math.max(0, Math.floor(Number(attempt) || 0));
  return { delay: backoffDelay(a), nextAttempt: a + 1, rotated: false };
}

/** 마지막으로 서버 소식(hello·ping·신호)을 들은 뒤 너무 오래 조용한지 */
export function isStale(lastHeardAt, now, timeout = PING_TIMEOUT_MS) {
  if (!Number.isFinite(lastHeardAt)) return false;
  return now - lastHeardAt > timeout;
}

/**
 * 짧은 시간에 몰려 온 값을 한 번에 넘겨 주는 묶음기. 첫 값이 들어오면 ms 뒤에 그때까지 모인 값을 한 번에 flush 합니다.
 * 값이 계속 들어와도 기다림을 늘리지 않으므로(첫 값 기준) 화면 갱신이 ms 이상 늦어지지 않습니다.
 * timers: 시험에서 가짜 시계를 넣을 수 있게 { set, clear } 를 받습니다.
 */
// 브라우저의 setTimeout 은 window 에 붙여 불러야 하므로(객체의 메서드로 부르면 오류) 감싸서 쓴다.
const REAL_TIMERS = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h) };

export function createCoalescer(flush, ms = COALESCE_MS, timers = REAL_TIMERS) {
  let batch = [];
  let handle = null;
  const run = () => {
    handle = null;
    const out = batch;
    batch = [];
    if (out.length > 0) flush(out);
  };
  return {
    push(value) {
      batch.push(value);
      if (handle == null) handle = timers.set(run, ms);
    },
    /** 기다리지 않고 지금 넘긴다 */
    flush() {
      if (handle != null) {
        timers.clear(handle);
        run();
      }
    },
    cancel() {
      if (handle != null) timers.clear(handle);
      handle = null;
      batch = [];
    },
    pending() {
      return batch.length;
    },
  };
}

/** 신호 묶음이 이 학생의 화면(미러링·메모)을 다시 읽어야 하는 것인지 */
export function batchTouchesStudent(batch, studentId) {
  if (studentId == null) return false;
  return (batch || []).some((s) => s.studentId === studentId || (s.studentId == null && CLASSROOM_WIDE.has(s.type)));
}

/** 신호 묶음에 메모 변화가 있는지(메모 목록을 다시 읽을 때) */
export function batchHasNote(batch, studentId) {
  return (batch || []).some((s) => s.type === 'NOTE_ADDED' && (s.studentId == null || s.studentId === studentId));
}
