-- =====================================================================
-- V8: 교사 실시간 관제·학생 관리 — 관찰 한 줄 메모
--
-- observation_notes: 교사가 학생(선택적으로 회차·문항)에 남기는 200자 이내 한 줄 메모.
--   삭제는 소프트 삭제(deleted_at). 학생 앱 응답에는 절대 들어가지 않습니다(교사 전용).
--   학급 이름·입장 코드 변경과 학생 PATCH 는 기존 열(classrooms.name/join_code, students.*)만 바꾸므로 스키마 변경이 없습니다.
--
-- 시각 열은 V1~V7 과 같은 DATETIME(6). 규칙: 정수형은 INT/BIGINT, 문자열은 VARCHAR.
-- =====================================================================

CREATE TABLE observation_notes (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    teacher_id BIGINT       NOT NULL COMMENT '메모를 쓴 교사',
    student_id BIGINT       NOT NULL,
    session_id BIGINT       NULL COMMENT '관련 회차(선택)',
    item_id    BIGINT       NULL COMMENT '관련 문항(선택, 그 회차 묶음의 문항)',
    note       VARCHAR(200) NOT NULL,
    created_at DATETIME(6)  NOT NULL,
    deleted_at DATETIME(6)  NULL COMMENT '소프트 삭제 시각',
    CONSTRAINT fk_observation_notes_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id),
    CONSTRAINT fk_observation_notes_student FOREIGN KEY (student_id) REFERENCES students (id),
    CONSTRAINT fk_observation_notes_session FOREIGN KEY (session_id) REFERENCES attempt_sessions (id),
    CONSTRAINT fk_observation_notes_item FOREIGN KEY (item_id) REFERENCES items (id)
) ENGINE = InnoDB COMMENT = '교사의 관찰 한 줄 메모(교사 전용)';

CREATE INDEX idx_observation_notes_student_created ON observation_notes (student_id, created_at);
