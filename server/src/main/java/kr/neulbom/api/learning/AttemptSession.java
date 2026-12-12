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
import kr.neulbom.api.classroom.Student;
import kr.neulbom.api.item.ItemSet;

/** 풀이 회차. 한 활동을 여러 번 풀 수 있고, 한 번 풀 때마다 회차가 하나 생깁니다. */
@Entity
@Table(name = "attempt_sessions")
public class AttemptSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assignment_id", nullable = false)
    private Assignment assignment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_set_id", nullable = false)
    private ItemSet itemSet;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Medium medium;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SessionStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "self_report", length = 10)
    private SelfReport selfReport;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    protected AttemptSession() {
    }

    /** 태블릿(WEB) 회차를 새로 시작합니다. */
    public static AttemptSession startWeb(Assignment assignment) {
        return start(assignment, Medium.WEB);
    }

    /** 종이(PAPER) 회차를 새로 만듭니다. 교사가 결과를 옮겨 적고 마칩니다. 부를 때마다 새 회차입니다. */
    public static AttemptSession startPaper(Assignment assignment) {
        return start(assignment, Medium.PAPER);
    }

    private static AttemptSession start(Assignment assignment, Medium medium) {
        AttemptSession s = new AttemptSession();
        s.assignment = assignment;
        s.student = assignment.getStudent();
        s.itemSet = assignment.getItemSet();
        s.medium = medium;
        s.status = SessionStatus.IN_PROGRESS;
        s.startedAt = Instant.now();
        return s;
    }

    public void complete(SelfReport selfReport) {
        this.status = SessionStatus.COMPLETED;
        this.selfReport = selfReport;
        this.completedAt = Instant.now();
    }

    public boolean isPaper() {
        return medium == Medium.PAPER;
    }

    public boolean isCompleted() {
        return status == SessionStatus.COMPLETED;
    }

    public Long getId() {
        return id;
    }

    public Assignment getAssignment() {
        return assignment;
    }

    public Student getStudent() {
        return student;
    }

    public ItemSet getItemSet() {
        return itemSet;
    }

    public Medium getMedium() {
        return medium;
    }

    public SessionStatus getStatus() {
        return status;
    }

    public SelfReport getSelfReport() {
        return selfReport;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }
}
