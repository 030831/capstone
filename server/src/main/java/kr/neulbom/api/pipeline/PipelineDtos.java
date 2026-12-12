package kr.neulbom.api.pipeline;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.AttemptAction;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FaultType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import kr.neulbom.api.pipeline.PipelineModels.StageStatus;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;

/** 교사용 콘텐츠 검증 파이프라인 API 요청·응답 DTO. */
public final class PipelineDtos {

    private PipelineDtos() {
    }

    /**
     * 고장 주입 시연 요청.
     * 참고: {@code ILLUSTRATION_COUNT_MISMATCH} 는 제품에서 제거된 경로입니다(수량 도식은 코드 합성 ItemPicture 단일 경로).
     * 교사 화면은 이 유형을 쓰지 않지만 기존 회귀 테스트가 있어 API 동작은 그대로 둡니다.
     */
    public record FaultInjectRequest(
            @NotNull(message = "고장 유형(faultType)을 선택해 주세요.") FaultType faultType,
            Boolean autoRecover,
            @Min(value = 0, message = "maxRetries 는 0 이상이어야 합니다.")
            @Max(value = 5, message = "maxRetries 는 5 이하여야 합니다.")
            Integer maxRetries) {

        public boolean isAutoRecover() {
            return autoRecover == null || autoRecover;
        }
    }

    /** 생성 후보 1건을 실제 1차 규칙 + 2차 교차검증 파이프라인에 투입하는 요청. */
    public record VerifyCandidateRequest(
            @NotNull ContentType contentType,
            @NotBlank @Size(max = 60) String factId,
            @NotBlank @Size(max = 500) String questionText,
            @NotEmpty List<@NotBlank @Size(max = 255) String> options,
            @NotNull @Min(0) Integer answerIndex,
            @NotBlank @Size(max = 60) String imageTag,
            @Size(max = 500) String previousQuestionText,
            Integer perGroup,
            Integer groupCount,
            @Size(max = 10) String mathSlot,
            @Size(max = 500) String rationale) {
    }

    /**
     * 교사 화면에 보여 주는 공식 근거 1건. 위험 행동 힌트는 내려 주지 않습니다.
     * runCount/approvedCount 는 로그인 교사가 볼 수 있는 실행(내 실행 + 공용 샘플) 중 이 근거의 실행 수와 그중 승인된 수입니다.
     */
    public record FactView(
            String factId,
            String category,
            String topic,
            String standardCode,
            String sourceOrg,
            String factText,
            String safeActionHint,
            String riskFlag,
            List<String> allowedImageTags,
            long runCount,
            long approvedCount) {

        public static FactView from(FactSource fact) {
            return from(fact, 0, 0);
        }

        public static FactView from(FactSource fact, long runCount, long approvedCount) {
            return new FactView(
                    fact.getFactId(),
                    fact.getCategory(),
                    FactTopics.topicOf(fact.getFactId()),
                    fact.getStandardCode(),
                    fact.getSourceOrg(),
                    fact.getFactText(),
                    fact.getSafeActionHint(),
                    fact.getRiskFlag(),
                    fact.allowedImageTagList(),
                    runCount,
                    approvedCount);
        }
    }

    /** 서버 생성 실행 요청: 근거 하나를 골라 생성·검증·재생성까지 한 번에 돌립니다. */
    public record GenerateRequest(
            @NotBlank(message = "근거(factId)를 선택해 주세요.") @Size(max = 60) String factId,
            TaskType taskType,
            @Min(value = 0, message = "maxRetries 는 0 이상이어야 합니다.")
            @Max(value = 3, message = "maxRetries 는 3 이하여야 합니다.")
            Integer maxRetries) {
    }

    /**
     * 검증 통과한 생활·안전 문항의 교사 최종 승인 요청.
     *
     * @param itemSetCode 편입할 묶음 코드(비우면 classroomId 가 있으면 safety-c&lt;classroomId&gt;, 없으면 safety-life)
     * @param classroomId 있으면 승인 직후 이 학급(본인 학급만) 전체 학생에게 묶음을 배정합니다
     */
    public record ApproveRunRequest(
            @Size(max = 30)
            @jakarta.validation.constraints.Pattern(regexp = "^safety-[A-Za-z0-9-]{1,23}$",
                    message = "묶음 코드는 safety- 로 시작해야 합니다(생활·안전 문항은 생활·안전 묶음에만 넣습니다).")
            String itemSetCode,
            Long classroomId) {
    }

    /** 교사 최종 승인 결과(생성된 출제 문항 및 묶음 정보). */
    public record ApproveRunResponse(
            long runId,
            long itemSetId,
            String itemSetCode,
            long itemId,
            String label,
            ApprovalState approvalState,
            Long classroomId,
            int assignedCount,
            int alreadyAssignedCount) {
    }

    /** 단계별 처리 현황판 요약 응답. */
    public record PipelineSummaryResponse(
            long totalRuns,
            long passedFirstTry,
            long retriedPassed,
            long fallbackCodeLayout,
            long discarded,
            long pendingTeacherApproval,
            long blockedAtRuleStage,
            long blockedAtCrossStage,
            long totalFactSources,
            long riskyFactSources,
            double avgRuleDurationMs,
            double avgCrossDurationMs,
            double avgTotalDurationMs,
            String activeCrossAdapter,
            int defaultMaxRetries,
            String generatorAdapter,
            boolean generatorLive,
            boolean crossLive) {
    }

    /** 검증 실행 1건의 전·후 비교 및 시도 이력 응답. */
    public record VerificationRunView(
            Long id,
            String runUid,
            ContentType contentType,
            String factId,
            String riskFlag,
            FaultType faultType,
            int maxRetries,
            int totalAttempts,
            FinalAction finalAction,
            ApprovalState approvalState,
            String blockedStage,
            String primaryReasonCode,
            String beforeSummary,
            String afterSummary,
            int totalDurationMs,
            Instant createdAt,
            Long approvedItemId,
            String finalQuestionText,
            String finalImageTag,
            List<String> finalOptions,
            List<AttemptLogView> attempts,
            String generatorAdapter,
            String crossAdapter,
            TaskType taskType,
            Integer finalAnswerIndex,
            String finalRationale,
            boolean shared,
            boolean teacherEdited,
            int editCount,
            Instant lastEditedAt,
            OptionBalance optionBalance,
            List<EditView> edits) {

        /** 편집 이력 없이(목록 GET /logs 등). edits 는 null. */
        public static VerificationRunView from(VerificationRun run, List<VerificationLog> logs) {
            return from(run, logs, null);
        }

        /** 단건 조회·편집 응답: edits 를 채웁니다(없으면 빈 목록). */
        public static VerificationRunView from(VerificationRun run, List<VerificationLog> logs,
                List<VerificationCandidateEdit> edits) {
            List<AttemptLogView> attemptViews = logs.stream()
                    .map(AttemptLogView::from)
                    .toList();
            return new VerificationRunView(
                    run.getId(),
                    run.getRunUid(),
                    run.getContentType(),
                    run.getFactId(),
                    run.getRiskFlag(),
                    run.getFaultType(),
                    run.getMaxRetries(),
                    run.getTotalAttempts(),
                    run.getFinalAction(),
                    run.getApprovalState(),
                    run.getBlockedStage(),
                    run.getPrimaryReasonCode(),
                    run.getBeforeSummary(),
                    run.getAfterSummary(),
                    run.getTotalDurationMs(),
                    run.getCreatedAt(),
                    run.getApprovedItemId(),
                    run.getFinalQuestionText(),
                    run.getFinalImageTag(),
                    run.finalOptionTexts(),
                    attemptViews,
                    run.getGeneratorAdapter(),
                    run.getCrossAdapter(),
                    run.getTaskType(),
                    run.getFinalAnswerIndex(),
                    run.getFinalRationale(),
                    run.isShared(),
                    run.isTeacherEdited(),
                    run.getEditCount(),
                    run.getLastEditedAt(),
                    run.getFinalQuestionText() == null ? null
                            : OptionBalance.of(run.finalOptionTexts(), run.getFinalAnswerIndex()),
                    edits == null ? null : edits.stream().map(EditView::from).toList());
        }
    }

    /** 교사 문구 다듬기 시도 1건(전·후 후보와 1차 코드 규칙 재검사 결과). */
    public record EditView(
            Long id,
            Instant createdAt,
            boolean applied,
            String ruleStatus,
            String ruleReasonCode,
            String ruleDetail,
            CandidateView before,
            CandidateView after) {

        public static EditView from(VerificationCandidateEdit e) {
            return new EditView(e.getId(), e.getCreatedAt(), e.isApplied(), e.getRuleStatus(), e.getRuleReasonCode(),
                    e.getRuleDetail(), CandidateJson.fromJson(e.getBeforeJson()), CandidateJson.fromJson(e.getAfterJson()));
        }
    }

    /**
     * 교사 인라인 문구 다듬기 요청(PATCH /runs/{runId}/candidate). 정답 위치와 보기 개수는 바꿀 수 없습니다.
     * answerIndex 는 보내지 않아도 되며, 보냈는데 원래 값과 다르면 400 입니다. 길이 검사는 공백 정리 뒤 서비스에서 합니다.
     */
    public record EditCandidateRequest(
            @NotNull(message = "질문을 입력해 주세요.") @Size(max = 1000) String questionText,
            @NotNull(message = "보기를 입력해 주세요.") @Size(max = 5) List<@NotNull @Size(max = 500) String> options,
            @NotBlank(message = "그림 태그를 골라 주세요.") @Size(max = 60) String imageTag,
            @Size(max = 2000) String rationale,
            Integer answerIndex) {
    }

    /** 다문항 맞춤 안전 활동 세트 만들기 요청. runIds 순서가 문항 순서입니다. */
    public record CustomSafetySetRequest(
            @NotNull(message = "세트 이름을 입력해 주세요.") @Size(max = 100) String title,
            @NotNull(message = "세트에 담을 문항을 골라 주세요.")
            @Size(min = 2, max = 8, message = "세트에는 문항을 2~8개 담을 수 있습니다.") List<@NotNull Long> runIds,
            @NotNull(message = "출제할 학급을 골라 주세요.") Long classroomId,
            List<@NotNull Long> studentIds) {
    }

    /** 맞춤 세트 안 문항 1개. */
    public record CustomSetItemView(long itemId, String label, long runId, String factId) {
    }

    /** 맞춤 세트 만들기 결과(201). approvedRunIds 는 이번에 같이 승인된 내 승인 대기 실행입니다. */
    public record CustomSafetySetResponse(
            long itemSetId,
            String itemSetCode,
            String title,
            int itemCount,
            long classroomId,
            int assignedCount,
            int alreadyAssignedCount,
            List<Long> approvedRunIds,
            List<CustomSetItemView> items) {
    }

    /** 시도 회차 1건의 상세 감사 로그 응답. */
    public record AttemptLogView(
            Long id,
            int attemptNo,
            StageStatus ruleStatus,
            String ruleReasonCode,
            String ruleDetail,
            int ruleDurationMs,
            StageStatus crossStatus,
            String crossAdapter,
            String crossReasonCode,
            String crossDetail,
            int crossDurationMs,
            AttemptAction attemptAction,
            int durationMs,
            String candidateSnapshot,
            Instant createdAt,
            int generationDurationMs,
            CandidateView candidate) {

        public static AttemptLogView from(VerificationLog log) {
            return new AttemptLogView(
                    log.getId(),
                    log.getAttemptNo(),
                    log.getRuleStatus(),
                    log.getRuleReasonCode(),
                    log.getRuleDetail(),
                    log.getRuleDurationMs(),
                    log.getCrossStatus(),
                    log.getCrossAdapter(),
                    log.getCrossReasonCode(),
                    log.getCrossDetail(),
                    log.getCrossDurationMs(),
                    log.getAttemptAction(),
                    log.getDurationMs(),
                    log.getCandidateSnapshot(),
                    log.getCreatedAt(),
                    log.getGenerationDurationMs(),
                    CandidateJson.fromJson(log.getCandidateJson()));
        }
    }

    /** 그 시도 후보의 구조화 내용(교사용이라 정답 위치도 포함). */
    public record CandidateView(
            String questionText,
            List<String> options,
            Integer answerIndex,
            String imageTag,
            String rationale) {
    }
}
