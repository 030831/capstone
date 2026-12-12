-- =====================================================================
-- V7: 교사 가입·이중 토큰(Access JWT + Refresh 회전)·보안 감사 로그·교사 간 검증 기록 격리
--
-- 1) teachers: 학교/기관명, 직책, 최근 로그인, 수정 시각. 이메일 UNIQUE(uk_teachers_email)는 V1 에 이미 있습니다.
-- 2) refresh_tokens: 기기(로그인)마다 하나의 family_id. 회전할 때마다 새 행을 넣고 옛 행은 revoked_at 을 찍습니다.
--    토큰 원문은 저장하지 않고 SHA-256 hex(64자)만 저장합니다.
-- 3) security_audit_logs: 가입·로그인·토큰 회전·탈취 감지·비밀번호 변경·승인 등 보안 활동 기록.
--    actor_id 는 교사 또는 학생(actor_role 로 구분)이라 FK 를 걸지 않습니다.
-- 4) verification_runs.teacher_id: 실행을 소유한 교사. NULL 은 시더가 넣은 공용 실측 샘플(읽기만 공유).
--    기존 행은 실행을 요청한 교사(created_by)로 채웁니다.
--
-- 시각 열은 V1~V6 과 같은 DATETIME(6) 입니다(서버가 Instant 를 같은 규칙으로 쓰고 읽게 하려고 TIMESTAMP 를 쓰지 않음).
-- 규칙: 정수형은 INT/BIGINT, 문자열은 VARCHAR.
-- =====================================================================

ALTER TABLE teachers
    ADD COLUMN school_name   VARCHAR(100) NULL COMMENT '학교/기관명(선택)',
    ADD COLUMN role_title    VARCHAR(60)  NULL COMMENT '직책(선택)',
    ADD COLUMN last_login_at DATETIME(6)  NULL COMMENT '최근 로그인 시각',
    ADD COLUMN updated_at    DATETIME(6)  NULL COMMENT '계정 정보 수정 시각';

CREATE TABLE refresh_tokens (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    teacher_id       BIGINT       NOT NULL,
    family_id        VARCHAR(64)  NOT NULL COMMENT '로그인(기기) 하나 = family 하나. 회전해도 같은 값',
    token_hash       VARCHAR(64)  NOT NULL COMMENT 'Refresh 토큰 원문의 SHA-256 hex(원문은 저장하지 않음)',
    user_agent       VARCHAR(255) NULL,
    ip_masked        VARCHAR(64)  NULL COMMENT '마스킹한 원격 주소(예: 127.0.0.x)',
    expires_at       DATETIME(6)  NOT NULL,
    revoked_at       DATETIME(6)  NULL COMMENT '회전·로그아웃·원격 로그아웃·탈취 감지로 폐기한 시각',
    replaced_by_hash VARCHAR(64)  NULL COMMENT '회전으로 폐기됐으면 새 토큰의 해시(재사용 탐지에 씀)',
    created_at       DATETIME(6)  NOT NULL,
    last_used_at     DATETIME(6)  NOT NULL,
    CONSTRAINT uk_refresh_tokens_token_hash UNIQUE (token_hash),
    CONSTRAINT fk_refresh_tokens_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '교사 Refresh 토큰(회전·재사용 탐지)';

CREATE INDEX idx_refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX idx_refresh_tokens_teacher ON refresh_tokens (teacher_id, revoked_at);
CREATE INDEX idx_refresh_tokens_expires ON refresh_tokens (expires_at);

CREATE TABLE security_audit_logs (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    actor_role VARCHAR(20)  NOT NULL COMMENT 'TEACHER | STUDENT | ANONYMOUS',
    actor_id   BIGINT       NULL,
    event_type VARCHAR(50)  NOT NULL COMMENT 'TEACHER_SIGNUP, LOGIN_SUCCESS, LOGIN_FAILED, RATE_LIMITED, TOKEN_REFRESHED, TOKEN_REUSE_DETECTED, PASSWORD_CHANGED, LOGOUT, LOGOUT_ALL, SESSION_REVOKED, PROFILE_UPDATED, DEMO_LOGIN, CLASSROOM_JOIN_CODE_ROTATED, ITEM_APPROVED',
    ip_masked  VARCHAR(64)  NULL,
    user_agent VARCHAR(255) NULL,
    detail     VARCHAR(500) NULL,
    created_at DATETIME(6)  NOT NULL
) ENGINE = InnoDB COMMENT = '보안 감사 로그';

CREATE INDEX idx_security_audit_logs_actor ON security_audit_logs (actor_role, actor_id, id);
CREATE INDEX idx_security_audit_logs_created ON security_audit_logs (created_at);

ALTER TABLE verification_runs
    ADD COLUMN teacher_id BIGINT NULL COMMENT '실행을 소유한 교사(NULL = 시더가 넣은 공용 실측 샘플, 읽기만 공유)',
    ADD CONSTRAINT fk_verification_runs_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id);

CREATE INDEX idx_verification_runs_teacher ON verification_runs (teacher_id, created_at);

UPDATE verification_runs SET teacher_id = created_by WHERE teacher_id IS NULL AND created_by IS NOT NULL;
