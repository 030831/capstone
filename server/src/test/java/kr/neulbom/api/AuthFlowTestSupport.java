package kr.neulbom.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

/**
 * 가입·로그인·토큰 회전 테스트 공통 도우미. 요청마다 원격 주소를 무작위(10.x.x.x)로 둬서
 * 주소별 속도 제한(가입, 로그인 실패)이 다른 테스트와 섞이지 않게 합니다.
 */
public abstract class AuthFlowTestSupport extends IntegrationTestSupport {

    protected static final String STRONG_PASSWORD = "Blue-sky7!";
    protected static final String MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
            + "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    protected static final String IPAD_SAFARI = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
            + "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    private static final Pattern RT = Pattern.compile("neulbom_rt=([^;]*)");

    /** 로그인한 기기 하나. */
    public record Device(long teacherId, String email, String accessToken, String refreshCookie, String ip, JsonNode body) {
    }

    protected static String randomIp() {
        ThreadLocalRandom r = ThreadLocalRandom.current();
        return "10." + r.nextInt(256) + "." + r.nextInt(256) + "." + (1 + r.nextInt(254));
    }

    protected static String uniqueEmail() {
        return "t-" + UUID.randomUUID().toString().substring(0, 12) + "@neulbom.test";
    }

    protected MockHttpServletRequestBuilder jsonPost(String url, Object body, String ip, String userAgent) throws Exception {
        MockHttpServletRequestBuilder req = post(url).contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body == null ? Map.of() : body))
                .with(r -> {
                    r.setRemoteAddr(ip);
                    return r;
                });
        if (userAgent != null) {
            req.header("User-Agent", userAgent);
        }
        return req;
    }

    protected ResultActions signupRequest(Map<String, Object> body, String ip) throws Exception {
        return mvc.perform(jsonPost("/api/auth/teacher/signup", body, ip, MAC_CHROME));
    }

    protected static Map<String, Object> signupBody(String email, String password, String classroomName) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "김늘봄");
        body.put("schoolName", "늘봄초등학교");
        body.put("email", email);
        body.put("password", password);
        if (classroomName != null) {
            body.put("initialClassroomName", classroomName);
        }
        return body;
    }

    /** 새 교사 가입(첫 학급 없음) → 그 기기. */
    protected Device signupTeacher() throws Exception {
        return signupTeacher(null);
    }

    protected Device signupTeacher(String classroomName) throws Exception {
        String email = uniqueEmail();
        String ip = randomIp();
        MvcResult res = signupRequest(signupBody(email, STRONG_PASSWORD, classroomName), ip)
                .andExpect(status().isCreated()).andReturn();
        return device(res, email, ip);
    }

    protected Device login(String email, String password, String userAgent) throws Exception {
        String ip = randomIp();
        MvcResult res = mvc.perform(jsonPost("/api/auth/teacher/login", Map.of("email", email, "password", password), ip,
                userAgent)).andExpect(status().isOk()).andReturn();
        return device(res, email, ip);
    }

    protected Device device(MvcResult res, String email, String ip) throws Exception {
        JsonNode body = objectMapper.readTree(res.getResponse().getContentAsString());
        return new Device(body.get("teacher").get("id").asLong(), email, body.get("accessToken").asString(),
                refreshCookieOf(res), ip, body);
    }

    /** 응답의 Set-Cookie 에서 neulbom_rt 값. 없으면 null. */
    protected static String refreshCookieOf(MvcResult res) {
        String header = res.getResponse().getHeader("Set-Cookie");
        if (header == null) {
            return null;
        }
        Matcher m = RT.matcher(header);
        return m.find() ? m.group(1) : null;
    }

    protected ResultActions refresh(String cookie, boolean withMarker) throws Exception {
        MockHttpServletRequestBuilder req = post("/api/auth/refresh").with(r -> {
            r.setRemoteAddr(randomIp());
            return r;
        });
        if (cookie != null) {
            req.cookie(new Cookie("neulbom_rt", cookie));
        }
        if (withMarker) {
            req.header("X-Neulbom-Auth", "1");
        }
        return mvc.perform(req);
    }

    protected ResultActions logout(String cookie) throws Exception {
        MockHttpServletRequestBuilder req = post("/api/auth/logout").header("X-Neulbom-Auth", "1");
        if (cookie != null) {
            req.cookie(new Cookie("neulbom_rt", cookie));
        }
        return mvc.perform(req);
    }

    protected int auditCount(long teacherId, String eventType) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM security_audit_logs WHERE actor_role = 'TEACHER' "
                + "AND actor_id = ? AND event_type = ?", Integer.class, teacherId, eventType);
        return n == null ? 0 : n;
    }
}
