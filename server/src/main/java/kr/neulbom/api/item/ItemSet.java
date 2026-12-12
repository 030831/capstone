package kr.neulbom.api.item;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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
 * 문항 묶음 한 벌: 묶음(가~마) + 단(다·마 묶음만) + 변형 여부.
 * code 예: mult-가, mult-가-v, mult-다-2
 */
@Entity
@Table(name = "item_sets")
public class ItemSet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "unit_id", nullable = false)
    private Unit unit;

    @Column(nullable = false, length = 30)
    private String code;

    /** 곱셈구구 단. 단이 없는 묶음이면 null. */
    private Integer dan;

    @Column(nullable = false)
    private boolean variant;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ApprovalStatus status;

    /** 승인한 교사. 처음 넣는 문항처럼 사람이 이미 검수한 경우는 null. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by")
    private Teacher approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** 교사가 붙인 맞춤 세트 이름(V9). 기존 묶음은 null. */
    @Column(length = 60)
    private String title;

    protected ItemSet() {
    }

    /** 이미 사람이 검수한 문항을 처음 넣을 때 씁니다(바로 APPROVED). */
    public static ItemSet approvedSeed(Unit unit, String code, Integer dan, boolean variant) {
        ItemSet set = new ItemSet();
        set.unit = unit;
        set.code = code;
        set.dan = dan;
        set.variant = variant;
        set.status = ApprovalStatus.APPROVED;
        set.createdAt = Instant.now();
        set.approvedAt = set.createdAt;
        return set;
    }

    /** 검증 파이프라인 통과 후 교사가 승인한 문항 묶음을 만듭니다. */
    public static ItemSet approvedByTeacher(Unit unit, String code, Teacher teacher, Instant now) {
        ItemSet set = new ItemSet();
        set.unit = unit;
        set.code = code;
        set.dan = null;
        set.variant = false;
        set.status = ApprovalStatus.APPROVED;
        set.approvedBy = teacher;
        set.createdAt = now;
        set.approvedAt = now;
        return set;
    }

    /** 맞춤 세트 이름을 붙입니다(앞뒤 공백 제거, 비어 있으면 null). */
    public void changeTitle(String newTitle) {
        String t = newTitle == null ? null : newTitle.strip();
        this.title = (t == null || t.isEmpty()) ? null : (t.length() <= 60 ? t : t.substring(0, 60));
    }

    public String getTitle() {
        return title;
    }

    /** item_sets.code 규칙: mult-{묶음} + (단이 있으면 -{단}) + (변형이면 -v). */
    public static String codeOf(String unitLabel, Integer dan, boolean variant) {
        return "mult-" + unitLabel + (dan != null ? "-" + dan : "") + (variant ? "-v" : "");
    }

    /** 묶음을 만든(승인한) 교사 번호. 시드 묶음은 null. */
    public Long approvedById() {
        return approvedBy == null ? null : approvedBy.getId();
    }

    public boolean isApproved() {
        return status == ApprovalStatus.APPROVED;
    }

    public Long getId() {
        return id;
    }

    public Unit getUnit() {
        return unit;
    }

    public String getCode() {
        return code;
    }

    public Integer getDan() {
        return dan;
    }

    public boolean isVariant() {
        return variant;
    }

    public ApprovalStatus getStatus() {
        return status;
    }
}
