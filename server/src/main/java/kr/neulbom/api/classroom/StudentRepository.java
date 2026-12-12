package kr.neulbom.api.classroom;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentRepository extends JpaRepository<Student, Long> {

    List<Student> findByClassroomIdOrderByIdAsc(Long classroomId);

    List<Student> findByClassroomIdAndActiveTrueOrderByIdAsc(Long classroomId);

    Optional<Student> findByIdAndClassroomId(Long id, Long classroomId);

    boolean existsByClassroomIdAndAlias(Long classroomId, String alias);

    /** 교사 본인 학급의 학생만 찾습니다. 다른 교사의 학생이면 비어 있는 결과(→ 404). */
    Optional<Student> findByIdAndClassroom_Teacher_Id(Long id, Long teacherId);
}
