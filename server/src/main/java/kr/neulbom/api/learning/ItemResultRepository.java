package kr.neulbom.api.learning;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ItemResultRepository extends JpaRepository<ItemResult, Long> {

    /** 회차의 문항별 결과를 문항 순서(seq)대로. */
    List<ItemResult> findBySessionIdOrderByItemSeqAsc(Long sessionId);

    /** 여러 회차의 문항 결과를 한 번에(학생의 회차 목록 집계에 씀). */
    List<ItemResult> findBySessionIdIn(Collection<Long> sessionIds);

    /**
     * 회차 안 문항 결과 한 줄을 찾으면서 잠급니다(SELECT ... FOR UPDATE).
     * 같은 문항에 답이 동시에 두 개 와도 한 번에 하나씩 채점되게 합니다.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from ItemResult r where r.session.id = :sessionId and r.item.id = :itemId")
    Optional<ItemResult> findForUpdate(@Param("sessionId") Long sessionId, @Param("itemId") Long itemId);
}
