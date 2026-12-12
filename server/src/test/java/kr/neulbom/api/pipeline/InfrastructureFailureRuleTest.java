package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 모델 호출이 설정 문제(키 없음·인증·권한·주소)로 실패하면 재생성하지 않는다는 판정 규칙. 일시 오류는 재생성합니다. */
class InfrastructureFailureRuleTest {

    private static ContentCandidate withRationale(String rationale) {
        return new ContentCandidate(ContentType.SAFETY_ITEM, "SAFE-QUAKE-01", null, null, null, null, null,
                null, null, null, null, null, null, null, rationale);
    }

    private static final ContentCandidate NORMAL = new ContentCandidate(ContentType.SAFETY_ITEM, "SAFE-QUAKE-01",
            "질문", List.of("a", "b", "c"), 0, "safety_quake_desk", null, null, null, null, null, null, null, null, "이유");

    @Test
    @DisplayName("2차 심판: 키 없음·400/401/403/404 는 멈춤, 429·5xx·연결 오류·내용 판정은 아님")
    void 심판_호출_실패() {
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_MISSING_API_KEY", NORMAL)).isTrue();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_HTTP_STATUS_401", NORMAL)).isTrue();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_HTTP_STATUS_404", NORMAL)).isTrue();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_HTTP_STATUS_429", NORMAL)).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_HTTP_STATUS_529", NORMAL)).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_ADAPTER_ERROR", NORMAL)).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "FACT_CONTRADICTION", NORMAL)).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", "CROSS_UNPARSEABLE_JSON", NORMAL)).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("CROSS", null, NORMAL)).isFalse();
    }

    @Test
    @DisplayName("생성: 키 없음·401 은 멈춤, 529·연결 오류·형식 틀린 응답·정상 후보의 1차 차단은 아님")
    void 생성_호출_실패() {
        assertThat(VerificationOrchestrator.isInfrastructureFailure("RULE", "MISSING_REQUIRED_FIELD",
                withRationale("생성 실패: GEN_MISSING_API_KEY: 키 없음"))).isTrue();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("RULE", "MISSING_REQUIRED_FIELD",
                withRationale("생성 실패: GEN_HTTP_STATUS_401: 거부"))).isTrue();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("RULE", "MISSING_REQUIRED_FIELD",
                withRationale("생성 실패: GEN_HTTP_STATUS_529: 과부하"))).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("RULE", "MISSING_REQUIRED_FIELD",
                withRationale("생성 실패: GEN_ADAPTER_ERROR: 연결"))).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("RULE", "MISSING_REQUIRED_FIELD",
                withRationale("생성 실패: GEN_UNPARSEABLE_BODY: JSON 아님"))).isFalse();
        assertThat(VerificationOrchestrator.isInfrastructureFailure("RULE", "UNREGISTERED_IMAGE_TAG", NORMAL)).isFalse();
    }
}
