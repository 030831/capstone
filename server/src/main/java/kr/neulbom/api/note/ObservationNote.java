package kr.neulbom.api.note;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 교사의 관찰 한 줄 메모(교사 전용, 학생 앱 응답에는 나오지 않음). 삭제는 소프트 삭제(deletedAt)입니다.
 * 다른 표와 달리 연관 객체 대신 번호만 들고 있습니다(조회는 서비스가 소유권을 확인한 뒤 번호로 합니다).
 */
@Entity
@Table(name = "observation_notes")
public class ObservationNote {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "teacher_id", nullable = false)
    private long teacherId;

    @Column(name = "student_id", nullable = false)
    private long studentId;

    @Column(name = "session_id")
    private Long sessionId;

    @Column(name = "item_id")
    private Long itemId;

    @Column(name = "note", nullable = false, length = 200)
    private String note;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected ObservationNote() {
    }

    public ObservationNote(long teacherId, long studentId, Long sessionId, Long itemId, String note, Instant createdAt) {
        this.teacherId = teacherId;
        this.studentId = studentId;
        this.sessionId = sessionId;
        this.itemId = itemId;
        this.note = note;
        this.createdAt = createdAt;
    }

    public void softDelete(Instant when) {
        this.deletedAt = when;
    }

    public Long getId() {
        return id;
    }

    public long getTeacherId() {
        return teacherId;
    }

    public long getStudentId() {
        return studentId;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public Long getItemId() {
        return itemId;
    }

    public String getNote() {
        return note;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }
}
