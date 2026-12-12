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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 로컬 LLM(Qwen3 등 OpenAI 호환 API) 또는 외부 LLM(Anthropic Messages API)을
 * 2차 분리 교차검증 심판으로 연결하는 모델 비종속 HTTP 어댑터.
 * {@code neulbom.pipeline.cross-adapter=http} 설정 시 활성화됩니다.
 * 통신 실패나 파싱 불가 시 안전을 위해 통과시키지 않고 {@code UNCERTAIN} 을 반환합니다.
 */
@Component
@ConditionalOnProperty(name = "neulbom.pipeline.cross-adapter", havingValue = "http")
public class HttpCrossStageVerifier implements CrossStageVerifier {

    private static final Pattern THINK_BLOCK = Pattern.compile("<think>[\\s\\S]*?</think>", Pattern.CASE_INSENSITIVE);
    private static final Pattern CODE_FENCE = Pattern.compile("```(?:json)?\\s*([\\s\\S]*?)```", Pattern.CASE_INSENSITIVE);
    private static final Pattern ANTHROPIC_V5 = Pattern.compile("^claude-(fable|opus|sonnet|haiku)-5");

    static final String JUDGE_SYSTEM_PROMPT_V2 = """
            당신은 특수교육 생활·안전 문항을 독립적으로 검수하는 엄격한 2차 교차검증 심판입니다.
            생성 모델의 의도를 추측해 감싸 주지 말고, 오직 제공된 [공식 근거]와 [문항·보기·정답 인덱스]만 대조해 판정하세요.

            [필수 점검 4항목]
            1. 질문 방향(극성)과 정답 일치 여부:
               - 질문이 "올바른 행동/먼저 해야 할 일/도움 말"을 물으면, options[answerIndex]가 공식 근거와 정확히 일치하는 안전 행동이어야 하고 나머지 보기는 분명한 오답이어야 합니다.
               - 질문이 "하면 안 되는 행동/위험한 행동/잘못된 행동"을 물으면, options[answerIndex]가 위험·금지 행동이어야 하고 나머지 보기는 모두 안전한 행동이어야 합니다.
               - 극성이 뒤바뀌어 위험 행동이 안전 정답으로 지정되면 즉시 FAILED (RISKY_ANSWER_FLIP 또는 FACT_CONTRADICTION).
            2. 정답 유일성 (MULTIPLE_CORRECT_OPTIONS):
               - 오답 보기 중에도 질문의 조건을 충족하는 타당한 행동이 2개 이상 존재하면 즉시 FAILED (MULTIPLE_CORRECT_OPTIONS).
            3. 공식 근거 수치·절차 일치 (FACT_CONTRADICTION):
               - 공식 근거의 핵심 절차·수치·금지사항과 모순되면 FAILED.
            4. 정상 문항 보호:
               - 특수교육용 쉬운 말로 풀어쓴 표현이 공식 근거의 핵심 안전 원칙과 모순되지 않고 정답이 1개로 명확하면 PASSED.
               - 객관식 오답(오답지)에 위험 행동을 배치하는 것은 정상 문항 구조이므로 정답이 올바르면 PASSED.

            반드시 마크다운 없이 순수 JSON 객체 하나만 출력하세요:
            {"status":"PASSED|FAILED|UNCERTAIN","reasonCode":"NONE|FACT_CONTRADICTION|RISKY_ANSWER_FLIP|MULTIPLE_CORRECT_OPTIONS|AMBIGUOUS_STEM","detail":"판정 근거를 한국어 1~2문장으로 작성"}
            """;

    private final PipelineProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Autowired
    public HttpCrossStageVerifier(PipelineProperties properties, ObjectMapper objectMapper) {
        this(properties, objectMapper, HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(properties.crossTimeoutMs()))
                .build());
    }

    HttpCrossStageVerifier(PipelineProperties properties, ObjectMapper objectMapper, HttpClient httpClient) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
    }

    @Override
    public String adapterName() {
        return "http-" + properties.crossProvider().toLowerCase(Locale.ROOT) + ":" + properties.crossModelName();
    }

    @Override
    public CrossCheckResult verify(ContentCandidate candidate, FactSource fact) {
        long startNs = System.nanoTime();
        try {
            String userPrompt = buildPrompt(candidate, fact);
            boolean isAnthropic = "anthropic".equalsIgnoreCase(properties.crossProvider());
            String apiKey = resolveApiKey();

            HttpRequest.Builder reqBuilder = HttpRequest.newBuilder()
                    .uri(URI.create(properties.crossEndpointUrl()))
                    .timeout(Duration.ofMillis(properties.crossTimeoutMs()))
                    .header("Content-Type", "application/json");

            String bodyJson;
            if (isAnthropic) {
                if (apiKey.isBlank()) {
                    return CrossCheckResult.uncertain(adapterName(), "CROSS_MISSING_API_KEY",
                            "Anthropic 2차 검증 API 키가 설정되지 않았습니다.", elapsedMs(startNs));
                }
                reqBuilder.header("x-api-key", apiKey);
                reqBuilder.header("anthropic-version", "2023-06-01");
                Map<String, Object> payload = new LinkedHashMap<>();
                payload.put("model", properties.crossModelName());
                boolean v5 = ANTHROPIC_V5.matcher(properties.crossModelName()).find();
                payload.put("max_tokens", v5 ? 2048 : 900);
                if (!v5) {
                    payload.put("temperature", 0);
                }
                payload.put("system", JUDGE_SYSTEM_PROMPT_V2);
                payload.put("messages", List.of(Map.of("role", "user", "content", userPrompt)));
                bodyJson = objectMapper.writeValueAsString(payload);
            } else {
                if (!apiKey.isBlank()) {
                    reqBuilder.header("Authorization", "Bearer " + apiKey);
                }
                Map<String, Object> payload = new LinkedHashMap<>();
                payload.put("model", properties.crossModelName());
                payload.put("temperature", 0);
                payload.put("max_tokens", 900);
                payload.put("messages", List.of(
                        Map.of("role", "system", "content", JUDGE_SYSTEM_PROMPT_V2),
                        Map.of("role", "user", "content", userPrompt)));
                bodyJson = objectMapper.writeValueAsString(payload);
            }

            HttpRequest req = reqBuilder
                    .POST(HttpRequest.BodyPublishers.ofString(bodyJson, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() < 200 || res.statusCode() >= 300) {
                return CrossCheckResult.uncertain(adapterName(), "CROSS_HTTP_STATUS_" + res.statusCode(),
                        "2차 검증 모델 응답 오류(HTTP " + res.statusCode() + ")", elapsedMs(startNs));
            }
            return parseResponse(res.body(), isAnthropic, startNs);
        } catch (Exception e) {
            return CrossCheckResult.uncertain(adapterName(), "CROSS_ADAPTER_ERROR",
                    "2차 검증 모델 호출 실패: " + e.getMessage(), elapsedMs(startNs));
        }
    }

    CrossCheckResult parseResponse(String rawBody, boolean isAnthropic, long startNs) {
        JsonNode root = objectMapper.readTree(rawBody);
        String content;
        if (isAnthropic) {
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

        if (content == null || content.isBlank()) {
            return CrossCheckResult.uncertain(adapterName(), "CROSS_EMPTY_RESPONSE",
                    "2차 검증 모델 응답이 비어 있음", elapsedMs(startNs));
        }

        String jsonText = extractJsonObjectText(content);
        if (jsonText == null) {
            return CrossCheckResult.uncertain(adapterName(), "CROSS_UNPARSEABLE_JSON",
                    "2차 검증 모델 응답에서 JSON 객체를 찾지 못했습니다.", elapsedMs(startNs));
        }

        JsonNode verdict = objectMapper.readTree(jsonText);
        String status = verdict.path("status").asString("UNCERTAIN").toUpperCase(Locale.ROOT);
        String reason = verdict.path("reasonCode").asString(null);
        if ("NONE".equalsIgnoreCase(reason)) {
            reason = null;
        }
        String detail = verdict.path("detail").asString("외부 LLM 2차 심판 판정");
        return switch (status) {
            case "PASSED" -> CrossCheckResult.pass(adapterName(), detail, elapsedMs(startNs));
            case "FAILED" -> CrossCheckResult.fail(adapterName(),
                    reason == null || reason.isBlank() ? "CROSS_VERIFICATION_FAILED" : reason,
                    detail, elapsedMs(startNs));
            default -> CrossCheckResult.uncertain(adapterName(),
                    reason == null || reason.isBlank() ? "CROSS_UNCERTAIN" : reason,
                    detail, elapsedMs(startNs));
        };
    }

    static String extractJsonObjectText(String rawText) {
        if (rawText == null || rawText.isBlank()) {
            return null;
        }
        String cleaned = THINK_BLOCK.matcher(rawText).replaceAll("").trim();
        Matcher fence = CODE_FENCE.matcher(cleaned);
        if (fence.find()) {
            cleaned = fence.group(1).trim();
        }
        int start = cleaned.indexOf('{');
        int end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) {
            return cleaned.substring(start, end + 1);
        }
        return null;
    }

    private String resolveApiKey() throws IOException {
        if (properties.crossApiKey() != null && !properties.crossApiKey().isBlank()) {
            return properties.crossApiKey().trim();
        }
        if (properties.crossApiKeyFile() != null && !properties.crossApiKeyFile().isBlank()) {
            Path p = Path.of(properties.crossApiKeyFile().trim());
            if (Files.isRegularFile(p)) {
                List<String> lines = Files.readAllLines(p, StandardCharsets.UTF_8);
                for (String line : lines) {
                    if (line != null && !line.isBlank()) {
                        return line.trim();
                    }
                }
            }
        }
        return "";
    }

    private static String buildPrompt(ContentCandidate candidate, FactSource fact) {
        StringBuilder opts = new StringBuilder();
        if (candidate.options() != null) {
            for (int i = 0; i < candidate.options().size(); i++) {
                opts.append("  [").append(i).append("] ").append(candidate.options().get(i));
                if (candidate.answerIndex() != null && i == candidate.answerIndex()) {
                    opts.append("  <-- 제시된 정답(answerIndex)");
                }
                opts.append('\n');
            }
        }
        return """
                [공식 근거]
                - factId: %s
                - 출처: %s (%s)
                - 위험 주제(riskFlag): %s
                - 근거 원문: %s
                - 안전 행동 요지: %s
                - 위험·금지 행동 예시: %s

                [검수 대상 문항]
                - 질문: %s
                - 보기 목록:
                %s- answerIndex: %s
                - imageTag: %s
                """.formatted(
                fact.getFactId(),
                fact.getSourceOrg(),
                fact.getStandardCode(),
                fact.getRiskFlag(),
                fact.getFactText(),
                fact.getSafeActionHint() == null ? "없음" : fact.getSafeActionHint(),
                fact.getDangerActionHint() == null ? "없음" : fact.getDangerActionHint(),
                candidate.questionText(),
                opts.toString(),
                candidate.answerIndex(),
                candidate.imageTag());
    }

    private static int elapsedMs(long startNs) {
        return (int) Math.max(0, (System.nanoTime() - startNs) / 1_000_000L);
    }
}
