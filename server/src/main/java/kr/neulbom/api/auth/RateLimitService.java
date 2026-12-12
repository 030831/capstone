package kr.neulbom.api.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import kr.neulbom.api.audit.AuditEventType;
import kr.neulbom.api.audit.SecurityAuditService;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * 엔드포인트별 속도 제한. 한도는 {@link RateLimitProperties}(neulbom.rate-limit.*)에서 읽습니다.
 * 넘으면 429 RATE_LIMITED + Retry-After 를 던지고 RATE_LIMITED 감사 로그를 남깁니다
 * (같은 키는 1분에 한 번만 기록해서, 계속 두드리는 요청이 감사 로그를 채우지 못하게 합니다).
 */
@Service
public class RateLimitService {

    public enum Bucket {
        SIGNUP, DEMO_LOGIN, PIPELINE_GENERATE, PIPELINE_FAULT_INJECT
    }

    private static final Duration AUDIT_COOLDOWN = Duration.ofMinutes(1);

    private final Map<Bucket, SlidingWindowRateLimiter> limiters;
    private final SecurityAuditService audit;
    private final Clock clock;
    private final Map<String, Instant> lastAudited = new ConcurrentHashMap<>();

    @Autowired
    public RateLimitService(RateLimitProperties props, SecurityAuditService audit) {
        this(props, audit, Clock.systemUTC());
    }

    RateLimitService(RateLimitProperties props, SecurityAuditService audit, Clock clock) {
        this.audit = audit;
        this.clock = clock;
        this.limiters = Map.of(
                Bucket.SIGNUP, limiter(props.signup(), clock),
                Bucket.DEMO_LOGIN, limiter(props.demoLogin(), clock),
                Bucket.PIPELINE_GENERATE, limiter(props.pipeline(), clock),
                Bucket.PIPELINE_FAULT_INJECT, limiter(props.pipeline(), clock));
    }

    private static SlidingWindowRateLimiter limiter(RateLimitProperties.Limit limit, Clock clock) {
        return new SlidingWindowRateLimiter(limit.maxRequests(), limit.window(), clock);
    }

    /**
     * 한 번 셉니다. 한도를 넘었으면 429 예외.
     *
     * @param key        원격 주소(가입·시연) 또는 교사 id(파이프라인)
     * @param actorRole  감사 로그의 행위자 역할
     * @param actorId    감사 로그의 행위자 id(모르면 null)
     */
    public void check(Bucket bucket, String key, String actorRole, Long actorId) {
        SlidingWindowRateLimiter.Decision decision = limiters.get(bucket).tryAcquire(bucket.name() + "|" + key);
        if (decision.allowed()) {
            return;
        }
        auditOnce(bucket.name() + "|" + key, actorRole, actorId, "bucket=" + bucket.name());
        throw tooMany(decision.retryAfterSeconds());
    }

    /** 다른 제한기(로그인 실패 제한)가 막았을 때도 같은 규칙으로 감사 로그를 남깁니다. */
    public void auditOnce(String key, String actorRole, Long actorId, String detail) {
        Instant now = clock.instant();
        Instant prev = lastAudited.get(key);
        if (prev != null && prev.plus(AUDIT_COOLDOWN).isAfter(now)) {
            return;
        }
        lastAudited.put(key, now);
        if (lastAudited.size() > 10_000) {
            lastAudited.values().removeIf(t -> t.plus(AUDIT_COOLDOWN).isBefore(now));
        }
        audit.record(actorRole, actorId, AuditEventType.RATE_LIMITED, detail);
    }

    public static NeulbomException tooMany(long retryAfterSeconds) {
        long s = Math.max(1, retryAfterSeconds);
        return new NeulbomException(ErrorCode.RATE_LIMITED, "요청이 너무 많습니다. " + s + "초 뒤에 다시 시도해 주세요.", s);
    }
}
