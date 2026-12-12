package kr.neulbom.api.item;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 묶음(가~마) 한 개의 설명. 값은 ws5.src.html 의 SETS 배열에서 옮겼습니다(seed/units.json). */
@Entity
@Table(name = "units")
public class Unit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 5)
    private String label;

    @Column(nullable = false, length = 30)
    private String place;

    @Column(nullable = false, length = 30)
    private String theme;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(nullable = false, length = 100)
    private String topic;

    @Column(nullable = false, length = 255)
    private String instruction;

    @Column(nullable = false, length = 255)
    private String summary;

    @Column(name = "open_text", nullable = false, length = 255)
    private String openText;

    protected Unit() {
    }

    public Unit(String label, String place, String theme, String title, String topic, String instruction, String summary,
            String openText) {
        this.label = label;
        this.place = place;
        this.theme = theme;
        this.title = title;
        this.topic = topic;
        this.instruction = instruction;
        this.summary = summary;
        this.openText = openText;
    }

    public Long getId() {
        return id;
    }

    public String getLabel() {
        return label;
    }

    public String getPlace() {
        return place;
    }

    public String getTheme() {
        return theme;
    }

    public String getTitle() {
        return title;
    }

    public String getTopic() {
        return topic;
    }

    public String getInstruction() {
        return instruction;
    }

    public String getSummary() {
        return summary;
    }

    public String getOpenText() {
        return openText;
    }
}
