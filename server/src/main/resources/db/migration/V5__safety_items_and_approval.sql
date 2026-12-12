-- =====================================================================
-- V5: 생활·안전 AI 검증 통과 문항의 교사 승인 → 학생 앱 통합 출제 스키마
--
-- 1) items: 생활·안전 문항의 허용 그림 태그(obj 확장), 긴 지문(text 확장),
--    근거 fact_id 및 통과 검증 실행 ID(verification_run_id) 보관.
-- 2) item_blank_options: 텍스트 보기 문구(label) 추가 (수학 문항은 NULL).
-- 3) verification_runs / verification_candidate_options:
--    검증 통과 후보의 최종 지문·그림 태그·정답 인덱스·보기 목록과 교사 승인 이력 보관.
-- =====================================================================

ALTER TABLE items
    MODIFY COLUMN obj VARCHAR(60) NOT NULL,
    MODIFY COLUMN text VARCHAR(500) NOT NULL,
    ADD COLUMN fact_id VARCHAR(60) NULL COMMENT '연결된 공식 근거 fact_id(생활·안전 AI 문항용)',
    ADD COLUMN verification_run_id BIGINT NULL COMMENT '통과한 검증 파이프라인 실행 ID',
    ADD CONSTRAINT fk_items_verification_run FOREIGN KEY (verification_run_id) REFERENCES verification_runs (id);

ALTER TABLE item_blank_options
    ADD COLUMN label VARCHAR(255) NULL COMMENT '텍스트 보기 문구(생활·안전 AI 문항용, 수학 문항은 NULL)';

ALTER TABLE verification_runs
    ADD COLUMN final_question_text VARCHAR(500) NULL COMMENT '최종 검증 통과 후보 문항 본문',
    ADD COLUMN final_image_tag VARCHAR(60) NULL COMMENT '최종 검증 통과 후보 그림 태그',
    ADD COLUMN final_answer_index INT NULL COMMENT '최종 검증 통과 후보 정답 인덱스',
    ADD COLUMN final_rationale VARCHAR(500) NULL COMMENT '최종 검증 통과 후보 근거 및 도움말',
    ADD COLUMN approved_item_id BIGINT NULL COMMENT '교사 승인 후 생성된 출제 문항 ID',
    ADD COLUMN approved_by BIGINT NULL COMMENT '최종 승인한 교사 ID',
    ADD COLUMN approved_at DATETIME(6) NULL COMMENT '최종 승인 시각',
    ADD CONSTRAINT fk_verification_runs_approved_item FOREIGN KEY (approved_item_id) REFERENCES items (id),
    ADD CONSTRAINT fk_verification_runs_approved_by FOREIGN KEY (approved_by) REFERENCES teachers (id);

CREATE TABLE verification_candidate_options (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    run_id      BIGINT       NOT NULL,
    seq         INT          NOT NULL COMMENT '보기 순서(0부터)',
    option_text VARCHAR(255) NOT NULL COMMENT '보기 문구',
    CONSTRAINT uk_verification_candidate_options UNIQUE (run_id, seq),
    CONSTRAINT fk_verification_candidate_options_run FOREIGN KEY (run_id) REFERENCES verification_runs (id) ON DELETE CASCADE
) ENGINE = InnoDB COMMENT = '검증 통과 후보의 최종 보기 문구';

CREATE INDEX idx_verification_candidate_options_run_id ON verification_candidate_options (run_id);
