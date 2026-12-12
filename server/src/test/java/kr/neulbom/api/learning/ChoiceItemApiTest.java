package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import kr.neulbom.api.pipeline.PipelineDtos.ApproveRunRequest;
import kr.neulbom.api.pipeline.PipelineDtos.VerifyCandidateRequest;
import kr.neulbom.api.pipeline.PipelineModels.ContentType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * 선택형(생활·안전) 문항 API 통합 테스트: 승인·배정 → 학생이 틀린 보기를 고른 뒤 맞힘 → 교사 회차 상세·요약에 보기 문장,
 * 종이 선택형(보기 번호 1부터) 저장·채점·범위 오류, 묶음 목록의 학급 거르기. 실제 MySQL(테스트 DB)을 쓰고, 만든 안전 묶음은 끝나면 지웁니다.
 */
class ChoiceItemApiTest extends TeacherRecordTestSupport {

    private static final String TABLE = "탁자 아래로 들어가 머리를 보호한다"; // 정답(보기 번호 0)
    private static final String WINDOW = "창문 가까이 서서 구경한다";          // 보기 번호 1
    private static final String ELEVATOR = "엘리베이터를 타고 내려간다";      // 보기 번호 2

    private final List<String> createdSetCodes = new ArrayList<>();
    private final List<Long> createdRunIds = new ArrayList<>();
    private boolean sharedSetExistedBefore;

    @BeforeEach
    void rememberSharedSet() {
        sharedSetExistedBefore = Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT COUNT(*) > 0 FROM item_sets WHERE code = 'safety-life'", Boolean.class));
    }

    @AfterEach
    void cleanUp() {
        for (String code : createdSetCodes) {
            if ("safety-life".equals(code) && sharedSetExistedBefore) {
                continue; // 이 테스트가 만든 묶음이 아니면 지우지 않습니다.
            }
            for (Long setId : jdbc.queryForList("SELECT id FROM item_sets WHERE code = ?", Long.class, code)) {
                jdbc.update("""
                        DELETE p FROM paper_answers p JOIN item_results r ON p.item_result_id = r.id
                        JOIN attempt_sessions a ON r.session_id = a.id WHERE a.item_set_id = ?
                        """, setId);
                jdbc.update("""
                        DELETE s FROM submissions s JOIN item_results r ON s.item_result_id = r.id
                        JOIN attempt_sessions a ON r.session_id = a.id WHERE a.item_set_id = ?
                        """, setId);
                jdbc.update("""
                        DELETE r FROM item_results r JOIN attempt_sessions a ON r.session_id = a.id
                        WHERE a.item_set_id = ?
                        """, setId);
                jdbc.update("DELETE FROM attempt_sessions WHERE item_set_id = ?", setId);
                jdbc.update("DELETE FROM assignments WHERE item_set_id = ?", setId);
                jdbc.update("UPDATE verification_runs SET approved_item_id = NULL "
                        + "WHERE approved_item_id IN (SELECT id FROM items WHERE item_set_id = ?)", setId);
                jdbc.update("DELETE FROM items WHERE item_set_id = ?", setId);
                jdbc.update("DELETE FROM item_sets WHERE id = ?", setId);
            }
        }
        Integer remaining = jdbc.queryForObject(
                "SELECT COUNT(*) FROM item_sets s JOIN units u ON s.unit_id = u.id WHERE u.label = '안'", Integer.class);
        if (remaining != null && remaining == 0) {
            jdbc.update("DELETE FROM units WHERE label = '안'");
        }
        for (Long runId : createdRunIds) {
            jdbc.update("DELETE FROM verification_runs WHERE id = ?", runId);
        }
        createdSetCodes.clear();
        createdRunIds.clear();
    }

    /** 검증을 통과한 안전 문항(정답 = 탁자, 보기 3개)을 만들어 승인합니다. 응답(묶음·문항 번호)을 돌려줍니다. */
    private JsonNode approveQuakeItem(String teacher, Long classroomId) throws Exception {
        VerifyCandidateRequest candidate = new VerifyCandidateRequest(ContentType.SAFETY_ITEM, "SAFE-QUAKE-01",
                "지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요?", List.of(TABLE, WINDOW, ELEVATOR), 0,
                "table_wood", null, null, null, null, "지진 시 탁자 아래로 들어가 머리를 보호해야 합니다.");
        JsonNode run = json(postJson("/api/teacher/pipeline/verify", teacher, candidate).andExpect(status().isOk()));
        long runId = run.get("id").asLong();
        createdRunIds.add(runId);
        assertThat(run.get("approvalState").asString()).isEqualTo("PENDING_TEACHER_APPROVAL");
        JsonNode approved = json(postJson("/api/teacher/pipeline/runs/" + runId + "/approve", teacher,
                new ApproveRunRequest(null, classroomId)).andExpect(status().isOk()));
        createdSetCodes.add(approved.get("itemSetCode").asString());
        return approved;
    }

    private static List<String> texts(JsonNode array) {
        List<String> list = new ArrayList<>();
        array.forEach(n -> list.add(n.asString()));
        return list;
    }

    private static List<String> summaryTexts(JsonNode summary) {
        return summary.get("sentences").valueStream().map(s -> s.get("text").asString()).toList();
    }

    // ---------- 태블릿 ----------

    @Test
    @DisplayName("안전 문항 승인·배정 → 학생이 틀린 보기를 고른 뒤 맞힘 → 교사 회차 상세에 보기 문장, 요약 문장에 보기 문장(번호 아님)")
    void 태블릿_선택형_회차_상세와_요약() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        JsonNode approved = approveQuakeItem(teacher, classroom.get("id").asLong());
        assertThat(approved.get("itemSetCode").asString()).isEqualTo("safety-c" + classroom.get("id").asLong());
        long itemSetId = approved.get("itemSetId").asLong();
        long itemId = approved.get("itemId").asLong();

        long studentId = addStudent(teacher, classroom.get("id").asLong(), null);
        long assignmentId = assign(teacher, itemSetId, studentId);
        String student = loginStudent(classroom.get("joinCode").asString(), studentId, null);
        JsonNode session = json(postJson("/api/student/assignments/" + assignmentId + "/sessions", student, null)
                .andExpect(status().isOk()));
        long sessionId = session.get("sessionId").asLong();

        // 학생용 응답: 보기 문장은 있지만 정답 표시는 없다
        assertThat(findKeys(session, "answer")).isEmpty();
        assertThat(findKeys(session, "optionLabel")).isEmpty();
        JsonNode studentBlank = session.get("items").get(0).get("blanks").get(0);
        assertThat(studentBlank.properties().stream().map(java.util.Map.Entry::getKey).toList())
                .containsExactlyInAnyOrder("seq", "slot", "options", "optionLabels");
        assertThat(texts(studentBlank.get("optionLabels"))).containsExactly(TABLE, WINDOW, ELEVATOR);

        // 2번째 보기(1) → 2번째 보기(1) 다시 → 3번째 보기(2) → 정답(0)
        JsonNode w1 = json(submit(student, sessionId, itemId, 0, 1, 0, newRequestId()).andExpect(status().isOk()));
        json(submit(student, sessionId, itemId, 0, 1, 0, newRequestId()).andExpect(status().isOk()));
        json(submit(student, sessionId, itemId, 0, 2, 0, newRequestId()).andExpect(status().isOk()));
        JsonNode right = json(submit(student, sessionId, itemId, 0, 0, 0, newRequestId()).andExpect(status().isOk()));
        assertThat(findKeys(w1, "answer")).isEmpty();
        assertThat(findKeys(w1, "optionLabel")).isEmpty();
        assertThat(right.get("correct").asBoolean()).isTrue();
        postJson("/api/student/sessions/" + sessionId + "/complete", student, new CompleteBody("ALONE"))
                .andExpect(status().isOk());

        // 교사 회차 상세
        JsonNode detail = sessionDetail(teacher, sessionId);
        JsonNode row = detail.get("items").get(0);
        assertThat(row.get("factId").asString()).isEqualTo("SAFE-QUAKE-01");
        assertThat(row.get("role").isNull()).isFalse();
        JsonNode blank = row.get("blanks").get(0);
        assertThat(blank.get("slot").asString()).isEqualTo("c");
        assertThat(blank.get("answer").asInt()).isZero();
        assertThat(texts(blank.get("optionLabels"))).containsExactly(TABLE, WINDOW, ELEVATOR);

        JsonNode attempts = row.get("attempts");
        assertThat(attempts).hasSize(4);
        assertThat(attempts.valueStream().map(a -> a.get("value").asInt()).toList()).containsExactly(1, 1, 2, 0);
        assertThat(attempts.valueStream().map(a -> a.get("optionLabel").asString()).toList())
                .containsExactly(WINDOW, WINDOW, ELEVATOR, TABLE);
        JsonNode wrongChoices = row.get("wrongChoices");
        assertThat(wrongChoices.valueStream().map(c -> c.get("optionLabel").asString()).toList())
                .containsExactly(WINDOW, WINDOW, ELEVATOR);
        assertThat(row.get("paperAnswers").isNull()).isTrue();

        // 요약: 보기 문장이 들어 있고, 번호만 있는 어색한 문장은 없다. 같은 보기를 두 번 골랐어도 한 문장.
        JsonNode summary = json(getWithToken("/api/teacher/sessions/" + sessionId + "/summary", teacher)
                .andExpect(status().isOk()));
        List<String> sentences = summaryTexts(summary);
        assertThat(sentences).contains(
                "안1에서 2번째 보기 \"" + WINDOW + "\"를 골랐습니다.",
                "안1에서 3번째 보기 \"" + ELEVATOR + "\"를 골랐습니다.");
        assertThat(sentences.stream().filter(t -> t.contains("2번째 보기")).count()).isEqualTo(1);
        assertThat(sentences).noneMatch(t -> t.contains("규칙으로 설명되지 않는"));
        assertThat(sentences).noneMatch(t -> t.contains("고른 1") || t.contains("고른 2") || t.contains("고른 0"));

        // 교사용 묶음 문항 목록
        JsonNode items = json(getWithToken("/api/teacher/item-sets/" + itemSetId + "/items", teacher)
                .andExpect(status().isOk()));
        JsonNode view = items.get(0);
        assertThat(view.get("factId").asString()).isEqualTo("SAFE-QUAKE-01");
        JsonNode viewBlank = view.get("blanks").get(0);
        assertThat(viewBlank.get("answer").asInt()).isZero();
        assertThat(viewBlank.get("options").valueStream().map(JsonNode::asInt).toList()).containsExactly(0, 1, 2);
        assertThat(texts(viewBlank.get("optionLabels"))).containsExactly(TABLE, WINDOW, ELEVATOR);
    }

    @Test
    @DisplayName("수학 문항의 교사용 응답은 optionLabels·factId·role·optionLabel 이 null 이다(수학 동작 그대로)")
    void 수학_문항_응답에는_선택형_값이_없다() throws Exception {
        Ready ready = readyStudentSession("mult-가");
        long itemId = itemIdAt(ready.session(), 0);
        int wrong = wrongValueOf(itemId, 0);
        submit(ready.studentToken(), ready.sessionId(), itemId, 0, wrong, 0, newRequestId()).andExpect(status().isOk());

        JsonNode row = sessionDetail(ready.teacherToken(), ready.sessionId()).get("items").get(0);
        assertThat(row.get("factId").isNull()).isTrue();
        assertThat(row.get("role").isNull()).isTrue();
        assertThat(row.get("blanks").get(0).get("optionLabels").isNull()).isTrue();
        assertThat(row.get("attempts").get(0).get("optionLabel").isNull()).isTrue();
        assertThat(row.get("wrongChoices").get(0).get("optionLabel").isNull()).isTrue();
        JsonNode summary = json(getWithToken("/api/teacher/sessions/" + ready.sessionId() + "/summary",
                ready.teacherToken()).andExpect(status().isOk()));
        assertThat(summaryTexts(summary)).anyMatch(t -> t.startsWith("가1에서 고른 "));
        assertThat(summaryTexts(summary)).noneMatch(t -> t.contains("번째 보기"));

        JsonNode items = json(getWithToken("/api/teacher/item-sets/" + itemSetId("mult-가") + "/items",
                ready.teacherToken()).andExpect(status().isOk()));
        assertThat(items.get(0).get("factId").isNull()).isTrue();
        assertThat(items.get(0).get("blanks").get(0).get("optionLabels").isNull()).isTrue();
        assertThat(items.get(0).get("blanks").get(0).get("options").isArray()).isTrue();
    }

    // ---------- 종이 ----------

    @Test
    @DisplayName("종이 선택형: 보기 번호(1부터)로 저장·채점되고 optionLabel·요약 문장이 같은 번호로 나온다")
    void 종이_선택형_저장_채점_요약() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        JsonNode approved = approveQuakeItem(teacher, classroom.get("id").asLong());
        long studentId = addStudent(teacher, classroom.get("id").asLong(), null);
        long assignmentId = assign(teacher, approved.get("itemSetId").asLong(), studentId);
        JsonNode created = newPaperSession(teacher, assignmentId);
        long sessionId = created.get("sessionId").asLong();
        long itemId = approved.get("itemId").asLong();

        // 2 = 2번째 보기(창문, 틀림)
        JsonNode wrong = json(putPaperAnswer(teacher, sessionId, itemId, 2).andExpect(status().isOk()));
        assertThat(wrong.get("status").asString()).isEqualTo("INCORRECT");
        JsonNode paperRow = wrong.get("paperAnswers").get(0);
        assertThat(paperRow.get("writtenValue").asInt()).isEqualTo(2);
        assertThat(paperRow.get("correct").asBoolean()).isFalse();
        assertThat(paperRow.get("optionLabel").asString()).isEqualTo(WINDOW);
        assertThat(wrong.get("blanks").get(0).get("answer").asInt()).isZero(); // 정답은 0부터 번호 그대로

        // 3 = 3번째 보기(엘리베이터, 틀림)
        JsonNode wrong3 = json(putPaperAnswer(teacher, sessionId, itemId, 3).andExpect(status().isOk()));
        assertThat(wrong3.get("paperAnswers").get(0).get("optionLabel").asString()).isEqualTo(ELEVATOR);
        JsonNode summary = json(getWithToken("/api/teacher/sessions/" + sessionId + "/summary", teacher)
                .andExpect(status().isOk()));
        assertThat(summaryTexts(summary)).contains("안1에 3번째 보기 \"" + ELEVATOR + "\"를 적었습니다.");
        assertThat(summaryTexts(summary)).noneMatch(t -> t.contains("규칙으로 설명되지 않는"));
        assertThat(summaryTexts(summary)).noneMatch(t -> t.contains("고른") || t.contains("적은 2") || t.contains("적은 3"));

        // 1 = 1번째 보기(정답)
        JsonNode right = json(putPaperAnswer(teacher, sessionId, itemId, 1).andExpect(status().isOk()));
        assertThat(right.get("status").asString()).isEqualTo("CORRECT");
        JsonNode rightRow = right.get("paperAnswers").get(0);
        assertThat(rightRow.get("correct").asBoolean()).isTrue();
        assertThat(rightRow.get("optionLabel").asString()).isEqualTo(TABLE);

        // 적지 않음(null)도 저장된다
        JsonNode blankRow = json(putPaperAnswer(teacher, sessionId, itemId, (Integer) null).andExpect(status().isOk()));
        assertThat(blankRow.get("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(blankRow.get("paperAnswers").get(0).get("optionLabel").isNull()).isTrue();
    }

    @Test
    @DisplayName("종이 선택형: 보기 범위(1~보기 수) 밖의 번호는 400 과 고칠 방법이 적힌 한국어 메시지, 저장된 값은 바뀌지 않는다")
    void 종이_선택형_범위_오류() throws Exception {
        String teacher = teacherToken();
        JsonNode classroom = createClassroom(teacher);
        JsonNode approved = approveQuakeItem(teacher, classroom.get("id").asLong());
        long studentId = addStudent(teacher, classroom.get("id").asLong(), null);
        long assignmentId = assign(teacher, approved.get("itemSetId").asLong(), studentId);
        long sessionId = newPaperSession(teacher, assignmentId).get("sessionId").asLong();
        long itemId = approved.get("itemId").asLong();

        putPaperAnswer(teacher, sessionId, itemId, 2).andExpect(status().isOk());

        for (int outOfRange : new int[] {0, 4, 9999}) {
            putPaperAnswer(teacher, sessionId, itemId, outOfRange)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("PAPER_OPTION_OUT_OF_RANGE"))
                    .andExpect(jsonPath("$.detail").value(
                            "안1에 적은 " + KoreanText.topic(String.valueOf(outOfRange)) + " 보기 번호가 아닙니다. 보기 번호는 1부터 3까지입니다. 종이에 적힌 번호를 확인해 다시 입력해 주세요."));
        }
        // 음수는 입력 검증(기존 규칙)에서 400
        putPaperAnswer(teacher, sessionId, itemId, -1).andExpect(status().isBadRequest());

        // 앞서 저장한 2 가 그대로
        JsonNode row = sessionDetail(teacher, sessionId).get("items").get(0);
        assertThat(row.get("paperAnswers").get(0).get("writtenValue").asInt()).isEqualTo(2);
        assertThat(paperAnswerRows(sessionId, itemId)).isEqualTo(1);
    }

    @Test
    @DisplayName("수학 종이 문항은 그대로: 0 도 적은 값 그대로 채점하고 보기 범위 오류를 내지 않는다")
    void 수학_종이_채점은_그대로() throws Exception {
        Assigned a = assignOnly("mult-가");
        JsonNode created = newPaperSession(a.teacherToken(), a.assignmentId());
        long sessionId = created.get("sessionId").asLong();
        long itemId = itemIdOfRow(created, 0);
        int answer = answersOf(itemId).get(0);

        JsonNode right = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, answer).andExpect(status().isOk()));
        assertThat(right.get("status").asString()).isEqualTo("CORRECT");
        assertThat(right.get("paperAnswers").get(0).get("optionLabel").isNull()).isTrue();
        JsonNode wrong = json(putPaperAnswer(a.teacherToken(), sessionId, itemId, answer + 1000)
                .andExpect(status().isOk()));
        assertThat(wrong.get("status").asString()).isEqualTo("INCORRECT");
    }

    // ---------- 묶음 목록 거르기 ----------

    @Test
    @DisplayName("GET /item-sets?classroomId: 수학 묶음 + 그 학급의 safety-c<id> + 공용 safety-life 만, 다른 학급 안전 묶음은 빠진다")
    void 묶음_목록_학급_거르기() throws Exception {
        String teacher = teacherToken();
        JsonNode classA = createClassroom(teacher);
        JsonNode classB = createClassroom(teacher);
        long idA = classA.get("id").asLong();
        long idB = classB.get("id").asLong();
        approveQuakeItem(teacher, idA);   // safety-c<A>
        approveQuakeItem(teacher, idB);   // safety-c<B>
        approveQuakeItem(teacher, null);  // safety-life (공용)

        Set<String> all = codes(getWithToken("/api/teacher/item-sets", teacher));
        assertThat(all).contains("safety-c" + idA, "safety-c" + idB, "safety-life", "mult-가");

        Set<String> forA = codes(getWithToken("/api/teacher/item-sets?classroomId=" + idA, teacher));
        assertThat(forA).contains("mult-가", "safety-c" + idA, "safety-life");
        assertThat(forA).doesNotContain("safety-c" + idB);
        assertThat(forA).noneMatch(c -> c.startsWith("safety-c") && !c.equals("safety-c" + idA));

        Set<String> forB = codes(getWithToken("/api/teacher/item-sets?classroomId=" + idB, teacher));
        assertThat(forB).contains("mult-가", "safety-c" + idB, "safety-life");
        assertThat(forB).doesNotContain("safety-c" + idA);

        // 수학 묶음 개수는 걸러도 그대로(전체에서 안전 묶음만 뺀 것과 같다)
        Set<String> allMath = new HashSet<>(all);
        allMath.removeIf(c -> c.startsWith("safety-"));
        Set<String> forAMath = new HashSet<>(forA);
        forAMath.removeIf(c -> c.startsWith("safety-"));
        assertThat(forAMath).isEqualTo(allMath);
    }

    @Test
    @DisplayName("다른 교사의 학급이나 없는 학급으로 거르면 기존 학급 접근 규칙과 같은 404")
    void 묶음_목록_남의_학급은_404() throws Exception {
        String teacher = teacherToken();
        long classroomId = createClassroom(teacher).get("id").asLong();
        String other = newOtherTeacherToken();

        getWithToken("/api/teacher/item-sets?classroomId=" + classroomId, other)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        getWithToken("/api/teacher/item-sets?classroomId=999999999", teacher)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        getWithToken("/api/teacher/item-sets?classroomId=" + classroomId, teacher).andExpect(status().isOk());
    }

    private Set<String> codes(org.springframework.test.web.servlet.ResultActions actions) throws Exception {
        JsonNode list = json(actions.andExpect(status().isOk()));
        Set<String> codes = new HashSet<>();
        list.forEach(n -> codes.add(n.get("code").asString()));
        return codes;
    }

    record CompleteBody(String selfReport) {
    }
}
