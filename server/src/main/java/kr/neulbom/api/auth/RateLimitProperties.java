package kr.neulbom.api.auth;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 neulbom.rate-limit 설정. 각 항목은 "window 안에 max-requests 번까지" 입니다(슬라이딩 윈도우).
 * 기본값은 운영 기준이고, local 프로파일은 E2E 가 막히지 않게 넉넉히 둡니다.
 *
 * @param signup    교사 가입(원격 주소마다). 기본 1시간에 10번
 * @param demoLogin 시연 계정 체험(원격 주소마다). 기본 10분에 20번
 * @param pipeline  문항 생성·고장 주입(교사마다, 주소마다 따로 셈). 기본 1분에 10번
 */
@ConfigurationProperties(prefix = "neulbom.rate-limit")
public record RateLimitProperties(Limit signup, Limit demoLogin, Limit pipeline) {

    public RateLimitProperties {
        signup = Limit.orDefault(signup, 10, Duration.ofHours(1));
        demoLogin = Limit.orDefault(demoLogin, 20, Duration.ofMinutes(10));
        pipeline = Limit.orDefault(pipeline, 10, Duration.ofMinutes(1));
    }

    public record Limit(Integer maxRequests, Duration window) {

        static Limit orDefault(Limit given, int max, Duration window) {
            if (given == null) {
                return new Limit(max, window);
            }
            return new Limit(given.maxRequests() == null ? max : given.maxRequests(),
                    given.window() == null ? window : given.window());
        }
    }
}
