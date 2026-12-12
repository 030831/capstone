package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import kr.neulbom.api.auth.LoginAttemptLimiterTest.MutableClock;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class SlidingWindowRateLimiterTest {

    @Test
    @DisplayName("창 안에서 한도까지 허용하고, 넘으면 가장 오래된 기록이 빠질 때까지 남은 초를 알려 준다")
    void 슬라이딩_윈도우() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-10T00:00:00Z"));
        SlidingWindowRateLimiter limiter = new SlidingWindowRateLimiter(3, Duration.ofMinutes(1), clock);

        assertThat(limiter.tryAcquire("t1").allowed()).isTrue();          // 0초
        clock.advance(Duration.ofSeconds(20));
        assertThat(limiter.tryAcquire("t1").allowed()).isTrue();          // 20초
        clock.advance(Duration.ofSeconds(20));
        assertThat(limiter.tryAcquire("t1").allowed()).isTrue();          // 40초
        SlidingWindowRateLimiter.Decision denied = limiter.tryAcquire("t1");
        assertThat(denied.allowed()).isFalse();
        assertThat(denied.retryAfterSeconds()).isEqualTo(20);             // 0초 기록이 60초에 빠짐
        assertThat(limiter.tryAcquire("t2").allowed()).isTrue();          // 다른 키는 영향 없음

        // 거부된 요청은 기록하지 않으므로 막힌 동안 두드려도 풀리는 시각이 늦춰지지 않는다
        clock.advance(Duration.ofSeconds(19));
        assertThat(limiter.tryAcquire("t1").retryAfterSeconds()).isEqualTo(1);
        clock.advance(Duration.ofSeconds(1));
        assertThat(limiter.tryAcquire("t1").allowed()).isTrue();          // 60초: 첫 기록이 창 밖
        assertThat(limiter.tryAcquire("t1").allowed()).isFalse();         // 20·40·60초 기록 3개
    }

    @Test
    @DisplayName("한도·창이 잘못되면 만들 수 없다")
    void 잘못된_설정() {
        MutableClock clock = new MutableClock(Instant.now());
        assertThatThrownBy(() -> new SlidingWindowRateLimiter(0, Duration.ofMinutes(1), clock))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new SlidingWindowRateLimiter(1, Duration.ZERO, clock))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("로그인 실패 제한에 걸리면 429 TOO_MANY_LOGIN_ATTEMPTS 와 남은 초(Retry-After)가 같이 나온다")
    void 로그인_실패_제한의_Retry_After() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-10T00:00:00Z"));
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        for (int i = 0; i < LoginAttemptLimiter.MAX_FAILURES; i++) {
            limiter.recordFailure("teacher|9.9.9.9");
        }
        clock.advance(Duration.ofMinutes(4));
        assertThatThrownBy(() -> limiter.checkAllowed("teacher|9.9.9.9"))
                .isInstanceOf(NeulbomException.class)
                .satisfies(e -> {
                    NeulbomException ne = (NeulbomException) e;
                    assertThat(ne.code()).isEqualTo(ErrorCode.TOO_MANY_LOGIN_ATTEMPTS);
                    assertThat(ne.retryAfterSeconds()).isEqualTo(360L);
                    assertThat(ne.getMessage()).contains("6분 뒤");
                });
    }
}
