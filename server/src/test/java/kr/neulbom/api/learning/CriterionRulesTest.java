package kr.neulbom.api.learning;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.learning.CriterionRules.Criterion;
import kr.neulbom.api.learning.CriterionRules.CountedSession;
import kr.neulbom.api.learning.CriterionRules.Evaluation;
import kr.neulbom.api.learning.CriterionRules.SessionCounts;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 교사가 정한 기준 계산(순수 함수) 단위 테스트. DB·스프링 없이 돌아갑니다. */
class CriterionRulesTest {

    private static final Instant T0 = Instant.parse("2026-12-01T01:00:00Z");
    /** 7문항 중 혼자 맞힌 문항 6 이상인 회차가 2번 이어지면. */
    private static final Criterion INDEPENDENT_6_X2 = new Criterion(CriterionBasis.INDEPENDENT_CORRECT, 6, 2, null);

    /** n번째로 마친 회차(맞힌 수, 혼자 맞힌 수). 마친 시각은 n시간 뒤. */
    private static SessionCounts done(long id, int correct, int independentCorrect) {
        return new SessionCounts(id, Medium.WEB, SessionStatus.COMPLETED, T0.plusSeconds(3600 * id), correct,
                independentCorrect);
    }

    private static SessionCounts inProgress(long id, int correct) {
        return new SessionCounts(id, Medium.PAPER, SessionStatus.IN_PROGRESS, null, correct, correct);
    }

    @Test
    @DisplayName("기준이 없으면 NO_CRITERION 이고 마친 회차는 센 값 없이 나온다")
    void 기준_없음() {
        Evaluation e = CriterionRules.evaluate(null, 7, List.of(done(1, 7, 7)));
        assertThat(e.status()).isEqualTo(CriterionStatus.NO_CRITERION);
        assertThat(e.criterionText()).isNull();
        assertThat(e.completedSessions()).singleElement()
                .satisfies(s -> assertThat(s.countedValue()).isNull())
                .satisfies(s -> assertThat(s.meetsMinItems()).isNull());
    }

    @Test
    @DisplayName("마친 회차가 연속 횟수보다 적으면 NOT_ENOUGH_SESSIONS 와 \"아직 볼 수 없습니다(2번 필요)\"")
    void 회차_부족() {
        Evaluation one = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, List.of(done(1, 7, 7)));
        assertThat(one.status()).isEqualTo(CriterionStatus.NOT_ENOUGH_SESSIONS);
        assertThat(one.statusText()).isEqualTo("마친 회차가 1번이라 아직 볼 수 없습니다(2번 필요).");
        Evaluation none = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, List.of());
        assertThat(none.statusText()).isEqualTo("마친 회차가 없어 아직 볼 수 없습니다(2번 필요).");
        assertThat(one.criterionText()).isEqualTo("7문항 중 6문항 이상을 혼자 맞힌 회차가 2번 이어지면 닿은 것으로 봅니다.");
    }

    @Test
    @DisplayName("가장 최근 2회차가 모두 6문항 이상이면 MET (그 앞의 회차는 상관없음)")
    void 닿음() {
        Evaluation e = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, List.of(done(1, 3, 2), done(2, 6, 6), done(3, 7, 7)));
        assertThat(e.status()).isEqualTo(CriterionStatus.MET);
        assertThat(e.statusText()).isEqualTo("최근 2회차가 6문항, 7문항으로 선생님이 정한 기준에 닿았습니다.");
        assertThat(e.completedSessions()).extracting(CountedSession::meetsMinItems).containsExactly(false, true, true);
    }

    @Test
    @DisplayName("닿지 않음: 최근 회차가 기준보다 적은 경우와, 최근 회차는 닿았지만 그 앞에서 이어짐이 끊긴 경우")
    void 닿지_않음() {
        Evaluation latestLow = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, List.of(done(1, 7, 7), done(2, 4, 4)));
        assertThat(latestLow.status()).isEqualTo(CriterionStatus.NOT_MET);
        assertThat(latestLow.statusText()).isEqualTo("최근 회차가 4문항으로 기준(6문항 이상)에 닿지 않았습니다.");

        Evaluation broken = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, List.of(done(1, 7, 7), done(2, 4, 4), done(3, 7, 7)));
        assertThat(broken.status()).isEqualTo(CriterionStatus.NOT_MET);
        assertThat(broken.statusText()).isEqualTo("최근 2회차가 4문항, 7문항으로 기준(6문항 이상)에 닿은 회차가 2번 이어지지 않았습니다.");
    }

    @Test
    @DisplayName("basis 차이: 같은 회차라도 CORRECT 는 맞힌 수(7)로, INDEPENDENT_CORRECT 는 혼자로 기록된 수(관찰 없음 → 0)로 센다")
    void basis_차이() {
        // 두 회차 모두 7문항을 맞혔지만 사람의 도움은 기록되지 않음(혼자 맞힌 수 0)
        List<SessionCounts> sessions = List.of(done(1, 7, 0), done(2, 7, 0));
        Evaluation correct = CriterionRules.evaluate(new Criterion(CriterionBasis.CORRECT, 6, 2, null), 7, sessions);
        Evaluation independent = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, sessions);

        assertThat(correct.status()).isEqualTo(CriterionStatus.MET);
        assertThat(correct.completedSessions()).extracting(CountedSession::countedValue).containsExactly(7, 7);
        assertThat(correct.criterionText()).isEqualTo("7문항 중 6문항 이상을 맞힌 회차가 2번 이어지면 닿은 것으로 봅니다.");
        assertThat(independent.status()).isEqualTo(CriterionStatus.NOT_MET);
        assertThat(independent.completedSessions()).extracting(CountedSession::countedValue).containsExactly(0, 0);
    }

    @Test
    @DisplayName("진행 중인 회차는 세지 않는다(마친 회차만 시간 순으로)")
    void 진행_중_회차_제외() {
        List<SessionCounts> sessions = new ArrayList<>(List.of(done(2, 7, 7), inProgress(5, 0), done(1, 6, 6)));
        Evaluation e = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, sessions);
        assertThat(e.completedSessions()).extracting(CountedSession::sessionId).containsExactly(1L, 2L);
        assertThat(e.status()).isEqualTo(CriterionStatus.MET);
        assertThat(e.statusText()).isEqualTo("최근 2회차가 6문항, 7문항으로 선생님이 정한 기준에 닿았습니다.");

        Evaluation onlyOne = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, List.of(done(1, 7, 7), inProgress(2, 7)));
        assertThat(onlyOne.status()).isEqualTo(CriterionStatus.NOT_ENOUGH_SESSIONS);
    }

    @Test
    @DisplayName("한 번이면 되는 기준(연속 1): 기준 문장은 \"1번 있으면\", 상태 문장은 \"최근 회차가 …\"")
    void 연속_1번() {
        Criterion once = new Criterion(CriterionBasis.CORRECT, 5, 1, null);
        Evaluation e = CriterionRules.evaluate(once, 7, List.of(done(1, 5, 0)));
        assertThat(e.criterionText()).isEqualTo("7문항 중 5문항 이상을 맞힌 회차가 1번 있으면 닿은 것으로 봅니다.");
        assertThat(e.statusText()).isEqualTo("최근 회차가 5문항으로 선생님이 정한 기준에 닿았습니다.");
    }

    @Test
    @DisplayName("기준·상태 문장에는 판정 낱말(숙달, 통과, 미달)과 % 가 없다")
    void 판정_낱말_없음() {
        List<List<SessionCounts>> cases = List.of(List.of(), List.of(done(1, 7, 7)),
                List.of(done(1, 7, 7), done(2, 7, 7)), List.of(done(1, 7, 7), done(2, 2, 2)));
        for (List<SessionCounts> c : cases) {
            Evaluation e = CriterionRules.evaluate(INDEPENDENT_6_X2, 7, c);
            for (String text : List.of(e.criterionText(), e.statusText())) {
                assertThat(text).doesNotContain("숙달", "통과", "미달", "%");
            }
        }
    }
}
