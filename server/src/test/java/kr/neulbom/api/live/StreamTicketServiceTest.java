package kr.neulbom.api.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.Set;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 일회용 스트림 티켓: 1회 소비, 30초 만료, 학급 불일치, 교사당 분당 발급 한도. 스프링 없이 시계를 움직여 확인합니다. */
class StreamTicketServiceTest {

    /** 시험에서 손으로 움직이는 시계. */
    static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-12-10T03:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @Test
    @DisplayName("티켓은 base64url 32바이트(43자)이고 매번 다르며, 한 번 소비하면 두 번째는 빈 값")
    void 한_번만_쓴다() {
        MutableClock clock = new MutableClock();
        StreamTicketService svc = new StreamTicketService(30, clock);
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 20; i++) {
            String t = svc.issue(1, "sid-a", 7);
            assertThat(t).hasSize(43).matches("[A-Za-z0-9_-]+");
            assertThat(seen.add(t)).isTrue();
        }
        String ticket = svc.issue(1, "sid-a", 7);
        var grant = svc.consume(ticket, 7);
        assertThat(grant).isPresent();
        assertThat(grant.get().teacherId()).isEqualTo(1);
        assertThat(grant.get().sid()).isEqualTo("sid-a");
        assertThat(grant.get().classroomId()).isEqualTo(7);
        assertThat(svc.consume(ticket, 7)).isEmpty();
    }

    @Test
    @DisplayName("30초가 지나면 만료되고, 29초까지는 쓸 수 있다")
    void 삼십초_만료() {
        MutableClock clock = new MutableClock();
        StreamTicketService svc = new StreamTicketService(30, clock);
        String early = svc.issue(1, null, 7);
        String late = svc.issue(1, null, 7);
        clock.advance(Duration.ofSeconds(29));
        assertThat(svc.consume(early, 7)).isPresent();
        clock.advance(Duration.ofSeconds(1));
        assertThat(svc.consume(late, 7)).isEmpty();
    }

    @Test
    @DisplayName("다른 학급에 쓰면 거절되고 그 티켓은 파기되어 원래 학급에서도 못 쓴다")
    void 학급_불일치() {
        StreamTicketService svc = new StreamTicketService(30, new MutableClock());
        String ticket = svc.issue(1, null, 7);
        assertThat(svc.consume(ticket, 8)).isEmpty();
        assertThat(svc.consume(ticket, 7)).isEmpty();
        assertThat(svc.pendingCount()).isZero();
    }

    @Test
    @DisplayName("없는·빈 티켓은 빈 값")
    void 없는_티켓() {
        StreamTicketService svc = new StreamTicketService(30, new MutableClock());
        assertThat(svc.consume(null, 1)).isEmpty();
        assertThat(svc.consume("", 1)).isEmpty();
        assertThat(svc.consume("  ", 1)).isEmpty();
        assertThat(svc.consume("nope", 1)).isEmpty();
    }

    @Test
    @DisplayName("교사당 분당 한도를 넘으면 429(RATE_LIMITED, Retry-After), 다른 교사는 영향 없고, 1분 뒤 다시 발급")
    void 발급_한도() {
        MutableClock clock = new MutableClock();
        StreamTicketService svc = new StreamTicketService(3, clock);
        for (int i = 0; i < 3; i++) {
            svc.issue(1, null, 7);
        }
        assertThatThrownBy(() -> svc.issue(1, null, 7)).isInstanceOfSatisfying(NeulbomException.class, e -> {
            assertThat(e.code()).isEqualTo(ErrorCode.RATE_LIMITED);
            assertThat(e.retryAfterSeconds()).isBetween(1L, 60L);
        });
        assertThat(svc.issue(2, null, 7)).isNotBlank();
        clock.advance(Duration.ofSeconds(61));
        assertThat(svc.issue(1, null, 7)).isNotBlank();
    }
}
