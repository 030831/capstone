# 늘봄 곱셈 활동 서버 (`server/`)

특수학급 학생이 태블릿으로 곱셈 문항을 풀면 서버가 채점하고 기록합니다. 종이로 푼 결과와 교사가 관찰한 사람의 도움도 교사가 입력합니다.
Java 21, Spring Boot 4.1.1, Spring Data JPA, Flyway, MySQL 8.4, Spring Security(JWT).

## 실행

```bash
cd server

# 1) MySQL 켜기 (Docker 없이 /usr/local/mysql 사용, 포트 3308)
./scripts/dev-mysql.sh init     # 처음 한 번: 데이터 폴더 + neulbom_capstone, neulbom_capstone_test DB + 계정 neulbom/neulbom
./scripts/dev-mysql.sh start    # 다음부터는 start 만
./scripts/dev-mysql.sh stop     # 끄기

# 2) 서버 켜기 (local 프로파일: 개발 전용 JWT 비밀키, 시연 교사 계정 teacher@neulbom.kr / neulbom1234)
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun          # http://localhost:8080 (SERVER_PORT 로 바꿀 수 있음)

# 3) 테스트 (MySQL 이 켜져 있어야 함, neulbom_capstone_test DB 사용)
./gradlew test

# 4) 시연 자료(서버가 켜져 있어야 함): 학급 "시연반" + 가명 학생 3명(바다는 PIN 1234) + mult-가, mult-라 주기
#    + 하늘의 mult-가 종이 회차 예시(맞음/틀림/미입력, 관찰 기록 하나) + 하늘의 mult-가 기준 예시. 여러 번 실행해도 됨
./scripts/demo-setup.sh
```

- 학생 화면(`multiplication-worksheet/worksheets/play.src.html`)은 저장소 루트에서 `npm run build:play && npm run dev` 후 `http://127.0.0.1:5173/multiplication-worksheet/play.html` 로 엽니다. 서버 주소는 기본이 같은 컴퓨터의 8080, 주소창 `?api=` 로 바꿀 수 있습니다.
- 다른 주소의 화면에서 오는 요청(CORS)은 `neulbom.cors.allowed-origins` 목록만 허용합니다(요청 방법은 GET·POST·PUT·DELETE). 기본 `application.yml` 에는 값이 없고(허용 안 함), local 프로파일은 `http://127.0.0.1:5173`, `http://localhost:5173` 입니다.

- 처음 켤 때 `units` 표가 비어 있으면 문항 데이터(`src/main/resources/seed/`)를 넣습니다. 정답을 코드로 다시 계산해 대조하고, 하나라도 다르면 서버가 시작하지 않습니다.
- 켤 때마다 틀린 보기 중 `error_code`(가능한 이유)가 비어 있는 것을 규칙(`item/ErrorReasonRules`)으로 채웁니다. 이미 채워진 값은 바꾸지 않습니다.
- 운영처럼 프로파일 없이 켜려면 `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`(32바이트 이상) 환경변수가 있어야 합니다. `JWT_SECRET` 이 없거나 짧으면 서버가 뜨지 않습니다.

## 표 16개 (`src/main/resources/db/migration/V1__init.sql`, `V2__paper_answers_and_observation.sql`, `V3__assignment_criteria.sql`)

| 표 | 내용 |
|---|---|
| teachers | 교사 계정(공개 가입 없음, 설정값으로 시작 시 생성) |
| classrooms | 학급과 학생 접속용 6자리 학급 코드 |
| students | 학생(가명·아바타·선택 PIN, 실명 없음) |
| units | 묶음 가~마의 설명(장소, 제목, 지시문 등) |
| item_sets | 문항 묶음 한 벌(묶음 + 단 + 변형), 승인 상태 |
| items | 문항(그림 종류, 한 묶음의 수, 묶음 수, 글) |
| item_blanks | 문항의 빈칸(식의 자리 m/g/b, 정답) |
| item_blank_options | 빈칸의 보기 4개. 틀린 보기에는 대표 "가능한 이유"(`error_code`), 정답 보기는 NULL |
| item_helps | 문항 도움말(빈칸 번호별, 1개뿐이면 모든 빈칸에 씀) |
| assets | 그림 메타데이터(이름, 종류, 물건 수, 파일 이름) |
| assignments | 학생에게 준 활동(학생 × 문항 묶음, 한 번만) |
| attempt_sessions | 풀이 회차(태블릿 WEB / 종이 PAPER, 진행 중/마침, 혼자/도움) |
| item_results | 회차 안 문항별 현재 결과(상태 IN_PROGRESS/CORRECT/INCORRECT, 틀린 횟수, 그림 누른 횟수, 화면 도움말 열림, 사람의 도움 관찰 `support_level`·`observed_by`·`observed_at`) |
| submissions | 답 제출 한 번 = 한 줄(같은 요청 번호는 한 줄만) |
| paper_answers | 종이 회차에서 교사가 옮겨 적은 빈칸별 값(적지 않으면 NULL)과 채점 결과. 같은 문항·빈칸은 한 줄(다시 입력하면 값만 바뀜) |
| assignment_criteria | 교사가 활동마다 정한 기준(활동당 하나): 무엇을 셀지(`CORRECT` 맞힌 문항 / `INDEPENDENT_CORRECT` 맞혔고 "혼자 풂"으로 기록된 문항), 몇 문항 이상, 몇 번 이어서, 복습 간격(일, 없으면 NULL) |

문항 내부(items → 빈칸·보기·도움말)만 `ON DELETE CASCADE` 입니다. 학생 기록이 있는 문항·학생·학급은 DB 가 삭제를 막습니다.

## API

토큰은 `Authorization: Bearer <accessToken>` 으로 보냅니다. 오류는 RFC 9457 ProblemDetail(`code` 필드 포함)입니다.

| 누가 | 메서드·주소 | 하는 일 |
|---|---|---|
| 누구나 | `POST /api/auth/teacher/login` | 교사 로그인 → `{accessToken}` |
| 누구나 | `GET /api/public/classrooms/{joinCode}/students` | 학급 코드로 학생 목록(id, alias, avatar, hasPin) |
| 누구나 | `POST /api/auth/student/login` | 학생 로그인 `{joinCode, studentId, pin?}` → `{accessToken}` |
| 교사 | `POST/GET /api/teacher/classrooms` | 학급 만들기 `{name}` / 내 학급 목록 |
| 교사 | `POST/GET /api/teacher/classrooms/{id}/students` | 학생 만들기 `{alias, avatar, pin?}` / 목록 |
| 교사 | `GET /api/teacher/item-sets` | 승인된 문항 묶음 목록 |
| 교사 | `POST /api/teacher/assignments` | 활동 주기 `{itemSetId, studentIds[]}` (이미 받은 학생은 건너뜀) |
| 교사 | `GET /api/teacher/classrooms/{id}/assignments` | 학급의 활동 목록(회차 목록 포함) |
| 교사 | `GET /api/teacher/sessions/{sessionId}` | 회차의 문항별 결과 표(문항 글, 빈칸별 정답, 틀린 값과 가능한 이유, 관찰 기록) |
| 교사 | `GET /api/teacher/students/{studentId}/sessions` | 학생의 회차 목록(태블릿·종이, 최신순)과 회차별 집계 |
| 교사 | `POST /api/teacher/assignments/{assignmentId}/paper-sessions` | 종이 회차 새로 만들기(부를 때마다 새 회차) |
| 교사 | `PUT /api/teacher/sessions/{sessionId}/items/{itemId}/paper-answer` | 종이에 적은 값 `{values: [정수 또는 null, …]}`(빈칸 순서, 0~9999). 다시 부르면 값이 바뀜. 종이 회차만(아니면 409) |
| 교사 | `POST /api/teacher/sessions/{sessionId}/complete` | 종이 회차 마치기 `{selfReport?}`. 태블릿 회차는 409 |
| 교사 | `PUT /api/teacher/sessions/{sessionId}/items/{itemId}/support-level` | 사람의 도움 관찰 `{supportLevel}`: NOT_OBSERVED / INDEPENDENT / VERBAL / MODELED |
| 교사 | `GET /api/teacher/classrooms/{id}` · `GET /api/teacher/students/{id}` | 학급 하나 / 학생 하나(가명, 아바타, classroomId, 학급 이름) |
| 교사 | `GET /api/teacher/sessions/{sessionId}/summary` | 회차 요약: 센 수(`facts`)와 사실 문장(`sentences`: kind, text, 근거 문항 `itemLabels`, 쓰인 수 `numbers`), 안내 문장(`notice`) |
| 교사 | `PUT / DELETE /api/teacher/assignments/{assignmentId}/criterion` | 기준 정하기·고치기 `{basis, minItems(1~문항 수), consecutiveSessions(1~10), reviewIntervalDays?(1~365)}` / 없애기. 응답은 그 활동의 기준 상태 |
| 교사 | `GET /api/teacher/students/{studentId}/assignments` | 학생이 받은 활동마다 기준, 마친 회차별 센 값, `criterionStatus`(NO_CRITERION / NOT_ENOUGH_SESSIONS / MET / NOT_MET), 기준·상태 문장, 복습 안내(`review`) |
| 교사 | `GET /api/teacher/classrooms/{classroomId}/overview` | 학급의 "살펴볼 것": CRITERION_MET / REVIEW_DUE / OBSERVATION_MISSING / PAPER_NOT_FINISHED (종류 순 → 최근 순) |
| 학생 | `GET /api/student/assignments` | 내 활동 |
| 학생 | `POST /api/student/assignments/{id}/sessions` | 회차 시작(진행 중인 회차가 있으면 이어 하기) |
| 학생 | `POST /api/student/sessions/{sessionId}/items/{itemId}/submissions` | 답 제출 `{blankSeq, value, tapCount, clientRequestId}` |
| 학생 | `POST /api/student/sessions/{sessionId}/complete` | 회차 마치기 `{selfReport?}` (ALONE / HELPED) |

학생용 응답에는 정답도 틀린 보기의 가능한 이유도 없습니다(빈칸은 보기 값만). 회차 시작 응답의 문항별 결과(`results`)에는 이어 하기용으로 `solvedValues`(이미 맞힌 빈칸에 학생이 낸 값)와 `triedValues`(지금 빈칸에서 틀린 값)가 있고, 아직 맞히지 않은 빈칸의 정답은 없습니다. 교사는 자기 학급, 학생은 자기 회차만 볼 수 있고, 아니면 404 입니다. 학생은 종이 회차에 답을 내거나 마칠 수 없습니다(409).

- **가능한 이유**: 틀린 값이 어떤 실수에서 나올 수 있는 값인지 규칙으로 고른 것입니다(판정이 아님). 한 값에 여러 이유가 맞으면 모두 우선순위 순으로 주고, 첫 번째가 대표입니다. 종이에 적은 값은 보기에 없는 수일 수 있어 규칙 함수로 그 자리에서 계산합니다.
- **종이 회차**: 문항 상태는 모두 적고 모두 맞으면 CORRECT, 적은 값 중 틀린 것이 있으면 INCORRECT, 그 밖은 IN_PROGRESS. 틀린 횟수·그림 누른 횟수·화면 도움말은 해당 없음이라 교사용 응답에서 `null` 입니다.
- **화면 도움말(`hintOpened`)과 사람의 도움(`supportLevel`)은 다른 정보**입니다. 한쪽을 바꿔도 다른 쪽은 그대로이고, `NOT_OBSERVED`(기록 없음)는 "혼자 풂"으로 세지 않습니다.
- **회차 요약**: 순수 함수 `learning/SummaryWriter` 가 기록만 보고 문장을 만들고, `learning/SummaryChecker`(숫자 대조기)가 문장의 수를 기록과 다시 대조해 어긋난 문장은 빼고 로그에 남깁니다(나중에 AI 가 문장을 다듬을 때도 같은 대조기를 거치게 하려는 구조). 비율·점수·평가 낱말은 만들지 않습니다.
- **기준과 복습**: 기준을 정하는 것도 다음에 무엇을 할지 정하는 것도 교사입니다. 서버는 마친 회차(태블릿·종이 함께, 진행 중 제외)가 그 기준에 닿았는지(`learning/CriterionRules`)와 마지막으로 마친 지 며칠인지(`learning/ReviewRules`, 한국 날짜 기준, 간격 이상이면 due)만 계산하고, 활동을 자동으로 주거나 바꾸지 않습니다. 날짜 계산은 `Clock` 빈(`common/ClockConfig`)을 써서 테스트에서 시각을 고정합니다.
- 이 단락의 값(요약·기준·복습·살펴볼 것)은 모두 교사용이며 학생용 응답에는 들어가지 않습니다.

## 옛 프로토타입(`~/intellij/capstone/backend`)에서

- 가져온 것: Gradle 설정과 래퍼, `application.yml` 바탕, `dev-mysql.sh`(포트·폴더·DB 이름만 바꿈), ProblemDetail 오류 처리(`ErrorCode`, `NeulbomException`), JWT 발급·검증 구조(`SecurityConfig`, `JwtService`, `AuthPrincipal`), 학급 코드 생성기, 로그인 시도 제한(메모리).
- 가져오지 않은 것: 리프레시 토큰과 그 표, 교사 가입 API, JWT 비밀키 기본값, `X-Forwarded-For` 기준 시도 제한, AI 문항 생성·LLM, 대시보드·알림(SSE), 수업 기록, 수준 추천·간격 반복 알고리즘, JSON 열, actuator·springdoc·restclient 의존성, CORS 설정.
