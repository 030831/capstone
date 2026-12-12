package kr.neulbom.api.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

/**
 * 실시간 교실 스트림(SSE)을 실제 HTTP(임의 포트)로 읽어 확인합니다: 티켓 규칙, hello·ping, 헤더·CORS,
 * 커밋 뒤에만 신호(롤백이면 없음), 같은 학급 구독자에게만 신호, 각 쓰기 지점의 신호 종류와 학급 번호,
 * 로그인 기기 폐기 시 스트림 닫기, 연결 상한, 끊긴 연결 정리.
 */
class LiveStreamIntegrationTest extends LiveTestSupport {

    @Autowired
    ClassroomStreamHub hub;
    @Autowired
    ClassroomEventPublisher publisher;
    @Autowired
    PlatformTransactionManager txManager;

    // ---------- 티켓 ----------

    @Test
    @DisplayName("티켓 발급: 200 { ticket(43자 base64url), expiresInSeconds:30 }, 로그인 없으면 401, 남의 학급이면 404")
    void 티켓_발급() throws Exception {
        Room a = newRoom();
        Room b = newRoom();
        JsonNode body = json(postJson("/api/teacher/classrooms/" + a.classroomId() + "/live/stream-ticket", a.token(), null)
                .andExpect(status().isOk()));
        assertThat(body.get("ticket").asString()).hasSize(43).matches("[A-Za-z0-9_-]+");
        assertThat(body.get("expiresInSeconds").asInt()).isEqualTo(30);

        postJson("/api/teacher/classrooms/" + a.classroomId() + "/live/stream-ticket", null, null)
                .andExpect(status().isUnauthorized());
        postJson("/api/teacher/classrooms/" + a.classroomId() + "/live/stream-ticket", b.token(), null)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        // 학생 토큰도 발급 못 함
        Play p = startPlay(a, "mult-가");
        postJson("/api/teacher/classrooms/" + a.classroomId() + "/live/stream-ticket", p.studentToken(), null)
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("한 교사가 분당 30장을 넘게 발급하면 429(RATE_LIMITED, Retry-After)")
    void 티켓_발급_한도() throws Exception {
        Room a = newRoom();
        for (int i = 0; i < 30; i++) {
            ticketFor(a.token(), a.classroomId());
        }
        postJson("/api/teacher/classrooms/" + a.classroomId() + "/live/stream-ticket", a.token(), null)
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().exists("Retry-After"));
        // 다른 교사는 영향 없음
        Room other = newRoom();
        assertThat(ticketFor(other.token(), other.classroomId())).isNotBlank();
    }

    @Test
    @DisplayName("티켓 없음·엉뚱한 값·재사용·학급 불일치는 스트림을 열지 않고 401 JSON(STREAM_TICKET_INVALID)")
    void 티켓_거절() throws Exception {
        Room a = newRoom();
        SseTestClient none = track(SseTestClient.open(port, a.classroomId(), null, null));
        assertThat(none.status).isEqualTo(401);
        assertThat(none.body).contains("STREAM_TICKET_INVALID");

        SseTestClient garbage = track(SseTestClient.open(port, a.classroomId(), "not-a-ticket", null));
        assertThat(garbage.status).isEqualTo(401);

        // 1회성: 처음은 열리고 두 번째는 401
        String ticket = ticketFor(a.token(), a.classroomId());
        SseTestClient first = track(SseTestClient.open(port, a.classroomId(), ticket, null));
        assertThat(first.status).isEqualTo(200);
        SseTestClient second = track(SseTestClient.open(port, a.classroomId(), ticket, null));
        assertThat(second.status).isEqualTo(401);
        assertThat(second.body).contains("STREAM_TICKET_INVALID");

        // 학급 불일치: 같은 교사의 다른 학급에 쓰면 401, 그 티켓은 이미 파기됨
        long other = json(postJson("/api/teacher/classrooms", a.token(), new Name("둘째반")).andExpect(status().isCreated()))
                .get("id").asLong();
        String t2 = ticketFor(a.token(), a.classroomId());
        assertThat(track(SseTestClient.open(port, other, t2, null)).status).isEqualTo(401);
        assertThat(track(SseTestClient.open(port, a.classroomId(), t2, null)).status).isEqualTo(401);
    }

    @Test
    @DisplayName("스트림 헤더: text/event-stream, Cache-Control no-store, X-Accel-Buffering no, 교사 앱 출처 CORS 허용")
    void 스트림_헤더와_CORS() throws Exception {
        Room a = newRoom();
        SseTestClient c = track(SseTestClient.open(port, a.classroomId(), ticketFor(a.token(), a.classroomId()),
                "http://127.0.0.1:5173"));
        assertThat(c.status).isEqualTo(200);
        assertThat(c.headers.firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).startsWith("text/event-stream"));
        assertThat(c.headers.firstValue("Cache-Control")).hasValueSatisfying(v -> assertThat(v).contains("no-store"));
        assertThat(c.headers.firstValue("X-Accel-Buffering")).hasValue("no");
        assertThat(c.headers.firstValue("Access-Control-Allow-Origin")).hasValue("http://127.0.0.1:5173");
        SseTestClient.Event hello = c.next(WAIT);
        assertThat(hello.name()).isEqualTo("hello");
        JsonNode data = objectMapper.readTree(hello.data());
        assertThat(data.get("classroomId").asLong()).isEqualTo(a.classroomId());
        assertThat(data.get("at").asString()).contains("T");
    }

    @Test
    @DisplayName("허용하지 않은 출처의 요청에는 CORS 허용 헤더가 붙지 않는다")
    void 다른_출처는_막힌다() throws Exception {
        Room a = newRoom();
        SseTestClient c = track(SseTestClient.open(port, a.classroomId(), ticketFor(a.token(), a.classroomId()),
                "http://evil.example"));
        // 스프링 CORS 처리는 허용 목록 밖 출처를 403 으로 거절합니다(스트림 안 열림).
        assertThat(c.status).isEqualTo(403);
        assertThat(c.headers.firstValue("Access-Control-Allow-Origin")).isEmpty();
    }

    // ---------- ping, 신호 ----------

    @Test
    @DisplayName("ping 이벤트가 { at } 으로 온다")
    void ping() throws Exception {
        Room a = newRoom();
        SseTestClient c = subscribe(a);
        hub.pingAll();
        SseTestClient.Event e = c.next(WAIT);
        assertThat(e).isNotNull();
        assertThat(e.name()).isEqualTo("ping");
        assertThat(objectMapper.readTree(e.data()).get("at").asString()).contains("T");
    }

    @Test
    @DisplayName("커밋 뒤에만 신호: 트랜잭션 중에는 안 오고, 롤백된 이벤트는 끝내 안 오며, 커밋하면 온다")
    void 커밋_뒤에만_신호() throws Exception {
        Room a = newRoom();
        SseTestClient c = subscribe(a);
        TransactionTemplate tx = new TransactionTemplate(txManager);

        // 롤백: 보내지 않음(학생 번호 111). 이어서 커밋된 것(학생 번호 222)만 도착해야 함
        tx.executeWithoutResult(status -> {
            publisher.publish(ClassroomEventType.ROSTER_CHANGED, a.classroomId(), 111L, null, null);
            status.setRollbackOnly();
        });
        expectQuiet(c);

        // 커밋 전에는 안 옴, 커밋 후에 옴
        tx.executeWithoutResult(status -> {
            publisher.publish(ClassroomEventType.ROSTER_CHANGED, a.classroomId(), 222L, null, null);
            try {
                assertThat(c.nextClassroom(Duration.ofMillis(700))).as("커밋 전에는 신호가 없어야 함").isNull();
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
        });
        JsonNode signal = expectSignal(c, "ROSTER_CHANGED", a.classroomId());
        assertThat(signal.get("studentId").asLong()).isEqualTo(222L);
        expectQuiet(c); // 롤백된 111 은 오지 않았음
    }

    @Test
    @DisplayName("학생 답 제출 → 같은 학급 구독자만 ANSWER_SUBMITTED 를 받고, 다른 학급 구독자는 못 받는다(정답·보기 값 없음)")
    void 같은_학급_구독자만_신호() throws Exception {
        Room a = newRoom();
        Room other = newRoom();
        Play p = startPlay(a, "mult-가");
        SseTestClient subA = subscribe(a);
        SseTestClient subA2 = subscribe(a); // 같은 교사의 다른 탭
        SseTestClient subOther = subscribe(other);

        long itemId = p.itemId(0);
        submit(p.studentToken(), p.sessionId(), itemId, 0, wrongValueOf(itemId, 0), 0, newRequestId())
                .andExpect(status().isOk());

        for (SseTestClient c : List.of(subA, subA2)) {
            JsonNode n = expectSignal(c, "ANSWER_SUBMITTED", a.classroomId());
            assertThat(n.get("studentId").asLong()).isEqualTo(p.studentId());
            assertThat(n.get("sessionId").asLong()).isEqualTo(p.sessionId());
            assertThat(n.get("itemId").asLong()).isEqualTo(itemId);
            assertThat(n.propertyNames()).containsExactlyInAnyOrder("type", "classroomId", "studentId", "sessionId", "itemId", "at");
        }
        expectQuiet(subOther);
    }

    @Test
    @DisplayName("같은 요청 번호를 다시 보내거나 오류로 실패한 제출은 신호를 내지 않는다")
    void 재전송과_실패는_신호_없음() throws Exception {
        Room a = newRoom();
        Play p = startPlay(a, "mult-가");
        SseTestClient sub = subscribe(a);
        long itemId = p.itemId(0);
        String requestId = newRequestId();
        int wrong = wrongValueOf(itemId, 0);
        submit(p.studentToken(), p.sessionId(), itemId, 0, wrong, 0, requestId).andExpect(status().isOk());
        expectSignal(sub, "ANSWER_SUBMITTED", a.classroomId());
        // 같은 요청 번호 재전송(처음 응답을 다시 줌) → 새 신호 없음
        submit(p.studentToken(), p.sessionId(), itemId, 0, wrong, 0, requestId).andExpect(status().isOk());
        // 순서가 틀린 빈칸 → 409, 롤백 → 신호 없음
        submit(p.studentToken(), p.sessionId(), itemId, 5, wrong, 0, newRequestId()).andExpect(status().isConflict());
        expectQuiet(sub);
    }

    @Test
    @DisplayName("쓰기 지점마다 알맞은 종류와 정확한 학급 번호로 신호가 온다(다른 학급은 계속 조용)")
    void 쓰기_지점별_신호() throws Exception {
        Room a = newRoom();
        Room other = newRoom();
        SseTestClient sub = subscribe(a);
        SseTestClient quiet = subscribe(other);
        long cid = a.classroomId();

        // 학생 추가 → ROSTER_CHANGED
        long studentId = addStudent(a.token(), cid, null);
        assertThat(expectSignal(sub, "ROSTER_CHANGED", cid).get("studentId").asLong()).isEqualTo(studentId);
        // 활동 배정 → ASSIGNMENT_CHANGED
        long assignmentId = assign(a.token(), itemSetId("mult-가"), studentId);
        assertThat(expectSignal(sub, "ASSIGNMENT_CHANGED", cid).get("studentId").asLong()).isEqualTo(studentId);
        // 학생 회차 시작 → SESSION_STARTED
        String studentToken = loginStudent(a.joinCode(), studentId, null);
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null)
                .andExpect(status().isOk()));
        long sessionId = session.get("sessionId").asLong();
        JsonNode started = expectSignal(sub, "SESSION_STARTED", cid);
        assertThat(started.get("sessionId").asLong()).isEqualTo(sessionId);
        // 이어 하기(재개)도 SESSION_STARTED
        postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null).andExpect(status().isOk());
        expectSignal(sub, "SESSION_STARTED", cid);
        // 한 빈칸에서 두 번 틀려 화면 도움말이 열리는 제출도 ANSWER_SUBMITTED
        long itemId = session.get("items").get(0).get("itemId").asLong();
        List<Integer> options = jdbc.queryForList("""
                SELECT o.value FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id
                WHERE b.item_id = ? AND b.seq = 0 AND o.value <> b.answer ORDER BY o.seq
                """, Integer.class, itemId);
        for (int i = 0; i < 2; i++) {
            submit(studentToken, sessionId, itemId, 0, options.get(i), 0, newRequestId()).andExpect(status().isOk());
            assertThat(expectSignal(sub, "ANSWER_SUBMITTED", cid).get("itemId").asLong()).isEqualTo(itemId);
        }
        assertThat(jdbc.queryForObject("SELECT hint_opened FROM item_results WHERE session_id = ? AND item_id = ?",
                Boolean.class, sessionId, itemId)).isTrue();
        // 교사 도장(도움 기록) → SUPPORT_RECORDED
        putJson("/api/teacher/sessions/" + sessionId + "/items/" + itemId + "/support-level", a.token(),
                Map.of("supportLevel", "VERBAL")).andExpect(status().isOk());
        JsonNode support = expectSignal(sub, "SUPPORT_RECORDED", cid);
        assertThat(support.get("itemId").asLong()).isEqualTo(itemId);
        assertThat(support.get("sessionId").asLong()).isEqualTo(sessionId);
        // 메모 → NOTE_ADDED (본문은 신호에 없음)
        postJson("/api/teacher/students/" + studentId + "/notes", a.token(),
                Map.of("text", "비밀 메모 본문", "sessionId", sessionId, "itemId", itemId)).andExpect(status().isCreated());
        SseTestClient.Event noteEvent = sub.nextClassroom(WAIT);
        assertThat(noteEvent).isNotNull();
        assertThat(noteEvent.data()).contains("NOTE_ADDED").doesNotContain("비밀 메모");
        // 학생이 회차를 마침 → SESSION_COMPLETED
        postJson("/api/student/sessions/" + sessionId + "/complete", studentToken, null).andExpect(status().isOk());
        expectSignal(sub, "SESSION_COMPLETED", cid);
        // 종이 회차 만들기·답·마치기
        long paperAssignment = assign(a.token(), itemSetId("mult-나"), studentId);
        expectSignal(sub, "ASSIGNMENT_CHANGED", cid);
        JsonNode paper = json(postJson("/api/teacher/assignments/" + paperAssignment + "/paper-sessions", a.token(), null)
                .andExpect(status().isCreated()));
        long paperId = paper.get("sessionId").asLong();
        assertThat(expectSignal(sub, "PAPER_UPDATED", cid).get("sessionId").asLong()).isEqualTo(paperId);
        long paperItem = paper.get("items").get(0).get("itemId").asLong();
        List<Integer> answers = answersOf(paperItem);
        putJson("/api/teacher/sessions/" + paperId + "/items/" + paperItem + "/paper-answer", a.token(),
                Map.of("values", answers)).andExpect(status().isOk());
        assertThat(expectSignal(sub, "PAPER_UPDATED", cid).get("itemId").asLong()).isEqualTo(paperItem);
        postJson("/api/teacher/sessions/" + paperId + "/complete", a.token(), Map.of()).andExpect(status().isOk());
        expectSignal(sub, "SESSION_COMPLETED", cid);
        // 학생 수정 → ROSTER_CHANGED
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/teacher/students/" + studentId)
                .header("Authorization", "Bearer " + a.token()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"avatar\":\"owl\"}")).andExpect(status().isOk());
        assertThat(expectSignal(sub, "ROSTER_CHANGED", cid).get("studentId").asLong()).isEqualTo(studentId);
        // 학급 이름 변경·코드 재발급 → CLASSROOM_UPDATED
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/teacher/classrooms/" + cid)
                .header("Authorization", "Bearer " + a.token()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"바뀐반\"}")).andExpect(status().isOk());
        expectSignal(sub, "CLASSROOM_UPDATED", cid);
        postJson("/api/teacher/classrooms/" + cid + "/join-code/rotate", a.token(), null).andExpect(status().isOk());
        expectSignal(sub, "CLASSROOM_UPDATED", cid);

        expectQuiet(quiet);
    }

    // ---------- 연결 관리 ----------

    @Test
    @DisplayName("로그아웃(sid 폐기) 뒤 ping 때 스트림이 닫힌다 — 비동기 재진입에서 오류 없이 정상 종료")
    void sid_폐기_시_스트림_닫기() throws Exception {
        Device d = signupTeacher("로그아웃반");
        long cid = d.body().get("classroom").get("id").asLong();
        SseTestClient c = subscribe(d.accessToken(), cid);
        assertThat(hub.connectionCount(cid)).isEqualTo(1);
        // 살아 있는 동안의 ping 은 연결을 닫지 않는다
        hub.pingAll();
        assertThat(c.next(WAIT).name()).isEqualTo("ping");
        assertThat(c.isFinished()).isFalse();

        logout(d.refreshCookie()).andExpect(status().is2xxSuccessful());
        hub.pingAll();
        awaitFinished(c);
        assertThat(c.status).isEqualTo(200);
        assertThat(hub.connectionCount(cid)).isZero();
    }

    @Test
    @DisplayName("전체 로그아웃(다른 기기 로그인 포함)도 그 sid 의 스트림만 닫고 다른 교사의 스트림은 유지")
    void 다른_교사의_스트림은_유지() throws Exception {
        Device d1 = signupTeacher("가반");
        Device d2 = signupTeacher("나반");
        long c1 = d1.body().get("classroom").get("id").asLong();
        long c2 = d2.body().get("classroom").get("id").asLong();
        SseTestClient s1 = subscribe(d1.accessToken(), c1);
        SseTestClient s2 = subscribe(d2.accessToken(), c2);
        mvc.perform(post("/api/auth/logout-all").header("Authorization", "Bearer " + d1.accessToken())
                .header("X-Neulbom-Auth", "1")).andExpect(status().is2xxSuccessful());
        hub.pingAll();
        awaitFinished(s1);
        assertThat(s2.next(WAIT).name()).isEqualTo("ping");
        assertThat(s2.isFinished()).isFalse();
    }

    @Test
    @DisplayName("같은 교사·학급의 동시 연결은 6개까지, 7번째가 열리면 가장 오래된 연결이 닫힌다")
    void 연결_상한() throws Exception {
        Room a = newRoom();
        List<SseTestClient> opened = new java.util.ArrayList<>();
        for (int i = 0; i < 7; i++) {
            opened.add(subscribe(a));
        }
        awaitFinished(opened.get(0));
        assertThat(hub.connectionCount(a.classroomId())).isEqualTo(6);
        for (int i = 1; i < 7; i++) {
            assertThat(opened.get(i).isFinished()).isFalse();
        }
        // 남은 연결은 신호를 받는다
        publishCommitted(a.classroomId(), 5L);
        for (int i = 1; i < 7; i++) {
            expectSignal(opened.get(i), "ROSTER_CHANGED", a.classroomId());
        }
    }

    @Test
    @DisplayName("브라우저가 끊으면 다음 전송 실패 때 그 연결이 목록에서 정리된다")
    void 끊긴_연결_정리() throws Exception {
        Room a = newRoom();
        SseTestClient c = subscribe(a);
        assertThat(hub.connectionCount(a.classroomId())).isEqualTo(1);
        c.close();
        long deadline = System.currentTimeMillis() + 8000;
        while (hub.connectionCount(a.classroomId()) > 0 && System.currentTimeMillis() < deadline) {
            publishCommitted(a.classroomId(), 9L);
            Thread.sleep(150);
        }
        assertThat(hub.connectionCount(a.classroomId())).isZero();
    }

    @Test
    @DisplayName("스트림이 열려 있어도 같은 교사의 일반 API 는 JWT 로 정상 동작하고, 스트림 경로 외에는 토큰이 필요하다")
    void 스트림_경로만_열려_있다() throws Exception {
        Room a = newRoom();
        subscribe(a);
        mvc.perform(get("/api/teacher/classrooms/" + a.classroomId() + "/live")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/teacher/classrooms/" + a.classroomId() + "/today-summary")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/teacher/classrooms/" + a.classroomId() + "/live/stream-ticket"))
                .andExpect(status().is4xxClientError());
        // POST 로는 스트림 경로를 열 수 없다(GET 만 열려 있음)
        mvc.perform(post("/api/teacher/classrooms/" + a.classroomId() + "/live/stream")).andExpect(status().isUnauthorized());
        getWithToken("/api/teacher/classrooms/" + a.classroomId() + "/live", a.token()).andExpect(status().isOk());
    }

    // ---------- 도우미 ----------

    private void publishCommitted(long classroomId, long studentId) {
        new TransactionTemplate(txManager).executeWithoutResult(
                s -> publisher.publish(ClassroomEventType.ROSTER_CHANGED, classroomId, studentId, null, null));
    }

    /** 스트림이 오류 없이 정상으로 끝나기를 기다립니다(비정상 종료면 예외로 실패). */
    private static void awaitFinished(SseTestClient c) throws Exception {
        try {
            c.finished.get(8, TimeUnit.SECONDS);
        } catch (ExecutionException e) {
            throw new AssertionError("스트림이 비정상으로 끊겼습니다: " + e.getCause(), e.getCause());
        } catch (TimeoutException e) {
            throw new AssertionError("스트림이 닫히지 않았습니다");
        }
    }
}
