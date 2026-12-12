package kr.neulbom.api.pipeline;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import kr.neulbom.api.pipeline.CandidateGenerator.RetryFeedback;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.AttemptAction;
import kr.neulbom.api.pipeline.PipelineModels.CandidateRegenerator;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.FaultType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import kr.neulbom.api.pipeline.PipelineModels.RuleCheckResult;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import org.springframework.stereotype.Service;

/**
 * 다단계 검증·자동 복구 오케스트레이터.
 * <ol>
 *   <li>1차 코드 규칙 검사({@link RuleStageVerifier})</li>
 *   <li>2차 AI/교차 검증({@link CrossStageVerifier})</li>
 *   <li>불합격 시 최대 {@code maxRetries}(기본 2회) 자동 재생성 요청(실패 단계·사유·상세·허용 태그를 피드백으로 전달)</li>
 *   <li>최종 실패 또는 삽화 {@code UNCERTAIN} 판정 시:
 *       삽화는 {@code FALLBACK_CODE_LAYOUT}(코드 낱개 배치), 문항은 {@code DISCARDED}(폐기·교사 노출 차단)</li>
 *   <li>모든 시도 내역(시도별 후보 JSON·생성 시간 포함)을 {@code verification_runs} 및 {@code verification_logs}에 적재</li>
 * </ol>
 *
 * <p><b>트랜잭션 경계</b>: 이 클래스의 실행 메서드는 일부러 {@code @Transactional} 이 아닙니다. 생성·2차 심판은 외부 LLM 호출이라
 * 수 초~수십 초 걸릴 수 있어서, 전체를 한 트랜잭션으로 묶으면 그동안 DB 커넥션(풀 10개)을 계속 쥡니다.
 * 근거·자산 조회는 repository 의 짧은 읽기 트랜잭션으로 하고, 마지막 {@code runRepository.save(run)} 한 번만
 * (실행 + 시도 로그 + 최종 보기를 cascade 로) 쓰기 트랜잭션입니다. 도중에 실패하면 아무 기록도 남지 않습니다.
 */
@Service
public class VerificationOrchestrator {

    /** 재생성 콜백: 직전 불합격 피드백을 받아 새 후보와 그 생성 시간을 돌려줍니다(더 만들 수 없으면 null). */
    @FunctionalInterface
    public interface AttemptRegenerator {
        GeneratedCandidate regenerate(RetryFeedback feedback);
    }

    /** 재생성된 후보와 생성 소요 시간(ms). */
    public record GeneratedCandidate(ContentCandidate candidate, int generationDurationMs) {
    }

    /**
     * 서버 생성 실행의 부가 정보.
     *
     * @param initialGenerationMs 첫 후보를 만드는 데 이미 걸린 시간(ms, 총 소요 시간에 더함)
     */
    public record GenerationSetup(String generatorAdapter, TaskType taskType, int initialGenerationMs) {
    }

    private final RuleStageVerifier ruleStageVerifier;
    private final CrossStageVerifier crossStageVerifier;
    private final FactSourceRepository factSourceRepository;
    private final VerificationRunRepository runRepository;
    private final PipelineProperties properties;
    private final Clock clock;

    public VerificationOrchestrator(RuleStageVerifier ruleStageVerifier, CrossStageVerifier crossStageVerifier,
            FactSourceRepository factSourceRepository, VerificationRunRepository runRepository,
            PipelineProperties properties, Clock clock) {
        this.ruleStageVerifier = ruleStageVerifier;
        this.crossStageVerifier = crossStageVerifier;
        this.factSourceRepository = factSourceRepository;
        this.runRepository = runRepository;
        this.properties = properties;
        this.clock = clock;
    }

    /** 기본 설정의 maxRetries 를 사용해 검증·복구 파이프라인을 실행하고 감사 로그를 DB 에 저장합니다. */
    public VerificationRun execute(ContentCandidate initialCandidate, CandidateRegenerator regenerator,
            FaultType faultType, Long createdBy) {
        return execute(initialCandidate, regenerator, faultType, properties.maxRetries(), createdBy);
    }

    /**
     * 이미 만들어진 후보(고장 주입 또는 교사가 직접 넣은 후보)를 검증합니다.
     * 생성기 이름은 고장 주입이면 {@code fault-injection}, 아니면 {@code manual-verify} 로 기록합니다.
     */
    public VerificationRun execute(ContentCandidate initialCandidate, CandidateRegenerator regenerator,
            FaultType faultType, int maxRetries, Long createdBy) {
        AttemptRegenerator adapted = regenerator == null ? null : feedback -> {
            long startNs = System.nanoTime();
            ContentCandidate next = regenerator.regenerate(feedback.retryAttemptNo(), feedback.stage(),
                    feedback.reasonCode(), feedback.previous());
            return next == null ? null : new GeneratedCandidate(next, elapsedMs(startNs));
        };
        String generator = faultType != null ? "fault-injection" : "manual-verify";
        return run(initialCandidate, adapted, new GenerationSetup(generator, null, 0), faultType, maxRetries, createdBy);
    }

    /** 서버가 생성기로 만든 첫 후보를 검증하고, 불합격이면 피드백을 넣어 재생성하는 실행입니다. */
    public VerificationRun executeGenerated(ContentCandidate initialCandidate, AttemptRegenerator regenerator,
            GenerationSetup setup, int maxRetries, Long createdBy) {
        return run(initialCandidate, regenerator, setup, null, maxRetries, createdBy);
    }

    private VerificationRun run(ContentCandidate initialCandidate, AttemptRegenerator regenerator,
            GenerationSetup setup, FaultType faultType, int maxRetries, Long createdBy) {
        int effectiveMaxRetries = Math.max(0, maxRetries);
        long runStartNs = System.nanoTime();
        Instant now = clock.instant();

        ContentType contentType = initialCandidate != null && initialCandidate.contentType() != null
                ? initialCandidate.contentType() : ContentType.SAFETY_ITEM;
        String initialFactId = initialCandidate == null ? null : initialCandidate.factId();
        FactSource initialFact = (initialFactId != null && !initialFactId.isBlank())
                ? factSourceRepository.findByFactId(initialFactId.trim()).orElse(null)
                : null;
        String riskFlag = initialFact != null ? initialFact.getRiskFlag() : "N";
        List<String> allowedTags = initialFact != null ? initialFact.allowedImageTagList() : List.of();
        String beforeSummary = initialCandidate == null ? "(빈 후보)" : initialCandidate.summary();

        List<AttemptDraft> drafts = new ArrayList<>();
        ContentCandidate current = initialCandidate;
        int currentGenerationMs = setup.initialGenerationMs();
        String firstBlockedStage = "NONE";
        String primaryReasonCode = null;
        FinalAction finalAction = FinalAction.DISCARDED;
        ApprovalState approvalState = ApprovalState.BLOCKED_FROM_TEACHER;
        String afterSummary = "";
        ContentCandidate passedCandidate = null;

        int maxAttempts = 1 + effectiveMaxRetries;
        for (int attemptNo = 1; attemptNo <= maxAttempts; attemptNo++) {
            long attemptStartNs = System.nanoTime();
            String snapshot = current == null ? "(빈 후보)" : current.summary();
            String candidateJson = CandidateJson.toJson(current);

            // 1차 코드 규칙 검사
            RuleCheckResult ruleResult = ruleStageVerifier.verify(current);
            CrossCheckResult crossResult;
            String failStage;
            String failCode;
            String failDetail;
            if (!ruleResult.passed()) {
                crossResult = CrossCheckResult.skipped();
                failStage = "RULE";
                failCode = ruleResult.reasonCode();
                failDetail = ruleResult.detail();
            } else {
                // 2차 AI/교차 검증
                String currentFactId = current.factId().trim();
                FactSource fact = factSourceRepository.findByFactId(currentFactId)
                        .orElseThrow(() -> new IllegalStateException("1차 통과 후 근거가 사라졌습니다: " + currentFactId));
                if (fact.isRisky()) {
                    riskFlag = "Y";
                }
                crossResult = crossStageVerifier.verify(current, fact);
                if (crossResult.passed()) {
                    finalAction = attemptNo == 1 ? FinalAction.PASSED : FinalAction.RETRIED_PASSED;
                    approvalState = ApprovalState.PENDING_TEACHER_APPROVAL;
                    passedCandidate = current;
                    afterSummary = attemptNo == 1
                            ? "[검증 통과 · 교사 승인 대기] " + current.summary()
                            : "[재생성 " + (attemptNo - 1) + "회 후 통과 · 교사 승인 대기] " + current.summary();
                    AttemptAction attemptAction = attemptNo == 1 ? AttemptAction.PASSED : AttemptAction.RETRIED_PASSED;
                    drafts.add(new AttemptDraft(attemptNo, ruleResult, crossResult, attemptAction,
                            currentGenerationMs + elapsedMs(attemptStartNs), snapshot, currentGenerationMs, candidateJson));
                    break;
                }
                failStage = "CROSS";
                failCode = crossResult.reasonCode();
                failDetail = crossResult.detail();
            }

            if ("NONE".equals(firstBlockedStage)) {
                firstBlockedStage = failStage;
                primaryReasonCode = failCode;
            }
            // 이 시도의 소요 시간 = 후보 생성 + 1차 + 2차. 다음 재생성에 걸리는 시간은 다음 시도의 생성 시간으로 셉니다.
            int attemptDurationMs = currentGenerationMs + elapsedMs(attemptStartNs);

            // 삽화가 애매(UNCERTAIN) 판정이면 즉시 코드 낱개 배치로 폴백
            boolean illustrationUncertain = "CROSS".equals(failStage)
                    && contentType == ContentType.ILLUSTRATION && crossResult.uncertain();

            // 모델 호출이 설정 문제(키 없음·인증·권한·주소)로 실패하면 문항 내용의 문제가 아니므로
            // 다시 만들어도 같은 실패가 반복됩니다. 재생성하지 않고 이 시도에서 멈춥니다.
            boolean infrastructureFailure = isInfrastructureFailure(failStage, failCode, current);
            boolean canRetry = !illustrationUncertain && !infrastructureFailure
                    && attemptNo <= effectiveMaxRetries && regenerator != null;
            GeneratedCandidate next = canRetry
                    ? regenerator.regenerate(new RetryFeedback(attemptNo, failStage, failCode, failDetail, allowedTags, current))
                    : null;
            if (next != null && next.candidate() != null) {
                drafts.add(new AttemptDraft(attemptNo, ruleResult, crossResult, AttemptAction.RETRY_REQUESTED,
                        attemptDurationMs, snapshot, currentGenerationMs, candidateJson));
                current = next.candidate();
                currentGenerationMs = Math.max(0, next.generationDurationMs());
                continue;
            }

            TerminalOutcome outcome = infrastructureFailure
                    ? new TerminalOutcome(FinalAction.DISCARDED, AttemptAction.DISCARDED, ApprovalState.BLOCKED_FROM_TEACHER,
                            String.format("[검증 중단 · 모델 호출 설정 오류] %s 단계에서 모델을 부르지 못해(%s) 재생성하지 않고 멈춤",
                                    failStage, failCode))
                    : terminalOutcomeFor(current, contentType, failCode, effectiveMaxRetries);
            finalAction = outcome.finalAction();
            approvalState = outcome.approvalState();
            afterSummary = outcome.afterSummary();
            drafts.add(new AttemptDraft(attemptNo, ruleResult, crossResult, outcome.attemptAction(),
                    attemptDurationMs, snapshot, currentGenerationMs, candidateJson));
            break;
        }

        VerificationRun run = new VerificationRun(
                UUID.randomUUID().toString(),
                contentType,
                initialFactId,
                riskFlag,
                faultType,
                effectiveMaxRetries,
                drafts.size(),
                finalAction,
                approvalState,
                firstBlockedStage,
                primaryReasonCode,
                beforeSummary,
                afterSummary,
                setup.initialGenerationMs() + elapsedMs(runStartNs),
                createdBy,
                now);
        run.recordPipelineSetup(setup.generatorAdapter(), crossStageVerifier.adapterName(), setup.taskType());

        if (passedCandidate != null) {
            run.recordFinalCandidate(passedCandidate);
        }

        for (AttemptDraft d : drafts) {
            run.addLog(new VerificationLog(
                    run,
                    contentType,
                    d.attemptNo(),
                    d.rule().status(),
                    d.rule().reasonCode(),
                    d.rule().detail(),
                    d.rule().durationMs(),
                    d.cross().status(),
                    d.cross().adapterName(),
                    d.cross().reasonCode(),
                    d.cross().detail(),
                    d.cross().durationMs(),
                    d.action(),
                    d.durationMs(),
                    d.snapshot(),
                    d.generationDurationMs(),
                    d.candidateJson(),
                    clock.instant()));
        }

        // 여기서 처음으로 DB 에 씁니다(repository.save 자체가 하나의 짧은 트랜잭션).
        return runRepository.save(run);
    }

    /** HTTP 상태 중 다시 불러도 같은 결과가 나오는 설정 오류(요청 형식·인증·권한·주소). 429 와 5xx 는 일시 오류로 봅니다. */
    private static final java.util.regex.Pattern PERSISTENT_HTTP = java.util.regex.Pattern.compile("_HTTP_STATUS_(400|401|403|404)\\b");

    /**
     * 모델 호출이 설정 문제로 실패했는지(키 없음, 인증·권한·주소 오류). 이때는 재생성해도 같은 실패가 반복되고
     * 문항 내용과도 상관이 없으므로 멈춥니다. 일시 오류(429·5xx·시간 초과·연결 끊김)와
     * 모델이 응답은 했지만 형식이 틀린 경우는 기존대로 재생성합니다(재생성 횟수 상한 maxRetries ≤ 3 안에서).
     */
    static boolean isInfrastructureFailure(String failStage, String failCode, ContentCandidate candidate) {
        if ("CROSS".equals(failStage)) {
            return failCode != null && ("CROSS_MISSING_API_KEY".equals(failCode) || PERSISTENT_HTTP.matcher(failCode).find());
        }
        if ("RULE".equals(failStage) && candidate != null && candidate.rationale() != null) {
            String r = candidate.rationale();
            return r.startsWith("생성 실패: GEN_MISSING_API_KEY")
                    || (r.startsWith("생성 실패: GEN_HTTP_STATUS_") && PERSISTENT_HTTP.matcher(r).find());
        }
        return false;
    }

    private static TerminalOutcome terminalOutcomeFor(ContentCandidate candidate, ContentType contentType,
            String reasonCode, int maxRetries) {
        if (contentType == ContentType.ILLUSTRATION) {
            String obj = candidate != null && candidate.objectName() != null ? candidate.objectName() : "물건";
            String count = candidate != null && candidate.requestedCount() != null
                    ? candidate.requestedCount() + "개" : "지정 개수";
            return new TerminalOutcome(
                    FinalAction.FALLBACK_CODE_LAYOUT,
                    AttemptAction.FALLBACK_CODE_LAYOUT,
                    ApprovalState.CODE_LAYOUT_READY,
                    String.format("[코드 낱개 배치 자동 폴백] %s %s 삽화 검증 불합격(%s) → 코드 낱개 배치(ItemPicture)로 정확 복구 완료",
                            obj, count, reasonCode));
        }
        return new TerminalOutcome(
                FinalAction.DISCARDED,
                AttemptAction.DISCARDED,
                ApprovalState.BLOCKED_FROM_TEACHER,
                String.format("[폐기 · 교사 노출 차단] 최대 재생성(%d회) 후에도 검증 불합격(%s)으로 자동 폐기함",
                        maxRetries, reasonCode));
    }

    private static int elapsedMs(long startNs) {
        return (int) Math.max(0, (System.nanoTime() - startNs) / 1_000_000L);
    }

    private record AttemptDraft(
            int attemptNo,
            RuleCheckResult rule,
            CrossCheckResult cross,
            AttemptAction action,
            int durationMs,
            String snapshot,
            int generationDurationMs,
            String candidateJson) {
    }

    private record TerminalOutcome(
            FinalAction finalAction,
            AttemptAction attemptAction,
            ApprovalState approvalState,
            String afterSummary) {
    }
}
