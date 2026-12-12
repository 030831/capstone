package kr.neulbom.api.classroom;

import java.util.List;
import java.util.Set;
import kr.neulbom.api.audit.AuditEventType;
import kr.neulbom.api.audit.SecurityAuditLog;
import kr.neulbom.api.audit.SecurityAuditService;
import kr.neulbom.api.auth.DemoAccountPolicy;
import kr.neulbom.api.classroom.ClassroomDtos.ClassroomResponse;
import kr.neulbom.api.classroom.ClassroomDtos.CreateClassroomRequest;
import kr.neulbom.api.classroom.ClassroomDtos.CreateStudentRequest;
import kr.neulbom.api.classroom.ClassroomDtos.PublicStudentResponse;
import kr.neulbom.api.classroom.ClassroomDtos.StudentDetailResponse;
import kr.neulbom.api.classroom.ClassroomDtos.StudentResponse;
import kr.neulbom.api.classroom.ClassroomDtos.UpdateClassroomRequest;
import kr.neulbom.api.classroom.ClassroomDtos.UpdateStudentRequest;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.teacher.Teacher;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ClassroomService {

    private final ClassroomRepository classroomRepository;
    private final StudentRepository studentRepository;
    private final TeacherRepository teacherRepository;
    private final JoinCodeGenerator joinCodeGenerator;
    private final PasswordEncoder passwordEncoder;
    private final DemoAccountPolicy demoPolicy;
    private final SecurityAuditService audit;
    private final ClassroomEventPublisher events;

    /** 시연 계정의 이 이름 학급은 이름·입장 코드를 바꿀 수 없습니다(발표 안내와 맞추기 위해). */
    static final String DEMO_CLASSROOM_NAME = "시연반";
    /** 시연반의 기본 학생 4명: 별칭 변경·보관을 막습니다(아바타·PIN 변경은 허용). */
    static final Set<String> DEMO_STUDENT_ALIASES = Set.of("별님", "하늘", "바다", "구름");

    public ClassroomService(ClassroomRepository classroomRepository, StudentRepository studentRepository,
            TeacherRepository teacherRepository, JoinCodeGenerator joinCodeGenerator, PasswordEncoder passwordEncoder,
            DemoAccountPolicy demoPolicy, SecurityAuditService audit, ClassroomEventPublisher events) {
        this.demoPolicy = demoPolicy;
        this.audit = audit;
        this.events = events;
        this.classroomRepository = classroomRepository;
        this.studentRepository = studentRepository;
        this.teacherRepository = teacherRepository;
        this.joinCodeGenerator = joinCodeGenerator;
        this.passwordEncoder = passwordEncoder;
    }

    public ClassroomResponse create(long teacherId, CreateClassroomRequest req) {
        Teacher teacher = teacherRepository.getReferenceById(teacherId);
        String joinCode = joinCodeGenerator.generateUnique(classroomRepository::existsByJoinCode);
        Classroom saved = classroomRepository.save(new Classroom(teacher, req.name().strip(), joinCode));
        return ClassroomResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<ClassroomResponse> listMine(long teacherId) {
        return classroomRepository.findByTeacherIdOrderByIdAsc(teacherId).stream().map(ClassroomResponse::from).toList();
    }

    /** 교사 본인의 학급 하나. 아니면 404. */
    @Transactional(readOnly = true)
    public ClassroomResponse getMine(long teacherId, long classroomId) {
        return ClassroomResponse.from(getOwnedClassroom(teacherId, classroomId));
    }

    /** 교사 본인 학급의 학생 한 명(학급 이름 포함). 아니면 404. */
    @Transactional(readOnly = true)
    public StudentDetailResponse getStudent(long teacherId, long studentId) {
        return studentRepository.findByIdAndClassroom_Teacher_Id(studentId, teacherId)
                .map(StudentDetailResponse::from)
                .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
    }

    public StudentResponse addStudent(long teacherId, long classroomId, CreateStudentRequest req) {
        Classroom classroom = getOwnedClassroom(teacherId, classroomId);
        String alias = req.alias().strip();
        String avatar = req.avatar().strip();
        if (!Avatars.isAllowed(avatar)) {
            throw new NeulbomException(ErrorCode.AVATAR_INVALID);
        }
        if (studentRepository.existsByClassroomIdAndAlias(classroomId, alias)) {
            throw new NeulbomException(ErrorCode.ALIAS_ALREADY_EXISTS);
        }
        String pinHash = (req.pin() == null) ? null : passwordEncoder.encode(req.pin());
        Student saved = studentRepository.save(new Student(classroom, alias, avatar, pinHash));
        events.publish(ClassroomEventType.ROSTER_CHANGED, classroomId, saved.getId(), null, null);
        return StudentResponse.from(saved);
    }

    /** 학생 목록. 기본은 보관하지 않은(active) 학생만, includeArchived=true 면 보관한 학생까지. */
    @Transactional(readOnly = true)
    public List<StudentResponse> listStudents(long teacherId, long classroomId, boolean includeArchived) {
        getOwnedClassroom(teacherId, classroomId);
        List<Student> students = includeArchived ? studentRepository.findByClassroomIdOrderByIdAsc(classroomId)
                : studentRepository.findByClassroomIdAndActiveTrueOrderByIdAsc(classroomId);
        return students.stream().map(StudentResponse::from).toList();
    }

    // ---------- 학급 이름·입장 코드 ----------

    /** 학급 이름을 바꿉니다(앞뒤 공백 제거 후 1~50자). 시연 계정의 시연반은 409. */
    public ClassroomResponse rename(long teacherId, long classroomId, UpdateClassroomRequest req) {
        Classroom classroom = getOwnedClassroom(teacherId, classroomId);
        String name = req == null || req.name() == null ? "" : req.name().strip();
        if (name.isEmpty() || name.length() > 50) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "학급 이름은 1자 이상 50자 이하로 적어 주세요.");
        }
        checkDemoClassroom(classroom);
        classroom.rename(name);
        events.publish(ClassroomEventType.CLASSROOM_UPDATED, classroomId, null, null, null);
        return ClassroomResponse.from(classroom);
    }

    /** 입장 코드를 새로 만듭니다(옛 코드는 바로 쓸 수 없게 됨). 감사 로그에는 학급 번호만 남기고 코드 원문은 남기지 않습니다. */
    public ClassroomResponse rotateJoinCode(long teacherId, long classroomId) {
        Classroom classroom = getOwnedClassroom(teacherId, classroomId);
        checkDemoClassroom(classroom);
        classroom.changeJoinCode(joinCodeGenerator.generateUnique(classroomRepository::existsByJoinCode));
        classroomRepository.flush(); // 코드가 겹쳐 UNIQUE 에 걸리면 여기서 드러나게 합니다.
        audit.recordInCurrentTransaction(SecurityAuditLog.ROLE_TEACHER, teacherId, AuditEventType.CLASSROOM_JOIN_CODE_ROTATED,
                "학급 " + classroomId);
        events.publish(ClassroomEventType.CLASSROOM_UPDATED, classroomId, null, null, null);
        return ClassroomResponse.from(classroom);
    }

    private void checkDemoClassroom(Classroom classroom) {
        if (demoPolicy.isDemo(classroom.getTeacher()) && DEMO_CLASSROOM_NAME.equals(classroom.getName())) {
            throw new NeulbomException(ErrorCode.DEMO_CLASSROOM_PROTECTED);
        }
    }

    // ---------- 학생 수정 ----------

    /**
     * 학생 한 명 수정(모든 필드 선택). 순서: 본인 학급 확인(404) → 입력 검사(400) → 시연 보호(409) → 별칭 중복(409) → 반영.
     * 시연 계정의 시연반 기본 학생 4명은 별칭 변경과 보관이 409 입니다(아바타·PIN 은 바꿀 수 있음).
     */
    public StudentResponse updateStudent(long teacherId, long studentId, UpdateStudentRequest req) {
        Student student = studentRepository.findByIdAndClassroom_Teacher_Id(studentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
        Classroom classroom = student.getClassroom();

        String newAlias = null;
        if (req.alias() != null) {
            newAlias = req.alias().strip();
            if (newAlias.isEmpty() || newAlias.length() > 30) {
                throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "별칭은 1자 이상 30자 이하로 적어 주세요.");
            }
        }
        String newAvatar = null;
        if (req.avatar() != null) {
            newAvatar = req.avatar().strip();
            if (!Avatars.isAllowed(newAvatar)) {
                throw new NeulbomException(ErrorCode.AVATAR_INVALID);
            }
        }
        boolean clearPin = Boolean.TRUE.equals(req.clearPin());
        if (req.pin() != null && clearPin) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "PIN 을 새로 정하는 것과 없애는 것을 함께 할 수 없습니다.");
        }

        boolean demoStudent = demoPolicy.isDemo(classroom.getTeacher()) && DEMO_CLASSROOM_NAME.equals(classroom.getName())
                && DEMO_STUDENT_ALIASES.contains(student.getAlias());
        boolean aliasChanges = newAlias != null && !newAlias.equals(student.getAlias());
        boolean archives = Boolean.FALSE.equals(req.active()) && student.isActive();
        if (demoStudent && (aliasChanges || archives)) {
            throw new NeulbomException(ErrorCode.DEMO_STUDENT_PROTECTED);
        }
        if (aliasChanges && studentRepository.existsByClassroomIdAndAlias(classroom.getId(), newAlias)) {
            throw new NeulbomException(ErrorCode.ALIAS_ALREADY_EXISTS);
        }

        boolean changed = false;
        if (aliasChanges) {
            student.changeAlias(newAlias);
            changed = true;
        }
        if (newAvatar != null && !newAvatar.equals(student.getAvatar())) {
            student.changeAvatar(newAvatar);
            changed = true;
        }
        if (req.pin() != null) {
            student.changePinHash(passwordEncoder.encode(req.pin()));
            changed = true;
        } else if (clearPin && student.hasPin()) {
            student.changePinHash(null);
            changed = true;
        }
        if (req.active() != null && req.active() != student.isActive()) {
            student.changeActive(req.active());
            changed = true;
        }
        if (changed) {
            studentRepository.flush();
            events.publish(ClassroomEventType.ROSTER_CHANGED, classroom.getId(), student.getId(), null, null);
        }
        return StudentResponse.from(student);
    }

    /** 학생 접속 화면: 학급 코드로 활성 학생 목록을 돌려줍니다. */
    @Transactional(readOnly = true)
    public List<PublicStudentResponse> listStudentsByJoinCode(String joinCode) {
        Classroom classroom = classroomRepository.findByJoinCode(joinCode.strip().toUpperCase())
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
        return studentRepository.findByClassroomIdAndActiveTrueOrderByIdAsc(classroom.getId()).stream()
                .map(PublicStudentResponse::from).toList();
    }

    /** 교사 본인의 학급이 아니면 "없음"(404)으로 답합니다. */
    private Classroom getOwnedClassroom(long teacherId, long classroomId) {
        return classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
    }
}
