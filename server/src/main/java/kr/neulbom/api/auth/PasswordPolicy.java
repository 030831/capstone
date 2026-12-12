package kr.neulbom.api.auth;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;

/**
 * 교사 비밀번호 정책(가입·비밀번호 변경에만 적용, 로그인에는 적용하지 않음). 화면의 passwordPolicy.js 와 같은 규칙입니다.
 * <ol>
 *   <li>길이 8~72자, 그리고 UTF-8 바이트 72 이하(BCrypt 는 72바이트까지만 씀)</li>
 *   <li>영문자 / 숫자 / 특수문자(영문·숫자·공백이 아닌 것) 중 2종 이상</li>
 *   <li>같은 문자가 3번 이상 연달아 나오면 안 됨</li>
 *   <li>이메일 @ 앞부분이 3자 이상이면 그 문자열이 (대소문자 무시) 들어 있으면 안 됨</li>
 *   <li>흔한 비밀번호 목록과 (대소문자 무시) 같으면 안 됨</li>
 * </ol>
 * 어긴 규칙 중 첫 번째를 한국어 한 문장으로 돌려줍니다.
 */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    public static final int MAX_LENGTH = 72;
    public static final int MAX_BYTES = 72;
    public static final int MIN_CHAR_CLASSES = 2;

    static final Set<String> COMMON = Set.of(
            "password", "password1", "password123", "passw0rd", "12345678", "123456789", "1234567890", "11111111",
            "00000000", "87654321", "qwerty123", "qwer1234", "asdf1234", "abcd1234", "1q2w3e4r", "1q2w3e4r!",
            "iloveyou1", "admin1234", "welcome1", "letmein1", "zxcv1234", "qwertyuiop", "1qaz2wsx", "abc12345",
            "test1234", "a1234567", "teacher123", "school123", "korea123", "neulbom123");

    private PasswordPolicy() {
    }

    /** 어긴 첫 규칙의 안내 문장. 다 지키면 빈 값. */
    public static Optional<String> firstViolation(String password, String email) {
        if (password == null) {
            return Optional.of("비밀번호를 입력해 주세요.");
        }
        int length = password.codePointCount(0, password.length());
        if (length < MIN_LENGTH || length > MAX_LENGTH) {
            return Optional.of("비밀번호는 8자 이상 72자 이하로 정해 주세요.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            return Optional.of("비밀번호가 너무 깁니다. 한글 같은 글자는 한 글자가 여러 바이트라 더 짧게 정해 주세요.");
        }
        if (charClassCount(password) < MIN_CHAR_CLASSES) {
            return Optional.of("영문자, 숫자, 특수문자 중 두 가지 이상을 섞어 주세요.");
        }
        if (hasTripleRepeat(password)) {
            return Optional.of("같은 문자를 세 번 이상 연달아 쓸 수 없습니다.");
        }
        String local = emailLocalPart(email);
        if (local != null && local.length() >= 3
                && password.toLowerCase(Locale.ROOT).contains(local.toLowerCase(Locale.ROOT))) {
            return Optional.of("비밀번호에 이메일 @ 앞부분을 넣을 수 없습니다.");
        }
        if (COMMON.contains(password.toLowerCase(Locale.ROOT))) {
            return Optional.of("너무 흔한 비밀번호입니다. 다른 비밀번호를 정해 주세요.");
        }
        return Optional.empty();
    }

    /** 정책을 어기면 400 WEAK_PASSWORD(detail = 어긴 첫 규칙). */
    public static void validate(String password, String email) {
        firstViolation(password, email).ifPresent(reason -> {
            throw new NeulbomException(ErrorCode.WEAK_PASSWORD, reason);
        });
    }

    static int charClassCount(String password) {
        boolean letter = false;
        boolean digit = false;
        boolean special = false;
        for (int i = 0; i < password.length(); ) {
            int cp = password.codePointAt(i);
            i += Character.charCount(cp);
            if ((cp >= 'a' && cp <= 'z') || (cp >= 'A' && cp <= 'Z')) {
                letter = true;
            } else if (cp >= '0' && cp <= '9') {
                digit = true;
            } else if (!Character.isWhitespace(cp) && !Character.isSpaceChar(cp)) {
                special = true;
            }
        }
        return (letter ? 1 : 0) + (digit ? 1 : 0) + (special ? 1 : 0);
    }

    static boolean hasTripleRepeat(String password) {
        int[] cps = password.codePoints().toArray();
        for (int i = 2; i < cps.length; i++) {
            if (cps[i] == cps[i - 1] && cps[i] == cps[i - 2]) {
                return true;
            }
        }
        return false;
    }

    private static String emailLocalPart(String email) {
        if (email == null) {
            return null;
        }
        int at = email.indexOf('@');
        return at < 0 ? email.strip() : email.substring(0, at).strip();
    }
}
