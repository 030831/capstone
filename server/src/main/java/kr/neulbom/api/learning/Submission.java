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

/**
 * 답을 한 번 낸 기록. 지우거나 고치지 않고 쌓기만 합니다.
 * <ul>
 *   <li>UNIQUE(item_result_id, blank_seq, attempt_no): 같은 빈칸의 같은 번째 시도가 두 번 저장되지 않음</li>
 *   <li>UNIQUE(client_request_id): 같은 요청이 다시 와도 한 줄만 남음</li>
 * </ul>
 */
@Entity
@Table(name = "submissions")
public class Submission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_result_id", nullable = false)
    private ItemResult itemResult;

    @Column(name = "blank_seq", nullable = false)
    private int blankSeq;

    @Column(name = "attempt_no", nullable = false)
    private int attemptNo;

    @Column(name = "chosen_value", nullable = false)
    private int chosenValue;

    @Column(nullable = false)
    private boolean correct;

    @Column(name = "client_request_id", nullable = false, length = 40)
    private String clientRequestId;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    protected Submission() {
    }

    public Submission(ItemResult itemResult, int blankSeq, int attemptNo, int chosenValue, boolean correct,
            String clientRequestId) {
        this.itemResult = itemResult;
        this.blankSeq = blankSeq;
        this.attemptNo = attemptNo;
        this.chosenValue = chosenValue;
        this.correct = correct;
        this.clientRequestId = clientRequestId;
        this.submittedAt = Instant.now();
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

    public int getAttemptNo() {
        return attemptNo;
    }

    public int getChosenValue() {
        return chosenValue;
    }

    public boolean isCorrect() {
        return correct;
    }

    public String getClientRequestId() {
        return clientRequestId;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }
}
