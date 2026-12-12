package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.RuleCheckResult;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class RuleStageVerifierTest {

    private static final Set<String> ASSETS = Set.of("bag_tangerine_3", "bag_tangerine_5", "mascot_ask", "mascot_cheer");

    private static final FactSource MATH_FACT = new FactSource(
            "CURR-9MATH01-08", "교육부", "[9수학01-08]", "CURRICULUM_MATH",
            "곱셈의 의미를 이해한다.", "한 묶음의 수와 묶음 수를 곱한다.", null, "N",
            List.of("bag_tangerine_3", "bag_tangerine_5"), Instant.EPOCH);

    private static final FactSource SAFETY_FACT = new FactSource(
            "SAFE-CHOKE-01", "질병관리청", "KDCA-01", "SAFETY_LIFE",
            "목이 막혔을 때는 물을 먹이지 말고 119에 신고한다.", "즉시 119에 신고한다.", "물을 마신다", "Y",
            List.of("mascot_ask"), Instant.EPOCH);

    @Test
    @DisplayName("정상 수학·안전·삽화 후보는 1차 코드 규칙 7항목을 모두 통과한다")
    void 정상_후보_통과() {
        ContentCandidate math = new ContentCandidate(
                ContentType.MATH_ITEM, "CURR-9MATH01-08",
                "한 봉지에 귤이 3개씩 4봉지 있습니다. 모두 몇 개일까요?",
                List.of("7", "12", "9", "16"), 1, "bag_tangerine_3", null,
                3, 4, "b", null, null, null, null, null);
        ContentCandidate safety = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01",
                "음식물이 목에 걸렸을 때 해야 할 행동은?",
                List.of("즉시 119에 신고한다.", "물을 마신다.", "가만히 있는다."), 0, "mascot_ask", null,
                null, null, null, null, null, null, null, null);
        ContentCandidate illus = new ContentCandidate(
                ContentType.ILLUSTRATION, "CURR-9MATH01-08",
                "귤 5개 봉지 삽화", null, null, "bag_tangerine_5", null,
                null, null, null, "귤", 5, 5, 5, null);

        assertThat(RuleStageVerifier.verifyPure(math, MATH_FACT, ASSETS).passed()).isTrue();
        assertThat(RuleStageVerifier.verifyPure(safety, SAFETY_FACT, ASSETS).passed()).isTrue();
        assertThat(RuleStageVerifier.verifyPure(illus, MATH_FACT, ASSETS).passed()).isTrue();
    }

    @Test
    @DisplayName("규칙 1~4: 필수 필드 누락, 미등록 factId, 보기 중복, 정답 인덱스 범위 초과를 각각 차단한다")
    void 기본_형식_근거_보기_정답범위_차단() {
        ContentCandidate missingText = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01", "  ",
                List.of("A", "B"), 0, "mascot_ask", null,
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(missingText, SAFETY_FACT, ASSETS).reasonCode())
                .isEqualTo("MISSING_REQUIRED_FIELD");

        ContentCandidate missingFact = new ContentCandidate(
                ContentType.SAFETY_ITEM, "UNKNOWN-999", "질문입니다.",
                List.of("A", "B"), 0, "mascot_ask", null,
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(missingFact, null, ASSETS).reasonCode())
                .isEqualTo("FACT_ID_NOT_FOUND");

        ContentCandidate dupOption = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01", "질문입니다.",
                List.of("119에 신고한다", "119에   신고한다", "물을 마신다"), 0, "mascot_ask", null,
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(dupOption, SAFETY_FACT, ASSETS).reasonCode())
                .isEqualTo("DUPLICATE_OPTION");

        ContentCandidate badIndex = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01", "질문입니다.",
                List.of("A", "B", "C"), 5, "mascot_ask", null,
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(badIndex, SAFETY_FACT, ASSETS).reasonCode())
                .isEqualTo("ANSWER_INDEX_OUT_OF_RANGE");
    }

    @Test
    @DisplayName("규칙 5~7: 미등록·비허용 그림 태그, 직전 문항 텍스트 중복, 수학 산술 오답을 차단한다")
    void 태그_중복도_산술_재계산_차단() {
        ContentCandidate unknownAsset = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01", "목이 막히면 어떻게 할까요?",
                List.of("119 신고", "물 마시기"), 0, "alien_tag", null,
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(unknownAsset, SAFETY_FACT, ASSETS).reasonCode())
                .isEqualTo("UNREGISTERED_IMAGE_TAG");

        ContentCandidate disallowedForFact = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01", "목이 막히면 어떻게 할까요?",
                List.of("119 신고", "물 마시기"), 0, "mascot_cheer", null,
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(disallowedForFact, SAFETY_FACT, ASSETS).reasonCode())
                .isEqualTo("UNREGISTERED_IMAGE_TAG");

        ContentCandidate duplicateText = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01",
                "음식물이 목에 걸려 숨을 쉬기 어려울 때 가장 먼저 해야 할 행동은 무엇일까요?",
                List.of("119 신고", "물 마시기"), 0, "mascot_ask",
                "음식물이 목에 걸려 숨을 쉬기 어려울 때 가장 먼저 해야 할 행동은 무엇일까요?",
                null, null, null, null, null, null, null, null);
        assertThat(RuleStageVerifier.verifyPure(duplicateText, SAFETY_FACT, ASSETS).reasonCode())
                .isEqualTo("HIGH_TEXT_DUPLICATION");

        ContentCandidate wrongMath = new ContentCandidate(
                ContentType.MATH_ITEM, "CURR-9MATH01-08",
                "한 봉지에 귤이 3개씩 4봉지 있습니다. 모두 몇 개일까요?",
                List.of("7", "15", "9", "16"), 1, "bag_tangerine_3", null,
                3, 4, "b", null, null, null, null, null);
        RuleCheckResult mathRes = RuleStageVerifier.verifyPure(wrongMath, MATH_FACT, ASSETS);
        assertThat(mathRes.passed()).isFalse();
        assertThat(mathRes.reasonCode()).isEqualTo("ARITHMETIC_MISMATCH");
    }
}
