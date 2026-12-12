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

/** 문항 하나. 빈칸(blanks)은 seq 순서대로 풉니다. */
@Entity
@Table(name = "items")
public class Item {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_set_id", nullable = false)
    private ItemSet itemSet;

    @Column(nullable = false)
    private int seq;

    @Column(nullable = false, length = 10)
    private String label;

    @Column(nullable = false, length = 20)
    private String kind;

    @Column(length = 20)
    private String form;

    @Column(nullable = false, length = 20)
    private String pic;

    @Column(nullable = false, length = 60)
    private String obj;

    /** 한 묶음의 수(빈칸 slot m 의 정답). */
    @Column(name = "per_group", nullable = false)
    private int perGroup;

    /** 묶음 수(빈칸 slot g 의 정답). */
    @Column(name = "group_count", nullable = false)
    private int groupCount;

    @Column(nullable = false, length = 500)
    private String text;

    @Column(nullable = false, length = 30)
    private String role;

    @Column(name = "change_note", nullable = false, length = 100)
    private String changeNote;

    @Column(name = "distractor_note", length = 50)
    private String distractorNote;

    @Column(nullable = false)
    private boolean handle;

    @Column(name = "after_note", length = 30)
    private String afterNote;

    @Column(name = "fact_id", length = 60)
    private String factId;

    @Column(name = "verification_run_id")
    private Long verificationRunId;

    @OneToMany(mappedBy = "item", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("seq ASC")
    private List<ItemBlank> blanks = new ArrayList<>();

    @OneToMany(mappedBy = "item", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("seq ASC")
    private List<ItemHelp> helps = new ArrayList<>();

    protected Item() {
    }

    public Item(ItemSet itemSet, int seq, String label, String kind, String form, String pic, String obj, int perGroup,
            int groupCount, String text, String role, String changeNote, String distractorNote, boolean handle,
            String afterNote) {
        this.itemSet = itemSet;
        this.seq = seq;
        this.label = label;
        this.kind = kind;
        this.form = form;
        this.pic = pic;
        this.obj = obj;
        this.perGroup = perGroup;
        this.groupCount = groupCount;
        this.text = text;
        this.role = role;
        this.changeNote = changeNote;
        this.distractorNote = distractorNote;
        this.handle = handle;
        this.afterNote = afterNote;
    }

    public void addBlank(ItemBlank blank) {
        blanks.add(blank);
    }

    public void addHelp(ItemHelp help) {
        helps.add(help);
    }

    public void setVerificationOrigin(String factId, Long verificationRunId) {
        this.factId = factId;
        this.verificationRunId = verificationRunId;
    }

    public boolean isSafety() {
        return "safety".equals(kind);
    }

    /** 빈칸 번호에 맞는 빈칸. 없으면 null. */
    public ItemBlank blankAt(int blankSeq) {
        return blanks.stream().filter(b -> b.getSeq() == blankSeq).findFirst().orElse(null);
    }

    /**
     * 그 빈칸의 도움말. 빈칸과 같은 번호의 도움말을 쓰고, 도움말이 1개뿐이면 그것을 씁니다.
     * (ws5.src.html 화면의 help[Math.min(빈칸, help.length-1)] 와 같은 결과)
     */
    public String helpFor(int blankSeq) {
        if (helps.isEmpty()) {
            return null;
        }
        if (helps.size() == 1) {
            return helps.get(0).getText();
        }
        return helps.stream().filter(h -> h.getSeq() == blankSeq).map(ItemHelp::getText).findFirst().orElse(null);
    }

    public Long getId() {
        return id;
    }

    public ItemSet getItemSet() {
        return itemSet;
    }

    public int getSeq() {
        return seq;
    }

    public String getLabel() {
        return label;
    }

    public String getKind() {
        return kind;
    }

    public String getForm() {
        return form;
    }

    public String getPic() {
        return pic;
    }

    public String getObj() {
        return obj;
    }

    public int getPerGroup() {
        return perGroup;
    }

    public int getGroupCount() {
        return groupCount;
    }

    public String getText() {
        return text;
    }

    public String getRole() {
        return role;
    }

    public String getChangeNote() {
        return changeNote;
    }

    public String getDistractorNote() {
        return distractorNote;
    }

    public boolean isHandle() {
        return handle;
    }

    public String getAfterNote() {
        return afterNote;
    }

    public String getFactId() {
        return factId;
    }

    public Long getVerificationRunId() {
        return verificationRunId;
    }

    public List<ItemBlank> getBlanks() {
        return blanks;
    }

    public List<ItemHelp> getHelps() {
        return helps;
    }
}
