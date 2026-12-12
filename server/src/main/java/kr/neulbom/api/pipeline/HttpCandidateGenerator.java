package kr.neulbom.api.pipeline;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 실제 LLM 으로 생활·안전 문항을 만드는 모델 비종속 생성기. {@code neulbom.pipeline.gen-adapter=http} 일 때 켜집니다.
 * <ul>
 *   <li>{@code anthropic}: Messages API(기본 모델 claude-haiku-4-5-20251001), 키 필요</li>
 *   <li>{@code openai-compat}: OpenAI 호환 chat/completions(기본 qwen3:8b, 로컬 Ollama), 키는 선택</li>
 * </ul>
 * 통신 실패·HTTP 오류·JSON 파싱 불가는 예외로 올리지 않고 "생성 실패" 결과로 돌려줍니다.
 * 그러면 1차 규칙(MISSING_REQUIRED_FIELD)이 막고 재생성합니다. API 키는 로그·응답·예외 메시지·기록 어디에도 넣지 않습니다.
 */
@Component
@ConditionalOnProperty(name = "neulbom.pipeline.gen-adapter", havingValue = "http")
public class HttpCandidateGenerator implements CandidateGenerator {

    private static final Pattern ANTHROPIC_V5 = Pattern.compile("^claude-(fable|opus|sonnet|haiku)-5");
    private static final double GEN_TEMPERATURE = 0.7;
    private static final int MAX_TEXT = 500;

    private final PipelineProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Autowired
    public HttpCandidateGenerator(PipelineProperties properties, ObjectMapper objectMapper) {
        this(properties, objectMapper, HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(properties.genTimeoutMs()))
                .build());
    }

    HttpCandidateGenerator(PipelineProperties properties, ObjectMapper objectMapper, HttpClient httpClient) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
    }

    @Override
    public String adapterName() {
        return "http-" + properties.genProvider().toLowerCase(Locale.ROOT) + ":" + properties.genModelName();
    }

    @Override
    public boolean isLive() {
        return true;
    }

    @Override
    public GenerationResult generate(FactSource fact, TaskType taskType, RetryFeedback feedback,
            List<String> previousQuestionTexts) {
        long startNs = System.nanoTime();
        String apiKey = "";
        try {
            boolean anthropic = isAnthropic();
            apiKey = resolveApiKey();
            if (anthropic && apiKey.isBlank()) {
                return GenerationResult.failed(fact.getFactId(),
                        "GEN_MISSING_API_KEY: 생성 모델(Anthropic) API 키가 설정되지 않았습니다.", elapsedMs(startNs));
            }
            String userPrompt = GeneratorPrompts.userPrompt(fact,
                    taskType == null ? TaskType.SAFE_ACTION : taskType, previousQuestionTexts, feedback);

            HttpRequest.Builder req = HttpRequest.newBuilder()
                    .uri(URI.create(properties.genEndpointUrl()))
                    .timeout(Duration.ofMillis(properties.genTimeoutMs()))
                    .header("Content-Type", "application/json");
            String body;
            if (anthropic) {
                req.header("x-api-key", apiKey);
                req.header("anthropic-version", "2023-06-01");
                Map<String, Object> payload = new LinkedHashMap<>();
                payload.put("model", properties.genModelName());
                boolean v5 = ANTHROPIC_V5.matcher(properties.genModelName()).find();
                payload.put("max_tokens", v5 ? 2048 : 1024);
                if (!v5) {
                    payload.put("temperature", GEN_TEMPERATURE);
                }
                payload.put("system", GeneratorPrompts.SYSTEM_PROMPT);
                payload.put("messages", List.of(Map.of("role", "user", "content", userPrompt)));
                body = objectMapper.writeValueAsString(payload);
            } else {
                if (!apiKey.isBlank()) {
                    req.header("Authorization", "Bearer " + apiKey);
                }
                Map<String, Object> payload = new LinkedHashMap<>();
                payload.put("model", properties.genModelName());
                payload.put("temperature", GEN_TEMPERATURE);
                payload.put("max_tokens", 2048);
                payload.put("messages", List.of(
                        Map.of("role", "system", "content", GeneratorPrompts.SYSTEM_PROMPT),
                        Map.of("role", "user", "content", userPrompt)));
                body = objectMapper.writeValueAsString(payload);
            }

            HttpResponse<String> res = httpClient.send(
                    req.POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8)).build(),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() < 200 || res.statusCode() >= 300) {
                // 응답 본문은 기록하지 않습니다(오류 본문에 요청 일부가 되돌아올 수 있음).
                return GenerationResult.failed(fact.getFactId(),
                        "GEN_HTTP_STATUS_" + res.statusCode() + ": 생성 모델 응답 오류", elapsedMs(startNs));
            }
            return parseResponse(res.body(), anthropic, fact, startNs);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return GenerationResult.failed(fact.getFactId(), "GEN_INTERRUPTED: 생성 호출이 중단되었습니다.", elapsedMs(startNs));
        } catch (Exception e) {
            return GenerationResult.failed(fact.getFactId(),
                    "GEN_ADAPTER_ERROR: " + e.getClass().getSimpleName() + " " + redact(e.getMessage(), apiKey),
                    elapsedMs(startNs));
        }
    }

    GenerationResult parseResponse(String rawBody, boolean anthropic, FactSource fact, long startNs) {
        String content;
        try {
            JsonNode root = objectMapper.readTree(rawBody);
            if (anthropic) {
                StringBuilder sb = new StringBuilder();
                JsonNode blocks = root.path("content");
                if (blocks.isArray()) {
                    for (JsonNode block : blocks) {
                        if ("text".equals(block.path("type").asString(""))) {
                            if (!sb.isEmpty()) {
                                sb.append('\n');
                            }
                            sb.append(block.path("text").asString(""));
                        }
                    }
                }
                content = sb.toString();
            } else {
                content = root.path("choices").path(0).path("message").path("content").asString("");
            }
        } catch (Exception e) {
            return GenerationResult.failed(fact.getFactId(), "GEN_UNPARSEABLE_BODY: 응답 본문이 JSON 이 아닙니다.",
                    elapsedMs(startNs));
        }
        if (content == null || content.isBlank()) {
            return GenerationResult.failed(fact.getFactId(), "GEN_EMPTY_RESPONSE: 생성 모델 응답이 비어 있습니다.",
                    elapsedMs(startNs));
        }
        String jsonText = HttpCrossStageVerifier.extractJsonObjectText(content);
        if (jsonText == null) {
            return GenerationResult.failed(fact.getFactId(), "GEN_UNPARSEABLE_JSON: 응답에서 JSON 객체를 찾지 못했습니다.",
                    elapsedMs(startNs));
        }
        JsonNode node;
        try {
            node = objectMapper.readTree(jsonText);
        } catch (Exception e) {
            return GenerationResult.failed(fact.getFactId(), "GEN_UNPARSEABLE_JSON: 응답 JSON 문법이 올바르지 않습니다.",
                    elapsedMs(startNs));
        }

        String question = text(node, "questionText");
        List<String> options = null;
        JsonNode optNode = node.path("options");
        if (optNode.isArray()) {
            options = new ArrayList<>();
            for (JsonNode o : optNode) {
                options.add(truncate(o.asString("").trim(), 255));
            }
        }
        if (question == null && options == null) {
            return GenerationResult.failed(fact.getFactId(), "GEN_MISSING_FIELDS: 응답 JSON 에 문항 필드가 없습니다.",
                    elapsedMs(startNs));
        }
        ContentCandidate candidate = new ContentCandidate(
                ContentType.SAFETY_ITEM, fact.getFactId(), truncate(question, MAX_TEXT), options,
                intOrNull(node.path("answerIndex")), truncate(text(node, "imageTag"), 60), null,
                null, null, null, null, null, null, null, truncate(text(node, "rationale"), MAX_TEXT));
        return GenerationResult.success(candidate, elapsedMs(startNs));
    }

    private boolean isAnthropic() {
        return "anthropic".equalsIgnoreCase(properties.genProvider());
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        if (v.isMissingNode() || v.isNull()) {
            return null;
        }
        String s = v.asString("").trim();
        return s.isEmpty() ? null : s;
    }

    private static Integer intOrNull(JsonNode v) {
        if (v.isNumber() && v.canConvertToInt()) {
            return v.intValue();
        }
        if (v.isString()) {
            try {
                return Integer.parseInt(v.asString("").trim());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    private String resolveApiKey() throws IOException {
        if (properties.genApiKey() != null && !properties.genApiKey().isBlank()) {
            return properties.genApiKey().trim();
        }
        if (properties.genApiKeyFile() != null && !properties.genApiKeyFile().isBlank()) {
            Path p = Path.of(properties.genApiKeyFile().trim());
            if (Files.isRegularFile(p)) {
                for (String line : Files.readAllLines(p, StandardCharsets.UTF_8)) {
                    if (line != null && !line.isBlank()) {
                        return line.trim();
                    }
                }
            }
        }
        return "";
    }

    /** 예외 메시지에 키가 섞여 있으면 가립니다. */
    private static String redact(String message, String apiKey) {
        if (message == null) {
            return "";
        }
        String out = message;
        if (apiKey != null && !apiKey.isBlank()) {
            out = out.replace(apiKey, "***");
        }
        return truncate(out, 200);
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }

    private static int elapsedMs(long startNs) {
        return (int) Math.max(0, (System.nanoTime() - startNs) / 1_000_000L);
    }
}
