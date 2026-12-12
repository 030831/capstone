package kr.neulbom.api.learning;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AssignmentCriterionRepository extends JpaRepository<AssignmentCriterion, Long> {

    Optional<AssignmentCriterion> findByAssignmentId(Long assignmentId);

    /** 여러 활동의 기준을 한 번에(학생의 활동 목록, 학급의 살펴볼 것). */
    List<AssignmentCriterion> findByAssignmentIdIn(Collection<Long> assignmentIds);
}
