package kr.neulbom.api.item;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * 빈칸의 보기 하나.
 * error_code 는 틀린 보기의 대표 "가능한 이유"({@link ErrorReason} 이름)입니다. 정답 보기는 항상 null 입니다.
 * 이 값은 교사용 응답에만 쓰고 학생용 응답에는 넣지 않습니다(정답 보기만 null 이라 정답이 드러나기 때문).
 */
@Entity
@Table(name = "item_blank_options")
public class ItemBlankOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "blank_id", nullable = false)
    private ItemBlank blank;

    @Column(nullable = false)
    private int seq;

    @Column(nullable = false)
    private int value;

    @Column(name = "error_code", length = 30)
    private String errorCode;

    @Column(length = 255)
    private String label;

    protected ItemBlankOption() {
    }

    public ItemBlankOption(ItemBlank blank, int seq, int value) {
        this(blank, seq, value, null);
    }

    public ItemBlankOption(ItemBlank blank, int seq, int value, String label) {
        this.blank = blank;
        this.seq = seq;
        this.value = value;
        this.label = label;
    }

    /** 대표 이유를 저장합니다. 정답 보기에는 null 을 넣습니다. */
    public void fillErrorCode(ErrorReason reason) {
        this.errorCode = reason == null ? null : reason.name();
    }

    public ItemBlank getBlank() {
        return blank;
    }

    public Long getId() {
        return id;
    }

    public int getSeq() {
        return seq;
    }

    public int getValue() {
        return value;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public String getLabel() {
        return label;
    }
}
