package kr.neulbom.api.pipeline;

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
import kr.neulbom.api.pipeline.PipelineModels.AttemptAction;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.StageStatus;

/** 검증 실행 1건 안의 시도 회차별(1차·재시도) 상세 감사 로그. */
@Entity
@Table(name = "verification_logs")
public class VerificationLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "run_id", nullable = false)
    private VerificationRun run;

    @Enumerated(EnumType.STRING)
    @Column(name = "content_type", nullable = false, length = 30)
    private ContentType contentType;

    @Column(name = "attempt_no", nullable = false)
    private int attemptNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "rule_status", nullable = false, length = 20)
    private StageStatus ruleStatus;

    @Column(name = "rule_reason_code", length = 50)
    private String ruleReasonCode;

    @Column(name = "rule_detail", length = 500)
    private String ruleDetail;

    @Column(name = "rule_duration_ms", nullable = false)
    private int ruleDurationMs;

    @Enumerated(EnumType.STRING)
    @Column(name = "cross_status", nullable = false, length = 20)
    private StageStatus crossStatus;

    @Column(name = "cross_adapter", length = 120)
    private String crossAdapter;

    @Column(name = "cross_reason_code", length = 50)
    private String crossReasonCode;

    @Column(name = "cross_detail", length = 500)
    private String crossDetail;

    @Column(name = "cross_duration_ms", nullable = false)
    private int crossDurationMs;

    @Enumerated(EnumType.STRING)
    @Column(name = "attempt_action", nullable = false, length = 30)
    private AttemptAction attemptAction;

    @Column(name = "duration_ms", nullable = false)
    private int durationMs;

    @Column(name = "candidate_snapshot", nullable = false, length = 500)
    private String candidateSnapshot;

    @Column(name = "generation_duration_ms", nullable = false)
    private int generationDurationMs;

    @Column(name = "candidate_json", columnDefinition = "TEXT")
    private String candidateJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected VerificationLog() {
    }

    public VerificationLog(VerificationRun run, ContentType contentType, int attemptNo,
            StageStatus ruleStatus, String ruleReasonCode, String ruleDetail, int ruleDurationMs,
            StageStatus crossStatus, String crossAdapter, String crossReasonCode, String crossDetail, int crossDurationMs,
            AttemptAction attemptAction, int durationMs, String candidateSnapshot, int generationDurationMs,
            String candidateJson, Instant createdAt) {
        this.run = run;
        this.contentType = contentType;
        this.attemptNo = attemptNo;
        this.ruleStatus = ruleStatus;
        this.ruleReasonCode = ruleReasonCode;
        this.ruleDetail = truncate(ruleDetail, 500);
        this.ruleDurationMs = Math.max(0, ruleDurationMs);
        this.crossStatus = crossStatus;
        this.crossAdapter = truncate(crossAdapter, 120);
        this.crossReasonCode = crossReasonCode;
        this.crossDetail = truncate(crossDetail, 500);
        this.crossDurationMs = Math.max(0, crossDurationMs);
        this.attemptAction = attemptAction;
        this.durationMs = Math.max(0, durationMs);
        this.candidateSnapshot = truncate(candidateSnapshot, 500);
        this.generationDurationMs = Math.max(0, generationDurationMs);
        this.candidateJson = candidateJson;
        this.createdAt = createdAt;
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }

    public Long getId() {
        return id;
    }

    public VerificationRun getRun() {
        return run;
    }

    public ContentType getContentType() {
        return contentType;
    }

    public int getAttemptNo() {
        return attemptNo;
    }

    public StageStatus getRuleStatus() {
        return ruleStatus;
    }

    public String getRuleReasonCode() {
        return ruleReasonCode;
    }

    public String getRuleDetail() {
        return ruleDetail;
    }

    public int getRuleDurationMs() {
        return ruleDurationMs;
    }

    public StageStatus getCrossStatus() {
        return crossStatus;
    }

    public String getCrossAdapter() {
        return crossAdapter;
    }

    public String getCrossReasonCode() {
        return crossReasonCode;
    }

    public String getCrossDetail() {
        return crossDetail;
    }

    public int getCrossDurationMs() {
        return crossDurationMs;
    }

    public AttemptAction getAttemptAction() {
        return attemptAction;
    }

    public int getDurationMs() {
        return durationMs;
    }

    public String getCandidateSnapshot() {
        return candidateSnapshot;
    }

    public int getGenerationDurationMs() {
        return generationDurationMs;
    }

    public String getCandidateJson() {
        return candidateJson;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
