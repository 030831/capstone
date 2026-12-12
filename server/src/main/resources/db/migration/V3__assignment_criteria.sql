-- =====================================================================
-- V3: 교사가 정하는 기준(활동마다 하나, 정하지 않아도 됨)
--
-- assignment_criteria: 교사가 "학생에게 준 활동" 하나에 정한 기준과 복습 간격.
--   basis                CORRECT(맞힌 문항 수) | INDEPENDENT_CORRECT(맞혔고 사람의 도움이 "혼자 풂"으로 기록된 문항 수)
--   min_items            몇 문항 이상인 회차를 셀지(1 이상, 그 묶음의 문항 수 이하 — 서버가 검사)
--   consecutive_sessions 그런 회차가 몇 번 이어지면 닿은 것으로 볼지(1~10 — 서버가 검사)
--   review_interval_days 복습 간격(일, 1~365). 정하지 않으면 NULL
-- 서비스는 이 기준에 기록이 닿았는지만 알려 줍니다. 판정·활동 자동 변경은 하지 않습니다.
-- 학생 기록 쪽 표이므로 CASCADE 가 없습니다(활동이 지워지지 않게 DB 가 막음).
-- =====================================================================

CREATE TABLE assignment_criteria (
    id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
    assignment_id        BIGINT      NOT NULL,
    basis                VARCHAR(30) NOT NULL COMMENT 'CORRECT | INDEPENDENT_CORRECT',
    min_items            INT         NOT NULL COMMENT '몇 문항 이상',
    consecutive_sessions INT         NOT NULL COMMENT '몇 번 이어서(1 이상)',
    review_interval_days INT         NULL COMMENT '복습 간격(일). 없으면 NULL',
    set_by               BIGINT      NOT NULL COMMENT '마지막으로 기준을 정한 교사',
    updated_at           DATETIME(6) NOT NULL,
    CONSTRAINT uk_assignment_criteria_assignment UNIQUE (assignment_id),
    CONSTRAINT fk_assignment_criteria_assignment FOREIGN KEY (assignment_id) REFERENCES assignments (id),
    CONSTRAINT fk_assignment_criteria_set_by FOREIGN KEY (set_by) REFERENCES teachers (id),
    CONSTRAINT ck_assignment_criteria_min_items CHECK (min_items >= 1),
    CONSTRAINT ck_assignment_criteria_consecutive CHECK (consecutive_sessions >= 1),
    CONSTRAINT ck_assignment_criteria_review CHECK (review_interval_days IS NULL OR review_interval_days >= 1)
) ENGINE = InnoDB COMMENT = '교사가 활동마다 정한 기준과 복습 간격';
