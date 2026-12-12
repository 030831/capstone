package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import kr.neulbom.api.common.NeulbomException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class LoginAttemptLimiterTest {

    @Test
    @DisplayName("같은 주소에서 10번 실패하면 막히고, 10분이 지나면 다시 시도할 수 있다. 다른 주소는 영향이 없다")
    void 열_번_실패하면_막힌다() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-08T00:00:00Z"));
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

        for (int i = 0; i < LoginAttemptLimiter.MAX_FAILURES; i++) {
            limiter.checkAllowed("student|1.1.1.1");
            limiter.recordFailure("student|1.1.1.1");
        }

        assertThatThrownBy(() -> limiter.checkAllowed("student|1.1.1.1")).isInstanceOf(NeulbomException.class);
        assertThatCode(() -> limiter.checkAllowed("student|2.2.2.2")).doesNotThrowAnyException();

        clock.advance(LoginAttemptLimiter.WINDOW.plusSeconds(1));
        assertThatCode(() -> limiter.checkAllowed("student|1.1.1.1")).doesNotThrowAnyException();
    }

    /** 테스트에서 시간을 앞으로 돌릴 수 있는 시계. */
    static final class MutableClock extends Clock {

        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }
    }
}
