package kr.neulbom.api.learning;

import java.util.List;
import java.util.Optional;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.learning.LearningDtos.SubmitRequest;
import kr.neulbom.api.learning.LearningDtos.SubmitResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 답 하나를 채점하고 기록하는 트랜잭션. 바깥에서 {@link SubmissionService} 가 부릅니다.
 * (DB 제약 위반을 잡으려면 트랜잭션 바깥에서 잡아야 해서 클래스를 둘로 나눴습니다.)
 */
@Service
public class SubmissionGrader {

    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final SubmissionRepository submissionRepository;
    private final ClassroomEventPublisher events;

    public SubmissionGrader(AttemptSessionRepository sessionRepository, ItemResultRepository itemResultRepository,
            SubmissionRepository submissionRepository, ClassroomEventPublisher events) {
        this.events = events;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.submissionRepository = submissionRepository;
    }

    /**
     * 채점 순서: 회차 확인 → 문항 결과 줄 잠금 → 같은 요청 번호 확인 → 요청 검사 → 기록 저장 → 결과 계산.
     * <p>문항 결과 줄을 먼저 잠그므로 같은 문항에 대한 요청은 한 번에 하나씩 처리됩니다. READ_COMMITTED 로 두어서,
     * 잠금을 기다린 요청은 먼저 끝난 요청이 저장한 기록을 볼 수 있습니다(그래서 같은 요청 번호면 2단계에서 걸러짐).
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SubmitResponse grade(long studentId, long sessionId, long itemId, SubmitRequest req) {
        AttemptSession session = findMySession(studentId, sessionId);
        if (session.isPaper()) {
            throw new NeulbomException(ErrorCode.NOT_WEB_SESSION); // 종이 회차는 교사가 결과를 옮겨 적습니다.
        }
        ItemResult result = itemResultRepository.findForUpdate(sessionId, itemId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.ITEM_NOT_FOUND)); // 이 회차 묶음에 없는 문항

        // 1) 같은 요청 번호가 이미 저장돼 있으면 새로 채점하지 않고 처음 응답을 다시 만들어 돌려줍니다.
        Optional<Submission> earlier = submissionRepository.findByClientRequestId(req.clientRequestId());
        if (earlier.isPresent()) {
            return replayOf(earlier.get(), sessionId, itemId);
        }

        // 2) 요청 검사
        if (session.isCompleted()) {
            throw new NeulbomException(ErrorCode.SESSION_COMPLETED);
        }
        if (result.isCorrect()) {
            throw new NeulbomException(ErrorCode.ITEM_ALREADY_CORRECT);
        }
        if (req.blankSeq() != result.getCurrentBlank()) {
            throw new NeulbomException(ErrorCode.WRONG_BLANK_ORDER);
        }
        Item item = result.getItem();
        ItemBlank blank = item.blankAt(req.blankSeq());
        if (!blank.hasOption(req.value())) {
            throw new NeulbomException(ErrorCode.NOT_AN_OPTION);
        }

        // 3) 채점하고 기록합니다. 같은 빈칸의 몇 번째 시도인지 세어 attempt_no 로 저장합니다.
        //    그래도 다른 요청과 client_request_id 나 attempt_no 가 겹치면 DB UNIQUE 제약이 막고,
        //    DataIntegrityViolationException 이 나서 이 트랜잭션은 통째로 취소됩니다({@link SubmissionService} 가 처리).
        boolean correct = blank.isCorrect(req.value());
        int attemptNo = submissionRepository.countByItemResultIdAndBlankSeq(result.getId(), req.blankSeq()) + 1;
        Submission saved = submissionRepository.saveAndFlush(
                new Submission(result, req.blankSeq(), attemptNo, req.value(), correct, req.clientRequestId()));

        // 4) 기록 전체로 결과를 계산하고, 문항 결과(요약)를 그 값으로 바꿉니다.
        List<Submission> history = submissionRepository.findByItemResultIdOrderByIdAsc(result.getId());
        GradingRules.Outcome outcome = GradingRules.outcomeAfter(item, history, saved);
        result.update(outcome, req.tapCount());
        // 새 제출이 저장됐을 때만(같은 요청 번호의 재전송은 위에서 이미 돌아갔음) 교사 화면에 알립니다. 정답·보기 값은 싣지 않습니다.
        events.publish(ClassroomEventType.ANSWER_SUBMITTED, session.getAssignment().getClassroom().getId(), studentId,
                sessionId, itemId);
        return SubmitResponse.from(outcome);
    }

    /** 이미 저장된 요청 번호면 처음 응답을 다시 만들어 돌려줍니다. 없으면 빈 값. */
    @Transactional(readOnly = true)
    public Optional<SubmitResponse> replay(long studentId, long sessionId, long itemId, String clientRequestId) {
        findMySession(studentId, sessionId);
        return submissionRepository.findByClientRequestId(clientRequestId).map(s -> replayOf(s, sessionId, itemId));
    }

    private SubmitResponse replayOf(Submission earlier, long sessionId, long itemId) {
        ItemResult result = earlier.getItemResult();
        boolean sameTarget = result.getSession().getId() == sessionId && result.getItem().getId() == itemId;
        if (!sameTarget) {
            // 다른 회차·문항에 이미 쓴 요청 번호입니다. 그 기록의 내용은 알려 주지 않습니다.
            throw new NeulbomException(ErrorCode.CLIENT_REQUEST_ID_REUSED);
        }
        List<Submission> history = submissionRepository.findByItemResultIdOrderByIdAsc(result.getId());
        return SubmitResponse.from(GradingRules.outcomeAfter(result.getItem(), history, earlier));
    }

    private AttemptSession findMySession(long studentId, long sessionId) {
        return sessionRepository.findByIdAndStudentId(sessionId, studentId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.SESSION_NOT_FOUND));
    }
}
