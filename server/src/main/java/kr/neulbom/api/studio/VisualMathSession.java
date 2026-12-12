package kr.neulbom.api.studio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 시각 수학 스튜디오 완료 회차(태블릿 WEB 또는 종이 PAPER) 영속 엔티티. */
@Entity
@Table(name = "visual_math_sessions")
public class VisualMathSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "teacher_id", nullable = false)
    private long teacherId;

    @Column(name = "student_key", nullable = false, length = 40)
    private String studentKey;

    @Column(name = "medium", nullable = false, length = 16)
    private String medium;

    @Column(name = "theme_id", nullable = false, length = 30)
    private String themeId;

    @Column(name = "standard_code", nullable = false, length = 30)
    private String standardCode;

    @Column(name = "level_num", nullable = false)
    private int levelNum;

    @Column(name = "seed_num", nullable = false)
    private int seedNum;

    @Column(name = "dsl_sha256", nullable = false, length = 64)
    private String dslSha256;

    @Column(name = "first_try_correct", nullable = false)
    private int firstTryCorrect;

    @Column(name = "solo_count", nullable = false)
    private int soloCount;

    @Column(name = "verbal_count", nullable = false)
    private int verbalCount;

    @Column(name = "modeled_count", nullable = false)
    private int modeledCount;

    @Column(name = "diagnosed_cause", nullable = false, length = 50)
    private String diagnosedCause;

    @Column(name = "recommended_move", nullable = false, length = 30)
    private String recommendedMove;

    @Column(name = "attempts_json", nullable = false, columnDefinition = "TEXT")
    private String attemptsJson;

    @Column(name = "record_sentences_json", nullable = false, columnDefinition = "TEXT")
    private String recordSentencesJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected VisualMathSession() {
    }

    public VisualMathSession(
            long teacherId,
            String studentKey,
            String medium,
            String themeId,
            String standardCode,
            int levelNum,
            int seedNum,
            String dslSha256,
            int firstTryCorrect,
            int soloCount,
            int verbalCount,
            int modeledCount,
            String diagnosedCause,
            String recommendedMove,
            String attemptsJson,
            String recordSentencesJson,
            Instant createdAt) {
        this.teacherId = teacherId;
        this.studentKey = studentKey;
        this.medium = medium;
        this.themeId = themeId;
        this.standardCode = standardCode;
        this.levelNum = levelNum;
        this.seedNum = seedNum;
        this.dslSha256 = dslSha256;
        this.firstTryCorrect = firstTryCorrect;
        this.soloCount = soloCount;
        this.verbalCount = verbalCount;
        this.modeledCount = modeledCount;
        this.diagnosedCause = diagnosedCause;
        this.recommendedMove = recommendedMove;
        this.attemptsJson = attemptsJson;
        this.recordSentencesJson = recordSentencesJson;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public long getTeacherId() {
        return teacherId;
    }

    public String getStudentKey() {
        return studentKey;
    }

    public String getMedium() {
        return medium;
    }

    public String getThemeId() {
        return themeId;
    }

    public String getStandardCode() {
        return standardCode;
    }

    public int getLevelNum() {
        return levelNum;
    }

    public int getSeedNum() {
        return seedNum;
    }

    public String getDslSha256() {
        return dslSha256;
    }

    public int getFirstTryCorrect() {
        return firstTryCorrect;
    }

    public int getSoloCount() {
        return soloCount;
    }

    public int getVerbalCount() {
        return verbalCount;
    }

    public int getModeledCount() {
        return modeledCount;
    }

    public String getDiagnosedCause() {
        return diagnosedCause;
    }

    public String getRecommendedMove() {
        return recommendedMove;
    }

    public String getAttemptsJson() {
        return attemptsJson;
    }

    public String getRecordSentencesJson() {
        return recordSentencesJson;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
