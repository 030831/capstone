#!/usr/bin/env bash
# 발표용 시연 원클릭 런처: MySQL(3308) → 시연 DB → 백엔드(8080) → 화면 빌드 → 미리보기(4173) → 시연 자료 만들기.
#
#   scripts/demo-up.sh                      # 시연 전용 DB neulbom_demo_v2 로 전부 켭니다
#   scripts/demo-up.sh --skip-build         # 이미 npm run build 가 돼 있으면 빌드를 건너뜁니다
#   scripts/demo-up.sh --db neulbom_capstone  # 개발용 기존 DB 에 시연반을 만들 때(서버도 그 DB 를 써야 함)
#   scripts/demo-up.sh --stop               # 이 스크립트가 띄운 백엔드·미리보기만 끕니다(MySQL 은 끄지 않음)
#   리허설에서 승인 대기 문항을 승인해 버렸고 처음 상태가 필요하면, 지우지 말고 새 DB 이름으로 다시 띄웁니다:
#   scripts/demo-up.sh --stop && scripts/demo-up.sh --db neulbom_demo_v3
#
# 이미 8080 에 서버가 떠 있으면 다시 띄우지 않고 그 서버를 씁니다. 그 서버가 어느 DB 를 쓰는지는 알 수 없으므로,
# 시더(scripts/demo-seed.mjs)가 --db 와 같은 DB 인지 학급 목록으로 대조하고 다르면 아무것도 쓰지 않고 멈춥니다.
# 이미 4173 에 화면 서버가 떠 있으면 그것을 씁니다. 이 스크립트가 띄운 프로세스의 PID 만 .demo/*.pid 에 기록하고
# --stop 은 그 PID 만 끕니다. 첫 실행은 빌드(npm run build)와 서버 시작 때문에 시간이 걸립니다.
# 테스트 DB(*_test)는 거부합니다. DB 를 지우는 기능은 없습니다.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DEMO_DIR="$ROOT/.demo"
# 화면(교사·학생 앱)은 서버가 8080 에 있다고 가정하므로 보통은 바꾸지 않습니다. 스크립트 시험용으로만 환경변수로 바꿀 수 있습니다.
API_PORT="${DEMO_API_PORT:-8080}"
WEB_PORT="${DEMO_WEB_PORT:-4173}"
DB_NAME="neulbom_demo_v2"
SKIP_BUILD=0
DO_STOP=0

# MySQL 기본값은 server/scripts/dev-mysql.sh 와 같습니다.
MYSQL_HOME="${MYSQL_HOME:-/usr/local/mysql}"
MYSQL_PORT="${MYSQL_PORT:-3308}"
MYSQL_BASE="${NEULBOM_MYSQL_DIR:-$HOME/.local/share/neulbom-capstone/mysql}"
MYSQL_SOCKET="$MYSQL_BASE/run/mysql.sock"
DB_USER="${DB_USER:-neulbom}"
DB_PASSWORD="${DB_PASSWORD:-neulbom}"

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --skip-build) SKIP_BUILD=1 ;;
    --stop) DO_STOP=1 ;;
    --db)
      [ $# -ge 2 ] || { echo "--db 뒤에 DB 이름이 필요합니다." >&2; exit 2; }
      DB_NAME="$2"; shift ;;
    --db=*) DB_NAME="${1#--db=}" ;;
    -h|--help) usage; exit 0 ;;
    *) echo "알 수 없는 옵션: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

listening_pid() { lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null | head -n 1 || true; }

pid_alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }

# stop_recorded 이름 이름에_들어_있어야_하는_문자열 — .demo/이름.pid 의 PID 가 우리가 띄운 프로세스일 때만 끕니다.
stop_recorded() {
  local name="$1" must="$2" file="$DEMO_DIR/$1.pid" pid cmd
  if [ ! -f "$file" ]; then echo "  $name: 기록된 PID 없음(이 스크립트가 띄운 것이 없음)"; return 0; fi
  pid="$(cat "$file")"
  if ! pid_alive "$pid"; then echo "  $name: PID $pid 는 이미 꺼져 있음"; rm -f "$file"; return 0; fi
  cmd="$(ps -p "$pid" -o command= 2>/dev/null || true)"
  case "$cmd" in
    *"$must"*) ;;
    *) echo "  $name: PID $pid 는 다른 프로세스라 건드리지 않음"; rm -f "$file"; return 0 ;;
  esac
  kill "$pid"
  for _ in $(seq 1 30); do pid_alive "$pid" || break; sleep 0.5; done
  if pid_alive "$pid"; then echo "  $name: PID $pid 가 30초 안에 꺼지지 않음(수동 확인 필요)"; return 1; fi
  rm -f "$file"
  echo "  $name: PID $pid 종료"
}

if [ "$DO_STOP" -eq 1 ]; then
  echo "이 스크립트가 띄운 프로세스만 끕니다(MySQL 은 그대로)."
  # 하나가 꺼지지 않아도(set -e) 나머지는 마저 끄도록 각각 결과를 따로 받습니다.
  STOP_FAIL=0
  stop_recorded backend "neulbom-server" || STOP_FAIL=1
  stop_recorded preview "vite" || STOP_FAIL=1
  exit "$STOP_FAIL"
fi

# 이 프로젝트의 DB 는 3308 하나입니다(3306 은 시스템, 3307 은 보관본). 다른 포트를 주면 시작하지 않습니다.
if [ "$MYSQL_PORT" != "3308" ]; then echo "MYSQL_PORT 는 3308 만 쓸 수 있습니다(받은 값: $MYSQL_PORT)." >&2; exit 2; fi
case "$DB_NAME" in
  *[!A-Za-z0-9_]*|"") echo "DB 이름은 영문·숫자·밑줄만 쓸 수 있습니다: $DB_NAME" >&2; exit 2 ;;
esac
# 대소문자와 상관없이 *_test 는 거부합니다(시더 scripts/demo-seed.mjs 와 같은 규칙).
case "$(printf '%s' "$DB_NAME" | tr '[:upper:]' '[:lower:]')" in
  *_test) echo "테스트 DB($DB_NAME)는 시연 대상이 아닙니다." >&2; exit 2 ;;
esac

mkdir -p "$DEMO_DIR"
echo "== 늘봄 시연 준비 (DB: $DB_NAME) =="

# 1) MySQL
echo "[1/6] MySQL ${MYSQL_PORT}"
"$ROOT/server/scripts/dev-mysql.sh" start

# 2) DB 준비(없으면 만들고 neulbom 계정에 권한 부여. dev-mysql.sh init 과 같은 방식)
echo "[2/6] DB 준비: $DB_NAME"
"$MYSQL_HOME/bin/mysql" --socket="$MYSQL_SOCKET" -uroot <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'%' IDENTIFIED BY '$DB_PASSWORD';
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'%', '$DB_USER'@'localhost';
FLUSH PRIVILEGES;
SQL

# 3) 백엔드
echo "[3/6] 백엔드 ${API_PORT}"
EXISTING_API="$(listening_pid "$API_PORT")"
if [ -n "$EXISTING_API" ]; then
  echo "  경고: ${API_PORT} 에 이미 서버가 떠 있어(PID $EXISTING_API) 다시 띄우지 않고 그 서버를 씁니다."
  echo "        이미 떠 있는 서버는 어느 DB 를 쓰는지 알 수 없습니다. 시더가 $DB_NAME 과 같은 DB 인지 대조하고, 다르면 멈춥니다."
else
  JAR="$ROOT/server/build/libs/neulbom-server.jar"
  if [ ! -f "$JAR" ] || [ -n "$(find "$ROOT/server/src/main" "$ROOT/server/build.gradle.kts" -type f -newer "$JAR" 2>/dev/null | head -n 1)" ]; then
    echo "  서버 jar 가 없거나 소스보다 오래되어 새로 만듭니다(./gradlew bootJar)."
    (cd "$ROOT/server" && ./gradlew bootJar -q)
  fi
  DB_URL="jdbc:mysql://127.0.0.1:${MYSQL_PORT}/${DB_NAME}?serverTimezone=Asia/Seoul&characterEncoding=UTF-8&allowPublicKeyRetrieval=true&useSSL=false"
  (
    cd "$ROOT/server"
    SPRING_PROFILES_ACTIVE=local SPRING_DATASOURCE_URL="$DB_URL" SERVER_PORT="$API_PORT" \
      nohup java -Dfile.encoding=UTF-8 -jar "$JAR" >> "$DEMO_DIR/backend.log" 2>&1 &
    echo $! > "$DEMO_DIR/backend.pid"
  )
  BACK_PID="$(cat "$DEMO_DIR/backend.pid")"
  echo "  백엔드를 띄웠습니다(PID $BACK_PID, 로그 .demo/backend.log). 준비될 때까지 기다립니다."
  READY=0
  for _ in $(seq 1 180); do
    if ! pid_alive "$BACK_PID"; then
      echo "백엔드가 도중에 종료됐습니다. 로그 마지막 줄:" >&2; tail -n 20 "$DEMO_DIR/backend.log" >&2; rm -f "$DEMO_DIR/backend.pid"; exit 1
    fi
    CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${API_PORT}/api/public/classrooms/ZZZZZZ/students" 2>/dev/null || true)"
    case "$CODE" in 2*|3*|4*) READY=1; break ;; esac
    sleep 1
  done
  [ "$READY" -eq 1 ] || { echo "백엔드가 180초 안에 준비되지 않았습니다. 로그: $DEMO_DIR/backend.log" >&2; exit 1; }
  echo "  백엔드 준비 완료."
fi

# 4) 화면 빌드
if [ "$SKIP_BUILD" -eq 1 ]; then
  echo "[4/6] 빌드 건너뜀(--skip-build)"
  [ -d "$ROOT/dist" ] || { echo "dist/ 가 없어 --skip-build 를 쓸 수 없습니다. 옵션 없이 다시 실행하세요." >&2; exit 1; }
else
  echo "[4/6] npm run build"
  npm run build
fi

# 5) 미리보기 서버
echo "[5/6] 화면 서버 ${WEB_PORT}"
EXISTING_WEB="$(listening_pid "$WEB_PORT")"
if [ -n "$EXISTING_WEB" ]; then
  echo "  ${WEB_PORT} 에 이미 서버가 떠 있어(PID $EXISTING_WEB) 그것을 씁니다. 이 스크립트가 띄운 것이 아니므로 --stop 으로 끄지 않습니다."
else
  nohup "$ROOT/node_modules/.bin/vite" preview --port "$WEB_PORT" --host 127.0.0.1 --strictPort >> "$DEMO_DIR/preview.log" 2>&1 &
  echo $! > "$DEMO_DIR/preview.pid"
  for _ in $(seq 1 30); do
    CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${WEB_PORT}/" 2>/dev/null || true)"
    [ "$CODE" = "200" ] && break
    sleep 1
  done
  [ "$CODE" = "200" ] || { echo "화면 서버가 준비되지 않았습니다. 로그: $DEMO_DIR/preview.log" >&2; exit 1; }
  echo "  화면 서버를 띄웠습니다(PID $(cat "$DEMO_DIR/preview.pid"), 로그 .demo/preview.log)."
fi

# 6) 시연 자료
echo "[6/6] 시연 자료 만들기"
echo
node "$ROOT/scripts/demo-seed.mjs" --api "http://127.0.0.1:${API_PORT}" --db "$DB_NAME" --web "http://127.0.0.1:${WEB_PORT}"

echo
echo "준비 끝. 끄려면: scripts/demo-up.sh --stop  (MySQL 은 켜 둡니다)"
