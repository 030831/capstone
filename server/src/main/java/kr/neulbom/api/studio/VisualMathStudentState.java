package kr.neulbom.api.studio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 교사별 시각 수학 스튜디오 학생의 현재 출제·처방 상태. */
@Entity
@Table(name = "visual_math_student_states")
public class VisualMathStudentState {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "teacher_id", nullable = false)
    private long teacherId;

    @Column(name = "student_key", nullable = false, length = 40)
    private String studentKey;

    @Column(name = "alias", nullable = false, length = 40)
    private String alias;

    @Column(name = "grade_label", nullable = false, length = 40)
    private String gradeLabel;

    @Column(name = "theme_id", nullable = false, length = 30)
    private String themeId;

    @Column(name = "standard_code", nullable = false, length = 30)
    private String standardCode;

    @Column(name = "level_num", nullable = false)
    private int levelNum;

    @Column(name = "seed_num", nullable = false)
    private int seedNum;

    @Column(name = "n_max")
    private Integer nMax;

    @Column(name = "favorites_json", nullable = false, length = 300)
    private String favoritesJson;

    @Column(name = "latest_history_json", nullable = false, columnDefinition = "TEXT")
    private String latestHistoryJson;

    @Column(name = "session_count", nullable = false)
    private int sessionCount;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected VisualMathStudentState() {
    }

    public VisualMathStudentState(
            long teacherId,
            String studentKey,
            String alias,
            String gradeLabel,
            String themeId,
            String standardCode,
            int levelNum,
            int seedNum,
            Integer nMax,
            String favoritesJson,
            String latestHistoryJson,
            int sessionCount,
            Instant updatedAt) {
        this.teacherId = teacherId;
        this.studentKey = studentKey;
        this.alias = alias;
        this.gradeLabel = gradeLabel;
        this.themeId = themeId;
        this.standardCode = standardCode;
        this.levelNum = levelNum;
        this.seedNum = seedNum;
        this.nMax = nMax;
        this.favoritesJson = favoritesJson;
        this.latestHistoryJson = latestHistoryJson;
        this.sessionCount = sessionCount;
        this.updatedAt = updatedAt;
    }

    public void updatePrescription(
            String alias,
            String gradeLabel,
            String themeId,
            String standardCode,
            int levelNum,
            int seedNum,
            Integer nMax,
            String favoritesJson,
            Instant when) {
        if (alias != null && !alias.isBlank()) {
            this.alias = alias;
        }
        if (gradeLabel != null && !gradeLabel.isBlank()) {
            this.gradeLabel = gradeLabel;
        }
        this.themeId = themeId;
        this.standardCode = standardCode;
        this.levelNum = levelNum;
        this.seedNum = seedNum;
        this.nMax = nMax;
        this.favoritesJson = favoritesJson;
        this.updatedAt = when;
    }

    public void applyCompletedSession(
            String themeId,
            String standardCode,
            int levelNum,
            int seedNum,
            Integer nMax,
            String favoritesJson,
            String latestHistoryJson,
            Instant when) {
        this.themeId = themeId;
        this.standardCode = standardCode;
        this.levelNum = levelNum;
        this.seedNum = seedNum;
        this.nMax = nMax;
        this.favoritesJson = favoritesJson;
        this.latestHistoryJson = latestHistoryJson;
        this.sessionCount = this.sessionCount + 1;
        this.updatedAt = when;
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

    public String getAlias() {
        return alias;
    }

    public String getGradeLabel() {
        return gradeLabel;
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

    public Integer getNMax() {
        return nMax;
    }

    public String getFavoritesJson() {
        return favoritesJson;
    }

    public String getLatestHistoryJson() {
        return latestHistoryJson;
    }

    public int getSessionCount() {
        return sessionCount;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
