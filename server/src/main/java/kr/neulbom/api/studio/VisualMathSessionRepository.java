package kr.neulbom.api.studio;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VisualMathSessionRepository extends JpaRepository<VisualMathSession, Long> {

    List<VisualMathSession> findTop5ByTeacherIdAndStudentKeyOrderByIdDesc(long teacherId, String studentKey);
}
