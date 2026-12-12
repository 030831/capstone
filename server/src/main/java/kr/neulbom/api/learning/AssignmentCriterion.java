package kr.neulbom.api.learning;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import kr.neulbom.api.teacher.Teacher;

/**
 * 교사가 "학생에게 준 활동" 하나에 정한 기준(활동마다 하나, UNIQUE(assignment_id)).
 * 서비스는 기록이 이 기준에 닿았는지만 계산합니다({@link CriterionRules}). 기준을 정하는 것도, 다음에 무엇을 할지
 * 정하는 것도 교사입니다.
 */
@Entity
@Table(name = "assignment_criteria")
public class AssignmentCriterion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assignment_id", nullable = false)
    private Assignment assignment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CriterionBasis basis;

    @Column(name = "min_items", nullable = false)
    private int minItems;

    @Column(name = "consecutive_sessions", nullable = false)
    private int consecutiveSessions;

    /** 복습 간격(일). 정하지 않았으면 null. */
    @Column(name = "review_interval_days")
    private Integer reviewIntervalDays;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "set_by", nullable = false)
    private Teacher setBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AssignmentCriterion() {
    }

    public AssignmentCriterion(Assignment assignment, CriterionBasis basis, int minItems, int consecutiveSessions,
            Integer reviewIntervalDays, Teacher setBy) {
        this.assignment = assignment;
        change(basis, minItems, consecutiveSessions, reviewIntervalDays, setBy);
    }

    /** 기준을 고칩니다(같은 줄의 값만 바뀜). */
    public void change(CriterionBasis basis, int minItems, int consecutiveSessions, Integer reviewIntervalDays,
            Teacher setBy) {
        this.basis = basis;
        this.minItems = minItems;
        this.consecutiveSessions = consecutiveSessions;
        this.reviewIntervalDays = reviewIntervalDays;
        this.setBy = setBy;
        this.updatedAt = Instant.now();
    }

    /** 계산 규칙에 넘길 값만 꺼냅니다. */
    public CriterionRules.Criterion toRule() {
        return new CriterionRules.Criterion(basis, minItems, consecutiveSessions, reviewIntervalDays);
    }

    public Long getId() {
        return id;
    }

    public Assignment getAssignment() {
        return assignment;
    }

    public CriterionBasis getBasis() {
        return basis;
    }

    public int getMinItems() {
        return minItems;
    }

    public int getConsecutiveSessions() {
        return consecutiveSessions;
    }

    public Integer getReviewIntervalDays() {
        return reviewIntervalDays;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
