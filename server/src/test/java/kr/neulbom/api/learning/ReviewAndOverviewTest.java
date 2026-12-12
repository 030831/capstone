package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import kr.neulbom.api.common.ClockConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.convention.TestBean;
import tools.jackson.databind.JsonNode;

/**
 * 복습 안내와 학급의 "살펴볼 것". 서버의 시계(Clock 빈)를 테스트용 시계로 바꿔 끼워 지금 시각을 고정합니다.
 * (이 클래스만 시계가 다르므로 스프링이 테스트용 서버를 따로 하나 더 띄웁니다.)
 */
class ReviewAndOverviewTest extends CriterionTestSupport {

    /** 정해 둔 시각을 돌려주는 시계. 정하지 않았으면(null) 실제 지금 시각. */
    static final class FixedClock extends Clock {
        private volatile Instant fixed;

        void set(Instant instant) {
            this.fixed = instant;
        }

        @Override
        public ZoneId getZone() {
            return ClockConfig.SEOUL;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            Instant f = fixed;
            return f != null ? f : Instant.now();
        }
    }

    static final FixedClock TEST_CLOCK = new FixedClock();

    /** 서버의 Clock 빈을 TEST_CLOCK 으로 바꿉니다(아래 같은 이름의 static 메서드가 값을 줌). */
    @TestBean
    Clock clock;

    static Clock clock() {
        return TEST_CLOCK;
    }

    @AfterEach
    void resetClock() {
        TEST_CLOCK.set(null);
    }

    /** 회차의 시각은 서버 응답(교사용 회차 결과)에서 읽습니다(DB 의 DATETIME 은 한국 시간이라 시간대 변환을 피함). */
    private Instant sessionTime(String token, long sessionId, String field) throws Exception {
        return Instant.parse(sessionDetail(token, sessionId).get(field).asString());
    }

    private JsonNode overview(String token, long classroomId) throws Exception {
        return json(getWithToken("/api/teacher/classrooms/" + classroomId + "/overview", token).andExpect(status().isOk()));
    }

    private static List<String> kinds(JsonNode overview) {
        return overview.get("items").valueStream().map(i -> i.get("kind").asString()).toList();
    }

    private long classroomOf(long studentId) {
        return jdbc.queryForObject("SELECT classroom_id FROM students WHERE id = ?", Long.class, studentId);
    }

    @Test
    @DisplayName("복습(간격 7일): 마친 회차 없음 → daysSince null·due false, 6일 지남 → due=false, 8일 지남 → due=true")
    void 복습_간격() throws Exception {
        Assigned a = assignOnly("mult-가");
        String t = a.teacherToken();
        JsonNode none = json(putCriterion(t, a.assignmentId(), "CORRECT", 1, 1, 7).andExpect(status().isOk()));
        assertThat(none.get("review").get("intervalDays").asInt()).isEqualTo(7);
        assertThat(none.get("review").get("lastCompletedAt").isNull()).isTrue();
        assertThat(none.get("review").get("daysSince").isNull()).isTrue();
        assertThat(none.get("review").get("due").asBoolean()).isFalse();

        long sessionId = paperSession(t, a.assignmentId(), 1, 0, true);
        Instant done = sessionTime(t, sessionId, "completedAt");

        TEST_CLOCK.set(done.plus(Duration.ofDays(6)));
        JsonNode six = studentAssignments(t, a.studentId()).get(0).get("review");
        assertThat(six.get("daysSince").asInt()).isEqualTo(6);
        assertThat(six.get("due").asBoolean()).isFalse();

        TEST_CLOCK.set(done.plus(Duration.ofDays(8)));
        JsonNode eight = studentAssignments(t, a.studentId()).get(0).get("review");
        assertThat(eight.get("daysSince").asInt()).isEqualTo(8);
        assertThat(eight.get("due").asBoolean()).isTrue();
        assertThat(Instant.parse(eight.get("lastCompletedAt").asString())).isEqualTo(done);
    }

    @Test
    @DisplayName("살펴볼 것: 기준에 닿음·복습 간격 지남·도움 여부 기록 없는 회차·마치지 않은 오래된 종이 회차가 조건에 맞게, 종류 순으로 나온다")
    void 살펴볼_것_네_종류() throws Exception {
        // 학생 1: 기준(맞힌 1문항 이상, 1번) + 복습 7일, 마친 종이 회차(가1 맞힘·혼자 풂 기록)
        Assigned a = assignOnly("mult-가");
        String t = a.teacherToken();
        long classroomId = classroomOf(a.studentId());
        putCriterion(t, a.assignmentId(), "CORRECT", 1, 1, 7).andExpect(status().isOk());
        long metSession = paperSession(t, a.assignmentId(), 1, 1, true);
        // 같은 학급의 학생 2: 관찰 기록 없이 마친 종이 회차 + 마치지 않은 종이 회차
        long student2 = addStudent(t, classroomId, null);
        long assignment2 = assign(t, itemSetId("mult-가"), student2);
        long noObservation = paperSession(t, assignment2, 2, 0, true);
        long unfinished = paperSession(t, assignment2, 0, 0, false);

        // 지금: 기준에 닿음 + 기록 없는 회차만(복습 간격은 아직, 종이 회차는 만든 지 하루가 안 됨)
        JsonNode now = overview(t, classroomId);
        assertThat(kinds(now)).containsExactly("CRITERION_MET", "OBSERVATION_MISSING");
        JsonNode met = now.get("items").get(0);
        assertThat(met.get("studentId").asLong()).isEqualTo(a.studentId());
        assertThat(met.get("assignmentId").asLong()).isEqualTo(a.assignmentId());
        assertThat(met.get("sessionId").asLong()).isEqualTo(metSession);
        assertThat(met.get("text").asString()).isEqualTo("최근 회차가 1문항으로 선생님이 정한 기준에 닿았습니다.");
        assertThat(met.get("itemSet").get("code").asString()).isEqualTo("mult-가");
        JsonNode missing = now.get("items").get(1);
        assertThat(missing.get("studentId").asLong()).isEqualTo(student2);
        assertThat(missing.get("sessionId").asLong()).isEqualTo(noObservation);
        assertThat(missing.get("text").asString()).isEqualTo("도움 여부가 기록되지 않은 회차입니다.");

        // 마치지 않은 종이 회차를 만든 때로부터 9일 뒤: 복습 간격(7일)이 지났고, 종이 회차는 만든 지 하루가 넘음
        TEST_CLOCK.set(sessionTime(t, unfinished, "startedAt").plus(Duration.ofDays(9)));
        JsonNode later = overview(t, classroomId);
        assertThat(kinds(later)).containsExactly("CRITERION_MET", "REVIEW_DUE", "OBSERVATION_MISSING",
                "PAPER_NOT_FINISHED");
        JsonNode review = later.get("items").get(1);
        assertThat(review.get("text").asString()).isEqualTo("마지막으로 마친 지 9일 지났습니다(선생님이 정한 간격 7일).");
        assertThat(review.get("assignmentId").asLong()).isEqualTo(a.assignmentId());
        JsonNode paper = later.get("items").get(3);
        assertThat(paper.get("sessionId").asLong()).isEqualTo(unfinished);
        assertThat(paper.get("studentAlias").asString()).isNotBlank();
        assertThat(paper.get("text").asString()).isEqualTo("만든 지 9일 지났지만 마치지 않은 종이 회차입니다.");
        for (JsonNode item : later.get("items")) {
            assertThat(item.get("text").asString()).doesNotContain("숙달", "통과", "미달", "%");
        }
    }

    @Test
    @DisplayName("살펴볼 것: 아무것도 없으면 빈 목록, 다른 교사의 학급은 404, 학생 토큰은 403")
    void 살펴볼_것_빈_목록과_접근_제한() throws Exception {
        Ready r = readyStudentSession("mult-가"); // 태블릿 회차 진행 중(마치지 않음) → 살펴볼 것 없음
        long classroomId = classroomOf(r.studentId());
        JsonNode empty = overview(r.teacherToken(), classroomId);
        assertThat(empty.get("classroomId").asLong()).isEqualTo(classroomId);
        assertThat(empty.get("items").size()).isZero();

        getWithToken("/api/teacher/classrooms/" + classroomId + "/overview", newOtherTeacherToken())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CLASSROOM_NOT_FOUND"));
        getWithToken("/api/teacher/classrooms/" + classroomId + "/overview", r.studentToken())
                .andExpect(status().isForbidden());
    }
}
