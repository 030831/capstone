# 늘봄(Neulbom) 졸업작품 아키텍처 및 제품 설계서 (BLUEPRINT)

## 1. 제품 정의 및 문제 구조화

**늘봄(Neulbom)**은 긴 줄글 문제에서 주의가 쉽게 흩어지거나 시각적 구조·단서가 필요한 학습자를 위해, **사전 검수된 고해상도 AI 시각 에셋과 결정론적 수량·배치·검증 엔진을 결합해 맞춤형 시각 수학·생활안전 문항을 출제하고, 풀이 과정의 촉구 위계(혼자·단서·시범)와 오답 착각 원인을 진단해 다음 처방 및 교사 수업 기록까지 닫힌 루프로 연결하는 풀스택 교육 시스템**이다.

- **핵심 코드 경로**:
  - 시각 수학 결정론 컴파일러·검증·처방 엔진: `src/domain/visual-math/compiler.js`, `src/domain/visual-math/verifier.js`, `src/domain/visual-math/prescriber.js`, `src/domain/visual-math/layoutEngine.js`
  - 맞춤형 시각 수학 & 오답 원인 처방 스튜디오: `visual-math.html`, `src/visual-math-app/VisualMathStudioApp.jsx`, `src/visual-math-app/TeacherStudioView.jsx`, `src/visual-math-app/StudentStageView.jsx`, `src/ui/visual-math/VisualMathBoard.jsx`
  - 통합 제품 포털·교사 콘솔·학생 태블릿 앱: `index.html`(`src/portal/PortalApp.jsx`), `teacher.html`(`src/teacherapp/TeacherApp.jsx`), `student.html`(`src/student/StudentApp.jsx`)
  - Spring Boot 4.1.1 + MySQL 8.4 백엔드: `server/src/main/java/kr/neulbom/api/`, `server/src/main/resources/db/migration/`
  - 정량 검증 실험 자산: `experiments/count-check/README.md`, `experiments/judge-benchmark/results/JUDGE_TABLES.md`

---

## 2. 승패 분기점 대조 (Evidence Matrix) 및 하이브리드 아키텍처

울산대 IT융합학부 캡스톤디자인 평가 기준(`수업계획서.pdf` 전공역량 3축: 문제 모델링·인터페이스 행위 설계·알고리즘 정확성 검증)과 개발요약서 정량 평가 항목을 기준으로 일반 출품작과 본 시스템의 설계 차이를 아래 표로 고정한다.

| 평가 축 | 하위 그룹 (단순 CRUD · 단일 LLM 호출 앱) | 기존 중간 상태 (`feat/server-base` 진단 결과) | 목표 완성 상태 (늘봄 통합 풀스택 아키텍처) | 정량 증빙 및 검증 근거 |
| --- | --- | --- | --- | --- |
| 생성물 정확성 보장 | 프롬프트만 호출해 수량 오류(34%)·문항 결함을 학생에게 그대로 노출 | 시각 수학 코어(51규칙)와 이미지·심판 실험이 분리 존재 | **AI 에셋·3중 비전 검수 계층** + **결정론적 DSL 컴파일러·SHA-256 봉인** 이중 결합 | 그림 수량 오류율 34% → VLM 7% → VLM+DINO 교차 통과 3% (`experiments/count-check`), DSL 6,600세트 위반 0건 |
| 오답 진단 및 학습 지원 | 정오답 점수(%)·빨간 X 표시만 기록하고 원인 구분 없음 | 8종 오답 원인 결정표(`RX-*`)가 클라이언트 메모리에만 머묾 | **촉구 위계(혼·말·시)** + **오답 착각 원인별 실시간 시각 비계** + **단조성 보장 처방 결정표** | `tests/visual-math-prescriber.test.mjs` 81칸 단조성 역전 0건, 3단계(`시각 중심 → 기호 연결 → 확장`) |
| 데이터 영속성 및 매체 통합 | 브라우저 새로고침 시 풀이 이력 증발 또는 웹 단일 매체만 지원 | `visual-math.html`이 `server/` DB 및 `vite.config.js` 빌드와 미연결 | **Spring Boot REST API + Flyway V10 MySQL 영속화** + **A4 인쇄 활동지·종이 결과 입력** + 오프라인 로컬 폴백 | 회차 저장·조회 API 통합 테스트(`server/`) 및 창 재접속 후 이력·처방 유지 검증 |
| 상용 UX 밀도 및 접근성 | 빈 대기 상자, 작은 텍스트, 원시 SVG 도형, 다크모드 톤 충돌 | `ui-audit` 통과했으나 `visual-critic` 7.9/10 (우측 하단 공백, 4열 카드 협소, 태블릿 보기 단조로움) | **3열 하단 기준선 정렬 + 56px 오답 미니 장면 연동 + 미니 사물 군집 키캡 보기 카드 + 듀얼 테마** | `ui-audit.mjs --commercial` 결함 0건 및 `visual-critic.mjs` 종합 8.5/10 이상(전 축 8.0 이상) |
| 제품 진입 동선 일관성 | 화면별 HTML이 흩어져 시연 중 URL을 수동 입력 | `index.html` 포털과 `teacher.html`에서 `visual-math.html` 진입 경로 부재 | **포털(`index.html`) · 교사 콘솔(`teacher.html`) · 시각 수학 스튜디오(`visual-math.html`) 단일 동선 통합** | `vite build` 4개 멀티 엔트리 번들 통과 및 포털·스튜디오 왕복 E2E 검증 |

### 명시적 범위 절단 (Non-Goals / 범위 밖)
1. **학생 풀이 중 실시간 외부 LLM/이미지 생성 호출 금지**: 학생 태블릿 응답 지연과 미검증 환각 노출을 원천 차단하기 위해, 학생 풀이 시점에는 사전 검수·승인된 고해상도 래스터 에셋(`public/art/**/*.webp`)과 결정론적 컴파일 세트만 무지연(p95 < 10ms)으로 서빙한다.
2. **학생 실명·학교명·민감 진단명 수집 및 서열화 지표 금지**: 학생 식별은 가명(`민호`, `서준`, `하린`, `지우` 등)과 학급 코드만 사용하며, 등수·백분율 점수·빨간 X 감점 연출을 일절 만들지 않는다.
3. **교사 승인 없는 자동 난이도 강제 변경 금지**: `prescriber.js`는 근거 수치와 함께 다음 단계(`시각 중심` / `기호 연결` / `확장`) 및 배치 전환을 제안할 뿐, 최종 출제 확정과 숙달 기준 판단 권한은 항상 교사에게 둔다.
4. **잠긴 스펙·벤치마크 원본 변조 금지**: `tests/visual-math-spec-integrity.test.mjs`, `tests/frozen-seed-integrity.test.mjs`, `tests/judge-benchmark-frozen.test.mjs`가 검증하는 동결 JSON·참조 레이아웃 파일의 해시를 변경하지 않는다.

---

## 3. 과업 중심 1차 사용자 핵심 흐름 (1화면 = 1핵심 과업)

실사용자 작업 화면에서 발표용 아키텍처 설명을 걷어내고(기술 증빙과 SHA-256 봉인 해시는 `출제 검증 기록` 드로어로 격리), 3초 안에 핵심 과업이 이어지도록 구성한다.

1. **교사 맞춤 처방 워크스페이스 (`visual-math.html` 교사 모드)**:
   - **진입 상태**: 빈 플레이스홀더 없이 선택된 학생(`민호`)의 현재 8문항 시각 수학 세트, 576×576 수채화 AI 일러스트 무대, 직전 회차 촉구 위계(`혼자 4 · 단서 3 · 시범 1`) 및 1순위 오답 원인(`자유 배치 시선 흔들림: 10칸 틀 4/4 정답 vs 자유 배치 0/4 정답`)이 즉시 표시된다.
   - **핵심 조작 (1~2클릭)**:
     - 우측 하단 `최근 막혔던 문항` 미니 장면 카드(56px 이상)를 누르면 중앙 무대가 즉시 해당 오답 문항으로 전환되어 원인을 눈으로 확인한다.
     - `[이 제안 적용 (2단계 기호 연결 · 10칸 틀 전환)]`을 누르면 8문항 세트가 실시간 재컴파일되고, `[세트 조건 편집]` 또는 `[A4 활동지 인쇄 / 종이 기록]`에서 세부 조건 조정·인쇄·종이 채점 입력을 수행한다.
   - **즉각적 산출물**: 검증 통과(`compiled.report.passed === true`)된 8문항 맞춤 세트가 서버 DB(및 로컬 폴백 저장소)에 동기화되고, 공식 문서체 수업일지 초안 4문장이 근거 수치와 함께 생성·저장된다.
2. **학생 몰입형 태블릿 무대 (`visual-math.html` 태블릿 풀이 모드, 1024×768 / 1280×800 무스크롤)**:
   - **진입 상태**: 교사 전환 헤더가 완전히 숨겨지고(우측 상단 교사 확인 잠금만 유지), 따뜻한 종이 질감 라이트 테마를 기본으로 빵집·간식·교실·장터 무대 위에 고해상도 AI 사물 일러스트가 원근 스케일과 접촉 그림자로 배치된다.
   - **핵심 조작**: 사물을 손가락으로 터치해 번호 배지(`1✓`, `2✓`)로 세어 본 뒤, 하단의 **숫자 + 한글 수량어 + 미니 AI 사물 묶음**이 결합된 입체 키캡 보기 카드를 선택한다.
   - **오답 착각 원인 처방 및 완주**: 오답 선택 시 부정 피드백 대신 학생이 고른 오답 원인(1개 차이 셈 오차, 흩어진 배치 누락, 많다/적다 방향 혼동 등)을 짚어 주는 시각 비계(5단위 정렬 트레이 전환, 수식 연결 다리, 비교 빈자리 점선)가 켜져 스스로 정답을 확정하게 이끈다. 8문항 완주 시 회차 기록이 백엔드 DB에 영속 저장되고 교사 화면의 누적 추이와 다음 처방이 즉시 갱신된다.

---

## 4. 파라미터 엔진 및 풀스택 데이터·API 계약

프론트엔드 도메인 엔진(`src/domain/visual-math/`)과 Spring Boot 백엔드(`server/src/main/java/kr/neulbom/api/studio/`) 사이의 입출력 및 영속 스키마 계약을 아래와 같이 정의한다.

```ts
// 1) 시각 수학 컴파일 입력 및 검증 봉인 계약 (src/domain/visual-math/index.js)
interface VisualMathCompileRequest {
  standard: string;          // 예: "[4수학01-01]" (11개 생성형 성취기준)
  level: 1 | 2 | 3;          // 1: 시각 중심 | 2: 기호 연결 | 3: 확장
  seed: number;              // 결정론적 시드 (동일 입력 → 동일 8문항 DSL & 좌표)
  favorites: string[];       // 학생 관심 사물 ID 목록 (donut, can, kimbap 등)
  constraints?: { nMax?: number };
}

// 2) 회차 풀이 및 서버 영속화 계약 (POST /api/studio/students/{studentKey}/sessions)
interface StudioSessionSavePayload {
  studentKey: string;        // "minho" | "seoju" | "harin" | "jiwoo"
  themeId: string;           // "bakery" | "fruit" | "stationery" | "store"
  medium: "WEB" | "PAPER";   // 태블릿 직접 풀이 또는 종이 활동지 입력
  request: VisualMathCompileRequest;
  dslSha256: string;         // 64자 SHA-256 무결성 해시
  attempts: Array<{
    problemIndex: number;    // 0..7
    form: string;
    ask: string | null;
    errorCode: string | null;
    promptStage: 0 | 1 | 2 | 3;
    sceneLayout: string;
    supportStamp: "혼" | "말" | "시";
    n: number;
    countTaps: { taps: number; expected: number } | null;
  }>;
  diagnosedCause: string;    // RX 1순위 원인 코드 (LAYOUT_SENSITIVITY 등)
  recommendedMove: "step_up" | "hold" | "hold_restructure" | "step_down";
  recordSentences: string[]; // 숫자 대조를 거친 공식 문서체 수업 기록 4문장
}
```

백엔드 영속 계층은 `server/src/main/resources/db/migration/V10__visual_math_studio.sql`에 `visual_math_student_states`(학생별 현재 처방 상태·누적 회차 수)와 `visual_math_sessions`(회차별 매체·DSL 해시·문항별 도움 수준·오답 코드·수업 기록 초안) 테이블을 추가해 관리하며, 서버 미기동 정적 호스팅 환경(GitHub Pages)에서는 동일 스키마의 로컬 저장소 어댑터(`src/visual-math-app/studioApi.js`)로 무중단 폴백한다.

---

## 5. 수직 슬라이스 구현 계획 및 자동 검증 명령

| 슬라이스 | 목표 산출물 및 대상 경로 | 실패 시 기존 기능 보호 기준 | 자동 통과 검증 명령 (Acceptance Command) |
| --- | --- | --- | --- |
| Slice 1. 백엔드 영속 API 및 DB 마이그레이션 | `server/src/main/resources/db/migration/V10__visual_math_studio.sql`, `server/src/main/java/kr/neulbom/api/studio/*`, `server/src/test/java/kr/neulbom/api/studio/VisualMathStudioApiTest.java` | 기존 V1~V9 테이블 및 교사·학생 인증/학습 API 변경 0건, CORS 로컬 포트 호환 유지 | `cd server && ./gradlew test --tests "kr.neulbom.api.studio.VisualMathStudioApiTest"` |
| Slice 2. 시각 수학 3단계 비계·오답 처방·API 동기화 어댑터 | `src/visual-math-app/studioData.js`, `src/visual-math-app/studioApi.js`, `tests/visual-math-studio.test.mjs` | 잠긴 스펙 파일 8종 SHA-256 불변, 오프라인 시 즉시 로컬 상태 폴백으로 렌더링 차단 0건 | `npm test` |
| Slice 3. 상용 교사 처방 콘솔·태블릿 키캡 UI·A4 인쇄 통합 | `src/visual-math-app/VisualMathStudioApp.jsx`, `src/visual-math-app/TeacherStudioView.jsx`, `src/visual-math-app/StudentStageView.jsx`, `src/visual-math-app/WorksheetPrintModal.jsx`, `src/ui/visual-math/VisualMathBoard.jsx` | 3열 하단 기준선 정렬, 8문항 2~3열 여유 폭 확보, 태블릿 웜 라이트 기본값 + 라이트/다크 양방향 명도 대비 ≥ 4.5:1 | `npm test && npm run build` |
| Slice 4. 통합 포털·교사 앱 멀티 엔트리 연결 및 상용 비전 검수 | `vite.config.js`, `src/portal/PortalApp.jsx`, `src/teacherapp/Shell.jsx` | 기존 포털·교사·학생 단위 테스트 425건 전원 통과 유지 | `node ~/claude/harness/ui-audit.mjs "http://127.0.0.1:5179/visual-math.html" ./.design-ref --mode app --commercial --check-themes --smoke-interact && node ~/claude/harness/visual-critic.mjs ./.design-ref --context "특수학급 맞춤형 시각 수학 출제·오답 원인 처방 및 태블릿 학습 스튜디오"` |
