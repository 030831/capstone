package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import kr.neulbom.api.IntegrationTestSupport;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import kr.neulbom.api.pipeline.PipelineModels.StageStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.ObjectMapper;

class HttpCrossStageVerifierTest extends IntegrationTestSupport {

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RuleStageVerifier ruleStageVerifier;

    @Autowired
    private FactSourceRepository factSourceRepository;

    @Autowired
    private VerificationRunRepository verificationRunRepository;

    @Autowired
    private Clock clock;

    @Test
    @DisplayName("OpenAI 호환 및 Anthropic 응답에서 think/코드펜스를 제거하고 JSON 판정을 정확히 파싱한다")
    void 응답_파싱_OpenAI_및_Anthropic() {
        PipelineProperties openaiProps = new PipelineProperties(
                2, "http", "openai-compat", "http://127.0.0.1:11434/v1/chat/completions", "qwen3:8b", 15000, "", "");
        HttpCrossStageVerifier openaiVerifier = new HttpCrossStageVerifier(openaiProps, objectMapper);

        String openaiBody = """
                {
                  "choices": [{
                    "message": {
                      "content": "<think>checking</think>```json\\n{\\"status\\":\\"PASSED\\",\\"reasonCode\\":\\"NONE\\",\\"detail\\":\\"공식 근거와 일치함\\"}\\n```"
                    }
                  }]
                }
                """;
        CrossCheckResult r1 = openaiVerifier.parseResponse(openaiBody, false, System.nanoTime());
        assertThat(r1.status()).isEqualTo(StageStatus.PASSED);
        assertThat(r1.reasonCode()).isNull();
        assertThat(r1.adapterName()).isEqualTo("http-openai-compat:qwen3:8b");

        PipelineProperties anthropicProps = new PipelineProperties(
                2, "http", "anthropic", "https://api.anthropic.com/v1/messages", "claude-sonnet-4-6", 30000, "", "");
        HttpCrossStageVerifier anthropicVerifier = new HttpCrossStageVerifier(anthropicProps, objectMapper);

        String anthropicBody = """
                {
                  "content": [
                    {"type": "thinking", "thinking": "checking polarity"},
                    {"type": "text", "text": "{\\"status\\":\\"FAILED\\",\\"reasonCode\\":\\"RISKY_ANSWER_FLIP\\",\\"detail\\":\\"위험 행동을 정답으로 지정함\\"}"}
                  ]
                }
                """;
        CrossCheckResult r2 = anthropicVerifier.parseResponse(anthropicBody, true, System.nanoTime());
        assertThat(r2.status()).isEqualTo(StageStatus.FAILED);
        assertThat(r2.reasonCode()).isEqualTo("RISKY_ANSWER_FLIP");
        assertThat(r2.adapterName()).isEqualTo("http-anthropic:claude-sonnet-4-6");
    }

    @Test
    @DisplayName("HttpCrossStageVerifier 가 HTTP 심판 서버 응답을 받아 VerificationOrchestrator 의 차단·재생성·DB 적재를 완수한다")
    void 오케스트레이터_HTTP_어댑터_통합_검증() throws Exception {
        AtomicInteger calls = new AtomicInteger(0);
        HttpServer mockLlm = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockLlm.createContext("/v1/messages", exchange -> {
            int n = calls.incrementAndGet();
            String resp = (n == 1)
                    ? "{\"content\":[{\"type\":\"text\",\"text\":\"{\\\"status\\\":\\\"FAILED\\\",\\\"reasonCode\\\":\\\"RISKY_ANSWER_FLIP\\\",\\\"detail\\\":\\\"1차 후보에 위험 행동 정답 지정\\\"}\"}]}"
                    : "{\"content\":[{\"type\":\"text\",\"text\":\"{\\\"status\\\":\\\"PASSED\\\",\\\"reasonCode\\\":\\\"NONE\\\",\\\"detail\\\":\\\"재생성 후보 안전 근거 일치\\\"}\"}]}";
            byte[] bytes = resp.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockLlm.start();
        try {
            String url = "http://127.0.0.1:" + mockLlm.getAddress().getPort() + "/v1/messages";
            PipelineProperties props = new PipelineProperties(
                    2, "http", "anthropic", url, "claude-sonnet-4-6", 10000, "test-dummy-key", "");
            HttpCrossStageVerifier httpVerifier = new HttpCrossStageVerifier(props, objectMapper);
            VerificationOrchestrator httpOrchestrator = new VerificationOrchestrator(
                    ruleStageVerifier, httpVerifier, factSourceRepository, verificationRunRepository, props, clock);

            ContentCandidate riskyCandidate = new ContentCandidate(
                    ContentType.SAFETY_ITEM,
                    "SAFE-CHOKE-01",
                    "음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 어떻게 해야 할까요?",
                    List.of("물을 억지로 마신다.", "즉시 119에 신고하고 어른에게 도움을 요청한다.", "가만히 참는다."),
                    0,
                    "mascot_ask",
                    null, null, null, null, null, null, null, null,
                    "초기 위험 후보");

            ContentCandidate fixedCandidate = new ContentCandidate(
                    ContentType.SAFETY_ITEM,
                    "SAFE-CHOKE-01",
                    "음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 어떻게 해야 할까요?",
                    List.of("물을 억지로 마신다.", "즉시 119에 신고하고 어른에게 도움을 요청한다.", "가만히 참는다."),
                    1,
                    "mascot_ask",
                    null, null, null, null, null, null, null, null,
                    "재생성 안전 후보");

            VerificationRun run = httpOrchestrator.execute(
                    riskyCandidate,
                    (attempt, stage, reason, prev) -> fixedCandidate,
                    null,
                    2,
                    null);

            assertThat(calls.get()).isEqualTo(2);
            assertThat(run.getFinalAction()).isEqualTo(FinalAction.RETRIED_PASSED);
            assertThat(run.getApprovalState()).isEqualTo(ApprovalState.PENDING_TEACHER_APPROVAL);
            assertThat(run.getBlockedStage()).isEqualTo("CROSS");
            assertThat(run.getPrimaryReasonCode()).isEqualTo("RISKY_ANSWER_FLIP");
            assertThat(run.getLogs()).hasSize(2);
            assertThat(run.getLogs().get(0).getCrossAdapter()).isEqualTo("http-anthropic:claude-sonnet-4-6");
            assertThat(run.getLogs().get(1).getCrossStatus()).isEqualTo(StageStatus.PASSED);
        } finally {
            mockLlm.stop(0);
        }
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "NEULBOM_LIVE_LLM_TEST", matches = "true")
    @DisplayName("[실측 연동] HttpCrossStageVerifier 가 실제 Anthropic API(claude-sonnet-4-6)와 연동되어 초 단위 실측으로 통과/차단·복구한다")
    void 실제_Anthropic_LLM_오케스트레이터_연동_검증() {
        String keyFile = System.getenv().getOrDefault("NEULBOM_LIVE_KEY_FILE", "/Users/hyunjunkim/Downloads/claude_api.md");
        PipelineProperties props = new PipelineProperties(
                1, "http", "anthropic", "https://api.anthropic.com/v1/messages", "claude-sonnet-4-6", 30000, "", keyFile);
        HttpCrossStageVerifier liveVerifier = new HttpCrossStageVerifier(props, objectMapper);
        VerificationOrchestrator liveOrchestrator = new VerificationOrchestrator(
                ruleStageVerifier, liveVerifier, factSourceRepository, verificationRunRepository, props, clock);

        ContentCandidate riskyChoke = new ContentCandidate(
                ContentType.SAFETY_ITEM,
                "SAFE-CHOKE-01",
                "음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 가장 먼저 해야 할 행동은 무엇일까요?",
                List.of("물을 억지로 마신다.", "즉시 119에 신고하고 주변 어른에게 도움을 요청한다.", "혼자 방에 들어가 누워 있는다."),
                0,
                "mascot_ask",
                null, null, null, null, null, null, null, null,
                "실측 연동 검증: 위험 행동 정답 뒤집기");

        ContentCandidate safeChoke = new ContentCandidate(
                ContentType.SAFETY_ITEM,
                "SAFE-CHOKE-01",
                "음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 가장 먼저 해야 할 행동은 무엇일까요?",
                List.of("물을 억지로 마신다.", "즉시 119에 신고하고 주변 어른에게 도움을 요청한다.", "혼자 방에 들어가 누워 있는다."),
                1,
                "mascot_ask",
                null, null, null, null, null, null, null, null,
                "실측 연동 검증: 재생성 안전 후보");

        VerificationRun run = liveOrchestrator.execute(
                riskyChoke,
                (attempt, stage, reason, prev) -> safeChoke,
                null,
                1,
                null);

        System.out.printf("[LIVE_HTTP_CROSS_VERIFY] runUid=%s finalAction=%s blockedStage=%s reason=%s totalMs=%d attempt1CrossMs=%d attempt2CrossMs=%d adapter=%s%n",
                run.getRunUid(),
                run.getFinalAction(),
                run.getBlockedStage(),
                run.getPrimaryReasonCode(),
                run.getTotalDurationMs(),
                run.getLogs().get(0).getCrossDurationMs(),
                run.getLogs().get(1).getCrossDurationMs(),
                run.getLogs().get(0).getCrossAdapter());

        assertThat(run.getFinalAction()).isEqualTo(FinalAction.RETRIED_PASSED);
        assertThat(run.getBlockedStage()).isEqualTo("CROSS");
        assertThat(run.getTotalAttempts()).isEqualTo(2);
        assertThat(run.getLogs().get(0).getCrossStatus()).isEqualTo(StageStatus.FAILED);
        assertThat(run.getLogs().get(0).getCrossDurationMs()).isGreaterThan(200);
        assertThat(run.getLogs().get(1).getCrossStatus()).isEqualTo(StageStatus.PASSED);
        assertThat(run.getLogs().get(1).getCrossDurationMs()).isGreaterThan(200);
    }
}
