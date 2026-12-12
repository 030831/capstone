package kr.neulbom.api.item;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 그림 메타데이터(이름, 종류, 그림 속 물건 수, 파일 이름). 그림 파일을 내려 주는 기능은 이번 범위가 아닙니다. */
@Entity
@Table(name = "assets")
public class Asset {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(nullable = false, length = 20)
    private String kind;

    @Column(name = "object_count")
    private Integer objectCount;

    @Column(name = "file_name", nullable = false, length = 100)
    private String fileName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ApprovalStatus status;

    protected Asset() {
    }

    public Asset(String name, String kind, Integer objectCount, String fileName, ApprovalStatus status) {
        this.name = name;
        this.kind = kind;
        this.objectCount = objectCount;
        this.fileName = fileName;
        this.status = status;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getKind() {
        return kind;
    }

    public Integer getObjectCount() {
        return objectCount;
    }

    public String getFileName() {
        return fileName;
    }

    public ApprovalStatus getStatus() {
        return status;
    }
}
