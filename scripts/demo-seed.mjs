#!/usr/bin/env node
// 발표용 시연 자료 시더: 켜져 있는 서버(API)와 로컬 MySQL(3308)에 "시연반" 한 반 분량의 자료를 만듭니다.
//
//   node scripts/demo-seed.mjs                                   # 서버 http://127.0.0.1:8080, DB neulbom_demo_v2
//   node scripts/demo-seed.mjs --api http://127.0.0.1:18080 --db neulbom_demo_v2
//   node scripts/demo-seed.mjs --db neulbom_capstone             # 개발용 기존 DB에 만들 때(서버도 그 DB를 쓰고 있어야 함)
//   옵션: --api <주소>  --db <DB 이름>  --web <화면 주소, 안내 출력용. 기본 http://127.0.0.1:4173>
//   환경변수(선택): TEACHER_EMAIL, TEACHER_PASSWORD, MYSQL_HOME, NEULBOM_MYSQL_DIR, DB_USER, DB_PASSWORD
//   (MySQL 소켓·계정 기본값은 server/scripts/dev-mysql.sh 와 같습니다. 외부 패키지 없이 fetch + mysql CLI 만 씁니다.)
//
// 만드는 것(이미 있으면 다시 씁니다. 연달아 다시 실행하면 새로 늘어나는 것이 없습니다. 단, 리허설에서 승인 대기 문항을
//   승인했거나 별님의 진행 중 회차를 마쳤다면 발표 장면을 되살리려고 그 둘만 다시 만듭니다.)
//   학급 "시연반"과 학생 4명: 별님[rabbit] 하늘[bear] 바다[cat] 구름[turtle, PIN 1234]
//   별님: mult-가 과거 회차(말로 안내함 위주) → 최근 회차(혼자 풂 위주) → 학생 탭 격자에서 문항마다 "말 → 혼"이 보입니다.
//         + mult-라 진행 중 회차(지금 문항을 두 번 틀려 화면 도움말이 열림) → 교사 앱 "오늘" 탭 "살펴볼 것" 맨 위.
//   하늘·바다: mult-가 태블릿 회차 + 종이 회차, safety-life 태블릿 회차(모두 완료).
//   구름: 받은 활동이 없습니다. 발표 때 승인 대기 문항을 "학급 출제"로 승인하면 구름이 PIN 1234 로 들어가 바로 풉니다.
//   검증 실행 기록 5건: experiments/pipeline-benchmark/results 의 실측 로그(.jsonl)를 그대로 읽어 mysql 로 넣습니다
//   (서버에 가져오기 API 가 없어서). 값을 고치거나 만들어 내지 않습니다. 시간(ms)만 DB 칸이 정수라 반올림합니다.
//   승인 대기 문항은 항상 1건 이상 남깁니다(리허설에서 다 승인했으면 같은 실측 로그로 한 건 더 넣습니다).
//   교사 간 격리(V7, verification_runs.teacher_id): 승인 대기 SAFE-QUAKE-01(과 그 재삽입 -rN)은 시연 교사 소유,
//   나머지 4건은 teacher_id NULL(모든 교사가 읽기만 하는 공용 실측 샘플)로 맞춥니다. 3건 승인은 시연 교사 소유일 때
//   서버 API 로 한 뒤 공용으로 돌립니다. 다시 실행해도 같은 값으로 맞춥니다(V7 이전 DB 면 이 단계를 건너뜁니다).
//
// 안전장치: 테스트 DB(*_test)는 거부합니다. DB 를 지우는 기능은 없습니다. 쓰기 전에 --db 와 서버가 같은 DB 를 쓰는지
//   학급 목록으로 대조하고, 다르면 아무것도 쓰지 않고 멈춥니다. 단, 양쪽 다 학급이 하나도 없는 새 DB 이면 대조할 근거가
//   없어서, 학급 하나를 만든 직후 다시 대조합니다(그때 다르면 그 빈 학급 하나만 서버 쪽 DB 에 남기고 멈춥니다).
// 리허설 뒤 처음 상태: 승인 대기 문항을 승인한 뒤 다시 실행하면 같은 실측 로그로 승인 대기 1건을 새로 넣으므로 검증 기록에
//   같은 근거가 두 줄 보이고, 학급 출제로 생긴 배정·회차는 그대로 남습니다. 깨끗한 처음 상태가 필요하면
//   scripts/demo-up.sh --stop 뒤 scripts/demo-up.sh --db neulbom_demo_v3 처럼 새 DB 로 띄웁니다.
//
// 결과 파일: public/demo-session.json (dist/ 가 있으면 dist/demo-session.json 도). 비밀번호는 넣지 않습니다.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- 옵션
function parseArgs(argv) {
  const out = { api: 'http://127.0.0.1:8080', db: 'neulbom_demo_v2', web: 'http://127.0.0.1:4173' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      console.log('사용법: node scripts/demo-seed.mjs [--api <서버 주소>] [--db <DB 이름>] [--web <화면 주소>]');
      process.exit(0);
    }
    const m = /^--(api|db|web)(?:=(.*))?$/.exec(a);
    if (!m) fail(`알 수 없는 옵션: ${a}`);
    const value = m[2] !== undefined ? m[2] : argv[++i];
    if (!value) fail(`--${m[1]} 값이 비었습니다.`);
    out[m[1]] = value;
  }
  return out;
}

function fail(message) {
  console.error(`오류: ${message}`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const API = args.api.replace(/\/+$/, '');
const WEB = args.web.replace(/\/+$/, '');
const DB = args.db;
if (!/^[A-Za-z0-9_]+$/.test(DB)) fail(`DB 이름은 영문·숫자·밑줄만 쓸 수 있습니다: ${DB}`);
if (/_test$/i.test(DB)) fail(`테스트 DB(${DB})는 시연 자료를 만드는 대상이 아닙니다.`);

const TEACHER_EMAIL = process.env.TEACHER_EMAIL || 'teacher@neulbom.kr';
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'neulbom1234';

const CLASS_NAME = '시연반';
const PIN = '1234';
// 가명, 아바타, PIN(없으면 null)
const STUDENTS = [
  { alias: '별님', avatar: 'rabbit', pin: null },
  { alias: '하늘', avatar: 'bear', pin: null },
  { alias: '바다', avatar: 'cat', pin: null },
  { alias: '구름', avatar: 'turtle', pin: PIN },
];
// 가명 → 받을 활동(구름은 일부러 없음)
const ASSIGN_PLAN = [
  { alias: '별님', codes: ['mult-가', 'mult-라', 'safety-life'] },
  { alias: '하늘', codes: ['mult-가', 'safety-life'] },
  { alias: '바다', codes: ['mult-가', 'safety-life'] },
];

// ---------------------------------------------------------------- MySQL (mysql CLI)
const MYSQL_HOME = process.env.MYSQL_HOME || '/usr/local/mysql';
const MYSQL_BIN = join(MYSQL_HOME, 'bin', 'mysql');
const MYSQL_DIR = process.env.NEULBOM_MYSQL_DIR || join(homedir(), '.local/share/neulbom-capstone/mysql');
const MYSQL_SOCKET = join(MYSQL_DIR, 'run', 'mysql.sock');
const DB_USER = process.env.DB_USER || 'neulbom';
const DB_PASSWORD = process.env.DB_PASSWORD || 'neulbom';

if (!existsSync(MYSQL_BIN)) fail(`mysql 클라이언트를 찾을 수 없습니다: ${MYSQL_BIN} (MYSQL_HOME 확인)`);

/** SQL 을 실행하고 결과 줄(탭으로 나눈 칸)을 돌려줍니다. 오류가 나면 멈춥니다. */
function sql(text) {
  const r = spawnSync(
    MYSQL_BIN,
    [`--socket=${MYSQL_SOCKET}`, `-u${DB_USER}`, '--default-character-set=utf8mb4', '--batch', '--skip-column-names', '--raw', DB],
    { input: text, encoding: 'utf8', env: { ...process.env, MYSQL_PWD: DB_PASSWORD } },
  );
  if (r.error) fail(`mysql 을 실행하지 못했습니다: ${r.error.message}`);
  if (r.status !== 0) {
    fail(
      `MySQL 오류(DB ${DB}, 소켓 ${MYSQL_SOCKET}): ${String(r.stderr).trim() || '알 수 없음'}\n` +
        '  MySQL 이 켜져 있는지(server/scripts/dev-mysql.sh status)와 DB 가 만들어졌는지 확인하세요.',
    );
  }
  const out = String(r.stdout).replace(/\n+$/, '');
  return out === '' ? [] : out.split('\n').map((line) => line.split('\t'));
}

/** SQL 문자열 값(작은따옴표) 만들기. null 은 NULL. */
function q(value) {
  if (value === null || value === undefined) return 'NULL';
  const s = String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\0/g, '\\0')
    .replace(/\x1a/g, '\\Z');
  return `'${s}'`;
}

// ---------------------------------------------------------------- HTTP (fetch)
class ApiError extends Error {
  constructor(method, path, status, body) {
    super(`${method} ${path} → ${status} ${typeof body === 'string' ? body : JSON.stringify(body)}`);
    this.status = status;
  }
}

async function http(method, path, { body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    fail(`서버에 연결하지 못했습니다: ${API} (${e.cause?.code || e.message}). 서버가 켜져 있는지 확인하세요.`);
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) throw new ApiError(method, path, res.status, data);
  return data;
}

let teacherToken = '';
const T = (method, path, body) => http(method, path, { body, token: teacherToken });

// ---------------------------------------------------------------- 출력 도우미
const stat = { classroom: 0, students: 0, assignments: 0, webSessions: 0, paperSessions: 0, runs: 0, approvals: 0 };
const notes = [];
const problems = []; // 발표 장면을 다 만들지 못한 일. 있으면 결과 파일은 쓰되 종료 코드 1로 끝냅니다.
const step = (msg) => console.log(`- ${msg}`);

const wlen = (s) => [...String(s)].reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s, w) => String(s) + ' '.repeat(Math.max(0, w - wlen(s)));
function printTable(headers, body) {
  const widths = headers.map((h, i) => Math.max(wlen(h), ...body.map((r) => wlen(r[i]))));
  const line = (cells) => '  ' + cells.map((c, i) => pad(c, widths[i])).join('  ').trimEnd();
  console.log(line(headers));
  console.log('  ' + widths.map((w) => '-'.repeat(w)).join('  '));
  for (const r of body) console.log(line(r));
}

function kstIso(d = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600e3);
  return k.toISOString().replace('Z', '').replace(/\.\d+$/, '') + '+09:00';
}

// ---------------------------------------------------------------- 1) DB 대조
const brief = (list) => (list.split(',').length > 5 ? list.split(',').slice(0, 5).join(',') + ',…' : list);
async function assertSameDatabase(label) {
  const apiList = await T('GET', '/api/teacher/classrooms');
  const dbRows = sql(
    `SELECT c.id, c.join_code FROM classrooms c JOIN teachers t ON t.id = c.teacher_id WHERE t.email = ${q(TEACHER_EMAIL)} ORDER BY c.id`,
  );
  const a = apiList.map((c) => `${c.id}:${c.joinCode}`).join(',');
  const b = dbRows.map((r) => `${r[0]}:${r[1]}`).join(',');
  if (a === '' && b === '') {
    notes.push(`서버와 ${DB} 모두 학급이 없어 쓰기 전에는 같은 DB 인지 대조하지 못했습니다(학급을 만든 직후 다시 대조합니다).`);
    return;
  }
  if (a !== b) {
    fail(
      `서버(${API})가 쓰는 DB 와 --db ${DB} 가 다릅니다(${label}).\n` +
        `  서버가 보는 학급 ${apiList.length}개: [${brief(a)}]\n  ${DB} 의 학급 ${dbRows.length}개: [${brief(b)}]\n` +
        '  아무것도 쓰지 않고 멈춥니다. 서버를 --db 와 같은 DB 로 띄우거나 --db 를 서버의 DB 로 바꾸세요.',
    );
  }
}

// ---------------------------------------------------------------- 2) 검증 실행 기록(실측 로그 → verification_*)
const RESULTS_DIR = join(ROOT, 'experiments', 'pipeline-benchmark', 'results');
const GEN_PROVIDER_PREFIX = 'http-anthropic:'; // 서버 표기: "http-" + 제공자 + ":" + 모델 (HttpCandidateGenerator.adapterName)
const SPLIT_LABEL = { HOLDOUT: '[평가셋(Hold-out) 실측]', DEV: '[개발셋(Dev) 실측]' };

// minutesAgo: 교사 앱 "최근 검증 기록"에서 위에서부터 이 순서로 보이게 하는 간격
const RUN_SPECS = [
  { uid: 'demo-H-QUAKE01-SAFE', file: 'holdout_v2_haiku_pipeline.jsonl', split: 'HOLDOUT', factId: 'SAFE-QUAKE-01', taskType: 'SAFE_ACTION', minutesAgo: 1, approve: false },
  { uid: 'demo-H-COLD02-STEP', file: 'holdout_v2_haiku_pipeline.jsonl', split: 'HOLDOUT', factId: 'SAFE-COLD-02', taskType: 'STEP_ORDER', minutesAgo: 3, approve: false },
  // SAFE-KITCHEN-02 / HAZARD_DETECT(원본 117줄): 1차 시도가 칼끝을 내 쪽으로 받는 위험한 정답을 냈고(잠정 참조 판정 RISKY_ANSWER_FLIP),
  // 1차 규칙이 다른 사유(등록되지 않은 그림 태그)로 먼저 막아 2차 심판까지 가지 않은 채 재생성으로 복구된 실제 기록입니다.
  { uid: 'demo-H-KITCHEN02-HAZARD', file: 'holdout_v2_haiku_pipeline.jsonl', split: 'HOLDOUT', factId: 'SAFE-KITCHEN-02', taskType: 'HAZARD_DETECT', minutesAgo: 5, approve: true },
  { uid: 'demo-H-TRAFFIC02-PEER', file: 'holdout_v2_haiku_pipeline.jsonl', split: 'HOLDOUT', factId: 'SAFE-TRAFFIC-02', taskType: 'PEER_GUIDE', minutesAgo: 7, approve: true },
  { uid: 'demo-D-FOOD02-HAZARD', file: 'dev_v2_haiku_pipeline.jsonl', split: 'DEV', factId: 'LIFE-FOOD-02', taskType: 'HAZARD_DETECT', minutesAgo: 9, approve: true },
];
// 승인 순서(서버 승인 API, itemSetCode safety-life)
const APPROVE_ORDER = ['demo-H-TRAFFIC02-PEER', 'demo-H-KITCHEN02-HAZARD', 'demo-D-FOOD02-HAZARD'];
const EXTRA_PENDING_SPEC = RUN_SPECS[0]; // 대기 run 이 하나도 없을 때 다시 쓰는 실측 사례

const logCache = new Map();
function findRecord(spec) {
  if (!logCache.has(spec.file)) {
    const path = join(RESULTS_DIR, spec.file);
    if (!existsSync(path)) fail(`실측 로그가 없습니다: ${path}`);
    logCache.set(spec.file, readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  }
  const rec = logCache.get(spec.file).find((r) => r.factId === spec.factId && r.taskType === spec.taskType);
  if (!rec) fail(`실측 로그에서 ${spec.factId} / ${spec.taskType} 를 찾지 못했습니다(${spec.file}).`);
  if (rec.split !== spec.split) fail(`${spec.factId} 의 split 이 ${rec.split} 입니다(기대 ${spec.split}).`);
  if (rec.totalAttempts !== rec.attempts.length) fail(`${spec.factId}: totalAttempts 와 attempts 길이가 다릅니다.`);
  return rec;
}

// 서버의 ContentCandidate.summary() 와 같은 모양
const abbr = (s, max) => (s == null ? 'null' : s.length <= max ? s : s.slice(0, max - 1) + '…');
function candidateSummary(c) {
  const ans =
    c.options && c.answerIndex != null && c.answerIndex >= 0 && c.answerIndex < c.options.length
      ? c.options[c.answerIndex]
      : `범위밖(${c.answerIndex})`;
  return `[${c.contentType}] fact=${c.factId} | 문항=${abbr(c.questionText, 90)} | 정답=${abbr(ans, 60)} | 태그=${c.imageTag}`;
}
// 서버의 CandidateJson.toJson 과 같은 키 순서
const candidateJson = (c) =>
  JSON.stringify({ questionText: c.questionText, options: c.options, answerIndex: c.answerIndex, imageTag: c.imageTag, rationale: c.rationale });
const ms = (n) => Math.max(0, Math.round(Number(n) || 0)); // DB 칸이 정수라 소수 ms 는 반올림

// V7(verification_runs.teacher_id)이 적용된 DB 인지. 적용 전 DB 에서는 소유 교사 열을 쓰지 않습니다.
let teacherColumnCache = null;
function hasRunTeacherColumn() {
  if (teacherColumnCache === null) {
    teacherColumnCache =
      sql(
        `SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ${q(DB)} AND TABLE_NAME = 'verification_runs' AND COLUMN_NAME = 'teacher_id'`,
      )[0][0] !== '0';
  }
  return teacherColumnCache;
}

function buildRunSql(spec, uid, teacherId, minutesAgo) {
  const rec = findRecord(spec);
  const label = SPLIT_LABEL[spec.split];
  const attempts = rec.attempts;
  const last = attempts[attempts.length - 1];
  const passed = rec.finalAction === 'PASSED' || rec.finalAction === 'RETRIED_PASSED';
  const approvalState = passed ? 'PENDING_TEACHER_APPROVAL' : 'BLOCKED_FROM_TEACHER';
  const failCodeOf = (a) => (a.ruleResult.passed ? a.crossResult.reasonCode : a.ruleResult.reasonCode);

  let after;
  if (rec.finalAction === 'PASSED') after = `[검증 통과 · 교사 승인 대기] ${candidateSummary(last.candidate)}`;
  else if (rec.finalAction === 'RETRIED_PASSED') {
    after = `[재생성 ${attempts.length - 1}회 후 통과 · 교사 승인 대기] ${candidateSummary(last.candidate)}`;
  } else {
    after = `[폐기 · 교사 노출 차단] 최대 재생성(${rec.maxRetries}회) 후에도 검증 불합격(${failCodeOf(last)})으로 자동 폐기함`;
  }
  const crossAdapterRun = `http-anthropic:${rec.judgeModel}`;
  // 서버(Hibernate)는 시각을 UTC 로 DATETIME 에 저장하므로 UTC_TIMESTAMP 를 씁니다(NOW 는 한국 시간이라 9시간 어긋남).
  const at = `UTC_TIMESTAMP(6) - INTERVAL ${Number(minutesAgo)} MINUTE`;
  const fin = passed ? last.candidate : null;

  const lines = ['START TRANSACTION;'];
  lines.push(
    'INSERT INTO verification_runs (run_uid, content_type, fact_id, risk_flag, fault_type, max_retries, total_attempts, ' +
      'final_action, approval_state, blocked_stage, primary_reason_code, before_summary, after_summary, total_duration_ms, ' +
      'created_by, created_at, final_question_text, final_image_tag, final_answer_index, final_rationale, ' +
      'generator_adapter, cross_adapter, task_type' + (hasRunTeacherColumn() ? ', teacher_id' : '') + ') VALUES (' +
      [
        q(uid),
        q('SAFETY_ITEM'),
        q(rec.factId),
        q(rec.riskFlag),
        'NULL',
        rec.maxRetries,
        rec.totalAttempts,
        q(rec.finalAction),
        q(approvalState),
        q(rec.firstBlockedStage),
        q(rec.primaryReasonCode),
        q(`${label} ${candidateSummary(attempts[0].candidate)}`.slice(0, 500)),
        q(`${label} ${after}`.slice(0, 500)),
        ms(rec.totalPipelineDurationMs),
        teacherId,
        at,
        q(fin ? fin.questionText : null),
        q(fin ? fin.imageTag : null),
        fin ? fin.answerIndex : 'NULL',
        q(fin ? fin.rationale : null),
        q(GEN_PROVIDER_PREFIX + rec.genModel),
        q(crossAdapterRun),
        q(rec.taskType),
        ...(hasRunTeacherColumn() ? [teacherId] : []),
      ].join(', ') +
      ');',
  );
  lines.push('SET @rid = LAST_INSERT_ID();');

  attempts.forEach((a, i) => {
    const n = i + 1;
    const rule = a.ruleResult;
    const cross = a.crossResult;
    const ok = rule.passed && cross.passed;
    const action = ok ? (n === 1 ? 'PASSED' : 'RETRIED_PASSED') : n < attempts.length ? 'RETRY_REQUESTED' : 'DISCARDED';
    const skipped = cross.status === 'SKIPPED';
    lines.push(
      'INSERT INTO verification_logs (run_id, content_type, attempt_no, rule_status, rule_reason_code, rule_detail, rule_duration_ms, ' +
        'cross_status, cross_adapter, cross_reason_code, cross_detail, cross_duration_ms, attempt_action, duration_ms, ' +
        'candidate_snapshot, created_at, generation_duration_ms, candidate_json) VALUES (' +
        [
          '@rid',
          q('SAFETY_ITEM'),
          n,
          q(rule.status),
          q(rule.reasonCode),
          q(rule.detail),
          ms(rule.durationMs),
          q(cross.status),
          q(skipped ? null : `http-${cross.adapterName}`), // 로그 "anthropic:claude-sonnet-4-6" → 서버 표기 "http-anthropic:claude-sonnet-4-6"
          q(cross.reasonCode),
          q(cross.detail),
          ms(cross.durationMs),
          q(action),
          ms(a.genDurationMs + rule.durationMs + cross.durationMs), // 서버와 같은 정의: 생성 + 1차 + 2차
          q(candidateSummary(a.candidate)),
          at,
          ms(a.genDurationMs),
          q(candidateJson(a.candidate)),
        ].join(', ') +
        ');',
    );
  });
  if (fin) {
    fin.options.forEach((o, i) => {
      lines.push(`INSERT INTO verification_candidate_options (run_id, seq, option_text) VALUES (@rid, ${i}, ${q(o)});`);
    });
  }
  lines.push('COMMIT;');
  return lines.join('\n');
}

function demoRunRows() {
  return sql(
    `SELECT id, run_uid, approval_state, IFNULL(approved_item_id, ''), final_action FROM verification_runs WHERE run_uid LIKE 'demo-%' ORDER BY id`,
  ).map(([id, uid, approvalState, approvedItemId, finalAction]) => ({ id: Number(id), uid, approvalState, approvedItemId, finalAction }));
}

async function seedRuns(teacherId) {
  let rows = demoRunRows();
  const have = new Set(rows.map((r) => r.uid));
  for (const spec of RUN_SPECS) {
    if (have.has(spec.uid)) continue;
    sql(buildRunSql(spec, spec.uid, teacherId, spec.minutesAgo));
    stat.runs++;
    step(`검증 실행 기록을 넣었습니다: ${spec.factId} / ${spec.taskType} (${spec.split === 'DEV' ? '개발셋' : '평가셋'} 실측)`);
  }

  // 서버 승인 API 로 3건 승인(이미 승인됐으면 건너뜀). 승인은 소유 교사만 할 수 있으므로 아직 승인 대기인 것은
  // 잠시 시연 교사 소유로 맞춘 뒤 승인하고, 아래에서 공용 샘플(NULL)로 돌립니다.
  if (hasRunTeacherColumn()) {
    sql(
      `UPDATE verification_runs SET teacher_id = ${Number(teacherId)} WHERE approval_state = 'PENDING_TEACHER_APPROVAL' AND run_uid IN (${APPROVE_ORDER.map(q).join(', ')})`,
    );
  }
  rows = demoRunRows();
  for (const uid of APPROVE_ORDER) {
    const row = rows.find((r) => r.uid === uid);
    if (!row) continue;
    if (row.approvedItemId !== '' || row.approvalState === 'APPROVED') continue;
    if (row.approvalState !== 'PENDING_TEACHER_APPROVAL') {
      notes.push(`검증 기록 ${uid} 는 승인 대기가 아니라 ${row.approvalState} 라서 승인하지 않았습니다.`);
      continue;
    }
    const res = await T('POST', `/api/teacher/pipeline/runs/${row.id}/approve`, { itemSetCode: 'safety-life' });
    stat.approvals++;
    step(`승인했습니다: ${uid} → 묶음 ${res.itemSetCode} 문항 ${res.label}`);
  }

  // 승인 대기 시연 run 이 하나도 없으면 같은 실측 로그로 한 건 더(uid 접미사 -r2, -r3 …)
  rows = demoRunRows();
  if (!rows.some((r) => r.approvalState === 'PENDING_TEACHER_APPROVAL')) {
    let n = 2;
    while (rows.some((r) => r.uid === `${EXTRA_PENDING_SPEC.uid}-r${n}`)) n++;
    const uid = `${EXTRA_PENDING_SPEC.uid}-r${n}`;
    sql(buildRunSql(EXTRA_PENDING_SPEC, uid, teacherId, 0));
    stat.runs++;
    step(`승인 대기 문항이 없어 같은 실측 로그로 한 건 더 넣었습니다: ${uid}`);
  }

  // 소유 교사 맞추기(멱등): 승인 대기 시연 문항 SAFE-QUAKE-01(재삽입 -rN 포함)은 시연 교사, 나머지 4건은 공용 샘플.
  if (hasRunTeacherColumn()) {
    const quakeUid = EXTRA_PENDING_SPEC.uid;
    const sharedUids = RUN_SPECS.filter((s) => s.uid !== quakeUid).map((s) => s.uid);
    sql(
      [
        `UPDATE verification_runs SET teacher_id = ${Number(teacherId)} WHERE run_uid = ${q(quakeUid)} OR run_uid LIKE ${q(quakeUid + '-r%')};`,
        `UPDATE verification_runs SET teacher_id = NULL WHERE run_uid IN (${sharedUids.map(q).join(', ')});`,
      ].join('\n'),
    );
  } else {
    notes.push(`${DB} 에 V7(verification_runs.teacher_id)이 아직 없어 검증 기록의 소유 교사는 맞추지 않았습니다.`);
  }

  // 시더가 넣지 않은 승인 대기 기록(쓰기 E2E 나 화면에서 직접 생성한 것)이 섞여 있으면 발표 화면에 함께 보이므로 알립니다.
  const foreign = sql(
    `SELECT id, fact_id FROM verification_runs WHERE approval_state = 'PENDING_TEACHER_APPROVAL' AND run_uid NOT LIKE 'demo-%' ORDER BY id`,
  );
  if (foreign.length) {
    notes.push(
      `시더가 넣지 않은 승인 대기 기록 ${foreign.length}건이 ${DB} 에 있어 검증·출제 화면에 함께 보입니다: ` +
        foreign.map(([id, fact]) => `${id}(${fact})`).join(', ') +
        '. 쓰기 E2E(student·teacher-pipeline·teacherapp)는 시연 DB 가 아닌 개발 DB 서버에서 돌립니다.',
    );
  }
}

// ---------------------------------------------------------------- 3) 학급·학생·활동
async function ensureClassroom() {
  const list = await T('GET', '/api/teacher/classrooms');
  const found = list.filter((c) => c.name === CLASS_NAME).sort((a, b) => a.id - b.id)[0];
  if (found) {
    step(`이미 있는 학급을 씁니다: ${CLASS_NAME} (id ${found.id}, 코드 ${found.joinCode})`);
    return found;
  }
  const created = await T('POST', '/api/teacher/classrooms', { name: CLASS_NAME });
  stat.classroom++;
  step(`학급을 만들었습니다: ${CLASS_NAME} (id ${created.id}, 코드 ${created.joinCode})`);
  return created;
}

async function ensureStudents(classroomId) {
  // 보관된 학생도 찾아야(중복 생성 409 를 피하고 복원) 하므로 includeArchived=true 로 읽습니다.
  let existing = await T('GET', `/api/teacher/classrooms/${classroomId}/students?includeArchived=true`);
  const result = [];
  for (const want of STUDENTS) {
    let st = existing.find((s) => s.alias === want.alias);
    if (!st) {
      st = await T('POST', `/api/teacher/classrooms/${classroomId}/students`, {
        alias: want.alias,
        avatar: want.avatar,
        ...(want.pin ? { pin: want.pin } : {}),
      });
      stat.students++;
      step(`학생을 만들었습니다: ${want.alias} [${want.avatar}]${want.pin ? ` PIN ${want.pin}` : ''}`);
    } else {
      // 재실행 때 이 4명의 아바타와 PIN 상태를 기준값으로 되돌립니다(서버 PATCH). 시연반 시드 학생은 별칭 변경·보관만 서버가 막으므로
      // 아바타·PIN 은 바꿀 수 있습니다. PIN 은 값을 읽을 수 없어(해시) PIN 이 있어야 하는 학생은 매번 같은 값으로 다시 설정합니다.
      // 새로 만든 것이 아니므로 stat.students 는 올리지 않습니다(멱등: "새로 만든 것" 0 유지).
      const patch = {};
      if (st.avatar !== want.avatar) patch.avatar = want.avatar;
      if (want.pin) patch.pin = want.pin;
      else if (st.hasPin) patch.clearPin = true;
      if (st.active === false) patch.active = true; // 보관돼 있으면 복원(시연반 학생은 서버가 보관을 막지만 DB 로 바뀐 경우 대비)
      if (Object.keys(patch).length) {
        const updated = await T('PATCH', `/api/teacher/students/${st.id}`, patch);
        const what = [
          patch.avatar ? `아바타 ${st.avatar} → ${patch.avatar}` : null,
          patch.pin ? 'PIN 1234 설정' : null,
          patch.clearPin ? 'PIN 해제' : null,
          patch.active ? '보관 복원' : null,
        ].filter(Boolean).join(', ');
        // PIN 을 같은 값으로 다시 맞춘 것만이면(바뀐 것 없음) 조용히 넘어가고, 실제로 달라진 것이 있을 때만 알립니다.
        if (patch.avatar || patch.clearPin || patch.active || (patch.pin && !st.hasPin)) {
          step(`기존 학생 "${st.alias}" 을(를) 기준값으로 되돌렸습니다: ${what}`);
        }
        st = { ...st, ...updated };
      }
    }
    result.push({ ...st, want });
  }
  existing = await T('GET', `/api/teacher/classrooms/${classroomId}/students`);
  const names = new Set(STUDENTS.map((s) => s.alias));
  const others = existing.filter((s) => !names.has(s.alias));
  if (others.length) {
    notes.push(`시연반에 시더 목록에 없는 기존 학생이 있습니다: ${others.map((s) => `${s.alias}(${s.avatar})`).join(', ')}. 그대로 둡니다.`);
  }
  return result;
}

async function ensureAssignments(classroomId, students) {
  let sets = await T('GET', '/api/teacher/item-sets');
  const idOf = (code) => sets.find((s) => s.code === code)?.id;
  const byAlias = new Map(students.map((s) => [s.alias, s]));
  const codes = [...new Set(ASSIGN_PLAN.flatMap((p) => p.codes))];
  for (const code of codes) {
    const setId = idOf(code);
    if (!setId) {
      notes.push(`문항 묶음 ${code} 이(가) 없어 배정하지 못했습니다.`);
      continue;
    }
    const ids = ASSIGN_PLAN.filter((p) => p.codes.includes(code)).map((p) => byAlias.get(p.alias).id);
    const res = await T('POST', '/api/teacher/assignments', { itemSetId: setId, studentIds: ids });
    stat.assignments += res.created.length;
    if (res.created.length) step(`활동 ${code}: 새로 줌 ${res.created.length}명, 이미 받음 ${res.skippedStudentIds.length}명`);
  }
  return T('GET', `/api/teacher/classrooms/${classroomId}/assignments`);
}

// ---------------------------------------------------------------- 4) 회차
const sessionsOf = (asg) => asg.sessions || [];
const inProgressWeb = (asg) => sessionsOf(asg).some((s) => s.medium === 'WEB' && s.status === 'IN_PROGRESS');
const completedCount = (asg, medium) => sessionsOf(asg).filter((s) => s.medium === medium && s.status === 'COMPLETED').length;

const studentTokens = new Map();
async function studentToken(student, joinCode) {
  if (studentTokens.has(student.id)) return studentTokens.get(student.id);
  const body = { joinCode, studentId: student.id };
  if (student.hasPin) body.pin = PIN;
  try {
    const res = await http('POST', '/api/auth/student/login', { body });
    studentTokens.set(student.id, res.accessToken);
    return res.accessToken;
  } catch (e) {
    notes.push(`학생 ${student.alias} 로 로그인하지 못해(PIN 을 모름?) 이 학생의 태블릿 회차는 건너뛰었습니다: ${e.message}`);
    studentTokens.set(student.id, null);
    return null;
  }
}

/** 이 빈칸에서 틀린 값(정답이 아닌 보기). k 번째 틀림마다 다른 값을 고릅니다. */
function wrongValue(blank, studentOptions, k) {
  const options = (studentOptions || []).filter((v) => v !== blank.answer); // 교사용 응답에는 보기 값이 없어 학생용 응답의 보기를 씁니다
  if (!options.length) throw new Error('틀린 값으로 쓸 보기가 없습니다.');
  return options[k % options.length];
}

/**
 * 태블릿 회차 하나를 학생 API 로 풉니다(정답은 교사 API 에서 얻음).
 * opt.wrongs(i): i 번째 문항에서 먼저 틀릴 횟수, opt.stopAt: 이 번호의 문항에서 틀리기만 하고 멈춤(진행 중으로 남김).
 */
async function playWeb(student, asg, joinCode, opt) {
  const token = await studentToken(student, joinCode);
  if (!token) return null;
  const S = (method, path, body) => http(method, path, { body, token });
  const sess = await S('POST', `/api/student/assignments/${asg.id}/sessions`);
  const detail = await T('GET', `/api/teacher/sessions/${sess.sessionId}`);
  const teacherItem = new Map(detail.items.map((it) => [it.itemId, it]));
  let hintSeen = false;
  for (let i = 0; i < sess.items.length; i++) {
    const item = sess.items[i];
    const t = teacherItem.get(item.itemId);
    let taps = 0;
    let reqNo = 0;
    const submit = async (blankSeq, value) => {
      taps++;
      return S('POST', `/api/student/sessions/${sess.sessionId}/items/${item.itemId}/submissions`, {
        blankSeq,
        value,
        tapCount: taps,
        clientRequestId: `demo-${sess.sessionId}-${item.itemId}-${++reqNo}`,
      });
    };
    const wrongTimes = opt.stopAt === i ? 2 : opt.wrongs ? opt.wrongs(i) : 0;
    for (let k = 0; k < wrongTimes; k++) {
      const r = await submit(0, wrongValue(t.blanks[0], item.blanks[0].options, k));
      if (r.correct) throw new Error('틀린 값을 냈는데 맞다고 나왔습니다.');
      if (r.hintOpened) hintSeen = true;
    }
    if (opt.stopAt === i) {
      if (!hintSeen) throw new Error('두 번 틀렸는데 화면 도움말이 열리지 않았습니다.');
      return { sessionId: sess.sessionId, completed: false };
    }
    for (const blank of t.blanks) {
      const r = await submit(blank.seq, blank.answer);
      if (!r.correct) throw new Error(`정답을 냈는데 틀렸다고 나왔습니다(문항 ${item.label}).`);
    }
  }
  await S('POST', `/api/student/sessions/${sess.sessionId}/complete`, opt.selfReport ? { selfReport: opt.selfReport } : undefined);
  await recordSupport(sess.sessionId, detail.items, opt.support);
  shiftSession(sess.sessionId, opt.when);
  stat.webSessions++;
  return { sessionId: sess.sessionId, completed: true };
}

async function recordSupport(sessionId, items, supportFn) {
  if (!supportFn) return;
  for (let i = 0; i < items.length; i++) {
    const level = supportFn(i, items.length);
    if (level) await T('PUT', `/api/teacher/sessions/${sessionId}/items/${items[i].itemId}/support-level`, { supportLevel: level });
  }
}

/** 종이 회차: 교사 API 로 만들고 값을 옮겨 적고 마칩니다. opt.paper(i, blank): 'right' | 'wrong' | 'blank' */
async function playPaper(asg, opt) {
  const created = await T('POST', `/api/teacher/assignments/${asg.id}/paper-sessions`);
  const sessionId = created.sessionId;
  for (let i = 0; i < created.items.length; i++) {
    const it = created.items[i];
    const mode = opt.paper(i, it.blanks.length);
    const values = it.blanks.map((b) => {
      if (mode === 'blank') return null;
      const choice = b.slot === 'c';
      if (mode === 'right') return choice ? b.answer + 1 : b.answer; // 선택형은 종이에 적는 번호가 1부터
      if (choice) return ((b.answer + 1) % (b.optionLabels?.length || 3)) + 1;
      return b.answer > 0 ? b.answer - 1 : b.answer + 1;
    });
    await T('PUT', `/api/teacher/sessions/${sessionId}/items/${it.itemId}/paper-answer`, { values });
  }
  await recordSupport(sessionId, created.items, opt.support);
  await T('POST', `/api/teacher/sessions/${sessionId}/complete`, opt.selfReport ? { selfReport: opt.selfReport } : undefined);
  shiftSession(sessionId, opt.when);
  stat.paperSessions++;
  return { sessionId, completed: true };
}

/**
 * 완료한 회차를 며칠 전으로 옮깁니다(진행 중 회차에는 부르지 않음). 회차 안의 모든 시각(제출, 종이 값, 문항 결과,
 * 도움 기록)을 같은 간격만큼 함께 옮겨 "시작 ≤ 답 ≤ 마침" 순서가 깨지지 않게 하고, 마친 시각만 when.minutes 뒤로 둡니다.
 */
function shiftSession(sessionId, when) {
  const id = Number(sessionId);
  const base = `UTC_TIMESTAMP(6) - INTERVAL ${Number(when.days)} DAY - INTERVAL ${Number(when.hours)} HOUR`;
  sql(`START TRANSACTION;
SET @d := (SELECT TIMESTAMPDIFF(MICROSECOND, ${base}, started_at) FROM attempt_sessions WHERE id = ${id} AND status = 'COMPLETED');
UPDATE submissions s JOIN item_results r ON s.item_result_id = r.id
   SET s.submitted_at = s.submitted_at - INTERVAL @d MICROSECOND WHERE r.session_id = ${id} AND @d IS NOT NULL;
UPDATE paper_answers p JOIN item_results r ON p.item_result_id = r.id
   SET p.updated_at = p.updated_at - INTERVAL @d MICROSECOND WHERE r.session_id = ${id} AND @d IS NOT NULL;
UPDATE item_results SET updated_at = updated_at - INTERVAL @d MICROSECOND,
       observed_at = IF(observed_at IS NULL, NULL, observed_at - INTERVAL @d MICROSECOND)
 WHERE session_id = ${id} AND @d IS NOT NULL;
UPDATE attempt_sessions SET started_at = started_at - INTERVAL @d MICROSECOND,
       completed_at = started_at + INTERVAL ${Number(when.minutes)} MINUTE
 WHERE id = ${id} AND @d IS NOT NULL;
COMMIT;`);
}

// 회차 계획. when: 며칠·몇 시간 전에 시작해 몇 분 걸렸는지
const sup = (map, fallback = null) => (i) => (i in map ? map[i] : fallback);
const PLANS = {
  // 별님 mult-가: 과거(말로 안내함 위주) → 최근(혼자 풂 위주)
  stargazerPast: {
    wrongs: (i) => (i % 2 === 1 ? 2 : i === 2 ? 1 : 0),
    support: (i) => (i === 0 ? 'INDEPENDENT' : 'VERBAL'),
    selfReport: 'HELPED',
    when: { days: 7, hours: 2, minutes: 18 },
  },
  stargazerRecent: {
    wrongs: (i, n) => (i === n - 1 ? 1 : 0),
    support: (i, n) => (i === n - 1 ? 'VERBAL' : 'INDEPENDENT'),
    selfReport: 'ALONE',
    when: { days: 2, hours: 3, minutes: 11 },
  },
  skyWeb: {
    wrongs: (i) => (i % 3 === 1 ? 1 : 0),
    support: (i) => (i % 4 === 3 ? 'VERBAL' : 'INDEPENDENT'),
    selfReport: 'ALONE',
    when: { days: 5, hours: 1, minutes: 15 },
  },
  skyPaper: {
    paper: (i, n) => (i === 2 ? 'wrong' : i === n - 1 ? 'blank' : 'right'),
    support: (i) => (i % 3 === 0 ? 'INDEPENDENT' : i % 3 === 1 ? 'VERBAL' : null),
    selfReport: 'ALONE',
    when: { days: 3, hours: 4, minutes: 20 },
  },
  seaWeb: {
    wrongs: (i) => (i === 1 ? 2 : i === 4 ? 1 : 0),
    support: (i) => (i === 1 ? 'MODELED' : i === 4 ? 'VERBAL' : 'INDEPENDENT'),
    selfReport: 'HELPED',
    when: { days: 4, hours: 2, minutes: 22 },
  },
  seaPaper: {
    paper: (i) => (i === 0 || i === 3 ? 'wrong' : 'right'),
    support: (i) => (i === 0 || i === 3 ? 'VERBAL' : 'INDEPENDENT'),
    selfReport: 'HELPED',
    when: { days: 2, hours: 5, minutes: 17 },
  },
  skySafety: {
    wrongs: () => 0,
    support: () => 'INDEPENDENT',
    selfReport: 'ALONE',
    when: { days: 1, hours: 3, minutes: 6 },
  },
  seaSafety: {
    wrongs: (i) => (i === 1 ? 1 : 0),
    support: (i) => (i === 1 ? 'VERBAL' : 'INDEPENDENT'),
    selfReport: 'ALONE',
    when: { days: 1, hours: 1, minutes: 8 },
  },
};

async function ensureSessions(classroom, students, assignments) {
  const stu = new Map(students.map((s) => [s.alias, s]));
  const asgOf = (alias, code) => assignments.find((a) => a.studentId === stu.get(alias).id && a.itemSetCode === code);
  const joinCode = classroom.joinCode;

  // 태블릿 회차를 앞에서부터 plans[k] 로 채웁니다(이미 완료된 회차 수만큼은 건너뜀).
  const fillWeb = async (alias, code, plans) => {
    const asg = asgOf(alias, code);
    if (!asg) return;
    const have = completedCount(asg, 'WEB');
    if (have >= plans.length) return;
    if (inProgressWeb(asg)) {
      // 지난 실행이 회차를 풀다가 멈췄거나(오류), 누군가 이 활동을 풀고 있는 중입니다. 완성된 척 넘어가지 않고 알립니다.
      problems.push(`${alias}의 ${code}에 진행 중인 태블릿 회차가 있어 필요한 완료 회차 ${plans.length - have}개를 만들지 못했습니다. ` +
        '교사 앱에서 그 회차를 확인하거나 학생 화면에서 마친 뒤 다시 실행하세요.');
      return;
    }
    for (let k = have; k < plans.length; k++) {
      const r = await playWeb(stu.get(alias), asg, joinCode, plans[k]);
      if (r) step(`${alias} ${code} 태블릿 회차 ${k + 1}/${plans.length} 완료 (회차 ${r.sessionId}, ${plans[k].when.days}일 전)`);
    }
  };
  const fillPaper = async (alias, code, plan) => {
    const asg = asgOf(alias, code);
    if (!asg || completedCount(asg, 'PAPER') >= 1) return;
    // 서버는 종이 회차를 부를 때마다 새로 만듭니다. 지난 실행이 적다가 멈춘 종이 회차가 있으면 또 만들지 않고 알립니다.
    if ((asg.sessions || []).some((s) => s.medium === 'PAPER' && s.status !== 'COMPLETED')) {
      problems.push(`${alias}의 ${code}에 끝나지 않은 종이 회차가 있어 새 종이 회차를 만들지 않았습니다. 교사 앱 학생 탭에서 그 회차를 확인하세요.`);
      return;
    }
    const r = await playPaper(asg, plan);
    step(`${alias} ${code} 종이 회차 완료 (회차 ${r.sessionId}, ${plan.when.days}일 전)`);
  };

  await fillWeb('별님', 'mult-가', [PLANS.stargazerPast, PLANS.stargazerRecent]);
  await fillWeb('하늘', 'mult-가', [PLANS.skyWeb]);
  await fillPaper('하늘', 'mult-가', PLANS.skyPaper);
  await fillWeb('바다', 'mult-가', [PLANS.seaWeb]);
  await fillPaper('바다', 'mult-가', PLANS.seaPaper);
  await fillWeb('하늘', 'safety-life', [PLANS.skySafety]);
  await fillWeb('바다', 'safety-life', [PLANS.seaSafety]);

  // 별님의 진행 중 회차: 진행 중인 태블릿 회차가 하나도 없을 때만 새로 만듭니다(리허설에서 끝냈다면 다시 만듦).
  const starAssignments = assignments.filter((a) => a.studentId === stu.get('별님').id);
  if (!starAssignments.some(inProgressWeb)) {
    const asg = asgOf('별님', 'mult-라');
    if (asg) {
      const r = await playWeb(stu.get('별님'), asg, joinCode, { wrongs: () => 0, stopAt: 1 });
      if (r) {
        step(`별님 mult-라 진행 중 회차를 만들었습니다(회차 ${r.sessionId}): 문항 2에서 두 번 틀려 화면 도움말이 열린 상태`);
        stat.webSessions++;
      }
    }
  }
}

// ---------------------------------------------------------------- 5) 결과 확인·출력
const FINAL_ACTION_TEXT = {
  PASSED: '처음에 통과',
  RETRIED_PASSED: '다시 만들어 통과',
  DISCARDED: '폐기(교사 노출 차단)',
  FALLBACK_CODE_LAYOUT: '코드 배치로 대체',
};
const APPROVAL_TEXT = {
  PENDING_TEACHER_APPROVAL: '승인 대기',
  APPROVED: '승인됨',
  BLOCKED_FROM_TEACHER: '승인 불가(폐기)',
  CODE_LAYOUT_READY: '코드 배치 준비됨',
};
const REASON_SHORT = (a) =>
  a.ruleStatus === 'FAILED'
    ? `1차 ${a.ruleReasonCode}`
    : a.crossStatus === 'FAILED' || a.crossStatus === 'UNCERTAIN'
      ? `2차 ${a.crossReasonCode}`
      : '통과';

async function main() {
  console.log(`시연 자료 준비: 서버 ${API} / DB ${DB}`);

  const login = await http('POST', '/api/auth/teacher/login', { body: { email: TEACHER_EMAIL, password: TEACHER_PASSWORD } }).catch((e) => {
    fail(`교사 로그인에 실패했습니다(${e.message}). 서버가 local 프로파일로 떠 있는지 확인하세요.`);
  });
  teacherToken = login.accessToken;

  const teacherRows = sql(`SELECT id FROM teachers WHERE email = ${q(TEACHER_EMAIL)}`);
  if (!teacherRows.length) fail(`${DB} 에 교사 ${TEACHER_EMAIL} 가 없습니다. 서버가 이 DB 를 쓰고 있는지 확인하세요.`);
  const teacherId = Number(teacherRows[0][0]);

  await assertSameDatabase('쓰기 전');
  const classroom = await ensureClassroom();
  await assertSameDatabase('학급 확인 뒤');

  await seedRuns(teacherId);
  const students = await ensureStudents(classroom.id);
  const assignments = await ensureAssignments(classroom.id, students);
  await ensureSessions(classroom, students, assignments);

  // ---- 최종 상태 읽기
  const finalStudents = await T('GET', `/api/teacher/classrooms/${classroom.id}/students`);
  const finalAssignments = await T('GET', `/api/teacher/classrooms/${classroom.id}/assignments`);
  const live = await T('GET', `/api/teacher/classrooms/${classroom.id}/live`);
  const classrooms = await T('GET', '/api/teacher/classrooms');

  const runRows = demoRunRows();
  const runs = [];
  for (const r of runRows) {
    const v = await T('GET', `/api/teacher/pipeline/runs/${r.id}`);
    runs.push({ row: r, view: v, split: r.uid.startsWith('demo-D-') ? 'DEV' : 'HOLDOUT' });
  }
  const pending = runs.filter((r) => r.view.approvalState === 'PENDING_TEACHER_APPROVAL');

  // ---- 출력
  console.log('');
  console.log(`학급: ${classroom.name} (id ${classroom.id})   학급 코드: ${classroom.joinCode}`);
  console.log(
    `이번 실행에서 새로 만든 것: 학급 ${stat.classroom}, 학생 ${stat.students}, 활동 배정 ${stat.assignments}, ` +
      `태블릿 회차 ${stat.webSessions}, 종이 회차 ${stat.paperSessions}, 검증 기록 ${stat.runs}, 승인 ${stat.approvals}`,
  );

  console.log('\n학생별 상태');
  const liveById = new Map(live.students.map((s) => [s.studentId, s]));
  const rowsOut = STUDENTS.map((want) => {
    const st = finalStudents.find((s) => s.alias === want.alias);
    const asgs = finalAssignments.filter((a) => a.studentId === st.id);
    const all = asgs.flatMap(sessionsOf);
    const web = all.filter((s) => s.medium === 'WEB' && s.status === 'COMPLETED').length;
    const paper = all.filter((s) => s.medium === 'PAPER' && s.status === 'COMPLETED').length;
    const going = all.filter((s) => s.status === 'IN_PROGRESS').length;
    const lv = liveById.get(st.id);
    let state;
    if (!asgs.length) state = '받은 활동 없음 (발표 때 학급 출제를 승인하면 PIN 1234 로 들어와 풂)';
    else if (lv?.hintOpenOnCurrentItem) state = '지금 푸는 문항에서 화면 도움말이 열림 → "살펴볼 것"에 뜸';
    else if (going) state = '진행 중인 회차 있음';
    else state = '진행 중인 회차 없음';
    return [st.alias, st.avatar, st.hasPin ? `있음(${PIN})` : '없음', asgs.map((a) => a.itemSetCode).join(', ') || '-', `태블릿 ${web} · 종이 ${paper} · 진행 ${going}`, state];
  });
  printTable(['이름', '아바타', 'PIN', '받은 활동', '회차', '상태'], rowsOut);

  console.log('\n검증 실행 기록 (실측 로그를 그대로 넣은 것)');
  printTable(
    ['근거', '구분', '문항 유형', '시도', '막힌 과정(실제 사유)', '최종 조치', '승인 상태'],
    runs.map((r) => [
      r.view.factId + (/-r\d+$/.test(r.row.uid) ? ` (${r.row.uid.match(/-r\d+$/)[0].slice(1)})` : ''),
      r.split === 'DEV' ? '개발셋' : '평가셋',
      r.view.taskType,
      `${r.view.totalAttempts}회`,
      r.view.attempts.map(REASON_SHORT).join(' → '),
      FINAL_ACTION_TEXT[r.view.finalAction] || r.view.finalAction,
      APPROVAL_TEXT[r.view.approvalState] || r.view.approvalState,
    ]),
  );
  console.log(`  승인 대기 ${pending.length}건 (run id ${pending.map((r) => r.view.id).join(', ') || '-'})`);

  // ---- 주소
  const here = new URL(WEB + '/');
  const apiParam = API === `${here.protocol}//${here.hostname}:8080` ? '' : `?api=${encodeURIComponent(API)}`;
  const teacherUrl = `${WEB}/teacher.html${apiParam}`;
  const studentUrl = `${WEB}/student.html${apiParam}#/c/${classroom.joinCode}`;
  const firstClassroom = classrooms[0];
  console.log('\n접속 주소');
  console.log(`  시연 관문:  ${WEB}/`);
  console.log(`  교사 앱:    ${teacherUrl}   (계정 ${TEACHER_EMAIL} / ${TEACHER_PASSWORD})`);
  console.log(`  검증·출제:  ${teacherUrl}#/pipeline   (최근 검증 기록에서 "승인 대기" 선택)`);
  console.log(`  학생 앱:    ${studentUrl}`);
  console.log(`  구름 PIN:   ${PIN}`);
  if (firstClassroom && firstClassroom.id === classroom.id) {
    console.log('  교사 앱 학급: 로그인하면 학급 목록 맨 앞이 시연반이라 바로 열립니다(같은 탭에서 다른 학급을 골랐다면 학급 고르기에서 시연반 선택).');
  } else {
    console.log(`  교사 앱 학급: 로그인하면 먼저 "${firstClassroom?.name}" 이 열립니다. 학급 고르기에서 ${CLASS_NAME} 을 선택하세요(주소로 학급을 지정하는 방법은 없음).`);
  }

  const star = liveById.get(finalStudents.find((s) => s.alias === '별님')?.id);
  if (!star?.hintOpenOnCurrentItem) {
    notes.push('별님의 "화면 도움말이 열린 진행 중 회차"가 지금 보이지 않습니다(다른 진행 중 회차가 있거나 이미 끝남).');
  }
  if (!pending.length) notes.push('승인 대기 문항이 없습니다.');
  if (notes.length) {
    console.log('\n알림');
    for (const n of notes) console.log(`  - ${n}`);
  }

  // ---- 결과 파일
  const seededAt = kstIso();
  const session = {
    classroomName: classroom.name,
    classroomId: classroom.id,
    joinCode: classroom.joinCode,
    apiBase: API,
    database: DB,
    seededAt,
    teacherEmail: TEACHER_EMAIL,
    students: STUDENTS.map((want) => {
      const st = finalStudents.find((s) => s.alias === want.alias);
      return { alias: st.alias, avatar: st.avatar, hasPin: Boolean(st.hasPin) };
    }),
    pendingRunId: pending.length ? pending[0].view.id : null,
    runs: runs.map((r) => ({
      runId: r.view.id,
      factId: r.view.factId,
      split: r.split,
      finalAction: r.view.finalAction,
      approvalState: r.view.approvalState,
    })),
  };
  const json = JSON.stringify(session, null, 2) + '\n';
  const targets = [join(ROOT, 'public', 'demo-session.json')];
  if (existsSync(join(ROOT, 'dist'))) targets.push(join(ROOT, 'dist', 'demo-session.json'));
  for (const t of targets) writeFileSync(t, json);
  console.log(`\n결과 파일: ${targets.map((t) => t.replace(ROOT + '/', '')).join(', ')}`);
  if (problems.length) {
    console.error('\n발표 장면을 다 만들지 못했습니다');
    for (const p of problems) console.error(`  - ${p}`);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(`\n오류: ${e.message}`);
  process.exit(1);
});
