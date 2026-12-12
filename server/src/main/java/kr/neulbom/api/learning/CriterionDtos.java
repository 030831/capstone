package kr.neulbom.api.learning;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import kr.neulbom.api.learning.CriterionRules.CountedSession;
import kr.neulbom.api.learning.LearningDtos.ItemSetBrief;
import kr.neulbom.api.learning.ReviewRules.Review;

/**
 * 교사가 정하는 기준·복습 안내·학급의 "살펴볼 것" API 의 요청/응답 모양. 모두 교사용이며 학생용 응답에는 들어가지 않습니다.
 */
public final class CriterionDtos {

    private CriterionDtos() {
    }

    /**
     * 기준 정하기·고치기. minItems 의 위쪽 끝(그 묶음의 문항 수)은 묶음마다 달라서 서비스가 검사합니다.
     * reviewIntervalDays 는 비워 둘 수 있습니다(null).
     */
    public record CriterionRequest(
            @NotNull CriterionBasis basis,
            @NotNull @Min(1) Integer minItems,
            @NotNull @Min(1) @Max(10) Integer consecutiveSessions,
            @Min(1) @Max(365) Integer reviewIntervalDays) {
    }

    public record CriterionView(CriterionBasis basis, int minItems, int consecutiveSessions, Integer reviewIntervalDays,
            Instant updatedAt) {

        static CriterionView from(AssignmentCriterion c) {
            return c == null ? null
                    : new CriterionView(c.getBasis(), c.getMinItems(), c.getConsecutiveSessions(),
                            c.getReviewIntervalDays(), c.getUpdatedAt());
        }
    }

    /**
     * 학생이 받은 활동 하나와 기준 상태.
     *
     * @param completedSessions 마친 회차(마친 시각 순, 오래된 것부터). 진행 중인 회차는 들어 있지 않습니다
     * @param criterion         교사가 정한 기준(없으면 null)
     * @param criterionText     기준을 문장으로(기준이 없으면 null)
     * @param statusText        지금 상태 문장(판정 낱말 없음)
     * @param review            복습 안내(기준에 복습 간격이 없으면 null)
     */
    public record AssignmentProgress(long assignmentId, long studentId, AssignmentStatus status, Instant createdAt,
            int itemCount, ItemSetBrief itemSet, CriterionView criterion, List<CountedSession> completedSessions,
            CriterionStatus criterionStatus, String criterionText, String statusText, Review review) {
    }

    /** 학급의 "살펴볼 것" 목록. 판단이 아니라 사실 목록입니다. 없으면 items 가 빈 목록. */
    public record OverviewResponse(long classroomId, List<OverviewItem> items) {
    }

    /**
     * 살펴볼 것 한 줄. 화면이 바로 그 학생·회차로 갈 수 있게 번호를 함께 줍니다.
     *
     * @param sessionId 관련 회차(가장 최근에 마친 회차 등). 없으면 null
     * @param at        정렬에 쓴 시각(종류 안에서 최근 것이 먼저)
     */
    public record OverviewItem(OverviewKind kind, long studentId, String studentAlias, long assignmentId, Long sessionId,
            ItemSetBrief itemSet, String text, Instant at) {
    }

    /** 살펴볼 것의 종류. 이 순서대로 정렬합니다. */
    public enum OverviewKind {
        /** 교사가 정한 기준에 기록이 닿은 활동 */
        CRITERION_MET,
        /** 교사가 정한 복습 간격이 지난 활동 */
        REVIEW_DUE,
        /** 마친 회차 중 사람의 도움이 전부 "기록 없음"인 회차 */
        OBSERVATION_MISSING,
        /** 만든 지 하루(24시간)가 지났는데 마치지 않은 종이 회차 */
        PAPER_NOT_FINISHED
    }
}
