package kr.neulbom.api.learning;

import java.util.List;
import kr.neulbom.api.item.ErrorReason;

/**
 * 회차 요약 문장({@link SummaryWriter})과 숫자 대조기({@link SummaryChecker})가 받는 "회차의 기록".
 * DB 엔티티가 아니라 값만 담은 묶음이라, 두 클래스는 DB·스프링 없이 이 값만 보고 일합니다.
 * 서비스({@link SessionSummaryService})가 DB 에서 읽은 기록을 이 모양으로 옮겨 줍니다.
 *
 * @param sessionId  회차 번호
 * @param medium     태블릿(WEB) / 종이(PAPER)
 * @param status     진행 중 / 마침
 * @param selfReport 학생의 돌아보기(없으면 null)
 * @param items      문항별 기록(문항 순서 seq 대로)
 */
public record SessionRecord(long sessionId, Medium medium, SessionStatus status, SelfReport selfReport,
        List<ItemRecord> items) {

    public SessionRecord {
        items = List.copyOf(items);
    }

    public boolean isPaper() {
        return medium == Medium.PAPER;
    }

    /**
     * 문항 하나의 기록.
     *
     * @param seq          문항 순서(0부터). 번호를 "가4~가7"처럼 묶을 때 이어진 번호인지 이것으로 봅니다
     * @param label        문항 번호(예: 가1)
     * @param status       맞힘 / 진행 중 / (종이만) 틀림
     * @param supportLevel 사람의 도움 관찰 기록
     * @param wrongCount   틀린 횟수(태블릿만 뜻이 있음. 종이는 0)
     * @param tapCount     그림을 누른 횟수(태블릿만 뜻이 있음. 종이는 0)
     * @param hintOpened   화면 도움말이 열렸는지(태블릿만 뜻이 있음. 종이는 false)
     * @param paperWritten 종이에 적은 값이 하나라도 있는지(종이만 뜻이 있음)
     * @param wrongValues  틀린 값(태블릿: 고른 순서, 종이: 빈칸 순서). 같은 값이 여러 번 있을 수 있습니다.
     *                     선택형(생활·안전) 문항의 값은 두 매체 모두 보기 번호(0부터)입니다. 종이에 적은 번호(1부터)는
     *                     서비스가 한 칸 줄여서 넣습니다
     * @param optionLabels 선택형 문항의 보기 문장 목록(보기 순서, 문장이 없는 보기는 빈 글자). 수학 문항은 빈 목록
     */
    public record ItemRecord(int seq, String label, ItemResultStatus status, SupportLevel supportLevel, int wrongCount,
            int tapCount, boolean hintOpened, boolean paperWritten, List<WrongValue> wrongValues,
            List<String> optionLabels) {

        public ItemRecord {
            wrongValues = List.copyOf(wrongValues);
            optionLabels = List.copyOf(optionLabels);
        }

        /** 수학 문항(보기 문장 없음)을 만드는 편의 생성자. */
        public ItemRecord(int seq, String label, ItemResultStatus status, SupportLevel supportLevel, int wrongCount,
                int tapCount, boolean hintOpened, boolean paperWritten, List<WrongValue> wrongValues) {
            this(seq, label, status, supportLevel, wrongCount, tapCount, hintOpened, paperWritten, wrongValues,
                    List.of());
        }

        /** 보기 문장으로 고르는 문항(생활·안전)인지. 수학은 false. */
        public boolean isChoice() {
            return !optionLabels.isEmpty();
        }

        /** 보기 번호(0부터)의 보기 문장. 선택형이 아니거나 범위 밖이거나 문장이 비어 있으면 null. */
        public String optionLabelAt(int index) {
            if (index < 0 || index >= optionLabels.size()) {
                return null;
            }
            String label = optionLabels.get(index);
            return label == null || label.isBlank() ? null : label;
        }

        public boolean isCorrect() {
            return status == ItemResultStatus.CORRECT;
        }
    }

    /**
     * 틀린 값 하나와 그 값이 나올 수 있는 이유 목록(우선순위 순, 첫 번째가 대표).
     * 이유는 {@link kr.neulbom.api.item.ErrorReasonRules} 가 계산한 것입니다.
     */
    public record WrongValue(int value, List<ErrorReason> reasons) {

        public WrongValue {
            reasons = List.copyOf(reasons);
        }
    }
}
