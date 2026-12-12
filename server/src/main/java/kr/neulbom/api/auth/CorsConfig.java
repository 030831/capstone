package kr.neulbom.api.auth;

import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * 교차 출처 요청(CORS) 규칙. {@link SecurityConfig} 가 이 규칙을 보안 필터에 연결합니다.
 * <ul>
 *   <li>neulbom.cors.allowed-origins 에 적힌 주소에서 오는 /api/** 요청만 허용합니다(와일드카드 없음).</li>
 *   <li>목록이 비어 있으면 규칙을 하나도 등록하지 않습니다. 그러면 응답에 허용 헤더가 붙지 않아 브라우저가 막습니다.</li>
 *   <li>허용하는 것: GET·POST·PUT·PATCH·DELETE·OPTIONS, Authorization·Content-Type·X-Neulbom-Auth 헤더.
 *       Refresh 쿠키(HttpOnly)를 주고받아야 하므로 allowCredentials 를 켭니다. 429 의 Retry-After 를 화면이 읽을 수 있게 노출합니다.</li>
 * </ul>
 */
@Configuration
public class CorsConfig {

    @Bean
    CorsConfigurationSource corsConfigurationSource(CorsProperties props) {
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        if (props.allowedOrigins().isEmpty()) {
            return source; // 규칙 없음 = 교차 출처 허용 안 함
        }
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(props.allowedOrigins());
        // PUT: 종이 결과·사람의 도움·기준 저장, DELETE: 기준 없애기·기기 로그아웃, PATCH: 내 계정 정보 수정
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", AuthCookies.AUTH_MARKER_HEADER));
        config.setExposedHeaders(List.of("Retry-After"));
        config.setAllowCredentials(true);
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
