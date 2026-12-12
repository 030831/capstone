package kr.neulbom.api.classroom;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/** 학급·학생 API 의 요청/응답 모양. */
public final class ClassroomDtos {

    private ClassroomDtos() {
    }

    public record CreateClassroomRequest(@NotBlank @Size(max = 50) String name) {
    }

    /** 학급 이름 변경. 앞뒤 공백을 뗀 뒤 1~50자(서비스가 검사). */
    public record UpdateClassroomRequest(String name) {
    }

    /**
     * 학생 수정: 모든 필드가 선택입니다. pin 과 clearPin=true 를 함께 보내면 400.
     * alias 1~30자(앞뒤 공백 제거), avatar 12종 중 하나, pin 숫자 4자리, clearPin=true 로 PIN 해제, active 로 보관(false)/복원(true).
     */
    public record UpdateStudentRequest(
            @Size(max = 60) String alias,
            @Size(max = 30) String avatar,
            @Pattern(regexp = "^[0-9]{4}$", message = "PIN 은 숫자 4자리입니다") String pin,
            Boolean clearPin,
            Boolean active) {
    }

    public record ClassroomResponse(long id, String name, String joinCode, Instant createdAt) {

        static ClassroomResponse from(Classroom c) {
            return new ClassroomResponse(c.getId(), c.getName(), c.getJoinCode(), c.getCreatedAt());
        }
    }

    public record CreateStudentRequest(
            @NotBlank @Size(max = 30) String alias,
            @NotBlank @Size(max = 30) String avatar,
            @Pattern(regexp = "^[0-9]{4}$", message = "PIN 은 숫자 4자리입니다") String pin) {
    }

    /** 교사용 학생 정보. */
    public record StudentResponse(long id, String alias, String avatar, boolean hasPin, boolean active) {

        static StudentResponse from(Student s) {
            return new StudentResponse(s.getId(), s.getAlias(), s.getAvatar(), s.hasPin(), s.isActive());
        }
    }

    /** 교사용 학생 한 명: 학생 정보와 그 학생의 학급(화면의 위치 표시에 씀). */
    public record StudentDetailResponse(long id, String alias, String avatar, boolean hasPin, boolean active,
            long classroomId, String classroomName) {

        static StudentDetailResponse from(Student s) {
            return new StudentDetailResponse(s.getId(), s.getAlias(), s.getAvatar(), s.hasPin(), s.isActive(),
                    s.getClassroom().getId(), s.getClassroom().getName());
        }
    }

    /** 학생 접속 화면용(로그인 전). 학생을 고르는 데 필요한 것만 담습니다. */
    public record PublicStudentResponse(long id, String alias, String avatar, boolean hasPin) {

        static PublicStudentResponse from(Student s) {
            return new PublicStudentResponse(s.getId(), s.getAlias(), s.getAvatar(), s.hasPin());
        }
    }
}
