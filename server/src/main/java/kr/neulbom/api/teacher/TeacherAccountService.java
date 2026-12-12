package kr.neulbom.api.teacher;

import java.time.Instant;
import java.util.List;
import kr.neulbom.api.audit.AuditEventType;
import kr.neulbom.api.audit.SecurityAuditLog;
import kr.neulbom.api.audit.SecurityAuditLogRepository;
import kr.neulbom.api.audit.SecurityAuditService;
import kr.neulbom.api.auth.AuthDtos.AuditLogView;
import kr.neulbom.api.auth.AuthDtos.ChangePasswordRequest;
import kr.neulbom.api.auth.AuthDtos.PasswordChangeResponse;
import kr.neulbom.api.auth.AuthDtos.SessionView;
import kr.neulbom.api.auth.AuthDtos.TeacherAccount;
import kr.neulbom.api.auth.AuthDtos.UpdateProfileRequest;
import kr.neulbom.api.auth.ClientInfo;
import kr.neulbom.api.auth.DemoAccountPolicy;
import kr.neulbom.api.auth.PasswordPolicy;
import kr.neulbom.api.auth.RefreshTokenService;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 내 계정: 정보 보기·수정, 비밀번호 변경, 로그인한 기기 목록·원격 로그아웃, 보안 활동 기록. */
@Service
public class TeacherAccountService {

    private static final int DEFAULT_AUDIT_LIMIT = 20;
    private static final int MAX_AUDIT_LIMIT = 100;

    private final TeacherRepository teacherRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokenService;
    private final SecurityAuditService audit;
    private final SecurityAuditLogRepository auditRepository;
    private final DemoAccountPolicy demoPolicy;
    private final TransactionTemplate tx;

    public TeacherAccountService(TeacherRepository teacherRepository, PasswordEncoder passwordEncoder,
            RefreshTokenService refreshTokenService, SecurityAuditService audit,
            SecurityAuditLogRepository auditRepository, DemoAccountPolicy demoPolicy, PlatformTransactionManager txManager) {
        this.teacherRepository = teacherRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenService = refreshTokenService;
        this.audit = audit;
        this.auditRepository = auditRepository;
        this.demoPolicy = demoPolicy;
        this.tx = new TransactionTemplate(txManager);
    }

    public TeacherAccount me(long teacherId) {
        return demoPolicy.view(load(teacherId));
    }

    public TeacherAccount updateProfile(long teacherId, UpdateProfileRequest req) {
        String name = req.name().strip();
        if (name.length() < 2 || name.length() > 30) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "이름은 2자 이상 30자 이하로 적어 주세요.");
        }
        Teacher updated = tx.execute(status -> {
            Teacher t = load(teacherId);
            t.updateProfile(name, blankToNull(req.schoolName()), blankToNull(req.roleTitle()), Instant.now());
            return t;
        });
        audit.recordTeacher(AuditEventType.PROFILE_UPDATED, teacherId, null);
        return demoPolicy.view(updated);
    }

    /**
     * 현재 비밀번호 확인 → 새 비밀번호 정책 검사 → 바꾸고, 지금 기기(sid)를 뺀 나머지 기기의 로그인을 모두 끊습니다.
     * 시연 계정은 시연 시더가 그 비밀번호로 로그인하므로 바꿀 수 없습니다(403).
     */
    public PasswordChangeResponse changePassword(long teacherId, String currentSid, ChangePasswordRequest req) {
        Teacher teacher = load(teacherId);
        if (demoPolicy.isDemo(teacher)) {
            throw new NeulbomException(ErrorCode.DEMO_ACCOUNT_PASSWORD_LOCKED);
        }
        if (!passwordEncoder.matches(req.currentPassword(), teacher.getPasswordHash())) {
            throw new NeulbomException(ErrorCode.CURRENT_PASSWORD_MISMATCH);
        }
        PasswordPolicy.validate(req.newPassword(), teacher.getEmail());
        if (passwordEncoder.matches(req.newPassword(), teacher.getPasswordHash())) {
            throw new NeulbomException(ErrorCode.WEAK_PASSWORD, "지금 쓰는 비밀번호와 다른 비밀번호를 정해 주세요.");
        }
        String hash = passwordEncoder.encode(req.newPassword());
        Integer revoked = tx.execute(status -> {
            load(teacherId).changePasswordHash(hash, Instant.now());
            return refreshTokenService.revokeAllExcept(teacherId, currentSid);
        });
        int n = revoked == null ? 0 : revoked;
        audit.recordTeacher(AuditEventType.PASSWORD_CHANGED, teacherId, "다른 기기 " + n + "대 로그아웃");
        return new PasswordChangeResponse(n);
    }

    public List<SessionView> sessions(long teacherId, String currentSid) {
        return refreshTokenService.activeSessions(teacherId).stream()
                .map(t -> new SessionView(t.getId(), ClientInfo.deviceLabel(t.getUserAgent()), t.getUserAgent(),
                        t.getIpMasked(), t.getCreatedAt(), t.getLastUsedAt(), t.getExpiresAt(),
                        t.getFamilyId().equals(currentSid)))
                .toList();
    }

    /** 기기 한 대 원격 로그아웃. 다른 교사의 것이거나 없으면 404. */
    public void revokeSession(long teacherId, long sessionId) {
        refreshTokenService.revokeSession(teacherId, sessionId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.SESSION_DEVICE_NOT_FOUND));
        audit.recordTeacher(AuditEventType.SESSION_REVOKED, teacherId, "기기 " + sessionId);
    }

    public List<AuditLogView> auditLogs(long teacherId, Integer limit) {
        int size = limit == null ? DEFAULT_AUDIT_LIMIT : Math.max(1, Math.min(limit, MAX_AUDIT_LIMIT));
        return auditRepository.findByActorRoleAndActorIdOrderByIdDesc(SecurityAuditLog.ROLE_TEACHER, teacherId,
                        PageRequest.of(0, size)).stream()
                .map(a -> new AuditLogView(a.getId(), a.getEventType().name(), a.getIpMasked(), a.getUserAgent(),
                        a.getDetail(), a.getCreatedAt()))
                .toList();
    }

    private Teacher load(long teacherId) {
        return teacherRepository.findById(teacherId).orElseThrow(() -> new NeulbomException(ErrorCode.UNAUTHORIZED));
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.strip();
    }
}
