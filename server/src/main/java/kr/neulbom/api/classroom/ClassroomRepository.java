package kr.neulbom.api.classroom;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClassroomRepository extends JpaRepository<Classroom, Long> {

    /** 교사 본인의 학급만 찾습니다. 다른 교사의 학급이면 비어 있는 결과(→ 404)가 됩니다. */
    Optional<Classroom> findByIdAndTeacherId(Long id, Long teacherId);

    List<Classroom> findByTeacherIdOrderByIdAsc(Long teacherId);

    Optional<Classroom> findByJoinCode(String joinCode);

    boolean existsByJoinCode(String joinCode);
}
