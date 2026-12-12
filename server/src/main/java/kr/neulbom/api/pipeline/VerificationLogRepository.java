package kr.neulbom.api.pipeline;

import java.util.List;
import kr.neulbom.api.pipeline.PipelineModels.StageStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface VerificationLogRepository extends JpaRepository<VerificationLog, Long> {

    List<VerificationLog> findByRunIdOrderByAttemptNoAsc(Long runId);

    List<VerificationLog> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);

    long countByRuleStatus(StageStatus status);

    long countByCrossStatus(StageStatus status);

    /** 내 실행 + 공용 샘플의 시도 기록만으로 낸 1차 규칙 평균 시간. */
    @Query("SELECT COALESCE(AVG(l.ruleDurationMs), 0) FROM VerificationLog l WHERE l.ruleStatus <> kr.neulbom.api.pipeline.PipelineModels$StageStatus.SKIPPED"
            + " AND (l.run.teacherId = :teacherId OR l.run.teacherId IS NULL)")
    double averageVisibleRuleDurationMs(@org.springframework.data.repository.query.Param("teacherId") long teacherId);

    @Query("SELECT COALESCE(AVG(l.crossDurationMs), 0) FROM VerificationLog l WHERE l.crossStatus <> kr.neulbom.api.pipeline.PipelineModels$StageStatus.SKIPPED"
            + " AND (l.run.teacherId = :teacherId OR l.run.teacherId IS NULL)")
    double averageVisibleCrossDurationMs(@org.springframework.data.repository.query.Param("teacherId") long teacherId);
}
