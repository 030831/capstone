-- =====================================================================
-- V2: 종이로 푼 결과 입력 + 사람의 도움 관찰 기록
--
-- 1) paper_answers: 종이 회차에서 교사가 옮겨 적은 빈칸별 값. 같은 회차·문항·빈칸은 한 줄만(UNIQUE),
--    다시 입력하면 줄이 늘지 않고 값이 바뀝니다. 학생 기록이므로 CASCADE 가 없습니다.
-- 2) item_results.status 에 INCORRECT(종이에 적은 값 중 틀린 것이 있음)를 씁니다. 열이 VARCHAR 라 주석만 바꿉니다.
-- 3) item_results.support_level 에 MODELED(시범을 보임)를 씁니다. 관찰한 교사와 시각 열을 더합니다.
--    화면 도움말(hint_opened)과 사람의 도움(support_level)은 서로 다른 정보입니다.
-- =====================================================================

CREATE TABLE paper_answers (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    item_result_id BIGINT      NOT NULL,
    blank_seq      INT         NOT NULL COMMENT '빈칸 번호(0부터)',
    written_value  INT         NULL COMMENT '종이에 적은 값(적지 않았으면 NULL)',
    correct        BOOLEAN     NOT NULL COMMENT '서버가 채점한 결과(적지 않았으면 FALSE)',
    entered_by     BIGINT      NOT NULL COMMENT '마지막으로 입력한 교사',
    updated_at     DATETIME(6) NOT NULL,
    CONSTRAINT uk_paper_answers_result_blank UNIQUE (item_result_id, blank_seq),
    CONSTRAINT fk_paper_answers_item_result FOREIGN KEY (item_result_id) REFERENCES item_results (id),
    CONSTRAINT fk_paper_answers_entered_by FOREIGN KEY (entered_by) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '종이 회차에서 교사가 옮겨 적은 빈칸별 값';

ALTER TABLE item_results
    MODIFY COLUMN status VARCHAR(20) NOT NULL COMMENT 'IN_PROGRESS | CORRECT | INCORRECT(종이 회차에서 틀린 값이 적혀 있음)',
    MODIFY COLUMN support_level VARCHAR(20) NOT NULL DEFAULT 'NOT_OBSERVED'
        COMMENT 'NOT_OBSERVED(관찰 기록 없음) | INDEPENDENT(혼자 풂) | VERBAL(말로 안내함) | MODELED(시범을 보임)',
    ADD COLUMN observed_by BIGINT NULL COMMENT '관찰을 기록한 교사(NOT_OBSERVED 면 NULL)' AFTER support_level,
    ADD COLUMN observed_at DATETIME(6) NULL COMMENT '관찰을 기록한 시각(NOT_OBSERVED 면 NULL)' AFTER observed_by,
    ADD CONSTRAINT fk_item_results_observed_by FOREIGN KEY (observed_by) REFERENCES teachers (id);
