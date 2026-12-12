package kr.neulbom.api.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/** 인증·계정 API 의 요청/응답 모양(P1 API 계약서 기준). */
public final class AuthDtos {

    private AuthDtos() {
    }

    public record TeacherLoginRequest(
            @NotBlank(message = "이메일을 입력해 주세요.") @Size(max = 190, message = "이메일이 너무 깁니다.") String email,
            @NotBlank(message = "비밀번호를 입력해 주세요.") @Size(max = 200, message = "비밀번호가 너무 깁니다.") String password) {
    }

    public record StudentLoginRequest(
            @NotBlank @Size(min = 6, max = 6) String joinCode,
            @NotNull Long studentId,
            @Pattern(regexp = "^[0-9]{4}$", message = "PIN 은 숫자 4자리입니다") String pin) {
    }

    /** 학생 로그인 응답(학생은 Refresh 토큰이 없음). */
    public record TokenResponse(String accessToken) {
    }

    public record SignupRequest(
            @NotBlank(message = "이름을 입력해 주세요.") @Size(min = 2, max = 30, message = "이름은 2자 이상 30자 이하로 적어 주세요.") String name,
            @Size(max = 80, message = "학교/기관명은 80자 이하로 적어 주세요.") String schoolName,
            @NotBlank(message = "이메일을 입력해 주세요.") @Email(message = "이메일 형식이 아닙니다.")
            @Size(max = 190, message = "이메일이 너무 깁니다.") String email,
            @NotBlank(message = "비밀번호를 입력해 주세요.") @Size(max = 200, message = "비밀번호가 너무 깁니다.") String password,
            @Size(max = 50, message = "학급 이름은 50자 이하로 적어 주세요.") String initialClassroomName) {
    }

    /** 교사 계정 정보(로그인 응답의 teacher, GET /api/teacher/account/me). */
    public record TeacherAccount(long id, String name, String email, String schoolName, String roleTitle,
            Instant createdAt, Instant lastLoginAt, boolean demoAccount) {
    }

    public record ClassroomBrief(long id, String name, String joinCode) {
    }

    public record AuthResponse(String accessToken, long expiresInSeconds, TeacherAccount teacher, ClassroomBrief classroom) {
    }

    public record UpdateProfileRequest(
            @NotBlank(message = "이름을 입력해 주세요.") @Size(min = 2, max = 30, message = "이름은 2자 이상 30자 이하로 적어 주세요.") String name,
            @Size(max = 80, message = "학교/기관명은 80자 이하로 적어 주세요.") String schoolName,
            @Size(max = 60, message = "직책은 60자 이하로 적어 주세요.") String roleTitle) {
    }

    public record ChangePasswordRequest(
            @NotBlank(message = "현재 비밀번호를 입력해 주세요.") @Size(max = 200, message = "비밀번호가 너무 깁니다.") String currentPassword,
            @NotBlank(message = "새 비밀번호를 입력해 주세요.") @Size(max = 200, message = "비밀번호가 너무 깁니다.") String newPassword) {
    }

    public record PasswordChangeResponse(int revokedSessions) {
    }

    public record SessionView(long id, String deviceLabel, String userAgent, String ipMasked, Instant createdAt,
            Instant lastUsedAt, Instant expiresAt, boolean current) {
    }

    public record AuditLogView(long id, String eventType, String ipMasked, String userAgent, String detail,
            Instant createdAt) {
    }

    public record PasswordPolicyView(int minLength, int maxLength, int minCharClasses) {
    }

    public record PublicAuthConfig(boolean signupEnabled, boolean demoLoginEnabled, PasswordPolicyView passwordPolicy) {
    }
}
