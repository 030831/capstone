package kr.neulbom.api.learning;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.common.ClockConfig;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.learning.CriterionDtos.AssignmentProgress;
import kr.neulbom.api.learning.CriterionDtos.OverviewItem;
import kr.neulbom.api.learning.CriterionDtos.OverviewKind;
import kr.neulbom.api.learning.CriterionDtos.OverviewResponse;
import kr.neulbom.api.learning.CriterionRules.CountedSession;
import kr.neulbom.api.learning.LearningDtos.ItemSetBrief;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사: 학급의 "살펴볼 것" 목록. 학생을 판단하지 않고, 교사가 들여다볼 만한 기록 사실만 모읍니다.
 * <ul>
 *   <li>CRITERION_MET: 교사가 정한 기준에 기록이 닿은 활동</li>
 *   <li>REVIEW_DUE: 교사가 정한 복습 간격이 지난 활동</li>
 *   <li>OBSERVATION_MISSING: 마친 회차 중 사람의 도움이 전부 "기록 없음"인 회차</li>
 *   <li>PAPER_NOT_FINISHED: 만든 지 하루(24시간)가 지났는데 마치지 않은 종이 회차</li>
 * </ul>
 * 정렬은 종류 순서 → 같은 종류 안에서는 최근 것이 먼저입니다.
 */
@Service
@Transactional(readOnly = true)
public class ClassroomOverviewService {

    /** 종이 회차를 "마치지 않은 채 오래됨"으로 보는 시간. */
    static final Duration PAPER_STALE_AFTER = Duration.ofDays(1);

    private final ClassroomRepository classroomRepository;
    private final AssignmentRepository assignmentRepository;
    private final CriterionService criterionService;
    private final Clock clock;

    public ClassroomOverviewService(ClassroomRepository classroomRepository, AssignmentRepository assignmentRepository,
            CriterionService criterionService, Clock clock) {
        this.classroomRepository = classroomRepository;
        this.assignmentRepository = assignmentRepository;
        this.criterionService = criterionService;
        this.clock = clock;
    }

    public OverviewResponse overview(long teacherId, long classroomId) {
        classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
        List<Assignment> assignments = assignmentRepository.findByClassroomIdOrderByIdAsc(classroomId);
        CriterionService.ActivityRecords records = criterionService.load(assignments);
        Instant now = Instant.now(clock);

        List<OverviewItem> items = new ArrayList<>();
        for (Assignment a : assignments) {
            AssignmentProgress p = criterionService.progressOf(a, records, now);
            ItemSetBrief set = p.itemSet();
            long studentId = a.getStudent().getId();
            String alias = a.getStudent().getAlias();
            CountedSession last = p.completedSessions().isEmpty() ? null
                    : p.completedSessions().get(p.completedSessions().size() - 1);

            if (p.criterionStatus() == CriterionStatus.MET) {
                items.add(new OverviewItem(OverviewKind.CRITERION_MET, studentId, alias, a.getId(), last.sessionId(), set,
                        p.statusText(), last.completedAt()));
            }
            if (p.review() != null && p.review().due()) {
                items.add(new OverviewItem(OverviewKind.REVIEW_DUE, studentId, alias, a.getId(), last.sessionId(), set,
                        ReviewRules.dueText(p.review()), last.completedAt()));
            }
            for (AttemptSession s : records.sessionsOf(a)) {
                List<ItemResult> results = records.resultsOf(s);
                if (s.isCompleted() && !results.isEmpty()
                        && results.stream().allMatch(r -> r.getSupportLevel() == SupportLevel.NOT_OBSERVED)) {
                    items.add(new OverviewItem(OverviewKind.OBSERVATION_MISSING, studentId, alias, a.getId(), s.getId(),
                            set, "도움 여부가 기록되지 않은 회차입니다.", s.getCompletedAt()));
                }
                Duration age = Duration.between(s.getStartedAt(), now);
                if (s.isPaper() && !s.isCompleted() && age.compareTo(PAPER_STALE_AFTER) >= 0) {
                    // 문장의 "n일"은 복습 안내와 같게 한국 날짜로 셉니다(24시간이 지났으면 날짜도 1 이상 차이 남).
                    long days = ChronoUnit.DAYS.between(LocalDate.ofInstant(s.getStartedAt(), ClockConfig.SEOUL),
                            LocalDate.ofInstant(now, ClockConfig.SEOUL));
                    items.add(new OverviewItem(OverviewKind.PAPER_NOT_FINISHED, studentId, alias, a.getId(), s.getId(),
                            set, "만든 지 " + days + "일 지났지만 마치지 않은 종이 회차입니다.", s.getStartedAt()));
                }
            }
        }
        items.sort(Comparator.comparing(OverviewItem::kind)
                .thenComparing(OverviewItem::at, Comparator.nullsLast(Comparator.reverseOrder())));
        return new OverviewResponse(classroomId, items);
    }
}
