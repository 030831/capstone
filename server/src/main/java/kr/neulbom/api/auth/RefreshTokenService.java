package kr.neulbom.api.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사 Refresh 토큰 발급·회전·폐기.
 * <ul>
 *   <li>원문은 32바이트 난수(base64url)이고 DB 에는 SHA-256 hex 만 둡니다.</li>
 *   <li>로그인 한 번 = family 하나. 회전하면 같은 family 안에서 옛 행을 폐기하고 새 행을 넣습니다.</li>
 *   <li>이미 회전으로 폐기된 토큰이 다시 오면 탈취(재사용)로 보고 그 family 전체를 폐기합니다.</li>
 * </ul>
 * 시각은 서버의 Clock 빈이 아니라 실제 시계(UTC)를 씁니다. 토큰 만료는 JWT 만료(Instant.now())와 같은 시계여야
 * 하기 때문입니다(테스트가 Clock 빈을 과거로 고정해도 로그인 세션이 어긋나지 않음).
 */
@Service
public class RefreshTokenService {

    /** 회전 결과. 예외 대신 값으로 돌려줘서, 탈취 감지 때 family 폐기가 롤백되지 않고 커밋되게 합니다. */
    public sealed interface Rotation permits Rotated, Reused, Invalid {
    }

    public record Rotated(long teacherId, String familyId, String rawToken) implements Rotation {
    }

    public record Reused(long teacherId, String familyId) implements Rotation {
    }

    public record Invalid(String reason) implements Rotation {
    }

    public record Issued(String familyId, String rawToken) {
    }

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 32;

    private final RefreshTokenRepository repository;
    private final SessionActivityChecker activityChecker;
    private final AuthProperties props;
    private final Clock clock;

    @Autowired
    public RefreshTokenService(RefreshTokenRepository repository, SessionActivityChecker activityChecker,
            AuthProperties props) {
        this(repository, activityChecker, props, Clock.systemUTC());
    }

    RefreshTokenService(RefreshTokenRepository repository, SessionActivityChecker activityChecker, AuthProperties props,
            Clock clock) {
        this.repository = repository;
        this.activityChecker = activityChecker;
        this.props = props;
        this.clock = clock;
    }

    public Duration ttl() {
        return props.refreshTokenTtl();
    }

    /** 새 로그인(기기) = 새 family. */
    @Transactional
    public Issued issueNewFamily(long teacherId, ClientInfo client) {
        Instant now = clock.instant();
        String familyId = UUID.randomUUID().toString();
        String raw = newRawToken();
        repository.save(new RefreshToken(teacherId, familyId, sha256Hex(raw), client.userAgent(), client.ipMasked(),
                now.plus(props.refreshTokenTtl()), now));
        return new Issued(familyId, raw);
    }

    /**
     * 쿠키의 토큰을 회전합니다. 결과:
     * Rotated(정상) / Reused(회전으로 이미 폐기된 토큰이 또 옴 → family 전체 폐기, 커밋됨) / Invalid(없음·만료·로그아웃됨).
     */
    @Transactional
    public Rotation rotate(String rawToken, ClientInfo client) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 200) {
            return new Invalid("쿠키 없음");
        }
        Instant now = clock.instant();
        Optional<RefreshToken> found = repository.findByTokenHashForUpdate(sha256Hex(rawToken));
        if (found.isEmpty()) {
            return new Invalid("모르는 토큰");
        }
        RefreshToken token = found.get();
        if (token.isRevoked()) {
            // 로그아웃·원격 로그아웃 등으로 이미 끝난 family 도 남은 행이 없도록 한 번 더 폐기합니다.
            revokeFamilyInternal(token.getFamilyId(), now);
            if (token.getReplacedByHash() != null) {
                return new Reused(token.getTeacherId(), token.getFamilyId());
            }
            return new Invalid("폐기된 토큰");
        }
        if (token.isExpired(now)) {
            return new Invalid("만료된 토큰");
        }
        String nextRaw = newRawToken();
        String nextHash = sha256Hex(nextRaw);
        token.rotatedTo(nextHash, now);
        repository.save(new RefreshToken(token.getTeacherId(), token.getFamilyId(), nextHash,
                client.userAgent() != null ? client.userAgent() : token.getUserAgent(),
                client.ipMasked() != null ? client.ipMasked() : token.getIpMasked(),
                now.plus(props.refreshTokenTtl()), now));
        return new Rotated(token.getTeacherId(), token.getFamilyId(), nextRaw);
    }

    /** 쿠키 토큰이 속한 family(그 기기)를 폐기합니다. 토큰을 모르면 빈 값. */
    @Transactional
    public Optional<RefreshToken> revokeFamilyOf(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 200) {
            return Optional.empty();
        }
        Optional<RefreshToken> token = repository.findByTokenHash(sha256Hex(rawToken));
        token.ifPresent(t -> revokeFamilyInternal(t.getFamilyId(), clock.instant()));
        return token;
    }

    /** 교사의 모든 기기를 폐기합니다. 폐기한 살아 있던 family 수를 돌려줍니다. */
    @Transactional
    public int revokeAll(long teacherId) {
        return revokeAllExcept(teacherId, null);
    }

    /** keepFamilyId(지금 기기)를 뺀 나머지 기기를 폐기합니다. 폐기한 살아 있던 family 수. */
    @Transactional
    public int revokeAllExcept(long teacherId, String keepFamilyId) {
        Instant now = clock.instant();
        long liveFamilies = repository.findByTeacherIdAndRevokedAtIsNullAndExpiresAtAfter(teacherId, now).stream()
                .map(RefreshToken::getFamilyId)
                .filter(f -> !f.equals(keepFamilyId))
                .distinct()
                .count();
        for (String familyId : repository.findUnrevokedFamilies(teacherId)) {
            if (!familyId.equals(keepFamilyId)) {
                revokeFamilyInternal(familyId, now);
            }
        }
        return (int) liveFamilies;
    }

    /** 세션 목록에서 고른 기기(행 id)를 폐기합니다. 다른 교사의 것이거나 없으면 빈 값. */
    @Transactional
    public Optional<RefreshToken> revokeSession(long teacherId, long tokenId) {
        Optional<RefreshToken> token = repository.findByIdAndTeacherId(tokenId, teacherId);
        token.ifPresent(t -> revokeFamilyInternal(t.getFamilyId(), clock.instant()));
        return token;
    }

    /** 살아 있는 기기 목록: family 마다 가장 최근 활성 토큰 한 줄, 최근 사용 순. */
    @Transactional(readOnly = true)
    public List<RefreshToken> activeSessions(long teacherId) {
        Map<String, RefreshToken> latestByFamily = new LinkedHashMap<>();
        for (RefreshToken t : repository.findByTeacherIdAndRevokedAtIsNullAndExpiresAtAfter(teacherId, clock.instant())) {
            latestByFamily.merge(t.getFamilyId(), t, (a, b) -> a.getId() >= b.getId() ? a : b);
        }
        List<RefreshToken> list = new ArrayList<>(latestByFamily.values());
        list.sort(Comparator.comparing(RefreshToken::getLastUsedAt).reversed().thenComparing(RefreshToken::getId,
                Comparator.reverseOrder()));
        return list;
    }

    /** 만료되었거나 폐기된 지 retention 이 지난 행을 지웁니다. 지운 행 수. */
    @Transactional
    public int purgeOlderThan(Duration retention) {
        return repository.deleteExpiredOrRevokedBefore(clock.instant().minus(retention));
    }

    private void revokeFamilyInternal(String familyId, Instant now) {
        repository.revokeFamily(familyId, now);
        activityChecker.invalidate(familyId);
    }

    static String newRawToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 을 쓸 수 없습니다.", e);
        }
    }
}
