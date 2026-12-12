package kr.neulbom.api.learning;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ClockConfig;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.ItemRepository;
import kr.neulbom.api.learning.CriterionDtos.AssignmentProgress;
import kr.neulbom.api.learning.CriterionDtos.CriterionRequest;
import kr.neulbom.api.learning.CriterionDtos.CriterionView;
import kr.neulbom.api.learning.CriterionRules.CountedSession;
import kr.neulbom.api.learning.CriterionRules.Evaluation;
import kr.neulbom.api.learning.CriterionRules.SessionCounts;
import kr.neulbom.api.learning.LearningDtos.ItemSetBrief;
import kr.neulbom.api.learning.ReviewRules.Review;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사: 활동마다 기준 정하기·고치기·없애기, 학생이 받은 활동과 기준 상태·복습 안내 보기.
 * 계산은 순수 함수({@link CriterionRules}, {@link ReviewRules})가 하고, 이 클래스는 DB 에서 읽어 넘겨 주기만 합니다.
 * 교사 본인 학급의 자료가 아니면 모두 404 입니다. 서버는 활동을 자동으로 주거나 바꾸지 않습니다.
 */
@Service
@Transactional
public class CriterionService {

    private final AssignmentRepository assignmentRepository;
    private final AssignmentCriterionRepository criterionRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final ItemRepository itemRepository;
    private final StudentRepository studentRepository;
    private final TeacherRepository teacherRepository;
    private final Clock clock;

    public CriterionService(AssignmentRepository assignmentRepository, AssignmentCriterionRepository criterionRepository,
            AttemptSessionRepository sessionRepository, ItemResultRepository itemResultRepository,
            ItemRepository itemRepository, StudentRepository studentRepository, TeacherRepository teacherRepository,
            Clock clock) {
        this.assignmentRepository = assignmentRepository;
        this.criterionRepository = criterionRepository;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.itemRepository = itemRepository;
        this.studentRepository = studentRepository;
        this.teacherRepository = teacherRepository;
        this.clock = clock;
    }

    /** 기준을 정하거나 고칩니다(활동마다 하나). 응답은 바뀐 활동의 기준 상태입니다. */
    public AssignmentProgress saveCriterion(long teacherId, long assignmentId, CriterionRequest req) {
        Assignment assignment = findTeacherAssignment(teacherId, assignmentId);
        long itemCount = itemRepository.countByItemSetId(assignment.getItemSet().getId());
        if (req.minItems() > itemCount) {
            throw new NeulbomException(ErrorCode.CRITERION_MIN_ITEMS_TOO_LARGE);
        }
        var teacher = teacherRepository.getReferenceById(teacherId);
        criterionRepository.findByAssignmentId(assignmentId).ifPresentOrElse(
                c -> c.change(req.basis(), req.minItems(), req.consecutiveSessions(), req.reviewIntervalDays(), teacher),
                () -> criterionRepository.save(new AssignmentCriterion(assignment, req.basis(), req.minItems(),
                        req.consecutiveSessions(), req.reviewIntervalDays(), teacher)));
        criterionRepository.flush();
        return progressList(List.of(assignment)).get(0);
    }

    /** 기준을 없앱니다. 기준이 없었어도 오류가 아닙니다(같은 결과). 응답은 그 활동의 기준 상태(NO_CRITERION). */
    public AssignmentProgress deleteCriterion(long teacherId, long assignmentId) {
        Assignment assignment = findTeacherAssignment(teacherId, assignmentId);
        criterionRepository.findByAssignmentId(assignmentId).ifPresent(criterionRepository::delete);
        criterionRepository.flush();
        return progressList(List.of(assignment)).get(0);
    }

    /** 학생 한 명이 받은 활동 전부와 활동마다 기준 상태·마친 회차·복습 안내. */
    @Transactional(readOnly = true)
    public List<AssignmentProgress> studentAssignments(long teacherId, long studentId) {
        studentRepository.findByIdAndClassroom_Teacher_Id(studentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
        return progressList(assignmentRepository.findByStudentIdOrderByIdAsc(studentId));
    }

    // ---------- 여러 활동을 한 번에 읽어 계산 ----------

    /** 활동들의 기준·회차·문항 결과·문항 수를 한 번에 읽어 둔 것. */
    public record ActivityRecords(Map<Long, AssignmentCriterion> criteria, Map<Long, List<AttemptSession>> sessions,
            Map<Long, List<ItemResult>> results, Map<Long, Long> itemCounts) {

        public List<AttemptSession> sessionsOf(Assignment a) {
            return sessions.getOrDefault(a.getId(), List.of());
        }

        public List<ItemResult> resultsOf(AttemptSession s) {
            return results.getOrDefault(s.getId(), List.of());
        }
    }

    /** 학급의 살펴볼 것({@link ClassroomOverviewService})도 이것으로 한 번에 읽습니다. */
    public ActivityRecords load(List<Assignment> assignments) {
        List<Long> ids = assignments.stream().map(Assignment::getId).toList();
        Map<Long, AssignmentCriterion> criteria = criterionRepository.findByAssignmentIdIn(ids).stream()
                .collect(Collectors.toMap(c -> c.getAssignment().getId(), Function.identity()));
        List<AttemptSession> sessions = sessionRepository.findByAssignmentIdInOrderByIdAsc(ids);
        Map<Long, List<AttemptSession>> byAssignment = sessions.stream()
                .collect(Collectors.groupingBy(s -> s.getAssignment().getId()));
        Map<Long, List<ItemResult>> results = itemResultRepository
                .findBySessionIdIn(sessions.stream().map(AttemptSession::getId).toList()).stream()
                .collect(Collectors.groupingBy(r -> r.getSession().getId()));
        Map<Long, Long> itemCounts = new HashMap<>();
        for (Object[] row : itemRepository.countItemsPerSet()) {
            itemCounts.put((Long) row[0], (Long) row[1]);
        }
        return new ActivityRecords(criteria, byAssignment, results, itemCounts);
    }

    List<AssignmentProgress> progressList(List<Assignment> assignments) {
        ActivityRecords records = load(assignments);
        Instant now = Instant.now(clock);
        return assignments.stream().map(a -> progressOf(a, records, now)).toList();
    }

    public AssignmentProgress progressOf(Assignment a, ActivityRecords records, Instant now) {
        AssignmentCriterion criterion = records.criteria().get(a.getId());
        int itemCount = records.itemCounts().getOrDefault(a.getItemSet().getId(), 0L).intValue();
        List<SessionCounts> counts = records.sessionsOf(a).stream()
                .map(s -> countsOf(s, records.resultsOf(s)))
                .toList();
        Evaluation evaluation = CriterionRules.evaluate(criterion == null ? null : criterion.toRule(), itemCount, counts);

        List<CountedSession> done = evaluation.completedSessions();
        Instant lastCompletedAt = done.isEmpty() ? null : done.get(done.size() - 1).completedAt();
        Review review = criterion == null ? null
                : ReviewRules.of(criterion.getReviewIntervalDays(), lastCompletedAt, now, ClockConfig.SEOUL);

        return new AssignmentProgress(a.getId(), a.getStudent().getId(), a.getStatus(), a.getCreatedAt(), itemCount,
                ItemSetBrief.from(a.getItemSet()), CriterionView.from(criterion), done, evaluation.status(),
                evaluation.criterionText(), evaluation.statusText(), review);
    }

    /** 회차 하나에서 맞힌 문항 수와 "맞혔고 혼자 풂으로 기록된" 문항 수를 셉니다(기록 없음은 혼자로 세지 않음). */
    static SessionCounts countsOf(AttemptSession s, List<ItemResult> results) {
        int correct = (int) results.stream().filter(ItemResult::isCorrect).count();
        int independentCorrect = (int) results.stream()
                .filter(r -> r.isCorrect() && r.getSupportLevel() == SupportLevel.INDEPENDENT)
                .count();
        return new SessionCounts(s.getId(), s.getMedium(), s.getStatus(), s.getCompletedAt(), correct,
                independentCorrect);
    }

    private Assignment findTeacherAssignment(long teacherId, long assignmentId) {
        return assignmentRepository.findByIdAndClassroom_Teacher_Id(assignmentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.ASSIGNMENT_NOT_FOUND));
    }
}
