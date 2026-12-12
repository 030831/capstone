package kr.neulbom.api.learning;

import static kr.neulbom.api.learning.SummaryTestRecords.items;
import static kr.neulbom.api.learning.SummaryTestRecords.paper;
import static kr.neulbom.api.learning.SummaryTestRecords.web;
import static kr.neulbom.api.learning.SummaryTestRecords.with;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import kr.neulbom.api.learning.SessionRecord.ItemRecord;
import kr.neulbom.api.learning.SummaryDtos.SentenceKind;
import kr.neulbom.api.learning.SummaryDtos.SummaryFacts;
import kr.neulbom.api.learning.SummaryDtos.SummarySentence;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 요약 문장 규칙(순수 함수) 단위 테스트. DB·스프링 없이 돌아갑니다. 기대 문장은 손으로 적었습니다. */
class SummaryWriterTest {

    private static List<String> texts(SummaryWriter.Summary s) {
        return s.sentences().stream().map(SummarySentence::text).toList();
    }

    private static SummarySentence first(SummaryWriter.Summary s, SentenceKind kind) {
        return s.sentences().stream().filter(x -> x.kind() == kind).findFirst().orElseThrow();
    }

    @Test
    @DisplayName("태블릿 회차(7문항 중 5문항 맞힘, 도움말 열린 문항 1, 관찰 기록 섞임)의 문장이 순서대로 나오고 근거 문항과 수가 붙는다")
    void 태블릿_회차_예() {
        SummaryWriter.Summary s = SummaryWriter.write(SummaryTestRecords.tabletExample());

        assertThat(texts(s)).containsExactly(
                "7문항 중 5문항에서 알맞은 답을 골랐습니다.",
                "2문항은 아직 풀지 않았습니다.",
                "가1, 가3은 혼자 푼 것으로 기록되었습니다.",
                "가2는 말로 안내한 것으로 기록되었습니다.",
                "가4~가7은 사람의 도움 여부가 기록되지 않았습니다.",
                "가2에서 화면 도움말이 열렸습니다(틀린 횟수 2번).",
                "가1에서 그림을 4번 눌렀습니다.",
                "가2에서 고른 5는 '하나를 덜/더 센 값'과 같습니다(다른 이유도 가능).",
                "가4에서 고른 9는 규칙으로 설명되지 않는 값입니다.",
                "학생은 '혼자서 했습니다'에 표시했습니다.");

        SummarySentence result = s.sentences().get(0);
        assertThat(result.kind()).isEqualTo(SentenceKind.RESULT);
        assertThat(result.numbers()).containsExactly(7, 5);
        assertThat(result.itemLabels()).containsExactly("가1", "가2", "가3", "가4", "가5", "가6", "가7");
        assertThat(s.sentences().get(1).itemLabels()).containsExactly("가4", "가7");
        assertThat(first(s, SentenceKind.SUPPORT_INDEPENDENT).itemLabels()).containsExactly("가1", "가3");
        assertThat(first(s, SentenceKind.SUPPORT_INDEPENDENT).numbers()).isEmpty(); // "가1"의 1 은 수가 아님
        assertThat(first(s, SentenceKind.SCREEN_HINT).numbers()).containsExactly(2);
        assertThat(first(s, SentenceKind.SCREEN_HINT).itemLabels()).containsExactly("가2");
        assertThat(first(s, SentenceKind.SCREEN_TAP).numbers()).containsExactly(4);
        assertThat(first(s, SentenceKind.SELF_REPORT).itemLabels()).isEmpty();

        SummaryFacts f = s.facts();
        assertThat(f.itemCount()).isEqualTo(7);
        assertThat(f.correctCount()).isEqualTo(5);
        assertThat(f.inProgressCount()).isEqualTo(2);
        assertThat(f.incorrectCount()).isNull();
        assertThat(f.notEnteredCount()).isNull();
        assertThat(f.independentCount()).isEqualTo(2);
        assertThat(f.verbalCount()).isEqualTo(1);
        assertThat(f.modeledCount()).isZero();
        assertThat(f.notObservedCount()).isEqualTo(4);
        assertThat(f.wrongCountTotal()).isEqualTo(3);
        assertThat(f.hintOpenedItemCount()).isEqualTo(1);
        assertThat(f.tappedItemCount()).isEqualTo(1);
        assertThat(f.selfReport()).isEqualTo(SelfReport.ALONE);
    }

    @Test
    @DisplayName("종이 회차(맞음 3·틀림 1·안 적음 3): 결과 한 문장, 화면 기록 해당 없음 문장, 태블릿 전용 문장 없음")
    void 종이_회차_예() {
        SummaryWriter.Summary s = SummaryWriter.write(SummaryTestRecords.paperExample());

        assertThat(texts(s)).containsExactly(
                "7문항 중 3문항에 알맞은 답을 적었고, 1문항은 다른 답을 적었으며, 3문항은 적지 않았습니다.",
                "가1~가7은 사람의 도움 여부가 기록되지 않았습니다.",
                "종이로 푼 회차라 틀린 횟수·그림 누른 횟수·화면 도움말 기록은 없습니다.",
                "가4에서 적은 10은 '묶음 하나를 덜 센 값'과 같습니다.");
        assertThat(s.sentences().get(0).numbers()).containsExactly(7, 3, 1, 3);
        assertThat(s.sentences()).extracting(SummarySentence::kind)
                .doesNotContain(SentenceKind.SCREEN_HINT, SentenceKind.SCREEN_TAP, SentenceKind.SELF_REPORT);

        SummaryFacts f = s.facts();
        assertThat(f.incorrectCount()).isEqualTo(1);
        assertThat(f.notEnteredCount()).isEqualTo(3);
        assertThat(f.inProgressCount()).isZero();
        assertThat(f.wrongCountTotal()).isNull();
        assertThat(f.hintOpenedItemCount()).isNull();
        assertThat(f.tappedItemCount()).isNull();
    }

    @Test
    @DisplayName("0 인 부분은 문장에서 빠진다: 틀린 문항이 없으면 \"다른 답\" 부분이 없고, 다 맞히면 \"모두\" 한 문장에 \"아직\" 문장이 없다")
    void 영인_부분은_뺀다() {
        List<ItemRecord> paperItems = items(7);
        for (int k = 0; k < 3; k++) {
            paperItems.set(k, with(paperItems.get(k), ItemResultStatus.CORRECT));
        }
        SummarySentence paperResult = SummaryWriter.write(paper(paperItems, null)).sentences().get(0);
        assertThat(paperResult.text()).isEqualTo("7문항 중 3문항에 알맞은 답을 적었고, 4문항은 적지 않았습니다.");
        assertThat(paperResult.numbers()).containsExactly(7, 3, 4);

        assertThat(SummaryWriter.write(paper(items(7), null)).sentences().get(0).text())
                .isEqualTo("7문항 모두 적지 않았습니다.");

        List<ItemRecord> allCorrect = items(4).stream().map(i -> with(i, ItemResultStatus.CORRECT)).toList();
        SummaryWriter.Summary web = SummaryWriter.write(web(allCorrect, null));
        assertThat(web.sentences().get(0).text()).isEqualTo("4문항 모두 알맞은 답을 골랐습니다.");
        assertThat(texts(web)).noneMatch(t -> t.contains("아직"));

        assertThat(SummaryWriter.write(web(items(3), null)).sentences().get(0).text())
                .isEqualTo("3문항 중 알맞은 답을 고른 문항은 없습니다.");
    }

    @Test
    @DisplayName("문항 번호 묶기: 3개 이상 이어진 번호는 \"가4~가7\", 떨어진 번호와 둘만 이어진 번호는 쉼표")
    void 문항_번호_묶기() {
        List<ItemRecord> all = items(7);
        assertThat(SummaryWriter.joinLabels(List.of(all.get(0), all.get(2), all.get(3), all.get(4), all.get(5), all.get(6))))
                .isEqualTo("가1, 가3~가7");
        assertThat(SummaryWriter.joinLabels(List.of(all.get(0), all.get(1)))).isEqualTo("가1, 가2");
        assertThat(SummaryWriter.joinLabels(List.of(all.get(0), all.get(1), all.get(2), all.get(5)))).isEqualTo("가1~가3, 가6");
        assertThat(SummaryWriter.joinLabels(List.of(all.get(3)))).isEqualTo("가4");
    }

    @Test
    @DisplayName("같은 문항에서 같은 값을 두 번 골라도 틀린 값 문장은 한 번만 나온다(다른 값은 따로)")
    void 같은_값_중복_제거() {
        SummaryWriter.Summary s = SummaryWriter.write(SummaryTestRecords.tabletExample());
        List<SummarySentence> wrong = s.sentences().stream().filter(x -> x.kind() == SentenceKind.WRONG_VALUE).toList();
        assertThat(wrong).extracting(SummarySentence::text)
                .filteredOn(t -> t.startsWith("가2에서 고른 5")).hasSize(1);
        assertThat(wrong).hasSize(2);
    }

    @Test
    @DisplayName("관찰 기록이 하나도 없는 회차에는 \"혼자\"라는 낱말이 든 사람의 도움 문장이 없다")
    void 기록_없음은_혼자가_아니다() {
        List<ItemRecord> it = items(5).stream().map(i -> with(i, ItemResultStatus.CORRECT)).toList();
        SummaryWriter.Summary s = SummaryWriter.write(web(it, null));
        assertThat(s.sentences()).filteredOn(x -> x.kind().name().startsWith("SUPPORT"))
                .extracting(SummarySentence::text)
                .containsExactly("가1~가5는 사람의 도움 여부가 기록되지 않았습니다.")
                .noneMatch(t -> t.contains("혼자"));
    }

    @Test
    @DisplayName("같은 기록이면 항상 같은 문장이 나오고, 규칙이 만든 모든 문장은 숫자 대조기를 통과한다")
    void 같은_입력_같은_출력() {
        for (SessionRecord r : List.of(SummaryTestRecords.tabletExample(), SummaryTestRecords.paperExample())) {
            SummaryWriter.Summary a = SummaryWriter.write(r);
            assertThat(SummaryWriter.write(r)).isEqualTo(a);
            for (SummarySentence sentence : a.sentences()) {
                assertThat(SummaryChecker.check(sentence, r).ok()).as(sentence.text()).isTrue();
            }
        }
    }
}
