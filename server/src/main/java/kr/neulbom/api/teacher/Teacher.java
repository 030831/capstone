package kr.neulbom.api.teacher;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** 교사 계정. 공개 가입(POST /api/auth/teacher/signup) 또는 {@link TeacherAccountSeeder}(시연 계정)로 만듭니다. */
@Entity
@Table(name = "teachers")
public class Teacher {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 190)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "school_name", length = 100)
    private String schoolName;

    @Column(name = "role_title", length = 60)
    private String roleTitle;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Teacher() {
    }

    /** 공개 가입으로 만드는 교사. */
    public Teacher(String email, String passwordHash, String name, String schoolName, Instant now) {
        this(email, passwordHash, name);
        this.schoolName = schoolName;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public Teacher(String email, String passwordHash, String name) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.name = name;
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getName() {
        return name;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public String getSchoolName() {
        return schoolName;
    }

    public String getRoleTitle() {
        return roleTitle;
    }

    public Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void recordLogin(Instant when) {
        this.lastLoginAt = when;
    }

    public void updateProfile(String name, String schoolName, String roleTitle, Instant when) {
        this.name = name;
        this.schoolName = schoolName;
        this.roleTitle = roleTitle;
        this.updatedAt = when;
    }

    public void changePasswordHash(String passwordHash, Instant when) {
        this.passwordHash = passwordHash;
        this.updatedAt = when;
    }
}
