package kr.neulbom.api.audit;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import kr.neulbom.api.auth.ClientInfo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 보안 감사 로그를 남깁니다. 원격 주소·User-Agent 는 지금 처리 중인 HTTP 요청에서 읽어 마스킹·자르기 합니다.
 * <ul>
 *   <li>{@link #record}: 별도 트랜잭션(REQUIRES_NEW)으로 바로 저장합니다. 로그인 실패·탈취 감지처럼 뒤이어 예외를
 *       던지는 경우에도 기록이 남습니다. 저장에 실패해도 본래 요청은 막지 않고 서버 로그에만 남깁니다.</li>
 *   <li>{@link #recordInCurrentTransaction}: 지금 트랜잭션에 함께 저장합니다(승인처럼 본 작업이 취소되면 기록도 취소).</li>
 * </ul>
 */
@Service
public class SecurityAuditService {

    private static final Logger log = LoggerFactory.getLogger(SecurityAuditService.class);

    private final SecurityAuditLogRepository repository;
    private final TransactionTemplate requiresNew;

    public SecurityAuditService(SecurityAuditLogRepository repository, PlatformTransactionManager txManager) {
        this.repository = repository;
        this.requiresNew = new TransactionTemplate(txManager);
        this.requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public void recordTeacher(AuditEventType type, Long teacherId, String detail) {
        record(teacherId == null ? SecurityAuditLog.ROLE_ANONYMOUS : SecurityAuditLog.ROLE_TEACHER, teacherId, type, detail);
    }

    public void record(String actorRole, Long actorId, AuditEventType type, String detail) {
        SecurityAuditLog entry = build(actorRole, actorId, type, detail);
        try {
            requiresNew.executeWithoutResult(status -> repository.save(entry));
        } catch (RuntimeException e) {
            log.error("보안 감사 로그를 저장하지 못했습니다: {} {}", type, e.getMessage());
        }
    }

    public void recordInCurrentTransaction(String actorRole, Long actorId, AuditEventType type, String detail) {
        repository.save(build(actorRole, actorId, type, detail));
    }

    private static SecurityAuditLog build(String actorRole, Long actorId, AuditEventType type, String detail) {
        ClientInfo client = currentClient();
        return new SecurityAuditLog(actorRole, actorId, type, client.ipMasked(), client.userAgent(), detail, Instant.now());
    }

    private static ClientInfo currentClient() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletRequest request = attrs.getRequest();
            return ClientInfo.of(request);
        }
        return ClientInfo.unknown();
    }
}
