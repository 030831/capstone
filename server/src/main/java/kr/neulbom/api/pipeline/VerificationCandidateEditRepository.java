package kr.neulbom.api.pipeline;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VerificationCandidateEditRepository extends JpaRepository<VerificationCandidateEdit, Long> {

    /** 실행 하나의 편집 이력(오래된 것부터). 인덱스 (run_id, id) 를 탑니다. */
    List<VerificationCandidateEdit> findByRunIdOrderByIdAsc(Long runId);
}
