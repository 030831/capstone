package kr.neulbom.api.pipeline;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;

/**
 * 닫힌 공식 근거 사실(특수교육 교육과정 성취기준, 행안부·질병관리청 안전수칙 등).
 * 생성 모델은 이 표에 등록된 factId 안에서만 문항을 생성할 수 있습니다.
 */
@Entity
@Table(name = "fact_sources")
public class FactSource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "fact_id", nullable = false, length = 60)
    private String factId;

    @Column(name = "source_org", nullable = false, length = 100)
    private String sourceOrg;

    @Column(name = "standard_code", nullable = false, length = 60)
    private String standardCode;

    @Column(nullable = false, length = 30)
    private String category;

    @Column(name = "fact_text", nullable = false, length = 500)
    private String factText;

    @Column(name = "safe_action_hint", length = 255)
    private String safeActionHint;

    @Column(name = "danger_action_hint", length = 255)
    private String dangerActionHint;

    @Column(name = "risk_flag", nullable = false, length = 1)
    private String riskFlag;

    @Column(name = "allowed_image_tags", nullable = false, length = 500)
    private String allowedImageTags;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected FactSource() {
    }

    public FactSource(String factId, String sourceOrg, String standardCode, String category, String factText,
            String safeActionHint, String dangerActionHint, String riskFlag, List<String> allowedImageTags,
            Instant createdAt) {
        this.factId = factId;
        this.sourceOrg = sourceOrg;
        this.standardCode = standardCode;
        this.category = category;
        this.factText = factText;
        this.safeActionHint = safeActionHint;
        this.dangerActionHint = dangerActionHint;
        this.riskFlag = "Y".equalsIgnoreCase(riskFlag) ? "Y" : "N";
        this.allowedImageTags = allowedImageTags == null ? "" : String.join(",", allowedImageTags);
        this.createdAt = createdAt;
    }

    /** 허용 그림 태그를 바꿉니다(시작 시 시드와 맞추는 동기화용). 바뀌었으면 true. */
    public boolean replaceAllowedImageTags(List<String> tags) {
        String joined = tags == null ? "" : String.join(",", tags);
        if (joined.equals(this.allowedImageTags)) {
            return false;
        }
        this.allowedImageTags = joined;
        return true;
    }

    public Long getId() {
        return id;
    }

    public String getFactId() {
        return factId;
    }

    public String getSourceOrg() {
        return sourceOrg;
    }

    public String getStandardCode() {
        return standardCode;
    }

    public String getCategory() {
        return category;
    }

    public String getFactText() {
        return factText;
    }

    public String getSafeActionHint() {
        return safeActionHint;
    }

    public String getDangerActionHint() {
        return dangerActionHint;
    }

    public String getRiskFlag() {
        return riskFlag;
    }

    public boolean isRisky() {
        return "Y".equalsIgnoreCase(riskFlag);
    }

    public String getAllowedImageTags() {
        return allowedImageTags;
    }

    public List<String> allowedImageTagList() {
        if (allowedImageTags == null || allowedImageTags.isBlank()) {
            return List.of();
        }
        return Arrays.stream(allowedImageTags.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    public List<String> dangerActionHints() {
        if (dangerActionHint == null || dangerActionHint.isBlank()) {
            return List.of();
        }
        return Arrays.stream(dangerActionHint.split("\\|"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
