package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.pipeline.CandidateGenerator.GenerationResult;
import kr.neulbom.api.pipeline.CandidateGenerator.RetryFeedback;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.JsonNode;

/**
 * 재생성 피드백 흐름: 가짜 생성기가 일부러 불량 후보를 내면 오케스트레이터가 실패 단계·사유·상세·허용 태그를
 * 피드백으로 보내 재생성하고, 시도별 후보·생성 시간이 기록되는지 확인합니다.
 */
class RegenerationFeedbackTest extends IntegrationTestSupport {

    /** 호출 순서(1부터)와 피드백을 받아 후보를 만드는 대본. */
    @FunctionalInterface
    interface Script {
        GenerationResult next(int callNo, FactSource fact, TaskType type, RetryFeedback feedback, DeterministicCandidateGenerator good);
    }

    static class ScriptedGenerator implements CandidateGenerator {
        final DeterministicCandidateGenerator good = new DeterministicCandidateGenerator();
        final List<RetryFeedback> feedbacks = new CopyOnWriteArrayList<>();
        volatile Script script;
        volatile int calls;

        @Override
        public String adapterName() {
            return "scripted-test";
        }

        @Override
        public boolean isLive() {
            return false;
        }

        @Override
        public GenerationResult generate(FactSource fact, TaskType taskType, RetryFeedback feedback, List<String> previous) {
            int callNo = ++calls;
            if (feedback != null) {
                feedbacks.add(feedback);
            }
            return script.next(callNo, fact, taskType, feedback, good);
        }

        void reset() {
            feedbacks.clear();
            calls = 0;
        }
    }

    @TestConfiguration
    static class ScriptedGeneratorConfig {
        @Bean
        @Primary
        ScriptedGenerator scriptedGenerator() {
            return new ScriptedGenerator();
        }
    }

    @Autowired
    private ScriptedGenerator scripted;

    private final List<Long> runIds = new ArrayList<>();

    @BeforeEach
    void resetScript() {
        scripted.reset();
    }

    @AfterEach
    void cleanUp() {
        PipelineTestCleanup.deleteRuns(jdbc, runIds);
        runIds.clear();
    }

    private static ContentCandidate withTag(ContentCandidate c, String tag) {
        return new ContentCandidate(c.contentType(), c.factId(), c.questionText(), c.options(), c.answerIndex(), tag,
                c.previousQuestionText(), null, null, null, null, null, null, null, c.rationale());
    }

    private JsonNode generate(String teacher, String factId, int maxRetries) throws Exception {
        JsonNode run = json(postJson("/api/teacher/pipeline/generate", teacher,
                Map.of("factId", factId, "taskType", "SAFE_ACTION", "maxRetries", maxRetries)).andExpect(status().isOk()));
        runIds.add(run.get("id").asLong());
        return run;
    }

    @Test
    @DisplayName("미등록 그림 태그 → 재생성 요청에 실패 단계·사유·상세·허용 태그가 실리고 2번째 시도에서 통과(RETRIED_PASSED), 시도별 후보·생성 시간이 기록된다")
    void 미등록_태그_재생성_통과() throws Exception {
        scripted.script = (callNo, fact, type, fb, good) -> {
            if (callNo == 1) {
                ContentCandidate base = good.generate(fact, type, null, List.of()).candidate();
                return GenerationResult.success(withTag(base, "unregistered_xyz"), 120);
            }
            return GenerationResult.success(good.generate(fact, type, fb, List.of()).candidate(), 340);
        };

        JsonNode run = generate(teacherToken(), "SAFE-QUAKE-01", 2);

        assertThat(run.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");
        assertThat(run.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        assertThat(run.get("blockedStage").asString()).isEqualTo("RULE");
        assertThat(run.get("primaryReasonCode").asString()).isEqualTo("UNREGISTERED_IMAGE_TAG");
        assertThat(run.get("totalAttempts").asInt()).isEqualTo(2);
        assertThat(run.get("generatorAdapter").asString()).isEqualTo("scripted-test");
        // 첫 생성 시간(120ms)은 총 소요 시간에 더해진다(가짜 생성기의 재생성 시간은 실제로 기다리지 않으므로 합산하지 않음)
        assertThat(run.get("totalDurationMs").asInt()).isGreaterThanOrEqualTo(120);

        // 생성기가 받은 피드백
        assertThat(scripted.feedbacks).hasSize(1);
        RetryFeedback fb = scripted.feedbacks.get(0);
        assertThat(fb.retryAttemptNo()).isEqualTo(1);
        assertThat(fb.stage()).isEqualTo("RULE");
        assertThat(fb.reasonCode()).isEqualTo("UNREGISTERED_IMAGE_TAG");
        assertThat(fb.detail()).contains("unregistered_xyz");
        assertThat(fb.allowedImageTags()).containsExactly("safety_quake_desk", "table_wood", "chair", "mascot_point");
        assertThat(fb.previous().imageTag()).isEqualTo("unregistered_xyz");

        // 시도별 기록
        JsonNode a1 = run.get("attempts").get(0);
        JsonNode a2 = run.get("attempts").get(1);
        assertThat(a1.get("ruleStatus").asString()).isEqualTo("FAILED");
        assertThat(a1.get("ruleReasonCode").asString()).isEqualTo("UNREGISTERED_IMAGE_TAG");
        assertThat(a1.get("crossStatus").asString()).isEqualTo("SKIPPED");
        assertThat(a1.get("attemptAction").asString()).isEqualTo("RETRY_REQUESTED");
        assertThat(a1.get("generationDurationMs").asInt()).isEqualTo(120);
        assertThat(a1.get("candidate").get("imageTag").asString()).isEqualTo("unregistered_xyz");
        assertThat(a2.get("ruleStatus").asString()).isEqualTo("PASSED");
        assertThat(a2.get("crossStatus").asString()).isEqualTo("PASSED");
        assertThat(a2.get("attemptAction").asString()).isEqualTo("RETRIED_PASSED");
        assertThat(a2.get("generationDurationMs").asInt()).isEqualTo(340);
        assertThat(a2.get("candidate").get("imageTag").asString()).isIn(fb.allowedImageTags());
        assertThat(a2.get("candidate").get("imageTag").asString()).isNotEqualTo("unregistered_xyz");
        // 시도 시간 = 생성 + 1차 + 2차 (다음 재생성 시간은 다음 시도에 센다)
        assertThat(a2.get("durationMs").asInt())
                .isGreaterThanOrEqualTo(340 + a2.get("ruleDurationMs").asInt() + a2.get("crossDurationMs").asInt());
        assertThat(run.get("finalImageTag").asString()).isEqualTo(a2.get("candidate").get("imageTag").asString());
    }

    @Test
    @DisplayName("2차 심판 불합격(위험 행동을 정답으로) → 피드백 단계가 CROSS 이고 사유·상세가 실리며 재생성으로 통과한다")
    void 심판_불합격_피드백() throws Exception {
        String[] dangerUsed = new String[1];
        scripted.script = (callNo, fact, type, fb, good) -> {
            ContentCandidate base = good.generate(fact, type, fb, List.of()).candidate();
            if (callNo == 1) {
                // 정답 자리에 위험 행동(보기에 아직 없는 것)을 넣어 위험 주제(SAFE-CHOKE-01)의 정답 뒤집기를 만든다
                List<String> options = new ArrayList<>(base.options());
                String danger = fact.dangerActionHints().stream().filter(d -> !options.contains(d)).findFirst().orElseThrow();
                dangerUsed[0] = danger;
                options.set(base.answerIndex(), danger);
                return GenerationResult.success(new ContentCandidate(base.contentType(), base.factId(),
                        base.questionText(), options, base.answerIndex(), base.imageTag(), null, null, null, null,
                        null, null, null, null, base.rationale()), 10);
            }
            return GenerationResult.success(base, 20);
        };

        JsonNode run = generate(teacherToken(), "SAFE-CHOKE-01", 2);

        assertThat(run.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");
        assertThat(run.get("blockedStage").asString()).isEqualTo("CROSS");
        assertThat(run.get("primaryReasonCode").asString()).isEqualTo("RISKY_ANSWER_FLIP");
        assertThat(scripted.feedbacks).hasSize(1);
        RetryFeedback fb = scripted.feedbacks.get(0);
        assertThat(fb.stage()).isEqualTo("CROSS");
        assertThat(fb.reasonCode()).isEqualTo("RISKY_ANSWER_FLIP");
        assertThat(fb.detail()).contains(dangerUsed[0]);
        assertThat(fb.allowedImageTags()).contains("safety_choke_119");
        JsonNode a1 = run.get("attempts").get(0);
        assertThat(a1.get("ruleStatus").asString()).isEqualTo("PASSED");
        assertThat(a1.get("crossStatus").asString()).isEqualTo("FAILED");
        assertThat(a1.get("generationDurationMs").asInt()).isEqualTo(10);
        assertThat(a1.get("candidate").get("options").get(a1.get("candidate").get("answerIndex").asInt()).asString())
                .isEqualTo(dangerUsed[0]);
    }

    @Test
    @DisplayName("생성 실패 결과는 MISSING_REQUIRED_FIELD 로 막히고 재생성되며, 실패한 시도의 후보 JSON 에는 본문이 비어 있다")
    void 생성_실패는_규칙에서_막히고_재생성() throws Exception {
        scripted.script = (callNo, fact, type, fb, good) -> callNo == 1
                ? GenerationResult.failed(fact.getFactId(), "GEN_HTTP_STATUS_529: 생성 모델 응답 오류", 55)
                : GenerationResult.success(good.generate(fact, type, fb, List.of()).candidate(), 70);

        JsonNode run = generate(teacherToken(), "SAFE-GAS-02", 1);

        assertThat(run.get("finalAction").asString()).isEqualTo("RETRIED_PASSED");
        assertThat(run.get("primaryReasonCode").asString()).isEqualTo("MISSING_REQUIRED_FIELD");
        assertThat(scripted.feedbacks.get(0).reasonCode()).isEqualTo("MISSING_REQUIRED_FIELD");
        JsonNode a1 = run.get("attempts").get(0);
        assertThat(a1.get("generationDurationMs").asInt()).isEqualTo(55);
        assertThat(a1.get("candidate").get("questionText").isNull()).isTrue();
        assertThat(a1.get("candidate").get("rationale").asString()).startsWith("생성 실패");
    }

    @Test
    @DisplayName("끝까지 불합격이면 최대 재시도 후 DISCARDED(교사 노출 차단)이고 시도마다 후보·생성 시간이 남으며 승인은 409 이다")
    void 끝까지_실패하면_폐기되고_승인_409() throws Exception {
        String teacher = teacherToken();
        scripted.script = (callNo, fact, type, fb, good) -> GenerationResult.success(
                withTag(good.generate(fact, type, null, List.of()).candidate(), "unregistered_" + callNo), 100 + callNo);

        JsonNode run = generate(teacher, "SAFE-ELEC-02", 2);

        assertThat(run.get("finalAction").asString()).isEqualTo("DISCARDED");
        assertThat(run.get("approvalState").asString()).isEqualTo("BLOCKED_FROM_TEACHER");
        assertThat(run.get("totalAttempts").asInt()).isEqualTo(3);
        assertThat(scripted.calls).isEqualTo(3);
        assertThat(scripted.feedbacks).hasSize(2);
        assertThat(scripted.feedbacks.get(1).retryAttemptNo()).isEqualTo(2);
        assertThat(scripted.feedbacks.get(1).previous().imageTag()).isEqualTo("unregistered_2");
        for (int i = 0; i < 3; i++) {
            JsonNode a = run.get("attempts").get(i);
            assertThat(a.get("generationDurationMs").asInt()).isEqualTo(101 + i);
            assertThat(a.get("candidate").get("imageTag").asString()).isEqualTo("unregistered_" + (i + 1));
        }
        assertThat(run.get("attempts").get(0).get("attemptAction").asString()).isEqualTo("RETRY_REQUESTED");
        assertThat(run.get("attempts").get(2).get("attemptAction").asString()).isEqualTo("DISCARDED");
        assertThat(run.get("finalQuestionText").isNull()).isTrue();

        postJson("/api/teacher/pipeline/runs/" + run.get("id").asLong() + "/approve", teacher, Map.of())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RUN_NOT_APPROVABLE"));
    }

    @Test
    @DisplayName("maxRetries=0 이면 재생성 없이 1번 만에 폐기되고, 생성기가 예외를 던져도 서버는 생성 실패로 처리한다")
    void 재시도_0회와_생성기_예외() throws Exception {
        scripted.script = (callNo, fact, type, fb, good) -> {
            throw new IllegalStateException("생성기 내부 오류 sk-should-not-leak");
        };
        JsonNode run = generate(teacherToken(), "SAFE-ELEC-02", 0);
        assertThat(run.get("finalAction").asString()).isEqualTo("DISCARDED");
        assertThat(run.get("totalAttempts").asInt()).isEqualTo(1);
        assertThat(scripted.feedbacks).isEmpty();
        assertThat(run.get("attempts").get(0).get("ruleReasonCode").asString()).isEqualTo("MISSING_REQUIRED_FIELD");
        assertThat(run.toString()).doesNotContain("sk-should-not-leak");
    }
}
