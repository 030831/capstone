package kr.neulbom.api.pipeline;

import java.util.LinkedHashMap;
import java.util.Map;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;

/**
 * 교사 편집본이 1차 코드 규칙에 막혔을 때(422 CANDIDATE_EDIT_RULE_FAILED). 막힌 시도도 편집 이력에 남겨야 하므로
 * {@link PipelineService#editCandidate} 는 이 예외로는 트랜잭션을 되돌리지 않습니다(noRollbackFor).
 */
public class CandidateEditRejectedException extends NeulbomException {

    public CandidateEditRejectedException(String ruleReasonCode, String ruleDetail) {
        super(ErrorCode.CANDIDATE_EDIT_RULE_FAILED,
                "다듬은 문구가 1차 코드 규칙을 통과하지 못해 반영하지 않았습니다"
                        + (ruleDetail == null || ruleDetail.isBlank() ? "." : ": " + ruleDetail),
                props(ruleReasonCode, ruleDetail));
    }

    private static Map<String, Object> props(String ruleReasonCode, String ruleDetail) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ruleReasonCode", ruleReasonCode);
        m.put("ruleDetail", ruleDetail);
        return m;
    }
}
