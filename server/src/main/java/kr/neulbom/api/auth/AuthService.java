package kr.neulbom.api.auth;

import java.time.Instant;
import java.util.Locale;
import kr.neulbom.api.audit.AuditEventType;
import kr.neulbom.api.audit.SecurityAuditLog;
import kr.neulbom.api.audit.SecurityAuditService;
import kr.neulbom.api.auth.AuthDtos.AuthResponse;
import kr.neulbom.api.auth.AuthDtos.ClassroomBrief;
import kr.neulbom.api.auth.AuthDtos.SignupRequest;
import kr.neulbom.api.auth.AuthDtos.StudentLoginRequest;
import kr.neulbom.api.auth.AuthDtos.TeacherLoginRequest;
import kr.neulbom.api.auth.AuthDtos.TokenResponse;
import kr.neulbom.api.classroom.Classroom;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.classroom.JoinCodeGenerator;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.teacher.Teacher;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 교사 가입·로그인·시연 로그인·토큰 회전·로그아웃과 학생 로그인.
 * <p>트랜잭션은 메서드 전체가 아니라 필요한 쓰기 단위로 나눕니다. 실패 감사 로그와 탈취 감지 시 family 폐기는
 * 예외를 던지기 전에 커밋되어야 하기 때문입니다.
 */
@Service
public class AuthService {

    /** 서비스와 컨트롤러 사이의 결과: 응답 본문 + 새 Refresh 쿠키 원문. */
    public record AuthResult(AuthResponse body, String refreshToken) {
    }

    private final TeacherRepository teacherRepository;
    private final ClassroomRepository classroomRepository;
    private final StudentRepository studentRepository;
    private final JoinCodeGenerator joinCodeGenerator;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginAttemptLimiter limiter;
    private final RateLimitService rateLimitService;
    private final RefreshTokenService refreshTokenService;
    private final SecurityAuditService audit;
    private final DemoAccountPolicy demoPolicy;
    private final DemoProperties demoProperties;
    private final TransactionTemplate tx;
    /** 없는 이메일로 로그인할 때도 BCrypt 비교를 한 번 해서 응답 시간으로 계정 유무가 드러나지 않게 합니다. */
    private final String dummyHash;

    public AuthService(TeacherRepository teacherRepository, ClassroomRepository classroomRepository,
            StudentRepository studentRepository, JoinCodeGenerator joinCodeGenerator, PasswordEncoder passwordEncoder,
            JwtService jwtService, LoginAttemptLimiter limiter, RateLimitService rateLimitService,
            RefreshTokenService refreshTokenService, SecurityAuditService audit, DemoAccountPolicy demoPolicy,
            DemoProperties demoProperties, PlatformTransactionManager txManager) {
        this.teacherRepository = teacherRepository;
        this.classroomRepository = classroomRepository;
        this.studentRepository = studentRepository;
        this.joinCodeGenerator = joinCodeGenerator;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.limiter = limiter;
        this.rateLimitService = rateLimitService;
        this.refreshTokenService = refreshTokenService;
        this.audit = audit;
        this.demoPolicy = demoPolicy;
        this.demoProperties = demoProperties;
        this.tx = new TransactionTemplate(txManager);
        this.dummyHash = passwordEncoder.encode("neulbom-timing-equalizer-not-a-password");
    }

    // ---------- 교사 가입 ----------

    /** 가입 + (선택) 첫 학급 + 첫 로그인 세션을 한 트랜잭션으로 만듭니다. */
    public AuthResult signup(SignupRequest req, ClientInfo client) {
        rateLimitService.check(RateLimitService.Bucket.SIGNUP, client.remoteAddr(), SecurityAuditLog.ROLE_ANONYMOUS, null);

        String name = req.name().strip();
        if (name.length() < 2 || name.length() > 30) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "이름은 2자 이상 30자 이하로 적어 주세요.");
        }
        String email = normalizeEmail(req.email());
        String schoolName = blankToNull(req.schoolName());
        String classroomName = blankToNull(req.initialClassroomName());
        PasswordPolicy.validate(req.password(), email);
        if (teacherRepository.existsByEmail(email)) {
            throw new NeulbomException(ErrorCode.EMAIL_ALREADY_EXISTS);
        }
        String hash = passwordEncoder.encode(req.password());

        record Created(Teacher teacher, Classroom classroom, RefreshTokenService.Issued session) {
        }
        Created created;
        try {
            created = tx.execute(status -> {
                Instant now = Instant.now();
                Teacher teacher = new Teacher(email, hash, name, schoolName, now);
                teacher.recordLogin(now);
                teacher = teacherRepository.saveAndFlush(teacher);
                Classroom classroom = null;
                if (classroomName != null) {
                    String joinCode = joinCodeGenerator.generateUnique(classroomRepository::existsByJoinCode);
                    classroom = classroomRepository.save(new Classroom(teacher, classroomName, joinCode));
                }
                RefreshTokenService.Issued session = refreshTokenService.issueNewFamily(teacher.getId(), client);
                return new Created(teacher, classroom, session);
            });
        } catch (DataIntegrityViolationException e) {
            // 같은 이메일로 동시에 가입한 경우(UNIQUE 제약)
            throw new NeulbomException(ErrorCode.EMAIL_ALREADY_EXISTS);
        }
        audit.recordTeacher(AuditEventType.TEACHER_SIGNUP, created.teacher().getId(),
                created.classroom() == null ? null : "첫 학급 생성: " + created.classroom().getId());
        ClassroomBrief brief = created.classroom() == null ? null
                : new ClassroomBrief(created.classroom().getId(), created.classroom().getName(),
                        created.classroom().getJoinCode());
        return result(created.teacher(), created.session(), brief);
    }

    // ---------- 교사 로그인 ----------

    /** 교사 로그인: 이메일 + 비밀번호(BCrypt 비교). 실패는 원격 주소마다 10분에 10번까지(동시 요청 포함). */
    public AuthResult loginTeacher(TeacherLoginRequest req, ClientInfo client) {
        String limiterKey = "teacher|" + client.remoteAddr();
        try {
            // 비교 전에 실패로 미리 셉니다(동시 요청으로 한도를 넘지 못하게). 성공하면 아래에서 되돌립니다.
            limiter.acquire(limiterKey);
        } catch (NeulbomException e) {
            rateLimitService.auditOnce("LOGIN|" + limiterKey, SecurityAuditLog.ROLE_ANONYMOUS, null, "bucket=TEACHER_LOGIN_FAILURES");
            throw e;
        }

        Teacher teacher = teacherRepository.findByEmail(normalizeEmail(req.email())).orElse(null);
        if (teacher == null) {
            passwordEncoder.matches(req.password(), dummyHash);
            audit.record(SecurityAuditLog.ROLE_ANONYMOUS, null, AuditEventType.LOGIN_FAILED, "등록되지 않은 이메일");
            throw new NeulbomException(ErrorCode.INVALID_CREDENTIALS);
        }
        if (!passwordEncoder.matches(req.password(), teacher.getPasswordHash())) {
            audit.recordTeacher(AuditEventType.LOGIN_FAILED, teacher.getId(), "비밀번호 불일치");
            throw new NeulbomException(ErrorCode.INVALID_CREDENTIALS);
        }
        limiter.release(limiterKey);
        AuthResult result = startSession(teacher.getId(), client);
        audit.recordTeacher(AuditEventType.LOGIN_SUCCESS, teacher.getId(), null);
        return result;
    }

    /** 시연 교사 계정으로 바로 로그인(설정 neulbom.demo.login-enabled 가 켜져 있을 때만). */
    public AuthResult demoLogin(ClientInfo client) {
        if (!demoProperties.loginEnabled()) {
            throw new NeulbomException(ErrorCode.DEMO_LOGIN_DISABLED);
        }
        rateLimitService.check(RateLimitService.Bucket.DEMO_LOGIN, client.remoteAddr(), SecurityAuditLog.ROLE_ANONYMOUS, null);
        Teacher teacher = demoPolicy.demoEmail().flatMap(teacherRepository::findByEmail)
                .orElseThrow(() -> new NeulbomException(ErrorCode.DEMO_LOGIN_DISABLED));
        AuthResult result = startSession(teacher.getId(), client);
        audit.recordTeacher(AuditEventType.DEMO_LOGIN, teacher.getId(), null);
        return result;
    }

    // ---------- 토큰 회전·로그아웃 ----------

    /** Refresh 쿠키를 회전하고 새 액세스 토큰을 줍니다. 재사용(탈취)이면 family 전체를 폐기한 뒤 401. */
    public AuthResult refresh(String rawToken, ClientInfo client) {
        RefreshTokenService.Rotation rotation = refreshTokenService.rotate(rawToken, client);
        switch (rotation) {
            case RefreshTokenService.Rotated r -> {
                Teacher teacher = teacherRepository.findById(r.teacherId()).orElse(null);
                if (teacher == null) {
                    refreshTokenService.revokeFamilyOf(r.rawToken());
                    throw new NeulbomException(ErrorCode.REFRESH_INVALID);
                }
                audit.recordTeacher(AuditEventType.TOKEN_REFRESHED, teacher.getId(), null);
                return result(teacher, new RefreshTokenService.Issued(r.familyId(), r.rawToken()), null);
            }
            case RefreshTokenService.Reused r -> {
                audit.recordTeacher(AuditEventType.TOKEN_REUSE_DETECTED, r.teacherId(),
                        "이미 회전된 Refresh 토큰이 다시 쓰여 기기 세션 전체를 폐기함(family " + shortId(r.familyId()) + ")");
                throw new NeulbomException(ErrorCode.REFRESH_REUSED);
            }
            case RefreshTokenService.Invalid i -> throw new NeulbomException(ErrorCode.REFRESH_INVALID);
        }
    }

    /** 이 기기 로그아웃(쿠키의 family 폐기). 쿠키가 없거나 모르는 토큰이어도 조용히 끝냅니다. */
    public void logout(String rawToken) {
        refreshTokenService.revokeFamilyOf(rawToken)
                .ifPresent(t -> audit.recordTeacher(AuditEventType.LOGOUT, t.getTeacherId(), null));
    }

    /** 모든 기기 로그아웃. */
    public void logoutAll(long teacherId) {
        int n = refreshTokenService.revokeAll(teacherId);
        audit.recordTeacher(AuditEventType.LOGOUT_ALL, teacherId, "폐기한 기기 " + n + "대");
    }

    // ---------- 학생 ----------

    /**
     * 학생 로그인: 학급 코드 + 학생 선택(+ PIN 이 있으면 PIN).
     * 글을 읽기 어려운 학생도 아바타를 눌러 들어올 수 있게 한 방식입니다. 학생은 Refresh 토큰이 없습니다.
     */
    public TokenResponse loginStudent(StudentLoginRequest req, String remoteAddr) {
        String limiterKey = "student|" + remoteAddr;
        limiter.acquire(limiterKey); // 비교 전에 실패로 미리 셈(동시 요청으로 PIN 시도 한도를 넘지 못하게)

        Classroom classroom = classroomRepository.findByJoinCode(req.joinCode().strip().toUpperCase()).orElse(null);
        Student student = (classroom == null) ? null
                : studentRepository.findByIdAndClassroomId(req.studentId(), classroom.getId()).orElse(null);
        if (student == null || !student.isActive() || !pinMatches(student, req.pin())) {
            throw new NeulbomException(ErrorCode.INVALID_STUDENT_LOGIN);
        }
        limiter.release(limiterKey);
        return new TokenResponse(jwtService.issueAccessToken(new AuthPrincipal(Role.STUDENT, student.getId())));
    }

    private boolean pinMatches(Student student, String pin) {
        if (!student.hasPin()) {
            return true; // PIN 을 정하지 않은 학생은 고르기만 하면 됩니다.
        }
        return pin != null && passwordEncoder.matches(pin, student.getPinHash());
    }

    // ---------- 공통 ----------

    private AuthResult startSession(long teacherId, ClientInfo client) {
        Teacher teacher = tx.execute(status -> {
            Teacher t = teacherRepository.findById(teacherId).orElseThrow(() -> new NeulbomException(ErrorCode.UNAUTHORIZED));
            t.recordLogin(Instant.now());
            return t;
        });
        RefreshTokenService.Issued session = refreshTokenService.issueNewFamily(teacherId, client);
        return result(teacher, session, null);
    }

    private AuthResult result(Teacher teacher, RefreshTokenService.Issued session, ClassroomBrief classroom) {
        String access = jwtService.issueTeacherAccessToken(new AuthPrincipal(Role.TEACHER, teacher.getId()), session.familyId());
        AuthResponse body = new AuthResponse(access, jwtService.teacherAccessTtlSeconds(), demoPolicy.view(teacher), classroom);
        return new AuthResult(body, session.rawToken());
    }

    static String normalizeEmail(String email) {
        return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.strip();
    }

    private static String shortId(String familyId) {
        return familyId == null ? "-" : familyId.substring(0, Math.min(8, familyId.length()));
    }
}
