// 칠판 입장 보드와 학급 설정 대화상자의 순수 규칙(node --test 로 확인: tests/teacherapp-live.test.mjs).

/** 서버가 시연반처럼 보호하는 학급의 변경을 막을 때 돌려주는 오류 코드 */
export const PROTECTED_CODE = 'DEMO_CLASSROOM_PROTECTED';

/** 이름을 저장할 수 있는지: 앞뒤 공백을 뺀 1~50자이고 지금 이름과 다르다. */
export function canRename(name, current) {
  const t = String(name ?? '').trim();
  return t.length >= 1 && [...t].length <= 50 && t !== String(current ?? '').trim();
}

/** 입장 코드를 글자 하나씩(보드에서 간격을 두고 크게 그린다). */
export function codeChars(code) {
  return Array.from(String(code ?? '').toUpperCase());
}

const PROTECTED_FALLBACK =
  '시연반은 발표 안내와 맞추기 위해 이름과 입장 코드를 바꿀 수 없습니다. 새 학급을 만들어 시험해 보세요.';

/** 보호된 학급 안내 문장: 서버가 준 문장을 쓰고, 서버가 문장 없이 오류 코드만 보냈을 때(기본 오류 문장)는 같은 뜻의 안내로 대신한다. */
export function protectedMessage(message) {
  const m = String(message ?? '').trim();
  return !m || m.startsWith('요청을 처리하지 못했습니다') ? PROTECTED_FALLBACK : m;
}
