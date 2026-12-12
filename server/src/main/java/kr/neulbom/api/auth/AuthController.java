package kr.neulbom.api.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import kr.neulbom.api.auth.AuthDtos.AuthResponse;
import kr.neulbom.api.auth.AuthDtos.SignupRequest;
import kr.neulbom.api.auth.AuthDtos.StudentLoginRequest;
import kr.neulbom.api.auth.AuthDtos.TeacherLoginRequest;
import kr.neulbom.api.auth.AuthDtos.TokenResponse;
import kr.neulbom.api.common.ErrorCode;
import kr.neulbom.api.common.GlobalExceptionHandler;
import kr.neulbom.api.common.NeulbomException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 인증 API(P1 계약서). 교사는 액세스 토큰(JSON) + HttpOnly Refresh 쿠키, 학생은 액세스 토큰만 받습니다.
 * 원격 주소는 request.getRemoteAddr() 만 씁니다. X-Forwarded-For 헤더는 요청자가 꾸밀 수 있어서 쓰지 않습니다.
 * 인증 응답에는 Cache-Control: no-store 를 붙입니다.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthCookies cookies;

    public AuthController(AuthService authService, AuthCookies cookies) {
        this.authService = authService;
        this.cookies = cookies;
    }

    @PostMapping("/teacher/signup")
    public ResponseEntity<AuthResponse> signup(@Valid @RequestBody SignupRequest req, HttpServletRequest http) {
        return withSession(HttpStatus.CREATED, authService.signup(req, ClientInfo.of(http)));
    }

    @PostMapping("/teacher/login")
    public ResponseEntity<AuthResponse> teacherLogin(@Valid @RequestBody TeacherLoginRequest req, HttpServletRequest http) {
        return withSession(HttpStatus.OK, authService.loginTeacher(req, ClientInfo.of(http)));
    }

    @PostMapping("/teacher/demo-login")
    public ResponseEntity<AuthResponse> demoLogin(HttpServletRequest http) {
        return withSession(HttpStatus.OK, authService.demoLogin(ClientInfo.of(http)));
    }

    /** 쿠키로 새 액세스 토큰 + 회전된 쿠키. 실패하면 쿠키를 지우는 헤더와 함께 401. */
    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@RequestHeader(value = AuthCookies.AUTH_MARKER_HEADER, required = false) String marker,
            @CookieValue(value = AuthCookies.REFRESH_COOKIE, required = false) String refreshToken, HttpServletRequest http) {
        requireMarker(marker);
        try {
            return withSession(HttpStatus.OK, authService.refresh(refreshToken, ClientInfo.of(http)));
        } catch (NeulbomException e) {
            ProblemDetail problem = GlobalExceptionHandler.problem(e.code());
            problem.setDetail(e.getMessage());
            return ResponseEntity.status(e.code().status())
                    .header(HttpHeaders.SET_COOKIE, cookies.clearedCookie())
                    .cacheControl(CacheControl.noStore())
                    .body(problem);
        }
    }

    /** 이 기기 로그아웃. 쿠키가 없어도 204. */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestHeader(value = AuthCookies.AUTH_MARKER_HEADER, required = false) String marker,
            @CookieValue(value = AuthCookies.REFRESH_COOKIE, required = false) String refreshToken) {
        requireMarker(marker);
        authService.logout(refreshToken);
        return cleared();
    }

    /** 모든 기기 로그아웃(교사 토큰 필요). */
    @PostMapping("/logout-all")
    public ResponseEntity<Void> logoutAll(@CurrentPrincipal AuthPrincipal me) {
        if (me == null || me.role() != Role.TEACHER) {
            throw new NeulbomException(ErrorCode.UNAUTHORIZED);
        }
        authService.logoutAll(me.id());
        return cleared();
    }

    @PostMapping("/student/login")
    public TokenResponse studentLogin(@Valid @RequestBody StudentLoginRequest req, HttpServletRequest http) {
        return authService.loginStudent(req, http.getRemoteAddr());
    }

    private ResponseEntity<AuthResponse> withSession(HttpStatus status, AuthService.AuthResult result) {
        return ResponseEntity.status(status)
                .header(HttpHeaders.SET_COOKIE, cookies.refreshCookie(result.refreshToken()))
                .cacheControl(CacheControl.noStore())
                .body(result.body());
    }

    private ResponseEntity<Void> cleared() {
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookies.clearedCookie())
                .cacheControl(CacheControl.noStore())
                .build();
    }

    /** 쿠키를 쓰는 요청은 X-Neulbom-Auth: 1 이 있어야 합니다(교차 사이트 폼·링크로는 붙일 수 없는 헤더). */
    private static void requireMarker(String marker) {
        if (!"1".equals(marker)) {
            throw new NeulbomException(ErrorCode.AUTH_HEADER_REQUIRED);
        }
    }
}
