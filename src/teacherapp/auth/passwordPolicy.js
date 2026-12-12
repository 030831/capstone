// 교사 비밀번호 정책(가입·비밀번호 변경). 서버 PasswordPolicy 와 같은 5가지 규칙을 씁니다.
// 기준: logs/thursday-marathon/P1_work/api_contract.md "비밀번호 정책".
// 강도 4단계(약함·보통·좋음·강함)는 화면에서만 계산하며, 규칙 5가지를 모두 지켜야 "보통" 이상이 됩니다.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
export const PASSWORD_MAX_BYTES = 72; // BCrypt 가 읽는 최대 길이(UTF-8 바이트)

// 대소문자를 가리지 않고 정확히 같으면 막는 흔한 비밀번호(계약서 목록 그대로).
export const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'passw0rd',
  '12345678',
  '123456789',
  '1234567890',
  '11111111',
  '00000000',
  '87654321',
  'qwerty123',
  'qwer1234',
  'asdf1234',
  'abcd1234',
  '1q2w3e4r',
  '1q2w3e4r!',
  'iloveyou1',
  'admin1234',
  'welcome1',
  'letmein1',
  'zxcv1234',
  'qwertyuiop',
  '1qaz2wsx',
  'abc12345',
  'test1234',
  'a1234567',
  'teacher123',
  'school123',
  'korea123',
  'neulbom123',
]);

function utf8Bytes(text) {
  return new TextEncoder().encode(text).length;
}

/** 영문자 / 숫자 / 특수문자(영문·숫자·공백이 아닌 것) 중 몇 종류를 썼는지. */
export function charClassCount(password) {
  const pw = String(password ?? '');
  let n = 0;
  if (/[A-Za-z]/.test(pw)) n += 1;
  if (/[0-9]/.test(pw)) n += 1;
  if (/[^A-Za-z0-9\s]/u.test(pw)) n += 1;
  return n;
}

function emailLocalPart(email) {
  const at = String(email ?? '').indexOf('@');
  return at > 0 ? String(email).slice(0, at) : '';
}

/**
 * 규칙 5가지를 차례로 검사합니다.
 * → [{ id, label, ok, message }] (label 은 조건 체크표 문구, message 는 어겼을 때 한 문장)
 */
export function passwordChecks(password, email = '') {
  const pw = String(password ?? '');
  const lower = pw.toLowerCase();
  const local = emailLocalPart(email).toLowerCase();
  const tooShort = pw.length < PASSWORD_MIN;
  const tooLong = pw.length > PASSWORD_MAX || utf8Bytes(pw) > PASSWORD_MAX_BYTES;
  return [
    {
      id: 'length',
      label: '8자 이상 72자 이하',
      ok: !tooShort && !tooLong,
      message: tooLong
        ? '비밀번호가 너무 깁니다. 72자(한글은 24자 정도) 이하로 줄여 주세요.'
        : '비밀번호는 8자 이상이어야 합니다.',
    },
    {
      id: 'classes',
      label: '영문·숫자·특수문자 중 2종류 이상',
      ok: charClassCount(pw) >= 2,
      message: '영문자, 숫자, 특수문자 중 두 종류 이상을 섞어 주세요.',
    },
    {
      id: 'repeat',
      label: '같은 글자를 3번 이어 쓰지 않기',
      ok: pw.length > 0 && !/(.)\1\1/u.test(pw),
      message: '같은 글자를 세 번 이상 이어 쓰지 말아 주세요.',
    },
    {
      id: 'email',
      label: '이메일 @ 앞부분을 넣지 않기',
      ok: pw.length > 0 && !(local.length >= 3 && lower.includes(local)),
      message: '비밀번호에 이메일 @ 앞부분을 넣지 말아 주세요.',
    },
    {
      id: 'common',
      label: '흔한 비밀번호가 아님',
      ok: pw.length > 0 && !COMMON_PASSWORDS.has(lower),
      message: '너무 흔한 비밀번호입니다. 다른 비밀번호를 정해 주세요.',
    },
  ];
}

/** 어긴 규칙 중 첫 번째의 문장. 모두 지키면 null. */
export function passwordError(password, email = '') {
  if (!password) return '비밀번호를 적어 주세요.';
  const failed = passwordChecks(password, email).find((c) => !c.ok);
  return failed ? failed.message : null;
}

export const STRENGTH_LABELS = ['', '약함', '보통', '좋음', '강함'];

/**
 * 강도 4단계. level 0 = 아직 적지 않음, 1 약함(규칙을 하나라도 어김), 2 보통, 3 좋음, 4 강함.
 * 규칙을 모두 지키면 길이 12자 이상 · 세 종류 모두 · 16자 이상을 하나씩 더할 때마다 한 단계씩 오릅니다.
 */
export function passwordStrength(password, email = '') {
  const pw = String(password ?? '');
  if (!pw) return { level: 0, label: STRENGTH_LABELS[0] };
  const allOk = passwordChecks(pw, email).every((c) => c.ok);
  if (!allOk) return { level: 1, label: STRENGTH_LABELS[1] };
  let bonus = 0;
  if (pw.length >= 12) bonus += 1;
  if (charClassCount(pw) >= 3) bonus += 1;
  if (pw.length >= 16) bonus += 1;
  const level = bonus === 0 ? 2 : bonus === 1 ? 3 : 4;
  return { level, label: STRENGTH_LABELS[level] };
}
