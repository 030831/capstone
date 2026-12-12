#!/usr/bin/env bash
# 켜져 있는 로컬 서버에 시연 자료를 만듭니다(curl + jq).
#
#   cd server && SPRING_PROFILES_ACTIVE=local ./gradlew bootRun     # 먼저 서버를 켭니다
#   ./scripts/demo-setup.sh                                          # 다른 터미널에서 실행
#
# 하는 일: 교사 로그인 → 학급 "시연반" → 가명 학생 3명(한 명은 PIN 1234) → 각 학생에게 mult-가, mult-라 주기
#          → 하늘의 mult-가 를 종이로 푼 예시(문항1 맞음, 문항2 틀림, 문항3 미입력, 문항1에 "혼자 풂" 관찰 기록)
#          → 하늘의 mult-가 에 교사 기준 예시(혼자 맞힌 문항 6 이상인 회차가 2번 이어지면, 복습 간격 7일)
#          → 학급 코드와 학생 목록 출력.
# 여러 번 실행해도 됩니다. "시연반"이 이미 있으면 그 학급을, 같은 가명의 학생이 있으면 그 학생을 다시 쓰고,
# 이미 받은 활동은 서버가 건너뜁니다. 종이 회차도 이미 있으면 새로 만들지 않고 가장 최근 것에 같은 값을 다시 적습니다.
# 기준은 PUT 이라 다시 실행하면 같은 값으로 덮어씁니다(줄이 늘지 않음).
#
# 더 풍부한 발표용 시연(학생 4명·과거 회차·승인 대기 문항 포함)은 scripts/demo-up.sh 를 쓰세요.
# 주의: scripts/demo-seed.mjs 가 만든 "시연반"(학생 별님이 있는 반)에는 이 스크립트를 쓰지 않습니다. 학생 "별"을 덧붙이고
#       하늘의 종이 회차와 기준을 덮어써서 발표 장면이 바뀌기 때문입니다. 그런 반을 찾으면 아무것도 쓰지 않고 멈춥니다.
#
# 바꿀 수 있는 값(환경변수): API(기본 http://localhost:8080), TEACHER_EMAIL, TEACHER_PASSWORD
set -euo pipefail

API="${API:-http://localhost:8080}"
TEACHER_EMAIL="${TEACHER_EMAIL:-teacher@neulbom.kr}"
TEACHER_PASSWORD="${TEACHER_PASSWORD:-neulbom1234}"
CLASS_NAME="시연반"
ITEM_SET_CODES=("mult-가" "mult-라")
# 가명|아바타|PIN(없으면 빈칸)
STUDENTS=("하늘|rabbit|" "바다|bear|1234" "별|cat|")

command -v jq >/dev/null || { echo "jq 가 필요합니다."; exit 1; }

TOKEN=""

# call 메서드 주소 [JSON본문] → 응답 본문을 출력. 2xx 가 아니면 상태와 본문을 보여 주고 멈춥니다.
call() {
  local method="$1" path="$2" body="${3:-}"
  local args=(-sS -X "$method" -w $'\n%{http_code}' -H "Accept: application/json")
  [[ -n "$TOKEN" ]] && args+=(-H "Authorization: Bearer $TOKEN")
  [[ -n "$body" ]] && args+=(-H "Content-Type: application/json" --data-binary "$body")
  local out
  if ! out=$(curl "${args[@]}" "$API$path"); then
    echo "서버에 연결하지 못했습니다: $API (서버가 켜져 있는지 확인하세요)" >&2
    exit 1
  fi
  local status="${out##*$'\n'}"
  local resp="${out%$'\n'*}"
  if [[ "$status" != 2* ]]; then
    echo "요청 실패: $method $path → $status" >&2
    echo "$resp" >&2
    exit 1
  fi
  printf '%s' "$resp"
}

# 1) 교사 로그인
TOKEN=$(call POST /api/auth/teacher/login \
  "$(jq -n --arg e "$TEACHER_EMAIL" --arg p "$TEACHER_PASSWORD" '{email:$e, password:$p}')" | jq -r .accessToken)

# 2) 학급: "시연반"이 있으면 가장 먼저 만든 것을 다시 쓰고, 없으면 만듭니다.
CLASSROOM=$(call GET /api/teacher/classrooms | jq -c --arg n "$CLASS_NAME" '[.[] | select(.name == $n)] | sort_by(.id) | .[0] // empty')
if [[ -z "$CLASSROOM" ]]; then
  CLASSROOM=$(call POST /api/teacher/classrooms "$(jq -n --arg n "$CLASS_NAME" '{name:$n}')")
  echo "학급을 만들었습니다: $CLASS_NAME"
else
  echo "이미 있는 학급을 씁니다: $CLASS_NAME"
fi
CLASSROOM_ID=$(jq -r .id <<<"$CLASSROOM")
JOIN_CODE=$(jq -r .joinCode <<<"$CLASSROOM")

# 3) 학생: 같은 가명이 없을 때만 만듭니다.
EXISTING=$(call GET "/api/teacher/classrooms/$CLASSROOM_ID/students")
if [[ -n "$(jq -r '.[] | select(.alias == "별님") | .id' <<<"$EXISTING" | head -n 1)" ]]; then
  echo "이 '$CLASS_NAME'은 scripts/demo-seed.mjs 가 만든 발표용 학급(학생 별님 있음)입니다. 덮어쓰지 않도록 아무것도 쓰지 않고 멈춥니다." >&2
  echo "발표용 자료를 다시 맞추려면 저장소 루트에서 scripts/demo-up.sh 를 실행하세요." >&2
  exit 1
fi
STUDENT_IDS=()
for entry in "${STUDENTS[@]}"; do
  IFS='|' read -r alias avatar pin <<<"$entry"
  id=$(jq -r --arg a "$alias" '.[] | select(.alias == $a) | .id' <<<"$EXISTING" | head -n 1)
  if [[ -z "$id" ]]; then
    body=$(jq -n --arg a "$alias" --arg v "$avatar" --arg p "$pin" \
      '{alias:$a, avatar:$v} + (if $p == "" then {} else {pin:$p} end)')
    id=$(call POST "/api/teacher/classrooms/$CLASSROOM_ID/students" "$body" | jq -r .id)
    echo "학생을 만들었습니다: $alias"
  fi
  STUDENT_IDS+=("$id")
done
IDS_JSON=$(printf '%s\n' "${STUDENT_IDS[@]}" | jq -s 'map(tonumber)')

# 4) 활동 주기: 문항 묶음 code 로 id 를 찾아 세 학생에게 줍니다(이미 받은 학생은 서버가 건너뜀).
ITEM_SETS=$(call GET /api/teacher/item-sets)
for code in "${ITEM_SET_CODES[@]}"; do
  set_id=$(jq -r --arg c "$code" '.[] | select(.code == $c) | .id' <<<"$ITEM_SETS")
  [[ -n "$set_id" ]] || { echo "문항 묶음을 찾지 못했습니다: $code" >&2; exit 1; }
  result=$(call POST /api/teacher/assignments "$(jq -n --argjson s "$set_id" --argjson ids "$IDS_JSON" '{itemSetId:$s, studentIds:$ids}')")
  echo "활동 $code: 새로 줌 $(jq '.created | length' <<<"$result")명, 이미 받음 $(jq '.skippedStudentIds | length' <<<"$result")명"
done

# 5) 종이 회차 예시: 첫 학생(하늘)의 mult-가. 종이 회차가 이미 있으면 가장 최근 것을 다시 씁니다.
PAPER_STUDENT_ID="${STUDENT_IDS[0]}"
ASSIGNMENT=$(call GET "/api/teacher/classrooms/$CLASSROOM_ID/assignments" \
  | jq -c --argjson sid "$PAPER_STUDENT_ID" '.[] | select(.studentId == $sid and .itemSetCode == "mult-가")')
ASSIGNMENT_ID=$(jq -r .id <<<"$ASSIGNMENT")
PAPER_SESSION_ID=$(jq -r '[.sessions[] | select(.medium == "PAPER")] | sort_by(.id) | last | .id // empty' <<<"$ASSIGNMENT")
if [[ -z "$PAPER_SESSION_ID" ]]; then
  PAPER_SESSION_ID=$(call POST "/api/teacher/assignments/$ASSIGNMENT_ID/paper-sessions" | jq -r .sessionId)
  echo "종이 회차를 만들었습니다: 회차 $PAPER_SESSION_ID"
else
  echo "이미 있는 종이 회차를 씁니다: 회차 $PAPER_SESSION_ID"
fi
DETAIL=$(call GET "/api/teacher/sessions/$PAPER_SESSION_ID")
ITEM1=$(jq -r '.items[0].itemId' <<<"$DETAIL")
ITEM2=$(jq -r '.items[1].itemId' <<<"$DETAIL")
ANSWER1=$(jq -c '[.items[0].blanks[].answer]' <<<"$DETAIL")            # 문항1: 정답 그대로(맞음)
WRONG2=$(jq -c '[.items[1].blanks[].answer - 1]' <<<"$DETAIL")         # 문항2: 정답보다 1 작게(틀림)
call PUT "/api/teacher/sessions/$PAPER_SESSION_ID/items/$ITEM1/paper-answer" "$(jq -n --argjson v "$ANSWER1" '{values:$v}')" >/dev/null
call PUT "/api/teacher/sessions/$PAPER_SESSION_ID/items/$ITEM2/paper-answer" "$(jq -n --argjson v "$WRONG2" '{values:$v}')" >/dev/null
call PUT "/api/teacher/sessions/$PAPER_SESSION_ID/items/$ITEM1/support-level" '{"supportLevel":"INDEPENDENT"}' >/dev/null
echo "종이 회차 $PAPER_SESSION_ID: 문항1 맞음(혼자 풂 기록), 문항2 틀림, 문항3 미입력"

# 6) 기준 예시: 하늘의 mult-가. 기준을 정하는 것은 교사이고, 서버는 기록이 이 기준에 닿았는지만 알려 줍니다.
CRITERION=$(call PUT "/api/teacher/assignments/$ASSIGNMENT_ID/criterion" \
  '{"basis":"INDEPENDENT_CORRECT","minItems":6,"consecutiveSessions":2,"reviewIntervalDays":7}')
echo "기준: $(jq -r .criterionText <<<"$CRITERION")"
echo "  지금: $(jq -r .statusText <<<"$CRITERION")"

# 7) 결과 출력
echo
echo "학급 코드: $JOIN_CODE"
echo "학생:"
call GET "/api/teacher/classrooms/$CLASSROOM_ID/students" | jq -r '.[] | "  - \(.alias) (id \(.id))" + (if .hasPin then " · PIN 있음" else "" end)'
echo "  (이 스크립트가 만든 학생 중 PIN 이 있는 학생은 바다, PIN 1234)"
echo
echo "학생 화면: npm run dev → http://127.0.0.1:5173/student.html#/c/$JOIN_CODE"
echo "교사 앱:   http://127.0.0.1:5173/teacher.html  ($TEACHER_EMAIL 로 로그인, 학급 고르기에서 $CLASS_NAME 선택)"
