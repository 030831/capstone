package kr.neulbom.api.pipeline;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FaultType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;

/** 생성 후보 1건의 전체 다단계 검증·자동 복구 실행 기록. */
@Entity
@Table(name = "verification_runs")
public class VerificationRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "run_uid", nullable = false, length = 40)
    private String runUid;

    @Enumerated(EnumType.STRING)
    @Column(name = "content_type", nullable = false, length = 30)
    private ContentType contentType;

    @Column(name = "fact_id", length = 60)
    private String factId;

    @Column(name = "risk_flag", nullable = false, length = 1)
    private String riskFlag;

    @Enumerated(EnumType.STRING)
    @Column(name = "fault_type", length = 40)
    private FaultType faultType;

    @Column(name = "max_retries", nullable = false)
    private int maxRetries;

    @Column(name = "total_attempts", nullable = false)
    private int totalAttempts;

    @Enumerated(EnumType.STRING)
    @Column(name = "final_action", nullable = false, length = 30)
    private FinalAction finalAction;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_state", nullable = false, length = 30)
    private ApprovalState approvalState;

    @Column(name = "blocked_stage", length = 20)
    private String blockedStage;

    @Column(name = "primary_reason_code", length = 50)
    private String primaryReasonCode;

    @Column(name = "before_summary", nullable = false, length = 500)
    private String beforeSummary;

    @Column(name = "after_summary", nullable = false, length = 500)
    private String afterSummary;

    @Column(name = "total_duration_ms", nullable = false)
    private int totalDurationMs;

    @Column(name = "created_by")
    private Long createdBy;

    /** 실행을 소유한 교사. null 이면 시더가 넣은 공용 실측 샘플(모든 교사가 읽기만 함). */
    @Column(name = "teacher_id")
    private Long teacherId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "final_question_text", length = 500)
    private String finalQuestionText;

    @Column(name = "final_image_tag", length = 60)
    private String finalImageTag;

    @Column(name = "final_answer_index")
    private Integer finalAnswerIndex;

    @Column(name = "final_rationale", length = 500)
    private String finalRationale;

    @Column(name = "generator_adapter", length = 120)
    private String generatorAdapter;

    @Column(name = "cross_adapter", length = 120)
    private String crossAdapter;

    @Enumerated(EnumType.STRING)
    @Column(name = "task_type", length = 30)
    private TaskType taskType;

    @Column(name = "approved_item_id")
    private Long approvedItemId;

    @Column(name = "approved_by")
    private Long approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    /** 교사가 최종 후보 문구를 다듬었는지(1차 규칙을 다시 통과한 편집만 반영). */
    @Column(name = "teacher_edited", nullable = false)
    private boolean teacherEdited;

    @Column(name = "edit_count", nullable = false)
    private int editCount;

    @Column(name = "last_edited_at")
    private Instant lastEditedAt;

    @OneToMany(mappedBy = "run", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("attemptNo ASC")
    private List<VerificationLog> logs = new ArrayList<>();

    @OneToMany(mappedBy = "run", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("seq ASC")
    private List<VerificationCandidateOption> finalOptions = new ArrayList<>();

    protected VerificationRun() {
    }

    public VerificationRun(String runUid, ContentType contentType, String factId, String riskFlag,
            FaultType faultType, int maxRetries, int totalAttempts, FinalAction finalAction,
            ApprovalState approvalState, String blockedStage, String primaryReasonCode,
            String beforeSummary, String afterSummary, int totalDurationMs, Long createdBy, Instant createdAt) {
        this.runUid = runUid;
        this.contentType = contentType;
        this.factId = factId;
        this.riskFlag = "Y".equalsIgnoreCase(riskFlag) ? "Y" : "N";
        this.faultType = faultType;
        this.maxRetries = maxRetries;
        this.totalAttempts = totalAttempts;
        this.finalAction = finalAction;
        this.approvalState = approvalState;
        this.blockedStage = blockedStage;
        this.primaryReasonCode = primaryReasonCode;
        this.beforeSummary = truncate(beforeSummary, 500);
        this.afterSummary = truncate(afterSummary, 500);
        this.totalDurationMs = Math.max(0, totalDurationMs);
        this.createdBy = createdBy;
        this.teacherId = createdBy; // 새 실행은 요청한 교사의 것(시스템 실행이면 null = 공용)
        this.createdAt = createdAt;
    }

    /** 이 실행이 어떤 생성기·심판·문항 유형으로 만들어졌는지 기록합니다. */
    public void recordPipelineSetup(String generatorAdapter, String crossAdapter, TaskType taskType) {
        this.generatorAdapter = truncate(generatorAdapter, 120);
        this.crossAdapter = truncate(crossAdapter, 120);
        this.taskType = taskType;
    }

    public void addLog(VerificationLog log) {
        this.logs.add(log);
    }

    /** 최종 검증을 통과한 후보의 내용을 보관합니다(교사 승인 시 학생 출제 문항 생성에 사용). */
    public void recordFinalCandidate(ContentCandidate candidate) {
        if (candidate == null) {
            return;
        }
        this.finalQuestionText = truncate(candidate.questionText(), 500);
        this.finalImageTag = truncate(candidate.imageTag(), 60);
        this.finalAnswerIndex = candidate.answerIndex();
        this.finalRationale = candidate.rationale() == null ? null : truncate(candidate.rationale(), 500);
        this.finalOptions.clear();
        if (candidate.options() != null) {
            for (int i = 0; i < candidate.options().size(); i++) {
                this.finalOptions.add(new VerificationCandidateOption(this, i, truncate(candidate.options().get(i), 255)));
            }
        }
    }

    /**
     * 1차 코드 규칙을 다시 통과한 교사 편집본으로 최종 후보 문구를 바꿉니다. 정답 위치와 보기 개수는 그대로여야 하며
     * (호출하는 쪽이 먼저 확인), 보기 줄은 지우고 새로 넣지 않고 문구만 바꿉니다.
     */
    public void applyTeacherEdit(String questionText, List<String> options, String imageTag, String rationale,
            Instant when) {
        if (options == null || options.size() != finalOptions.size()) {
            throw new IllegalArgumentException("보기 개수는 바꿀 수 없습니다.");
        }
        this.finalQuestionText = truncate(questionText, 500);
        this.finalImageTag = truncate(imageTag, 60);
        this.finalRationale = rationale == null ? null : truncate(rationale, 500);
        for (int i = 0; i < options.size(); i++) {
            finalOptions.get(i).changeText(truncate(options.get(i), 255));
        }
        this.teacherEdited = true;
        this.editCount++;
        this.lastEditedAt = when;
    }

    /** 교사가 최종 승인하여 학생 출제 문항으로 등록했을 때 상태를 갱신합니다. */
    public void markApproved(Long itemId, Long teacherId, Instant when) {
        this.approvalState = ApprovalState.APPROVED;
        this.approvedItemId = itemId;
        this.approvedBy = teacherId;
        this.approvedAt = when;
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return "";
        }
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }

    public Long getId() {
        return id;
    }

    public String getRunUid() {
        return runUid;
    }

    public ContentType getContentType() {
        return contentType;
    }

    public String getFactId() {
        return factId;
    }

    public String getRiskFlag() {
        return riskFlag;
    }

    public FaultType getFaultType() {
        return faultType;
    }

    public int getMaxRetries() {
        return maxRetries;
    }

    public int getTotalAttempts() {
        return totalAttempts;
    }

    public FinalAction getFinalAction() {
        return finalAction;
    }

    public ApprovalState getApprovalState() {
        return approvalState;
    }

    public String getBlockedStage() {
        return blockedStage;
    }

    public String getPrimaryReasonCode() {
        return primaryReasonCode;
    }

    public String getBeforeSummary() {
        return beforeSummary;
    }

    public String getAfterSummary() {
        return afterSummary;
    }

    public int getTotalDurationMs() {
        return totalDurationMs;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Long getTeacherId() {
        return teacherId;
    }

    /** 공용 실측 샘플(teacher_id IS NULL)인지. */
    public boolean isShared() {
        return teacherId == null;
    }

    /** 이 교사가 볼 수 있는지(내 것 또는 공용 샘플). */
    public boolean isVisibleTo(long viewerTeacherId) {
        return teacherId == null || teacherId == viewerTeacherId;
    }

    public boolean isTeacherEdited() {
        return teacherEdited;
    }

    public int getEditCount() {
        return editCount;
    }

    public Instant getLastEditedAt() {
        return lastEditedAt;
    }

    public List<VerificationLog> getLogs() {
        return logs;
    }

    public String getFinalQuestionText() {
        return finalQuestionText;
    }

    public String getFinalImageTag() {
        return finalImageTag;
    }

    public Integer getFinalAnswerIndex() {
        return finalAnswerIndex;
    }

    public String getFinalRationale() {
        return finalRationale;
    }

    public String getGeneratorAdapter() {
        return generatorAdapter;
    }

    public String getCrossAdapter() {
        return crossAdapter;
    }

    public TaskType getTaskType() {
        return taskType;
    }

    public Long getApprovedItemId() {
        return approvedItemId;
    }

    public Long getApprovedBy() {
        return approvedBy;
    }

    public Instant getApprovedAt() {
        return approvedAt;
    }

    public List<VerificationCandidateOption> getFinalOptions() {
        return finalOptions;
    }

    public List<String> finalOptionTexts() {
        return finalOptions.stream().map(VerificationCandidateOption::getOptionText).toList();
    }
}
