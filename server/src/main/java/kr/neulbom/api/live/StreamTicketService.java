package kr.neulbom.api.live;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import kr.neulbom.api.auth.RateLimitService;
import kr.neulbom.api.auth.SlidingWindowRateLimiter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * 실시간 스트림 연결용 일회용 티켓(메모리). EventSource 는 Authorization 헤더를 못 보내므로, 교사 JWT 로 티켓을 받고
 * 그 티켓으로 스트림을 엽니다. 티켓은 30초 안에 한 번만 쓸 수 있고(소비하면 바로 파기), 학급이 다르면 쓸 수 없습니다.
 * 교사마다 분당 발급 한도가 있습니다. 서버를 여러 대 띄우면 티켓·한도가 나뉩니다(서버 1대 기준).
 */
@Service
public class StreamTicketService {

    public static final long TTL_SECONDS = 30;
    private static final int MAX_PENDING = 20_000;

    /** 티켓이 가리키는 연결 권한. sid 는 교사 토큰의 Refresh family(없을 수 있음). */
    public record Grant(long teacherId, String sid, long classroomId, Instant expiresAt) {
    }

    private final Clock clock;
    private final SlidingWindowRateLimiter limiter;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Grant> tickets = new ConcurrentHashMap<>();

    @Autowired
    public StreamTicketService(LiveProperties props, Clock clock) {
        this(props.ticketLimitPerMinute(), clock);
    }

    public StreamTicketService(int limitPerMinute, Clock clock) {
        this.clock = clock;
        this.limiter = new SlidingWindowRateLimiter(limitPerMinute, Duration.ofMinutes(1), clock);
    }

    /** 티켓을 발급합니다. 한도를 넘으면 429. */
    public String issue(long teacherId, String sid, long classroomId) {
        SlidingWindowRateLimiter.Decision decision = limiter.tryAcquire("t" + teacherId);
        if (!decision.allowed()) {
            throw RateLimitService.tooMany(decision.retryAfterSeconds());
        }
        Instant now = clock.instant();
        if (tickets.size() > MAX_PENDING) {
            purgeExpired(now);
        }
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String ticket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tickets.put(ticket, new Grant(teacherId, sid, classroomId, now.plusSeconds(TTL_SECONDS)));
        return ticket;
    }

    /**
     * 티켓을 소비합니다. 맞든 틀리든 이 티켓은 이 호출로 파기됩니다(재사용 불가).
     * 없음·만료·이미 씀·학급 불일치면 빈 값.
     */
    public Optional<Grant> consume(String ticket, long classroomId) {
        if (ticket == null || ticket.isBlank()) {
            return Optional.empty();
        }
        Grant grant = tickets.remove(ticket);
        if (grant == null) {
            return Optional.empty();
        }
        if (!grant.expiresAt().isAfter(clock.instant()) || grant.classroomId() != classroomId) {
            return Optional.empty();
        }
        return Optional.of(grant);
    }

    /** 아직 쓰지 않은 티켓 수(시험·점검용). */
    public int pendingCount() {
        return tickets.size();
    }

    /** 만료된 티켓을 치웁니다(1분마다). */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    void purgeExpired() {
        purgeExpired(clock.instant());
    }

    private void purgeExpired(Instant now) {
        tickets.values().removeIf(g -> !g.expiresAt().isAfter(now));
    }
}
