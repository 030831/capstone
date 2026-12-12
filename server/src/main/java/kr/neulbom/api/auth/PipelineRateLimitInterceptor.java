package kr.neulbom.api.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import kr.neulbom.api.audit.SecurityAuditLog;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 문항 생성(POST /api/teacher/pipeline/generate)과 고장 주입(POST /api/teacher/pipeline/fault-inject)을 교사마다
 * 속도 제한합니다. 본문 검사보다 먼저 세므로 잘못된 요청을 연달아 보내도 한도에 들어갑니다.
 * 넘으면 429(RATE_LIMITED, Retry-After). 생성은 외부 LLM 비용이 드는 경로라 시도 횟수 자체를 막습니다.
 */
@Configuration
public class PipelineRateLimitInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    static final String GENERATE_PATH = "/api/teacher/pipeline/generate";
    static final String FAULT_INJECT_PATH = "/api/teacher/pipeline/fault-inject";

    private final RateLimitService rateLimitService;

    public PipelineRateLimitInterceptor(RateLimitService rateLimitService) {
        this.rateLimitService = rateLimitService;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns(GENERATE_PATH, FAULT_INJECT_PATH);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken token)) {
            return true; // 보안 필터가 이미 401/403 으로 막습니다.
        }
        AuthPrincipal me = AuthPrincipal.fromSubject(token.getToken().getSubject());
        RateLimitService.Bucket bucket = request.getRequestURI().endsWith("/fault-inject")
                ? RateLimitService.Bucket.PIPELINE_FAULT_INJECT
                : RateLimitService.Bucket.PIPELINE_GENERATE;
        rateLimitService.check(bucket, String.valueOf(me.id()), SecurityAuditLog.ROLE_TEACHER, me.id());
        return true;
    }
}
