package kr.neulbom.api.pipeline;

import jakarta.validation.Valid;
import java.util.List;
import kr.neulbom.api.auth.AuthPrincipal;
import kr.neulbom.api.auth.CurrentPrincipal;
import kr.neulbom.api.pipeline.PipelineDtos.ApproveRunRequest;
import kr.neulbom.api.pipeline.PipelineDtos.ApproveRunResponse;
import kr.neulbom.api.pipeline.PipelineDtos.CustomSafetySetRequest;
import kr.neulbom.api.pipeline.PipelineDtos.CustomSafetySetResponse;
import kr.neulbom.api.pipeline.PipelineDtos.EditCandidateRequest;
import kr.neulbom.api.pipeline.PipelineDtos.FactView;
import kr.neulbom.api.pipeline.PipelineDtos.FaultInjectRequest;
import kr.neulbom.api.pipeline.PipelineDtos.GenerateRequest;
import kr.neulbom.api.pipeline.PipelineDtos.PipelineSummaryResponse;
import kr.neulbom.api.pipeline.PipelineDtos.VerificationRunView;
import kr.neulbom.api.pipeline.PipelineDtos.VerifyCandidateRequest;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 교사용 다단계 검증·자동 복구 파이프라인 현황·감사 로그·고장 주입·후보 검증·최종 승인 API.
 * {@code /api/teacher/**} 경로이므로 교사 토큰({@code ROLE_TEACHER})만 접근할 수 있습니다.
 */
@RestController
public class TeacherPipelineController {

    private final PipelineService pipelineService;

    public TeacherPipelineController(PipelineService pipelineService) {
        this.pipelineService = pipelineService;
    }

    @GetMapping("/api/teacher/pipeline/summary")
    public PipelineSummaryResponse summary(@CurrentPrincipal AuthPrincipal me) {
        return pipelineService.summary(me.id());
    }

    /** 공식 근거 목록. category = SAFETY_LIFE | CURRICULUM_MATH (생략하면 전체). */
    @GetMapping("/api/teacher/pipeline/facts")
    public List<FactView> facts(@CurrentPrincipal AuthPrincipal me, @RequestParam(required = false) String category) {
        return pipelineService.listFacts(category, me.id());
    }

    /** 근거 하나로 서버가 문항을 생성하고 1차 규칙·2차 심판·재생성까지 거친 결과를 돌려줍니다. */
    @PostMapping("/api/teacher/pipeline/generate")
    public VerificationRunView generate(
            @CurrentPrincipal AuthPrincipal me,
            @Valid @RequestBody GenerateRequest request) {
        return pipelineService.generate(request, me.id());
    }

    @GetMapping("/api/teacher/pipeline/runs/{runId}")
    public VerificationRunView run(@CurrentPrincipal AuthPrincipal me, @PathVariable long runId) {
        return pipelineService.getRun(runId, me.id());
    }

    @GetMapping("/api/teacher/pipeline/logs")
    public List<VerificationRunView> logs(
            @CurrentPrincipal AuthPrincipal me,
            @RequestParam(required = false) Integer limit,
            @RequestParam(required = false) FinalAction action) {
        return pipelineService.listLogs(me.id(), limit, action);
    }

    @PostMapping("/api/teacher/pipeline/fault-inject")
    public VerificationRunView faultInject(
            @CurrentPrincipal AuthPrincipal me,
            @Valid @RequestBody FaultInjectRequest request) {
        return pipelineService.faultInject(request, me.id());
    }

    @PostMapping("/api/teacher/pipeline/verify")
    public VerificationRunView verifyCandidate(
            @CurrentPrincipal AuthPrincipal me,
            @Valid @RequestBody VerifyCandidateRequest request) {
        return pipelineService.verifyCandidate(request, me.id());
    }

    @PostMapping("/api/teacher/pipeline/runs/{runId}/approve")
    public ApproveRunResponse approveRun(
            @CurrentPrincipal AuthPrincipal me,
            @PathVariable long runId,
            @Valid @RequestBody(required = false) ApproveRunRequest request) {
        return pipelineService.approveRun(runId, request, me.id());
    }

    /**
     * 교사 인라인 문구 다듬기: 승인 대기 중인 내 생활·안전 문항의 질문·보기·그림 태그·이유를 고치고 1차 코드 규칙으로 다시
     * 검사합니다(정답 위치·보기 개수는 바꿀 수 없음). 규칙에 막히면 422 CANDIDATE_EDIT_RULE_FAILED.
     */
    @PatchMapping("/api/teacher/pipeline/runs/{runId}/candidate")
    public VerificationRunView editCandidate(
            @CurrentPrincipal AuthPrincipal me,
            @PathVariable long runId,
            @Valid @RequestBody EditCandidateRequest request) {
        return pipelineService.editCandidate(runId, request, me.id());
    }

    /** 고른 검증 실행 2~8개로 맞춤 안전 활동 세트를 만들어 내 학급에 출제합니다(201). */
    @PostMapping("/api/teacher/item-sets/custom-safety")
    @ResponseStatus(HttpStatus.CREATED)
    public CustomSafetySetResponse createCustomSafetySet(
            @CurrentPrincipal AuthPrincipal me,
            @Valid @RequestBody CustomSafetySetRequest request) {
        return pipelineService.createCustomSafetySet(request, me.id());
    }
}
