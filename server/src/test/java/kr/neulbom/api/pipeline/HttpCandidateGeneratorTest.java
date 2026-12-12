package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import kr.neulbom.api.pipeline.CandidateGenerator.GenerationResult;
import kr.neulbom.api.pipeline.CandidateGenerator.RetryFeedback;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.RuleCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 실제 LLM 을 부르지 않고, 로컬 스텁 HTTP 서버로 요청 형식과 응답 처리를 검증합니다. */
class HttpCandidateGeneratorTest {

    private static final String SECRET = "sk-test-SECRET-do-not-leak-123456";
    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private static final FactSource FACT = new FactSource(
            "SAFE-QUAKE-01", "행정안전부", "MOIS-QUAKE-01", "SAFETY_LIFE",
            "지진이 나면 탁자 아래로 들어가 머리를 보호한다.", "탁자 아래로 들어가 머리를 보호한다.",
            "엘리베이터를 탄다|유리창 옆에 선다", "Y",
            List.of("safety_quake_desk", "table_wood", "mascot_point"), Instant.EPOCH);

    private static final String GOOD_JSON = """
            {"factId":"SAFE-QUAKE-01","questionText":"땅이 흔들릴 때 어떻게 할까요?",
             "options":["탁자 아래로 들어간다","엘리베이터를 탄다","창문 옆에 선다"],
             "answerIndex":0,"imageTag":"safety_quake_desk","rationale":"탁자 아래에서 머리를 보호해야 합니다."}""";

    private HttpServer server;
    private final List<Captured> requests = new CopyOnWriteArrayList<>();
    private final AtomicInteger status = new AtomicInteger(200);
    private volatile String responseBody = "{}";

    private record Captured(String path, Headers headers, String body) {
    }

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    private String startServer() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            requests.add(new Captured(exchange.getRequestURI().getPath(), exchange.getRequestHeaders(), body));
            byte[] out = responseBody.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status.get(), out.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(out);
            }
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private HttpCandidateGenerator generator(String provider, String url, String model, String key, String keyFile) {
        PipelineProperties props = new PipelineProperties(2, "deterministic", "openai-compat", "", "", 0, "", "")
                .withGenerator("http", provider, url, model, 5000, key, keyFile);
        return new HttpCandidateGenerator(props, MAPPER, HttpClient.newHttpClient());
    }

    private static String anthropicBody(String text) {
        return MAPPER.writeValueAsString(java.util.Map.of("content", List.of(
                java.util.Map.of("type", "thinking", "thinking", "생각 중"),
                java.util.Map.of("type", "text", "text", text))));
    }

    private static String openAiBody(String content) {
        return MAPPER.writeValueAsString(java.util.Map.of("choices", List.of(
                java.util.Map.of("message", java.util.Map.of("role", "assistant", "content", content)))));
    }

    @Test
    @DisplayName("anthropic: 헤더·모델명·메시지 형식이 맞고 정상 JSON 응답이 후보로 파싱된다")
    void anthropic_요청형식과_정상_파싱() throws Exception {
        String base = startServer();
        responseBody = anthropicBody(GOOD_JSON);
        HttpCandidateGenerator gen = generator("anthropic", base + "/v1/messages", "claude-haiku-4-5-20251001", SECRET, "");

        assertThat(gen.adapterName()).isEqualTo("http-anthropic:claude-haiku-4-5-20251001");
        assertThat(gen.isLive()).isTrue();

        RetryFeedback fb = new RetryFeedback(1, "RULE", "UNREGISTERED_IMAGE_TAG",
                "등록된 자산 목록에 없는 그림 태그입니다: 'x'", FACT.allowedImageTagList(), null);
        GenerationResult result = gen.generate(FACT, TaskType.HAZARD_DETECT, fb, List.of("이전 문항입니다."));

        assertThat(result.isFailure()).isFalse();
        ContentCandidate c = result.candidate();
        assertThat(c.factId()).isEqualTo("SAFE-QUAKE-01");
        assertThat(c.questionText()).isEqualTo("땅이 흔들릴 때 어떻게 할까요?");
        assertThat(c.options()).containsExactly("탁자 아래로 들어간다", "엘리베이터를 탄다", "창문 옆에 선다");
        assertThat(c.answerIndex()).isZero();
        assertThat(c.imageTag()).isEqualTo("safety_quake_desk");
        assertThat(c.rationale()).contains("머리를 보호");

        assertThat(requests).hasSize(1);
        Captured req = requests.get(0);
        assertThat(req.path()).isEqualTo("/v1/messages");
        assertThat(req.headers().getFirst("x-api-key")).isEqualTo(SECRET);
        assertThat(req.headers().getFirst("anthropic-version")).isEqualTo("2023-06-01");
        assertThat(req.headers().getFirst("Content-Type")).isEqualTo("application/json");
        assertThat(req.headers().getFirst("Authorization")).isNull();

        JsonNode body = MAPPER.readTree(req.body());
        assertThat(body.get("model").asString()).isEqualTo("claude-haiku-4-5-20251001");
        assertThat(body.get("max_tokens").asInt()).isEqualTo(1024);
        assertThat(body.has("temperature")).isTrue();
        assertThat(body.get("system").asString()).contains("특수교육 생활·안전 문항 작성 AI").contains("순수 JSON");
        String user = body.get("messages").get(0).get("content").asString();
        assertThat(body.get("messages").get(0).get("role").asString()).isEqualTo("user");
        assertThat(user)
                .contains("factId: SAFE-QUAKE-01")
                .contains("HAZARD_DETECT")
                .contains("safety_quake_desk, table_wood, mascot_point")
                .contains("[같은 주제 직전 문항")
                .contains("이전 문항입니다.")
                .contains("불합격 코드: UNREGISTERED_IMAGE_TAG")
                .contains("허용된 그림 태그");
        // 키는 본문에 들어가지 않는다
        assertThat(req.body()).doesNotContain(SECRET);
    }

    @Test
    @DisplayName("openai-compat: Bearer 키(있을 때만)·모델명·system/user 메시지 형식이 맞고 <think>·코드펜스를 벗겨 파싱한다")
    void openai_요청형식과_think_코드펜스() throws Exception {
        String base = startServer();
        responseBody = openAiBody("<think>보기를 고민 중</think>\n```json\n" + GOOD_JSON + "\n```");
        HttpCandidateGenerator gen = generator("openai-compat", base + "/v1/chat/completions", "qwen3:8b", "", "");

        assertThat(gen.adapterName()).isEqualTo("http-openai-compat:qwen3:8b");
        GenerationResult result = gen.generate(FACT, TaskType.SAFE_ACTION, null, List.of());

        assertThat(result.isFailure()).isFalse();
        assertThat(result.candidate().options()).hasSize(3);
        assertThat(result.candidate().answerIndex()).isZero();

        Captured req = requests.get(0);
        assertThat(req.path()).isEqualTo("/v1/chat/completions");
        assertThat(req.headers().getFirst("Authorization")).isNull();
        JsonNode body = MAPPER.readTree(req.body());
        assertThat(body.get("model").asString()).isEqualTo("qwen3:8b");
        assertThat(body.get("messages").get(0).get("role").asString()).isEqualTo("system");
        assertThat(body.get("messages").get(1).get("role").asString()).isEqualTo("user");
        assertThat(body.get("messages").get(1).get("content").asString()).doesNotContain("이전 시도 검증 불합격");

        // 키가 있으면 Bearer 로 보낸다
        requests.clear();
        generator("openai-compat", base + "/v1/chat/completions", "qwen3:8b", SECRET, "")
                .generate(FACT, TaskType.SAFE_ACTION, null, List.of());
        assertThat(requests.get(0).headers().getFirst("Authorization")).isEqualTo("Bearer " + SECRET);
        assertThat(requests.get(0).body()).doesNotContain(SECRET);
    }

    @Test
    @DisplayName("기본값: provider 별 모델명·엔드포인트(anthropic=claude-haiku-4-5-20251001, openai-compat=qwen3:8b)")
    void 기본값_규칙() {
        PipelineProperties a = new PipelineProperties(2, null, null, null, null, 0, null, null)
                .withGenerator("http", "anthropic", "", "", 0, "", "");
        assertThat(a.genModelName()).isEqualTo("claude-haiku-4-5-20251001");
        assertThat(a.genEndpointUrl()).isEqualTo("https://api.anthropic.com/v1/messages");
        assertThat(a.genTimeoutMs()).isEqualTo(60000);
        PipelineProperties o = new PipelineProperties(2, null, null, null, null, 0, null, null)
                .withGenerator("http", "openai-compat", null, null, 0, null, null);
        assertThat(o.genModelName()).isEqualTo("qwen3:8b");
        assertThat(o.genEndpointUrl()).isEqualTo("http://127.0.0.1:11434/v1/chat/completions");
        assertThat(new PipelineProperties(2, null, null, null, null, 0, null, null).genAdapter()).isEqualTo("deterministic");
    }

    @Test
    @DisplayName("깨진 응답(본문·JSON·빈 응답·필드 없음·HTTP 오류)은 예외 없이 '생성 실패'가 되고 1차 규칙 MISSING_REQUIRED_FIELD 로 막힌다")
    void 깨진_응답은_생성실패() throws Exception {
        String base = startServer();
        HttpCandidateGenerator gen = generator("anthropic", base + "/v1/messages", "claude-haiku-4-5-20251001", SECRET, "");
        String[] brokenBodies = {
                "이건 JSON 이 아닙니다",
                anthropicBody("문항을 만들 수 없습니다."),
                anthropicBody("{\"questionText\": \"끝나지 않은 JSON\", \"options\": ["),
                anthropicBody("{}"),
                "{\"content\":[]}",
        };
        for (String broken : brokenBodies) {
            responseBody = broken;
            GenerationResult r = gen.generate(FACT, TaskType.SAFE_ACTION, null, List.of());
            assertThat(r.isFailure()).as(broken).isTrue();
            assertThat(r.failureDetail()).doesNotContain(SECRET);
            assertThat(r.candidate().rationale()).startsWith("생성 실패");
            RuleCheckResult rule = RuleStageVerifier.verifyPure(r.candidate(), FACT, java.util.Set.of("safety_quake_desk"));
            assertThat(rule.reasonCode()).as(broken).isEqualTo("MISSING_REQUIRED_FIELD");
        }

        status.set(500);
        responseBody = "{\"error\":{\"message\":\"internal\"}}";
        GenerationResult http500 = gen.generate(FACT, TaskType.SAFE_ACTION, null, List.of());
        assertThat(http500.isFailure()).isTrue();
        assertThat(http500.failureDetail()).contains("GEN_HTTP_STATUS_500").doesNotContain(SECRET);
        assertThat(http500.durationMs()).isGreaterThanOrEqualTo(0);
    }

    @Test
    @DisplayName("일부 필드만 있는 응답은 그대로 후보로 두고(문자열 정답 인덱스 허용) 1차 규칙이 차단하게 한다")
    void 일부_필드만_있는_응답() throws Exception {
        String base = startServer();
        HttpCandidateGenerator gen = generator("openai-compat", base + "/v1/chat/completions", "qwen3:8b", "", "");
        responseBody = openAiBody("{\"questionText\":\"질문\",\"options\":[\"가\",\"나\",\"다\"],\"answerIndex\":\"2\"}");
        GenerationResult r = gen.generate(FACT, TaskType.SAFE_ACTION, null, List.of());
        assertThat(r.isFailure()).isFalse();
        assertThat(r.candidate().answerIndex()).isEqualTo(2);
        assertThat(r.candidate().imageTag()).isNull();
        assertThat(RuleStageVerifier.verifyPure(r.candidate(), FACT, java.util.Set.of("safety_quake_desk")).reasonCode())
                .isEqualTo("MISSING_REQUIRED_FIELD");
    }

    @Test
    @DisplayName("anthropic 키가 없으면 HTTP 요청을 보내지 않고 GEN_MISSING_API_KEY 로 생성 실패한다")
    void 키_미설정() throws Exception {
        String base = startServer();
        responseBody = anthropicBody(GOOD_JSON);
        HttpCandidateGenerator gen = generator("anthropic", base + "/v1/messages", "claude-haiku-4-5-20251001", "", "");
        GenerationResult r = gen.generate(FACT, TaskType.SAFE_ACTION, null, List.of());
        assertThat(r.isFailure()).isTrue();
        assertThat(r.failureDetail()).contains("GEN_MISSING_API_KEY");
        assertThat(requests).isEmpty();

        // 존재하지 않는 키 파일도 같은 결과
        GenerationResult r2 = generator("anthropic", base + "/v1/messages", "claude-haiku-4-5-20251001", "",
                "/nonexistent/path/key.txt").generate(FACT, TaskType.SAFE_ACTION, null, List.of());
        assertThat(r2.failureDetail()).contains("GEN_MISSING_API_KEY");
        assertThat(requests).isEmpty();
    }

    @Test
    @DisplayName("키 파일은 첫 번째 비어 있지 않은 줄을 키로 쓰고, 키는 요청 헤더에만 실린다")
    void 키_파일_첫_비어있지_않은_줄() throws Exception {
        String base = startServer();
        responseBody = anthropicBody(GOOD_JSON);
        Path keyFile = Files.createTempFile("neulbom-test-key", ".txt");
        try {
            Files.writeString(keyFile, "\n   \n  " + SECRET + "  \n두 번째 줄은 무시\n");
            GenerationResult r = generator("anthropic", base + "/v1/messages", "claude-haiku-4-5-20251001", "",
                    keyFile.toString()).generate(FACT, TaskType.SAFE_ACTION, null, List.of());
            assertThat(r.isFailure()).isFalse();
            assertThat(requests.get(0).headers().getFirst("x-api-key")).isEqualTo(SECRET);
            assertThat(requests.get(0).body()).doesNotContain(SECRET);
        } finally {
            Files.deleteIfExists(keyFile);
        }
    }

    @Test
    @DisplayName("연결 실패·잘못된 URL 같은 예외에도 결과·실패 사유·후보 어디에도 키가 섞이지 않는다")
    void 예외_메시지에_키가_없다() throws Exception {
        String base = startServer();
        String deadUrl = base + "/v1/messages";
        server.stop(0);
        server = null;

        for (String url : List.of(deadUrl, "http://127.0.0.1:1/" + SECRET, "not a url " + SECRET)) {
            GenerationResult r = generator("anthropic", url, "claude-haiku-4-5-20251001", SECRET, "")
                    .generate(FACT, TaskType.SAFE_ACTION, null, List.of());
            assertThat(r.isFailure()).isTrue();
            assertThat(r.failureDetail()).startsWith("GEN_ADAPTER_ERROR").doesNotContain(SECRET);
            assertThat(r.candidate().toString()).doesNotContain(SECRET);
        }
    }
}
