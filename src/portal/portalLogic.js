// 통합 시연 관문의 순수 로직: 학급 코드 결정, 서버 주소 결정, demo-session.json 검사, 서버 상태 문구.
// 화면(PortalApp.jsx)은 여기서 정한 값을 그대로 보여 주기만 합니다. 테스트: tests/portal-logic.test.mjs

export const PROBE_TIMEOUT_MS = 3000;
export const DEMO_UP_COMMAND = 'scripts/demo-up.sh';
const PENDING = 'PENDING_TEACHER_APPROVAL';

/** 학급 코드 정리: src/student/logic.js parseStudentRoute 와 같은 규칙(영문 대문자·숫자 6자). 비면 ''. */
export function normalizeCode(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function cleanBase(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

/**
 * demo-session.json 을 검사해 화면에서 쓸 모양으로 바꿉니다.
 * 파일이 없을 때 개발 서버가 index.html 을 대신 주는 경우처럼 JSON 이 아니거나 학급 코드가 없으면 null.
 */
export function parseDemoSession(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const joinCode = normalizeCode(data.joinCode);
  if (!joinCode) return null;
  const students = (Array.isArray(data.students) ? data.students : [])
    .filter((s) => s && typeof s.alias === 'string' && s.alias)
    .map((s) => ({ alias: s.alias, avatar: typeof s.avatar === 'string' ? s.avatar : 'rabbit', hasPin: Boolean(s.hasPin) }));
  const runs = Array.isArray(data.runs) ? data.runs : [];
  const pendingRuns = runs
    .filter((r) => r && r.approvalState === PENDING)
    .map((r) => ({ runId: r.runId, factId: typeof r.factId === 'string' ? r.factId : '' }));
  const pendingCount = pendingRuns.length || (data.pendingRunId != null ? 1 : 0);
  return {
    classroomName: typeof data.classroomName === 'string' && data.classroomName ? data.classroomName : '시연 학급',
    joinCode,
    apiBase: cleanBase(data.apiBase),
    teacherEmail: typeof data.teacherEmail === 'string' ? data.teacherEmail : '',
    students,
    pendingCount,
    pendingFactIds: pendingRuns.map((r) => r.factId).filter(Boolean),
  };
}

/** 학급 코드 우선순위: 주소의 ?code= > demo-session.json > 없음(''). */
export function resolveCode({ queryCode, session }) {
  return normalizeCode(queryCode) || session?.joinCode || '';
}

/**
 * 관문이 확인할 서버 주소: ?api= > demo-session.json 의 apiBase > 현재 호스트의 8080.
 * 학생·교사 앱(src/student/api.js resolveApiBase)은 ?api= > VITE_API_BASE > 현재 호스트의 8080 순이라
 * demo-session.json 단계가 없습니다. 그래서 관문이 고른 주소가 "현재 호스트의 8080"과 다르면 appApiParam 으로
 * 두 앱 주소에 ?api= 를 붙여 같은 서버를 쓰게 합니다.
 */
export function resolveApiBase({ queryApi, sessionApiBase, protocol, hostname }) {
  const fromQuery = cleanBase(queryApi);
  if (fromQuery) return fromQuery;
  const fromSession = cleanBase(sessionApiBase);
  if (fromSession) return fromSession;
  if ((protocol === 'http:' || protocol === 'https:') && hostname) return `${protocol}//${hostname}:8080`;
  return 'http://127.0.0.1:8080';
}

/** 두 앱에 넘길 ?api= 값. 관문이 확인한 서버가 현재 호스트의 8080(앱의 기본값)과 같으면 넘기지 않습니다(''). */
export function appApiParam({ apiBase, protocol, hostname }) {
  const base = cleanBase(apiBase);
  if (!base) return '';
  const appDefault = (protocol === 'http:' || protocol === 'https:') && hostname ? `${protocol}//${hostname}:8080` : '';
  return base === appDefault ? '' : base;
}

/** GitHub Pages 처럼 서버 없이 화면만 올린 공개 주소인지. 이런 곳에서는 서버 확인 요청을 보내지 않습니다. */
export function isStaticPublicHost(hostname) {
  return /\.github\.io$/i.test(String(hostname || ''));
}

/**
 * 교사 앱 주소. 넘길 서버 주소(appApiParam)가 있으면 ?api= 로 붙여 관문이 확인한 서버를 앱도 쓰게 합니다.
 * entry: 'demo'(시연 로그인 한 번 자동 실행) | 'signup'(가입 탭으로 열기) | 없음.
 */
export function teacherEntryHref(queryApi, entry) {
  const api = cleanBase(queryApi);
  const params = [];
  if (api) params.push(`api=${encodeURIComponent(api)}`);
  if (entry === 'demo' || entry === 'signup') params.push(`entry=${entry}`);
  return params.length ? `teacher.html?${params.join('&')}` : 'teacher.html';
}

/** 학생 앱 주소. 코드가 있으면 student.html#/c/<코드> (src/teacherapp/labels.js studentEntryUrl 과 같은 규칙). */
export function studentEntryHref(code, queryApi) {
  const api = cleanBase(queryApi);
  const search = api ? `?api=${encodeURIComponent(api)}` : '';
  return code ? `student.html${search}#/c/${encodeURIComponent(code)}` : `student.html${search}`;
}

/**
 * 서버가 켜져 있는지 확인합니다.
 * 학급 코드가 있으면 학생 목록 API, 없으면 공개 API 아무 곳이나 불러 응답 여부만 봅니다.
 * 반환: { kind: 'connected'|'responded'|'unreachable'|'timeout', status, students }
 */
export async function probeServer({ fetchImpl, apiBase, code, timeoutMs = PROBE_TIMEOUT_MS }) {
  const path = code ? `/api/public/classrooms/${encodeURIComponent(code)}/students` : '/api/public/classrooms/000000/students';
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetchImpl(`${apiBase}${path}`, { signal: controller.signal, cache: 'no-store' });
    if (code && res.status === 200) {
      let students = [];
      try {
        const body = await res.json();
        if (Array.isArray(body)) students = body;
      } catch {
        // 본문을 읽지 못해도 서버가 응답한 것은 사실입니다.
      }
      return { kind: 'connected', status: 200, students };
    }
    return { kind: 'responded', status: res.status, students: [] };
  } catch {
    return { kind: timedOut ? 'timeout' : 'unreachable', status: 0, students: [] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 서버 확인 결과를 화면 문구로. tone 은 아이콘과 글자색을 고르는 데만 쓰고, 뜻은 항상 글로 적습니다.
 * live 는 연결 점 모양(live | connecting | offline). 본문 문구에는 명령어·주소·포트를 넣지 않습니다.
 * operatorCommand 가 있으면 화면은 접힌 "운영자 안내" 안에서만 보여 줍니다.
 */
export function describeServerStatus(probe, { code } = {}) {
  if (probe?.kind === 'static') {
    return {
      tone: 'notice',
      icon: 'notice',
      live: 'offline',
      title: '서버 없는 공개본입니다',
      hint: '이 주소는 화면만 올려 둔 공개본이라 학생 앱과 교사 앱에 연결된 서버가 없습니다. 서버가 켜진 시연 컴퓨터에서 열어 주세요.',
      operatorCommand: DEMO_UP_COMMAND,
    };
  }
  if (!probe) {
    return { tone: 'wait', icon: 'wait', live: 'connecting', title: '서버를 확인하고 있습니다', hint: '3초 안에 응답이 오는지 보고 있습니다.' };
  }
  if (probe.kind === 'connected') {
    return { tone: 'ok', icon: 'ok', live: 'live', title: '서버 연결됨', hint: `학생 ${probe.students.length}명이 등록된 학급입니다.` };
  }
  if (probe.kind === 'responded') {
    if (!code) {
      return { tone: 'ok', icon: 'ok', live: 'live', title: '서버 연결됨', hint: '학급 코드를 입력하면 학생 수까지 확인합니다.' };
    }
    if (probe.status === 404) {
      return {
        tone: 'notice',
        icon: 'notice',
        live: 'live',
        title: '서버 연결됨',
        hint: '서버는 켜져 있지만 이 코드의 학급을 찾지 못했습니다. 코드를 다시 확인해 주세요.',
        operatorCommand: DEMO_UP_COMMAND,
      };
    }
    if (probe.status >= 500) {
      return { tone: 'notice', icon: 'notice', live: 'offline', title: '서버가 오류로 응답했습니다', hint: '잠시 뒤 다시 시도하거나 발표 준비 담당자에게 알려 주세요.' };
    }
    return { tone: 'ok', icon: 'ok', live: 'live', title: '서버 연결됨', hint: '학급 정보를 확인할 수 있습니다.' };
  }
  const hint = '시연 서버가 꺼져 있습니다. 발표 준비 담당자에게 서버를 켜 달라고 하세요.';
  if (probe.kind === 'timeout') {
    return { tone: 'fail', icon: 'fail', live: 'offline', title: '서버가 3초 안에 응답하지 않았습니다', hint, operatorCommand: DEMO_UP_COMMAND };
  }
  return { tone: 'fail', icon: 'fail', live: 'offline', title: '서버에 연결하지 못했습니다', hint, operatorCommand: DEMO_UP_COMMAND };
}

/** 승인 대기 문항 안내 문장. 없으면 '' */
export function describePending(session) {
  if (!session || !session.pendingCount) return '';
  const facts = session.pendingFactIds.length ? ` (${session.pendingFactIds.join(', ')})` : '';
  return `시연 준비 시점 기준 승인 대기 문항 ${session.pendingCount}건${facts}이 교사 앱 검증·출제 화면에 있습니다.`;
}
