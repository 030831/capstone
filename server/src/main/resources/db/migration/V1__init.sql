-- =====================================================================
-- 늘봄 곱셈 활동 서버 초기 스키마 (MySQL 8.4, utf8mb4)
-- 표 14개. JSON 열은 쓰지 않고 모두 정규화했습니다.
--
-- ON DELETE CASCADE 는 "문항 내부"(items → 빈칸/보기/도움말)에만 씁니다.
-- 학생 기록(assignments, attempt_sessions, item_results, submissions)에서
-- 문항·학생·학급으로 가는 FK 는 CASCADE 가 없어서, 기록이 남아 있으면 DB 가 삭제를 막습니다.
-- =====================================================================

-- ---------- 교사 / 학급 / 학생 ----------
CREATE TABLE teachers (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    email         VARCHAR(190) NOT NULL,
    password_hash VARCHAR(100) NOT NULL COMMENT 'BCrypt',
    name          VARCHAR(50)  NOT NULL,
    created_at    DATETIME(6)  NOT NULL,
    CONSTRAINT uk_teachers_email UNIQUE (email)
) ENGINE = InnoDB COMMENT = '교사 계정(공개 가입 없음)';

CREATE TABLE classrooms (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    teacher_id BIGINT      NOT NULL,
    name       VARCHAR(50) NOT NULL,
    join_code  VARCHAR(6)  NOT NULL COMMENT '학생 접속용 학급 코드 6자',
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_classrooms_join_code UNIQUE (join_code),
    CONSTRAINT fk_classrooms_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '학급';

CREATE TABLE students (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    classroom_id BIGINT       NOT NULL,
    alias        VARCHAR(30)  NOT NULL COMMENT '가명(실명은 저장하지 않음)',
    avatar       VARCHAR(30)  NOT NULL,
    pin_hash     VARCHAR(100) NULL COMMENT '선택 4자리 PIN(BCrypt)',
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   DATETIME(6)  NOT NULL,
    CONSTRAINT uk_students_classroom_alias UNIQUE (classroom_id, alias),
    CONSTRAINT fk_students_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms (id)
) ENGINE = InnoDB COMMENT = '학생';

-- ---------- 문항 ----------
CREATE TABLE units (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    label       VARCHAR(5)   NOT NULL COMMENT '가~마',
    place       VARCHAR(30)  NOT NULL,
    theme       VARCHAR(30)  NOT NULL,
    title       VARCHAR(100) NOT NULL,
    topic       VARCHAR(100) NOT NULL,
    instruction VARCHAR(255) NOT NULL,
    summary     VARCHAR(255) NOT NULL,
    open_text   VARCHAR(255) NOT NULL,
    CONSTRAINT uk_units_label UNIQUE (label)
) ENGINE = InnoDB COMMENT = '묶음(가~마) 설명';

CREATE TABLE item_sets (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    unit_id     BIGINT      NOT NULL,
    code        VARCHAR(30) NOT NULL COMMENT '예: mult-가, mult-가-v, mult-다-2',
    dan         INT         NULL COMMENT '곱셈구구 단(없으면 NULL)',
    variant     BOOLEAN     NOT NULL,
    status      VARCHAR(20) NOT NULL COMMENT 'DRAFT | APPROVED',
    approved_by BIGINT      NULL,
    approved_at DATETIME(6) NULL,
    created_at  DATETIME(6) NOT NULL,
    CONSTRAINT uk_item_sets_code UNIQUE (code),
    CONSTRAINT fk_item_sets_unit FOREIGN KEY (unit_id) REFERENCES units (id),
    CONSTRAINT fk_item_sets_approved_by FOREIGN KEY (approved_by) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '문항 묶음 한 벌(묶음 + 단 + 변형)';

CREATE TABLE items (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_set_id     BIGINT       NOT NULL,
    seq             INT          NOT NULL COMMENT '묶음 안 순서(0부터)',
    label           VARCHAR(10)  NOT NULL COMMENT '예: 가1',
    kind            VARCHAR(20)  NOT NULL,
    form            VARCHAR(20)  NULL,
    pic             VARCHAR(20)  NOT NULL,
    obj             VARCHAR(30)  NOT NULL,
    per_group       INT          NOT NULL COMMENT '한 묶음의 수',
    group_count     INT          NOT NULL COMMENT '묶음 수',
    text            VARCHAR(255) NOT NULL,
    role            VARCHAR(30)  NOT NULL,
    change_note     VARCHAR(100) NOT NULL,
    distractor_note VARCHAR(50)  NULL,
    handle          BOOLEAN      NOT NULL,
    after_note      VARCHAR(30)  NULL,
    CONSTRAINT uk_items_set_seq UNIQUE (item_set_id, seq),
    CONSTRAINT fk_items_item_set FOREIGN KEY (item_set_id) REFERENCES item_sets (id)
) ENGINE = InnoDB COMMENT = '문항';

CREATE TABLE item_blanks (
    id      BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_id BIGINT     NOT NULL,
    seq     INT        NOT NULL COMMENT '푸는 순서(0부터)',
    slot    VARCHAR(1) NOT NULL COMMENT 'm(한 묶음의 수) | g(묶음 수) | b(모두)',
    answer  INT        NOT NULL,
    CONSTRAINT uk_item_blanks_item_seq UNIQUE (item_id, seq),
    CONSTRAINT fk_item_blanks_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = '문항의 빈칸';

CREATE TABLE item_blank_options (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    blank_id   BIGINT      NOT NULL,
    seq        INT         NOT NULL,
    value      INT         NOT NULL,
    error_code VARCHAR(30) NULL COMMENT '오답 유형(다음 작업에서 채움)',
    CONSTRAINT uk_item_blank_options_blank_seq UNIQUE (blank_id, seq),
    CONSTRAINT fk_item_blank_options_blank FOREIGN KEY (blank_id) REFERENCES item_blanks (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = '빈칸의 보기';

CREATE TABLE item_helps (
    id      BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_id BIGINT       NOT NULL,
    seq     INT          NOT NULL COMMENT '같은 번호의 빈칸에 쓰는 도움말(1개뿐이면 모든 빈칸에 씀)',
    text    VARCHAR(255) NOT NULL,
    CONSTRAINT uk_item_helps_item_seq UNIQUE (item_id, seq),
    CONSTRAINT fk_item_helps_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = '문항 도움말';

CREATE TABLE assets (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    name         VARCHAR(60)  NOT NULL,
    kind         VARCHAR(20)  NOT NULL,
    object_count INT          NULL COMMENT '그림 속 물건 수(없으면 NULL)',
    file_name    VARCHAR(100) NOT NULL,
    status       VARCHAR(20)  NOT NULL COMMENT 'DRAFT | APPROVED',
    CONSTRAINT uk_assets_name UNIQUE (name)
) ENGINE = InnoDB COMMENT = '그림 메타데이터(파일 제공은 하지 않음)';

-- ---------- 학생 기록 (CASCADE 없음) ----------
CREATE TABLE assignments (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    classroom_id BIGINT      NOT NULL,
    student_id   BIGINT      NOT NULL,
    item_set_id  BIGINT      NOT NULL,
    assigned_by  BIGINT      NOT NULL,
    status       VARCHAR(20) NOT NULL COMMENT 'ACTIVE | CLOSED',
    created_at   DATETIME(6) NOT NULL,
    CONSTRAINT uk_assignments_student_item_set UNIQUE (student_id, item_set_id),
    CONSTRAINT fk_assignments_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms (id),
    CONSTRAINT fk_assignments_student FOREIGN KEY (student_id) REFERENCES students (id),
    CONSTRAINT fk_assignments_item_set FOREIGN KEY (item_set_id) REFERENCES item_sets (id),
    CONSTRAINT fk_assignments_assigned_by FOREIGN KEY (assigned_by) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '학생에게 준 활동';

CREATE TABLE attempt_sessions (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    assignment_id BIGINT      NOT NULL,
    student_id    BIGINT      NOT NULL,
    item_set_id   BIGINT      NOT NULL,
    medium        VARCHAR(10) NOT NULL COMMENT 'WEB | PAPER',
    status        VARCHAR(20) NOT NULL COMMENT 'IN_PROGRESS | COMPLETED',
    self_report   VARCHAR(10) NULL COMMENT 'ALONE | HELPED',
    started_at    DATETIME(6) NOT NULL,
    completed_at  DATETIME(6) NULL,
    CONSTRAINT fk_attempt_sessions_assignment FOREIGN KEY (assignment_id) REFERENCES assignments (id),
    CONSTRAINT fk_attempt_sessions_student FOREIGN KEY (student_id) REFERENCES students (id),
    CONSTRAINT fk_attempt_sessions_item_set FOREIGN KEY (item_set_id) REFERENCES item_sets (id)
) ENGINE = InnoDB COMMENT = '풀이 회차';

CREATE TABLE item_results (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    session_id    BIGINT      NOT NULL,
    item_id       BIGINT      NOT NULL,
    status        VARCHAR(20) NOT NULL COMMENT 'IN_PROGRESS | CORRECT',
    current_blank INT         NOT NULL COMMENT '지금 풀 빈칸 번호(0부터). 다 맞히면 빈칸 수와 같음',
    wrong_count   INT         NOT NULL,
    tap_count     INT         NOT NULL,
    hint_opened   BOOLEAN     NOT NULL,
    support_level VARCHAR(20) NOT NULL DEFAULT 'NOT_OBSERVED' COMMENT 'NOT_OBSERVED | INDEPENDENT | VERBAL',
    updated_at    DATETIME(6) NOT NULL,
    CONSTRAINT uk_item_results_session_item UNIQUE (session_id, item_id),
    CONSTRAINT fk_item_results_session FOREIGN KEY (session_id) REFERENCES attempt_sessions (id),
    CONSTRAINT fk_item_results_item FOREIGN KEY (item_id) REFERENCES items (id)
) ENGINE = InnoDB COMMENT = '회차 안 문항별 결과';

CREATE TABLE submissions (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_result_id    BIGINT      NOT NULL,
    blank_seq         INT         NOT NULL,
    attempt_no        INT         NOT NULL COMMENT '같은 빈칸에서 몇 번째 시도인지(1부터)',
    chosen_value      INT         NOT NULL,
    correct           BOOLEAN     NOT NULL,
    client_request_id VARCHAR(40) NOT NULL COMMENT '화면이 만든 요청 번호(같은 요청이 다시 와도 한 번만 기록)',
    submitted_at      DATETIME(6) NOT NULL,
    CONSTRAINT uk_submissions_attempt UNIQUE (item_result_id, blank_seq, attempt_no),
    CONSTRAINT uk_submissions_client_request UNIQUE (client_request_id),
    CONSTRAINT fk_submissions_item_result FOREIGN KEY (item_result_id) REFERENCES item_results (id)
) ENGINE = InnoDB COMMENT = '답 제출 한 번 = 한 줄';
