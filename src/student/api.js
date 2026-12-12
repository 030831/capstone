// 학생 앱 ↔ 서버(server/) 통신 모듈.
// 서버 주소는 ?api=... > VITE_API_BASE > 현재 호스트 8080 포트 순으로 결정합니다.

const TOKEN_KEY = 'neulbom.student.token';
const ALIAS_KEY = 'neulbom.student.alias';
const AVATAR_KEY = 'neulbom.student.avatar';
const CODE_KEY = 'neulbom.student.joinCode';

export const AUTH_EXPIRED_EVENT = 'neulbom-student-auth-expired';

export function resolveApiBase() {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('api');
    if (param) return param.replace(/\/+$/, '');
  }
  const envBase = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE : '';
  if (envBase) return envBase.replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:8080`;
  }
  return 'http://127.0.0.1:8080';
}

function readBox(box, key) {
  try {
    return box.getItem(key);
  } catch {
    return null;
  }
}

function writeBox(box, key, value) {
  try {
    if (value == null) box.removeItem(key);
    else box.setItem(key, value);
  } catch {
    // 저장소 접근 제한 환경에서는 메모리 세션만 유지
  }
}

export function getToken() {
  return typeof sessionStorage !== 'undefined' ? readBox(sessionStorage, TOKEN_KEY) : null;
}

export function getSavedStudent() {
  if (typeof sessionStorage === 'undefined') return null;
  const alias = readBox(sessionStorage, ALIAS_KEY);
  if (!alias) return null;
  return {
    alias,
    avatar: readBox(sessionStorage, AVATAR_KEY) || 'rabbit',
  };
}

export function saveStudentSession(token, student) {
  if (typeof sessionStorage === 'undefined') return;
  writeBox(sessionStorage, TOKEN_KEY, token);
  writeBox(sessionStorage, ALIAS_KEY, student?.alias || null);
  writeBox(sessionStorage, AVATAR_KEY, student?.avatar || null);
}

export function clearStudentSession() {
  if (typeof sessionStorage === 'undefined') return;
  writeBox(sessionStorage, TOKEN_KEY, null);
  writeBox(sessionStorage, ALIAS_KEY, null);
  writeBox(sessionStorage, AVATAR_KEY, null);
}

export function getSavedJoinCode() {
  return typeof localStorage !== 'undefined' ? readBox(localStorage, CODE_KEY) || '' : '';
}

export function saveJoinCode(code) {
  if (typeof localStorage === 'undefined') return;
  writeBox(localStorage, CODE_KEY, code ? code.toUpperCase() : null);
}

export function newRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class StudentApiError extends Error {
  constructor(kind, message, status = 0, code = null) {
    super(message);
    this.kind = kind; // 'network' | 'auth' | 'http'
    this.status = status;
    this.code = code;
  }
}

async function request(method, path, body, opts = {}) {
  const base = resolveApiBase();
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token && !opts.public) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new StudentApiError('network', '서버와 연결이 끊겼습니다. 잠시 뒤 다시 해 봅시다.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // 본문 없는 응답
  }

  if (res.ok) return data;

  if (res.status === 401 && !opts.login) {
    clearStudentSession();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    throw new StudentApiError('auth', '다시 들어와 주세요.', 401, data?.code);
  }

  throw new StudentApiError('http', data?.detail || '요청을 처리하지 못했습니다.', res.status, data?.code);
}

export function listPublicStudents(joinCode) {
  return request('GET', `/api/public/classrooms/${encodeURIComponent(joinCode)}/students`, undefined, {
    public: true,
    login: true,
  });
}

export async function loginStudent({ joinCode, studentId, pin, student }) {
  const payload = { joinCode, studentId };
  if (pin) payload.pin = pin;
  const data = await request('POST', '/api/auth/student/login', payload, {
    public: true,
    login: true,
  });
  saveJoinCode(joinCode);
  saveStudentSession(data.accessToken, student);
  return data;
}

export function listMyAssignments() {
  return request('GET', '/api/student/assignments');
}

export function startOrResumeSession(assignmentId) {
  return request('POST', `/api/student/assignments/${assignmentId}/sessions`);
}

export function submitAnswer(sessionId, itemId, { blankSeq, value, tapCount, clientRequestId }) {
  return request('POST', `/api/student/sessions/${sessionId}/items/${itemId}/submissions`, {
    blankSeq,
    value,
    tapCount,
    clientRequestId,
  });
}

export function completeSession(sessionId, selfReport) {
  return request('POST', `/api/student/sessions/${sessionId}/complete`, { selfReport });
}
