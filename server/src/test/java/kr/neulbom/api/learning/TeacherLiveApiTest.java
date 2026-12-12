package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * 교사 앱을 위해 더한 조회: 수업 중 화면(/live), 학생 목록의 최근 회차(/student-records), 회차 결과의 낸 답 순서(attempts),
 * 학생 회차 목록의 도장 줄(items), 묶음 안의 문항(/item-sets/{id}/items).
 */
class TeacherLiveApiTest extends TeacherRecordTestSupport {

    /** 학급 하나에 학생 둘: 하나(풂)는 mult-가 를 받아 태블릿 회차를 시작했고, 하나(쉼)는 받은 활동이 없습니다. */
    private record TwoStudents(String teacher, long classroomId, String joinCode, long solverId, long idleId,
            long assignmentId, String studentToken, long sessionId, JsonNode session) {
    }

    private TwoStudents twoStudents() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        long classroomId = classroom.get("id").asLong();
        String joinCode = classroom.get("joinCode").asString();
        long solver = addStudent(teacher, classroomId, null);
        long idle = addStudent(teacher, classroomId, null);
        long assignmentId = assign(teacher, itemSetId("mult-가"), solver);
        String studentToken = loginStudent(joinCode, solver, null);
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", studentToken, null)
                .andExpect(status().isOk()));
        return new TwoStudents(teacher, classroomId, joinCode, solver, idle, assignmentId, studentToken,
                session.get("sessionId").asLong(), session);
    }

    private JsonNode live(String token, long classroomId) throws Exception {
        return json(getWithToken("/api/teacher/classrooms/" + classroomId + "/live", token).andExpect(status().isOk()));
    }

    private static JsonNode studentRow(JsonNode live, long studentId) {
        return StreamSupport.stream(live.get("students").spliterator(), false)
                .filter(s -> s.get("studentId").asLong() == studentId)
                .findFirst()
                .orElseThrow();
    }

    @Test
    @DisplayName("수업 중 화면: 한 빈칸에서 두 번 틀려 도움말이 열린 학생은 hintOpenOnCurrentItem 이 참이고, 받은 활동이 없는 학생은 회차 없이 활동 수 0")
    void 수업중_화면_사실_표시() throws Exception {
        TwoStudents t = twoStudents();
        long item0 = itemIdAt(t.session(), 0);
        int wrong = wrongValueOf(item0, 0);
        submit(t.studentToken(), t.sessionId(), item0, 0, wrong, 0, newRequestId()).andExpect(status().isOk());
        submit(t.studentToken(), t.sessionId(), item0, 0, wrong, 0, newRequestId()).andExpect(status().isOk());

        JsonNode body = live(t.teacher(), t.classroomId());
        assertThat(body.get("classroomId").asLong()).isEqualTo(t.classroomId());
        assertThat(body.get("students")).hasSize(2);

        JsonNode solver = studentRow(body, t.solverId());
        assertThat(solver.get("assignmentCount").asInt()).isEqualTo(1);
        assertThat(solver.get("hintOpenOnCurrentItem").asBoolean()).isTrue();
        JsonNode web = solver.get("webSession");
        assertThat(web.get("sessionId").asLong()).isEqualTo(t.sessionId());
        assertThat(web.get("itemSet").get("code").asString()).isEqualTo("mult-가");
        assertThat(web.get("items")).hasSize(7);
        assertThat(web.get("currentItemId").asLong()).isEqualTo(item0);
        assertThat(web.get("lastAnsweredAt").isNull()).isFalse();
        JsonNode first = web.get("items").get(0);
        assertThat(first.get("label").asString()).isEqualTo("가1");
        assertThat(first.get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(first.get("hintOpened").asBoolean()).isTrue();
        assertThat(first.get("wrongCount").asInt()).isEqualTo(2);
        assertThat(first.get("supportLevel").asString()).isEqualTo("NOT_OBSERVED");
        assertThat(solver.get("paperSession").isNull()).isTrue();
        assertThat(solver.get("idleSeconds").asLong()).isBetween(0L, 60L);

        JsonNode idle = studentRow(body, t.idleId());
        assertThat(idle.get("assignmentCount").asInt()).isZero();
        assertThat(idle.get("webSession").isNull()).isTrue();
        assertThat(idle.get("paperSession").isNull()).isTrue();
        assertThat(idle.get("hintOpenOnCurrentItem").asBoolean()).isFalse();
        assertThat(idle.get("idleSeconds").isNull()).isTrue();

        // 판단하는 필드는 없습니다.
        assertThat(findKeys(body, "needsHelp")).isEmpty();
    }

    @Test
    @DisplayName("수업 중 화면: 도움말이 열린 문항을 맞히면 지금 풀 문항이 다음 문항으로 바뀌고 hintOpenOnCurrentItem 은 거짓, 그 문항의 hintOpened 는 그대로")
    void 맞히면_지금_문항이_넘어간다() throws Exception {
        TwoStudents t = twoStudents();
        long item0 = itemIdAt(t.session(), 0);
        int wrong = wrongValueOf(item0, 0);
        submit(t.studentToken(), t.sessionId(), item0, 0, wrong, 0, newRequestId()).andExpect(status().isOk());
        submit(t.studentToken(), t.sessionId(), item0, 0, wrong, 0, newRequestId()).andExpect(status().isOk());
        List<Integer> answers = answersOf(item0);
        for (int i = 0; i < answers.size(); i++) {
            submit(t.studentToken(), t.sessionId(), item0, i, answers.get(i), 0, newRequestId())
                    .andExpect(status().isOk());
        }
        putSupportLevel(t.teacher(), t.sessionId(), item0, "VERBAL").andExpect(status().isOk());

        JsonNode solver = studentRow(live(t.teacher(), t.classroomId()), t.solverId());
        JsonNode web = solver.get("webSession");
        assertThat(web.get("currentItemId").asLong()).isEqualTo(itemIdAt(t.session(), 1));
        assertThat(solver.get("hintOpenOnCurrentItem").asBoolean()).isFalse();
        JsonNode first = web.get("items").get(0);
        assertThat(first.get("status").asString()).isEqualTo("CORRECT");
        assertThat(first.get("hintOpened").asBoolean()).isTrue();
        assertThat(first.get("supportLevel").asString()).isEqualTo("VERBAL");
    }

    @Test
    @DisplayName("수업 중 화면: idleSeconds 는 마지막 답 이후, 답이 없으면 회차 시작 이후 지난 초")
    void 마지막_답_이후_시간() throws Exception {
        TwoStudents t = twoStudents();
        // 아직 답이 없으면 시작한 뒤 지난 초
        jdbc.update("UPDATE attempt_sessions SET started_at = DATE_SUB(started_at, INTERVAL 200 SECOND) WHERE id = ?",
                t.sessionId());
        JsonNode before = studentRow(live(t.teacher(), t.classroomId()), t.solverId());
        assertThat(before.get("idleSeconds").asLong()).isBetween(200L, 260L);
        assertThat(before.get("webSession").get("lastAnsweredAt").isNull()).isTrue();

        long item0 = itemIdAt(t.session(), 0);
        submit(t.studentToken(), t.sessionId(), item0, 0, wrongValueOf(item0, 0), 0, newRequestId())
                .andExpect(status().isOk());
        jdbc.update("""
                UPDATE submissions s JOIN item_results r ON s.item_result_id = r.id
                SET s.submitted_at = DATE_SUB(s.submitted_at, INTERVAL 400 SECOND) WHERE r.session_id = ?
                """, t.sessionId());
        JsonNode after = studentRow(live(t.teacher(), t.classroomId()), t.solverId());
        assertThat(after.get("idleSeconds").asLong()).isBetween(400L, 460L);
    }

    @Test
    @DisplayName("수업 중 화면: 진행 중인 종이 회차는 paperSession 으로 나오고, 마친 회차는 나오지 않는다")
    void 종이_회차_표시() throws Exception {
        Assigned a = assignOnly("mult-나");
        long classroomId = jdbc.queryForObject("SELECT classroom_id FROM students WHERE id = ?", Long.class,
                a.studentId());
        long paperId = newPaperSession(a.teacherToken(), a.assignmentId()).get("sessionId").asLong();

        JsonNode row = studentRow(live(a.teacherToken(), classroomId), a.studentId());
        assertThat(row.get("paperSession").get("sessionId").asLong()).isEqualTo(paperId);
        assertThat(row.get("paperSession").get("itemSet").get("code").asString()).isEqualTo("mult-나");
        assertThat(row.get("webSession").isNull()).isTrue();

        postJson("/api/teacher/sessions/" + paperId + "/complete", a.teacherToken(), new SelfReportBody(null))
                .andExpect(status().isOk());
        assertThat(studentRow(live(a.teacherToken(), classroomId), a.studentId()).get("paperSession").isNull())
                .isTrue();
    }

    @Test
    @DisplayName("다른 교사의 학급이면 수업 중 화면과 학생 목록 요약 모두 404, 학생 토큰이면 403")
    void 권한() throws Exception {
        TwoStudents t = twoStudents();
        String other = newOtherTeacherToken();
        getWithToken("/api/teacher/classrooms/" + t.classroomId() + "/live", other).andExpect(status().isNotFound());
        getWithToken("/api/teacher/classrooms/" + t.classroomId() + "/student-records", other)
                .andExpect(status().isNotFound());
        getWithToken("/api/teacher/classrooms/" + t.classroomId() + "/live", t.studentToken())
                .andExpect(status().isForbidden());
        getWithToken("/api/teacher/item-sets/" + itemSetId("mult-가") + "/items", t.studentToken())
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("회차 결과의 attempts 는 태블릿에서 낸 답을 낸 순서 그대로(맞은 답 포함) 주고, 종이 회차는 null")
    void 낸_답_순서() throws Exception {
        TwoStudents t = twoStudents();
        long item0 = itemIdAt(t.session(), 0);
        int wrong = wrongValueOf(item0, 0);
        List<Integer> answers = answersOf(item0);
        submit(t.studentToken(), t.sessionId(), item0, 0, wrong, 1, newRequestId()).andExpect(status().isOk());
        for (int i = 0; i < answers.size(); i++) {
            submit(t.studentToken(), t.sessionId(), item0, i, answers.get(i), 1, newRequestId())
                    .andExpect(status().isOk());
        }

        JsonNode row = sessionDetail(t.teacher(), t.sessionId()).get("items").get(0);
        JsonNode attempts = row.get("attempts");
        assertThat(attempts).hasSize(1 + answers.size());
        assertThat(attempts.get(0).get("value").asInt()).isEqualTo(wrong);
        assertThat(attempts.get(0).get("correct").asBoolean()).isFalse();
        assertThat(attempts.get(0).get("blankSeq").asInt()).isZero();
        assertThat(attempts.get(0).get("submittedAt").isNull()).isFalse();
        assertThat(attempts.get(1).get("value").asInt()).isEqualTo(answers.get(0));
        assertThat(attempts.get(1).get("correct").asBoolean()).isTrue();
        // 기존 필드는 그대로
        assertThat(row.get("wrongChoices")).hasSize(1);
        assertThat(row.get("wrongCount").asInt()).isEqualTo(1);
        // 그림 값
        assertThat(row.get("picture").get("pic").asString()).isNotBlank();
        assertThat(row.get("picture").get("perGroup").asInt()).isEqualTo(row.get("perGroup").asInt());
        // 아직 답을 내지 않은 문항은 빈 목록
        assertThat(sessionDetail(t.teacher(), t.sessionId()).get("items").get(1).get("attempts")).isEmpty();

        Assigned a = assignOnly("mult-가");
        long paperId = newPaperSession(a.teacherToken(), a.assignmentId()).get("sessionId").asLong();
        assertThat(sessionDetail(a.teacherToken(), paperId).get("items").get(0).get("attempts").isNull()).isTrue();
    }

    @Test
    @DisplayName("학생 목록 요약: 학생마다 받은 활동 수와 가장 최근 회차의 도장 줄, 회차가 없으면 latestSession 은 null")
    void 학생_목록_요약() throws Exception {
        TwoStudents t = twoStudents();
        long item0 = itemIdAt(t.session(), 0);
        putSupportLevel(t.teacher(), t.sessionId(), item0, "MODELED").andExpect(status().isOk());

        JsonNode rows = json(getWithToken("/api/teacher/classrooms/" + t.classroomId() + "/student-records",
                t.teacher()).andExpect(status().isOk()));
        assertThat(rows).hasSize(2);
        JsonNode solver = rows.get(0).get("id").asLong() == t.solverId() ? rows.get(0) : rows.get(1);
        JsonNode idle = rows.get(0).get("id").asLong() == t.idleId() ? rows.get(0) : rows.get(1);
        assertThat(solver.get("assignmentCount").asInt()).isEqualTo(1);
        JsonNode latest = solver.get("latestSession");
        assertThat(latest.get("sessionId").asLong()).isEqualTo(t.sessionId());
        assertThat(latest.get("itemSet").get("unitLabel").asString()).isEqualTo("가");
        assertThat(latest.get("items")).hasSize(7);
        assertThat(latest.get("items").get(0).get("label").asString()).isEqualTo("가1");
        assertThat(latest.get("items").get(0).get("supportLevel").asString()).isEqualTo("MODELED");
        assertThat(latest.get("items").get(0).get("hintOpened").asBoolean()).isFalse();
        assertThat(idle.get("assignmentCount").asInt()).isZero();
        assertThat(idle.get("latestSession").isNull()).isTrue();
    }

    @Test
    @DisplayName("학생의 회차 목록은 회차마다 문항 순서대로의 도장 줄을 주고, 종이 회차의 hintOpened 는 null")
    void 회차_목록_도장_줄() throws Exception {
        Assigned a = assignOnly("mult-가");
        JsonNode paper = newPaperSession(a.teacherToken(), a.assignmentId());
        long paperId = paper.get("sessionId").asLong();
        long item0 = itemIdOfRow(paper, 0);
        int answer = answersOf(item0).get(0);
        putPaperAnswer(a.teacherToken(), paperId, item0, answer + 1).andExpect(status().isOk());

        JsonNode list = json(getWithToken("/api/teacher/students/" + a.studentId() + "/sessions", a.teacherToken())
                .andExpect(status().isOk()));
        JsonNode items = list.get(0).get("items");
        assertThat(items).hasSize(7);
        assertThat(items.get(0).get("seq").asInt()).isLessThan(items.get(1).get("seq").asInt());
        assertThat(items.get(0).get("status").asString()).isEqualTo("INCORRECT");
        assertThat(items.get(0).get("hintOpened").isNull()).isTrue();
        assertThat(list.get(0).get("itemSet").get("code").asString()).isEqualTo("mult-가");
        // 기존 필드는 그대로
        assertThat(list.get(0).get("itemCount").asInt()).isEqualTo(7);
    }

    @Test
    @DisplayName("묶음 안의 문항: 승인된 묶음은 문항 순서대로 글·그림·빈칸 정답을 주고, 없는 묶음은 404")
    void 묶음_문항() throws Exception {
        String teacher = teacherToken();
        JsonNode items = json(getWithToken("/api/teacher/item-sets/" + itemSetId("mult-가") + "/items", teacher)
                .andExpect(status().isOk()));
        assertThat(items).hasSize(7);
        JsonNode first = items.get(0);
        assertThat(first.get("label").asString()).isEqualTo("가1");
        assertThat(first.get("text").asString()).isNotBlank();
        assertThat(first.get("picture").get("obj").asString()).isNotBlank();
        long itemId = first.get("itemId").asLong();
        assertThat(first.get("blanks").get(0).get("answer").asInt()).isEqualTo(answersOf(itemId).get(0));
        getWithToken("/api/teacher/item-sets/999999/items", teacher).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("이번에 더한 교사용 값(낸 답 순서, 마지막 답 이후 시간 등)은 학생용 응답 어디에도 없다")
    void 학생_응답에_없다() throws Exception {
        TwoStudents t = twoStudents();
        long item0 = itemIdAt(t.session(), 0);
        JsonNode submitted = json(submit(t.studentToken(), t.sessionId(), item0, 0, wrongValueOf(item0, 0), 0,
                newRequestId()).andExpect(status().isOk()));
        JsonNode resumed = json(postJson("/api/student/assignments/" + t.assignmentId() + "/sessions",
                t.studentToken(), null).andExpect(status().isOk()));
        JsonNode mine = json(getWithToken("/api/student/assignments", t.studentToken()).andExpect(status().isOk()));
        for (String key : List.of("attempts", "submittedAt", "idleSeconds", "hintOpenOnCurrentItem", "webSession",
                "paperSession", "currentItemId", "lastAnsweredAt", "latestSession", "supportLevel", "answer")) {
            assertThat(findKeys(submitted, key)).as("답 제출 응답의 " + key).isEmpty();
            assertThat(findKeys(resumed, key)).as("이어 하기 응답의 " + key).isEmpty();
            assertThat(findKeys(mine, key)).as("내 활동 응답의 " + key).isEmpty();
        }
    }
}
