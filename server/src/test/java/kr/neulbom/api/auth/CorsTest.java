package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import kr.neulbom.api.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

/**
 * 교차 출처 사전 요청(OPTIONS) 검사. application-test.yml 에서 http://127.0.0.1:5173 만 허용합니다.
 * 브라우저는 토큰 헤더(Authorization)나 JSON 본문(Content-Type)을 보내기 전에 이 사전 요청을 먼저 보냅니다.
 */
class CorsTest extends IntegrationTestSupport {

    private static final String ALLOWED = "http://127.0.0.1:5173";
    private static final String NOT_ALLOWED = "http://evil.example";

    @Test
    @DisplayName("허용한 출처의 사전 요청은 통과하고, 토큰 헤더와 요청 방법이 허용된다")
    void 허용한_출처의_사전_요청은_통과한다() throws Exception {
        // 학생 API(토큰 필요)라도 사전 요청은 토큰 없이 통과해야 합니다.
        MockHttpServletResponse res = mvc.perform(options("/api/student/assignments")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED))
                .andReturn().getResponse();
        assertThat(res.getHeader("Access-Control-Allow-Methods")).contains("GET", "POST");
        assertThat(res.getHeader("Access-Control-Allow-Headers")).containsIgnoringCase("authorization");

        // JSON 본문을 보내는 POST(학생 로그인)의 사전 요청도 통과합니다.
        mvc.perform(options("/api/auth/student/login")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED));
    }

    @Test
    @DisplayName("허용하지 않은 출처의 사전 요청은 거부되고 허용 헤더가 붙지 않는다")
    void 허용하지_않은_출처는_거부된다() throws Exception {
        mvc.perform(options("/api/student/assignments")
                        .header("Origin", NOT_ALLOWED)
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    @DisplayName("허용한 출처의 PUT 사전 요청은 통과한다(교사 화면의 종이 결과·사람의 도움 저장)")
    void 허용한_출처의_PUT은_통과한다() throws Exception {
        mvc.perform(options("/api/teacher/sessions/1/items/1/support-level")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "PUT")
                        .header("Access-Control-Request-Headers", "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED));
    }

    @Test
    @DisplayName("허용한 출처의 DELETE 사전 요청은 통과한다(교사 화면의 기준 없애기)")
    void 허용한_출처의_DELETE는_통과한다() throws Exception {
        mvc.perform(options("/api/teacher/assignments/1/criterion")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "DELETE")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED));
    }

    @Test
    @DisplayName("허용한 출처라도 허용하지 않은 요청 방법(TRACE)은 거부된다")
    void 허용하지_않은_방법은_거부된다() throws Exception {
        // P1 에서 PATCH(내 계정 수정)를 허용 목록에 넣었으므로, 목록에 없는 방법으로 거부를 확인합니다.
        mvc.perform(options("/api/student/assignments")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "TRACE"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    @DisplayName("허용한 출처의 PATCH·쿠키 요청 사전 요청은 통과하고 자격 증명(쿠키) 허용과 X-Neulbom-Auth 헤더가 붙는다")
    void 쿠키_요청과_PATCH_사전_요청() throws Exception {
        MockHttpServletResponse res = mvc.perform(options("/api/auth/refresh")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "x-neulbom-auth"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
                .andReturn().getResponse();
        assertThat(res.getHeader("Access-Control-Allow-Headers")).containsIgnoringCase("x-neulbom-auth");

        mvc.perform(options("/api/teacher/account/profile")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "PATCH")
                        .header("Access-Control-Request-Headers", "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED));
    }

    @Test
    @DisplayName("허용한 출처의 실제 요청 응답은 Retry-After 헤더를 화면이 읽을 수 있게 노출한다")
    void Retry_After_노출() throws Exception {
        mvc.perform(get("/api/public/auth/config").header("Origin", ALLOWED))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED))
                .andExpect(header().string("Access-Control-Expose-Headers", org.hamcrest.Matchers.containsString("Retry-After")));
    }
}
