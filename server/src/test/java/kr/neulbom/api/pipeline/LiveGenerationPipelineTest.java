package kr.neulbom.api.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * [실연동 · 잠금] 실제 유료 LLM 을 부르는 테스트입니다. {@code NEULBOM_LIVE_LLM_TEST=true} 일 때만 실행되며
 * 기본 {@code ./gradlew test} 에서는 건너뜁니다(클래스 전체가 잠겨 있어 이 테스트용 Spring 컨텍스트도 만들지 않습니다).
 * 생성 anthropic claude-haiku-4-5-20251001 + 심판 anthropic claude-sonnet-4-6 으로
 * {@code POST /api/teacher/pipeline/generate} 를 딱 1번(maxRetries=1) 호출합니다.
 * 키 파일 경로는 환경변수 NEULBOM_LIVE_KEY_FILE(기본 /Users/hyunjunkim/Downloads/claude_api.md) 이며,
 * 서버 어댑터만 그 파일을 읽습니다. 이 테스트는 키·응답 원문을 출력하지 않습니다.
 */
@EnabledIfEnvironmentVariable(named = "NEULBOM_LIVE_LLM_TEST", matches = "true")
class LiveGenerationPipelineTest extends IntegrationTestSupport {

    private final List<Long> runIds = new ArrayList<>();

    @DynamicPropertySource
    static void liveAdapters(DynamicPropertyRegistry registry) {
        String keyFile = System.getenv().getOrDefault("NEULBOM_LIVE_KEY_FILE", "/Users/hyunjunkim/Downloads/claude_api.md");
        registry.add("neulbom.pipeline.gen-adapter", () -> "http");
        registry.add("neulbom.pipeline.gen-provider", () -> "anthropic");
        registry.add("neulbom.pipeline.gen-model-name", () -> "claude-haiku-4-5-20251001");
        registry.add("neulbom.pipeline.gen-api-key-file", () -> keyFile);
        registry.add("neulbom.pipeline.cross-adapter", () -> "http");
        registry.add("neulbom.pipeline.cross-provider", () -> "anthropic");
        registry.add("neulbom.pipeline.cross-model-name", () -> "claude-sonnet-4-6");
        registry.add("neulbom.pipeline.cross-api-key-file", () -> keyFile);
    }

    @AfterEach
    void cleanUp() {
        PipelineTestCleanup.deleteRuns(jdbc, runIds);
    }

    @Test
    @DisplayName("[실측 연동] 생성 haiku-4-5 + 심판 sonnet-4-6 으로 generate 1회: 결과·시도 수·시도별 ms·어댑터 이름만 한 줄 출력")
    void 실제_LLM_생성_파이프라인_1회() throws Exception {
        String teacher = teacherToken();
        JsonNode run = json(postJson("/api/teacher/pipeline/generate", teacher,
                Map.of("factId", "SAFE-QUAKE-01", "taskType", "SAFE_ACTION", "maxRetries", 1)).andExpect(status().isOk()));
        runIds.add(run.get("id").asLong());

        StringBuilder perAttempt = new StringBuilder();
        for (JsonNode a : run.get("attempts")) {
            perAttempt.append(String.format(" [#%d gen=%dms rule=%dms cross=%dms %s]",
                    a.get("attemptNo").asInt(), a.get("generationDurationMs").asInt(), a.get("ruleDurationMs").asInt(),
                    a.get("crossDurationMs").asInt(), a.get("attemptAction").asString()));
        }
        System.out.printf("[LIVE_GENERATE] finalAction=%s attempts=%d totalMs=%d generator=%s cross=%s%s%n",
                run.get("finalAction").asString(), run.get("totalAttempts").asInt(), run.get("totalDurationMs").asInt(),
                run.get("generatorAdapter").asString(), run.get("crossAdapter").asString(), perAttempt);

        assertThat(run.get("generatorAdapter").asString()).isEqualTo("http-anthropic:claude-haiku-4-5-20251001");
        assertThat(run.get("crossAdapter").asString()).isEqualTo("http-anthropic:claude-sonnet-4-6");
        assertThat(run.get("totalAttempts").asInt()).isBetween(1, 2);
    }
}
