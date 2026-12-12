package kr.neulbom.api.pipeline;

import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.TaskType;

/**
 * 생활·안전 문항 생성 어댑터. 2차 심판({@link CrossStageVerifier})과는 완전히 별개의 빈입니다.
 * <ul>
 *   <li>{@link DeterministicCandidateGenerator}: 오프라인 기본값. 근거의 행동 힌트로 문항을 조립합니다(LLM 아님).</li>
 *   <li>{@link HttpCandidateGenerator}: {@code neulbom.pipeline.gen-adapter=http}. 실제 LLM 으로 생성합니다.</li>
 * </ul>
 * 구현체는 실패해도 예외를 던지지 않고 {@link GenerationResult#failed(String, int)} 를 돌려줘야 합니다.
 * 그러면 오케스트레이터가 1차 규칙(MISSING_REQUIRED_FIELD)에서 막고 재생성합니다.
 */
public interface CandidateGenerator {

    /** 화면·기록에 남기는 생성기 이름(예: deterministic, http-anthropic:claude-haiku-4-5-20251001). */
    String adapterName();

    /** 실제 LLM 을 부르는 생성기이면 true. */
    boolean isLive();

    /**
     * @param fact                 문항의 근거(이 근거 안에서만 만듭니다)
     * @param taskType             문항 유형
     * @param feedbackOrNull       재생성이면 직전 불합격 피드백, 첫 생성이면 null
     * @param previousQuestionTexts 같은 근거로 만든 직전 문항들(표현이 겹치지 않게 하려는 참고용, 오래된 것부터)
     */
    GenerationResult generate(FactSource fact, TaskType taskType, RetryFeedback feedbackOrNull,
            List<String> previousQuestionTexts);

    /**
     * 생성 결과.
     *
     * @param candidate     생성한 후보(생성 실패이면 필수 필드가 빈 후보)
     * @param durationMs    생성에 걸린 시간(ms)
     * @param failureDetail 생성 실패 사유(성공이면 null). 키·응답 원문은 담지 않습니다.
     */
    record GenerationResult(ContentCandidate candidate, int durationMs, String failureDetail) {

        public boolean isFailure() {
            return failureDetail != null;
        }

        public static GenerationResult success(ContentCandidate candidate, int durationMs) {
            return new GenerationResult(candidate, durationMs, null);
        }

        /** 필수 필드가 비어 1차 규칙에서 막히는 "생성 실패" 후보를 만듭니다. */
        public static GenerationResult failed(String factId, String failureDetail, int durationMs) {
            ContentCandidate empty = new ContentCandidate(
                    PipelineModels.ContentType.SAFETY_ITEM, factId, null, null, null, null, null,
                    null, null, null, null, null, null, null, "생성 실패: " + failureDetail);
            return new GenerationResult(empty, durationMs, failureDetail);
        }
    }

    /**
     * 재생성 요청에 실어 보내는 직전 불합격 피드백(실패 단계·사유 코드·상세 사유·근거의 허용 그림 태그).
     *
     * @param retryAttemptNo 1부터 시작하는 재시도 번호
     * @param stage          "RULE" 또는 "CROSS"
     * @param previous       직전 후보
     */
    record RetryFeedback(int retryAttemptNo, String stage, String reasonCode, String detail,
            List<String> allowedImageTags, ContentCandidate previous) {
    }
}
