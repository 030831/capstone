package kr.neulbom.api.auth;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 neulbom.jwt 설정.
 *
 * @param secret          HS256 서명 비밀키(환경변수 JWT_SECRET). 기본값 없음, 32바이트 이상이어야 함
 * @param accessTokenTtl  교사 액세스 토큰 유효 시간(기본 30분. 만료되면 화면이 Refresh 쿠키로 새로 받음)
 * @param studentTokenTtl 학생 토큰 유효 시간(기본 12시간). 학생은 Refresh 토큰이 없어서 수업 중에 끊기지 않도록
 *                        이전과 같은 길이를 유지합니다.
 */
@ConfigurationProperties(prefix = "neulbom.jwt")
public record JwtProperties(String secret, Duration accessTokenTtl, Duration studentTokenTtl) {

    public JwtProperties {
        accessTokenTtl = accessTokenTtl == null ? Duration.ofMinutes(30) : accessTokenTtl;
        studentTokenTtl = studentTokenTtl == null ? Duration.ofHours(12) : studentTokenTtl;
    }
}
