package kr.neulbom.api.item;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;

/**
 * 문항의 빈칸. slot 은 빈칸이 식의 어디인지 나타냅니다.
 * m = 한 묶음의 수, g = 묶음 수, b = 모두(m × g).
 * answer(정답)는 서버 안에서 채점할 때만 쓰고 학생용 응답에는 절대 넣지 않습니다.
 */
@Entity
@Table(name = "item_blanks")
public class ItemBlank {

    public static final String SLOT_PER_GROUP = "m";
    public static final String SLOT_GROUP_COUNT = "g";
    public static final String SLOT_TOTAL = "b";
    public static final String SLOT_CHOICE = "c";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(nullable = false)
    private int seq;

    @Column(nullable = false, length = 1)
    private String slot;

    @Column(nullable = false)
    private int answer;

    @OneToMany(mappedBy = "blank", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("seq ASC")
    private List<ItemBlankOption> options = new ArrayList<>();

    protected ItemBlank() {
    }

    public ItemBlank(Item item, int seq, String slot, int answer) {
        this.item = item;
        this.seq = seq;
        this.slot = slot;
        this.answer = answer;
    }

    public void addOption(ItemBlankOption option) {
        options.add(option);
    }

    public boolean isCorrect(int value) {
        return value == answer;
    }

    /** 보기 문장으로 고르는 빈칸(생활·안전 문항)인지. 수학 빈칸(m/g/b)은 false. */
    public boolean isChoice() {
        return SLOT_CHOICE.equals(slot);
    }

    /**
     * 종이에 적은 값이 맞는지. 수학은 적은 값이 정답과 같은지, 선택형은 종이에 적는 값이 사람이 읽는 보기 번호(1부터)이므로
     * 한 칸 줄여(0부터 번호) 정답과 비교합니다. 선택형의 범위(1~보기 수) 검사는 입력을 받는 쪽에서 합니다.
     */
    public boolean isPaperCorrect(int written) {
        return isChoice() ? (written - 1) == answer : isCorrect(written);
    }

    /**
     * 보기 번호(0부터)의 보기 문장. 선택형이 아니거나 번호가 범위 밖이거나 문장이 비어 있으면 null.
     * (보기 번호는 보기 값과 같고, 보기 목록은 번호 순서입니다.)
     */
    public String optionLabelAt(int index) {
        if (!isChoice() || index < 0 || index >= options.size()) {
            return null;
        }
        String label = options.get(index).getLabel();
        return label == null || label.isBlank() ? null : label;
    }

    /** 요약 문장이 읽는 보기 문장 목록(보기 순서). 문장이 없는 보기는 빈 글자. 선택형이 아니면 빈 목록. */
    public List<String> choiceLabels() {
        if (!isChoice()) {
            return List.of();
        }
        return options.stream().map(o -> o.getLabel() == null ? "" : o.getLabel()).toList();
    }

    public boolean hasOption(int value) {
        return options.stream().anyMatch(o -> o.getValue() == value);
    }

    /** 보기 값만(정답 표시 없이) 순서대로. 학생용 응답에 씁니다. */
    public List<Integer> optionValues() {
        return options.stream().map(ItemBlankOption::getValue).toList();
    }

    /** 텍스트 보기 문구 목록(생활·안전 문항용). 라벨이 없는 수학 문항이면 null 을 돌려줍니다. */
    public List<String> optionLabelsOrNull() {
        boolean hasLabel = options.stream().anyMatch(o -> o.getLabel() != null && !o.getLabel().isBlank());
        if (!hasLabel) {
            return null;
        }
        return options.stream()
                .map(o -> o.getLabel() == null ? String.valueOf(o.getValue()) : o.getLabel())
                .toList();
    }

    public Long getId() {
        return id;
    }

    public Item getItem() {
        return item;
    }

    public int getSeq() {
        return seq;
    }

    public String getSlot() {
        return slot;
    }

    public int getAnswer() {
        return answer;
    }

    public List<ItemBlankOption> getOptions() {
        return options;
    }
}
