package kr.neulbom.api.common;

/** 서비스에서 던지는 예외. {@link GlobalExceptionHandler} 가 RFC 9457 ProblemDetail 응답으로 바꿉니다. */
public class NeulbomException extends RuntimeException {

    private final ErrorCode code;
    /** 429 응답이면 다시 시도할 수 있을 때까지 남은 초(Retry-After 헤더). 아니면 null. */
    private final Long retryAfterSeconds;
    /** ProblemDetail 에 덧붙일 속성(예: 422 의 ruleReasonCode). 없으면 빈 맵. */
    private final java.util.Map<String, Object> properties;

    public NeulbomException(ErrorCode code) {
        super(code.defaultMessage());
        this.code = code;
        this.retryAfterSeconds = null;
        this.properties = java.util.Map.of();
    }

    /** 오류 종류는 그대로 두고, 이 경우에 맞춘 안내 문장을 직접 정할 때(예: 어디를 어떻게 고치면 되는지). */
    public NeulbomException(ErrorCode code, String message) {
        super(message);
        this.code = code;
        this.retryAfterSeconds = null;
        this.properties = java.util.Map.of();
    }

    /** 안내 문장과 함께 ProblemDetail 에 덧붙일 속성을 줍니다(null 값은 빼고 넣습니다). */
    public NeulbomException(ErrorCode code, String message, java.util.Map<String, Object> properties) {
        super(message);
        this.code = code;
        this.retryAfterSeconds = null;
        java.util.Map<String, Object> copy = new java.util.LinkedHashMap<>();
        if (properties != null) {
            properties.forEach((k, v) -> {
                if (k != null && v != null) {
                    copy.put(k, v);
                }
            });
        }
        this.properties = java.util.Collections.unmodifiableMap(copy);
    }

    /** 속도 제한(429): 안내 문장과 Retry-After 초. */
    public NeulbomException(ErrorCode code, String message, long retryAfterSeconds) {
        super(message);
        this.code = code;
        this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
        this.properties = java.util.Map.of();
    }

    public ErrorCode code() {
        return code;
    }

    public java.util.Map<String, Object> properties() {
        return properties;
    }

    public Long retryAfterSeconds() {
        return retryAfterSeconds;
    }
}
