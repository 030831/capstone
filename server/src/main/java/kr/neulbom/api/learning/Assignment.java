package kr.neulbom.api.learning;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import kr.neulbom.api.classroom.Classroom;
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.item.ItemSet;
import kr.neulbom.api.teacher.Teacher;

/** 교사가 학생 한 명에게 문항 묶음 한 벌을 준 것. 같은 학생에게 같은 묶음은 한 번만 줍니다(UNIQUE). */
@Entity
@Table(name = "assignments")
public class Assignment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "classroom_id", nullable = false)
    private Classroom classroom;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_set_id", nullable = false)
    private ItemSet itemSet;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assigned_by", nullable = false)
    private Teacher assignedBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AssignmentStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Assignment() {
    }

    public Assignment(Student student, ItemSet itemSet, Teacher assignedBy) {
        this.classroom = student.getClassroom();
        this.student = student;
        this.itemSet = itemSet;
        this.assignedBy = assignedBy;
        this.status = AssignmentStatus.ACTIVE;
        this.createdAt = Instant.now();
    }

    public boolean isClosed() {
        return status == AssignmentStatus.CLOSED;
    }

    public Long getId() {
        return id;
    }

    public Classroom getClassroom() {
        return classroom;
    }

    public Student getStudent() {
        return student;
    }

    public ItemSet getItemSet() {
        return itemSet;
    }

    public AssignmentStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
