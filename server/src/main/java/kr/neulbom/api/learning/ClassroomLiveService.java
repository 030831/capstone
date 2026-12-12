package kr.neulbom.api.learning;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.learning.LearningDtos.ItemSetBrief;
import kr.neulbom.api.learning.LearningDtos.StudentSessionSummary;
import kr.neulbom.api.learning.LiveDtos.LiveItem;
import kr.neulbom.api.learning.LiveDtos.LivePaperSession;
import kr.neulbom.api.learning.LiveDtos.LiveResponse;
import kr.neulbom.api.learning.LiveDtos.LiveStudent;
import kr.neulbom.api.learning.LiveDtos.LiveWebSession;
import kr.neulbom.api.learning.LiveDtos.StudentRecordRow;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사: 학급 단위로 한 번에 읽는 조회 두 가지.
 * <ul>
 *   <li>{@link #live}: 수업 중 화면. 학생마다 진행 중인 회차와 사실 표시 두 가지(화면 도움말, 마지막 답 이후 시간)</li>
 *   <li>{@link #studentRecords}: 학생 목록 화면. 학생마다 받은 활동 수와 가장 최근 회차의 도장 줄</li>
 * </ul>
 * 교사 본인 학급이 아니면 404 입니다. 읽기만 하고 아무것도 바꾸지 않습니다. 학생 수만큼 쿼리를 보내지 않도록
 * 학급의 회차·문항 결과·제출 기록을 한 번에 읽어 메모리에서 나눕니다.
 */
@Service
@Transactional(readOnly = true)
public class ClassroomLiveService {

    private final ClassroomRepository classroomRepository;
    private final StudentRepository studentRepository;
    private final AssignmentRepository assignmentRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final SubmissionRepository submissionRepository;
    private final Clock clock;

    public ClassroomLiveService(ClassroomRepository classroomRepository, StudentRepository studentRepository,
            AssignmentRepository assignmentRepository, AttemptSessionRepository sessionRepository,
            ItemResultRepository itemResultRepository, SubmissionRepository submissionRepository, Clock clock) {
        this.classroomRepository = classroomRepository;
        this.studentRepository = studentRepository;
        this.assignmentRepository = assignmentRepository;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.submissionRepository = submissionRepository;
        this.clock = clock;
    }

    /** 수업 중 화면: 학급 학생 전부의 지금 상황(학생 번호 순, 서버는 정렬하지 않음). */
    public LiveResponse live(long teacherId, long classroomId) {
        checkOwned(teacherId, classroomId);
        Instant now = Instant.now(clock);
        // 보관한(active=false) 학생은 수업 중 화면에서 뺍니다. 기록·배정은 그대로 있습니다.
        List<Student> students = studentRepository.findByClassroomIdAndActiveTrueOrderByIdAsc(classroomId);
        Map<Long, Long> assignmentCounts = assignmentCounts(classroomId);

        List<AttemptSession> open = sessionRepository.findByAssignment_Classroom_IdAndStatusOrderByIdAsc(classroomId,
                SessionStatus.IN_PROGRESS);
        List<AttemptSession> web = open.stream().filter(s -> !s.isPaper()).toList();
        List<Long> webIds = web.stream().map(AttemptSession::getId).toList();
        // 문항 결과를 먼저 읽어 두면, 제출 기록에서 회차를 찾을 때 이미 읽은 결과를 다시 씁니다.
        Map<Long, List<ItemResult>> resultsBySession = webIds.isEmpty() ? Map.of()
                : itemResultRepository.findBySessionIdIn(webIds).stream()
                        .collect(Collectors.groupingBy(r -> r.getSession().getId()));
        Map<Long, List<Submission>> submissionsBySession = webIds.isEmpty() ? Map.of()
                : submissionRepository.findByItemResult_Session_IdInOrderByIdAsc(webIds).stream()
                        .collect(Collectors.groupingBy(s -> s.getItemResult().getSession().getId()));

        Map<Long, List<LiveWebSession>> webByStudent = web.stream()
                .collect(Collectors.groupingBy(s -> s.getStudent().getId(),
                        Collectors.mapping(s -> toWebSession(s, resultsBySession.getOrDefault(s.getId(), List.of()),
                                submissionsBySession.getOrDefault(s.getId(), List.of())), Collectors.toList())));
        Map<Long, AttemptSession> paperByStudent = open.stream()
                .filter(AttemptSession::isPaper)
                .collect(Collectors.toMap(s -> s.getStudent().getId(), Function.identity(),
                        (a, b) -> a.getId() > b.getId() ? a : b));

        List<LiveStudent> rows = students.stream().map(st -> {
            // 진행 중인 태블릿 회차가 여럿이면 가장 최근에 움직인(답을 낸, 없으면 시작한) 회차를 보여 줍니다.
            LiveWebSession w = latestWeb(webByStudent.getOrDefault(st.getId(), List.of()));
            AttemptSession p = paperByStudent.get(st.getId());
            LivePaperSession paper = p == null ? null
                    : new LivePaperSession(p.getId(), p.getAssignment().getId(), ItemSetBrief.from(p.getItemSet()),
                            p.getStartedAt());
            boolean hintOnCurrent = false;
            Long idle = null;
            if (w != null) {
                hintOnCurrent = w.currentItemId() != null && w.items().stream()
                        .anyMatch(i -> i.itemId() == w.currentItemId() && i.hintOpened());
                idle = Math.max(0, Duration.between(lastActivity(w), now).getSeconds());
            }
            return new LiveStudent(st.getId(), st.getAlias(), st.getAvatar(),
                    assignmentCounts.getOrDefault(st.getId(), 0L).intValue(), w, paper, hintOnCurrent, idle);
        }).toList();
        return new LiveResponse(classroomId, now, rows);
    }

    /** 학생 목록 화면: 학생마다 받은 활동 수와 가장 최근 회차(도장 줄 포함). */
    public List<StudentRecordRow> studentRecords(long teacherId, long classroomId) {
        checkOwned(teacherId, classroomId);
        List<Student> students = studentRepository.findByClassroomIdOrderByIdAsc(classroomId);
        Map<Long, Long> assignmentCounts = assignmentCounts(classroomId);
        List<Long> studentIds = students.stream().map(Student::getId).toList();
        // 학생마다 시작 시각이 가장 늦은 회차 하나(목록이 최신순이라 처음 나온 것).
        Map<Long, AttemptSession> latest = studentIds.isEmpty() ? Map.of()
                : sessionRepository.findByStudentIdInOrderByStartedAtDescIdDesc(studentIds).stream()
                        .collect(Collectors.toMap(s -> s.getStudent().getId(), Function.identity(), (a, b) -> a));
        List<Long> latestIds = latest.values().stream().map(AttemptSession::getId).toList();
        Map<Long, List<ItemResult>> results = latestIds.isEmpty() ? Map.of()
                : itemResultRepository.findBySessionIdIn(latestIds).stream()
                        .collect(Collectors.groupingBy(r -> r.getSession().getId()));
        return students.stream().map(st -> {
            AttemptSession s = latest.get(st.getId());
            StudentSessionSummary summary = s == null ? null
                    : StudentSessionSummary.from(s, results.getOrDefault(s.getId(), List.of()));
            return new StudentRecordRow(st.getId(), st.getAlias(), st.getAvatar(), st.hasPin(), st.isActive(),
                    assignmentCounts.getOrDefault(st.getId(), 0L).intValue(), summary);
        }).toList();
    }

    // ---------- 계산 ----------

    /**
     * 태블릿 회차 하나를 수업 중 화면 모양으로. 지금 풀 문항은 "마지막으로 답을 낸 문항을 아직 다 맞히지 않았으면 그 문항,
     * 아니면 아직 맞히지 않은 첫 문항"입니다(학생 화면은 문항을 순서대로 보여 주지만 앞 문항으로 돌아갈 수도 있어서).
     */
    static LiveWebSession toWebSession(AttemptSession s, List<ItemResult> results, List<Submission> submissions) {
        List<ItemResult> ordered = results.stream()
                .sorted(Comparator.comparingInt((ItemResult r) -> r.getItem().getSeq()))
                .toList();
        List<LiveItem> items = ordered.stream()
                .map(r -> new LiveItem(r.getItem().getId(), r.getItem().getLabel(), r.getStatus(), r.getSupportLevel(),
                        r.isHintOpened(), r.getWrongCount()))
                .toList();
        Submission last = submissions.isEmpty() ? null : submissions.get(submissions.size() - 1);
        Long current = null;
        if (last != null && !last.getItemResult().isCorrect()) {
            current = last.getItemResult().getItem().getId();
        } else {
            current = ordered.stream().filter(r -> !r.isCorrect()).findFirst().map(r -> r.getItem().getId())
                    .orElse(null);
        }
        Instant lastAnswered = last == null ? null : last.getSubmittedAt();
        return new LiveWebSession(s.getId(), s.getAssignment().getId(), ItemSetBrief.from(s.getItemSet()),
                s.getStartedAt(), items, current, lastAnswered);
    }

    /** 진행 중인 태블릿 회차가 여럿이면 가장 최근에 움직인 것(없으면 null). 수업 중 화면과 학생 미러링이 같은 기준을 씁니다. */
    static LiveWebSession latestWeb(List<LiveWebSession> sessions) {
        return sessions.stream().max(Comparator.comparing(ClassroomLiveService::lastActivity)).orElse(null);
    }

    /** 마지막으로 답을 낸 시각, 아직 답이 없으면 회차를 시작한 시각. */
    static Instant lastActivity(LiveWebSession w) {
        return w.lastAnsweredAt() != null ? w.lastAnsweredAt() : w.startedAt();
    }

    private Map<Long, Long> assignmentCounts(long classroomId) {
        return assignmentRepository.findByClassroomIdOrderByIdAsc(classroomId).stream()
                .collect(Collectors.groupingBy(a -> a.getStudent().getId(), Collectors.counting()));
    }

    private void checkOwned(long teacherId, long classroomId) {
        classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
    }
}
