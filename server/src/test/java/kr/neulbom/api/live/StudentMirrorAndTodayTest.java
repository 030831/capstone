package kr.neulbom.api.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 학생 미러링(GET /api/teacher/students/{id}/live)과 오늘 요약(today-summary). */
class StudentMirrorAndTodayTest extends LiveTestSupport {

    private final List<Long> createdRunIds = new ArrayList<>();

    @AfterEach
    void cleanRuns() {
        for (Long id : createdRunIds) {
            jdbc.update("DELETE FROM verification_runs WHERE id = ?", id);
        }
        createdRunIds.clear();
    }

    private JsonNode mirror(Room room, long studentId) throws Exception {
        return json(getWithToken("/api/teacher/students/" + studentId + "/live", room.token()).andExpect(status().isOk()));
    }

    private List<Integer> wrongValues(long itemId, int blank) {
        return jdbc.queryForList("""
                SELECT o.value FROM item_blank_options o JOIN item_blanks b ON o.blank_id = b.id
                WHERE b.item_id = ? AND b.seq = ? AND o.value <> b.answer ORDER BY o.seq
                """, Integer.class, itemId, blank);
    }

    // ---------- 미러링 ----------

    @Test
    @DisplayName("진행 중 회차가 없으면 session·paperSession 이 null 이고 학생 정보·학급·시각이 온다")
    void 회차_없음() throws Exception {
        Room room = newRoom();
        long studentId = addStudent(room.token(), room.classroomId(), null);
        JsonNode m = mirror(room, studentId);
        assertThat(m.get("studentId").asLong()).isEqualTo(studentId);
        assertThat(m.get("avatar").asString()).isEqualTo("rabbit");
        assertThat(m.get("active").asBoolean()).isTrue();
        assertThat(m.get("classroomId").asLong()).isEqualTo(room.classroomId());
        assertThat(m.get("at").asString()).contains("T");
        assertThat(m.get("session").isNull()).isTrue();
        assertThat(m.get("paperSession").isNull()).isTrue();
    }

    @Test
    @DisplayName("미러링 promptStage 3단계: none(안 틀림) → narrow(틀려서 보기가 줄어듦) → highlight_last(남은 보기 1개), 맞히면 다음 문항 none")
    void promptStage_세_단계() throws Exception {
        Room room = newRoom();
        Play p = startPlay(room, "mult-가");
        long item0 = p.itemId(0);
        List<Integer> wrong = wrongValues(item0, 0);
        assertThat(wrong.size()).as("이 시험은 오답 보기가 2개 이상인 문항이 필요").isGreaterThanOrEqualTo(2);

        // 1) 아직 안 틀림 → none
        JsonNode m = mirror(room, p.studentId());
        JsonNode s = m.get("session");
        assertThat(s.get("sessionId").asLong()).isEqualTo(p.sessionId());
        assertThat(s.get("assignmentId").asLong()).isEqualTo(p.assignmentId());
        assertThat(s.get("itemSet").get("code").asString()).isEqualTo("mult-가");
        assertThat(s.get("itemCount").asInt()).isEqualTo(p.session().get("items").size());
        assertThat(s.get("currentIndex").asInt()).isZero();
        assertThat(s.get("items").size()).isEqualTo(s.get("itemCount").asInt());
        assertThat(s.get("items").get(0).get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(s.get("items").get(0).get("supportLevel").asString()).isEqualTo("NOT_OBSERVED");
        // seq 는 문항 미리보기·종이 입력 API 와 같은 값(DB 의 seq)입니다.
        assertThat(s.get("items").get(0).get("seq").asInt())
                .isEqualTo(jdbc.queryForObject("SELECT seq FROM items WHERE id = ?", Integer.class, item0));
        assertThat(s.get("items").get(0).get("itemId").asLong()).isEqualTo(item0);
        assertThat(s.get("lastAnsweredAt").isNull()).isTrue();
        assertThat(s.get("idleSeconds").asLong()).isGreaterThanOrEqualTo(0);
        JsonNode cur = s.get("current");
        assertThat(cur.get("itemId").asLong()).isEqualTo(item0);
        assertThat(cur.get("currentBlank").asInt()).isZero();
        assertThat(cur.get("promptStage").asString()).isEqualTo("none");
        assertThat(cur.get("triedByBlank").get("0")).isEmpty();
        assertThat(cur.get("solvedBlanks")).isEmpty();
        assertThat(cur.get("hintOpened").asBoolean()).isFalse();
        assertThat(cur.get("wrongCount").asInt()).isZero();
        assertThat(cur.get("kind").asString()).isNotBlank();
        // 문항 본문·보기·정답은 이 응답에 없다
        assertThat(findKeys(m, "answer")).isEmpty();
        assertThat(findKeys(m, "options")).isEmpty();
        assertThat(findKeys(m, "text")).isEmpty();

        // 2) 한 번 틀림 → narrow(보기가 줄었고 2개 이상 남음)
        submit(p.studentToken(), p.sessionId(), item0, 0, wrong.get(0), 0, newRequestId()).andExpect(status().isOk());
        cur = mirror(room, p.studentId()).get("session").get("current");
        assertThat(cur.get("promptStage").asString()).isEqualTo("narrow");
        assertThat(cur.get("triedByBlank").get("0").valueStream().map(JsonNode::asInt).toList()).containsExactly(wrong.get(0));
        assertThat(cur.get("wrongCount").asInt()).isEqualTo(1);

        // 3) 오답을 모두 소거 → highlight_last, 두 번 이상 틀려 화면 도움말도 열림
        for (int i = 1; i < wrong.size(); i++) {
            submit(p.studentToken(), p.sessionId(), item0, 0, wrong.get(i), 0, newRequestId()).andExpect(status().isOk());
        }
        JsonNode after = mirror(room, p.studentId()).get("session");
        cur = after.get("current");
        assertThat(cur.get("promptStage").asString()).isEqualTo("highlight_last");
        assertThat(cur.get("triedByBlank").get("0").size()).isEqualTo(wrong.size());
        assertThat(cur.get("hintOpened").asBoolean()).isTrue();
        assertThat(cur.get("wrongCount").asInt()).isEqualTo(wrong.size());
        assertThat(after.get("lastAnsweredAt").asString()).contains("T");
        assertThat(after.get("items").get(0).get("hintOpened").asBoolean()).isTrue();
        assertThat(after.get("items").get(0).get("wrongCount").asInt()).isEqualTo(wrong.size());

        // 4) 정답을 맞히면 다음 문항이 지금 풀 문항이고 단계는 none
        int correct = answersOf(item0).get(0);
        submit(p.studentToken(), p.sessionId(), item0, 0, correct, 0, newRequestId()).andExpect(status().isOk());
        JsonNode next = mirror(room, p.studentId()).get("session");
        assertThat(next.get("items").get(0).get("status").asString()).isEqualTo("CORRECT");
        assertThat(next.get("currentIndex").asInt()).isEqualTo(1);
        assertThat(next.get("current").get("itemId").asLong()).isEqualTo(p.itemId(1));
        assertThat(next.get("current").get("promptStage").asString()).isEqualTo("none");
    }

    @Test
    @DisplayName("지금 풀 문항 규칙이 수업 중 화면(/classrooms/{id}/live)의 currentItemId 와 같다 — 마지막에 틀린 문항이 있으면 그 문항")
    void 수업_중_화면과_같은_current() throws Exception {
        Room room = newRoom();
        Play p = startPlay(room, "mult-가");
        long item0 = p.itemId(0);
        long item1 = p.itemId(1);
        // 0번 문항을 맞히고, 1번 문항에서 틀린 뒤 0번이 아닌 1번이 지금 풀 문항
        submit(p.studentToken(), p.sessionId(), item0, 0, answersOf(item0).get(0), 0, newRequestId()).andExpect(status().isOk());
        assertThat(answersOf(item0)).as("이 시험은 빈칸 1개짜리 문항을 가정합니다").hasSize(1);
        submit(p.studentToken(), p.sessionId(), item1, 0, wrongValue(item1), 0, newRequestId()).andExpect(status().isOk());

        JsonNode mirror = mirror(room, p.studentId()).get("session");
        JsonNode live = json(getWithToken("/api/teacher/classrooms/" + room.classroomId() + "/live", room.token())
                .andExpect(status().isOk()));
        JsonNode row = live.get("students").valueStream().filter(n -> n.get("studentId").asLong() == p.studentId())
                .findFirst().orElseThrow();
        assertThat(mirror.get("current").get("itemId").asLong()).isEqualTo(row.get("webSession").get("currentItemId").asLong())
                .isEqualTo(item1);
        assertThat(mirror.get("lastAnsweredAt").asString()).isEqualTo(row.get("webSession").get("lastAnsweredAt").asString());
        assertThat(mirror.get("sessionId").asLong()).isEqualTo(row.get("webSession").get("sessionId").asLong());
    }

    private int wrongValue(long itemId) {
        return wrongValueOf(itemId, 0);
    }

    @Test
    @DisplayName("종이 회차만 진행 중이면 session 은 null 이고 paperSession 이 온다")
    void 종이_회차() throws Exception {
        Room room = newRoom();
        long studentId = addStudent(room.token(), room.classroomId(), null);
        long assignment = assign(room.token(), itemSetId("mult-나"), studentId);
        long paperId = json(postJson("/api/teacher/assignments/" + assignment + "/paper-sessions", room.token(), null)
                .andExpect(status().isCreated())).get("sessionId").asLong();
        JsonNode m = mirror(room, studentId);
        assertThat(m.get("session").isNull()).isTrue();
        assertThat(m.get("paperSession").get("sessionId").asLong()).isEqualTo(paperId);
        assertThat(m.get("paperSession").get("assignmentId").asLong()).isEqualTo(assignment);
        assertThat(m.get("paperSession").get("itemSet").get("code").asString()).isEqualTo("mult-나");
    }

    @Test
    @DisplayName("보관한 학생: /live 는 active=false 와 session=null, 수업 중 화면·오늘 요약에서 빠지고 복원하면 돌아온다")
    void 보관_학생은_제외() throws Exception {
        Room room = newRoom();
        Play p = startPlay(room, "mult-가");
        String url = "/api/teacher/classrooms/" + room.classroomId();
        assertThat(summary(room).get("activeNow").asInt()).isEqualTo(1);
        assertThat(liveStudentIds(room)).contains(p.studentId());

        patchJson("/api/teacher/students/" + p.studentId(), room.token(), Map.of("active", false)).andExpect(status().isOk());
        JsonNode m = mirror(room, p.studentId());
        assertThat(m.get("active").asBoolean()).isFalse();
        assertThat(m.get("session").isNull()).isTrue();
        assertThat(m.get("paperSession").isNull()).isTrue();
        assertThat(liveStudentIds(room)).doesNotContain(p.studentId());
        assertThat(summary(room).get("activeNow").asInt()).isZero();

        patchJson("/api/teacher/students/" + p.studentId(), room.token(), Map.of("active", true)).andExpect(status().isOk());
        assertThat(mirror(room, p.studentId()).get("session").get("sessionId").asLong()).isEqualTo(p.sessionId());
        assertThat(liveStudentIds(room)).contains(p.studentId());
        assertThat(summary(room).get("activeNow").asInt()).isEqualTo(1);
        assertThat(url).isNotBlank();
    }

    private List<Long> liveStudentIds(Room room) throws Exception {
        JsonNode live = json(getWithToken("/api/teacher/classrooms/" + room.classroomId() + "/live", room.token())
                .andExpect(status().isOk()));
        return live.get("students").valueStream().map(n -> n.get("studentId").asLong()).toList();
    }

    // ---------- 오늘 요약 ----------

    private JsonNode summary(Room room) throws Exception {
        return json(getWithToken("/api/teacher/classrooms/" + room.classroomId() + "/today-summary", room.token())
                .andExpect(status().isOk()));
    }

    @Test
    @DisplayName("today-summary: 모양·서울 날짜, activeNow(진행 중 태블릿 학생 수), completedToday(태블릿+종이 완료), 학급별로 따로")
    void 오늘_요약() throws Exception {
        Room room = newRoom();
        Room other = newRoom();
        JsonNode empty = summary(room);
        assertThat(empty.propertyNames()).containsExactlyInAnyOrder("classroomId", "date", "activeNow", "completedToday",
                "pendingApprovals");
        assertThat(empty.get("classroomId").asLong()).isEqualTo(room.classroomId());
        assertThat(empty.get("date").asString())
                .isEqualTo(java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString());
        assertThat(empty.get("activeNow").asInt()).isZero();
        assertThat(empty.get("completedToday").asInt()).isZero();

        Play p1 = startPlay(room, "mult-가");
        Play p2 = startPlay(room, "mult-가");
        startPlay(other, "mult-가");
        assertThat(summary(room).get("activeNow").asInt()).isEqualTo(2);
        assertThat(summary(other).get("activeNow").asInt()).isEqualTo(1);

        // p1 태블릿 회차 완료
        postJson("/api/student/sessions/" + p1.sessionId() + "/complete", p1.studentToken(), null).andExpect(status().isOk());
        JsonNode afterOne = summary(room);
        assertThat(afterOne.get("activeNow").asInt()).isEqualTo(1);
        assertThat(afterOne.get("completedToday").asInt()).isEqualTo(1);

        // 종이 회차 완료도 오늘 완료에 들어간다(진행 중 종이는 activeNow 에 들어가지 않음)
        long paperAssignment = assign(room.token(), itemSetId("mult-나"), p2.studentId());
        long paperId = json(postJson("/api/teacher/assignments/" + paperAssignment + "/paper-sessions", room.token(), null)
                .andExpect(status().isCreated())).get("sessionId").asLong();
        assertThat(summary(room).get("activeNow").asInt()).isEqualTo(1);
        postJson("/api/teacher/sessions/" + paperId + "/complete", room.token(), Map.of()).andExpect(status().isOk());
        assertThat(summary(room).get("completedToday").asInt()).isEqualTo(2);
        assertThat(summary(other).get("completedToday").asInt()).isZero();

        // 어제 끝난 회차는 오늘에 세지 않는다
        jdbc.update("UPDATE attempt_sessions SET completed_at = DATE_SUB(completed_at, INTERVAL 2 DAY) WHERE id = ?", p1.sessionId());
        assertThat(summary(room).get("completedToday").asInt()).isEqualTo(1);
    }

    @Test
    @DisplayName("today-summary 의 pendingApprovals: 내 승인 대기 문항만(다른 교사·공용 샘플 제외), 승인하면 줄어든다")
    void 승인_대기_수() throws Exception {
        Room mine = newRoom();
        Room other = newRoom();
        assertThat(summary(mine).get("pendingApprovals").asInt()).isZero();
        long runId = verifiedRun(mine.token());
        assertThat(summary(mine).get("pendingApprovals").asInt()).isEqualTo(1);
        assertThat(summary(other).get("pendingApprovals").asInt()).isZero();

        // 폐기된 실행(고장 주입이 아니라 일반 폐기)은 세지 않는다
        jdbc.update("UPDATE verification_runs SET final_action = 'DISCARDED' WHERE id = ?", runId);
        assertThat(summary(mine).get("pendingApprovals").asInt()).isZero();
        jdbc.update("UPDATE verification_runs SET final_action = 'PASSED' WHERE id = ?", runId);
        assertThat(summary(mine).get("pendingApprovals").asInt()).isEqualTo(1);
        // 고장 주입 표시가 있는 실행도 세지 않는다
        jdbc.update("UPDATE verification_runs SET fault_type = 'WRONG_ANSWER_INDEX' WHERE id = ?", runId);
        assertThat(summary(mine).get("pendingApprovals").asInt()).isZero();
        jdbc.update("UPDATE verification_runs SET fault_type = NULL WHERE id = ?", runId);

        JsonNode approved = json(postJson("/api/teacher/pipeline/runs/" + runId + "/approve", mine.token(),
                Map.of("classroomId", mine.classroomId())).andExpect(status().isOk()));
        assertThat(approved.get("itemSetCode").asString()).isNotBlank();
        assertThat(summary(mine).get("pendingApprovals").asInt()).isZero();
        cleanApprovalArtifacts(approved);
    }

    private long verifiedRun(String token) throws Exception {
        Map<String, Object> candidate = Map.of(
                "contentType", "SAFETY_ITEM",
                "factId", "SAFE-QUAKE-01",
                "questionText", "지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요?",
                "options", List.of("탁자 아래로 들어가 머리를 보호한다", "창문 가까이 서서 구경한다", "엘리베이터를 타고 내려간다"),
                "answerIndex", 0,
                "imageTag", "table_wood",
                "rationale", "지진 시 탁자 아래로 들어가 머리를 보호해야 합니다.");
        JsonNode run = json(postJson("/api/teacher/pipeline/verify", token, candidate).andExpect(status().isOk()));
        assertThat(run.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        createdRunIds.add(run.get("id").asLong());
        return run.get("id").asLong();
    }

    /** 승인으로 생긴 문항·묶음·배정을 치웁니다(다른 시험이 같은 DB 를 쓰므로). */
    private void cleanApprovalArtifacts(JsonNode approved) {
        long setId = approved.get("itemSetId").asLong();
        jdbc.update("DELETE c FROM assignment_criteria c JOIN assignments a ON c.assignment_id = a.id WHERE a.item_set_id = ?", setId);
        jdbc.update("DELETE FROM assignments WHERE item_set_id = ?", setId);
        jdbc.update("UPDATE verification_runs SET approved_item_id = NULL WHERE approved_item_id IN (SELECT id FROM items WHERE item_set_id = ?)", setId);
        jdbc.update("DELETE FROM items WHERE item_set_id = ?", setId);
        jdbc.update("DELETE FROM item_sets WHERE id = ?", setId);
        Integer left = jdbc.queryForObject(
                "SELECT COUNT(*) FROM item_sets s JOIN units u ON s.unit_id = u.id WHERE u.label = '안'", Integer.class);
        if (left != null && left == 0) {
            jdbc.update("DELETE FROM units WHERE label = '안'");
        }
    }
}
