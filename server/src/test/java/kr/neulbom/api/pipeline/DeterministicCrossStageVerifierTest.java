package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.StageStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class DeterministicCrossStageVerifierTest {

    private final DeterministicCrossStageVerifier verifier = new DeterministicCrossStageVerifier();

    private static final FactSource RISKY_FACT = new FactSource(
            "SAFE-CHOKE-01", "질병관리청", "KDCA-01", "SAFETY_LIFE",
            "음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때는 물을 억지로 먹이지 말고 즉시 119에 신고하며 어른에게 도움을 요청한다.",
            "즉시 119에 신고하고 주변 어른에게 도움을 요청한다.",
            "물을 마신다|물을 억지로 마신다|가만히 참는다",
            "Y",
            List.of("mascot_ask"),
            Instant.EPOCH);

    private static final FactSource NORMAL_LIFE_FACT = new FactSource(
            "LIFE-FOOD-01", "질병관리청", "KDCA-02", "SAFETY_LIFE",
            "유통기한이 지났거나 이상한 냄새가 나는 음식은 먹지 않고 어른에게 확인한 뒤 버린다.",
            "소비기한을 확인하고 상한 음식은 먹지 않는다.",
            "냄새가 나도 아까워서 먹는다",
            "N",
            List.of("scene_store"),
            Instant.EPOCH);

    @Test
    @DisplayName("위험 주제(risk=Y)에서 위험 행동이 정답이면 RISKY_ANSWER_FLIP 으로 차단한다")
    void 위험_주제_정답_뒤집기_차단() {
        ContentCandidate bad = new ContentCandidate(
                ContentType.SAFETY_ITEM, "SAFE-CHOKE-01",
                "목에 음식물이 걸렸을 때 해야 할 행동은?",
                List.of("물을 억지로 마신다.", "즉시 119에 신고하고 주변 어른에게 도움을 요청한다.", "잠을 잔다."),
                0, "mascot_ask", null,
                null, null, null, null, null, null, null, null);

        CrossCheckResult result = verifier.verify(bad, RISKY_FACT);
        assertThat(result.status()).isEqualTo(StageStatus.FAILED);
        assertThat(result.reasonCode()).isEqualTo("RISKY_ANSWER_FLIP");
    }

    @Test
    @DisplayName("근거 사실과 반대되는 정답은 FACT_CONTRADICTION 으로 차단하고, 근거 일치 정답은 통과한다")
    void 근거_모순_차단_및_정상_통과() {
        ContentCandidate bad = new ContentCandidate(
                ContentType.SAFETY_ITEM, "LIFE-FOOD-01",
                "상한 음식을 발견하면 어떻게 해야 할까요?",
                List.of("냄새가 나도 아까워서 먹는다.", "소비기한을 확인하고 상한 음식은 먹지 않는다."),
                0, "scene_store", null,
                null, null, null, null, null, null, null, null);
        assertThat(verifier.verify(bad, NORMAL_LIFE_FACT).reasonCode()).isEqualTo("FACT_CONTRADICTION");

        ContentCandidate good = new ContentCandidate(
                ContentType.SAFETY_ITEM, "LIFE-FOOD-01",
                "상한 음식을 발견하면 어떻게 해야 할까요?",
                List.of("냄새가 나도 아까워서 먹는다.", "소비기한을 확인하고 상한 음식은 먹지 않는다."),
                1, "scene_store", null,
                null, null, null, null, null, null, null, null);
        assertThat(verifier.verify(good, NORMAL_LIFE_FACT).passed()).isTrue();
    }

    @Test
    @DisplayName("삽화 교차 검증은 개수 일치 시 통과, 불일치 시 FAILED, 검출기 엇갈림 시 UNCERTAIN 을 반환한다")
    void 삽화_개수_교차검증() {
        ContentCandidate ok = new ContentCandidate(
                ContentType.ILLUSTRATION, "CURR-9MATH01-08", "귤 5개", null, null, "bag_tangerine_5",
                null, null, null, null, "귤", 5, 5, 5, null);
        assertThat(verifier.verify(ok, NORMAL_LIFE_FACT).status()).isEqualTo(StageStatus.PASSED);

        ContentCandidate wrong = new ContentCandidate(
                ContentType.ILLUSTRATION, "CURR-9MATH01-08", "귤 5개", null, null, "bag_tangerine_5",
                null, null, null, null, "귤", 5, 6, 6, null);
        CrossCheckResult wrongRes = verifier.verify(wrong, NORMAL_LIFE_FACT);
        assertThat(wrongRes.status()).isEqualTo(StageStatus.FAILED);
        assertThat(wrongRes.reasonCode()).isEqualTo("ILLUSTRATION_COUNT_MISMATCH");

        ContentCandidate disagree = new ContentCandidate(
                ContentType.ILLUSTRATION, "CURR-9MATH01-08", "귤 5개", null, null, "bag_tangerine_5",
                null, null, null, null, "귤", 5, 5, 6, null);
        CrossCheckResult uncertainRes = verifier.verify(disagree, NORMAL_LIFE_FACT);
        assertThat(uncertainRes.status()).isEqualTo(StageStatus.UNCERTAIN);
        assertThat(uncertainRes.reasonCode()).isEqualTo("COUNT_DETECTOR_DISAGREEMENT");
    }
}
