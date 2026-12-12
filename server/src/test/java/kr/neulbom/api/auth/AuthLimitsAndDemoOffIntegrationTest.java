package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import kr.neulbom.api.AuthFlowTestSupport;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MvcResult;

/**
 * 시연 로그인을 끄고 속도 제한을 작게 둔 서버(운영과 같은 모양의 설정)에서 429 와 404 를 확인합니다.
 * 설정이 달라서 스프링이 테스트용 서버를 하나 더 띄웁니다.
 */
@TestPropertySource(properties = {
        "neulbom.demo.login-enabled=false",
        "neulbom.rate-limit.signup.max-requests=2",
        "neulbom.rate-limit.signup.window=PT1H",
        "neulbom.rate-limit.pipeline.max-requests=2",
        "neulbom.rate-limit.pipeline.window=PT1M"})
class AuthLimitsAndDemoOffIntegrationTest extends AuthFlowTestSupport {

    @Test
    @DisplayName("시연 로그인이 꺼져 있으면 공개 설정이 false 이고 demo-login 은 404 DEMO_LOGIN_DISABLED")
    void 시연_로그인_꺼짐() throws Exception {
        mvc.perform(get("/api/public/auth/config")).andExpect(status().isOk())
                .andExpect(jsonPath("$.demoLoginEnabled").value(false));
        mvc.perform(jsonPost("/api/auth/teacher/demo-login", Map.of(), randomIp(), null))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("DEMO_LOGIN_DISABLED"))
                .andExpect(header().doesNotExist("Set-Cookie"));
    }

    @Test
    @DisplayName("가입은 주소마다 한도(여기서는 시간당 2번)를 넘으면 429 RATE_LIMITED + Retry-After, 계정이 생기지 않고 RATE_LIMITED 감사 로그")
    void 가입_속도_제한() throws Exception {
        String ip = randomIp();
        String masked = ip.substring(0, ip.lastIndexOf('.')) + ".x";
        signupRequest(signupBody(uniqueEmail(), "12345678", null), ip).andExpect(status().isBadRequest());
        signupRequest(signupBody(uniqueEmail(), "12345678", null), ip).andExpect(status().isBadRequest());

        String email = uniqueEmail();
        MvcResult res = signupRequest(signupBody(email, STRONG_PASSWORD, null), ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.retryAfterSeconds").isNumber())
                .andExpect(jsonPath("$.detail", Matchers.matchesPattern("^요청이 너무 많습니다\\. \\d+초 뒤에 다시 시도해 주세요\\.$")))
                .andReturn();
        long retryAfter = Long.parseLong(res.getResponse().getHeader("Retry-After"));
        assertThat(retryAfter).isBetween(3500L, 3600L);
        assertThat(teacherRepository.existsByEmail(email)).isFalse();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM security_audit_logs WHERE event_type = 'RATE_LIMITED' "
                + "AND actor_role = 'ANONYMOUS' AND ip_masked = ? AND detail = 'bucket=SIGNUP'", Integer.class, masked)).isEqualTo(1);

        // 다른 주소는 영향이 없다
        signupRequest(signupBody(email, STRONG_PASSWORD, null), randomIp()).andExpect(status().isCreated());
    }

    @Test
    @DisplayName("문항 생성은 교사마다 한도(여기서는 분당 2번)를 넘으면 429 + Retry-After, 잘못된 요청도 시도로 센다. 고장 주입·다른 교사는 따로 센다")
    void 파이프라인_속도_제한() throws Exception {
        Device t = signupTeacher();
        Device other = signupTeacher();
        String url = "/api/teacher/pipeline/generate";

        postJson(url, t.accessToken(), Map.of()).andExpect(status().isBadRequest());
        postJson(url, t.accessToken(), Map.of()).andExpect(status().isBadRequest());
        MvcResult res = postJson(url, t.accessToken(), Map.of("factId", "SAFE-QUAKE-01"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andReturn();
        assertThat(Long.parseLong(res.getResponse().getHeader("Retry-After"))).isBetween(1L, 60L);
        assertThat(auditCount(t.teacherId(), "RATE_LIMITED")).isEqualTo(1);
        // 계속 두드려도 감사 로그는 1분에 한 번만
        postJson(url, t.accessToken(), Map.of()).andExpect(status().isTooManyRequests());
        assertThat(auditCount(t.teacherId(), "RATE_LIMITED")).isEqualTo(1);

        postJson("/api/teacher/pipeline/fault-inject", t.accessToken(), Map.of()).andExpect(status().isBadRequest());
        postJson(url, other.accessToken(), Map.of()).andExpect(status().isBadRequest());
    }
}
