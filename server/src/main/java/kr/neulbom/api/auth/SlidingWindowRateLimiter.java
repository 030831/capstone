package kr.neulbom.api.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 메모리에 기록하는 슬라이딩 윈도우 속도 제한기. 키마다 "최근 window 안의 허용된 요청 시각"을 들고 있다가,
 * 그 수가 maxRequests 에 이르면 가장 오래된 기록이 창 밖으로 나갈 때까지 거부합니다.
 * <p>거부된 요청은 기록하지 않습니다(막힌 동안 계속 두드려도 풀리는 시각이 늦춰지지 않음).
 * 서버를 여러 대 띄우거나 다시 시작하면 기록이 나뉘거나 사라집니다(졸업작품 범위는 서버 1대).
 */
public class SlidingWindowRateLimiter {

    /** 판정 결과. 거부면 retryAfterSeconds 초 뒤에 다시 시도할 수 있습니다. */
    public record Decision(boolean allowed, long retryAfterSeconds) {

        static final Decision ALLOW = new Decision(true, 0);
    }

    private static final int CLEANUP_THRESHOLD = 10_000;

    private final int maxRequests;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Deque<Instant>> hits = new ConcurrentHashMap<>();

    public SlidingWindowRateLimiter(int maxRequests, Duration window, Clock clock) {
        if (maxRequests < 1 || window == null || window.isZero() || window.isNegative()) {
            throw new IllegalArgumentException("maxRequests 는 1 이상, window 는 0보다 커야 합니다.");
        }
        this.maxRequests = maxRequests;
        this.window = window;
        this.clock = clock;
    }

    /** 요청 하나를 허용하면 기록하고 ALLOW, 한도를 넘었으면 기록하지 않고 거부(남은 초). */
    public Decision tryAcquire(String key) {
        Instant now = clock.instant();
        Deque<Instant> deque = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        Decision decision;
        synchronized (deque) {
            evictOld(deque, now);
            if (deque.size() >= maxRequests) {
                Instant oldest = deque.peekFirst();
                long millis = Duration.between(now, oldest.plus(window)).toMillis();
                decision = new Decision(false, Math.max(1, (millis + 999) / 1000));
            } else {
                deque.addLast(now);
                decision = Decision.ALLOW;
            }
        }
        if (hits.size() > CLEANUP_THRESHOLD) {
            cleanup(now);
        }
        return decision;
    }

    public int maxRequests() {
        return maxRequests;
    }

    public Duration window() {
        return window;
    }

    private void evictOld(Deque<Instant> deque, Instant now) {
        Instant cutoff = now.minus(window);
        while (!deque.isEmpty() && !deque.peekFirst().isAfter(cutoff)) {
            deque.pollFirst();
        }
    }

    private void cleanup(Instant now) {
        hits.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                evictOld(e.getValue(), now);
                return e.getValue().isEmpty();
            }
        });
    }
}
