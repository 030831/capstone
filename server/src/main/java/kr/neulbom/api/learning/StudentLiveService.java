package kr.neulbom.api.learning;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.item.ItemBlankOption;
import kr.neulbom.api.learning.LearningDtos.ItemSetBrief;
import kr.neulbom.api.learning.LiveDtos.LivePaperSession;
import kr.neulbom.api.learning.LiveDtos.LiveWebSession;
import kr.neulbom.api.learning.LiveDtos.StudentLiveCurrent;
import kr.neulbom.api.learning.LiveDtos.StudentLiveItem;
import kr.neulbom.api.learning.LiveDtos.StudentLiveResponse;
import kr.neulbom.api.learning.LiveDtos.StudentLiveSession;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사: 학생 한 명의 지금 태블릿 화면(미러링). 읽기만 합니다. 교사 본인 학급의 학생이 아니면 404.
 * <p>"지금 풀 문항"과 "진행 중 회차가 여럿일 때 고르는 기준"은 수업 중 화면({@link ClassroomLiveService})과 같은 코드를 씁니다.
 * promptStage 는 학생 앱 src/student/logic.js 의 visualPromptStage 와 같은 규칙입니다.
 * 보관한 학생은 회차 정보 없이(active=false) 돌려줍니다.
 */
@Service
@Transactional(readOnly = true)
public class StudentLiveService {

    private final StudentRepository studentRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final SubmissionRepository submissionRepository;
    private final Clock clock;

    public StudentLiveService(StudentRepository studentRepository, AttemptSessionRepository sessionRepository,
            ItemResultRepository itemResultRepository, SubmissionRepository submissionRepository, Clock clock) {
        this.studentRepository = studentRepository;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.submissionRepository = submissionRepository;
        this.clock = clock;
    }

    public StudentLiveResponse studentLive(long teacherId, long studentId) {
        Student st = studentRepository.findByIdAndClassroom_Teacher_Id(studentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
        Instant now = Instant.now(clock);
        long classroomId = st.getClassroom().getId();
        if (!st.isActive()) {
            return new StudentLiveResponse(st.getId(), st.getAlias(), st.getAvatar(), false, classroomId, now, null, null);
        }

        List<AttemptSession> open = sessionRepository.findByStudentIdAndStatusOrderByIdAsc(studentId,
                SessionStatus.IN_PROGRESS);
        Map<Long, LiveWebSession> webById = new LinkedHashMap<>();
        Map<Long, List<ItemResult>> resultsBySession = new LinkedHashMap<>();
        Map<Long, List<Submission>> submissionsBySession = new LinkedHashMap<>();
        for (AttemptSession s : open) {
            if (s.isPaper()) {
                continue;
            }
            List<ItemResult> results = itemResultRepository.findBySessionIdOrderByItemSeqAsc(s.getId());
            List<Submission> submissions = submissionRepository.findByItemResult_Session_IdOrderByIdAsc(s.getId());
            resultsBySession.put(s.getId(), results);
            submissionsBySession.put(s.getId(), submissions);
            webById.put(s.getId(), ClassroomLiveService.toWebSession(s, results, submissions));
        }
        LiveWebSession chosen = ClassroomLiveService.latestWeb(new ArrayList<>(webById.values()));
        StudentLiveSession session = chosen == null ? null
                : buildSession(chosen, resultsBySession.get(chosen.sessionId()),
                        submissionsBySession.get(chosen.sessionId()), now);

        AttemptSession paper = open.stream().filter(AttemptSession::isPaper)
                .max(Comparator.comparingLong(AttemptSession::getId)).orElse(null);
        LivePaperSession paperSession = paper == null ? null
                : new LivePaperSession(paper.getId(), paper.getAssignment().getId(), ItemSetBrief.from(paper.getItemSet()),
                        paper.getStartedAt());
        return new StudentLiveResponse(st.getId(), st.getAlias(), st.getAvatar(), true, classroomId, now, session,
                paperSession);
    }

    private static StudentLiveSession buildSession(LiveWebSession w, List<ItemResult> results,
            List<Submission> submissions, Instant now) {
        List<ItemResult> ordered = results.stream()
                .sorted(Comparator.comparingInt((ItemResult r) -> r.getItem().getSeq())).toList();
        List<StudentLiveItem> items = ordered.stream()
                .map(r -> new StudentLiveItem(r.getItem().getId(), r.getItem().getSeq(), r.getItem().getLabel(),
                        r.getStatus(), r.getSupportLevel(), r.isHintOpened(), r.getWrongCount()))
                .toList();
        int currentIndex = items.size();
        StudentLiveCurrent current = null;
        if (w.currentItemId() != null) {
            for (int i = 0; i < ordered.size(); i++) {
                if (ordered.get(i).getItem().getId().equals(w.currentItemId())) {
                    currentIndex = i;
                    current = buildCurrent(ordered.get(i), submissions);
                    break;
                }
            }
        }
        Instant last = ClassroomLiveService.lastActivity(w);
        long idle = Math.max(0, Duration.between(last, now).getSeconds());
        return new StudentLiveSession(w.sessionId(), w.assignmentId(), w.itemSet(), w.startedAt(), w.lastAnsweredAt(), idle,
                items.size(), currentIndex, items, current);
    }

    private static StudentLiveCurrent buildCurrent(ItemResult r, List<Submission> sessionSubmissions) {
        Item item = r.getItem();
        List<Submission> mine = sessionSubmissions.stream()
                .filter(s -> s.getItemResult().getId().equals(r.getId())).toList();
        int blankSeq = r.getCurrentBlank();
        // 학생 앱이 이어 하기 때 복원하는 값과 같게: 지금 빈칸에서 틀리게 고른 값(낸 순서, 중복 없음).
        List<Integer> tried = new ArrayList<>(mine.stream()
                .filter(s -> !s.isCorrect() && s.getBlankSeq() == blankSeq)
                .map(Submission::getChosenValue).collect(Collectors.toCollection(LinkedHashSet::new)));
        List<Submission> solved = mine.stream().filter(Submission::isCorrect)
                .sorted(Comparator.comparingInt(Submission::getBlankSeq)).toList();
        ItemBlank blank = item.blankAt(blankSeq);
        List<Integer> optionValues = blank == null ? List.of()
                : blank.getOptions().stream().map(ItemBlankOption::getValue).toList();
        Map<String, List<Integer>> triedByBlank = new LinkedHashMap<>();
        triedByBlank.put(String.valueOf(blankSeq), tried);
        return new StudentLiveCurrent(item.getId(), item.getSeq(), item.getLabel(), item.getKind(), item.getForm(),
                blankSeq, triedByBlank, solved.stream().map(Submission::getBlankSeq).toList(),
                solved.stream().map(Submission::getChosenValue).toList(), promptStage(optionValues, tried),
                r.isHintOpened(), r.getWrongCount(), r.getSupportLevel());
    }

    /**
     * 학생 앱 visualPromptStage 와 같은 규칙. 현재 빈칸에서 틀린 보기가 0개면 none, 아직 고르지 않은 보기가 1개면
     * highlight_last, 그 밖에는 narrow.
     */
    static String promptStage(List<Integer> optionValues, List<Integer> triedValues) {
        if (triedValues.isEmpty()) {
            return "none";
        }
        long remaining = optionValues.stream().filter(v -> !triedValues.contains(v)).count();
        return remaining == 1 ? "highlight_last" : "narrow";
    }
}
