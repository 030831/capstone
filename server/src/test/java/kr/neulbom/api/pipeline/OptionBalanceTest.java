package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** P4 계약서 1절 고정 예시 A~F. 화면 studioLogic.js 단위 시험과 같은 기대값입니다. */
class OptionBalanceTest {

    private static void check(List<String> options, int answerIndex, List<Integer> lengths, boolean lengthCue,
            boolean endingConsistent, String status, double ratio) {
        OptionBalance b = OptionBalance.of(options, answerIndex);
        assertThat(b).isNotNull();
        assertThat(b.lengths()).containsExactlyElementsOf(lengths);
        assertThat(b.answerLength()).isEqualTo(lengths.get(answerIndex));
        assertThat(b.lengthCue()).isEqualTo(lengthCue);
        assertThat(b.endingConsistent()).isEqualTo(endingConsistent);
        assertThat(b.status()).isEqualTo(status);
        assertThat(b.ratio()).isEqualTo(ratio);
    }

    @Test
    @DisplayName("A: 정답만 길면 LENGTH_CUE")
    void exampleA() {
        check(List.of("튼튼한 탁자 아래로 들어가 머리를 보호한다.", "밖으로 뛰어나간다.", "창문 옆에 서 있는다."), 0,
                List.of(18, 8, 8), true, true, "LENGTH_CUE", 2.25);
        OptionBalance b = OptionBalance.of(List.of("튼튼한 탁자 아래로 들어가 머리를 보호한다.", "밖으로 뛰어나간다.", "창문 옆에 서 있는다."), 0);
        assertThat(b.meanOtherLength()).isEqualTo(8.0);
        assertThat(b.withinBand()).isFalse();
        assertThat(b.endings()).containsExactly("DA", "DA", "DA");
    }

    @Test
    @DisplayName("B: 길이가 비슷하면 BALANCED")
    void exampleB() {
        check(List.of("탁자 아래로 들어가 머리를 감싼다.", "엘리베이터를 타고 밖으로 나간다.", "창문 옆에 가만히 서 있는다."), 0,
                List.of(14, 14, 11), false, true, "BALANCED", 1.12);
        assertThat(OptionBalance.of(List.of("탁자 아래로 들어가 머리를 감싼다.", "엘리베이터를 타고 밖으로 나간다.",
                "창문 옆에 가만히 서 있는다."), 0).withinBand()).isTrue();
    }

    @Test
    @DisplayName("C: 끝맺음이 섞이면 ENDING_MIXED")
    void exampleC() {
        check(List.of("손을 비누로 씻기", "그냥 밥을 먹는다.", "옷에 손을 닦아요."), 0,
                List.of(7, 7, 7), false, false, "ENDING_MIXED", 1.0);
        assertThat(OptionBalance.of(List.of("손을 비누로 씻기", "그냥 밥을 먹는다.", "옷에 손을 닦아요."), 0).endings())
                .containsExactly("GI", "DA", "YO");
    }

    @Test
    @DisplayName("D: 정답이 훨씬 길면 LENGTH_CUE(비율 4.55)")
    void exampleD() {
        check(List.of("불이 나면 젖은 수건으로 코와 입을 막고 낮은 자세로 대피한다.", "엘리베이터를 탄다.", "숨는다."), 0,
                List.of(25, 8, 3), true, true, "LENGTH_CUE", 4.55);
        assertThat(OptionBalance.of(List.of("불이 나면 젖은 수건으로 코와 입을 막고 낮은 자세로 대피한다.", "엘리베이터를 탄다.",
                "숨는다."), 0).meanOtherLength()).isEqualTo(5.5);
    }

    @Test
    @DisplayName("E: 끝에 있는 따옴표만 떼고 안쪽 따옴표는 센다")
    void exampleE() {
        check(List.of("\"119에 신고해\"라고 알려 준다.", "\"모른 척해\"라고 알려 준다."), 1,
                List.of(15, 12), false, true, "BALANCED", 0.8);
    }

    @Test
    @DisplayName("F: 길이 단서와 끝맺음 섞임이 함께 있으면 LENGTH_CUE_AND_ENDING")
    void exampleF() {
        check(List.of("가만히 있기", "도움을 요청한다", "뛰기"), 1,
                List.of(5, 7, 2), true, false, "LENGTH_CUE_AND_ENDING", 2.0);
    }

    @Test
    @DisplayName("보기가 없거나 정답 위치가 범위 밖이면 null")
    void invalidInput() {
        assertThat(OptionBalance.of(List.of(), 0)).isNull();
        assertThat(OptionBalance.of(List.of("가", "나"), 2)).isNull();
        assertThat(OptionBalance.of(List.of("가", "나"), null)).isNull();
    }
}
