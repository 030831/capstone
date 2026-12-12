# Pre-7PM Booster — 4대 모듈 구축 결과 보고서

생성일: 2026-12-10

---

## 1. 시각 변이 벤치마크 (`visual-mutations/`)

| 항목 | 결과 |
|---|---|
| 생성 이미지 | 120장 (4카테고리 × 30장) |
| 검증 (`verify_mutations.mjs`) | **120/120 통과** |
| 시드 고정 | `20260101` (재현 가능) |
| 정답지 | `ground_truth.json` — SHA-256, bbox, 원본 파일, 변형 설명 포함 |

**카테고리:**
- `pseudo_text` (30장): 깨진 한글/영문/숫자 간판·라벨 SVG 합성
- `object_count_drift` (30장): 객체 복제(+1) 또는 부분 마스킹
- `protagonist_intrusion` (30장): `card_*`에 `anchor`/`model_*` 실루엣 침입
- `hazard_artifact_corrupt` (30장): 경고 줄무늬, 워터마크, 블러, 잘림 아티팩트

---

## 2. 실패 증거 감사 보드 (`evidence-board/`)

| 항목 | 결과 |
|---|---|
| 수집 증거 | **367건** |
| 심각도 | 치명 36 · 높음 96 · 보통 235 |
| 게이트 동작 | 차단 317 · 잘못 통과 50 |
| 인터랙티브 보드 | `evidence_explorer.html` |

**주요 분류 (상위 5개):**
- 미등록 그림 태그: 189건
- Thinking 토큰 소진 (빈 JSON): 45건
- 참조 감사 결함: 27건
- 이미지 게이트 차단: 25건
- 개수 오류: 23건

**참고:** `logs/thursday-marathon/` 디렉터리는 비어 있어 M1·M2 로그 증거는 수집 불가. `file://`에서 fetch 차단 시 `python3 -m http.server`로 열 것.

---

## 3. 적응형 엔진 + 격리 버퍼 (`adaptive-quarantine/`)

| 항목 | 결과 |
|---|---|
| 테스트 | **25/25 통과, 실패 0** |
| 몬테카를로 | **500/500 반복 통과** |
| 규칙 발동 | 규칙1(촉구 의존) 113회 · 규칙2(혼동 쌍) 77회 · 규칙3(승급) 10회 · 기본 300회 |

**적응형 엔진 (`adaptive_engine.mjs`):**
- 학생별 혼동 쌍 누적 (Laplace 평활화)
- 3규칙 우선순위: 촉구 의존 → 승급 → 혼동 쌍 대비 → 기본
- 배정 사유 자연어 생성 + 공식 일관성 검증기

**격리 버퍼 (`quarantine_buffer.mjs`):**
- 5게이트 HMAC-SHA256 서명 Fail-Closed 프로토콜
- 고정 시드 리허설 결정론 모드
- 30ms 초과 시 사전 검증 스냅샷 투명 폴백

---

## 4. 4종 테마 + WCAG 검증 랩 (`theme-lab/`)

| 항목 | 결과 |
|---|---|
| WCAG 검증 조합 | **200/200 통과 (4.5:1 이상)** |
| 테마 | A: Linear Crisp · B: Toss Clean Airy · C: MagicSchool Studio · D: ClassDojo Tactile · classic |
| 토큰 구조 | 3층 (Primitive → Semantic → Component) |

**산출물:**
- `themes_v3.css`: 5테마 전체 토큰
- `theme_engine_v3.js`: localStorage 저장, 변경 이벤트 지원
- `verify_wcag_matrix.mjs`: 상대 휘도 수학적 전수 검증
- `theme_lab_preview.html`: 컬러/흑백 나란히 비교 프리뷰

---

## 격리 규칙 준수 확인

- [x] 모든 신규 파일은 `experiments/pre7pm-booster/` 내부에만 생성
- [x] 기존 `server/`, `src/`, `tests/`, `package.json` 등 미수정
- [x] `ssh home-pc` 미실행
- [x] 외부 유료 API 미호출
- [x] `git commit/tag/push`, `npm install`, `pkill/killall` 미실행
