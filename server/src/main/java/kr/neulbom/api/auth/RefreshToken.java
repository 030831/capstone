package kr.neulbom.api.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 교사 Refresh 토큰 한 개(원문이 아니라 SHA-256 hex 만 저장). 같은 로그인(기기)에서 회전으로 이어진 토큰들은
 * 같은 familyId 를 가집니다. 회전하면 옛 행에 revokedAt·replacedByHash 를 찍고 새 행을 넣습니다.
 */
@Entity
@Table(name = "refresh_tokens")
public class RefreshToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "teacher_id", nullable = false)
    private Long teacherId;

    @Column(name = "family_id", nullable = false, length = 64)
    private String familyId;

    @Column(name = "token_hash", nullable = false, length = 64)
    private String tokenHash;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    @Column(name = "ip_masked", length = 64)
    private String ipMasked;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @Column(name = "replaced_by_hash", length = 64)
    private String replacedByHash;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "last_used_at", nullable = false)
    private Instant lastUsedAt;

    protected RefreshToken() {
    }

    public RefreshToken(Long teacherId, String familyId, String tokenHash, String userAgent, String ipMasked,
            Instant expiresAt, Instant now) {
        this.teacherId = teacherId;
        this.familyId = familyId;
        this.tokenHash = tokenHash;
        this.userAgent = userAgent;
        this.ipMasked = ipMasked;
        this.expiresAt = expiresAt;
        this.createdAt = now;
        this.lastUsedAt = now;
    }

    public boolean isRevoked() {
        return revokedAt != null;
    }

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }

    /** 회전: 이 토큰을 폐기하고 다음 토큰의 해시를 남깁니다(이 토큰이 다시 오면 재사용 = 탈취로 봄). */
    void rotatedTo(String nextHash, Instant now) {
        this.revokedAt = now;
        this.replacedByHash = nextHash;
        this.lastUsedAt = now;
    }

    public Long getId() {
        return id;
    }

    public Long getTeacherId() {
        return teacherId;
    }

    public String getFamilyId() {
        return familyId;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public String getUserAgent() {
        return userAgent;
    }

    public String getIpMasked() {
        return ipMasked;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getRevokedAt() {
        return revokedAt;
    }

    public String getReplacedByHash() {
        return replacedByHash;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getLastUsedAt() {
        return lastUsedAt;
    }
}
