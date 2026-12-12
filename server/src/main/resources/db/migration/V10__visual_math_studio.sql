-- =====================================================================
-- V10: 시각 수학 & 오답 원인 처방 스튜디오 영속화 (학생별 처방 상태 + 회차 기록)
--
-- 1) visual_math_student_states: 교사별 학생 가명(student_key) 단위의 현재 출제 조건·테마·최신 8문항 이력.
-- 2) visual_math_sessions: 태블릿(WEB) 또는 종이 활동지(PAPER)로 완료한 8문항 회차별 도움 수준·오답 원인·수업 기록 초안.
--
-- 규칙: 정수형은 INT/BIGINT, 문자열은 VARCHAR(이력·기록 JSON 만 TEXT), 시각은 DATETIME(6).
-- =====================================================================

CREATE TABLE visual_math_student_states (
    id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
    teacher_id          BIGINT       NOT NULL COMMENT '소유 교사 ID',
    student_key         VARCHAR(40)  NOT NULL COMMENT '학생 식별 키(minho, seoju 등)',
    alias               VARCHAR(40)  NOT NULL COMMENT '학생 가명',
    grade_label         VARCHAR(40)  NOT NULL COMMENT '학년·반 표시 라벨',
    theme_id            VARCHAR(30)  NOT NULL COMMENT '관심 장면 테마(bakery, fruit, stationery, store)',
    standard_code       VARCHAR(30)  NOT NULL COMMENT '성취기준 코드([4수학01-01] 등)',
    level_num           INT          NOT NULL COMMENT '단계(1: 시각 중심, 2: 기호 연결, 3: 확장)',
    seed_num            INT          NOT NULL COMMENT '결정론 컴파일 시드',
    n_max               INT          NULL COMMENT '수 범위 상한 제약(없으면 NULL)',
    favorites_json      VARCHAR(300) NOT NULL COMMENT '선호 사물 ID 배열(JSON)',
    latest_history_json TEXT         NOT NULL COMMENT '직전 8문항 풀이 기록 배열(JSON)',
    session_count       INT          NOT NULL DEFAULT 1 COMMENT '누적 완료 회차 수',
    updated_at          DATETIME(6)  NOT NULL,
    CONSTRAINT uk_vm_student_state_teacher_key UNIQUE (teacher_id, student_key),
    CONSTRAINT fk_vm_student_state_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '시각 수학 스튜디오 학생별 현재 처방 상태';

CREATE TABLE visual_math_sessions (
    id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
    teacher_id            BIGINT      NOT NULL COMMENT '소유 교사 ID',
    student_key           VARCHAR(40) NOT NULL COMMENT '학생 식별 키',
    medium                VARCHAR(16) NOT NULL COMMENT '풀이 매체(WEB | PAPER)',
    theme_id              VARCHAR(30) NOT NULL COMMENT '장면 테마 ID',
    standard_code         VARCHAR(30) NOT NULL COMMENT '성취기준 코드',
    level_num             INT         NOT NULL COMMENT '단계(1~3)',
    seed_num              INT         NOT NULL COMMENT '컴파일 시드',
    dsl_sha256            VARCHAR(64) NOT NULL COMMENT '컴파일된 8문항 DSL SHA-256 해시',
    first_try_correct     INT         NOT NULL COMMENT '첫 시도 정답 문항 수(0~8)',
    solo_count            INT         NOT NULL COMMENT '혼자 통과 문항 수(0~8)',
    verbal_count          INT         NOT NULL COMMENT '단서 사용 문항 수(0~8)',
    modeled_count         INT         NOT NULL COMMENT '시범 도움 문항 수(0~8)',
    diagnosed_cause       VARCHAR(50) NOT NULL COMMENT '1순위 진단 원인 코드',
    recommended_move      VARCHAR(30) NOT NULL COMMENT '다음 처방 이동 결정',
    attempts_json         TEXT        NOT NULL COMMENT '8문항 풀이 상세 기록(JSON)',
    record_sentences_json TEXT        NOT NULL COMMENT '공식 문서체 수업 기록 초안 문장 배열(JSON)',
    created_at            DATETIME(6) NOT NULL,
    CONSTRAINT fk_vm_sessions_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE = InnoDB COMMENT = '시각 수학 스튜디오 완료 회차 영속 기록';

CREATE INDEX idx_vm_sessions_teacher_student ON visual_math_sessions (teacher_id, student_key, id);
