package kr.neulbom.api.audit;

import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SecurityAuditLogRepository extends JpaRepository<SecurityAuditLog, Long> {

    List<SecurityAuditLog> findByActorRoleAndActorIdOrderByIdDesc(String actorRole, Long actorId, Pageable pageable);
}
