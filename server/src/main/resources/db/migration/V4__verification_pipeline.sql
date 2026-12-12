-- =====================================================================
-- V4: 다단계 콘텐츠 검증·자동 복구 파이프라인 및 감사 로그
--
-- 1) fact_sources: 닫힌 공식 근거(특수교육 교육과정 성취기준, 행안부·질병관리청 안전수칙 등).
--    위험 주제 여부(risk_flag: 'Y' | 'N')와 허용 그림 태그(콤마 구분 닫힌 목록)를 함께 보관합니다.
-- 2) verification_runs: 생성 후보 1건의 전체 검증·재시도·폴백 실행 요약과 최종 조치.
-- 3) verification_logs: 각 시도 회차(attempt_no)별 1차 규칙·2차 교차검증 결과, 사유 코드, 소요 시간.
--
-- 규칙: 정수형은 INT 사용(TINYINT 금지), 문자열은 VARCHAR 사용(CHAR 금지).
-- =====================================================================

CREATE TABLE fact_sources (
    id                 BIGINT AUTO_INCREMENT PRIMARY KEY,
    fact_id            VARCHAR(60)  NOT NULL COMMENT '공식 근거 ID (예: SAFE-CHOKE-01, CURR-9MATH01-08)',
    source_org         VARCHAR(100) NOT NULL COMMENT '출처 기관 또는 고시명',
    standard_code      VARCHAR(60)  NOT NULL COMMENT '성취기준 코드 또는 수칙 분류 코드',
    category           VARCHAR(30)  NOT NULL COMMENT 'CURRICULUM_MATH | SAFETY_LIFE',
    fact_text          VARCHAR(500) NOT NULL COMMENT '공식 사실 본문',
    safe_action_hint   VARCHAR(255) NULL COMMENT '안전 행동 핵심 문구(안전 문항용)',
    danger_action_hint VARCHAR(255) NULL COMMENT '위험·금지 행동 문구(위험 오답 탐지용)',
    risk_flag          VARCHAR(1)   NOT NULL DEFAULT 'N' COMMENT '위험 주제 여부(Y | N)',
    allowed_image_tags VARCHAR(500) NOT NULL COMMENT '허용 그림 태그 목록(콤마 구분)',
    created_at         DATETIME(6)  NOT NULL,
    CONSTRAINT uk_fact_sources_fact_id UNIQUE (fact_id)
) ENGINE = InnoDB COMMENT = '공식 근거 사실(닫힌 생성 근거)';

CREATE TABLE verification_runs (
    id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
    run_uid              VARCHAR(40)  NOT NULL COMMENT '외부 추적용 실행 ID(UUID)',
    content_type         VARCHAR(30)  NOT NULL COMMENT 'MATH_ITEM | SAFETY_ITEM | ILLUSTRATION',
    fact_id              VARCHAR(60)  NULL COMMENT '참조 공식 근거 ID',
    risk_flag            VARCHAR(1)   NOT NULL DEFAULT 'N' COMMENT '위험 주제 여부(Y | N)',
    fault_type           VARCHAR(40)  NULL COMMENT '고장 주입 유형(정상 검증이면 NULL)',
    max_retries          INT          NOT NULL DEFAULT 2 COMMENT '최대 재생성 허용 횟수',
    total_attempts       INT          NOT NULL COMMENT '실제 수행한 총 시도 횟수',
    final_action         VARCHAR(30)  NOT NULL COMMENT 'PASSED | RETRIED_PASSED | FALLBACK_CODE_LAYOUT | DISCARDED',
    approval_state       VARCHAR(30)  NOT NULL COMMENT 'PENDING_TEACHER_APPROVAL | CODE_LAYOUT_READY | BLOCKED_FROM_TEACHER',
    blocked_stage        VARCHAR(20)  NULL COMMENT '최초 차단 단계(RULE | CROSS | NONE)',
    primary_reason_code  VARCHAR(50)  NULL COMMENT '대표 실패·차단 사유 코드',
    before_summary       VARCHAR(500) NOT NULL COMMENT '검증 전 초기 후보 요약',
    after_summary        VARCHAR(500) NOT NULL COMMENT '최종 조치·복구 후 요약',
    total_duration_ms    INT          NOT NULL COMMENT '전체 파이프라인 소요 시간(ms)',
    created_by           BIGINT       NULL COMMENT '실행을 요청한 교사 ID(시스템 실행이면 NULL)',
    created_at           DATETIME(6)  NOT NULL,
    CONSTRAINT uk_verification_runs_uid UNIQUE (run_uid),
    CONSTRAINT fk_verification_runs_created_by FOREIGN KEY (created_by) REFERENCES teachers (id),
    CONSTRAINT ck_verification_runs_attempts CHECK (total_attempts >= 1),
    CONSTRAINT ck_verification_runs_duration CHECK (total_duration_ms >= 0)
) ENGINE = InnoDB COMMENT = '콘텐츠 검증 파이프라인 실행 요약';

CREATE TABLE verification_logs (
    id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
    run_id               BIGINT       NOT NULL,
    content_type         VARCHAR(30)  NOT NULL COMMENT 'MATH_ITEM | SAFETY_ITEM | ILLUSTRATION',
    attempt_no           INT          NOT NULL COMMENT '시도 회차(1부터)',
    rule_status          VARCHAR(20)  NOT NULL COMMENT 'PASSED | FAILED | SKIPPED',
    rule_reason_code     VARCHAR(50)  NULL COMMENT '1차 규칙 실패 사유 코드',
    rule_detail          VARCHAR(500) NULL COMMENT '1차 규칙 검사 상세 메시지',
    rule_duration_ms     INT          NOT NULL DEFAULT 0 COMMENT '1차 규칙 검사 소요 시간(ms)',
    cross_status         VARCHAR(20)  NOT NULL COMMENT 'PASSED | FAILED | UNCERTAIN | SKIPPED',
    cross_adapter        VARCHAR(40)  NULL COMMENT '2차 교차검증 어댑터 이름',
    cross_reason_code    VARCHAR(50)  NULL COMMENT '2차 교차검증 실패·애매 사유 코드',
    cross_detail         VARCHAR(500) NULL COMMENT '2차 교차검증 상세 메시지',
    cross_duration_ms    INT          NOT NULL DEFAULT 0 COMMENT '2차 교차검증 소요 시간(ms)',
    attempt_action       VARCHAR(30)  NOT NULL COMMENT 'PASSED | RETRIED_PASSED | RETRY_REQUESTED | FALLBACK_CODE_LAYOUT | DISCARDED',
    duration_ms          INT          NOT NULL COMMENT '해당 시도 총 소요 시간(ms)',
    candidate_snapshot   VARCHAR(500) NOT NULL COMMENT '해당 시도 후보 요약',
    created_at           DATETIME(6)  NOT NULL,
    CONSTRAINT uk_verification_logs_run_attempt UNIQUE (run_id, attempt_no),
    CONSTRAINT fk_verification_logs_run FOREIGN KEY (run_id) REFERENCES verification_runs (id) ON DELETE CASCADE,
    CONSTRAINT ck_verification_logs_attempt CHECK (attempt_no >= 1),
    CONSTRAINT ck_verification_logs_duration CHECK (duration_ms >= 0)
) ENGINE = InnoDB COMMENT = '콘텐츠 검증 시도별 감사 로그';

CREATE INDEX idx_verification_runs_created_at ON verification_runs (created_at);
CREATE INDEX idx_verification_runs_final_action ON verification_runs (final_action);
CREATE INDEX idx_verification_logs_run_id ON verification_logs (run_id);
