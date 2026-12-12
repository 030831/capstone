package kr.neulbom.api.learning;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.item.ItemRepository;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.learning.LearningDtos.CompleteRequest;
import kr.neulbom.api.learning.LearningDtos.CompleteResponse;
import kr.neulbom.api.learning.LearningDtos.ItemResultRow;
import kr.neulbom.api.learning.LearningDtos.PaperAnswerRequest;
import kr.neulbom.api.learning.LearningDtos.SessionDetailResponse;
import kr.neulbom.api.learning.LearningDtos.SupportLevelRequest;
import kr.neulbom.api.teacher.Teacher;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사가 기록하는 것: 종이 회차(만들기, 빈칸별 값 옮겨 적기, 마치기)와 사람의 도움 관찰 기록.
 * 교사 본인 학급의 자료가 아니면 모두 404 입니다.
 */
@Service
@Transactional
public class TeacherRecordingService {

    private final AssignmentRepository assignmentRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final PaperAnswerRepository paperAnswerRepository;
    private final ItemRepository itemRepository;
    private final TeacherRepository teacherRepository;
    private final TeacherLearningService learningService;
    private final ClassroomEventPublisher events;

    public TeacherRecordingService(AssignmentRepository assignmentRepository, AttemptSessionRepository sessionRepository,
            ItemResultRepository itemResultRepository, PaperAnswerRepository paperAnswerRepository,
            ItemRepository itemRepository, TeacherRepository teacherRepository, TeacherLearningService learningService,
            ClassroomEventPublisher events) {
        this.events = events;
        this.assignmentRepository = assignmentRepository;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.paperAnswerRepository = paperAnswerRepository;
        this.itemRepository = itemRepository;
        this.teacherRepository = teacherRepository;
        this.learningService = learningService;
    }

    // ---------- 종이 회차 ----------

    /** 종이 회차를 새로 만듭니다(부를 때마다 새 회차). 문항마다 "아직 입력 안 함" 결과 줄을 만듭니다. */
    public SessionDetailResponse createPaperSession(long teacherId, long assignmentId) {
        Assignment assignment = assignmentRepository.findByIdAndClassroom_Teacher_Id(assignmentId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.ASSIGNMENT_NOT_FOUND));
        if (assignment.isClosed()) {
            throw new NeulbomException(ErrorCode.ASSIGNMENT_CLOSED);
        }
        AttemptSession session = sessionRepository.save(AttemptSession.startPaper(assignment));
        for (Item item : itemRepository.findByItemSetIdOrderBySeqAsc(assignment.getItemSet().getId())) {
            itemResultRepository.save(new ItemResult(session, item));
        }
        events.publish(ClassroomEventType.PAPER_UPDATED, assignment.getClassroom().getId(), assignment.getStudent().getId(),
                session.getId(), null);
        return learningService.sessionDetail(teacherId, session.getId());
    }

    /**
     * 종이에 적은 값을 빈칸마다 채점해 저장합니다. 같은 회차·문항에 다시 부르면 줄이 늘지 않고 값이 바뀝니다.
     * 마친 회차에도 고칠 수 있습니다(교사가 나중에 정정).
     * <p>문항 결과 줄을 잠근 뒤(FOR UPDATE) 처리하므로 같은 문항에 동시에 두 번 와도 한 번에 하나씩 저장됩니다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ItemResultRow savePaperAnswer(long teacherId, long sessionId, long itemId, PaperAnswerRequest req) {
        AttemptSession session = learningService.findTeacherSession(teacherId, sessionId);
        if (!session.isPaper()) {
            throw new NeulbomException(ErrorCode.NOT_PAPER_SESSION);
        }
        ItemResult result = itemResultRepository.findForUpdate(sessionId, itemId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.ITEM_NOT_FOUND));
        Item item = result.getItem();
        List<Integer> values = req.values();
        if (values.size() != item.getBlanks().size()) {
            throw new NeulbomException(ErrorCode.PAPER_VALUE_COUNT_MISMATCH);
        }

        checkChoiceRange(item, values);

        GradingRules.PaperOutcome outcome = GradingRules.gradePaper(item, values);
        Teacher teacher = teacherRepository.getReferenceById(teacherId);
        Map<Integer, PaperAnswer> existing = paperAnswerRepository.findByItemResultIdOrderByBlankSeqAsc(result.getId())
                .stream().collect(Collectors.toMap(PaperAnswer::getBlankSeq, Function.identity()));
        for (int blankSeq = 0; blankSeq < values.size(); blankSeq++) {
            Integer written = values.get(blankSeq);
            boolean correct = outcome.correctPerBlank().get(blankSeq);
            PaperAnswer answer = existing.get(blankSeq);
            if (answer == null) {
                paperAnswerRepository.save(new PaperAnswer(result, blankSeq, written, correct, teacher));
            } else {
                answer.rewrite(written, correct, teacher); // 이미 있는 줄은 값만 바꿉니다(UNIQUE(item_result_id, blank_seq)).
            }
        }
        result.updateFromPaper(outcome);
        paperAnswerRepository.flush();
        events.publish(ClassroomEventType.PAPER_UPDATED, session.getAssignment().getClassroom().getId(),
                session.getStudent().getId(), sessionId, itemId);
        return learningService.rowOf(result);
    }

    /**
     * 선택형 빈칸에 적은 값은 보기 번호(1부터)여야 합니다. 범위(1~보기 수) 밖이면 저장하지 않고 400 으로 고칠 방법을 알려 줍니다.
     * 저장 전에 모든 칸을 확인하므로 한 칸이라도 틀리면 아무것도 바뀌지 않습니다.
     */
    private static void checkChoiceRange(Item item, List<Integer> values) {
        for (int i = 0; i < values.size(); i++) {
            Integer written = values.get(i);
            ItemBlank blank = item.blankAt(i);
            if (written == null || blank == null || !blank.isChoice()) {
                continue;
            }
            int count = blank.getOptions().size();
            if (written < 1 || written > count) {
                throw new NeulbomException(ErrorCode.PAPER_OPTION_OUT_OF_RANGE,
                        item.getLabel() + "에 적은 " + KoreanText.topic(String.valueOf(written)) + " 보기 번호가 아닙니다. 보기 번호는 1부터 " + count
                                + "까지입니다. 종이에 적힌 번호를 확인해 다시 입력해 주세요.");
            }
        }
    }

    /** 종이 회차를 마칩니다. 학생이 종이에 표시한 "혼자서/도움을 받아"를 교사가 옮겨 적습니다(고르지 않아도 됨). */
    public CompleteResponse completePaperSession(long teacherId, long sessionId, CompleteRequest req) {
        AttemptSession session = learningService.findTeacherSession(teacherId, sessionId);
        if (!session.isPaper()) {
            throw new NeulbomException(ErrorCode.NOT_PAPER_SESSION); // 태블릿 회차는 학생이 마칩니다.
        }
        if (session.isCompleted()) {
            throw new NeulbomException(ErrorCode.SESSION_COMPLETED);
        }
        session.complete(req == null ? null : req.selfReport());
        events.publish(ClassroomEventType.SESSION_COMPLETED, session.getAssignment().getClassroom().getId(),
                session.getStudent().getId(), sessionId, null);
        return new CompleteResponse(session.getId(), session.getStatus(), session.getSelfReport(), session.getCompletedAt());
    }

    // ---------- 사람의 도움 관찰 ----------

    /**
     * 문항 하나에 사람의 도움 관찰을 기록합니다. 태블릿·종이 회차 모두, 마친 회차에도 쓸 수 있습니다.
     * NOT_OBSERVED 로 되돌리면 기록한 교사·시각이 비워집니다. 화면 도움말(hint_opened)은 바꾸지 않습니다.
     */
    public ItemResultRow recordSupport(long teacherId, long sessionId, long itemId, SupportLevelRequest req) {
        AttemptSession session = learningService.findTeacherSession(teacherId, sessionId);
        ItemResult result = itemResultRepository.findForUpdate(sessionId, itemId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.ITEM_NOT_FOUND));
        result.recordSupport(req.supportLevel(), teacherRepository.getReferenceById(teacherId));
        events.publish(ClassroomEventType.SUPPORT_RECORDED, session.getAssignment().getClassroom().getId(),
                session.getStudent().getId(), sessionId, itemId);
        return learningService.rowOf(result);
    }
}
