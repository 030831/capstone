package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** P1 계약서의 비밀번호 정책 1~5 를 그대로 확인합니다. */
class PasswordPolicyTest {

    private static final String EMAIL = "kim.teacher@school.kr";

    @Test
    @DisplayName("규칙 1: 8자 미만·72자 초과·UTF-8 72바이트 초과는 거부된다")
    void 길이_규칙() {
        assertThat(PasswordPolicy.firstViolation("ab1!xy7", EMAIL)).contains("비밀번호는 8자 이상 72자 이하로 정해 주세요.");
        assertThat(PasswordPolicy.firstViolation("a1".repeat(36) + "b", EMAIL)).isPresent(); // 73자
        assertThat(PasswordPolicy.firstViolation("a1".repeat(36), EMAIL)).isEmpty();        // 72자, 72바이트
        // 한글 25자(75바이트) + 숫자: 글자 수는 72 이하지만 바이트가 넘는다
        String korean = "가나다라마바사아자차카타파하거너더러머버서어저처커" + "12";
        assertThat(PasswordPolicy.firstViolation(korean, EMAIL)).hasValueSatisfying(m -> assertThat(m).contains("바이트"));
    }

    @Test
    @DisplayName("규칙 2: 영문·숫자·특수문자 중 2종 미만이면 거부되고, 한글은 특수문자로 센다")
    void 문자_종류_규칙() {
        assertThat(PasswordPolicy.firstViolation("abcdefgh", EMAIL)).contains("영문자, 숫자, 특수문자 중 두 가지 이상을 섞어 주세요.");
        assertThat(PasswordPolicy.firstViolation("13572468", EMAIL)).isPresent();
        assertThat(PasswordPolicy.firstViolation("abcd efgh", EMAIL)).isPresent(); // 공백은 특수문자가 아님
        assertThat(PasswordPolicy.firstViolation("abcdefg!", EMAIL)).isEmpty();
        assertThat(PasswordPolicy.firstViolation("늘봄학급abcd", EMAIL)).isEmpty();
        assertThat(PasswordPolicy.charClassCount("aB3$")).isEqualTo(3);
    }

    @Test
    @DisplayName("규칙 3: 같은 문자가 3번 연달아 나오면 거부된다(2번은 허용)")
    void 연속_문자_규칙() {
        assertThat(PasswordPolicy.firstViolation("xaaab12z", EMAIL)).contains("같은 문자를 세 번 이상 연달아 쓸 수 없습니다.");
        assertThat(PasswordPolicy.firstViolation("x111yz!a", EMAIL)).isPresent();
        assertThat(PasswordPolicy.firstViolation("xaab1122", EMAIL)).isEmpty();
    }

    @Test
    @DisplayName("규칙 4: 이메일 @ 앞부분(3자 이상)이 대소문자 무시로 들어 있으면 거부되고, 2자 이하 아이디는 검사하지 않는다")
    void 이메일_아이디_규칙() {
        assertThat(PasswordPolicy.firstViolation("my-KIM.TEACHER-9", EMAIL)).contains("비밀번호에 이메일 @ 앞부분을 넣을 수 없습니다.");
        assertThat(PasswordPolicy.firstViolation("xyab-7234", "ab@school.kr")).isEmpty();
    }

    @Test
    @DisplayName("규칙 5: 흔한 비밀번호 목록과 대소문자 무시로 같으면 거부된다")
    void 흔한_비밀번호_규칙() {
        for (String common : new String[] {"Password123", "QWER1234", "neulbom123", "1q2w3e4r!", "Teacher123"}) {
            assertThat(PasswordPolicy.firstViolation(common, EMAIL)).as(common)
                    .contains("너무 흔한 비밀번호입니다. 다른 비밀번호를 정해 주세요.");
        }
        // 목록과 "같을 때만" 거부(포함은 허용)
        assertThat(PasswordPolicy.firstViolation("password123-blue", EMAIL)).isEmpty();
    }

    @Test
    @DisplayName("어긴 규칙 중 첫 번째만 알려 주고, validate 는 400 WEAK_PASSWORD 를 던진다")
    void 첫_번째_규칙과_예외() {
        // 규칙 2(한 종류)와 규칙 3(aaa)을 둘 다 어기면 규칙 2 문장
        assertThat(PasswordPolicy.firstViolation("aaabbbcc", EMAIL)).contains("영문자, 숫자, 특수문자 중 두 가지 이상을 섞어 주세요.");
        assertThatThrownBy(() -> PasswordPolicy.validate("12345678", EMAIL))
                .isInstanceOf(NeulbomException.class)
                .satisfies(e -> assertThat(((NeulbomException) e).code()).isEqualTo(ErrorCode.WEAK_PASSWORD));
    }
}
