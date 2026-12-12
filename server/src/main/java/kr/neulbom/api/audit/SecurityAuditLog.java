package kr.neulbom.api.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 보안 감사 로그 한 줄. 원격 주소는 마스킹한 값만, User-Agent 는 255자까지만 저장합니다. */
@Entity
@Table(name = "security_audit_logs")
public class SecurityAuditLog {

    public static final String ROLE_TEACHER = "TEACHER";
    public static final String ROLE_STUDENT = "STUDENT";
    public static final String ROLE_ANONYMOUS = "ANONYMOUS";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "actor_role", nullable = false, length = 20)
    private String actorRole;

    @Column(name = "actor_id")
    private Long actorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 50)
    private AuditEventType eventType;

    @Column(name = "ip_masked", length = 64)
    private String ipMasked;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    @Column(length = 500)
    private String detail;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected SecurityAuditLog() {
    }

    public SecurityAuditLog(String actorRole, Long actorId, AuditEventType eventType, String ipMasked, String userAgent,
            String detail, Instant createdAt) {
        this.actorRole = actorRole;
        this.actorId = actorId;
        this.eventType = eventType;
        this.ipMasked = ipMasked;
        this.userAgent = userAgent;
        this.detail = detail == null ? null : (detail.length() <= 500 ? detail : detail.substring(0, 500));
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getActorRole() {
        return actorRole;
    }

    public Long getActorId() {
        return actorId;
    }

    public AuditEventType getEventType() {
        return eventType;
    }

    public String getIpMasked() {
        return ipMasked;
    }

    public String getUserAgent() {
        return userAgent;
    }

    public String getDetail() {
        return detail;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
