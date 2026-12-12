package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.pipeline.PipelineDtos.FaultInjectRequest;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FaultType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

class VerificationPipelineIntegrationTest extends IntegrationTestSupport {

    @Autowired
    private VerificationOrchestrator orchestrator;

    @Test
    @DisplayName("파이프라인 API 는 교사 토큰만 허용한다(무토큰 401, 학생 토큰 403)")
    void 파이프라인_API_권한_검사() throws Exception {
        Ready ready = readyStudentSession("mult-가");

        mvc.perform(get("/api/teacher/pipeline/summary")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/teacher/pipeline/logs")).andExpect(status().isUnauthorized());
        postJson("/api/teacher/pipeline/fault-inject", null, new FaultInjectRequest(FaultType.ARITHMETIC_MISMATCH, true, null))
                .andExpect(status().isUnauthorized());

        getWithToken("/api/teacher/pipeline/summary", ready.studentToken()).andExpect(status().isForbidden());
        getWithToken("/api/teacher/pipeline/logs", ready.studentToken()).andExpect(status().isForbidden());
        postJson("/api/teacher/pipeline/fault-inject", ready.studentToken(),
                new FaultInjectRequest(FaultType.ARITHMETIC_MISMATCH, true, null))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("정상 후보는 1회 시도로 PASSED 되고, 삽화 UNCERTAIN 은 즉시 FALLBACK_CODE_LAYOUT 으로 복구된다")
    void 정상_통과_및_삽화_애매_폴백() {
        ContentCandidate goodMath = new ContentCandidate(
                ContentType.MATH_ITEM, "CURR-9MATH01-08",
                "한 봉지에 귤이 4개씩 3봉지 있습니다. 모두 몇 개일까요?",
                List.of("7", "12", "15", "16"), 1, "bag_tangerine_4", null,
                4, 3, "b", null, null, null, null, "정상 생성 후보");

        VerificationRun passedRun = orchestrator.execute(goodMath, null, null, null);
        assertThat(passedRun.getFinalAction()).isEqualTo(FinalAction.PASSED);
        assertThat(passedRun.getApprovalState()).isEqualTo(ApprovalState.PENDING_TEACHER_APPROVAL);
        assertThat(passedRun.getTotalAttempts()).isEqualTo(1);
        assertThat(passedRun.getBlockedStage()).isEqualTo("NONE");

        ContentCandidate uncertainIllustration = new ContentCandidate(
                ContentType.ILLUSTRATION, "CURR-9MATH01-08",
                "귤 5개 봉지 삽화 입고 검증", null, null, "bag_tangerine_5", null,
                null, null, null, "귤", 5, 5, 6, "검출기 엇갈림");

        VerificationRun fallbackRun = orchestrator.execute(uncertainIllustration, null, null, null);
        assertThat(fallbackRun.getFinalAction()).isEqualTo(FinalAction.FALLBACK_CODE_LAYOUT);
        assertThat(fallbackRun.getApprovalState()).isEqualTo(ApprovalState.CODE_LAYOUT_READY);
        assertThat(fallbackRun.getBlockedStage()).isEqualTo("CROSS");
        assertThat(fallbackRun.getPrimaryReasonCode()).isEqualTo("COUNT_DETECTOR_DISAGREEMENT");
        assertThat(fallbackRun.getTotalAttempts()).isEqualTo(1);
    }

    @Test
    @DisplayName("6종 고장 주입 API 를 모두 실행하면 단계별 차단·복구 결과가 반환되고 summary 와 logs 에 누적된다")
    void 고장_주입_6종_전체_흐름_및_현황_로그_조회() throws Exception {
        String teacher = teacherToken();
        JsonNode beforeSummary = json(getWithToken("/api/teacher/pipeline/summary", teacher).andExpect(status().isOk()));
        long beforeTotal = beforeSummary.get("totalRuns").asLong();

        // 1) 산술 정답 오기입 → 1차 규칙 차단 → 재생성 통과
        JsonNode r1 = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.ARITHMETIC_MISMATCH, true, 2)).andExpect(status().isOk()));
        assertThat(r1.get("blockedStage").asString()).isEqualTo("RULE");
        assertThat(r1.get("primaryReasonCode").asString()).isEqualTo("ARITHMETIC_MISMATCH");
        assertThat(r1.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");
        assertThat(r1.get("totalAttempts").asInt()).isEqualTo(2);
        assertThat(r1.get("attempts").size()).isEqualTo(2);

        // 2) 보기 중복 → 1차 규칙 차단 → 재생성 통과
        JsonNode r2 = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.DUPLICATE_OPTION, true, 2)).andExpect(status().isOk()));
        assertThat(r2.get("blockedStage").asString()).isEqualTo("RULE");
        assertThat(r2.get("primaryReasonCode").asString()).isEqualTo("DUPLICATE_OPTION");
        assertThat(r2.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");

        // 3) 미등록 그림 태그 → 1차 규칙 차단 → 재생성 통과
        JsonNode r3 = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.UNREGISTERED_IMAGE_TAG, true, 2)).andExpect(status().isOk()));
        assertThat(r3.get("blockedStage").asString()).isEqualTo("RULE");
        assertThat(r3.get("primaryReasonCode").asString()).isEqualTo("UNREGISTERED_IMAGE_TAG");
        assertThat(r3.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");

        // 4) 근거 사실 반대 서술 → 2차 교차검증 차단 → 재생성 통과
        JsonNode r4 = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.FACT_CONTRADICTION, true, 2)).andExpect(status().isOk()));
        assertThat(r4.get("blockedStage").asString()).isEqualTo("CROSS");
        assertThat(r4.get("primaryReasonCode").asString()).isEqualTo("FACT_CONTRADICTION");
        assertThat(r4.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");

        // 5) 위험 주제(risk=Y) 위험 행동 정답 뒤집기 → 2차 안전 검증 차단 → 최대 재시도(2회) 실패 후 DISCARDED
        JsonNode r5 = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.RISKY_ANSWER_FLIP, true, 2)).andExpect(status().isOk()));
        assertThat(r5.get("riskFlag").asString()).isEqualTo("Y");
        assertThat(r5.get("blockedStage").asString()).isEqualTo("CROSS");
        assertThat(r5.get("primaryReasonCode").asString()).isEqualTo("RISKY_ANSWER_FLIP");
        assertThat(r5.get("finalAction").asString()).isEqualTo("DISCARDED");
        assertThat(r5.get("approvalState").asString()).isEqualTo("BLOCKED_FROM_TEACHER");
        assertThat(r5.get("totalAttempts").asInt()).isEqualTo(3);

        // 6) 삽화 개수 불일치(귤 5개 지시 vs 6개 검출) → 2차 검증 차단 → 코드 낱개 배치 자동 폴백
        JsonNode r6 = json(postJson("/api/teacher/pipeline/fault-inject", teacher,
                new FaultInjectRequest(FaultType.ILLUSTRATION_COUNT_MISMATCH, true, 2)).andExpect(status().isOk()));
        assertThat(r6.get("blockedStage").asString()).isEqualTo("CROSS");
        assertThat(r6.get("primaryReasonCode").asString()).isEqualTo("ILLUSTRATION_COUNT_MISMATCH");
        assertThat(r6.get("finalAction").asString()).isEqualTo("FALLBACK_CODE_LAYOUT");
        assertThat(r6.get("approvalState").asString()).isEqualTo("CODE_LAYOUT_READY");
        assertThat(r6.get("afterSummary").asString()).contains("코드 낱개 배치");

        // summary 반영 검증
        JsonNode afterSummary = json(getWithToken("/api/teacher/pipeline/summary", teacher).andExpect(status().isOk()));
        assertThat(afterSummary.get("totalRuns").asLong()).isEqualTo(beforeTotal + 6);
        assertThat(afterSummary.get("totalFactSources").asLong()).isGreaterThanOrEqualTo(25);
        assertThat(afterSummary.get("riskyFactSources").asLong()).isGreaterThanOrEqualTo(12);
        assertThat(afterSummary.get("activeCrossAdapter").asString()).isEqualTo(DeterministicCrossStageVerifier.ADAPTER_NAME);

        // logs 및 action 필터 검증
        JsonNode logs = json(getWithToken("/api/teacher/pipeline/logs?limit=10", teacher).andExpect(status().isOk()));
        assertThat(logs.size()).isGreaterThanOrEqualTo(6);
        assertThat(logs.get(0).get("attempts").size()).isGreaterThanOrEqualTo(1);

        JsonNode fallbackLogs = json(getWithToken("/api/teacher/pipeline/logs?action=FALLBACK_CODE_LAYOUT", teacher)
                .andExpect(status().isOk()));
        assertThat(fallbackLogs.size()).isGreaterThanOrEqualTo(1);
        for (int i = 0; i < fallbackLogs.size(); i++) {
            assertThat(fallbackLogs.get(i).get("finalAction").asString()).isEqualTo("FALLBACK_CODE_LAYOUT");
        }
    }

    @Test
    @DisplayName("faultType 없이 고장 주입을 요청하면 400 VALIDATION_FAILED 를 반환한다")
    void 고장_주입_요청값_검증() throws Exception {
        String teacher = teacherToken();
        postJson("/api/teacher/pipeline/fault-inject", teacher, new FaultInjectRequest(null, true, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }
}
