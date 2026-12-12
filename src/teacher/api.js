// 교사 화면 ↔ 서버(server/) 연결. fetch 를 감싸고, 로그인 토큰과 오류를 한곳에서 다룹니다.
// API 목록은 server/README.md 의 "API" 표를 따릅니다.

// 서버 주소: 빌드할 때 VITE_API_BASE 를 주면 그것, 없으면 이 화면을 연 컴퓨터의 8080 포트.
// (학생 화면 play.html 과 같은 방식입니다. play.html 은 주소창의 ?api= 로 바꿉니다.)
export const API_BASE = (
  import.meta.env?.VITE_API_BASE || `${location.protocol}//${location.hostname}:8080`
).replace(/\/+$/, '');

// 로그인 토큰은 이 탭에만 둡니다(sessionStorage). 탭을 닫으면 다시 로그인합니다.
const TOKEN_KEY = 'neulbom.teacher.token';
// 토큰이 없거나 만료되어(401) 로그인 화면으로 돌아가야 할 때 보내는 신호. TeacherApp 이 듣습니다.
export const AUTH_EXPIRED_EVENT = 'neulbom-teacher-auth-expired';
// 문항 묶음 목록은 서버를 켜 둔 동안 바뀌지 않으므로 한 번 받아 두고 다시 씁니다(로그인·로그아웃하면 비움).
let itemSetsCache = null;

export function getToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // 저장할 수 없는 브라우저(사생활 보호 모드 등)에서는 이 탭에서만 다시 로그인하게 됩니다.
  }
}

/**
 * 서버 요청에서 난 오류.
 *  kind: 'network'(서버에 닿지 못함) | 'auth'(401, 로그인 필요) | 'http'(그 밖의 오류 응답)
 *  code: 서버 ErrorCode 이름(예: ALIAS_ALREADY_EXISTS), message: 화면에 보여 줄 한국어 문장
 */
export class ApiError extends Error {
  constructor(kind, message, status = 0, code = null) {
    super(message);
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

/**
 * 서버에 요청을 보내고 응답 JSON 을 돌려줍니다.
 * opts.login 이 true 면(로그인 요청) 401 이 와도 로그인 화면으로 돌려보내지 않습니다(비밀번호가 틀린 경우).
 */
async function request(method, path, body, opts = {}) {
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token && !opts.login) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('network', '서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인해 주세요.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // 본문이 없는 응답
  }
  if (res.ok) return data;

  if (res.status === 401 && !opts.login) {
    setToken(null);
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    throw new ApiError('auth', '다시 로그인해 주세요.', 401, data?.code);
  }
  const message = data?.detail || '요청을 처리하지 못했습니다.';
  throw new ApiError('http', message, res.status, data?.code);
}

// ---------- 로그인 ----------

export async function login(email, password) {
  const data = await request(
    'POST',
    '/api/auth/teacher/login',
    { email, password },
    { login: true },
  );
  setToken(data.accessToken);
  itemSetsCache = null;
}

export function logout() {
  setToken(null);
  itemSetsCache = null;
}

// ---------- 학급·학생 ----------

export const listClassrooms = () => request('GET', '/api/teacher/classrooms');
export const createClassroom = (name) => request('POST', '/api/teacher/classrooms', { name });
export const listStudents = (classroomId) =>
  request('GET', `/api/teacher/classrooms/${classroomId}/students`);
/** student: { alias, avatar, pin? } — pin 은 비워 두면 보내지 않습니다. */
export const addStudent = (classroomId, student) =>
  request('POST', `/api/teacher/classrooms/${classroomId}/students`, student);

/** 학급 하나. 없거나 다른 교사의 학급이면 서버가 404(CLASSROOM_NOT_FOUND)를 줍니다. */
export const getClassroom = (classroomId) => request('GET', `/api/teacher/classrooms/${classroomId}`);

/**
 * 학생 한 명과 그 학생의 학급(위치 표시에 씀).
 * 서버 응답 { id, alias, avatar, hasPin, active, classroomId, classroomName } 을
 * 화면이 쓰던 모양 { classroom: { id, name }, student } 으로 바꿉니다.
 */
export async function findStudent(studentId) {
  const s = await request('GET', `/api/teacher/students/${studentId}`);
  return { classroom: { id: s.classroomId, name: s.classroomName }, student: s };
}

// ---------- 문항 묶음·활동 ----------

export async function listItemSets() {
  if (!itemSetsCache) itemSetsCache = await request('GET', '/api/teacher/item-sets');
  return itemSetsCache;
}

export const assign = (itemSetId, studentIds) =>
  request('POST', '/api/teacher/assignments', { itemSetId, studentIds });
export const listAssignments = (classroomId) =>
  request('GET', `/api/teacher/classrooms/${classroomId}/assignments`);

// ---------- 회차 ----------

export const studentSessions = (studentId) =>
  request('GET', `/api/teacher/students/${studentId}/sessions`);
export const sessionDetail = (sessionId) => request('GET', `/api/teacher/sessions/${sessionId}`);
export const createPaperSession = (assignmentId) =>
  request('POST', `/api/teacher/assignments/${assignmentId}/paper-sessions`);
/** values: 빈칸 순서대로 정수 또는 null(적지 않음). 응답은 바뀐 문항 한 줄. */
export const savePaperAnswer = (sessionId, itemId, values) =>
  request('PUT', `/api/teacher/sessions/${sessionId}/items/${itemId}/paper-answer`, { values });
/** selfReport: 'ALONE' | 'HELPED' | null(표시 없음) */
export const completePaperSession = (sessionId, selfReport) =>
  request('POST', `/api/teacher/sessions/${sessionId}/complete`, { selfReport });
/** 응답은 바뀐 문항 한 줄. 화면 도움말(hintOpened)은 서버가 바꾸지 않습니다. */
export const saveSupportLevel = (sessionId, itemId, supportLevel) =>
  request('PUT', `/api/teacher/sessions/${sessionId}/items/${itemId}/support-level`, {
    supportLevel,
  });

// ---------- 요약·기준·살펴볼 것 (모두 교사용) ----------

/** 회차 요약: { facts, sentences:[{kind, text, itemLabels, numbers}], notice } */
export const sessionSummary = (sessionId) =>
  request('GET', `/api/teacher/sessions/${sessionId}/summary`);
/** 학생이 받은 활동과 활동마다 기준 상태·마친 회차·복습 안내. */
export const studentAssignments = (studentId) =>
  request('GET', `/api/teacher/students/${studentId}/assignments`);
/** criterion: { basis, minItems, consecutiveSessions, reviewIntervalDays(없으면 null) }. 응답은 그 활동의 새 상태. */
export const saveCriterion = (assignmentId, criterion) =>
  request('PUT', `/api/teacher/assignments/${assignmentId}/criterion`, criterion);
/** 기준 없애기. 응답은 그 활동의 새 상태(기준 없음). */
export const deleteCriterion = (assignmentId) =>
  request('DELETE', `/api/teacher/assignments/${assignmentId}/criterion`);
/** 학급의 "살펴볼 것": { classroomId, items:[{kind, studentId, studentAlias, assignmentId, sessionId, itemSet, text, at}] } */
export const classroomOverview = (classroomId) =>
  request('GET', `/api/teacher/classrooms/${classroomId}/overview`);
