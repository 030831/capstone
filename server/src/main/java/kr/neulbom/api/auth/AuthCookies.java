package kr.neulbom.api.auth;

import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * Refresh 쿠키: neulbom_rt=&lt;token&gt;; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=604800 (+ Secure 설정값).
 * Path 를 /api/auth 로 좁혀서 다른 API 요청에는 쿠키가 실리지 않게 합니다.
 */
@Component
public class AuthCookies {

    public static final String REFRESH_COOKIE = "neulbom_rt";
    public static final String COOKIE_PATH = "/api/auth";
    /** 쿠키를 쓰는 엔드포인트가 요구하는 요청 헤더(교차 출처 요청은 반드시 CORS 사전 요청을 거치게 됨). */
    public static final String AUTH_MARKER_HEADER = "X-Neulbom-Auth";

    private final AuthProperties props;

    public AuthCookies(AuthProperties props) {
        this.props = props;
    }

    public String refreshCookie(String rawToken) {
        return base(rawToken).maxAge(props.refreshTokenTtl()).build().toString();
    }

    public String clearedCookie() {
        return base("").maxAge(0).build().toString();
    }

    private ResponseCookie.ResponseCookieBuilder base(String value) {
        return ResponseCookie.from(REFRESH_COOKIE, value)
                .httpOnly(true)
                .secure(props.refreshCookieSecure())
                .sameSite("Lax")
                .path(COOKIE_PATH);
    }
}
