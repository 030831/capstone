package kr.neulbom.api.learning;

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
import kr.neulbom.api.item.Item;
import kr.neulbom.api.teacher.Teacher;

/**
 * 회차 안에서 문항 하나의 현재 결과. 회차를 시작할 때 문항마다 한 줄씩 만듭니다(UNIQUE(session_id, item_id)).
 * 태블릿(WEB) 회차는 제출 기록(submissions)이, 종이(PAPER) 회차는 교사가 옮겨 적은 값(paper_answers)이 원본이고,
 * 이 표의 상태·빈칸 값은 그 기록을 요약한 값입니다({@link GradingRules}).
 * <p>support_level(사람의 도움, 교사가 관찰해 기록)은 hint_opened(화면 도움말이 열렸는지)와 따로 움직입니다.
 * 한쪽을 바꾸는 메서드는 다른 쪽을 건드리지 않습니다.
 */
@Entity
@Table(name = "item_results")
public class ItemResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private AttemptSession session;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ItemResultStatus status;

    /** 지금 풀 빈칸 번호(0부터). 다 맞히면 빈칸 수와 같아집니다. */
    @Column(name = "current_blank", nullable = false)
    private int currentBlank;

    @Column(name = "wrong_count", nullable = false)
    private int wrongCount;

    /** 화면이 센 "그림을 누른 횟수"의 가장 큰 값. */
    @Column(name = "tap_count", nullable = false)
    private int tapCount;

    @Column(name = "hint_opened", nullable = false)
    private boolean hintOpened;

    @Enumerated(EnumType.STRING)
    @Column(name = "support_level", nullable = false, length = 20)
    private SupportLevel supportLevel;

    /** 관찰을 기록한 교사. NOT_OBSERVED 면 null. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "observed_by")
    private Teacher observedBy;

    /** 관찰을 기록한 시각. NOT_OBSERVED 면 null. */
    @Column(name = "observed_at")
    private Instant observedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected ItemResult() {
    }

    /** 아직 아무것도 안 푼 상태. */
    public ItemResult(AttemptSession session, Item item) {
        this.session = session;
        this.item = item;
        this.status = ItemResultStatus.IN_PROGRESS;
        this.currentBlank = 0;
        this.wrongCount = 0;
        this.tapCount = 0;
        this.hintOpened = false;
        this.supportLevel = SupportLevel.NOT_OBSERVED;
        this.updatedAt = Instant.now();
    }

    /** 채점 결과로 요약 값을 바꿉니다. 그림 누른 횟수는 지금 값과 화면이 보낸 값 중 큰 값을 남깁니다. */
    public void update(GradingRules.Outcome outcome, int reportedTapCount) {
        this.status = outcome.itemStatus();
        this.currentBlank = outcome.currentBlank();
        this.wrongCount = outcome.wrongCount();
        this.hintOpened = outcome.hintOpened();
        this.tapCount = Math.max(this.tapCount, reportedTapCount);
        this.updatedAt = Instant.now();
    }

    /**
     * 종이 회차: 교사가 옮겨 적은 값을 채점한 결과로 상태를 바꿉니다.
     * 틀린 횟수·그림 누른 횟수·화면 도움말은 종이에서는 "해당 없음"이라 0/false 그대로 둡니다(교사용 응답에서는 null 로 보냄).
     */
    public void updateFromPaper(GradingRules.PaperOutcome outcome) {
        this.status = outcome.itemStatus();
        this.currentBlank = outcome.currentBlank();
        this.updatedAt = Instant.now();
    }

    /**
     * 사람의 도움 관찰을 기록합니다. NOT_OBSERVED 로 되돌리면 누가·언제도 비웁니다.
     * hint_opened(화면 도움말)는 바꾸지 않습니다.
     */
    public void recordSupport(SupportLevel level, Teacher teacher) {
        this.supportLevel = level;
        if (level == SupportLevel.NOT_OBSERVED) {
            this.observedBy = null;
            this.observedAt = null;
        } else {
            this.observedBy = teacher;
            this.observedAt = Instant.now();
        }
    }

    public boolean isCorrect() {
        return status == ItemResultStatus.CORRECT;
    }

    public Long getId() {
        return id;
    }

    public AttemptSession getSession() {
        return session;
    }

    public Item getItem() {
        return item;
    }

    public ItemResultStatus getStatus() {
        return status;
    }

    public int getCurrentBlank() {
        return currentBlank;
    }

    public int getWrongCount() {
        return wrongCount;
    }

    public int getTapCount() {
        return tapCount;
    }

    public boolean isHintOpened() {
        return hintOpened;
    }

    public SupportLevel getSupportLevel() {
        return supportLevel;
    }

    public Teacher getObservedBy() {
        return observedBy;
    }

    public Instant getObservedAt() {
        return observedAt;
    }
}
