package kr.neulbom.api.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 교사 토큰의 sid(= Refresh family)가 아직 살아 있는지(폐기되지 않고 만료되지 않은 Refresh 토큰이 하나 이상) 확인합니다.
 * <p>요청마다 DB 를 읽지 않도록 결과를 몇 초({@link #CACHE_TTL}) 메모리에 둡니다. family 를 폐기하는 코드는
 * {@link #invalidate} 를 불러 캐시를 지우므로(트랜잭션 안이면 커밋 직후에도 한 번 더) 폐기가 바로 반영됩니다.
 * 서버가 여러 대면 다른 서버의 캐시는 최대 CACHE_TTL 만큼 늦게 반영됩니다.
 */
@Component
public class SessionActivityChecker {

    static final Duration CACHE_TTL = Duration.ofSeconds(5);
    private static final int MAX_ENTRIES = 50_000;

    private record Entry(boolean active, Instant checkedAt) {
    }

    private final RefreshTokenRepository repository;
    private final Clock clock;
    private final Map<String, Entry> cache = new ConcurrentHashMap<>();

    @Autowired
    public SessionActivityChecker(RefreshTokenRepository repository) {
        this(repository, Clock.systemUTC());
    }

    SessionActivityChecker(RefreshTokenRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public boolean isActive(String familyId) {
        Instant now = clock.instant();
        Entry cached = cache.get(familyId);
        if (cached != null && cached.checkedAt().plus(CACHE_TTL).isAfter(now)) {
            return cached.active();
        }
        boolean active = repository.existsByFamilyIdAndRevokedAtIsNullAndExpiresAtAfter(familyId, now);
        if (cache.size() > MAX_ENTRIES) {
            cache.clear();
        }
        cache.put(familyId, new Entry(active, now));
        return active;
    }

    public void invalidate(String familyId) {
        cache.remove(familyId);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    cache.remove(familyId);
                }
            });
        }
    }

    public void invalidateAll(Collection<String> familyIds) {
        familyIds.forEach(this::invalidate);
    }
}
