package kr.neulbom.api.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.HttpMethod;
import org.springframework.util.AntPathMatcher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

/**
 * 주소별 접근 규칙.
 * <ul>
 *   <li>교사 가입·로그인·시연 로그인, 토큰 회전·로그아웃(쿠키 + X-Neulbom-Auth), 학생 로그인, /api/public/** : 누구나</li>
 *   <li>/api/auth/logout-all, /api/teacher/** : 교사 토큰만(단 GET /api/teacher/classrooms/{id}/live/stream 은 일회용 티켓)</li>
 *   <li>/api/student/** : 학생 토큰만</li>
 *   <li>그 밖의 주소 : 로그인 필요</li>
 * </ul>
 * 다른 주소의 화면에서 오는 요청(CORS)은 {@link CorsConfig} 의 규칙을 따릅니다.
 * 서버 세션은 없고 요청마다 Authorization: Bearer 토큰을 검사합니다. Refresh 쿠키는 Path=/api/auth 에만 실립니다.
 * <p>CSRF 토큰을 쓰지 않는 이유: 쿠키를 받는 엔드포인트(/api/auth/refresh, /api/auth/logout)는 커스텀 헤더
 * X-Neulbom-Auth: 1 을 요구합니다. 교차 출처에서 이 헤더를 붙이려면 CORS 사전 요청을 거쳐야 하고, 허용 목록에 없는
 * 출처는 거기서 막힙니다. 쿠키도 SameSite=Lax 입니다.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    /** 새로 만드는 비밀번호·PIN 해시의 BCrypt 비용. 기존 해시(비용 10)도 그대로 비교됩니다. */
    static final int BCRYPT_STRENGTH = 12;

    /** 티켓으로 인증하는 실시간 스트림 경로(학급 번호 자리는 *). */
    static final String LIVE_STREAM_PATH = "/api/teacher/classrooms/*/live/stream";

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http, ProblemDetailAuthHandlers handlers) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                // 교차 출처 규칙은 CorsConfig 의 CorsConfigurationSource 를 씁니다. 사전 요청(OPTIONS)은 토큰 검사 전에 여기서 처리됩니다.
                .cors(Customizer.withDefaults())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h
                        .contentTypeOptions(Customizer.withDefaults())                // X-Content-Type-Options: nosniff
                        .frameOptions(f -> f.deny())                                  // X-Frame-Options: DENY
                        .referrerPolicy(r -> r.policy(ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .permissionsPolicyHeader(p -> p.policy("camera=(), microphone=(), geolocation=()")))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/auth/logout-all").hasRole("TEACHER")
                        .requestMatchers("/api/auth/teacher/login", "/api/auth/teacher/signup", "/api/auth/teacher/demo-login",
                                "/api/auth/refresh", "/api/auth/logout", "/api/auth/student/login").permitAll()
                        .requestMatchers("/api/public/**", "/error").permitAll()
                        // 실시간 스트림(EventSource 는 Authorization 헤더를 못 보냄): 이 경로만 열고, 컨트롤러가 일회용 티켓을 검사합니다.
                        // 요청 종류(dispatcher type)를 가리지 않는 경로 규칙이라 SSE 가 끝날 때의 비동기(ASYNC)·오류(ERROR) 재진입에서도 막히지 않습니다.
                        .requestMatchers(HttpMethod.GET, LIVE_STREAM_PATH).permitAll()
                        .requestMatchers("/api/teacher/**").hasRole("TEACHER")
                        .requestMatchers("/api/student/**").hasRole("STUDENT")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(o -> o
                        .bearerTokenResolver(bearerTokenResolver())
                        .jwt(j -> j.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                        .authenticationEntryPoint(handlers)
                        .accessDeniedHandler(handlers))
                .exceptionHandling(e -> e.authenticationEntryPoint(handlers).accessDeniedHandler(handlers));
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(BCRYPT_STRENGTH);
    }

    /**
     * 로그인·가입·토큰 회전·로그아웃 요청에 만료된 Authorization 헤더가 함께 와도 무시합니다
     * (그렇지 않으면 만료된 토큰 때문에 토큰을 새로 받는 요청 자체가 401 이 됨). /api/auth/logout-all 만 토큰을 읽습니다.
     */
    private static final AntPathMatcher PATH_MATCHER = new AntPathMatcher();

    private static BearerTokenResolver bearerTokenResolver() {
        DefaultBearerTokenResolver delegate = new DefaultBearerTokenResolver();
        return (HttpServletRequest request) -> {
            String uri = request.getRequestURI();
            String path = uri.substring(request.getContextPath().length());
            if (path.startsWith("/api/auth/") && !path.equals("/api/auth/logout-all")) {
                return null;
            }
            if (PATH_MATCHER.match(LIVE_STREAM_PATH, path)) {
                return null; // 스트림은 티켓으로 인증하므로 Authorization 헤더가 와도 읽지 않습니다.
            }
            return delegate.resolve(request);
        };
    }

    /** 토큰의 role 클레임("TEACHER")을 Spring Security 권한("ROLE_TEACHER")으로 바꿉니다. */
    private static JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            String role = jwt.getClaimAsString(JwtService.CLAIM_ROLE);
            return role == null ? List.of() : List.of(new SimpleGrantedAuthority("ROLE_" + role));
        });
        return converter;
    }
}
