// 교사 앱 ↔ 서버(server/) 연결. fetch 를 감싸고, 로그인 토큰·자동 갱신·오류를 한곳에서 다룹니다.
// 401 자동 갱신(단일 비행)과 429 안내의 핵심은 ./auth/authFetch.js(순수 함수, 단위 테스트)에 있습니다.
import { allowedApiParam } from './labels.js';
import { ApiError, AUTH_HEADER, createAuthTransport, interpretResponse } from './auth/authFetch.js';

// 서버 주소: 주소창 ?api=... > 빌드 때 VITE_API_BASE > 이 화면을 연 컴퓨터의 8080 포트(학생 앱과 같은 순서).

export function resolveApiBase() {
  if (typeof window !== 'undefined') {
    const param = allowedApiParam(new URLSearchParams(window.location.search).get('api'), window.location.hostname);
    if (param) return param;
  }
  const envBase = import.meta.env?.VITE_API_BASE;
  if (envBase) return envBase.replace(/\/+$/, '');
  return `${location.protocol}//${location.hostname}:8080`;
}

export const API_BASE = resolveApiBase();

// Access 토큰은 이 탭에만 둡니다(sessionStorage). 탭을 닫아도 HttpOnly Refresh 쿠키(7일)가 남아 있으면
// 처음 열 때 조용히 갱신해 로그인 상태를 되살립니다(restoreSession).
const TOKEN_KEY = 'neulbom.teacherapp.token';
const CLASSROOM_KEY = 'neulbom.teacherapp.classroomId';
const ONBOARDING_KEY = 'neulbom.teacherapp.onboarding';
export const AUTH_EXPIRED_EVENT = 'neulbom-teacherapp-auth-expired';

function readSession(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    if (value == null || value === '') sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, String(value));
  } catch {
    // 저장할 수 없는 브라우저(사생활 보호 모드 등)에서는 이 탭에서만 다시 로그인하게 됩니다.
  }
}

export const getToken = () => readSession(TOKEN_KEY);
const setToken = (token) => writeSession(TOKEN_KEY, token);
export const savedClassroomId = () => Number(readSession(CLASSROOM_KEY)) || null;
export const saveClassroomId = (id) => writeSession(CLASSROOM_KEY, id);

/** 첫 학급 마법사 상태: 'pending'(방금 가입) | 'dismissed'(마쳤거나 닫음) | null */
export const onboardingState = () => readSession(ONBOARDING_KEY);
export const setOnboardingState = (value) => writeSession(ONBOARDING_KEY, value);

export { ApiError };

const transport = createAuthTransport({
  fetchImpl: (...args) => fetch(...args),
  baseUrl: API_BASE,
  getToken,
  setToken,
  onExpired: () => window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT)),
  // Web Locks API(크롬·엣지·사파리 15.4+)가 있으면 탭끼리 갱신을 차례로 합니다. 없으면 이 탭 안에서만 한 번으로 묶습니다.
  withLock: (task) =>
    typeof navigator !== 'undefined' && navigator.locks?.request
      ? navigator.locks.request('neulbom-teacher-refresh', task)
      : task(),
});

/**
 * opts.auth=false: 토큰을 붙이지 않고 401 이어도 갱신하지 않음(로그인·가입·시연·로그아웃).
 * opts.headers: 더 붙일 헤더. opts.timeoutMs: 이 시간 안에 답이 없으면 멈춤.
 */
async function request(method, path, body, opts = {}) {
  const controller = opts.timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs) : null;
  const auth = opts.auth !== false;
  const headers = { Accept: 'application/json', ...(opts.headers || {}) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await transport.send(
      path,
      {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller?.signal,
      },
      { auth },
    );
  } catch {
    if (controller?.signal.aborted) {
      throw new ApiError(
        'network',
        opts.timeoutMessage ||
          `서버가 ${Math.round(opts.timeoutMs / 1000)}초 안에 답하지 않아 기다리기를 멈췄습니다. 검증 기록 탭에서 결과가 저장됐는지 확인하거나 다시 실행하세요.`,
      );
    }
    throw new ApiError('network', '서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인한 뒤 다시 시도하세요.');
  } finally {
    if (timer) clearTimeout(timer);
  }

  const result = await interpretResponse(res, { auth });
  if (result.ok) return result.data;
  throw result.error;
}

// ---------- 로그인·가입·계정 ----------

const AUTH_TIMEOUT = { timeoutMs: 20_000, timeoutMessage: '서버가 20초 안에 답하지 않았습니다. 잠시 뒤에 다시 시도하세요.' };

function keepSession(data) {
  if (data?.accessToken) setToken(data.accessToken);
  return data;
}

/** 공개 설정: { signupEnabled, demoLoginEnabled, passwordPolicy } */
export const authConfig = () => request('GET', '/api/public/auth/config', undefined, { auth: false, timeoutMs: 8_000 });

/** → AuthResponse { accessToken, expiresInSeconds, teacher, classroom } */
export async function login(email, password) {
  return keepSession(await request('POST', '/api/auth/teacher/login', { email, password }, { auth: false, ...AUTH_TIMEOUT }));
}

/** { name, schoolName?, email, password, initialClassroomName? } → AuthResponse */
export async function signup(body) {
  return keepSession(await request('POST', '/api/auth/teacher/signup', body, { auth: false, ...AUTH_TIMEOUT }));
}

export async function demoLogin() {
  return keepSession(await request('POST', '/api/auth/teacher/demo-login', {}, { auth: false, ...AUTH_TIMEOUT }));
}

/**
 * 처음 열 때 토큰이 없으면 Refresh 쿠키로 조용히 로그인 상태를 되살립니다. 실패해도 오류를 띄우지 않습니다.
 * → AuthResponse | null (6초 안에 답이 없으면 null)
 */
export function restoreSession() {
  return Promise.race([transport.refresh(), new Promise((resolve) => setTimeout(() => resolve(null), 6_000))]);
}

function clearLocal() {
  setToken(null);
  setOnboardingState(null);
}

/** 이 기기에서 로그아웃: 서버의 Refresh 쿠키를 지운 뒤(실패해도) 이 탭의 토큰을 지웁니다. */
export async function logout() {
  try {
    await request('POST', '/api/auth/logout', undefined, { auth: false, headers: { [AUTH_HEADER]: '1' }, timeoutMs: 8_000 });
  } catch {
    // 서버에 닿지 못해도 이 탭에서는 로그아웃합니다.
  } finally {
    clearLocal();
  }
}

/** 모든 기기에서 로그아웃(이 기기 포함). 서버가 거절하면 오류를 던지고 로그인 상태는 그대로입니다. */
export async function logoutAll() {
  await request('POST', '/api/auth/logout-all');
  clearLocal();
}

/** TeacherAccount { id, name, email, schoolName, roleTitle, createdAt, lastLoginAt, demoAccount } */
export const getAccount = () => request('GET', '/api/teacher/account/me');
/** { name, schoolName?, roleTitle? } → TeacherAccount */
export const updateProfile = (body) => request('PATCH', '/api/teacher/account/profile', body);
/** { currentPassword, newPassword } → { revokedSessions } */
export const changePassword = (body) => request('POST', '/api/teacher/account/password', body);
/** → [{ id, deviceLabel, userAgent, ipMasked, createdAt, lastUsedAt, expiresAt, current }] */
export const listSessions = () => request('GET', '/api/teacher/account/sessions');
export const revokeSession = (id) => request('DELETE', `/api/teacher/account/sessions/${id}`);
/** → [{ id, eventType, ipMasked, userAgent, detail, createdAt }] 최신순 */
export const listAuditLogs = (limit = 20) => request('GET', `/api/teacher/account/audit-logs?limit=${limit}`);

// ---------- 학급·학생 ----------

export const listClassrooms = () => request('GET', '/api/teacher/classrooms');
export const createClassroom = (name) => request('POST', '/api/teacher/classrooms', { name });
export const listStudents = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}/students`);
/** P3: { name } → ClassroomResponse (시연 계정의 시연반은 409 DEMO_CLASSROOM_PROTECTED) */
export const renameClassroom = (classroomId, name) => request('PATCH', `/api/teacher/classrooms/${classroomId}`, { name });
/** P3: 입장 코드 재발급 → ClassroomResponse(새 joinCode). 시연 계정의 시연반은 409 */
export const rotateJoinCode = (classroomId) => request('POST', `/api/teacher/classrooms/${classroomId}/join-code/rotate`);
/** P3: 보관한 학생까지 포함한 학생 목록(includeArchived=true) */
export const listStudentsAll = (classroomId) =>
  request('GET', `/api/teacher/classrooms/${classroomId}/students?includeArchived=true`);

// ---------- 검증·출제 파이프라인 ----------

export const pipelineSummary = () => request('GET', '/api/teacher/pipeline/summary');
export const listFacts = () => request('GET', '/api/teacher/pipeline/facts');
export const listRuns = (limit = 30) => request('GET', `/api/teacher/pipeline/logs?limit=${limit}`);
export const getRun = (runId) => request('GET', `/api/teacher/pipeline/runs/${runId}`);
/** { factId, taskType, maxRetries } → 검증 실행 기록(VerificationRunView) */
// 실제 모델은 시도마다 수 초~수십 초 걸리고 재생성까지 하면 길어지므로 3분까지 기다립니다.
export const generateItem = (body) =>
  request('POST', '/api/teacher/pipeline/generate', body, { timeoutMs: 180_000 });
/** { classroomId } → { runId, itemSetId, itemSetCode, itemId, label, approvalState, classroomId, assignedCount, alreadyAssignedCount } */
export const approveRun = (runId, classroomId) =>
  request('POST', `/api/teacher/pipeline/runs/${runId}/approve`, classroomId ? { classroomId } : {});
/**
 * P4 교사 인라인 문구 다듬기: { questionText, options, imageTag, rationale? } → 갱신된 VerificationRunView(edits 포함).
 * 정답 위치·보기 개수는 바꿀 수 없어 보내지 않습니다. 1차 코드 규칙에 막히면 422 CANDIDATE_EDIT_RULE_FAILED 이고,
 * 던진 ApiError 의 ruleReasonCode·ruleDetail(그리고 problem 본문)로 사유를 읽습니다.
 */
export const updateCandidate = (runId, body) => request('PATCH', `/api/teacher/pipeline/runs/${runId}/candidate`, body);
export const injectFault = (faultType) =>
  request('POST', '/api/teacher/pipeline/fault-inject', { faultType, autoRecover: true, maxRetries: 2 });

// ---------- 학생 ----------

/** { alias, avatar, pin? } → StudentResponse */
export const addStudent = (classroomId, body) => request('POST', `/api/teacher/classrooms/${classroomId}/students`, body);
export const getStudent = (studentId) => request('GET', `/api/teacher/students/${studentId}`);
/** P3: { alias?, avatar?, pin?: '0000'~'9999', clearPin?: true, active?: boolean } → StudentResponse */
export const updateStudent = (studentId, body) => request('PATCH', `/api/teacher/students/${studentId}`, body);
/** P3: 학생 한 명의 지금 태블릿 화면(미러링). 진행 중인 회차가 없으면 session=null */
export const studentLive = (studentId) => request('GET', `/api/teacher/students/${studentId}/live`);
/** P3: 관찰 한 줄 메모 { text(1~200자), sessionId?, itemId? } → ObservationNote */
export const addStudentNote = (studentId, body) => request('POST', `/api/teacher/students/${studentId}/notes`, body);
/** P3: 최근 관찰 메모(최신순). from/to 는 'YYYY-MM-DD'(서울 날짜, 선택) */
export const listStudentNotes = (studentId, { limit = 20, from, to } = {}) => {
  const q = new URLSearchParams({ limit: String(limit) });
  if (from) q.set('from', from);
  if (to) q.set('to', to);
  return request('GET', `/api/teacher/students/${studentId}/notes?${q}`);
};
export const deleteNote = (noteId) => request('DELETE', `/api/teacher/notes/${noteId}`);
/** 학생 목록 한 줄씩(가장 최근 회차의 도장 줄 포함) */
export const studentRecords = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}/student-records`);
/** 학생이 받은 활동마다: 마친 회차, 교사 기준, 상태 문장 */
export const studentAssignments = (studentId) => request('GET', `/api/teacher/students/${studentId}/assignments`);
/** 학생의 회차 목록(도장 줄 포함) */
export const studentSessions = (studentId) => request('GET', `/api/teacher/students/${studentId}/sessions`);

// ---------- 수업 중 ----------

export const classroomLive = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}/live`);
export const classroomOverview = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}/overview`);
/** P3: 오늘 요약 카드 { classroomId, date, activeNow, completedToday, pendingApprovals } */
export const todaySummary = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}/today-summary`);
/** P3: SSE 구독용 30초 일회용 티켓 { ticket, expiresInSeconds } */
export const liveStreamTicket = (classroomId) => request('POST', `/api/teacher/classrooms/${classroomId}/live/stream-ticket`);
/** P3: EventSource 로 열 주소(티켓은 한 번 쓰면 사라집니다. JWT 는 주소에 넣지 않습니다) */
export const liveStreamUrl = (classroomId, ticket) =>
  `${API_BASE}/api/teacher/classrooms/${classroomId}/live/stream?ticket=${encodeURIComponent(ticket)}`;

// ---------- 회차 ----------

export const getSession = (sessionId) => request('GET', `/api/teacher/sessions/${sessionId}`);
export const getSessionSummary = (sessionId) => request('GET', `/api/teacher/sessions/${sessionId}/summary`);
/** 사람의 도움 기록: supportLevel = INDEPENDENT | VERBAL | MODELED | NOT_OBSERVED(기록 지우기) */
export const recordSupport = (sessionId, itemId, supportLevel) =>
  request('PUT', `/api/teacher/sessions/${sessionId}/items/${itemId}/support-level`, { supportLevel });

// ---------- 종이 회차 ----------

export const createPaperSession = (assignmentId) => request('POST', `/api/teacher/assignments/${assignmentId}/paper-sessions`);
/** values: 빈칸 순서대로의 수(적지 않은 칸은 null) */
export const savePaperAnswer = (sessionId, itemId, values) =>
  request('PUT', `/api/teacher/sessions/${sessionId}/items/${itemId}/paper-answer`, { values });
export const completePaperSession = (sessionId, selfReport) =>
  request('POST', `/api/teacher/sessions/${sessionId}/complete`, { selfReport: selfReport || null });

// ---------- 기준 ----------

/** { basis, minItems, consecutiveSessions, reviewIntervalDays } → AssignmentProgress */
export const saveCriterion = (assignmentId, body) => request('PUT', `/api/teacher/assignments/${assignmentId}/criterion`, body);
export const deleteCriterion = (assignmentId) => request('DELETE', `/api/teacher/assignments/${assignmentId}/criterion`);

// ---------- 활동 ----------

/** classroomId 를 주면 수학 묶음 + 그 학급의 안전 묶음(safety-c<id>)과 공용 safety-life 만 */
export const listItemSets = (classroomId) =>
  request('GET', classroomId ? `/api/teacher/item-sets?classroomId=${classroomId}` : '/api/teacher/item-sets');
export const itemSetItems = (itemSetId) => request('GET', `/api/teacher/item-sets/${itemSetId}/items`);
export const classroomAssignments = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}/assignments`);
/** { itemSetId, studentIds } → { created, skippedStudentIds } */
/**
 * P4 다문항 맞춤 안전 활동 세트: { title, runIds(2~8, 순서 = 문항 순서), classroomId, studentIds? } →
 * 201 { itemSetId, itemSetCode, title, itemCount, classroomId, assignedCount, alreadyAssignedCount, approvedRunIds, items }
 */
export const createCustomSafetySet = (body) => request('POST', '/api/teacher/item-sets/custom-safety', body);
export const assignItemSet = (itemSetId, studentIds) => request('POST', '/api/teacher/assignments', { itemSetId, studentIds });
