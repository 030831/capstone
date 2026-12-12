package kr.neulbom.api.classroom;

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

/** 학생. 실명·메모·수준은 저장하지 않고 가명(alias)과 아바타만 둡니다. */
@Entity
@Table(name = "students")
public class Student {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "classroom_id", nullable = false)
    private Classroom classroom;

    @Column(nullable = false, length = 30)
    private String alias;

    @Column(nullable = false, length = 30)
    private String avatar;

    /** 선택 4자리 PIN 의 BCrypt 값. PIN 이 없으면 null. */
    @Column(name = "pin_hash", length = 100)
    private String pinHash;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Student() {
    }

    public Student(Classroom classroom, String alias, String avatar, String pinHash) {
        this.classroom = classroom;
        this.alias = alias;
        this.avatar = avatar;
        this.pinHash = pinHash;
        this.active = true;
        this.createdAt = Instant.now();
    }

    public void changeAlias(String newAlias) {
        this.alias = newAlias;
    }

    public void changeAvatar(String newAvatar) {
        this.avatar = newAvatar;
    }

    /** 새 PIN 의 BCrypt 값. null 이면 PIN 을 없앱니다. */
    public void changePinHash(String newPinHash) {
        this.pinHash = newPinHash;
    }

    /** false = 보관(학생 앱에서 숨김, 기록은 그대로), true = 복원. */
    public void changeActive(boolean newActive) {
        this.active = newActive;
    }

    public boolean hasPin() {
        return pinHash != null;
    }

    public Long getId() {
        return id;
    }

    public Classroom getClassroom() {
        return classroom;
    }

    public String getAlias() {
        return alias;
    }

    public String getAvatar() {
        return avatar;
    }

    public String getPinHash() {
        return pinHash;
    }

    public boolean isActive() {
        return active;
    }
}
