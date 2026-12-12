package kr.neulbom.api.note;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ObservationNoteRepository extends JpaRepository<ObservationNote, Long> {

    /** 삭제하지 않은 메모를 최신순으로. [from, to) 범위. */
    @Query("select n from ObservationNote n where n.studentId = :studentId and n.deletedAt is null "
            + "and n.createdAt >= :from and n.createdAt < :to order by n.createdAt desc, n.id desc")
    List<ObservationNote> findRecent(@Param("studentId") long studentId, @Param("from") Instant from,
            @Param("to") Instant to, Pageable pageable);

    /** 작성한 교사 본인의 삭제하지 않은 메모만. */
    Optional<ObservationNote> findByIdAndTeacherIdAndDeletedAtIsNull(Long id, long teacherId);
}
