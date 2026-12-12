#!/usr/bin/env bash
# 로컬 개발용 MySQL 인스턴스 관리 스크립트 (sudo 불필요, 사용자 홈 디렉터리에 데이터 저장)
# Docker 가 없는 환경에서 /usr/local/mysql (MySQL Community DMG 설치본) 바이너리를 재사용합니다.
#
#   server/scripts/dev-mysql.sh init     # 최초 1회: 데이터 디렉터리 초기화 + DB/계정 생성
#   server/scripts/dev-mysql.sh start    # 서버 시작 (백그라운드)
#   server/scripts/dev-mysql.sh stop     # 서버 종료
#   server/scripts/dev-mysql.sh status   # 상태 확인
#   server/scripts/dev-mysql.sh shell    # mysql 클라이언트 접속
#   server/scripts/dev-mysql.sh reset    # 데이터 전부 삭제 후 재초기화 (주의)
set -euo pipefail

MYSQL_HOME="${MYSQL_HOME:-/usr/local/mysql}"
# 시스템 MySQL(3306), 옛 프로토타입 MySQL(3307)과 겹치지 않도록 기본값은 3308 입니다.
MYSQL_PORT="${MYSQL_PORT:-3308}"
BASE_DIR="${NEULBOM_MYSQL_DIR:-$HOME/.local/share/neulbom-capstone/mysql}"
DATA_DIR="$BASE_DIR/data"
RUN_DIR="$BASE_DIR/run"
LOG_FILE="$BASE_DIR/mysqld.log"
SOCKET="$RUN_DIR/mysql.sock"
PID_FILE="$RUN_DIR/mysqld.pid"
DB_NAME="${DB_NAME:-neulbom_capstone}"   # 테스트 DB 는 ${DB_NAME}_test = neulbom_capstone_test
DB_USER="${DB_USER:-neulbom}"
DB_PASSWORD="${DB_PASSWORD:-neulbom}"

MYSQLD="$MYSQL_HOME/bin/mysqld"
MYSQL="$MYSQL_HOME/bin/mysql"
MYSQLADMIN="$MYSQL_HOME/bin/mysqladmin"

[[ -x "$MYSQLD" ]] || { echo "mysqld 를 찾을 수 없습니다: $MYSQLD (MYSQL_HOME 환경변수를 확인하세요)"; exit 1; }

is_running() {
  [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

wait_ready() {
  for _ in $(seq 1 60); do
    if "$MYSQLADMIN" --socket="$SOCKET" -uroot ping >/dev/null 2>&1; then return 0; fi
    sleep 0.5
  done
  echo "MySQL 이 60초 내에 준비되지 않았습니다. 로그: $LOG_FILE"; tail -20 "$LOG_FILE"; return 1
}

cmd_start() {
  if is_running; then echo "이미 실행 중 (pid $(cat "$PID_FILE"), port $MYSQL_PORT)"; return 0; fi
  [[ -d "$DATA_DIR/mysql" ]] || { echo "데이터 디렉터리가 없습니다. 먼저 'init' 을 실행하세요."; exit 1; }
  mkdir -p "$RUN_DIR"
  nohup "$MYSQLD" --no-defaults \
    --basedir="$MYSQL_HOME" --datadir="$DATA_DIR" \
    --port="$MYSQL_PORT" --bind-address=127.0.0.1 \
    --socket="$SOCKET" --pid-file="$PID_FILE" --log-error="$LOG_FILE" \
    --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_ai_ci \
    --default-time-zone='+09:00' --mysqlx=OFF \
    >/dev/null 2>&1 &
  wait_ready
  echo "MySQL 시작됨: 127.0.0.1:$MYSQL_PORT (socket: $SOCKET)"
}

cmd_stop() {
  if ! is_running; then echo "실행 중이 아닙니다."; return 0; fi
  "$MYSQLADMIN" --socket="$SOCKET" -uroot shutdown
  echo "MySQL 종료됨"
}

cmd_init() {
  mkdir -p "$DATA_DIR" "$RUN_DIR"
  if [[ -d "$DATA_DIR/mysql" ]]; then
    echo "데이터 디렉터리가 이미 있습니다 ($DATA_DIR). DB/계정만 (재)생성합니다."
  else
    echo "데이터 디렉터리 초기화 중: $DATA_DIR"
    "$MYSQLD" --no-defaults --initialize-insecure --basedir="$MYSQL_HOME" --datadir="$DATA_DIR" --log-error="$LOG_FILE"
  fi
  cmd_start
  "$MYSQL" --socket="$SOCKET" -uroot <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}_test\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'%' IDENTIFIED BY '$DB_PASSWORD';
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'%', '$DB_USER'@'localhost';
GRANT ALL PRIVILEGES ON \`${DB_NAME}_test\`.* TO '$DB_USER'@'%', '$DB_USER'@'localhost';
FLUSH PRIVILEGES;
SQL
  echo "DB 준비 완료: $DB_NAME, ${DB_NAME}_test (user: $DB_USER / $DB_PASSWORD)"
}

cmd_status() {
  if is_running; then
    echo "실행 중 (pid $(cat "$PID_FILE"), port $MYSQL_PORT)"
    "$MYSQLADMIN" --socket="$SOCKET" -uroot status
  else
    echo "중지됨"
  fi
}

cmd_shell() { exec "$MYSQL" --socket="$SOCKET" -u"$DB_USER" -p"$DB_PASSWORD" "$DB_NAME"; }

cmd_reset() {
  read -r -p "모든 로컬 개발 데이터($DATA_DIR)를 삭제합니다. 계속할까요? [y/N] " ans
  [[ "$ans" == "y" || "$ans" == "Y" ]] || { echo "취소"; exit 0; }
  cmd_stop || true
  rm -rf "$DATA_DIR"
  cmd_init
}

case "${1:-}" in
  init) cmd_init ;;
  start) cmd_start ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  shell) cmd_shell ;;
  reset) cmd_reset ;;
  *) echo "사용법: $0 {init|start|stop|status|shell|reset}"; exit 1 ;;
esac
