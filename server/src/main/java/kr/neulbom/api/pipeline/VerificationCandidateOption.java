package kr.neulbom.api.pipeline;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** 검증 통과 후보의 최종 보기 문구 한 줄. */
@Entity
@Table(name = "verification_candidate_options")
public class VerificationCandidateOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "run_id", nullable = false)
    private VerificationRun run;

    @Column(nullable = false)
    private int seq;

    @Column(name = "option_text", nullable = false, length = 255)
    private String optionText;

    protected VerificationCandidateOption() {
    }

    public VerificationCandidateOption(VerificationRun run, int seq, String optionText) {
        this.run = run;
        this.seq = seq;
        this.optionText = optionText;
    }

    /** 교사 편집으로 보기 문구만 바꿉니다(순서·개수는 그대로라 (run_id, seq) 고유 제약과 부딪치지 않습니다). */
    void changeText(String newText) {
        this.optionText = newText;
    }

    public Long getId() {
        return id;
    }

    public int getSeq() {
        return seq;
    }

    public String getOptionText() {
        return optionText;
    }
}
