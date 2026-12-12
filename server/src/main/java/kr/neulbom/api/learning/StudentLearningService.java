package kr.neulbom.api.learning;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemDtos.UnitView;
import kr.neulbom.api.item.ItemRepository;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.learning.LearningDtos.CompleteRequest;
import kr.neulbom.api.learning.LearningDtos.CompleteResponse;
import kr.neulbom.api.learning.LearningDtos.ItemProgress;
import kr.neulbom.api.learning.LearningDtos.StudentAssignmentResponse;
import kr.neulbom.api.learning.LearningDtos.StudentItemView;
import kr.neulbom.api.learning.LearningDtos.StudentSessionResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** 학생: 내 활동 보기, 회차 시작/이어 하기, 회차 마치기. 학생 본인의 자료가 아니면 모두 404 입니다. */
@Service
@Transactional
public class StudentLearningService {

    private final AssignmentRepository assignmentRepository;
    private final AttemptSessionRepository sessionRepository;
    private final ItemResultRepository itemResultRepository;
    private final ItemRepository itemRepository;
    private final SubmissionRepository submissionRepository;
    private final ClassroomEventPublisher events;

    public StudentLearningService(AssignmentRepository assignmentRepository, AttemptSessionRepository sessionRepository,
            ItemResultRepository itemResultRepository, ItemRepository itemRepository,
            SubmissionRepository submissionRepository, ClassroomEventPublisher events) {
        this.events = events;
        this.assignmentRepository = assignmentRepository;
        this.sessionRepository = sessionRepository;
        this.itemResultRepository = itemResultRepository;
        this.itemRepository = itemRepository;
        this.submissionRepository = submissionRepository;
    }

    /** 나에게 온 활동(진행 중인 것만). */
    @Transactional(readOnly = true)
    public List<StudentAssignmentResponse> myAssignments(long studentId) {
        Map<Long, Long> itemCounts = new HashMap<>();
        for (Object[] row : itemRepository.countItemsPerSet()) {
            itemCounts.put((Long) row[0], (Long) row[1]);
        }
        return assignmentRepository.findByStudentIdAndStatusOrderByIdAsc(studentId, AssignmentStatus.ACTIVE).stream()
                .map(a -> new StudentAssignmentResponse(a.getId(), a.getItemSet().getId(), a.getItemSet().getCode(),
                        a.getItemSet().getDan(), a.getItemSet().isVariant(), itemCounts.getOrDefault(a.getItemSet().getId(), 0L),
                        a.getStatus(), UnitView.from(a.getItemSet().getUnit()), a.getItemSet().getTitle()))
                .toList();
    }

    /**
     * 진행 중인 태블릿(WEB) 회차가 있으면 그것을, 없으면 새로 만들어 돌려줍니다.
     * <p>활동 줄을 잠근 뒤(FOR UPDATE) 회차를 찾으므로, "시작"이 동시에 두 번 와도 회차는 하나만 생깁니다.
     * READ_COMMITTED 로 두어서, 잠금을 기다린 뒤에는 먼저 끝난 요청이 만든 회차가 보이게 합니다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public StudentSessionResponse startOrResume(long studentId, long assignmentId) {
        Assignment assignment = assignmentRepository.findMineForUpdate(assignmentId, studentId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.ASSIGNMENT_NOT_FOUND));
        if (assignment.isClosed()) {
            throw new NeulbomException(ErrorCode.ASSIGNMENT_CLOSED);
        }

        List<Item> items = itemRepository.findByItemSetIdOrderBySeqAsc(assignment.getItemSet().getId());
        AttemptSession session = sessionRepository
                .findFirstByAssignmentIdAndMediumAndStatusOrderByIdDesc(assignmentId, Medium.WEB, SessionStatus.IN_PROGRESS)
                .orElse(null);
        if (session == null) {
            session = sessionRepository.save(AttemptSession.startWeb(assignment));
            // 문항마다 "아직 안 푼" 결과 줄을 미리 만들어 둡니다.
            for (Item item : items) {
                itemResultRepository.save(new ItemResult(session, item));
            }
        } else {
            var existingIds = itemResultRepository.findBySessionIdOrderByItemSeqAsc(session.getId()).stream()
                    .map(r -> r.getItem().getId())
                    .collect(Collectors.toSet());
            for (Item item : items) {
                if (!existingIds.contains(item.getId())) {
                    itemResultRepository.save(new ItemResult(session, item));
                }
            }
        }

        // 교사 화면에 "학생이 회차를 시작/다시 시작했다"를 알립니다(커밋 뒤에 전송).
        events.publish(ClassroomEventType.SESSION_STARTED, assignment.getClassroom().getId(), studentId, session.getId(), null);

        // 이어 하기: 제출 기록을 문항 결과별로 나눠, 맞힌 값·틀린 값을 계산합니다(ItemProgress.from).
        Map<Long, List<Submission>> historyByResult = submissionRepository
                .findByItemResult_Session_IdOrderByIdAsc(session.getId()).stream()
                .collect(Collectors.groupingBy(s -> s.getItemResult().getId()));
        List<ItemProgress> results = itemResultRepository.findBySessionIdOrderByItemSeqAsc(session.getId()).stream()
                .map(r -> ItemProgress.from(r, historyByResult.getOrDefault(r.getId(), List.of())))
                .toList();
        return new StudentSessionResponse(session.getId(), assignment.getId(), assignment.getItemSet().getCode(),
                assignment.getItemSet().getDan(), assignment.getItemSet().isVariant(),
                session.getMedium(), session.getStatus(), session.getStartedAt(),
                UnitView.from(assignment.getItemSet().getUnit()),
                items.stream().map(StudentItemView::from).toList(), results);
    }

    public CompleteResponse complete(long studentId, long sessionId, CompleteRequest req) {
        AttemptSession session = sessionRepository.findByIdAndStudentId(sessionId, studentId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.SESSION_NOT_FOUND));
        if (session.isPaper()) {
            throw new NeulbomException(ErrorCode.NOT_WEB_SESSION); // 종이 회차는 교사가 마칩니다.
        }
        if (session.isCompleted()) {
            throw new NeulbomException(ErrorCode.SESSION_COMPLETED);
        }
        session.complete(req == null ? null : req.selfReport());
        events.publish(ClassroomEventType.SESSION_COMPLETED, session.getAssignment().getClassroom().getId(), studentId,
                session.getId(), null);
        return new CompleteResponse(session.getId(), session.getStatus(), session.getSelfReport(), session.getCompletedAt());
    }
}
