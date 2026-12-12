package kr.neulbom.api.pipeline;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/**
 * 다단계 검증 파이프라인 설정({@code neulbom.pipeline.*}).
 * 생성기(gen-*)와 2차 심판(cross-*)은 서로 독립된 설정입니다(자기 채점 방지).
 *
 * @param maxRetries       불합격 시 자동 재생성 최대 횟수(기본 2회)
 * @param crossAdapter     2차 교차검증 어댑터({@code deterministic} | {@code http})
 * @param crossProvider    HTTP 어댑터 프로바이더({@code openai-compat} | {@code anthropic})
 * @param crossEndpointUrl 외부/로컬 LLM 엔드포인트 URL
 * @param crossModelName   2차 교차검증 모델명(예: qwen3:8b, claude-sonnet-4-6)
 * @param crossTimeoutMs   외부/로컬 LLM 호출 타임아웃(ms)
 * @param crossApiKey      외부 LLM API 키(선택, 로그 출력 금지)
 * @param crossApiKeyFile  외부 LLM API 키 파일 경로(선택, 로그 출력 금지)
 * @param genAdapter       문항 생성 어댑터({@code deterministic} | {@code http})
 * @param genProvider      생성 HTTP 어댑터 프로바이더({@code openai-compat} | {@code anthropic})
 * @param genEndpointUrl   생성 LLM 엔드포인트 URL(비우면 프로바이더별 기본값)
 * @param genModelName     생성 모델명(비우면 anthropic=claude-haiku-4-5-20251001, openai-compat=qwen3:8b)
 * @param genTimeoutMs     생성 LLM 호출 타임아웃(ms, 기본 60000)
 * @param genApiKey        생성 LLM API 키(선택, 로그·응답에 절대 노출 금지)
 * @param genApiKeyFile    생성 LLM API 키 파일 경로(첫 비어 있지 않은 줄을 키로 씀, 선택)
 */
@ConfigurationProperties(prefix = "neulbom.pipeline")
public record PipelineProperties(
        int maxRetries,
        String crossAdapter,
        String crossProvider,
        String crossEndpointUrl,
        String crossModelName,
        int crossTimeoutMs,
        String crossApiKey,
        String crossApiKeyFile,
        String genAdapter,
        String genProvider,
        String genEndpointUrl,
        String genModelName,
        int genTimeoutMs,
        String genApiKey,
        String genApiKeyFile) {

    @ConstructorBinding
    public PipelineProperties {
        if (maxRetries < 0) {
            maxRetries = 2;
        }
        if (crossAdapter == null || crossAdapter.isBlank()) {
            crossAdapter = "deterministic";
        }
        if (crossProvider == null || crossProvider.isBlank()) {
            crossProvider = "openai-compat";
        }
        if (crossEndpointUrl == null || crossEndpointUrl.isBlank()) {
            crossEndpointUrl = "anthropic".equalsIgnoreCase(crossProvider)
                    ? "https://api.anthropic.com/v1/messages"
                    : "http://127.0.0.1:11434/v1/chat/completions";
        }
        if (crossModelName == null || crossModelName.isBlank()) {
            crossModelName = "anthropic".equalsIgnoreCase(crossProvider)
                    ? "claude-sonnet-4-6"
                    : "qwen3:8b";
        }
        if (crossTimeoutMs <= 0) {
            crossTimeoutMs = 30000;
        }
        if (crossApiKey == null) {
            crossApiKey = "";
        }
        if (crossApiKeyFile == null) {
            crossApiKeyFile = "";
        }
        if (genAdapter == null || genAdapter.isBlank()) {
            genAdapter = "deterministic";
        }
        if (genProvider == null || genProvider.isBlank()) {
            genProvider = "openai-compat";
        }
        if (genEndpointUrl == null || genEndpointUrl.isBlank()) {
            genEndpointUrl = "anthropic".equalsIgnoreCase(genProvider)
                    ? "https://api.anthropic.com/v1/messages"
                    : "http://127.0.0.1:11434/v1/chat/completions";
        }
        if (genModelName == null || genModelName.isBlank()) {
            genModelName = "anthropic".equalsIgnoreCase(genProvider)
                    ? "claude-haiku-4-5-20251001"
                    : "qwen3:8b";
        }
        if (genTimeoutMs <= 0) {
            genTimeoutMs = 60000;
        }
        if (genApiKey == null) {
            genApiKey = "";
        }
        if (genApiKeyFile == null) {
            genApiKeyFile = "";
        }
    }

    /** 2차 심판 설정만 지정하는 생성자(생성기는 기본값 deterministic). 기존 코드·테스트 호환용입니다. */
    public PipelineProperties(int maxRetries, String crossAdapter, String crossProvider, String crossEndpointUrl,
            String crossModelName, int crossTimeoutMs, String crossApiKey, String crossApiKeyFile) {
        this(maxRetries, crossAdapter, crossProvider, crossEndpointUrl, crossModelName, crossTimeoutMs, crossApiKey,
                crossApiKeyFile, null, null, null, null, 0, null, null);
    }

    /** 생성기 설정을 바꾼 사본을 돌려줍니다(테스트·실연동용). */
    public PipelineProperties withGenerator(String genAdapter, String genProvider, String genEndpointUrl,
            String genModelName, int genTimeoutMs, String genApiKey, String genApiKeyFile) {
        return new PipelineProperties(maxRetries, crossAdapter, crossProvider, crossEndpointUrl, crossModelName,
                crossTimeoutMs, crossApiKey, crossApiKeyFile, genAdapter, genProvider, genEndpointUrl, genModelName,
                genTimeoutMs, genApiKey, genApiKeyFile);
    }
}
