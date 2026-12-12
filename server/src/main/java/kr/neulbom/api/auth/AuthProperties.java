package kr.neulbom.api.auth;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 neulbom.auth 설정.
 *
 * @param refreshCookieSecure Refresh 쿠키에 Secure 를 붙일지(기본 true. HTTPS 가 아닌 local·test 프로파일만 false)
 * @param refreshTokenTtl     Refresh 토큰 하나의 유효 시간(기본 7일. 회전할 때마다 새로 7일)
 */
@ConfigurationProperties(prefix = "neulbom.auth")
public record AuthProperties(Boolean refreshCookieSecure, Duration refreshTokenTtl) {

    public AuthProperties {
        refreshCookieSecure = refreshCookieSecure == null ? Boolean.TRUE : refreshCookieSecure;
        refreshTokenTtl = refreshTokenTtl == null ? Duration.ofDays(7) : refreshTokenTtl;
    }
}
