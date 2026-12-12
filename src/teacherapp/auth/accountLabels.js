// 내 계정·보안 드로어와 가입 화면의 문구(순수 함수). 단위 테스트: tests/teacherapp-auth.test.mjs

/** 보안 활동 eventType → { label, tone } (tone: 'normal' | 'caution') */
const EVENTS = {
  TEACHER_SIGNUP: { label: '가입' },
  LOGIN_SUCCESS: { label: '로그인' },
  LOGIN_FAILED: { label: '로그인 실패' },
  RATE_LIMITED: { label: '요청 제한' },
  TOKEN_REFRESHED: { label: '토큰 갱신' },
  TOKEN_REUSE_DETECTED: { label: '토큰 재사용 감지', tone: 'caution' },
  PASSWORD_CHANGED: { label: '비밀번호 변경' },
  LOGOUT: { label: '로그아웃' },
  LOGOUT_ALL: { label: '모든 기기에서 로그아웃' },
  SESSION_REVOKED: { label: '다른 기기 로그아웃' },
  PROFILE_UPDATED: { label: '프로필 수정' },
  DEMO_LOGIN: { label: '시연 계정 체험' },
  CLASSROOM_JOIN_CODE_ROTATED: { label: '학급 입장 코드 바꿈' },
  ITEM_APPROVED: { label: '문항 승인' },
};

export function auditEvent(eventType) {
  const e = EVENTS[eventType];
  return { label: e?.label || '그 밖의 보안 활동', tone: e?.tone || 'normal' };
}

/** 지금과 비교한 시각: 방금 전 / N분 전 / N시간 전 / N일 전 / M월 D일 */
export function relativeTime(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const diff = Math.max(0, now - t);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  const day = Math.floor(hour / 24);
  if (day < 7) return `${day}일 전`;
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return sameYear ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 기기 이름(서버가 User-Agent 로 만든 것) → 아이콘 종류: 'phone' | 'tablet' | 'desktop' */
export function deviceKind(label) {
  const s = String(label || '');
  if (/iPad|태블릿|Tablet/i.test(s)) return 'tablet';
  if (/iPhone|Android|휴대폰|Mobile/i.test(s)) return 'phone';
  return 'desktop';
}

/** 비밀번호를 바꾼 뒤 한 줄. */
export function passwordChangedMessage(revokedSessions) {
  const n = Number(revokedSessions) || 0;
  return n > 0
    ? `비밀번호를 바꿨습니다. 다른 기기 ${n}곳에서 로그아웃됐습니다.`
    : '비밀번호를 바꿨습니다. 로그아웃된 다른 기기는 없습니다.';
}

/** 이름 첫 글자(프로필 동그라미). */
export function initialOf(name) {
  const s = String(name || '').trim();
  return s ? Array.from(s)[0] : '';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 가입 입력 검사(서버도 같은 범위를 검사합니다). 비밀번호는 passwordError 로 따로 봅니다.
 * → { name?, schoolName?, email?, initialClassroomName? } (어긴 칸만)
 */
export function signupFieldErrors({ name, schoolName, email, initialClassroomName }) {
  const errors = {};
  const n = String(name ?? '').trim();
  if (n.length < 2 || n.length > 30) errors.name = '이름은 2자 이상 30자 이하로 적어 주세요.';
  if (String(schoolName ?? '').trim().length > 80) errors.schoolName = '학교·기관명은 80자까지 적을 수 있습니다.';
  const e = String(email ?? '').trim();
  if (!e) errors.email = '이메일을 적어 주세요.';
  else if (!EMAIL_RE.test(e)) errors.email = '이메일 형식을 확인해 주세요. 예: teacher@school.kr';
  if (String(initialClassroomName ?? '').trim().length > 50) errors.initialClassroomName = '학급 이름은 50자까지 적을 수 있습니다.';
  return errors;
}

/** 서버 fieldErrors [{ field, message }] → { field: message } */
export function fieldErrorMap(list) {
  const out = {};
  for (const f of list || []) if (f?.field && !out[f.field]) out[f.field] = f.message;
  return out;
}
