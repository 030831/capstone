package kr.neulbom.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import kr.neulbom.api.AuthFlowTestSupport;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;

/**
 * 교사 가입 → 로그인 → Refresh 회전 → 재사용(탈취) 감지 → 로그아웃 → 비밀번호 변경 → 기기 관리 → 감사 로그까지
 * 상용 인증 흐름 전체를 실제 서버·실제 MySQL 로 확인합니다(P1 계약서).
 */
class AuthLifecycleIntegrationTest extends AuthFlowTestSupport {

    @Autowired
    RefreshTokenCleanupJob cleanupJob;

    private int teacherAccessStatus(String accessToken) throws Exception {
        return mvc.perform(get("/api/teacher/classrooms").header("Authorization", "Bearer " + accessToken))
                .andReturn().getResponse().getStatus();
    }

    @Test
    @DisplayName("가입: 이메일 소문자 정규화, 첫 학급 동시 생성, HttpOnly·SameSite=Lax·Path=/api/auth·Max-Age 쿠키, no-store, 토큰 원문은 저장 안 함")
    void 가입과_첫_학급과_쿠키() throws Exception {
        String email = uniqueEmail();
        MvcResult res = signupRequest(signupBody(email.toUpperCase(), STRONG_PASSWORD, "햇살반"), randomIp())
                .andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", Matchers.containsString("no-store")))
                .andExpect(jsonPath("$.teacher.email").value(email))
                .andExpect(jsonPath("$.teacher.schoolName").value("늘봄초등학교"))
                .andExpect(jsonPath("$.teacher.demoAccount").value(false))
                .andExpect(jsonPath("$.teacher.lastLoginAt").isNotEmpty())
                .andExpect(jsonPath("$.expiresInSeconds").value(1800))
                .andExpect(jsonPath("$.classroom.name").value("햇살반"))
                .andExpect(jsonPath("$.classroom.joinCode", Matchers.matchesPattern("^[A-Z0-9]{6}$")))
                .andReturn();

        String setCookie = res.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).contains("neulbom_rt=").contains("HttpOnly").contains("SameSite=Lax")
                .contains("Path=/api/auth").contains("Max-Age=604800");
        assertThat(setCookie).doesNotContain("Secure"); // test 프로파일은 refresh-cookie-secure=false

        String raw = refreshCookieOf(res);
        assertThat(raw).hasSizeGreaterThanOrEqualTo(43); // 32바이트 base64url
        JsonNode body = objectMapper.readTree(res.getResponse().getContentAsString());
        long teacherId = body.get("teacher").get("id").asLong();
        List<String> hashes = jdbc.queryForList("SELECT token_hash FROM refresh_tokens WHERE teacher_id = ?", String.class, teacherId);
        assertThat(hashes).hasSize(1);
        assertThat(hashes.get(0)).hasSize(64).isNotEqualTo(raw).isEqualTo(RefreshTokenService.sha256Hex(raw));

        // 받은 액세스 토큰으로 첫 학급이 보인다
        JsonNode classrooms = json(getWithToken("/api/teacher/classrooms", body.get("accessToken").asString())
                .andExpect(status().isOk()));
        assertThat(classrooms.size()).isEqualTo(1);
        assertThat(classrooms.get(0).get("name").asString()).isEqualTo("햇살반");
        assertThat(auditCount(teacherId, "TEACHER_SIGNUP")).isEqualTo(1);
    }

    @Test
    @DisplayName("같은 이메일(대소문자만 다름)로 다시 가입하면 409 EMAIL_ALREADY_EXISTS")
    void 중복_이메일() throws Exception {
        Device first = signupTeacher();
        signupRequest(signupBody(first.email().toUpperCase(), STRONG_PASSWORD, null), randomIp())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_EXISTS"));
    }

    @Test
    @DisplayName("약한 비밀번호는 400 WEAK_PASSWORD(어긴 첫 규칙 문장), 빠진 칸은 400 VALIDATION_FAILED + fieldErrors 배열")
    void 약한_비밀번호와_입력_검증() throws Exception {
        // 규칙 4(이메일 아이디 포함)를 다른 규칙과 섞이지 않게 확인하려고 아이디를 고정합니다(가입은 모두 실패하므로 계정이 생기지 않음).
        String email = "sunnyday@neulbom.test";
        Map<String, String> weak = Map.of(
                "short7!", "8자 이상",
                "onlyletters", "두 가지 이상",
                "xaaab12z", "세 번 이상",
                "Q7-SunnyDay", "이메일 @ 앞부분",
                "Password123", "너무 흔한");
        for (var e : weak.entrySet()) {
            signupRequest(signupBody(email, e.getKey(), null), randomIp())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("WEAK_PASSWORD"))
                    .andExpect(jsonPath("$.detail", Matchers.containsString(e.getValue())));
        }
        assertThat(teacherRepository.existsByEmail(email)).isFalse();

        signupRequest(Map.of("email", "not-an-email", "password", STRONG_PASSWORD, "name", "가"), randomIp())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors").isArray())
                .andExpect(jsonPath("$.fieldErrors[*].field", Matchers.hasItems("email", "name")))
                .andExpect(jsonPath("$.fieldErrors[0].message").isNotEmpty());
    }

    @Test
    @DisplayName("로그인 → refresh 회전(새 쿠키는 다름) → 옛 쿠키 재사용 시 401 REFRESH_REUSED, 가족 전체 폐기, 그 가족의 액세스 토큰도 즉시 401, 감사 로그")
    void 회전과_재사용_탐지() throws Exception {
        Device signedUp = signupTeacher();
        Device d = login(signedUp.email(), STRONG_PASSWORD, MAC_CHROME);
        assertThat(teacherAccessStatus(d.accessToken())).isEqualTo(200);

        MvcResult rotated = refresh(d.refreshCookie(), true)
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", Matchers.containsString("no-store")))
                .andExpect(jsonPath("$.teacher.id").value(d.teacherId()))
                .andReturn();
        String cookie2 = refreshCookieOf(rotated);
        String access2 = objectMapper.readTree(rotated.getResponse().getContentAsString()).get("accessToken").asString();
        assertThat(cookie2).isNotBlank().isNotEqualTo(d.refreshCookie());
        assertThat(teacherAccessStatus(access2)).isEqualTo(200);
        assertThat(auditCount(d.teacherId(), "TOKEN_REFRESHED")).isEqualTo(1);

        // 옛 쿠키(이미 회전됨)를 다시 쓰면 탈취로 판단
        MvcResult reused = refresh(d.refreshCookie(), true)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("REFRESH_REUSED"))
                .andReturn();
        assertThat(reused.getResponse().getHeader("Set-Cookie")).contains("Max-Age=0");

        // 같은 가족의 새 쿠키도, 그 가족의 액세스 토큰도 바로 끊긴다
        refresh(cookie2, true).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("REFRESH_INVALID"));
        assertThat(teacherAccessStatus(access2)).isEqualTo(401);
        assertThat(teacherAccessStatus(d.accessToken())).isEqualTo(401);
        // 다른 기기(가입할 때의 세션)는 영향이 없다
        assertThat(teacherAccessStatus(signedUp.accessToken())).isEqualTo(200);

        String family = jdbc.queryForObject("SELECT family_id FROM refresh_tokens WHERE token_hash = ?", String.class,
                RefreshTokenService.sha256Hex(cookie2));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                Integer.class, family)).isZero();
        assertThat(auditCount(d.teacherId(), "TOKEN_REUSE_DETECTED")).isEqualTo(1);
    }

    @Test
    @DisplayName("쿠키를 쓰는 refresh·logout 은 X-Neulbom-Auth: 1 이 없으면 403, 쿠키가 없거나 모르는 값이면 401 REFRESH_INVALID")
    void 커스텀_헤더_요구() throws Exception {
        Device d = signupTeacher();
        refresh(d.refreshCookie(), false).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_HEADER_REQUIRED"));
        mvc.perform(post("/api/auth/refresh").header("X-Neulbom-Auth", "0")
                        .cookie(new jakarta.servlet.http.Cookie("neulbom_rt", d.refreshCookie())))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/logout").cookie(new jakarta.servlet.http.Cookie("neulbom_rt", d.refreshCookie())))
                .andExpect(status().isForbidden());
        // 헤더 없이 거부된 요청은 쿠키를 회전·폐기하지 않았다
        refresh(d.refreshCookie(), true).andExpect(status().isOk());

        refresh(null, true).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("REFRESH_INVALID"));
        refresh("made-up-token", true).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("REFRESH_INVALID"));
    }

    @Test
    @DisplayName("만료된 Authorization 헤더가 함께 와도 refresh 는 쿠키로 동작한다(로그인 화면 인터셉터 호환)")
    void 낡은_Bearer_와_함께_refresh() throws Exception {
        Device d = signupTeacher();
        mvc.perform(post("/api/auth/refresh").header("X-Neulbom-Auth", "1").header("Authorization", "Bearer expired.or.bad")
                        .cookie(new jakarta.servlet.http.Cookie("neulbom_rt", d.refreshCookie())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());
    }

    @Test
    @DisplayName("logout: 그 기기만 끊고(쿠키 Max-Age=0, 그 기기 액세스 토큰 401) 다른 기기는 유지, 쿠키가 없어도 204")
    void 로그아웃() throws Exception {
        Device a = signupTeacher();
        Device b = login(a.email(), STRONG_PASSWORD, IPAD_SAFARI);

        MvcResult out = logout(a.refreshCookie()).andExpect(status().isNoContent()).andReturn();
        assertThat(out.getResponse().getHeader("Set-Cookie")).contains("neulbom_rt=").contains("Max-Age=0");
        assertThat(teacherAccessStatus(a.accessToken())).isEqualTo(401);
        assertThat(teacherAccessStatus(b.accessToken())).isEqualTo(200);
        refresh(a.refreshCookie(), true).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("REFRESH_INVALID"));
        assertThat(auditCount(a.teacherId(), "LOGOUT")).isEqualTo(1);

        logout(null).andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("logout-all: 교사 토큰으로 모든 기기를 끊는다(토큰 없으면 401)")
    void 모든_기기_로그아웃() throws Exception {
        Device a = signupTeacher();
        Device b = login(a.email(), STRONG_PASSWORD, IPAD_SAFARI);

        mvc.perform(post("/api/auth/logout-all")).andExpect(status().isUnauthorized());
        MvcResult res = mvc.perform(post("/api/auth/logout-all").header("Authorization", "Bearer " + b.accessToken()))
                .andExpect(status().isNoContent()).andReturn();
        assertThat(res.getResponse().getHeader("Set-Cookie")).contains("Max-Age=0");
        assertThat(teacherAccessStatus(a.accessToken())).isEqualTo(401);
        assertThat(teacherAccessStatus(b.accessToken())).isEqualTo(401);
        refresh(a.refreshCookie(), true).andExpect(status().isUnauthorized());
        assertThat(auditCount(a.teacherId(), "LOGOUT_ALL")).isEqualTo(1);
    }

    @Test
    @DisplayName("비밀번호 변경: 현재 비밀번호 틀림 400, 약한 새 비밀번호 400, 성공 시 다른 기기 폐기·현재 기기 유지, 새 비밀번호로만 로그인")
    void 비밀번호_변경() throws Exception {
        Device current = signupTeacher();
        Device other = login(current.email(), STRONG_PASSWORD, IPAD_SAFARI);
        String url = "/api/teacher/account/password";

        postJson(url, current.accessToken(), Map.of("currentPassword", "Wrong-pass1", "newPassword", "Green-tea8?"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CURRENT_PASSWORD_MISMATCH"));
        postJson(url, current.accessToken(), Map.of("currentPassword", STRONG_PASSWORD, "newPassword", "12345678"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("WEAK_PASSWORD"));

        postJson(url, current.accessToken(), Map.of("currentPassword", STRONG_PASSWORD, "newPassword", "Green-tea8?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revokedSessions").value(1));

        assertThat(teacherAccessStatus(current.accessToken())).isEqualTo(200);
        assertThat(teacherAccessStatus(other.accessToken())).isEqualTo(401);
        refresh(other.refreshCookie(), true).andExpect(status().isUnauthorized());
        refresh(current.refreshCookie(), true).andExpect(status().isOk());

        mvc.perform(jsonPost("/api/auth/teacher/login", Map.of("email", current.email(), "password", STRONG_PASSWORD),
                randomIp(), null)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        login(current.email(), "Green-tea8?", MAC_CHROME);
        assertThat(auditCount(current.teacherId(), "PASSWORD_CHANGED")).isEqualTo(1);
    }

    @Test
    @DisplayName("시연 교사 계정은 demoAccount=true 이고 비밀번호를 바꿀 수 없다(403 DEMO_ACCOUNT_PASSWORD_LOCKED)")
    void 시연_계정_비밀번호_잠금() throws Exception {
        String token = teacherToken(); // application-test.yml 의 seed 교사 = 시연 계정
        getWithToken("/api/teacher/account/me", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(TEACHER_EMAIL))
                .andExpect(jsonPath("$.demoAccount").value(true));
        postJson("/api/teacher/account/password", token, Map.of("currentPassword", TEACHER_PASSWORD, "newPassword", "Green-tea8?"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("DEMO_ACCOUNT_PASSWORD_LOCKED"));
        assertThat(loginTeacher(TEACHER_EMAIL, TEACHER_PASSWORD)).isNotBlank();
    }

    @Test
    @DisplayName("세션 목록: 기기마다 한 줄, 현재 기기 current=true, 기기 이름·마스킹 주소. 남의 세션 DELETE 는 404, 내 다른 기기 DELETE 는 즉시 끊김")
    void 세션_목록과_원격_로그아웃() throws Exception {
        Device a = signupTeacher();                                     // MAC_CHROME
        Device b = login(a.email(), STRONG_PASSWORD, IPAD_SAFARI);
        refresh(b.refreshCookie(), true).andExpect(status().isOk());    // 회전해도 기기는 한 줄
        Device stranger = signupTeacher();

        JsonNode sessions = json(getWithToken("/api/teacher/account/sessions", a.accessToken()).andExpect(status().isOk()));
        assertThat(sessions.size()).isEqualTo(2);
        JsonNode mine = null;
        JsonNode ipad = null;
        for (JsonNode s : sessions) {
            if (s.get("current").asBoolean()) {
                mine = s;
            } else {
                ipad = s;
            }
        }
        assertThat(mine).isNotNull();
        assertThat(ipad).isNotNull();
        assertThat(mine.get("deviceLabel").asString()).isEqualTo("Chrome · macOS");
        assertThat(ipad.get("deviceLabel").asString()).isEqualTo("Safari · iPad");
        assertThat(mine.get("ipMasked").asString()).endsWith(".x").isEqualTo(a.ip().substring(0, a.ip().lastIndexOf('.')) + ".x");
        assertThat(mine.get("expiresAt").asString()).isNotBlank();

        // 다른 교사의 세션 id 로는 지울 수 없다
        long strangersSession = json(getWithToken("/api/teacher/account/sessions", stranger.accessToken())).get(0).get("id").asLong();
        mvc.perform(delete("/api/teacher/account/sessions/" + strangersSession).header("Authorization", "Bearer " + a.accessToken()))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SESSION_DEVICE_NOT_FOUND"));
        assertThat(teacherAccessStatus(stranger.accessToken())).isEqualTo(200);

        mvc.perform(delete("/api/teacher/account/sessions/" + ipad.get("id").asLong())
                        .header("Authorization", "Bearer " + a.accessToken()))
                .andExpect(status().isNoContent());
        assertThat(teacherAccessStatus(b.accessToken())).isEqualTo(401);
        assertThat(json(getWithToken("/api/teacher/account/sessions", a.accessToken())).size()).isEqualTo(1);
        assertThat(auditCount(a.teacherId(), "SESSION_REVOKED")).isEqualTo(1);
    }

    @Test
    @DisplayName("감사 로그: 내 기록만 최신순, limit 적용, 주소는 마스킹, 로그인 실패도 남는다")
    void 감사_로그_조회() throws Exception {
        Device a = signupTeacher();
        mvc.perform(jsonPost("/api/auth/teacher/login", Map.of("email", a.email(), "password", "Wrong-pass1"), randomIp(), null))
                .andExpect(status().isUnauthorized());
        Device b = login(a.email(), STRONG_PASSWORD, MAC_CHROME);
        Device stranger = signupTeacher();

        JsonNode logs = json(getWithToken("/api/teacher/account/audit-logs?limit=20", b.accessToken()).andExpect(status().isOk()));
        List<String> types = logs.valueStream().map(l -> l.get("eventType").asString()).toList();
        assertThat(types).containsSubsequence("LOGIN_SUCCESS", "LOGIN_FAILED", "TEACHER_SIGNUP");
        assertThat(logs.get(0).get("ipMasked").asString()).matches("^10\\.\\d+\\.\\d+\\.x$");
        assertThat(logs.get(0).get("userAgent").asString()).isEqualTo(MAC_CHROME);

        JsonNode limited = json(getWithToken("/api/teacher/account/audit-logs?limit=1", b.accessToken()));
        assertThat(limited.size()).isEqualTo(1);
        JsonNode strangers = json(getWithToken("/api/teacher/account/audit-logs", stranger.accessToken()));
        assertThat(strangers.valueStream().map(l -> l.get("eventType").asString()).toList()).containsExactly("TEACHER_SIGNUP");
    }

    @Test
    @DisplayName("내 정보 보기·수정: PATCH /profile 로 이름·학교·직책을 바꾸고 감사 로그가 남는다")
    void 프로필_수정() throws Exception {
        Device a = signupTeacher();
        mvc.perform(patch("/api/teacher/account/profile").header("Authorization", "Bearer " + a.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", "박하늘", "schoolName", "울산특수학교", "roleTitle", "특수교사"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("박하늘"))
                .andExpect(jsonPath("$.roleTitle").value("특수교사"));
        getWithToken("/api/teacher/account/me", a.accessToken()).andExpect(status().isOk())
                .andExpect(jsonPath("$.schoolName").value("울산특수학교"))
                .andExpect(jsonPath("$.createdAt").isNotEmpty());
        assertThat(auditCount(a.teacherId(), "PROFILE_UPDATED")).isEqualTo(1);
    }

    @Test
    @DisplayName("시연 로그인 켜짐(test 프로파일): 공개 설정이 알려 주고, demo-login 은 시연 교사로 쿠키와 함께 로그인한다")
    void 시연_로그인_켜짐() throws Exception {
        mvc.perform(get("/api/public/auth/config")).andExpect(status().isOk())
                .andExpect(jsonPath("$.signupEnabled").value(true))
                .andExpect(jsonPath("$.demoLoginEnabled").value(true))
                .andExpect(jsonPath("$.passwordPolicy.minLength").value(8))
                .andExpect(jsonPath("$.passwordPolicy.maxLength").value(72))
                .andExpect(jsonPath("$.passwordPolicy.minCharClasses").value(2));
        MvcResult res = mvc.perform(jsonPost("/api/auth/teacher/demo-login", Map.of(), randomIp(), MAC_CHROME))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teacher.email").value(TEACHER_EMAIL))
                .andExpect(jsonPath("$.teacher.demoAccount").value(true))
                .andReturn();
        assertThat(refreshCookieOf(res)).isNotBlank();
        long teacherId = objectMapper.readTree(res.getResponse().getContentAsString()).get("teacher").get("id").asLong();
        assertThat(auditCount(teacherId, "DEMO_LOGIN")).isPositive();
    }

    @Test
    @DisplayName("로그인 실패가 한도를 넘으면 429 + Retry-After 헤더 + retryAfterSeconds, RATE_LIMITED 감사 로그")
    void 로그인_실패_429() throws Exception {
        String ip = randomIp();
        Device victim = signupTeacher();
        long before = jdbc.queryForObject("SELECT COUNT(*) FROM security_audit_logs WHERE event_type = 'RATE_LIMITED' "
                + "AND ip_masked = ?", Long.class, ip.substring(0, ip.lastIndexOf('.')) + ".x");
        for (int i = 0; i < LoginAttemptLimiter.MAX_FAILURES; i++) {
            mvc.perform(jsonPost("/api/auth/teacher/login", Map.of("email", victim.email(), "password", "Wrong-pass" + i), ip, null))
                    .andExpect(status().isUnauthorized());
        }
        MvcResult limited = mvc.perform(jsonPost("/api/auth/teacher/login", Map.of("email", victim.email(), "password", STRONG_PASSWORD), ip, null))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_LOGIN_ATTEMPTS"))
                .andExpect(jsonPath("$.retryAfterSeconds").isNumber())
                .andReturn();
        long retryAfter = Long.parseLong(limited.getResponse().getHeader("Retry-After"));
        assertThat(retryAfter).isBetween(1L, 600L);
        long after = jdbc.queryForObject("SELECT COUNT(*) FROM security_audit_logs WHERE event_type = 'RATE_LIMITED' "
                + "AND ip_masked = ?", Long.class, ip.substring(0, ip.lastIndexOf('.')) + ".x");
        assertThat(after).isEqualTo(before + 1);
        // 다른 주소에서는 같은 계정으로 로그인된다
        login(victim.email(), STRONG_PASSWORD, null);
    }

    @Test
    @DisplayName("보안 헤더: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy 가 모든 API 응답에 붙는다")
    void 보안_헤더() throws Exception {
        mvc.perform(get("/api/public/auth/config"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
                .andExpect(header().string("Permissions-Policy", "camera=(), microphone=(), geolocation=()"));
        mvc.perform(get("/api/teacher/classrooms"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Frame-Options", "DENY"));
    }

    @Test
    @DisplayName("정리 작업: 만료·폐기 후 30일이 지난 Refresh 행만 지우고 살아 있는 행은 남긴다")
    void 오래된_토큰_정리() throws Exception {
        Device a = signupTeacher();
        jdbc.update("""
                INSERT INTO refresh_tokens (teacher_id, family_id, token_hash, expires_at, revoked_at, created_at, last_used_at)
                VALUES (?, 'old-family-expired', ?, UTC_TIMESTAMP(6) - INTERVAL 40 DAY, NULL, UTC_TIMESTAMP(6) - INTERVAL 47 DAY,
                        UTC_TIMESTAMP(6) - INTERVAL 47 DAY),
                       (?, 'old-family-revoked', ?, UTC_TIMESTAMP(6) + INTERVAL 1 DAY, UTC_TIMESTAMP(6) - INTERVAL 31 DAY,
                        UTC_TIMESTAMP(6) - INTERVAL 33 DAY, UTC_TIMESTAMP(6) - INTERVAL 31 DAY)
                """, a.teacherId(), RefreshTokenService.sha256Hex("old-1-" + a.email()),
                a.teacherId(), RefreshTokenService.sha256Hex("old-2-" + a.email()));

        assertThat(cleanupJob.purge()).isGreaterThanOrEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM refresh_tokens WHERE teacher_id = ?", Integer.class, a.teacherId()))
                .isEqualTo(1);
        assertThat(teacherAccessStatus(a.accessToken())).isEqualTo(200);
    }
}
