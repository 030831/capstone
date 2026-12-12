package kr.neulbom.api.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import org.springframework.stereotype.Component;

/**
 * 메모리에 기록하는 간단한 로그인 시도 제한. 같은 키에서 10분 안에 10번 실패하면 그 10분이 끝날 때까지 막습니다.
 * <p>키는 "teacher|원격주소" 또는 "student|원격주소" 입니다. 원격 주소는 request.getRemoteAddr() 만 쓰고
 * X-Forwarded-For 헤더는 쓰지 않습니다(헤더는 요청하는 쪽이 마음대로 바꿀 수 있기 때문).
 * <p>로그인에 성공해도 실패 횟수를 지우지 않습니다. 자기 PIN 으로 성공하는 것을 섞어 가며 다른 학생의 PIN 을
 * 계속 시도하는 일을 막기 위해서입니다.
 * <p>서버를 여러 대 띄우거나 다시 시작하면 기록이 나뉘거나 사라집니다(졸업작품 범위에서는 서버 1대).
 */
@Component
public class LoginAttemptLimiter {

    static final int MAX_FAILURES = 10;
    static final Duration WINDOW = Duration.ofMinutes(10);

    /** 실패 기록: 첫 실패 시각과 그 뒤 실패 횟수. */
    private record Failures(Instant firstAt, int count) {
    }

    private final Map<String, Failures> failures = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttemptLimiter() {
        this(Clock.systemUTC());
    }

    LoginAttemptLimiter(Clock clock) {
        this.clock = clock;
    }

    /** 이미 너무 많이 실패한 키면 429 예외(Retry-After = 막힘이 풀릴 때까지 남은 초)를 던집니다. 로그인 검사 전에 부릅니다. */
    public void checkAllowed(String key) {
        Failures f = failures.get(key);
        if (f != null && !isExpired(f) && f.count() >= MAX_FAILURES) {
            throw tooMany(f);
        }
    }

    /**
     * 시도 하나를 비밀번호·PIN 비교 <b>전에</b> 실패로 미리 셉니다. 검사와 증가를 한 번에(원자적으로) 하므로,
     * 같은 주소에서 동시에 보낸 요청이 모두 검사를 통과한 뒤 비교하는 일(한도 우회)이 생기지 않습니다.
     * 이미 한도면 {@link #checkAllowed} 와 같은 429 예외. 로그인에 성공하면 {@link #release} 로 이 한 번을 되돌립니다.
     */
    public void acquire(String key) {
        failures.compute(key, (k, f) -> {
            if (f == null || isExpired(f)) {
                return new Failures(clock.instant(), 1);
            }
            if (f.count() >= MAX_FAILURES) {
                throw tooMany(f);
            }
            return new Failures(f.firstAt(), f.count() + 1);
        });
        if (failures.size() > 10_000) {
            failures.values().removeIf(this::isExpired);
        }
    }

    /** {@link #acquire} 로 미리 센 시도가 성공했을 때 그 한 번만 되돌립니다(앞선 실패 기록은 그대로). */
    public void release(String key) {
        failures.computeIfPresent(key, (k, f) -> f.count() <= 1 ? null : new Failures(f.firstAt(), f.count() - 1));
    }

    private NeulbomException tooMany(Failures f) {
        long millis = Duration.between(clock.instant(), f.firstAt().plus(WINDOW)).toMillis();
        long seconds = Math.max(1, (millis + 999) / 1000);
        String wait = seconds >= 60 ? ((seconds + 59) / 60) + "분" : seconds + "초";
        return new NeulbomException(ErrorCode.TOO_MANY_LOGIN_ATTEMPTS,
                "로그인 시도가 너무 많습니다. " + wait + " 뒤에 다시 해 주세요.", seconds);
    }

    public void recordFailure(String key) {
        failures.compute(key, (k, f) -> (f == null || isExpired(f))
                ? new Failures(clock.instant(), 1)
                : new Failures(f.firstAt(), f.count() + 1));
        // 오래된 기록이 쌓이지 않도록 가끔 정리합니다.
        if (failures.size() > 10_000) {
            failures.values().removeIf(this::isExpired);
        }
    }

    private boolean isExpired(Failures f) {
        return f.firstAt().plus(WINDOW).isBefore(clock.instant());
    }
}
