package kr.neulbom.api.pipeline;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import kr.neulbom.api.pipeline.PipelineModels.ApprovalState;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import kr.neulbom.api.pipeline.PipelineModels.FinalAction;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VerificationRunRepository extends JpaRepository<VerificationRun, Long> {

    Optional<VerificationRun> findByRunUid(String runUid);

    /** 승인할 실행을 잠그고 읽습니다(SELECT ... FOR UPDATE). 같은 실행을 두 번 빨리 승인해도 문항이 둘 생기지 않게 합니다. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from VerificationRun r where r.id = :id")
    Optional<VerificationRun> findByIdForUpdate(@Param("id") long id);

    // ---------- 교사 간 격리: 내 실행 + 공용 실측 샘플(teacher_id IS NULL)만 ----------
    // (교사 구분 없는 목록·집계 메서드는 다른 교사의 실행이 섞이므로 두지 않습니다.)

    String VISIBLE = "(r.teacherId = :teacherId or r.teacherId is null)";

    @Query("select r from VerificationRun r where r.id = :id and " + VISIBLE)
    Optional<VerificationRun> findVisible(@Param("id") long id, @Param("teacherId") long teacherId);

    @Query("select r from VerificationRun r where " + VISIBLE + " order by r.createdAt desc, r.id desc")
    List<VerificationRun> findVisibleRecent(@Param("teacherId") long teacherId, Pageable pageable);

    @Query("select r from VerificationRun r where r.finalAction = :action and " + VISIBLE
            + " order by r.createdAt desc, r.id desc")
    List<VerificationRun> findVisibleRecentByAction(@Param("teacherId") long teacherId,
            @Param("action") FinalAction action, Pageable pageable);

    /** 같은 근거로 직전에 통과한 문항(최신순). 다른 교사의 문항 문장이 내 생성 참고에 섞이지 않게 보이는 것만. */
    @Query("select r from VerificationRun r where r.factId = :factId and r.finalQuestionText is not null and " + VISIBLE
            + " order by r.id desc")
    List<VerificationRun> findVisiblePassedByFact(@Param("teacherId") long teacherId, @Param("factId") String factId,
            Pageable pageable);

    /**
     * 근거별 실행 수·승인 수(그룹 쿼리 1번): [factId, 실행 수, 승인 수]. 내 실행 + 공용 샘플만 셉니다.
     */
    @Query("select r.factId, count(r), sum(case when r.approvalState = :approved then 1 else 0 end) "
            + "from VerificationRun r where r.factId is not null and " + VISIBLE + " group by r.factId")
    List<Object[]> countVisibleByFact(@Param("teacherId") long teacherId, @Param("approved") ApprovalState approved);

    @Query("select count(r) from VerificationRun r where " + VISIBLE)
    long countVisible(@Param("teacherId") long teacherId);

    @Query("select count(r) from VerificationRun r where r.finalAction = :action and " + VISIBLE)
    long countVisibleByFinalAction(@Param("teacherId") long teacherId, @Param("action") FinalAction action);

    @Query("select count(r) from VerificationRun r where r.approvalState = :state and " + VISIBLE)
    long countVisibleByApprovalState(@Param("teacherId") long teacherId, @Param("state") ApprovalState state);

    @Query("select count(r) from VerificationRun r where r.blockedStage = :stage and " + VISIBLE)
    long countVisibleByBlockedStage(@Param("teacherId") long teacherId, @Param("stage") String stage);

    @Query("select coalesce(avg(r.totalDurationMs), 0) from VerificationRun r where " + VISIBLE)
    double averageVisibleTotalDurationMs(@Param("teacherId") long teacherId);

    /**
     * 이 교사가 지금 승인할 수 있는 실행 수(오늘 요약의 "승인 대기"). 교사 소유 것만(공용 샘플 제외),
     * 승인 대기 상태이면서 폐기되지 않았고 고장 주입이 아닌 생활·안전 문항.
     */
    @Query("select count(r) from VerificationRun r where r.teacherId = :teacherId and r.approvalState = :state "
            + "and r.faultType is null and r.contentType = :contentType and r.finalAction <> :discarded")
    long countApprovableByTeacher(@Param("teacherId") long teacherId, @Param("state") ApprovalState state,
            @Param("contentType") ContentType contentType, @Param("discarded") FinalAction discarded);
}
