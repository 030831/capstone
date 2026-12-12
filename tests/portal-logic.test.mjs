// 통합 시연 관문 순수 로직(src/portal/portalLogic.js) 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describePending,
  describeServerStatus,
  normalizeCode,
  parseDemoSession,
  probeServer,
  resolveApiBase,
  resolveCode,
  studentEntryHref,
  teacherEntryHref,
  appApiParam,
  isStaticPublicHost,
} from '../src/portal/portalLogic.js';
import { studentEntryUrl } from '../src/teacherapp/labels.js';
import { parseStudentRoute } from '../src/student/logic.js';

const SESSION = {
  classroomName: '시연반',
  classroomId: 1,
  joinCode: 'abc123',
  apiBase: 'http://127.0.0.1:8080/',
  database: 'neulbom_demo',
  seededAt: '2026-12-10T09:00:00+09:00',
  teacherEmail: 'teacher@neulbom.kr',
  students: [
    { alias: '별님', avatar: 'rabbit', hasPin: false },
    { alias: '구름', avatar: 'turtle', hasPin: true },
  ],
  pendingRunId: 12,
  runs: [
    { runId: 10, factId: 'SAFE-QUAKE-01', split: 'HOLDOUT', finalAction: 'PASSED', approvalState: 'PENDING_TEACHER_APPROVAL' },
    { runId: 9, factId: 'SAFE-FIRE-01', split: 'DEV', finalAction: 'PASSED', approvalState: 'APPROVED' },
  ],
};

test('학급 코드는 학생 앱 주소 해석과 같은 규칙으로 정리한다', () => {
  assert.equal(normalizeCode(' ab-c123x9 '), 'ABC123');
  assert.equal(normalizeCode(null), '');
  for (const raw of ['abc123', 'AB C1-23', 'zz9999extra']) {
    assert.equal(normalizeCode(raw), parseStudentRoute(`#/c/${raw}`).joinCode);
  }
});

test('demo-session.json 검사: 올바른 파일은 화면용 값으로 바뀐다', () => {
  const s = parseDemoSession(SESSION);
  assert.equal(s.joinCode, 'ABC123');
  assert.equal(s.apiBase, 'http://127.0.0.1:8080');
  assert.equal(s.classroomName, '시연반');
  assert.equal(s.students.length, 2);
  assert.equal(s.students[1].hasPin, true);
  assert.equal(s.pendingCount, 1);
  assert.deepEqual(s.pendingFactIds, ['SAFE-QUAKE-01']);
});

test('demo-session.json 검사: 파일이 아니거나 학급 코드가 없으면 null', () => {
  assert.equal(parseDemoSession(null), null);
  assert.equal(parseDemoSession('<!doctype html>'), null);
  assert.equal(parseDemoSession([]), null);
  assert.equal(parseDemoSession({ classroomName: '시연반' }), null);
  assert.equal(parseDemoSession({ joinCode: '  ' }), null);
});

test('demo-session.json 검사: runs 가 없어도 pendingRunId 로 승인 대기 1건을 안다', () => {
  const s = parseDemoSession({ joinCode: 'ABC123', pendingRunId: 7 });
  assert.equal(s.pendingCount, 1);
  assert.equal(parseDemoSession({ joinCode: 'ABC123' }).pendingCount, 0);
  assert.equal(parseDemoSession({ joinCode: 'ABC123', apiBase: 'ftp://x' }).apiBase, null);
});

test('학급 코드 우선순위: 주소의 ?code= > 시연 파일 > 없음', () => {
  const s = parseDemoSession(SESSION);
  assert.equal(resolveCode({ queryCode: 'zzz999', session: s }), 'ZZZ999');
  assert.equal(resolveCode({ queryCode: null, session: s }), 'ABC123');
  assert.equal(resolveCode({ queryCode: '', session: s }), 'ABC123');
  assert.equal(resolveCode({ queryCode: '!!', session: null }), '');
  assert.equal(resolveCode({ queryCode: null, session: null }), '');
});

test('서버 주소 우선순위: ?api= > 시연 파일 apiBase > 현재 호스트 8080', () => {
  const host = { protocol: 'http:', hostname: '192.168.0.7' };
  assert.equal(resolveApiBase({ queryApi: 'http://localhost:9000/', sessionApiBase: 'http://127.0.0.1:8080', ...host }), 'http://localhost:9000');
  assert.equal(resolveApiBase({ queryApi: 'not a url', sessionApiBase: 'http://127.0.0.1:8080', ...host }), 'http://127.0.0.1:8080');
  assert.equal(resolveApiBase({ queryApi: null, sessionApiBase: null, ...host }), 'http://192.168.0.7:8080');
  assert.equal(resolveApiBase({ queryApi: null, sessionApiBase: null, protocol: 'https:', hostname: 'x.github.io' }), 'https://x.github.io:8080');
  assert.equal(resolveApiBase({ queryApi: null, sessionApiBase: null, protocol: 'file:', hostname: '' }), 'http://127.0.0.1:8080');
});

test('입장 주소는 교사 앱의 studentEntryUrl 과 같은 규칙이다', () => {
  const base = 'http://127.0.0.1:4173/index.html';
  assert.equal(studentEntryHref('ABC123'), 'student.html#/c/ABC123');
  assert.equal(new URL(studentEntryHref('ABC123'), base).href, studentEntryUrl('ABC123', base));
  assert.equal(studentEntryHref(''), 'student.html');
  assert.equal(teacherEntryHref(null), 'teacher.html');
});

test('?api= 가 있을 때만 두 앱 주소에 서버 주소를 넘긴다', () => {
  assert.equal(studentEntryHref('ABC123', 'http://localhost:9000/'), 'student.html?api=http%3A%2F%2Flocalhost%3A9000#/c/ABC123');
  assert.equal(teacherEntryHref('http://localhost:9000'), 'teacher.html?api=http%3A%2F%2Flocalhost%3A9000');
  assert.equal(teacherEntryHref('javascript:alert(1)'), 'teacher.html');
});

test('교사 앱 진입 옵션: ?entry=demo 와 ?entry=signup 만 붙인다', () => {
  assert.equal(teacherEntryHref('', 'demo'), 'teacher.html?entry=demo');
  assert.equal(teacherEntryHref(null, 'signup'), 'teacher.html?entry=signup');
  assert.equal(teacherEntryHref('http://localhost:9000', 'demo'), 'teacher.html?api=http%3A%2F%2Flocalhost%3A9000&entry=demo');
  assert.equal(teacherEntryHref('', 'other'), 'teacher.html');
});

test('서버 상태 본문 문구에는 명령어·주소·포트가 들어가지 않는다', () => {
  const probes = [
    null,
    { kind: 'static', status: 0, students: [] },
    { kind: 'connected', status: 200, students: [] },
    { kind: 'responded', status: 404, students: [] },
    { kind: 'responded', status: 500, students: [] },
    { kind: 'unreachable', status: 0, students: [] },
    { kind: 'timeout', status: 0, students: [] },
  ];
  for (const p of probes) {
    const s = describeServerStatus(p, { code: 'ABC123', apiBase: 'http://127.0.0.1:8080' });
    assert.doesNotMatch(`${s.title} ${s.hint}`, /scripts|demo-up|https?:|:\d{4}|\.sh/);
    assert.ok(['live', 'connecting', 'offline'].includes(s.live));
  }
});

function fakeFetch(handler) {
  return (url, init) => handler(url, init);
}
const response = (status, body) => ({ status, json: async () => body });

test('서버 확인: 학급 코드가 있고 200 이면 연결됨과 학생 수', async () => {
  let called;
  const probe = await probeServer({
    fetchImpl: fakeFetch(async (url) => {
      called = url;
      return response(200, [{ alias: '별님' }, { alias: '하늘' }]);
    }),
    apiBase: 'http://127.0.0.1:8080',
    code: 'ABC123',
  });
  assert.equal(called, 'http://127.0.0.1:8080/api/public/classrooms/ABC123/students');
  assert.equal(probe.kind, 'connected');
  assert.equal(probe.students.length, 2);
  const text = describeServerStatus(probe, { code: 'ABC123' });
  assert.equal(text.title, '서버 연결됨');
  assert.match(text.hint, /학생 2명/);
});

test('서버 확인: 코드가 없으면 404 여도 서버 연결됨', async () => {
  const probe = await probeServer({ fetchImpl: fakeFetch(async () => response(404, {})), apiBase: 'http://x:8080', code: '' });
  assert.equal(probe.kind, 'responded');
  assert.equal(describeServerStatus(probe, { code: '' }).title, '서버 연결됨');
  const unauthorized = await probeServer({ fetchImpl: fakeFetch(async () => response(401, {})), apiBase: 'http://x:8080', code: '' });
  assert.equal(describeServerStatus(unauthorized, { code: '' }).title, '서버 연결됨');
});

test('서버 확인: 코드가 있는데 404 이면 서버는 켜졌지만 코드가 없다고 알리고 다음 할 일을 적는다', async () => {
  const probe = await probeServer({ fetchImpl: fakeFetch(async () => response(404, {})), apiBase: 'http://x:8080', code: 'ABC123' });
  const text = describeServerStatus(probe, { code: 'ABC123' });
  assert.equal(text.title, '서버 연결됨');
  assert.match(text.hint, /찾지 못했습니다/);
  assert.doesNotMatch(text.hint, /scripts|ABC123|8080/);
  assert.equal(text.operatorCommand, 'scripts/demo-up.sh');
  assert.equal(text.icon, 'notice');
});

test('서버 확인: 네트워크 오류와 3초 초과는 연결하지 못함으로 알리고 켜는 방법을 적는다', async () => {
  const down = await probeServer({
    fetchImpl: fakeFetch(async () => {
      throw new TypeError('Failed to fetch');
    }),
    apiBase: 'http://x:8080',
    code: '',
  });
  assert.equal(down.kind, 'unreachable');
  const text = describeServerStatus(down, { code: '' });
  assert.equal(text.title, '서버에 연결하지 못했습니다');
  assert.match(text.hint, /시연 서버가 꺼져 있습니다/);
  assert.doesNotMatch(text.hint, /scripts|http|8080/);
  assert.equal(text.operatorCommand, 'scripts/demo-up.sh');
  assert.equal(text.live, 'offline');

  const slow = await probeServer({
    fetchImpl: fakeFetch(
      (url, init) =>
        new Promise((_, reject) => {
          init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    ),
    apiBase: 'http://x:8080',
    code: '',
    timeoutMs: 30,
  });
  assert.equal(slow.kind, 'timeout');
  assert.match(describeServerStatus(slow, {}).title, /3초/);
});

test('서버 확인 전과 500 오류의 문구', () => {
  assert.match(describeServerStatus(null, { apiBase: 'http://x:8080' }).title, /확인하고 있습니다/);
  const err = describeServerStatus({ kind: 'responded', status: 500, students: [] }, { code: 'ABC123' });
  assert.match(err.title, /오류/);
});

test('상태를 색만으로 전하지 않는다: 모든 상태에 글자 제목과 서로 다른 아이콘 이름이 있다', () => {
  const states = [
    null,
    { kind: 'connected', status: 200, students: [] },
    { kind: 'responded', status: 404, students: [] },
    { kind: 'unreachable', status: 0, students: [] },
  ].map((p) => describeServerStatus(p, { code: 'ABC123' }));
  for (const s of states) assert.ok(s.title.length > 0 && s.hint.length > 0);
  assert.equal(new Set(states.map((s) => s.icon)).size, 4);
});

test('승인 대기 안내 문장', () => {
  assert.match(describePending(parseDemoSession(SESSION)), /승인 대기 문항 1건 \(SAFE-QUAKE-01\)/);
  assert.equal(describePending(parseDemoSession({ joinCode: 'ABC123' })), '');
  assert.equal(describePending(null), '');
});

test('두 앱에 넘길 서버 주소: 앱 기본값(현재 호스트 8080)과 같으면 넘기지 않는다', () => {
  const host = { protocol: 'http:', hostname: '127.0.0.1' };
  assert.equal(appApiParam({ apiBase: 'http://127.0.0.1:8080', ...host }), '');
  assert.equal(appApiParam({ apiBase: 'http://127.0.0.1:18080/', ...host }), 'http://127.0.0.1:18080');
  assert.equal(appApiParam({ apiBase: 'http://localhost:8080', ...host }), 'http://localhost:8080');
  assert.equal(appApiParam({ apiBase: '', ...host }), '');
});

test('서버 없는 공개본(GitHub Pages) 판별과 상태 문구', () => {
  assert.equal(isStaticPublicHost('030831.github.io'), true);
  assert.equal(isStaticPublicHost('127.0.0.1'), false);
  assert.equal(isStaticPublicHost(''), false);
  const s = describeServerStatus({ kind: 'static', status: 0, students: [] });
  assert.equal(s.title, '서버 없는 공개본입니다');
  assert.doesNotMatch(s.hint, /scripts|8080/);
  assert.equal(s.operatorCommand, 'scripts/demo-up.sh');
});

test('승인 대기 문장은 시연 준비 시점 기준이라고 밝힌다', () => {
  assert.match(describePending(parseDemoSession(SESSION)), /^시연 준비 시점 기준 /);
});
