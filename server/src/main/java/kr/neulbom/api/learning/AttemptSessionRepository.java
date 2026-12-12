package kr.neulbom.api.learning;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AttemptSessionRepository extends JpaRepository<AttemptSession, Long> {

    /** 학생 본인의 회차만 찾습니다. 다른 학생의 회차면 비어 있는 결과(→ 404). */
    Optional<AttemptSession> findByIdAndStudentId(Long id, Long studentId);

    Optional<AttemptSession> findFirstByAssignmentIdAndMediumAndStatusOrderByIdDesc(Long assignmentId, Medium medium,
            SessionStatus status);

    List<AttemptSession> findByAssignmentIdInOrderByIdAsc(Collection<Long> assignmentIds);

    /** 교사 본인 학급의 회차만 찾습니다. 다른 교사의 회차면 비어 있는 결과(→ 404). */
    Optional<AttemptSession> findByIdAndAssignment_Classroom_Teacher_Id(Long id, Long teacherId);

    /** 한 학생의 회차 전부, 최신순(시작 시각이 같으면 나중에 만든 것이 앞). */
    List<AttemptSession> findByStudentIdOrderByStartedAtDescIdDesc(Long studentId);

    /** 한 학급의 회차 중 상태가 status 인 것 전부(만든 순서). 수업 중 화면이 진행 중인 회차를 찾는 데 씁니다. */
    List<AttemptSession> findByAssignment_Classroom_IdAndStatusOrderByIdAsc(Long classroomId, SessionStatus status);

    /** 여러 학생의 회차 전부, 학생마다 최신순으로 쓰기 좋게(시작 시각 최신순). 학생 목록의 최근 회차에 씀. */
    List<AttemptSession> findByStudentIdInOrderByStartedAtDescIdDesc(Collection<Long> studentIds);

    /** 한 학생의 회차 중 상태가 status 인 것(만든 순서). 학생 미러링이 진행 중인 회차를 찾는 데 씁니다. */
    List<AttemptSession> findByStudentIdAndStatusOrderByIdAsc(Long studentId, SessionStatus status);

    /** 한 학급에서 status·medium 인 회차를 가진 보관하지 않은 학생 수(오늘 요약의 "지금 하는 학생"). */
    @Query("select count(distinct s.student.id) from AttemptSession s where s.assignment.classroom.id = :classroomId "
            + "and s.status = :status and s.medium = :medium and s.student.active = true")
    long countActiveStudentsWithSession(@Param("classroomId") Long classroomId, @Param("status") SessionStatus status,
            @Param("medium") Medium medium);

    /** 한 학급에서 [from, to) 사이에 끝난 회차 수(태블릿·종이 모두, 보관하지 않은 학생만). */
    @Query("select count(s) from AttemptSession s where s.assignment.classroom.id = :classroomId "
            + "and s.status = :status and s.completedAt >= :from and s.completedAt < :to and s.student.active = true")
    long countCompletedBetween(@Param("classroomId") Long classroomId, @Param("status") SessionStatus status,
            @Param("from") Instant from, @Param("to") Instant to);
}
