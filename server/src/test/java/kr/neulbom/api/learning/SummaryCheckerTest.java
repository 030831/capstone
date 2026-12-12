package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import kr.neulbom.api.learning.SummaryDtos.SentenceKind;
import kr.neulbom.api.learning.SummaryDtos.SummarySentence;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 숫자 대조기(순수 함수) 단위 테스트. 나중에 AI 가 문장을 다듬을 때 수가 바뀌거나 기록에 없는 수가 끼어드는 경우를
 * 일부러 만들어 걸러지는지 봅니다.
 */
class SummaryCheckerTest {

    private static final SessionRecord TABLET = SummaryTestRecords.tabletExample(); // 7문항 중 5문항 맞힘
    private static final SessionRecord PAPER = SummaryTestRecords.paperExample();   // 맞음 3, 틀림 1, 안 적음 3

    private static boolean ok(SummarySentence s, SessionRecord r) {
        return SummaryChecker.check(s, r).ok();
    }

    private static final List<String> ALL = List.of("가1", "가2", "가3", "가4", "가5", "가6", "가7");

    @Test
    @DisplayName("규칙이 만든 정상 문장은 통과한다")
    void 정상_문장_통과() {
        assertThat(ok(new SummarySentence(SentenceKind.RESULT, "7문항 중 5문항에서 알맞은 답을 골랐습니다.", ALL,
                List.of(7, 5)), TABLET)).isTrue();
        assertThat(ok(new SummarySentence(SentenceKind.SCREEN_HINT, "가2에서 화면 도움말이 열렸습니다(틀린 횟수 2번).",
                List.of("가2"), List.of(2)), TABLET)).isTrue();
        assertThat(ok(new SummarySentence(SentenceKind.RESULT,
                "7문항 중 3문항에 알맞은 답을 적었고, 1문항은 다른 답을 적었으며, 3문항은 적지 않았습니다.", ALL,
                List.of(7, 3, 1, 3)), PAPER)).isTrue();
    }

    @Test
    @DisplayName("일부러 숫자를 바꾼 문장은 거부된다: 글과 numbers 를 함께 바꿔도(5→6) 기록과 달라서, 글만 바꾸면 numbers 와 달라서")
    void 숫자를_바꾼_문장_거부() {
        // 글과 numbers 를 모두 6 으로: 기록에서 센 값(7, 5, 2)에 6 이 없음
        SummaryChecker.Result both = SummaryChecker.check(new SummarySentence(SentenceKind.RESULT,
                "7문항 중 6문항에서 알맞은 답을 골랐습니다.", ALL, List.of(7, 6)), TABLET);
        assertThat(both.ok()).isFalse();
        assertThat(both.problem()).contains("6");
        // 글만 바꿈: 글의 수 [7, 6] ≠ numbers [7, 5]
        assertThat(ok(new SummarySentence(SentenceKind.RESULT, "7문항 중 6문항에서 알맞은 답을 골랐습니다.", ALL,
                List.of(7, 5)), TABLET)).isFalse();
        // 틀린 횟수를 3번으로(기록은 2번)
        assertThat(ok(new SummarySentence(SentenceKind.SCREEN_HINT, "가2에서 화면 도움말이 열렸습니다(틀린 횟수 3번).",
                List.of("가2"), List.of(3)), TABLET)).isFalse();
        // 그림 누른 횟수를 다른 문항의 것으로
        assertThat(ok(new SummarySentence(SentenceKind.SCREEN_TAP, "가3에서 그림을 4번 눌렀습니다.",
                List.of("가3"), List.of(4)), TABLET)).isFalse();
        // 기록에 없는 틀린 값
        assertThat(ok(new SummarySentence(SentenceKind.WRONG_VALUE, "가4에서 적은 11은 '묶음 하나를 덜 센 값'과 같습니다.",
                List.of("가4"), List.of(11)), PAPER)).isFalse();
    }

    @Test
    @DisplayName("근거 없는 수가 든 문장은 거부된다(수가 없어야 할 문장에 수, 이 회차에 없는 문항 번호, 관찰 기록과 다른 종류)")
    void 근거_없는_수_거부() {
        assertThat(ok(new SummarySentence(SentenceKind.SUPPORT_INDEPENDENT, "가1, 가3은 3번 혼자 푼 것으로 기록되었습니다.",
                List.of("가1", "가3"), List.of(3)), TABLET)).isFalse();
        assertThat(ok(new SummarySentence(SentenceKind.SUPPORT_INDEPENDENT, "가1, 가3은 3번 혼자 푼 것으로 기록되었습니다.",
                List.of("가1", "가3"), List.of()), TABLET)).isFalse(); // numbers 에서 빼도 글에 있으면 거부
        assertThat(ok(new SummarySentence(SentenceKind.SUPPORT_NOT_OBSERVED, "가9는 사람의 도움 여부가 기록되지 않았습니다.",
                List.of("가9"), List.of()), TABLET)).isFalse();
        // 가2 는 "말로 안내함"인데 "혼자 푼 것으로"라고 쓴 문장
        assertThat(ok(new SummarySentence(SentenceKind.SUPPORT_INDEPENDENT, "가2는 혼자 푼 것으로 기록되었습니다.",
                List.of("가2"), List.of()), TABLET)).isFalse();
        // 종이 회차에 태블릿 전용 문장
        assertThat(ok(new SummarySentence(SentenceKind.SCREEN_TAP, "가1에서 그림을 0번 눌렀습니다.",
                List.of("가1"), List.of(0)), PAPER)).isFalse();
    }

    @Test
    @DisplayName("문항 번호 안의 숫자(\"가2\"의 2)와 번호 범위(\"가4~가7\")는 수로 세지 않는다")
    void 문항_번호는_수가_아니다() {
        List<String> labels = List.of("가1", "가2", "가4", "가7", "가12");
        assertThat(SummaryChecker.numbersInText("가2는 말로 안내한 것으로 기록되었습니다.", labels)).isEmpty();
        assertThat(SummaryChecker.numbersInText("가4~가7은 사람의 도움 여부가 기록되지 않았습니다.", labels)).isEmpty();
        assertThat(SummaryChecker.numbersInText("가12에서 그림을 4번 눌렀습니다.", labels)).containsExactly(4);
        assertThat(SummaryChecker.numbersInText("가2에서 화면 도움말이 열렸습니다(틀린 횟수 2번).", labels)).containsExactly(2);
        assertThat(ok(new SummarySentence(SentenceKind.SUPPORT_NOT_OBSERVED,
                "가4~가7은 사람의 도움 여부가 기록되지 않았습니다.", List.of("가4", "가5", "가6", "가7"), List.of()), TABLET))
                .isTrue();
    }
}
