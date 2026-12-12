package kr.neulbom.api.auth;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 neulbom.cors 설정.
 * <p>학생 화면(play.html)이 서버와 다른 주소(예: Vite 개발 서버 http://127.0.0.1:5173)에서 열릴 때,
 * 브라우저가 그 주소에서 오는 요청을 허락할지 정합니다.
 *
 * @param allowedOrigins 허용할 화면 주소 목록. 기본 application.yml 에는 값이 없고(= 다른 주소에서 오는 요청은 허용 안 함),
 *                       local 프로파일에서만 개발 서버 주소를 넣습니다.
 */
@ConfigurationProperties(prefix = "neulbom.cors")
public record CorsProperties(List<String> allowedOrigins) {

    public CorsProperties {
        allowedOrigins = allowedOrigins == null ? List.of() : List.copyOf(allowedOrigins);
    }
}
