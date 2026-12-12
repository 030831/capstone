package kr.neulbom.api.learning;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import kr.neulbom.api.teacher.Teacher;

/**
 * 종이 회차에서 교사가 옮겨 적은 빈칸 하나의 값.
 * UNIQUE(item_result_id, blank_seq) 라서 같은 회차·문항·빈칸은 한 줄뿐이고, 다시 입력하면 {@link #rewrite} 로 값만 바뀝니다.
 */
@Entity
@Table(name = "paper_answers")
public class PaperAnswer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_result_id", nullable = false)
    private ItemResult itemResult;

    @Column(name = "blank_seq", nullable = false)
    private int blankSeq;

    /** 종이에 적은 값. 적지 않았으면 null. */
    @Column(name = "written_value")
    private Integer writtenValue;

    @Column(nullable = false)
    private boolean correct;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "entered_by", nullable = false)
    private Teacher enteredBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PaperAnswer() {
    }

    public PaperAnswer(ItemResult itemResult, int blankSeq, Integer writtenValue, boolean correct, Teacher enteredBy) {
        this.itemResult = itemResult;
        this.blankSeq = blankSeq;
        rewrite(writtenValue, correct, enteredBy);
    }

    /** 교사가 값을 고쳐 적었을 때. */
    public void rewrite(Integer writtenValue, boolean correct, Teacher enteredBy) {
        this.writtenValue = writtenValue;
        this.correct = correct;
        this.enteredBy = enteredBy;
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public ItemResult getItemResult() {
        return itemResult;
    }

    public int getBlankSeq() {
        return blankSeq;
    }

    public Integer getWrittenValue() {
        return writtenValue;
    }

    public boolean isCorrect() {
        return correct;
    }
}
