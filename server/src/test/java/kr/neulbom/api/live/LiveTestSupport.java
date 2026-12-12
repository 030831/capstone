package kr.neulbom.api.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.AuthFlowTestSupport;
import org.junit.jupiter.api.AfterEach;
import tools.jackson.databind.JsonNode;

/** 실시간·미러링 시험이 같이 쓰는 준비 과정: 교사 가입 → 학급 → 학생 → 활동 → 학생 로그인 → 회차 시작, SSE 구독. */
abstract class LiveTestSupport extends AuthFlowTestSupport {

    protected static final Duration WAIT = Duration.ofSeconds(5);
    protected static final Duration QUIET = Duration.ofMillis(1200);

    private final List<SseTestClient> clients = new ArrayList<>();

    @AfterEach
    void closeClients() {
        clients.forEach(SseTestClient::close);
        clients.clear();
    }

    /** 교사와 그 첫 학급. */
    protected record Room(Device teacher, long classroomId, String joinCode) {
        String token() {
            return teacher.accessToken();
        }
    }

    /** 학생 한 명의 진행 중 태블릿 회차. */
    protected record Play(Room room, long studentId, long assignmentId, String studentToken, long sessionId, JsonNode session) {
        long itemId(int index) {
            return session.get("items").get(index).get("itemId").asLong();
        }
    }

    protected Room newRoom() throws Exception {
        Device d = signupTeacher("테스트반");
        return new Room(d, d.body().get("classroom").get("id").asLong(), d.body().get("classroom").get("joinCode").asString());
    }

    protected Play startPlay(Room room, String itemSetCode) throws Exception {
        long studentId = addStudent(room.token(), room.classroomId(), null);
        long assignmentId = assign(room.token(), itemSetId(itemSetCode), studentId);
        String studentToken = loginStudent(room.joinCode(), studentId, null);
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null)
                .andExpect(status().isOk()));
        return new Play(room, studentId, assignmentId, studentToken, session.get("sessionId").asLong(), session);
    }

    protected String ticketFor(String teacherToken, long classroomId) throws Exception {
        JsonNode body = json(postJson("/api/teacher/classrooms/" + classroomId + "/live/stream-ticket", teacherToken, null)
                .andExpect(status().isOk()));
        return body.get("ticket").asString();
    }

    /** 티켓을 받아 스트림을 열고 hello 까지 받아 둡니다. */
    protected SseTestClient subscribe(Room room) throws Exception {
        return subscribe(room.token(), room.classroomId());
    }

    protected SseTestClient subscribe(String teacherToken, long classroomId) throws Exception {
        SseTestClient c = SseTestClient.open(port, classroomId, ticketFor(teacherToken, classroomId), null);
        clients.add(c);
        assertThat(c.status).isEqualTo(200);
        SseTestClient.Event hello = c.next(WAIT);
        assertThat(hello).as("hello 이벤트").isNotNull();
        assertThat(hello.name()).isEqualTo("hello");
        return c;
    }

    protected SseTestClient track(SseTestClient c) {
        clients.add(c);
        return c;
    }

    /** 다음 classroom 신호를 받아 JSON 으로. 없으면 실패. */
    protected JsonNode expectSignal(SseTestClient c, String type, long classroomId) throws Exception {
        SseTestClient.Event e = c.nextClassroom(WAIT);
        assertThat(e).as(type + " 신호").isNotNull();
        JsonNode n = objectMapper.readTree(e.data());
        assertThat(n.get("type").asString()).isEqualTo(type);
        assertThat(n.get("classroomId").asLong()).as("신호의 학급 번호").isEqualTo(classroomId);
        assertThat(n.has("at")).isTrue();
        return n;
    }

    protected void expectQuiet(SseTestClient c) throws Exception {
        assertThat(c.nextClassroom(QUIET)).as("신호가 없어야 함").isNull();
    }
}
