package kr.neulbom.api.item;

import static kr.neulbom.api.item.ErrorReason.ADDED_INSTEAD;
import static kr.neulbom.api.item.ErrorReason.COUNT_OFF_BY_ONE;
import static kr.neulbom.api.item.ErrorReason.COUNT_OFF_BY_TWO;
import static kr.neulbom.api.item.ErrorReason.NEAR_VALUE;
import static kr.neulbom.api.item.ErrorReason.ONE_GROUP_LESS;
import static kr.neulbom.api.item.ErrorReason.ONE_GROUP_MORE;
import static kr.neulbom.api.item.ErrorReason.SWAPPED_FACTORS;
import static kr.neulbom.api.item.ErrorReason.TWO_GROUPS_MORE;
import static kr.neulbom.api.item.ErrorReason.UNCLASSIFIED;
import static kr.neulbom.api.item.ErrorReason.USED_EXTRA_NUMBER;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 가능한 이유 규칙(순수 함수) 단위 테스트. DB·스프링 없이 돌아갑니다. 기대값은 손으로 계산했습니다. */
class ErrorReasonRulesTest {

    private static final List<Integer> NO_EXTRA = List.of();

    private static ErrorReason representative(String slot, String kind, int m, int g, int v) {
        return ErrorReasonRules.reasonsFor(slot, kind, m, g, NO_EXTRA, v).get(0);
    }

    @Test
    @DisplayName("세는 문제 2개씩 6묶음(정답 12): 10은 묶음 하나 덜, 13은 하나 더 셈, 14는 묶음 하나 더")
    void 세는_문제_2개씩_6묶음() {
        assertThat(representative("b", "count", 2, 6, 10)).isEqualTo(ONE_GROUP_LESS);
        assertThat(representative("b", "count", 2, 6, 13)).isEqualTo(COUNT_OFF_BY_ONE);
        assertThat(representative("b", "count", 2, 6, 14)).isEqualTo(ONE_GROUP_MORE);
        // 10 은 "둘을 덜 센 값"이기도 하므로 목록에는 함께 들어 있습니다(대표만 묶음 쪽).
        assertThat(ErrorReasonRules.reasonsFor("b", "count", 2, 6, NO_EXTRA, 10)).contains(COUNT_OFF_BY_TWO);
    }

    @Test
    @DisplayName("식 문제 4개씩 2묶음(정답 8) 자리 b: 9는 하나 더 셈, 12는 묶음 하나 더, 16은 묶음 둘 더, 6은 더한 값")
    void 식_문제_자리_b() {
        assertThat(representative("b", "mul", 4, 2, 9)).isEqualTo(COUNT_OFF_BY_ONE);
        assertThat(representative("b", "mul", 4, 2, 12)).isEqualTo(ONE_GROUP_MORE);
        assertThat(representative("b", "mul", 4, 2, 16)).isEqualTo(TWO_GROUPS_MORE);
        assertThat(representative("b", "mul", 4, 2, 6)).isEqualTo(ADDED_INSTEAD);
    }

    @Test
    @DisplayName("식 문제 4개씩 2묶음 자리 m(정답 4): 2는 바꿔 씀, 3은 하나 차이, 1은 규칙으로 설명되지 않음")
    void 식_문제_자리_m() {
        assertThat(representative("m", "mul", 4, 2, 2)).isEqualTo(SWAPPED_FACTORS);
        assertThat(representative("m", "mul", 4, 2, 3)).isEqualTo(NEAR_VALUE);
        assertThat(ErrorReasonRules.reasonsFor("m", "mul", 4, 2, NO_EXTRA, 1)).containsExactly(UNCLASSIFIED);
    }

    @Test
    @DisplayName("2개씩 3묶음(정답 6)의 5: 세는 문제는 대표가 하나 덜 셈, 식 문제는 대표가 더한 값이고 둘 다 목록에 있다")
    void 같은_값이라도_문항_종류에_따라_대표가_다르다() {
        List<ErrorReason> count = ErrorReasonRules.reasonsFor("b", "count", 2, 3, NO_EXTRA, 5);
        assertThat(count).contains(COUNT_OFF_BY_ONE, ADDED_INSTEAD);
        assertThat(count.get(0)).isEqualTo(COUNT_OFF_BY_ONE);

        List<ErrorReason> mul = ErrorReasonRules.reasonsFor("b", "mul", 2, 3, NO_EXTRA, 5);
        assertThat(mul).contains(COUNT_OFF_BY_ONE, ADDED_INSTEAD);
        assertThat(mul.get(0)).isEqualTo(ADDED_INSTEAD);
    }

    @Test
    @DisplayName("문제에서 쓰지 않는 수: \"손님은 2명\"이면 자리 m의 2, 자리 b의 m×2·g×2·정답+2가 그 이유를 가진다")
    void 쓰지_않는_수() {
        List<Integer> extras = ErrorReasonRules.extraNumbersOf("2명");
        assertThat(extras).containsExactly(2);
        // 4개씩 6줄(정답 24), 자리 m 의 2
        assertThat(ErrorReasonRules.reasonsFor("m", "mul", 4, 6, extras, 2)).containsExactly(USED_EXTRA_NUMBER);
        // 자리 b: 4×2=8, 6×2=12, 24+2=26
        assertThat(ErrorReasonRules.reasonsFor("b", "mul", 4, 6, extras, 8)).contains(USED_EXTRA_NUMBER);
        assertThat(ErrorReasonRules.reasonsFor("b", "mul", 4, 6, extras, 12)).contains(USED_EXTRA_NUMBER);
        assertThat(ErrorReasonRules.reasonsFor("b", "mul", 4, 6, extras, 26)).contains(USED_EXTRA_NUMBER);
    }

    @Test
    @DisplayName("쓰지 않는 수 글에서 숫자만 뽑는다: \"9천 원\"은 9, null 은 빈 목록")
    void 쓰지_않는_수_뽑기() {
        assertThat(ErrorReasonRules.extraNumbersOf("9천 원")).containsExactly(9);
        assertThat(ErrorReasonRules.extraNumbersOf(null)).isEmpty();
    }

    @Test
    @DisplayName("정답 값을 넣으면 틀린 값이 아니므로 빈 목록이다")
    void 정답은_이유가_없다() {
        assertThat(ErrorReasonRules.reasonsFor("b", "mul", 4, 2, NO_EXTRA, 8)).isEmpty();
        assertThat(ErrorReasonRules.reasonsFor("g", "mul", 4, 2, NO_EXTRA, 2)).isEmpty();
    }

    @Test
    @DisplayName("묶음 하나를 덜 센 값이 0 이 되는 경우(묶음 1개)는 그 이유로 세지 않는다")
    void 묶음_하나_덜이_0이면_세지_않는다() {
        // 3개씩 1묶음(정답 3)의 0 → 3×(1−1)=0 이지만 ONE_GROUP_LESS 가 아님
        assertThat(ErrorReasonRules.reasonsFor("b", "mul", 3, 1, NO_EXTRA, 0)).doesNotContain(ONE_GROUP_LESS);
    }
}
