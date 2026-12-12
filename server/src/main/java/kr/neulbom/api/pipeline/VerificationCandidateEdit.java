package kr.neulbom.api.pipeline;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 교사 인라인 문구 다듬기 시도 1건(V9). 1차 코드 규칙에 막힌 시도도 applied=false 로 남깁니다.
 * 전·후 후보는 {@link CandidateJson} 형식(questionText, options, answerIndex, imageTag, rationale)입니다.
 */
@Entity
@Table(name = "verification_candidate_edits")
public class VerificationCandidateEdit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "run_id", nullable = false)
    private Long runId;

    @Column(name = "teacher_id", nullable = false)
    private Long teacherId;

    @Column(name = "before_json", nullable = false, columnDefinition = "TEXT")
    private String beforeJson;

    @Column(name = "after_json", nullable = false, columnDefinition = "TEXT")
    private String afterJson;

    @Column(nullable = false)
    private boolean applied;

    @Column(name = "rule_status", nullable = false, length = 20)
    private String ruleStatus;

    @Column(name = "rule_reason_code", length = 50)
    private String ruleReasonCode;

    @Column(name = "rule_detail", length = 500)
    private String ruleDetail;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected VerificationCandidateEdit() {
    }

    public VerificationCandidateEdit(Long runId, Long teacherId, String beforeJson, String afterJson, boolean applied,
            String ruleStatus, String ruleReasonCode, String ruleDetail, Instant createdAt) {
        this.runId = runId;
        this.teacherId = teacherId;
        this.beforeJson = beforeJson;
        this.afterJson = afterJson;
        this.applied = applied;
        this.ruleStatus = ruleStatus;
        this.ruleReasonCode = ruleReasonCode;
        this.ruleDetail = ruleDetail == null ? null
                : (ruleDetail.length() <= 500 ? ruleDetail : ruleDetail.substring(0, 499) + "…");
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getRunId() {
        return runId;
    }

    public Long getTeacherId() {
        return teacherId;
    }

    public String getBeforeJson() {
        return beforeJson;
    }

    public String getAfterJson() {
        return afterJson;
    }

    public boolean isApplied() {
        return applied;
    }

    public String getRuleStatus() {
        return ruleStatus;
    }

    public String getRuleReasonCode() {
        return ruleReasonCode;
    }

    public String getRuleDetail() {
        return ruleDetail;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
