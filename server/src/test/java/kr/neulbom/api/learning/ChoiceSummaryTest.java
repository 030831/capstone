package kr.neulbom.api.learning;

import static kr.neulbom.api.learning.SummaryTestRecords.choiceItem;
import static kr.neulbom.api.learning.SummaryTestRecords.wrongIndex;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import kr.neulbom.api.item.ErrorReason;
import kr.neulbom.api.learning.SessionRecord.ItemRecord;
import kr.neulbom.api.learning.SessionRecord.WrongValue;
import kr.neulbom.api.learning.SummaryDtos.SentenceKind;
import kr.neulbom.api.learning.SummaryDtos.SummarySentence;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 선택형(생활·안전) 문항의 틀린 값 문장: 보기 번호(0·1) 대신 보기 문장으로 쓰는지, 숫자 대조기가 번호·보기 문장 바꿔치기를
 * 거르는지 봅니다(DB·스프링 없음).
 */
class ChoiceSummaryTest {

    private static final List<String> QUAKE = List.of("엘리베이터를 타고 내려간다", "탁자 아래로 들어가 머리를 보호한다",
            "창문 가까이 서서 구경한다");

    private static List<SummarySentence> wrongSentences(SessionRecord r) {
        return SummaryWriter.write(r).sentences().stream().filter(s -> s.kind() == SentenceKind.WRONG_VALUE).toList();
    }

    private static List<String> wrongTexts(SessionRecord r) {
        return wrongSentences(r).stream().map(SummarySentence::text).toList();
    }

    private static SessionRecord web(ItemRecord... items) {
        return SummaryTestRecords.web(List.of(items), null);
    }

    private static SessionRecord paper(ItemRecord... items) {
        return SummaryTestRecords.paper(List.of(items), null);
    }

    private static SummarySentence wrongSentence(String text, String label, int... numbers) {
        return new SummarySentence(SentenceKind.WRONG_VALUE, text, List.of(label),
                java.util.Arrays.stream(numbers).boxed().toList());
    }

    private static boolean ok(SummarySentence s, SessionRecord r) {
        return SummaryChecker.check(s, r).ok();
    }

    // ---------- 문장 만들기 ----------

    @Test
    @DisplayName("태블릿: 틀린 보기는 번호가 아니라 '2번째 보기 \"문장\"을/를 골랐습니다.' 로 나오고 numbers 에는 서수만 들어간다")
    void 태블릿_선택형_문장() {
        SessionRecord r = web(wrongIndex(choiceItem(0, QUAKE), 0));
        assertThat(wrongTexts(r)).containsExactly("안1에서 1번째 보기 \"엘리베이터를 타고 내려간다\"를 골랐습니다.");
        assertThat(wrongSentences(r).get(0).numbers()).containsExactly(1);

        SessionRecord r2 = web(wrongIndex(choiceItem(0, QUAKE), 2));
        assertThat(wrongTexts(r2)).containsExactly("안1에서 3번째 보기 \"창문 가까이 서서 구경한다\"를 골랐습니다.");
        assertThat(wrongSentences(r2).get(0).numbers()).containsExactly(3);
        assertThat(ok(wrongSentences(r2).get(0), r2)).isTrue();
    }

    @Test
    @DisplayName("종이: '안1에 3번째 보기 \"…\"를 적었습니다.' (에서 대신 에, 골랐 대신 적었)")
    void 종이_선택형_문장() {
        SessionRecord r = paper(wrongIndex(choiceItem(0, QUAKE), 2));
        assertThat(wrongTexts(r)).containsExactly("안1에 3번째 보기 \"창문 가까이 서서 구경한다\"를 적었습니다.");
        assertThat(wrongSentences(r).get(0).numbers()).containsExactly(3);
        assertThat(ok(wrongSentences(r).get(0), r)).isTrue();
    }

    @Test
    @DisplayName("조사는 보기 문장 끝 글자의 받침에 맞는다(받침 있음 → 을, 없음 → 를, 숫자 끝은 읽는 소리로)")
    void 조사_받침() {
        SessionRecord r = web(wrongIndex(wrongIndex(wrongIndex(
                choiceItem(0, List.of("가스 밸브를 잠급니다", "비상구로 대피함", "119")), 0), 1), 2));
        assertThat(wrongTexts(r)).containsExactly(
                "안1에서 1번째 보기 \"가스 밸브를 잠급니다\"를 골랐습니다.",
                "안1에서 2번째 보기 \"비상구로 대피함\"을 골랐습니다.",
                "안1에서 3번째 보기 \"119\"를 골랐습니다."); // 119 → 구(받침 없음)
        wrongSentences(r).forEach(s -> assertThat(ok(s, r)).isTrue());
    }

    @Test
    @DisplayName("보기 문장에 숫자(119, 30초)가 들어 있어도 numbers 는 서수만이고 대조기는 통과한다")
    void 보기_문장의_숫자는_세지_않는다() {
        List<String> options = List.of("119에 전화해 위치를 말한다", "30초 동안 기다린다", "3층에서 2번 뛰어내린다");
        SessionRecord r = web(wrongIndex(wrongIndex(wrongIndex(choiceItem(0, options), 0), 1), 2));
        List<SummarySentence> sentences = wrongSentences(r);

        assertThat(sentences.stream().map(SummarySentence::numbers).toList())
                .containsExactly(List.of(1), List.of(2), List.of(3));
        assertThat(sentences.get(1).text()).isEqualTo("안1에서 2번째 보기 \"30초 동안 기다린다\"를 골랐습니다.");
        sentences.forEach(s -> assertThat(ok(s, r)).isTrue());
        // 보기 문장 속 숫자를 numbers 에 넣은 문장은 거부된다(글의 수는 보기 문장을 뺀 뒤 센다)
        assertThat(ok(wrongSentence(sentences.get(1).text(), "안1", 2, 30), r)).isFalse();
    }

    @Test
    @DisplayName("보기 문장에 따옴표가 있어도 문장이 깨지지 않고 대조기를 통과한다")
    void 따옴표가_든_보기() {
        List<String> options = List.of("\"도와주세요\"라고 크게 외친다", "말없이 기다린다");
        SessionRecord r = web(wrongIndex(choiceItem(0, options), 0));
        SummarySentence s = wrongSentences(r).get(0);

        assertThat(s.text()).isEqualTo("안1에서 1번째 보기 \"\"도와주세요\"라고 크게 외친다\"를 골랐습니다.");
        assertThat(ok(s, r)).isTrue();
    }

    @Test
    @DisplayName("같은 보기를 두 번 골랐으면 문장은 한 번만, 여러 보기를 골랐으면 고른 순서대로 한 문장씩")
    void 같은_보기_한_번만_여러_보기_차례로() {
        ItemRecord twice = wrongIndex(wrongIndex(choiceItem(0, QUAKE), 2), 2);
        assertThat(wrongTexts(web(twice))).containsExactly("안1에서 3번째 보기 \"창문 가까이 서서 구경한다\"를 골랐습니다.");

        ItemRecord several = wrongIndex(wrongIndex(wrongIndex(choiceItem(0, QUAKE), 2), 0), 2);
        SessionRecord r = web(several);
        assertThat(wrongTexts(r)).containsExactly(
                "안1에서 3번째 보기 \"창문 가까이 서서 구경한다\"를 골랐습니다.",
                "안1에서 1번째 보기 \"엘리베이터를 타고 내려간다\"를 골랐습니다.");
        wrongSentences(r).forEach(s -> assertThat(ok(s, r)).isTrue());
    }

    @Test
    @DisplayName("보기 문장이 없는 선택형은 '2번째 보기를 골랐습니다.' 로 쓰고, 따옴표 문장을 지어 붙이면 거부된다")
    void 보기_문장이_없는_선택형() {
        ItemRecord noLabels = wrongIndex(choiceItem(0, List.of("", "", "")), 1);
        SessionRecord web = web(noLabels);
        SessionRecord paper = paper(noLabels);

        assertThat(wrongTexts(web)).containsExactly("안1에서 2번째 보기를 골랐습니다.");
        assertThat(wrongTexts(paper)).containsExactly("안1에 2번째 보기를 적었습니다.");
        assertThat(ok(wrongSentences(web).get(0), web)).isTrue();
        assertThat(ok(wrongSentences(paper).get(0), paper)).isTrue();
        assertThat(ok(wrongSentence("안1에서 2번째 보기 \"지어낸 문장\"을 골랐습니다.", "안1", 2), web)).isFalse();
    }

    @Test
    @DisplayName("긴 보기 문장은 한 줄로 합친 뒤 40자를 넘으면 39자 + 줄임표로 자르고, 대조기도 잘린 모양 그대로 맞춰 본다")
    void 긴_보기는_잘린_모양으로_대조() {
        String longOption = "지진이 나면 엘리베이터를 타지 말고\n계단 대신 창문으로 뛰어내려서 119에 전화한 뒤 30초 안에 밖으로 나간다";
        assertThat(SummaryWriter.displayOption("짧은 보기")).isEqualTo("짧은 보기");
        assertThat(SummaryWriter.displayOption("가".repeat(40))).isEqualTo("가".repeat(40)); // 40자는 그대로
        assertThat(SummaryWriter.displayOption("가".repeat(41))).isEqualTo("가".repeat(39) + "…");
        assertThat(SummaryWriter.displayOption("  여러   칸 \n 공백  ")).isEqualTo("여러 칸 공백");
        assertThat(SummaryWriter.displayOption("   ")).isNull();

        SessionRecord r = web(wrongIndex(choiceItem(0, List.of(longOption, "다른 보기")), 0));
        SummarySentence s = wrongSentences(r).get(0);
        String shown = SummaryWriter.displayOption(longOption);
        assertThat(shown).hasSize(40).endsWith("…").doesNotContain("\n");
        // 잘린 끝이 "11…" 라 줄임표를 건너뛴 마지막 글자 1(일)에 받침이 있어 "을"
        assertThat(s.text()).isEqualTo("안1에서 1번째 보기 \"" + shown + "\"을 골랐습니다.");
        assertThat(s.numbers()).containsExactly(1);
        assertThat(ok(s, r)).isTrue();
        // 줄이지 않은 전체 문장을 넣으면 거부(잘린 모양과 달라서)
        String full = longOption.replace("\n", " ");
        assertThat(ok(wrongSentence("안1에서 1번째 보기 \"" + full + "\"를 골랐습니다.", "안1", 1), r)).isFalse();
    }

    @Test
    @DisplayName("선택형 문장에는 판정 낱말이나 '규칙으로 설명되지 않는' 문장이 없다")
    void 판정_낱말_없음() {
        SessionRecord r = web(wrongIndex(choiceItem(0, QUAKE), 0));
        for (SummarySentence s : SummaryWriter.write(r).sentences()) {
            assertThat(s.text()).doesNotContain("규칙으로 설명되지", "틀린 답", "오답", "실패");
        }
        assertThat(wrongTexts(r).get(0)).doesNotContain("고른 0").doesNotContain("고른 1");
    }

    // ---------- 대조기: 지어낸 문장 ----------

    @Test
    @DisplayName("거부 1: 기록에 없는 번호(고르지 않은 보기)를 쓴 문장")
    void 기록에_없는_번호_거부() {
        SessionRecord r = web(wrongIndex(choiceItem(0, QUAKE), 0)); // 1번째 보기만 골랐음
        // 2번째 보기를 골랐다고 글과 numbers 를 일치시켜 지어냄
        SummarySentence forged = wrongSentence("안1에서 2번째 보기 \"탁자 아래로 들어가 머리를 보호한다\"를 골랐습니다.", "안1", 2);
        SummaryChecker.Result result = SummaryChecker.check(forged, r);
        assertThat(result.ok()).isFalse();
        assertThat(result.problem()).contains("2번째 보기").contains("기록에 없습니다");
        // 범위 밖 번호(보기는 3개뿐)
        assertThat(ok(wrongSentence("안1에서 9번째 보기를 골랐습니다.", "안1", 9), r)).isFalse();
    }

    @Test
    @DisplayName("거부 2: 번호만 바꿔치기(둘 다 기록된 틀린 보기인데 번호와 보기 문장이 서로 어긋남)")
    void 번호_바꿔치기_거부() {
        SessionRecord r = web(wrongIndex(wrongIndex(choiceItem(0, QUAKE), 0), 2));
        List<SummarySentence> real = wrongSentences(r);
        assertThat(real).hasSize(2);
        // 문장은 1번째 보기 문장인데 번호만 3으로(글과 numbers 모두 3)
        assertThat(ok(wrongSentence("안1에서 3번째 보기 \"엘리베이터를 타고 내려간다\"를 골랐습니다.", "안1", 3), r)).isFalse();
        // 글은 그대로 두고 numbers 만 바꿈
        assertThat(ok(wrongSentence(real.get(0).text(), "안1", 3), r)).isFalse();
    }

    @Test
    @DisplayName("거부 3: 보기 문장 바꿔치기(번호는 기록과 맞지만 따옴표 안이 다른 보기이거나 지어낸 문장)")
    void 보기_문장_바꿔치기_거부() {
        SessionRecord r = web(wrongIndex(choiceItem(0, QUAKE), 0));
        // 다른 보기의 문장
        assertThat(ok(wrongSentence("안1에서 1번째 보기 \"탁자 아래로 들어가 머리를 보호한다\"를 골랐습니다.", "안1", 1), r)).isFalse();
        // 어느 보기에도 없는 문장
        SummaryChecker.Result invented = SummaryChecker.check(
                wrongSentence("안1에서 1번째 보기 \"가스 밸브를 잠급니다\"를 골랐습니다.", "안1", 1), r);
        assertThat(invented.ok()).isFalse();
        assertThat(invented.problem()).contains("기록의 보기 문장과 다릅니다");
        // 보기 문장 한 글자만 바꿈 / 조사만 바꿈 / 따옴표 없이 씀
        assertThat(ok(wrongSentence("안1에서 1번째 보기 \"엘리베이터를 타고 내려갑니다\"를 골랐습니다.", "안1", 1), r)).isFalse();
        assertThat(ok(wrongSentence("안1에서 1번째 보기 \"엘리베이터를 타고 내려간다\"을 골랐습니다.", "안1", 1), r)).isFalse();
        assertThat(ok(wrongSentence("안1에서 1번째 보기 엘리베이터를 타고 내려간다를 골랐습니다.", "안1", 1), r)).isFalse();
    }

    @Test
    @DisplayName("거부 4: 태블릿 기록에 종이 문장 모양, 수학 문항에 선택형 문장 모양, 문항 번호가 다른 문장")
    void 문장_모양_어긋남_거부() {
        SessionRecord web = web(wrongIndex(choiceItem(0, QUAKE), 0));
        assertThat(ok(wrongSentence("안1에 1번째 보기 \"엘리베이터를 타고 내려간다\"를 적었습니다.", "안1", 1), web)).isFalse();
        SessionRecord paper = paper(wrongIndex(choiceItem(0, QUAKE), 0));
        assertThat(ok(wrongSentence("안1에서 1번째 보기 \"엘리베이터를 타고 내려간다\"를 골랐습니다.", "안1", 1), paper)).isFalse();

        // 다른 문항 번호로 시작
        assertThat(ok(wrongSentence("안2에서 1번째 보기를 골랐습니다.", "안1", 1), web)).isFalse();

        // 수학 문항(가1)에 선택형 문장 모양
        ItemRecord math = SummaryTestRecords.wrong(SummaryTestRecords.item(0), 5, ErrorReason.COUNT_OFF_BY_ONE);
        SessionRecord mathRecord = SummaryTestRecords.web(List.of(math), null);
        assertThat(ok(wrongSentence("가1에서 5번째 보기를 골랐습니다.", "가1", 5), mathRecord)).isFalse();
    }

    // ---------- 섞인 회차: 문항마다 따로 동작 ----------

    @Test
    @DisplayName("수학 문항과 선택형 문항이 한 기록에 같이 있어도 문항별로 문장이 만들어지고 모두 대조를 통과한다")
    void 수학과_선택형이_섞인_기록() {
        ItemRecord math = SummaryTestRecords.wrong(SummaryTestRecords.item(0), 5, ErrorReason.COUNT_OFF_BY_ONE);
        ItemRecord choice = wrongIndex(choiceItem(1, QUAKE), 1);
        SessionRecord r = SummaryTestRecords.web(List.of(math, choice), null);

        assertThat(wrongTexts(r)).containsExactly(
                "가1에서 고른 5는 '하나를 덜/더 센 값'과 같습니다.",
                "안2에서 2번째 보기 \"탁자 아래로 들어가 머리를 보호한다\"를 골랐습니다.");
        for (SummarySentence s : SummaryWriter.write(r).sentences()) {
            assertThat(SummaryChecker.check(s, r).ok()).as(s.text()).isTrue();
        }
        // 수학 문항의 값 5 를 선택형 문항(안2)에서 고른 것처럼 바꿔치기하면 거부
        assertThat(ok(wrongSentence("안2에서 5번째 보기를 골랐습니다.", "안2", 5), r)).isFalse();
    }

    @Test
    @DisplayName("선택형 문항의 다른 문장(결과·화면 도움말·그림 누름)도 번호가 아닌 사실만 말하고 대조를 통과한다")
    void 선택형의_다른_문장() {
        ItemRecord item = new ItemRecord(0, "안1", ItemResultStatus.CORRECT, SupportLevel.INDEPENDENT, 2, 3, true, false,
                new ArrayList<>(List.of(new WrongValue(0, List.of(ErrorReason.UNCLASSIFIED)),
                        new WrongValue(1, List.of(ErrorReason.UNCLASSIFIED)))), QUAKE);
        SessionRecord r = web(item);
        SummaryWriter.Summary summary = SummaryWriter.write(r);

        assertThat(summary.sentences().stream().map(SummarySentence::text)).containsExactly(
                "1문항 모두 알맞은 답을 골랐습니다.",
                "안1은 혼자 푼 것으로 기록되었습니다.",
                "안1에서 화면 도움말이 열렸습니다(틀린 횟수 2번).",
                "안1에서 그림을 3번 눌렀습니다.",
                "안1에서 1번째 보기 \"엘리베이터를 타고 내려간다\"를 골랐습니다.",
                "안1에서 2번째 보기 \"탁자 아래로 들어가 머리를 보호한다\"를 골랐습니다.");
        for (SummarySentence s : summary.sentences()) {
            assertThat(SummaryChecker.check(s, r).ok()).as(s.text()).isTrue();
        }
    }
}
