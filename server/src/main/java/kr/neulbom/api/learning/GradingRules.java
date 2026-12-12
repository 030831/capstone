package kr.neulbom.api.learning;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kr.neulbom.api.item.Item;

/**
 * 채점 규칙. 태블릿(WEB) 회차는 ws5.src.html 544~548줄 화면 동작과 같게, 종이(PAPER) 회차는 {@link #gradePaper} 를 씁니다.
 * <ul>
 *   <li>빈칸은 순서대로 풉니다. 맞히면 다음 빈칸, 마지막 빈칸까지 맞히면 문항 CORRECT.</li>
 *   <li>틀리면 틀린 횟수 +1. 시도 횟수 제한은 없습니다.</li>
 *   <li>한 빈칸에서 2번 이상 틀리면 도움말이 열립니다(hintOpened). 열린 뒤에는 틀릴 때마다 지금 빈칸의 도움말을 줍니다.
 *       (화면의 s.helped 가 한 번 true 가 되면 그 뒤 "다시 해 봅시다" 문구에 도움말을 붙이는 것과 같음)</li>
 * </ul>
 * 결과는 제출 기록만 보고 계산합니다. 그래서 같은 요청이 다시 와도 그 제출까지의 기록으로 "처음과 같은 응답"을 다시 만들 수 있습니다.
 */
public final class GradingRules {

    /** 한 빈칸에서 이 횟수만큼 틀리면 도움말을 엽니다. */
    static final int WRONG_COUNT_TO_OPEN_HINT = 2;

    private GradingRules() {
    }

    /**
     * 채점 결과(정답 값은 들어 있지 않음).
     *
     * @param correct      이번 제출이 맞았는지
     * @param itemStatus   문항 상태
     * @param currentBlank 다음에 풀 빈칸 번호(다 맞히면 빈칸 수)
     * @param wrongCount   이 문항에서 지금까지 틀린 횟수
     * @param hintOpened   도움말이 열렸는지
     * @param hint         이번 응답에 보여 줄 도움말(틀렸고 도움말이 열렸을 때만, 아니면 null)
     */
    public record Outcome(boolean correct, ItemResultStatus itemStatus, int currentBlank, int wrongCount,
            boolean hintOpened, String hint) {
    }

    /**
     * target 제출 직후의 결과를 계산합니다.
     *
     * @param item    문항(빈칸 수와 도움말을 씀)
     * @param history 이 문항 결과의 제출 기록 전체(들어온 순서, target 포함)
     * @param target  결과를 알고 싶은 제출
     */
    public static Outcome outcomeAfter(Item item, List<Submission> history, Submission target) {
        int solvedBlanks = 0;
        int wrongCount = 0;
        boolean hintOpened = false;
        Map<Integer, Integer> wrongPerBlank = new HashMap<>();

        for (Submission s : history) {
            if (s.getId() > target.getId()) {
                break; // target 뒤에 들어온 기록은 보지 않습니다.
            }
            if (s.isCorrect()) {
                solvedBlanks++;
            } else {
                wrongCount++;
                int wrongOnThisBlank = wrongPerBlank.merge(s.getBlankSeq(), 1, Integer::sum);
                if (wrongOnThisBlank >= WRONG_COUNT_TO_OPEN_HINT) {
                    hintOpened = true;
                }
            }
        }

        boolean allSolved = solvedBlanks == item.getBlanks().size();
        ItemResultStatus status = allSolved ? ItemResultStatus.CORRECT : ItemResultStatus.IN_PROGRESS;
        String hint = (!target.isCorrect() && hintOpened) ? item.helpFor(target.getBlankSeq()) : null;
        return new Outcome(target.isCorrect(), status, solvedBlanks, wrongCount, hintOpened, hint);
    }

    // ---------- 종이(PAPER) 회차 ----------

    /**
     * 종이에 적은 값을 채점한 결과.
     *
     * @param correctPerBlank 빈칸마다 맞았는지(빈칸 순서). 적지 않은 빈칸은 false
     * @param itemStatus      문항 상태
     * @param currentBlank    앞에서부터 이어서 맞힌 빈칸 수(태블릿 회차의 "다음에 풀 빈칸 번호"와 같은 뜻). 다 맞히면 빈칸 수
     */
    public record PaperOutcome(List<Boolean> correctPerBlank, ItemResultStatus itemStatus, int currentBlank) {
    }

    /**
     * 종이에 적은 값으로 문항을 채점합니다.
     * <ul>
     *   <li>모든 빈칸이 적혀 있고 모두 맞으면 CORRECT</li>
     *   <li>적힌 값 중 하나라도 틀리면 INCORRECT</li>
     *   <li>그 밖(하나도 안 적힘, 또는 일부만 적혔고 적힌 것은 다 맞음)은 IN_PROGRESS</li>
     * </ul>
     *
     * @param item          문항
     * @param writtenValues 빈칸 순서대로 적은 값(적지 않은 빈칸은 null). 길이는 빈칸 수와 같아야 합니다(부르는 쪽에서 검사).
     *                      선택형(생활·안전) 빈칸은 보기 번호(1부터)를 적습니다. 범위 검사도 부르는 쪽에서 합니다
     */
    public static PaperOutcome gradePaper(Item item, List<Integer> writtenValues) {
        List<Boolean> correctPerBlank = new ArrayList<>();
        boolean anyWrong = false;
        boolean allWritten = true;
        for (int i = 0; i < writtenValues.size(); i++) {
            Integer written = writtenValues.get(i);
            boolean correct = written != null && item.blankAt(i).isPaperCorrect(written);
            correctPerBlank.add(correct);
            if (written == null) {
                allWritten = false;
            } else if (!correct) {
                anyWrong = true;
            }
        }

        ItemResultStatus status;
        if (anyWrong) {
            status = ItemResultStatus.INCORRECT;
        } else if (allWritten) {
            status = ItemResultStatus.CORRECT;
        } else {
            status = ItemResultStatus.IN_PROGRESS;
        }

        int leadingCorrect = 0;
        while (leadingCorrect < correctPerBlank.size() && correctPerBlank.get(leadingCorrect)) {
            leadingCorrect++;
        }
        return new PaperOutcome(List.copyOf(correctPerBlank), status, leadingCorrect);
    }
}
