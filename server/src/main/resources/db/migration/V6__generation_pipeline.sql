-- =====================================================================
-- V6: 서버 생성 파이프라인(생성기 → 1차 규칙 → 2차 심판 → 재생성) 실행 기록 확장
--
-- 1) verification_runs: 어떤 생성기·심판·문항 유형으로 만든 실행인지 기록합니다.
--    (이전 실행·고장 주입 기록은 값이 없을 수 있어 NULL 을 허용합니다.)
-- 2) verification_logs: 시도마다 후보를 만드는 데 걸린 시간과 후보 전체(JSON)를 기록합니다.
--    cross_adapter 는 "http-anthropic:claude-sonnet-4-6" 처럼 모델명이 길어질 수 있어 40 → 120 으로 넓힙니다.
--
-- 장면 그림 태그(assets 표의 scene_svg 33종)는 이 파일에서 넣지 않고 서버 시작 시 ItemSeedRunner 가
-- "없는 것만" 넣습니다. 이유: 새 DB 에서는 Flyway 가 ItemSeeder 보다 먼저 돌고, 태그 목록의 기준을
-- 코드(SceneTags)와 테스트 한 곳에 두어 SQL 과 코드가 어긋나지 않게 하기 위해서입니다.
-- =====================================================================

ALTER TABLE verification_runs
    ADD COLUMN generator_adapter VARCHAR(120) NULL COMMENT '문항을 만든 생성기 이름(deterministic, http-anthropic:모델, fault-injection 등)',
    ADD COLUMN cross_adapter     VARCHAR(120) NULL COMMENT '2차 심판 어댑터 이름',
    ADD COLUMN task_type         VARCHAR(30)  NULL COMMENT '문항 유형(SAFE_ACTION | HAZARD_DETECT | PEER_GUIDE | STEP_ORDER | MISCONCEPTION)';

ALTER TABLE verification_logs
    MODIFY COLUMN cross_adapter VARCHAR(120) NULL COMMENT '2차 교차검증 어댑터 이름',
    ADD COLUMN generation_duration_ms INT NOT NULL DEFAULT 0 COMMENT '이 시도의 후보를 만드는 데 걸린 시간(ms)',
    ADD COLUMN candidate_json TEXT NULL COMMENT '이 시도 후보의 구조화 JSON(questionText, options, answerIndex, imageTag, rationale)';
