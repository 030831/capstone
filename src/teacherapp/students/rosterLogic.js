// 학생 명단 관리의 순수 함수: PIN 네 칸 입력, 수정 요청 만들기, 보관함 나누기, 안내 문장.
// React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-roster.test.mjs).
import { AVATARS, josa } from '../labels.js';
import { ALIAS_MAX } from './gridLogic.js';

// ---------- PIN 네 칸 ----------

export const PIN_LENGTH = 4;

/** 숫자만 남깁니다(전각 숫자는 반각으로). */
export function onlyDigits(text) {
  return String(text ?? '')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\D/g, '');
}

export const isCompletePin = (pin) => /^\d{4}$/.test(String(pin ?? ''));

const clampIndex = (pin, index) => Math.max(0, Math.min(index, pin.length, PIN_LENGTH - 1));

/**
 * 칸 하나의 값이 바뀌었을 때. raw 는 그 칸 입력창에 지금 들어 있는 글.
 * 숫자가 아닌 글은 버리고, 숫자를 넣으면 다음 칸으로 가고, 비우면 그 칸의 숫자를 지웁니다.
 * → { pin, focus }  pin 은 앞에서부터 이어진 숫자(최대 4자), focus 는 다음에 커서를 둘 칸 번호
 */
export function pinTyped(pin, index, raw) {
  const cur = onlyDigits(pin).slice(0, PIN_LENGTH);
  const at = clampIndex(cur, index);
  const old = cur[at] || '';
  let digits = onlyDigits(raw);
  if (digits === '') {
    return { pin: cur.slice(0, at) + cur.slice(at + 1), focus: at };
  }
  // 이미 숫자가 있는 칸에 한 글자를 더 쳤으면 새로 친 글자만 쓴다.
  if (old && digits.length === 2) digits = [...digits].find((d) => d !== old) || old;
  const next = (cur.slice(0, at) + digits + cur.slice(at + (old ? 1 : 0))).slice(0, PIN_LENGTH);
  return { pin: next, focus: Math.min(at + digits.length, PIN_LENGTH - 1) };
}

/** 지우기 키: 칸에 숫자가 있으면 그 숫자를, 비어 있으면 앞 칸의 숫자를 지웁니다. */
export function pinBackspace(pin, index) {
  const cur = onlyDigits(pin).slice(0, PIN_LENGTH);
  const at = Math.max(0, Math.min(index, PIN_LENGTH - 1));
  if (cur[at]) return { pin: cur.slice(0, at) + cur.slice(at + 1), focus: at };
  if (at === 0) return { pin: cur, focus: 0 };
  return { pin: cur.slice(0, at - 1) + cur.slice(at), focus: at - 1 };
}

/** 붙여넣기: 숫자만 골라 4자리를 채웁니다. 4자리 이상이면 처음부터 채우고, 모자라면 그 칸부터 이어 넣습니다. */
export function pinPasted(pin, index, text) {
  const digits = onlyDigits(text);
  if (!digits) return { pin: onlyDigits(pin).slice(0, PIN_LENGTH), focus: index };
  if (digits.length >= PIN_LENGTH) return { pin: digits.slice(0, PIN_LENGTH), focus: PIN_LENGTH - 1 };
  const cur = onlyDigits(pin).slice(0, PIN_LENGTH);
  const at = clampIndex(cur, index);
  const next = (cur.slice(0, at) + digits + cur.slice(at + digits.length)).slice(0, PIN_LENGTH);
  return { pin: next, focus: Math.min(at + digits.length, PIN_LENGTH - 1) };
}

/** 화살표 키로 옮길 칸(없으면 null). */
export function pinArrow(index, key) {
  if (key === 'ArrowLeft') return Math.max(0, index - 1);
  if (key === 'ArrowRight') return Math.min(PIN_LENGTH - 1, index + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return PIN_LENGTH - 1;
  return null;
}

// ---------- 그림 고르기 ----------

/** 그림 12종 가운데 번호표(없는 값이면 null). */
export function avatarIndex(id) {
  const i = AVATARS.findIndex((a) => a.id === id);
  return i < 0 ? null : i;
}

// ---------- 수정 요청 ----------

/**
 * 편집 양식 → PATCH 본문. 바뀐 것만 담습니다.
 * → { body } | { error } | { unchanged: true }
 */
export function buildEditPatch(original, { alias, avatar }) {
  const name = String(alias ?? '').trim();
  if (!name) return { error: '가명을 적어 주세요.' };
  if (name.length > ALIAS_MAX) return { error: `가명은 ${ALIAS_MAX}자까지 적을 수 있습니다.` };
  if (!AVATARS.some((a) => a.id === avatar)) return { error: '그림을 하나 골라 주세요.' };
  const body = {};
  if (name !== original.alias) body.alias = name;
  if (avatar !== original.avatar) body.avatar = avatar;
  return Object.keys(body).length ? { body } : { unchanged: true };
}

/** PIN 설정·변경 본문. */
export function buildPinPatch(pin) {
  if (!isCompletePin(pin)) return { error: 'PIN은 숫자 4자리로 적어 주세요.' };
  return { body: { pin: String(pin) } };
}

export const CLEAR_PIN_BODY = Object.freeze({ clearPin: true });
export const ARCHIVE_BODY = Object.freeze({ active: false });
export const RESTORE_BODY = Object.freeze({ active: true });

// ---------- 목록 ----------

/**
 * 학생 기록 줄(사용 중인 학생, 받은 활동 수·최근 회차 포함)과 보관한 학생을 한 목록으로.
 * → [{ ...학생, archived, assignmentCount, latestSession }]
 */
export function mergeRoster(records, all) {
  const active = (records || []).map((r) => ({ ...r, archived: false }));
  const seen = new Set(active.map((r) => r.id));
  const archived = (all || [])
    .filter((s) => s.active === false && !seen.has(s.id))
    .map((s) => ({ ...s, archived: true, assignmentCount: 0, latestSession: null }));
  return [...active, ...archived];
}

export const ROSTER_FILTERS = [
  { id: 'active', label: '사용 중' },
  { id: 'archived', label: '보관함' },
];

export function rosterCounts(rows) {
  const archived = (rows || []).filter((r) => r.archived).length;
  return { active: (rows || []).length - archived, archived };
}

export function filterRoster(rows, filter) {
  return (rows || []).filter((r) => (filter === 'archived' ? r.archived : !r.archived));
}

/** 서버가 준 학생(StudentResponse)로 줄 하나를 고칩니다. 다른 값(받은 활동 수 등)은 그대로. */
export function patchRosterRow(rows, student) {
  return (rows || []).map((r) =>
    r.id === student.id
      ? { ...r, alias: student.alias, avatar: student.avatar, hasPin: student.hasPin, archived: student.active === false }
      : r,
  );
}

// ---------- 안내 문장 ----------

export const pinBadgeText = (hasPin) => (hasPin ? 'PIN 있음' : 'PIN 없음');
export const activityCountText = (n) => `받은 활동 ${Number(n) || 0}개`;

export const rosterMessages = {
  added: (alias) => `${josa(alias, '을/를')} 추가했습니다.`,
  edited: (alias) => `${alias} 학생의 이름과 그림을 저장했습니다.`,
  pinSet: (alias) => `${alias} 학생의 PIN을 저장했습니다. 학생에게 번호를 알려 주세요.`,
  pinCleared: (alias) => `${alias} 학생의 PIN을 해제했습니다. 이제 PIN 없이 들어갑니다.`,
  archived: (alias) => `${josa(alias, '을/를')} 보관함으로 옮겼습니다. 기록은 그대로 남습니다.`,
  restored: (alias) => `${josa(alias, '을/를')} 다시 사용 중으로 되돌렸습니다.`,
};

/**
 * 서버 오류를 화면 문구로. 시연 보호(409 DEMO_STUDENT_PROTECTED)는 오류가 아니라 차분한 주의 안내로 보여 줍니다.
 * → { tone: 'caution' | 'error', text }
 */
export function describeUpdateError(err) {
  const text = String(err?.message || '').trim() || '저장하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.';
  if (err?.code === 'DEMO_STUDENT_PROTECTED' || (err?.status === 409 && /시연/.test(text))) {
    return { tone: 'caution', text };
  }
  return { tone: 'error', text };
}

export const PIN_HELP = 'PIN은 숫자 4자리입니다. 저장한 뒤에는 번호를 다시 볼 수 없으니 학생에게 알려 줄 번호를 적어 두세요.';
export const PIN_CLEAR_CONFIRM = 'PIN을 해제하면 이 학생은 PIN 없이 그림만 눌러 들어갑니다. 해제할까요?';
export const ARCHIVE_CONFIRM_NOTE = '보관하면 학생 앱의 학생 고르기에서 사라집니다. 기록과 받은 활동은 지워지지 않고, 언제든 되돌릴 수 있습니다.';
