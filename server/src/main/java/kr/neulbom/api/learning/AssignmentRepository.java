package kr.neulbom.api.learning;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AssignmentRepository extends JpaRepository<Assignment, Long> {

    boolean existsByStudentIdAndItemSetId(Long studentId, Long itemSetId);

    /** 이 묶음을 다른 교사(학급 주인)의 학생이 받았는지. 공용 묶음에 문항을 더 넣어도 되는지 판단할 때 씁니다. */
    boolean existsByItemSetIdAndClassroom_Teacher_IdNot(Long itemSetId, Long teacherId);

    List<Assignment> findByClassroomIdOrderByIdAsc(Long classroomId);

    List<Assignment> findByStudentIdAndStatusOrderByIdAsc(Long studentId, AssignmentStatus status);

    /** 한 학생이 받은 활동 전부(준 순서). */
    List<Assignment> findByStudentIdOrderByIdAsc(Long studentId);

    /** 교사 본인 학급의 활동만 찾습니다. 다른 교사의 활동이면 비어 있는 결과(→ 404). */
    Optional<Assignment> findByIdAndClassroom_Teacher_Id(Long id, Long teacherId);

    /**
     * 학생 본인의 활동을 찾으면서 그 줄을 잠급니다(SELECT ... FOR UPDATE).
     * 같은 학생이 "시작"을 두 번 빨리 눌러도 회차가 둘 생기지 않게 하려고 씁니다.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Assignment a where a.id = :id and a.student.id = :studentId")
    Optional<Assignment> findMineForUpdate(@Param("id") Long id, @Param("studentId") Long studentId);
}
