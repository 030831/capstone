package kr.neulbom.api.learning;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.ItemSet;
import kr.neulbom.api.item.ItemSetAccess;
import kr.neulbom.api.item.ItemSetRepository;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.learning.LearningDtos.AssignRequest;
import kr.neulbom.api.learning.LearningDtos.AssignResponse;
import kr.neulbom.api.learning.LearningDtos.AssignmentResponse;
import kr.neulbom.api.learning.LearningDtos.ItemResultRow;
import kr.neulbom.api.learning.LearningDtos.SessionBrief;
import kr.neulbom.api.learning.LearningDtos.SessionDetailResponse;
import kr.neulbom.api.learning.LearningDtos.StudentSessionSummary;
import kr.neulbom.api.teacher.Teacher;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사: 활동 주기, 활동 목록, 회차 결과 보기, 학생의 회차 목록. 교사 본인 학급의 자료가 아니면 모두 404 입니다.
 * 종이 회차 입력과 관찰 기록(쓰기)은 {@link TeacherRecordingService} 에 있습니다.
 */
@Service
@Transactional
public class TeacherLearningService {

    private final AssignmentRepository assignmentRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final ItemSetRepository itemSetRepository;
    private final StudentRepository studentRepository;
    private final ClassroomRepository classroomRepository;
    private final TeacherRepository teacherRepository;
    private final SubmissionRepository submissionRepository;
    private final PaperAnswerRepository paperAnswerRepository;
    private final ClassroomEventPublisher events;

    public TeacherLearningService(AssignmentRepository assignmentRepository, AttemptSessionRepository sessionRepository,
            ItemResultRepository itemResultRepository, ItemSetRepository itemSetRepository,
            StudentRepository studentRepository, ClassroomRepository classroomRepository,
            TeacherRepository teacherRepository, SubmissionRepository submissionRepository,
            PaperAnswerRepository paperAnswerRepository, ClassroomEventPublisher events) {
        this.events = events;
        this.assignmentRepository = assignmentRepository;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.itemSetRepository = itemSetRepository;
        this.studentRepository = studentRepository;
        this.classroomRepository = classroomRepository;
        this.teacherRepository = teacherRepository;
        this.submissionRepository = submissionRepository;
        this.paperAnswerRepository = paperAnswerRepository;
    }

    /** 승인된 문항 묶음을 학생들에게 줍니다. 이미 받은 학생은 건너뜁니다. */
    public AssignResponse assign(long teacherId, AssignRequest req) {
        // 다른 교사가 만든 생활·안전 묶음은 "없음"(404)입니다(ItemSetAccess).
        ItemSet itemSet = itemSetRepository.findById(req.itemSetId())
                .filter(ItemSet::isApproved)
                .filter(set -> ItemSetAccess.canRead(set, teacherId))
                .orElseThrow(() -> new NeulbomException(ErrorCode.ITEM_SET_NOT_FOUND));

        // 먼저 모든 학생이 이 교사의 학급 학생인지 확인합니다. 하나라도 아니면 아무것도 주지 않습니다.
        List<Student> students = new ArrayList<>();
        for (Long studentId : new LinkedHashSet<>(req.studentIds())) {
            Student student = studentRepository.findById(studentId)
                    .filter(s -> s.getClassroom().getTeacher().getId() == teacherId)
                    .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
            students.add(student);
        }

        Teacher teacher = teacherRepository.getReferenceById(teacherId);
        List<AssignmentResponse> created = new ArrayList<>();
        List<Long> skipped = new ArrayList<>();
        Map<Long, List<Long>> newlyAssigned = new java.util.LinkedHashMap<>();
        for (Student student : students) {
            if (assignmentRepository.existsByStudentIdAndItemSetId(student.getId(), itemSet.getId())) {
                skipped.add(student.getId());
                continue;
            }
            Assignment saved = assignmentRepository.save(new Assignment(student, itemSet, teacher));
            created.add(toResponse(saved, List.of()));
            newlyAssigned.computeIfAbsent(student.getClassroom().getId(), k -> new ArrayList<>()).add(student.getId());
        }
        // 학급마다 한 번씩 알립니다(그 학급에 새로 준 학생이 한 명이면 학생 번호도 싣고, 여럿이면 null).
        newlyAssigned.forEach((classroomId, studentIds) -> events.publish(ClassroomEventType.ASSIGNMENT_CHANGED,
                classroomId, studentIds.size() == 1 ? studentIds.get(0) : null, null, null));
        return new AssignResponse(created, skipped);
    }

    @Transactional(readOnly = true)
    public List<AssignmentResponse> listForClassroom(long teacherId, long classroomId) {
        classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
        List<Assignment> assignments = assignmentRepository.findByClassroomIdOrderByIdAsc(classroomId);
        List<Long> ids = assignments.stream().map(Assignment::getId).toList();
        Map<Long, List<SessionBrief>> sessionsByAssignment = sessionRepository.findByAssignmentIdInOrderByIdAsc(ids).stream()
                .collect(Collectors.groupingBy(s -> s.getAssignment().getId(),
                        Collectors.mapping(SessionBrief::from, Collectors.toList())));
        return assignments.stream()
                .map(a -> toResponse(a, sessionsByAssignment.getOrDefault(a.getId(), List.of())))
                .toList();
    }

    /** 회차의 문항별 결과 표. */
    @Transactional(readOnly = true)
    public SessionDetailResponse sessionDetail(long teacherId, long sessionId) {
        AttemptSession session = findTeacherSession(teacherId, sessionId);
        // 제출 기록(WEB)과 종이 값(PAPER)을 회차 단위로 한 번에 읽어 문항 결과별로 나눕니다.
        Map<Long, List<Submission>> submissionsByResult = submissionRepository
                .findByItemResult_Session_IdOrderByIdAsc(sessionId).stream()
                .collect(Collectors.groupingBy(s -> s.getItemResult().getId()));
        Map<Long, List<PaperAnswer>> paperByResult = paperAnswerRepository
                .findByItemResult_Session_IdOrderByBlankSeqAsc(sessionId).stream()
                .collect(Collectors.groupingBy(a -> a.getItemResult().getId()));
        List<ItemResultRow> rows = itemResultRepository.findBySessionIdOrderByItemSeqAsc(sessionId).stream()
                .map(r -> ItemResultRow.from(r, submissionsByResult.getOrDefault(r.getId(), List.of()),
                        paperByResult.getOrDefault(r.getId(), List.of())))
                .toList();
        return new SessionDetailResponse(session.getId(), session.getAssignment().getId(),
                session.getAssignment().getClassroom().getId(), session.getStudent().getId(),
                session.getStudent().getAlias(), session.getItemSet().getCode(),
                LearningDtos.ItemSetBrief.from(session.getItemSet()), session.getMedium(), session.getStatus(),
                session.getSelfReport(), session.getStartedAt(), session.getCompletedAt(), rows);
    }

    /** 문항 결과 한 줄을 교사용 모양으로(종이 입력·관찰 기록 API 의 응답에 씀). */
    @Transactional(readOnly = true)
    public ItemResultRow rowOf(ItemResult result) {
        return ItemResultRow.from(result, submissionRepository.findByItemResultIdOrderByIdAsc(result.getId()),
                paperAnswerRepository.findByItemResultIdOrderByBlankSeqAsc(result.getId()));
    }

    /** 학생 한 명의 회차 목록(태블릿·종이 함께, 최신순)과 회차별 집계. */
    @Transactional(readOnly = true)
    public List<StudentSessionSummary> studentSessions(long teacherId, long studentId) {
        studentRepository.findByIdAndClassroom_Teacher_Id(studentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
        List<AttemptSession> sessions = sessionRepository.findByStudentIdOrderByStartedAtDescIdDesc(studentId);
        List<Long> sessionIds = sessions.stream().map(AttemptSession::getId).toList();
        Map<Long, List<ItemResult>> resultsBySession = itemResultRepository.findBySessionIdIn(sessionIds).stream()
                .collect(Collectors.groupingBy(r -> r.getSession().getId()));
        return sessions.stream()
                .map(s -> StudentSessionSummary.from(s, resultsBySession.getOrDefault(s.getId(), List.of())))
                .toList();
    }

    /** 교사 본인 학급의 회차. 아니면 404. */
    AttemptSession findTeacherSession(long teacherId, long sessionId) {
        return sessionRepository.findByIdAndAssignment_Classroom_Teacher_Id(sessionId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.SESSION_NOT_FOUND));
    }

    private static AssignmentResponse toResponse(Assignment a, List<SessionBrief> sessions) {
        return new AssignmentResponse(a.getId(), a.getClassroom().getId(), a.getStudent().getId(), a.getStudent().getAlias(),
                a.getItemSet().getId(), a.getItemSet().getCode(), a.getStatus(), a.getCreatedAt(), sessions);
    }
}
