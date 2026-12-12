-- =====================================================================
-- V9: 검증·출제 스튜디오 — 교사 인라인 문구 다듬기 이력, 맞춤 안전 활동 세트 이름
--
-- 1) verification_runs: 교사가 최종 후보 문구를 다듬었는지(teacher_edited), 적용된 편집 횟수, 마지막 편집 시각.
-- 2) verification_candidate_edits: 편집 시도 1건마다 전·후 후보(JSON)와 1차 코드 규칙 재검사 결과.
--    규칙에 막힌 시도도 applied = FALSE 로 남깁니다(실행의 최종 후보는 그대로).
-- 3) item_sets.title: 교사가 붙인 맞춤 세트 이름(기존 묶음은 NULL).
--
-- 규칙: 정수형은 INT/BIGINT, 문자열은 VARCHAR(전·후 JSON 만 TEXT), 시각은 DATETIME(6).
-- =====================================================================

ALTER TABLE verification_runs
    ADD COLUMN teacher_edited BOOLEAN     NOT NULL DEFAULT FALSE COMMENT '교사가 최종 후보 문구를 다듬었는지',
    ADD COLUMN edit_count     INT         NOT NULL DEFAULT 0 COMMENT '적용된(1차 규칙 통과) 교사 편집 횟수',
    ADD COLUMN last_edited_at DATETIME(6) NULL COMMENT '마지막으로 편집이 적용된 시각';

CREATE TABLE verification_candidate_edits (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    run_id           BIGINT       NOT NULL,
    teacher_id       BIGINT       NOT NULL COMMENT '편집한 교사',
    before_json      TEXT         NOT NULL COMMENT '편집 전 최종 후보(JSON)',
    after_json       TEXT         NOT NULL COMMENT '교사가 보낸 편집본(JSON)',
    applied          BOOLEAN      NOT NULL COMMENT '1차 코드 규칙을 통과해 실행에 반영됐는지',
    rule_status      VARCHAR(20)  NOT NULL COMMENT 'PASSED | FAILED',
    rule_reason_code VARCHAR(50)  NULL COMMENT '1차 규칙 실패 사유 코드',
    rule_detail      VARCHAR(500) NULL COMMENT '1차 규칙 결과 설명',
    created_at       DATETIME(6)  NOT NULL,
    CONSTRAINT fk_verification_candidate_edits_run FOREIGN KEY (run_id) REFERENCES verification_runs (id) ON DELETE CASCADE,
    CONSTRAINT fk_verification_candidate_edits_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '교사 인라인 문구 다듬기 이력';

CREATE INDEX idx_verification_candidate_edits_run ON verification_candidate_edits (run_id, id);

ALTER TABLE item_sets
    ADD COLUMN title VARCHAR(60) NULL COMMENT '교사가 붙인 맞춤 세트 이름';
