package kr.neulbom.api.learning;

import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.NeulbomException;
import kr.neulbom.api.learning.LearningDtos.SubmitRequest;
import kr.neulbom.api.learning.LearningDtos.SubmitResponse;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

/**
 * 답 제출의 입구. 트랜잭션은 {@link SubmissionGrader} 에 있고, 여기서는 DB UNIQUE 제약 위반만 처리합니다.
 * <p>같은 문항에 대한 요청은 {@link SubmissionGrader} 가 문항 결과 줄을 잠가 한 줄로 세우므로 보통은 여기까지 오지 않습니다.
 * 그래도 잠금 밖에서 겹치는 경우(예: 같은 clientRequestId 를 서로 다른 문항에 동시에 보냄)에는
 * DB 의 UNIQUE(client_request_id)·UNIQUE(item_result_id, blank_seq, attempt_no) 제약이 하나만 남기고 나머지를 막습니다.
 * 막힌 쪽은 트랜잭션이 취소되었으므로, 새 트랜잭션에서 먼저 저장된 줄을 찾아 같은 응답을 돌려줍니다(없으면 409).
 */
@Service
public class SubmissionService {

    private final SubmissionGrader grader;

    public SubmissionService(SubmissionGrader grader) {
        this.grader = grader;
    }

    public SubmitResponse submit(long studentId, long sessionId, long itemId, SubmitRequest req) {
        try {
            return grader.grade(studentId, sessionId, itemId, req);
        } catch (DataIntegrityViolationException e) {
            // 같은 요청 번호가 먼저 저장됐다면 그 응답을, 아니면(다른 요청과 시도 번호가 겹침) 409 로 다시 보내 달라고 합니다.
            return grader.replay(studentId, sessionId, itemId, req.clientRequestId())
                    .orElseThrow(() -> new NeulbomException(ErrorCode.CONCURRENT_SUBMISSION));
        }
    }
}
