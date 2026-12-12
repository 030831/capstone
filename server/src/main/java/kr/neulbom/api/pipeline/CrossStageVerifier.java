package kr.neulbom.api.pipeline;

import kr.neulbom.api.pipeline.PipelineModels.ContentCandidate;
import kr.neulbom.api.pipeline.PipelineModels.CrossCheckResult;

/**
 * 2차 AI/교차 검증 인터페이스.
 * 테스트·오프라인 시연에서는 {@link DeterministicCrossStageVerifier} 가 동작하며,
 * {@code neulbom.pipeline.cross-adapter=http} 설정으로 로컬 LLM(Qwen3) 또는 외부 API 어댑터로 교체할 수 있습니다.
 */
public interface CrossStageVerifier {

    String adapterName();

    CrossCheckResult verify(ContentCandidate candidate, FactSource fact);
}
