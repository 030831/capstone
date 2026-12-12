package kr.neulbom.api.studio;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VisualMathStudentStateRepository extends JpaRepository<VisualMathStudentState, Long> {

    List<VisualMathStudentState> findByTeacherIdOrderByIdAsc(long teacherId);

    Optional<VisualMathStudentState> findByTeacherIdAndStudentKey(long teacherId, String studentKey);
}
