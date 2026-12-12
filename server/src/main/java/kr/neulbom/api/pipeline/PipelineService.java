package kr.neulbom.api.pipeline;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import kr.neulbom.api.audit.AuditEventType;
import kr.neulbom.api.audit.SecurityAuditLog;
import kr.neulbom.api.audit.SecurityAuditService;
import kr.neulbom.api.classroom.Classroom;
import kr.neulbom.api.classroom.ClassroomRepository;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.classroom.StudentRepository;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.item.Item;
import kr.neulbom.api.item.ItemBlank;
import kr.neulbom.api.item.ItemBlankOption;
import kr.neulbom.api.item.ItemHelp;
import kr.neulbom.api.item.ItemSetAccess;
import kr.neulbom.api.item.ItemRepository;
import kr.neulbom.api.item.ItemSet;
import kr.neulbom.api.item.ItemSetRepository;
import kr.neulbom.api.item.Unit;
import kr.neulbom.api.item.UnitRepository;
import kr.neulbom.api.learning.AssignmentRepository;
import kr.neulbom.api.live.ClassroomEventPublisher;
import kr.neulbom.api.live.ClassroomEventType;
import kr.neulbom.api.learning.LearningDtos.AssignRequest;
import kr.neulbom.api.learning.LearningDtos.AssignResponse;
import kr.neulbom.api.learning.TeacherLearningService;
import kr.neulbom.api.pipeline.CandidateGenerator.GenerationResult;
import kr.neulbom.api.pipeline.PipelineDtos.ApproveRunRequest;
import kr.neulbom.api.pipeline.PipelineDtos.ApproveRunResponse;
import kr.neulbom.api.pipeline.PipelineDtos.FactView;
import kr.neulbom.api.pipeline.PipelineDtos.FaultInjectRequest;
import kr.neulbom.api.pipeline.PipelineDtos.GenerateRequest;
import kr.neulbom.api.pipeline.PipelineDtos.PipelineSummaryResponse;
import kr.neulbom.api.pipeline.PipelineDtos.VerificationRunView;
import kr.neulbom.api.pipeline.PipelineDtos.VerifyCandidateRequest;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;
import kr.neulbom.api.pipeline.VerificationOrchestrator.GeneratedCandidate;
import kr.neulbom.api.pipeline.VerificationOrchestrator.GenerationSetup;
import kr.neulbom.api.teacher.Teacher;
import kr.neulbom.api.teacher.TeacherRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 교사용 검증 파이프라인 현황 집계, 근거 조회, 서버 생성(생성→검증→재생성), 로그 조회, 고장 주입, 후보 검증 및
 * 교사 최종 승인(+학급 배정) 서비스.
 *
 * <p>트랜잭션: 외부 LLM 을 부르는 {@link #generate}, {@link #verifyCandidate}, {@link #faultInject} 는
 * 트랜잭션으로 감싸지 않습니다(오케스트레이터 설명 참고). 쓰기는 오케스트레이터의 마지막 저장 한 번뿐입니다.
 * 승인과 학급 배정은 짧은 DB 작업만 있으므로 {@link #approveRun} 하나의 트랜잭션으로 묶어, 중간에 실패하면
 * 승인도 함께 취소됩니다.
 */
@Service
public class PipelineService {

    private static final int DEFAULT_LOG_LIMIT = 50;
    private static final int MAX_LOG_LIMIT = 200;
    private static final String SAFETY_UNIT_LABEL = "안";
    private static final String DEFAULT_SAFETY_SET_CODE = "safety-life";
    private static final java.util.regex.Pattern CLASSROOM_SET_CODE = java.util.regex.Pattern.compile("^safety-c(\\d{1,18})$");
    /** 교사 개인 묶음 코드(공용 묶음을 못 쓸 때 기본으로 들어가는 곳). 번호가 내 교사 번호가 아니면 쓸 수 없습니다. */
    private static final java.util.regex.Pattern TEACHER_SET_CODE = java.util.regex.Pattern.compile("^safety-t(\\d{1,18})$");

    private final VerificationRunRepository runRepository;
    private final VerificationLogRepository logRepository;
    private final FactSourceRepository factSourceRepository;
    private final CrossStageVerifier crossStageVerifier;
    private final FaultInjectionService faultInjectionService;
    private final VerificationOrchestrator orchestrator;
    private final CandidateGenerator candidateGenerator;
    private final ClassroomRepository classroomRepository;
    private final StudentRepository studentRepository;
    private final TeacherLearningService teacherLearningService;
    private final UnitRepository unitRepository;
    private final ItemSetRepository itemSetRepository;
    private final ItemRepository itemRepository;
    private final TeacherRepository teacherRepository;
    private final PipelineProperties properties;
    private final Clock clock;
    private final SecurityAuditService audit;
    private final AssignmentRepository assignmentRepository;
    private final ClassroomEventPublisher events;
    private final RuleStageVerifier ruleStageVerifier;
    private final VerificationCandidateEditRepository editRepository;

    public PipelineService(VerificationRunRepository runRepository, VerificationLogRepository logRepository,
            FactSourceRepository factSourceRepository, CrossStageVerifier crossStageVerifier,
            FaultInjectionService faultInjectionService, VerificationOrchestrator orchestrator,
            CandidateGenerator candidateGenerator, ClassroomRepository classroomRepository,
            StudentRepository studentRepository, TeacherLearningService teacherLearningService,
            UnitRepository unitRepository, ItemSetRepository itemSetRepository, ItemRepository itemRepository,
            TeacherRepository teacherRepository, PipelineProperties properties, Clock clock, SecurityAuditService audit,
            AssignmentRepository assignmentRepository, ClassroomEventPublisher events,
            RuleStageVerifier ruleStageVerifier, VerificationCandidateEditRepository editRepository) {
        this.events = events;
        this.ruleStageVerifier = ruleStageVerifier;
        this.editRepository = editRepository;
        this.runRepository = runRepository;
        this.logRepository = logRepository;
        this.factSourceRepository = factSourceRepository;
        this.crossStageVerifier = crossStageVerifier;
        this.faultInjectionService = faultInjectionService;
        this.orchestrator = orchestrator;
        this.candidateGenerator = candidateGenerator;
        this.classroomRepository = classroomRepository;
        this.studentRepository = studentRepository;
        this.teacherLearningService = teacherLearningService;
        this.unitRepository = unitRepository;
        this.itemSetRepository = itemSetRepository;
        this.itemRepository = itemRepository;
        this.teacherRepository = teacherRepository;
        this.properties = properties;
        this.clock = clock;
        this.audit = audit;
        this.assignmentRepository = assignmentRepository;
    }

    /** 현황 집계. 교사 간 격리: 내 실행 + 공용 실측 샘플만 셉니다(다른 교사의 실행 수가 드러나지 않게). */
    @Transactional(readOnly = true)
    public PipelineSummaryResponse summary(long teacherId) {
        long totalRuns = runRepository.countVisible(teacherId);
        long passedFirstTry = runRepository.countVisibleByFinalAction(teacherId, FinalAction.PASSED);
        long retriedPassed = runRepository.countVisibleByFinalAction(teacherId, FinalAction.RETRIED_PASSED);
        long fallbackCodeLayout = runRepository.countVisibleByFinalAction(teacherId, FinalAction.FALLBACK_CODE_LAYOUT);
        long discarded = runRepository.countVisibleByFinalAction(teacherId, FinalAction.DISCARDED);
        long pendingTeacherApproval = runRepository.countVisibleByApprovalState(teacherId, ApprovalState.PENDING_TEACHER_APPROVAL);
        long blockedAtRuleStage = runRepository.countVisibleByBlockedStage(teacherId, "RULE");
        long blockedAtCrossStage = runRepository.countVisibleByBlockedStage(teacherId, "CROSS");
        long totalFacts = factSourceRepository.count();
        long riskyFacts = factSourceRepository.findByRiskFlagOrderByFactIdAsc("Y").size();

        return new PipelineSummaryResponse(
                totalRuns,
                passedFirstTry,
                retriedPassed,
                fallbackCodeLayout,
                discarded,
                pendingTeacherApproval,
                blockedAtRuleStage,
                blockedAtCrossStage,
                totalFacts,
                riskyFacts,
                round1(logRepository.averageVisibleRuleDurationMs(teacherId)),
                round1(logRepository.averageVisibleCrossDurationMs(teacherId)),
                round1(runRepository.averageVisibleTotalDurationMs(teacherId)),
                crossStageVerifier.adapterName(),
                properties.maxRetries(),
                candidateGenerator.adapterName(),
                candidateGenerator.isLive(),
                !DeterministicCrossStageVerifier.ADAPTER_NAME.equals(crossStageVerifier.adapterName()));
    }

    /**
     * 공식 근거 목록(factId 오름차순). category 가 비어 있으면 전체. 근거마다 이 교사가 볼 수 있는 실행 수·승인 수를
     * 그룹 쿼리 한 번으로 붙입니다(다른 교사의 실행은 세지 않습니다).
     */
    @Transactional(readOnly = true)
    public List<FactView> listFacts(String category, long teacherId) {
        List<FactSource> facts;
        if (category == null || category.isBlank()) {
            facts = factSourceRepository.findAll();
        } else {
            String c = category.trim();
            if (!"SAFETY_LIFE".equals(c) && !"CURRICULUM_MATH".equals(c)) {
                throw new NeulbomException(ErrorCode.VALIDATION_FAILED);
            }
            facts = factSourceRepository.findByCategoryOrderByFactIdAsc(c);
        }
        java.util.Map<String, long[]> counts = new java.util.HashMap<>();
        for (Object[] row : runRepository.countVisibleByFact(teacherId, ApprovalState.APPROVED)) {
            long runs = row[1] == null ? 0 : ((Number) row[1]).longValue();
            long approved = row[2] == null ? 0 : ((Number) row[2]).longValue();
            counts.put((String) row[0], new long[] {runs, approved});
        }
        return facts.stream()
                .sorted(Comparator.comparing(FactSource::getFactId))
                .map(f -> {
                    long[] c = counts.getOrDefault(f.getFactId(), new long[] {0, 0});
                    return FactView.from(f, c[0], c[1]);
                })
                .toList();
    }

    /** 검증 실행 1건(시도별 후보·시간 포함). 내 것 또는 공용 샘플만, 다른 교사의 실행은 404. */
    @Transactional(readOnly = true)
    public VerificationRunView getRun(long runId, long teacherId) {
        VerificationRun run = runRepository.findVisible(runId, teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.RUN_NOT_FOUND));
        return VerificationRunView.from(run, logRepository.findByRunIdOrderByAttemptNoAsc(run.getId()),
                editRepository.findByRunIdOrderByIdAsc(run.getId()));
    }

    /**
     * 근거 하나로 문항을 서버가 직접 만들고(생성기), 1차 규칙·2차 심판에서 불합격하면 실패 단계·사유·허용 태그를
     * 피드백으로 넣어 재생성한 뒤 오케스트레이터에 태웁니다. 수학 근거는 규칙·코드 그림 경로이므로 400 입니다.
     */
    public VerificationRunView generate(GenerateRequest req, long teacherId) {
        FactSource fact = factSourceRepository.findByFactId(req.factId().trim())
                .orElseThrow(() -> new NeulbomException(ErrorCode.FACT_NOT_FOUND));
        if (!"SAFETY_LIFE".equals(fact.getCategory())) {
            throw new NeulbomException(ErrorCode.MATH_FACT_NOT_GENERATABLE);
        }
        TaskType taskType = req.taskType() == null ? TaskType.SAFE_ACTION : req.taskType();
        int maxRetries = req.maxRetries() == null ? properties.maxRetries() : req.maxRetries();

        // 같은 근거로 직전에 통과한 문항(오래된 것부터). 생성기에 "겹치지 않게" 알리고 1차 규칙 6번(텍스트 중복)에도 씁니다.
        List<String> previousTexts = new java.util.ArrayList<>(runRepository
                .findVisiblePassedByFact(teacherId, fact.getFactId(), PageRequest.of(0, 2)).stream()
                .map(VerificationRun::getFinalQuestionText)
                .toList());
        java.util.Collections.reverse(previousTexts);
        String latestPrevious = previousTexts.isEmpty() ? null : previousTexts.get(previousTexts.size() - 1);

        GenerationResult first = safeGenerate(fact, taskType, null, previousTexts);
        ContentCandidate initial = first.candidate().withPreviousQuestionText(latestPrevious);
        VerificationOrchestrator.AttemptRegenerator regenerator = feedback -> {
            GenerationResult next = safeGenerate(fact, taskType, feedback, previousTexts);
            return new GeneratedCandidate(next.candidate().withPreviousQuestionText(latestPrevious), next.durationMs());
        };
        VerificationRun run = orchestrator.executeGenerated(initial, regenerator,
                new GenerationSetup(candidateGenerator.adapterName(), taskType, first.durationMs()), maxRetries, teacherId);
        return VerificationRunView.from(run, run.getLogs());
    }

    /** 생성기가 예외를 던져도 "생성 실패" 후보로 바꿔 파이프라인이 규칙 단계에서 처리하게 합니다. */
    private GenerationResult safeGenerate(FactSource fact, TaskType taskType,
            CandidateGenerator.RetryFeedback feedback, List<String> previousTexts) {
        long startNs = System.nanoTime();
        try {
            GenerationResult result = candidateGenerator.generate(fact, taskType, feedback, previousTexts);
            if (result != null && result.candidate() != null) {
                return result;
            }
            return GenerationResult.failed(fact.getFactId(), "GEN_NO_RESULT: 생성기가 후보를 돌려주지 않았습니다.",
                    (int) ((System.nanoTime() - startNs) / 1_000_000L));
        } catch (RuntimeException e) {
            return GenerationResult.failed(fact.getFactId(), "GEN_UNEXPECTED_ERROR: " + e.getClass().getSimpleName(),
                    (int) ((System.nanoTime() - startNs) / 1_000_000L));
        }
    }

    /** 최근 검증 기록. 내 실행 + 공용 샘플(shared=true)만, 다른 교사의 실행은 섞이지 않습니다. */
    @Transactional(readOnly = true)
    public List<VerificationRunView> listLogs(long teacherId, Integer limit, FinalAction actionFilter) {
        int size = limit == null ? DEFAULT_LOG_LIMIT : Math.max(1, Math.min(limit, MAX_LOG_LIMIT));
        PageRequest page = PageRequest.of(0, size);
        List<VerificationRun> runs = actionFilter == null
                ? runRepository.findVisibleRecent(teacherId, page)
                : runRepository.findVisibleRecentByAction(teacherId, actionFilter, page);
        return runs.stream()
                .map(run -> VerificationRunView.from(run, logRepository.findByRunIdOrderByAttemptNoAsc(run.getId())))
                .toList();
    }

    public VerificationRunView faultInject(FaultInjectRequest req, Long teacherId) {
        VerificationRun run = faultInjectionService.inject(
                req.faultType(), req.isAutoRecover(), req.maxRetries(), teacherId);
        return VerificationRunView.from(run, run.getLogs());
    }

    /** 생성 후보 1건을 1차 규칙 + 2차 교차검증 파이프라인에 투입해 결과를 저장합니다. */
    public VerificationRunView verifyCandidate(VerifyCandidateRequest req, Long teacherId) {
        ContentCandidate candidate = new ContentCandidate(
                req.contentType(),
                req.factId(),
                req.questionText(),
                req.options(),
                req.answerIndex(),
                req.imageTag(),
                req.previousQuestionText(),
                req.perGroup(),
                req.groupCount(),
                req.mathSlot(),
                null,
                null,
                null,
                null,
                req.rationale());
        VerificationRun run = orchestrator.execute(candidate, null, null, 0, teacherId);
        return VerificationRunView.from(run, run.getLogs());
    }

    /**
     * 검증을 통과해 교사 승인 대기 중인 생활·안전 문항을 최종 승인하여 학생에게 출제 가능한 문항 묶음에 편입합니다.
     * classroomId 가 있으면 같은 트랜잭션에서 그 학급의 전체(활동 중) 학생에게 묶음을 배정합니다(이미 받은 학생은 건너뜀).
     * 폐기(DISCARDED)되었거나 이미 승인된 실행은 409 로 차단합니다.
     * <p>교사 간 격리: 다른 교사의 실행은 404(RUN_NOT_FOUND), 공용 실측 샘플(teacher_id NULL)은 읽기 전용이라
     * 403(SHARED_RUN_NOT_APPROVABLE). 묶음은 내 것(내가 만든 묶음)에만 넣을 수 있습니다({@link ItemSetAccess}, {@link #resolveSetCode}).
     */
    @Transactional
    public ApproveRunResponse approveRun(long runId, ApproveRunRequest req, long teacherId) {
        VerificationRun run = runRepository.findByIdForUpdate(runId)
                .filter(r -> r.isVisibleTo(teacherId))
                .orElseThrow(() -> new NeulbomException(ErrorCode.RUN_NOT_FOUND));
        if (run.isShared()) {
            throw new NeulbomException(ErrorCode.SHARED_RUN_NOT_APPROVABLE);
        }
        // 본인 학급이 아니면 "없는 학급"(404)으로 답합니다. 아무것도 바꾸기 전에 확인합니다.
        Classroom classroom = (req != null && req.classroomId() != null)
                ? classroomRepository.findByIdAndTeacherId(req.classroomId(), teacherId)
                        .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND))
                : null;
        List<String> options = run.finalOptionTexts();
        // 고장 주입 시연으로 만든 실행은 회귀 테스트용 제어 입력이라 학생에게 내지 않습니다.
        if (run.getFaultType() != null) {
            throw new NeulbomException(ErrorCode.FAULT_RUN_NOT_APPROVABLE);
        }
        if (run.getApprovalState() != ApprovalState.PENDING_TEACHER_APPROVAL
                || run.getContentType() != ContentType.SAFETY_ITEM
                || run.getFinalQuestionText() == null
                || run.getFinalImageTag() == null
                || run.getFinalAnswerIndex() == null
                || options.isEmpty()
                || run.getFinalAnswerIndex() < 0
                || run.getFinalAnswerIndex() >= options.size()) {
            throw new NeulbomException(ErrorCode.RUN_NOT_APPROVABLE);
        }

        Instant now = clock.instant();
        Teacher teacher = teacherRepository.getReferenceById(teacherId);
        Unit safetyUnit = safetyUnit();

        String setCode = resolveSetCode(req, classroom, teacherId);
        ItemSet itemSet = itemSetRepository.findByCode(setCode)
                .orElseGet(() -> itemSetRepository.save(ItemSet.approvedByTeacher(safetyUnit, setCode, teacher, now)));
        if (!ItemSetAccess.canWrite(itemSet, teacherId)) {
            throw new NeulbomException(ItemSetAccess.canRead(itemSet, teacherId)
                    ? ErrorCode.ITEM_SET_NOT_WRITABLE : ErrorCode.ITEM_SET_NOT_FOUND);
        }
        if (sharedSetInUseByOthers(itemSet, teacherId)) {
            // 공용 묶음은 모든 교사가 배정할 수 있으므로, 다른 교사가 이미 자기 학생에게 준 뒤에는 만든 교사도
            // 문항을 더 넣지 못합니다(넣으면 그 학생들의 회차에 다른 교사의 문항이 끼어듦).
            throw new NeulbomException(ErrorCode.ITEM_SET_NOT_WRITABLE);
        }

        int seq = (int) itemRepository.countByItemSetId(itemSet.getId());
        Item saved = saveSafetyItem(itemSet, seq, run);
        run.markApproved(saved.getId(), teacherId, now);
        audit.recordInCurrentTransaction(SecurityAuditLog.ROLE_TEACHER, teacherId, AuditEventType.ITEM_APPROVED,
                "검증 실행 " + run.getId() + " → 묶음 " + itemSet.getCode() + " 문항 " + saved.getId()
                        + (classroom == null ? "" : " (학급 " + classroom.getId() + " 배정)"));

        int assignedCount = 0;
        int alreadyAssignedCount = 0;
        if (classroom != null) {
            List<Long> studentIds = studentRepository.findByClassroomIdAndActiveTrueOrderByIdAsc(classroom.getId())
                    .stream().map(Student::getId).toList();
            if (!studentIds.isEmpty()) {
                AssignResponse assigned = teacherLearningService.assign(teacherId,
                        new AssignRequest(itemSet.getId(), studentIds));
                assignedCount = assigned.created().size();
                alreadyAssignedCount = assigned.skippedStudentIds().size();
            }
            // 새로 받은 학생이 없어도(이미 받은 묶음에 문항이 늘어남) 그 학급 화면은 다시 읽어야 합니다.
            // 새로 준 학생이 있으면 배정 서비스가 이미 알렸습니다.
            if (assignedCount == 0) {
                events.publish(ClassroomEventType.ASSIGNMENT_CHANGED, classroom.getId(), null, null, null);
            }
        }

        return new ApproveRunResponse(
                run.getId(),
                itemSet.getId(),
                itemSet.getCode(),
                saved.getId(),
                saved.getLabel(),
                run.getApprovalState(),
                classroom == null ? null : classroom.getId(),
                assignedCount,
                alreadyAssignedCount);
    }

    /** 생활·안전 단원(없으면 만듭니다). */
    private Unit safetyUnit() {
        return unitRepository.findByLabel(SAFETY_UNIT_LABEL).orElseGet(() -> unitRepository.save(
                new Unit(
                        SAFETY_UNIT_LABEL,
                        "생활·안전",
                        "sage",
                        "생활 속 안전을 지켜 봅시다",
                        "생활·안전 행동",
                        "상황을 보고 알맞은 행동을 골라 봅시다.",
                        "생활 속에서 안전하게 행동하는 방법을 배웠습니다.",
                        "생활 속에서 안전하게 행동하는 방법을 생각해 봅시다.")));
    }

    /**
     * 실행의 최종 후보로 학생 출제 문항 1개를 만들어 저장합니다(승인·맞춤 세트 공통).
     * 라벨 "안{seq+1}", 선택형 빈칸 1개(정답 = 최종 정답 위치), 도움말은 근거의 안전 행동 요지 → 근거 이유 → 기본 문장 순.
     */
    private Item saveSafetyItem(ItemSet itemSet, int seq, VerificationRun run) {
        List<String> options = run.finalOptionTexts();
        FactSource fact = run.getFactId() == null
                ? null
                : factSourceRepository.findByFactId(run.getFactId()).orElse(null);
        String label = SAFETY_UNIT_LABEL + (seq + 1);
        String role = fact != null ? truncate(fact.getStandardCode(), 30) : "생활안전";
        String changeNote = run.getFactId() != null ? truncate(run.getFactId(), 100) : "SAFETY_ITEM";

        Item item = new Item(
                itemSet,
                seq,
                label,
                "safety",
                null,
                "safety",
                run.getFinalImageTag(),
                1,
                1,
                run.getFinalQuestionText(),
                role,
                changeNote,
                null,
                false,
                null);
        item.setVerificationOrigin(run.getFactId(), run.getId());

        ItemBlank blank = new ItemBlank(item, 0, ItemBlank.SLOT_CHOICE, run.getFinalAnswerIndex());
        for (int i = 0; i < options.size(); i++) {
            blank.addOption(new ItemBlankOption(blank, i, i, options.get(i)));
        }
        item.addBlank(blank);

        String helpText = resolveHelpText(fact, run.getFinalRationale());
        if (helpText != null && !helpText.isBlank()) {
            item.addHelp(new ItemHelp(item, 0, truncate(helpText, 255)));
        }
        return itemRepository.save(item);
    }

    /** 최종 후보(질문·태그·정답·보기)가 온전히 있는지. */
    private static boolean hasCompleteFinalCandidate(VerificationRun run) {
        List<String> options = run.finalOptionTexts();
        return run.getFinalQuestionText() != null
                && run.getFinalImageTag() != null
                && run.getFinalAnswerIndex() != null
                && !options.isEmpty()
                && run.getFinalAnswerIndex() >= 0
                && run.getFinalAnswerIndex() < options.size();
    }

    // ---------- 교사 인라인 문구 다듬기 ----------

    private static final int MAX_EDIT_QUESTION = 200;
    private static final int MAX_EDIT_OPTION = 100;
    private static final int MAX_EDIT_RATIONALE = 500;

    /**
     * 승인 대기 중인 내 생활·안전 문항의 문구(질문·보기·그림 태그·이유)를 교사가 다듬습니다. 정답 위치와 보기 개수는
     * 바꿀 수 없습니다. 편집본은 1차 코드 규칙으로 즉시 다시 검사하고, 2차 AI 심판은 다시 부르지 않습니다(교사가 최종 판단자).
     * <ul>
     *   <li>통과: 최종 후보를 편집본으로 바꾸고 이력(applied=true)을 남긴 뒤 갱신된 실행(편집 이력 포함)을 돌려줍니다.</li>
     *   <li>실패: 실행은 그대로 두고 이력(applied=false)만 남긴 뒤 422 CANDIDATE_EDIT_RULE_FAILED.
     *       이 예외로는 트랜잭션을 되돌리지 않아 막힌 시도 기록이 저장됩니다.</li>
     * </ul>
     * 다른 교사의 실행은 404, 공용 샘플은 403(SHARED_RUN_NOT_EDITABLE), 승인됨·폐기·고장 주입·수학은 409(RUN_NOT_EDITABLE).
     * 승인과 겹치지 않게 실행 줄을 잠그고(FOR UPDATE) 읽습니다.
     */
    @Transactional(noRollbackFor = CandidateEditRejectedException.class)
    public VerificationRunView editCandidate(long runId, PipelineDtos.EditCandidateRequest req, long teacherId) {
        VerificationRun run = runRepository.findByIdForUpdate(runId)
                .filter(r -> r.isVisibleTo(teacherId))
                .orElseThrow(() -> new NeulbomException(ErrorCode.RUN_NOT_FOUND));
        if (run.isShared()) {
            throw new NeulbomException(ErrorCode.SHARED_RUN_NOT_EDITABLE);
        }
        if (run.getFaultType() != null
                || run.getContentType() != ContentType.SAFETY_ITEM
                || run.getFinalAction() == FinalAction.DISCARDED
                || run.getApprovalState() != ApprovalState.PENDING_TEACHER_APPROVAL
                || !hasCompleteFinalCandidate(run)) {
            throw new NeulbomException(ErrorCode.RUN_NOT_EDITABLE);
        }

        int answerIndex = run.getFinalAnswerIndex();
        List<String> originalOptions = run.finalOptionTexts();
        if (req.answerIndex() != null && req.answerIndex() != answerIndex) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED,
                    "정답 위치는 바꿀 수 없습니다. 정답 보기의 문구만 다듬어 주세요.");
        }
        if (req.options().size() != originalOptions.size()) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED,
                    "보기 개수는 바꿀 수 없습니다(지금 " + originalOptions.size() + "개).");
        }
        String question = cleanText(req.questionText());
        if (question.isEmpty() || question.length() > MAX_EDIT_QUESTION) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "질문은 1~" + MAX_EDIT_QUESTION + "자로 써 주세요.");
        }
        List<String> options = new java.util.ArrayList<>(req.options().size());
        for (int i = 0; i < req.options().size(); i++) {
            String o = cleanText(req.options().get(i));
            if (o.isEmpty() || o.length() > MAX_EDIT_OPTION) {
                throw new NeulbomException(ErrorCode.VALIDATION_FAILED,
                        (i + 1) + "번 보기는 1~" + MAX_EDIT_OPTION + "자로 써 주세요.");
            }
            options.add(o);
        }
        String imageTag = cleanText(req.imageTag());
        String rationale = req.rationale() == null ? run.getFinalRationale() : cleanText(req.rationale());
        if (rationale != null && rationale.length() > MAX_EDIT_RATIONALE) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "이유는 " + MAX_EDIT_RATIONALE + "자 이내로 써 주세요.");
        }
        if (rationale != null && rationale.isEmpty()) {
            rationale = null;
        }

        ContentCandidate before = new ContentCandidate(ContentType.SAFETY_ITEM, run.getFactId(),
                run.getFinalQuestionText(), originalOptions, answerIndex, run.getFinalImageTag(), null, null, null,
                null, null, null, null, null, run.getFinalRationale());
        ContentCandidate after = new ContentCandidate(ContentType.SAFETY_ITEM, run.getFactId(), question,
                List.copyOf(options), answerIndex, imageTag, null, null, null, null, null, null, null, null, rationale);
        PipelineModels.RuleCheckResult rule = ruleStageVerifier.verify(after);

        Instant now = clock.instant();
        editRepository.save(new VerificationCandidateEdit(run.getId(), teacherId, CandidateJson.toJson(before),
                CandidateJson.toJson(after), rule.passed(), rule.passed() ? "PASSED" : "FAILED", rule.reasonCode(),
                rule.detail(), now));
        audit.recordInCurrentTransaction(SecurityAuditLog.ROLE_TEACHER, teacherId, AuditEventType.ITEM_EDITED,
                "검증 실행 " + run.getId() + " 문구 다듬기 → 1차 규칙 " + (rule.passed() ? "통과(반영)"
                        : "실패(미반영, " + rule.reasonCode() + ")"));
        if (!rule.passed()) {
            throw new CandidateEditRejectedException(rule.reasonCode(), rule.detail());
        }
        run.applyTeacherEdit(question, options, imageTag, rationale, now);
        runRepository.saveAndFlush(run);
        return VerificationRunView.from(run, logRepository.findByRunIdOrderByAttemptNoAsc(run.getId()),
                editRepository.findByRunIdOrderByIdAsc(run.getId()));
    }

    /** 제어문자를 지우고(줄바꿈·탭은 공백으로) 연속 공백을 한 칸으로, 앞뒤 공백을 뗍니다. HTML 은 그대로 둡니다. */
    static String cleanText(String s) {
        if (s == null) {
            return "";
        }
        String noControl = s.replaceAll("[\\t\\n\\r\\f\\u000B]", " ").replaceAll("\\p{Cc}", "");
        return noControl.replaceAll("\\s+", " ").strip();
    }

    // ---------- 다문항 맞춤 안전 활동 세트 ----------

    private static final java.util.regex.Pattern CUSTOM_SET_CODE =
            java.util.regex.Pattern.compile("^safety-[A-Za-z0-9-]{1,23}$");

    /**
     * 고른 검증 실행 2~8개로 새 생활·안전 묶음(맞춤 세트)을 만들고 내 학급(전체 또는 고른 학생)에 배정합니다. 한 트랜잭션입니다.
     * <ul>
     *   <li>학급은 내 학급(아니면 404 CLASSROOM_NOT_FOUND), 학생은 모두 그 학급의 활동 중 학생(아니면 404 STUDENT_NOT_FOUND).</li>
     *   <li>실행: 보이지 않으면 404, 고장 주입 409(FAULT_RUN_NOT_APPROVABLE), 수학·폐기·최종 후보 없음·승인 대기/승인 외 상태 409
     *       (RUN_NOT_APPROVABLE), 공용 승인 대기 403(SHARED_RUN_NOT_APPROVABLE).</li>
     *   <li>승인 대기 중인 내 실행은 이 트랜잭션에서 승인하고(approved_item_id = 이 세트의 새 문항), 이미 승인된 실행(공용 포함)은
     *       최종 후보 내용으로 이 세트 안에 새 문항을 만듭니다(원래 묶음의 문항은 건드리지 않음).</li>
     *   <li>문항 순서 = runIds 순서, 라벨 안1..안N. 배정은 {@link TeacherLearningService#assign} 이 하고 학급 화면에 알립니다.</li>
     * </ul>
     */
    @Transactional
    public PipelineDtos.CustomSafetySetResponse createCustomSafetySet(PipelineDtos.CustomSafetySetRequest req,
            long teacherId) {
        String title = cleanText(req.title());
        if (title.length() < 2 || title.length() > 40) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "세트 이름은 2~40자로 써 주세요.");
        }
        List<Long> runIds = req.runIds();
        if (new java.util.HashSet<>(runIds).size() != runIds.size()) {
            throw new NeulbomException(ErrorCode.VALIDATION_FAILED, "같은 문항을 세트에 두 번 담을 수 없습니다.");
        }

        Classroom classroom = classroomRepository.findByIdAndTeacherId(req.classroomId(), teacherId)
                .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
        List<Long> studentIds;
        if (req.studentIds() == null || req.studentIds().isEmpty()) {
            studentIds = studentRepository.findByClassroomIdAndActiveTrueOrderByIdAsc(classroom.getId()).stream()
                    .map(Student::getId).toList();
        } else {
            studentIds = new java.util.ArrayList<>();
            for (Long id : new java.util.LinkedHashSet<>(req.studentIds())) {
                Student student = studentRepository.findByIdAndClassroomId(id, classroom.getId())
                        .filter(Student::isActive)
                        .orElseThrow(() -> new NeulbomException(ErrorCode.STUDENT_NOT_FOUND));
                studentIds.add(student.getId());
            }
        }

        // 잠금은 번호 순으로 걸어(교착 방지) 두고, 문항은 요청 순서대로 만듭니다.
        java.util.Map<Long, VerificationRun> locked = new java.util.HashMap<>();
        for (Long id : runIds.stream().sorted().toList()) {
            VerificationRun run = runRepository.findByIdForUpdate(id)
                    .filter(r -> r.isVisibleTo(teacherId))
                    .orElseThrow(() -> new NeulbomException(ErrorCode.RUN_NOT_FOUND));
            locked.put(id, run);
        }
        List<VerificationRun> runs = runIds.stream().map(locked::get).toList();
        for (VerificationRun run : runs) {
            if (run.getFaultType() != null) {
                throw new NeulbomException(ErrorCode.FAULT_RUN_NOT_APPROVABLE);
            }
            boolean pending = run.getApprovalState() == ApprovalState.PENDING_TEACHER_APPROVAL;
            boolean approved = run.getApprovalState() == ApprovalState.APPROVED;
            if (run.getContentType() != ContentType.SAFETY_ITEM
                    || run.getFinalAction() == FinalAction.DISCARDED
                    || !(pending || approved)
                    || !hasCompleteFinalCandidate(run)) {
                throw new NeulbomException(ErrorCode.RUN_NOT_APPROVABLE);
            }
            if (pending && run.isShared()) {
                throw new NeulbomException(ErrorCode.SHARED_RUN_NOT_APPROVABLE);
            }
        }

        Instant now = clock.instant();
        Teacher teacher = teacherRepository.getReferenceById(teacherId);
        ItemSet itemSet = ItemSet.approvedByTeacher(safetyUnit(), newCustomSetCode(teacherId, now), teacher, now);
        itemSet.changeTitle(title);
        itemSet = itemSetRepository.save(itemSet);

        List<PipelineDtos.CustomSetItemView> items = new java.util.ArrayList<>();
        List<Long> approvedRunIds = new java.util.ArrayList<>();
        for (int i = 0; i < runs.size(); i++) {
            VerificationRun run = runs.get(i);
            Item saved = saveSafetyItem(itemSet, i, run);
            if (run.getApprovalState() == ApprovalState.PENDING_TEACHER_APPROVAL) {
                run.markApproved(saved.getId(), teacherId, now);
                approvedRunIds.add(run.getId());
            }
            items.add(new PipelineDtos.CustomSetItemView(saved.getId(), saved.getLabel(), run.getId(), run.getFactId()));
        }
        audit.recordInCurrentTransaction(SecurityAuditLog.ROLE_TEACHER, teacherId, AuditEventType.ITEM_SET_CREATED,
                "맞춤 세트 " + itemSet.getCode() + " 문항 " + items.size() + "개(실행 " + runIds + ", 새로 승인 "
                        + approvedRunIds + ") → 학급 " + classroom.getId() + " 학생 " + studentIds.size() + "명");

        int assignedCount = 0;
        int alreadyAssignedCount = 0;
        if (!studentIds.isEmpty()) {
            AssignResponse assigned = teacherLearningService.assign(teacherId,
                    new AssignRequest(itemSet.getId(), studentIds));
            assignedCount = assigned.created().size();
            alreadyAssignedCount = assigned.skippedStudentIds().size();
        }

        return new PipelineDtos.CustomSafetySetResponse(itemSet.getId(), itemSet.getCode(), itemSet.getTitle(),
                items.size(), classroom.getId(), assignedCount, alreadyAssignedCount, List.copyOf(approvedRunIds),
                List.copyOf(items));
    }

    /** "safety-x{교사}-{base36 밀리초}" 꼴(30자 이내, safety- 규칙 만족). 이미 있으면 접미사를 붙여 다시 고릅니다. */
    private String newCustomSetCode(long teacherId, Instant now) {
        String base = "safety-x" + teacherId + "-" + Long.toString(now.toEpochMilli(), 36);
        for (int attempt = 0; attempt < 50; attempt++) {
            String code = attempt == 0 ? base : base + "-" + Integer.toString(attempt, 36);
            if (code.length() > 30 || !CUSTOM_SET_CODE.matcher(code).matches()) {
                break;
            }
            if (itemSetRepository.findByCode(code).isEmpty()) {
                return code;
            }
        }
        // 교사 번호가 아주 길거나 같은 밀리초에 50번 넘게 겹친 경우: 무작위 꼬리로 한 번 더 짧게 만듭니다.
        String fallback = "safety-x" + Long.toString(teacherId, 36) + "-"
                + Long.toString(java.util.concurrent.ThreadLocalRandom.current().nextLong(Long.MAX_VALUE), 36);
        return fallback.length() > 30 ? fallback.substring(0, 30) : fallback;
    }

    /**
     * 승인 문항을 넣을 묶음 코드.
     * <ul>
     *   <li>itemSetCode 를 주면 그 코드. 단 "safety-c&lt;번호&gt;" 모양이면 그 번호가 내 학급이어야 합니다(아니면 404).</li>
     *   <li>없고 학급을 고르면 "safety-c&lt;학급 번호&gt;".</li>
     *   <li>둘 다 없으면 공용 묶음 "safety-life". 단 이미 다른 교사가 만든 공용 묶음이거나, 다른 교사의 학생이 이미 받은
     *       공용 묶음이면 내 묶음 "safety-t&lt;교사 번호&gt;".</li>
     *   <li>"safety-t&lt;번호&gt;" 모양은 그 번호가 내 교사 번호일 때만 쓸 수 있습니다(아니면 404).</li>
     * </ul>
     */
    private String resolveSetCode(ApproveRunRequest req, Classroom classroom, long teacherId) {
        if (req != null && req.itemSetCode() != null && !req.itemSetCode().isBlank()) {
            String code = req.itemSetCode().trim();
            java.util.regex.Matcher m = CLASSROOM_SET_CODE.matcher(code);
            if (m.matches()) {
                long classroomId = Long.parseLong(m.group(1));
                classroomRepository.findByIdAndTeacherId(classroomId, teacherId)
                        .orElseThrow(() -> new NeulbomException(ErrorCode.CLASSROOM_NOT_FOUND));
            }
            java.util.regex.Matcher t = TEACHER_SET_CODE.matcher(code);
            if (t.matches() && !t.group(1).equals(String.valueOf(teacherId))) {
                // 남의 개인 묶음 코드를 먼저 차지하면 그 교사의 기본 승인 경로가 막히므로 쓸 수 없습니다.
                throw new NeulbomException(ErrorCode.ITEM_SET_NOT_FOUND);
            }
            return code;
        }
        if (classroom != null) {
            return "safety-c" + classroom.getId();
        }
        return itemSetRepository.findByCode(DEFAULT_SAFETY_SET_CODE)
                .filter(set -> !ItemSetAccess.canWrite(set, teacherId) || sharedSetInUseByOthers(set, teacherId))
                .map(set -> "safety-t" + teacherId)
                .orElse(DEFAULT_SAFETY_SET_CODE);
    }

    /** 공용 묶음(safety-life)을 다른 교사의 학생이 이미 받았는지. */
    private boolean sharedSetInUseByOthers(ItemSet set, long teacherId) {
        return ItemSetAccess.SHARED_SAFETY_CODE.equals(set.getCode()) && set.getId() != null
                && assignmentRepository.existsByItemSetIdAndClassroom_Teacher_IdNot(set.getId(), teacherId);
    }

    private static String resolveHelpText(FactSource fact, String rationale) {
        if (fact != null && fact.getSafeActionHint() != null && !fact.getSafeActionHint().isBlank()) {
            return fact.getSafeActionHint();
        }
        if (rationale != null && !rationale.isBlank()) {
            return rationale;
        }
        return "그림과 문장을 천천히 다시 읽고 안전한 행동을 골라 봅시다.";
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return "";
        }
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
