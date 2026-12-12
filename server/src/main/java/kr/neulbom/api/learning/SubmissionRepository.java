package kr.neulbom.api.learning;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubmissionRepository extends JpaRepository<Submission, Long> {

    Optional<Submission> findByClientRequestId(String clientRequestId);

    int countByItemResultIdAndBlankSeq(Long itemResultId, int blankSeq);

    /** 한 문항 결과의 제출 기록을 들어온 순서대로. */
    List<Submission> findByItemResultIdOrderByIdAsc(Long itemResultId);

    /** 한 회차의 모든 제출 기록을 들어온 순서대로(이어 하기 응답을 만들 때 한 번에 읽음). */
    List<Submission> findByItemResult_Session_IdOrderByIdAsc(Long sessionId);

    /** 여러 회차의 제출 기록을 들어온 순서대로(수업 중 화면에서 학급의 진행 중 회차를 한 번에 읽음). */
    List<Submission> findByItemResult_Session_IdInOrderByIdAsc(Collection<Long> sessionIds);
}
