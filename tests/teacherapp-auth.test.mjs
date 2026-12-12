// 교사 인증 순수 함수 확인: npm test
//  - 비밀번호 정책 5규칙(계약서와 같은 규칙)과 강도 4단계
//  - 401 자동 갱신 단일 비행(동시 401 3개 → refresh 1회, 각각 1회 재시도), 갱신 실패 시 만료 이벤트 1회
//  - 429 안내 문장(Retry-After 헤더 / retryAfterSeconds)
//  - 보안 활동 이름·상대 시각·기기 종류
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  charClassCount,
  COMMON_PASSWORDS,
  passwordChecks,
  passwordError,
  passwordStrength,
} from '../src/teacherapp/auth/passwordPolicy.js';
import {
  ApiError,
  createAuthTransport,
  formatWait,
  interpretResponse,
  parseRetryAfter,
  rateLimitMessage,
  REFRESH_PATH,
} from '../src/teacherapp/auth/authFetch.js';
import {
  auditEvent,
  deviceKind,
  fieldErrorMap,
  passwordChangedMessage,
  relativeTime,
  signupFieldErrors,
} from '../src/teacherapp/auth/accountLabels.js';

const failed = (pw, email) =>
  passwordChecks(pw, email)
    .filter((c) => !c.ok)
    .map((c) => c.id);

// ---------- 비밀번호 정책 ----------

test('규칙 1: 길이 8~72자, UTF-8 72바이트 이하', () => {
  assert.deepEqual(failed('ab12cd3'), ['length']);
  assert.deepEqual(failed('ab12cd34'), []);
  assert.deepEqual(failed('a1' + 'xy'.repeat(35)), []); // 72자
  assert.ok(failed('a1' + 'xy'.repeat(35) + 'z').includes('length')); // 73자
  // 한글은 한 글자 3바이트: 25자 + 숫자 = 76바이트 → 글자 수는 26이지만 바이트 초과
  const hangul = '가나다라마바사아자차카타파하거너더러머버서어저처커' + '1';
  assert.equal(hangul.length, 26);
  assert.ok(failed(hangul).includes('length'));
  assert.match(passwordError(hangul), /72자/);
});

test('규칙 2: 영문·숫자·특수문자 중 2종류 이상(특수문자 = 영문·숫자·공백이 아닌 것)', () => {
  assert.equal(charClassCount('abcdefgh'), 1);
  assert.equal(charClassCount('abcd1234'), 2);
  assert.equal(charClassCount('ab!d1234'), 3);
  assert.equal(charClassCount('가나다라마바사아'), 1); // 한글은 특수문자 쪽
  assert.equal(charClassCount('        '), 0); // 공백은 어느 종류도 아님
  assert.deepEqual(failed('onlyletters'), ['classes']);
  assert.deepEqual(failed('봄날햇살good'), []);
});

test('규칙 3: 같은 글자 3번 연속 금지', () => {
  assert.deepEqual(failed('baaa12xy'), ['repeat']);
  assert.deepEqual(failed('ab111cdz'), ['repeat']);
  assert.deepEqual(failed('aab11cdz'), []);
});

test('규칙 4: 이메일 @ 앞부분(3자 이상)이 들어 있으면 안 됨(대소문자 무시)', () => {
  assert.deepEqual(failed('xxKimTeacher9', 'kimteacher@school.kr'), ['email']);
  assert.deepEqual(failed('bom-2026!', 'bo@school.kr'), []); // 2자면 검사하지 않음
  assert.deepEqual(failed('bom-2026!', 'bom@school.kr'), ['email']);
  assert.deepEqual(failed('bom-2026!', ''), []);
});

test('규칙 5: 흔한 비밀번호 목록(대소문자 무시 정확히 일치), 목록 30개', () => {
  assert.equal(COMMON_PASSWORDS.size, 30);
  assert.deepEqual(failed('Password123'), ['common']);
  assert.deepEqual(failed('NEULBOM123'), ['common']);
  assert.deepEqual(failed('1q2w3e4r!'), ['common']);
  assert.deepEqual(failed('neulbom1234'), []); // 시연 계정 비밀번호는 목록에 없음(로그인용)
  assert.equal(passwordError('password123'), '너무 흔한 비밀번호입니다. 다른 비밀번호를 정해 주세요.');
});

test('어긴 규칙 중 첫 번째 문장, 빈 값 안내', () => {
  assert.equal(passwordError(''), '비밀번호를 적어 주세요.');
  assert.equal(passwordError('aaa'), '비밀번호는 8자 이상이어야 합니다.');
  assert.equal(passwordError('spring-garden-7'), null);
});

test('강도 4단계: 규칙을 어기면 약함, 모두 지키면 보통 이상', () => {
  assert.deepEqual(passwordStrength(''), { level: 0, label: '' });
  assert.equal(passwordStrength('password123').label, '약함'); // 길어도 흔하면 약함
  assert.equal(passwordStrength('abcdefghijklmnop').label, '약함'); // 한 종류
  assert.equal(passwordStrength('bomnal26').label, '보통'); // 8자, 2종류
  assert.equal(passwordStrength('bomnal2026x').label, '보통');
  assert.equal(passwordStrength('bomnal2026xy').label, '좋음'); // 12자
  assert.equal(passwordStrength('bom!al26').label, '좋음'); // 3종류
  assert.equal(passwordStrength('bom!al2026xy').label, '강함'); // 12자 + 3종류
  assert.equal(passwordStrength('bomnalhaetsal2026').label, '강함'); // 16자
  assert.equal(passwordStrength('xxkimt3acher', 'kimt3acher@a.kr').label, '약함');
});

// ---------- 401 자동 갱신 ----------

function fakeResponse(status, body, headers = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => headers[name] ?? headers[name.toLowerCase()] ?? null },
    json: async () => {
      if (body === undefined) throw new Error('no body');
      return body;
    },
  };
}

function makeEnv({ refreshOk = true, refreshDelay = 5 } = {}) {
  const store = { token: 'old-token' };
  const calls = [];
  const events = { expired: 0, refreshed: 0 };
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith(REFRESH_PATH)) {
      await new Promise((r) => setTimeout(r, refreshDelay));
      return refreshOk ? fakeResponse(200, { accessToken: 'new-token', teacher: { id: 1 } }) : fakeResponse(401, { code: 'REFRESH_INVALID' });
    }
    const auth = init.headers?.Authorization;
    if (auth === 'Bearer new-token') return fakeResponse(200, { url });
    return fakeResponse(401, { code: 'UNAUTHORIZED' });
  };
  const transport = createAuthTransport({
    fetchImpl,
    baseUrl: 'http://api.test',
    getToken: () => store.token,
    setToken: (t) => {
      store.token = t;
    },
    onExpired: () => {
      events.expired += 1;
    },
    onRefreshed: () => {
      events.refreshed += 1;
    },
  });
  return { store, calls, events, transport };
}

test('동시 401 3개 → refresh 는 1회, 원래 요청은 각각 1회씩 새 토큰으로 재시도', async () => {
  const { store, calls, events, transport } = makeEnv();
  const paths = ['/api/teacher/classrooms', '/api/teacher/pipeline/summary', '/api/teacher/item-sets'];
  const results = await Promise.all(paths.map((p) => transport.send(p, { method: 'GET', headers: { Accept: 'application/json' } })));
  assert.deepEqual(
    results.map((r) => r.status),
    [200, 200, 200],
  );
  const refreshCalls = calls.filter((c) => c.url.endsWith(REFRESH_PATH));
  assert.equal(refreshCalls.length, 1);
  assert.equal(refreshCalls[0].init.method, 'POST');
  assert.equal(refreshCalls[0].init.headers['X-Neulbom-Auth'], '1');
  assert.equal(refreshCalls[0].init.credentials, 'include');
  for (const p of paths) {
    const tries = calls.filter((c) => c.url === `http://api.test${p}`);
    assert.equal(tries.length, 2, `${p} 는 처음 1번 + 재시도 1번`);
    assert.equal(tries[0].init.headers.Authorization, 'Bearer old-token');
    assert.equal(tries[1].init.headers.Authorization, 'Bearer new-token');
  }
  assert.ok(calls.every((c) => c.init.credentials === 'include'), '모든 요청이 credentials: include');
  assert.equal(store.token, 'new-token');
  assert.equal(events.refreshed, 1);
  assert.equal(events.expired, 0);
});

test('갱신이 끝난 뒤 늦게 401 을 받은 요청은 refresh 없이 새 토큰으로 재시도', async () => {
  const { calls, transport, store } = makeEnv();
  await transport.send('/a', { method: 'GET' });
  assert.equal(store.token, 'new-token');
  // 옛 토큰으로 보냈던 요청이 지금 401 을 받는 상황: getToken 은 이미 새 토큰
  let firstSent = true;
  const late = createAuthTransport({
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (firstSent) {
        firstSent = false;
        store.token = 'new-token';
        return fakeResponse(401, {});
      }
      return fakeResponse(init.headers.Authorization === 'Bearer new-token' ? 200 : 401, {});
    },
    getToken: () => store.token,
    setToken: (t) => (store.token = t),
  });
  store.token = 'old-token';
  const before = calls.filter((c) => c.url.endsWith(REFRESH_PATH)).length;
  const res = await late.send('/b', { method: 'GET' });
  assert.equal(res.status, 200);
  assert.equal(calls.filter((c) => c.url.endsWith(REFRESH_PATH)).length, before);
});

test('refresh 실패 → 토큰을 지우고 만료 이벤트는 한 번, 원래 요청들은 401 그대로', async () => {
  const { store, calls, events, transport } = makeEnv({ refreshOk: false });
  const results = await Promise.all(['/x', '/y', '/z'].map((p) => transport.send(p, { method: 'GET' })));
  assert.deepEqual(
    results.map((r) => r.status),
    [401, 401, 401],
  );
  assert.equal(calls.filter((c) => c.url.endsWith(REFRESH_PATH)).length, 1);
  assert.equal(store.token, null);
  assert.equal(events.expired, 1);
  const error = (await interpretResponse(results[0])).error;
  assert.ok(error instanceof ApiError);
  assert.equal(error.kind, 'auth');
});

test('auth:false 요청(로그인 등)은 401 이어도 refresh 하지 않고 토큰도 붙이지 않음', async () => {
  const { calls, events, transport } = makeEnv();
  const res = await transport.send('/api/auth/teacher/login', { method: 'POST', headers: {} }, { auth: false });
  assert.equal(res.status, 401);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers.Authorization, undefined);
  assert.equal(events.expired, 0);
  const { error } = await interpretResponse(
    fakeResponse(401, { detail: '이메일 또는 비밀번호가 올바르지 않습니다.', code: 'INVALID_CREDENTIALS' }),
    { auth: false },
  );
  assert.equal(error.kind, 'http');
  assert.equal(error.message, '이메일 또는 비밀번호가 올바르지 않습니다.');
});

test('restore 처럼 refresh 를 직접 부르면 실패해도 만료 이벤트를 내지 않음', async () => {
  const { events, transport, store } = makeEnv({ refreshOk: false });
  store.token = null;
  const data = await transport.refresh();
  assert.equal(data, null);
  assert.equal(events.expired, 0);
});

test('재시도도 401 이면 만료 이벤트 1회', async () => {
  const store = { token: 'old' };
  let expired = 0;
  const t = createAuthTransport({
    fetchImpl: async (url) =>
      url.endsWith(REFRESH_PATH) ? fakeResponse(200, { accessToken: 'still-bad' }) : fakeResponse(401, {}),
    getToken: () => store.token,
    setToken: (v) => (store.token = v),
    onExpired: () => (expired += 1),
  });
  const res = await t.send('/q', { method: 'GET' });
  assert.equal(res.status, 401);
  assert.equal(expired, 1);
  assert.equal(store.token, null);
});

// ---------- 429 ----------

test('429 안내: Retry-After 헤더(초·날짜)와 본문 retryAfterSeconds', async () => {
  assert.equal(parseRetryAfter('30', null), 30);
  assert.equal(parseRetryAfter(null, { retryAfterSeconds: 12 }), 12);
  assert.equal(parseRetryAfter('5', { retryAfterSeconds: 9 }), 9);
  assert.equal(parseRetryAfter(new Date(1_000_000 + 61_000).toUTCString(), null, 1_000_000), 61);
  assert.equal(parseRetryAfter('', null), null);
  assert.equal(parseRetryAfter('soon', null), null);

  assert.equal(formatWait(45), '45초');
  assert.equal(formatWait(60), '1분');
  assert.equal(formatWait(90), '1분 30초');
  assert.equal(rateLimitMessage(30), '요청이 너무 많습니다. 30초 뒤에 다시 시도해 주세요.');
  assert.equal(rateLimitMessage(null), '요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.');

  const { error } = await interpretResponse(fakeResponse(429, { code: 'RATE_LIMITED', detail: '…' }, { 'Retry-After': '42' }));
  assert.equal(error.status, 429);
  assert.equal(error.code, 'RATE_LIMITED');
  assert.equal(error.retryAfterSeconds, 42);
  assert.equal(error.message, '요청이 너무 많습니다. 42초 뒤에 다시 시도해 주세요.');
});

test('검증 오류 fieldErrors 를 칸별로 넘김', async () => {
  const { error } = await interpretResponse(
    fakeResponse(400, { code: 'VALIDATION_FAILED', detail: '입력을 확인해 주세요.', fieldErrors: [{ field: 'email', message: '이메일 형식' }] }),
  );
  assert.deepEqual(fieldErrorMap(error.fieldErrors), { email: '이메일 형식' });
  assert.equal(error.message, '입력을 확인해 주세요.');
});

// ---------- 계정 화면 문구 ----------

test('보안 활동 이름: 한국어, 토큰 재사용 감지만 주의 색', () => {
  assert.deepEqual(auditEvent('TEACHER_SIGNUP'), { label: '가입', tone: 'normal' });
  assert.equal(auditEvent('LOGIN_SUCCESS').label, '로그인');
  assert.equal(auditEvent('LOGIN_FAILED').label, '로그인 실패');
  assert.equal(auditEvent('RATE_LIMITED').label, '요청 제한');
  assert.equal(auditEvent('TOKEN_REFRESHED').label, '토큰 갱신');
  assert.deepEqual(auditEvent('TOKEN_REUSE_DETECTED'), { label: '토큰 재사용 감지', tone: 'caution' });
  assert.equal(auditEvent('PASSWORD_CHANGED').label, '비밀번호 변경');
  assert.equal(auditEvent('SOMETHING_NEW').label, '그 밖의 보안 활동');
  const cautionCount = [
    'TEACHER_SIGNUP', 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'RATE_LIMITED', 'TOKEN_REFRESHED', 'TOKEN_REUSE_DETECTED', 'PASSWORD_CHANGED',
    'LOGOUT', 'LOGOUT_ALL', 'SESSION_REVOKED', 'PROFILE_UPDATED', 'DEMO_LOGIN', 'CLASSROOM_JOIN_CODE_ROTATED', 'ITEM_APPROVED',
  ].filter((t) => {
    const e = auditEvent(t);
    assert.notEqual(e.label, '그 밖의 보안 활동', `${t} 이름 없음`);
    return e.tone === 'caution';
  }).length;
  assert.equal(cautionCount, 1);
});

test('상대 시각', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  assert.equal(relativeTime('2026-12-10T11:59:40Z', now), '방금 전');
  assert.equal(relativeTime('2026-12-10T11:55:00Z', now), '5분 전');
  assert.equal(relativeTime('2026-12-10T09:00:00Z', now), '3시간 전');
  assert.equal(relativeTime('2026-12-08T12:00:00Z', now), '2일 전');
  assert.match(relativeTime('2026-11-01T12:00:00Z', now), /^11월 1일$/);
  assert.equal(relativeTime('not-a-date', now), '');
});

test('기기 종류, 비밀번호 변경 안내, 가입 칸 검사', () => {
  assert.equal(deviceKind('Safari · iPad'), 'tablet');
  assert.equal(deviceKind('Chrome · Android'), 'phone');
  assert.equal(deviceKind('Chrome · macOS'), 'desktop');
  assert.equal(deviceKind('알 수 없는 기기'), 'desktop');
  assert.equal(passwordChangedMessage(2), '비밀번호를 바꿨습니다. 다른 기기 2곳에서 로그아웃됐습니다.');
  assert.equal(passwordChangedMessage(0), '비밀번호를 바꿨습니다. 로그아웃된 다른 기기는 없습니다.');
  assert.deepEqual(signupFieldErrors({ name: '김선생', email: 'kim@school.kr' }), {});
  const errs = signupFieldErrors({ name: '김', email: 'kim@', schoolName: 'x'.repeat(81) });
  assert.deepEqual(Object.keys(errs).sort(), ['email', 'name', 'schoolName']);
});

// ---------- 탭 간 갱신 잠금 ----------
// 같은 브라우저의 교사 앱 탭 두 개가 같은 순간에 갱신해도, 잠금이 있으면 둘째 탭은 첫째 탭이 받아 둔
// 새 쿠키를 보내므로 서버가 재사용(탈취)으로 판정하지 않는다. 잠금이 없으면 재사용으로 판정되는 것도 함께 확인한다.
function cookieServer() {
  const jar = { cookie: 'rt-0' };
  let valid = 'rt-0';
  let n = 0;
  let reused = 0;
  const fetchImpl = async () => {
    const sent = jar.cookie; // 요청을 보내는 순간의 쿠키
    await new Promise((r) => setTimeout(r, 5));
    if (sent !== valid) {
      reused += 1;
      return { ok: false, status: 401, headers: { get: () => null }, json: async () => ({ code: 'REFRESH_REUSED' }) };
    }
    n += 1;
    valid = `rt-${n}`;
    jar.cookie = valid; // Set-Cookie
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ accessToken: `at-${n}` }) };
  };
  return { fetchImpl, stats: () => ({ reused, rotations: n }) };
}

function sharedLock() {
  let tail = Promise.resolve();
  return (task) => {
    const run = tail.then(() => task());
    tail = run.catch(() => {});
    return run;
  };
}

test('탭 두 개가 동시에 갱신해도 잠금이 있으면 재사용 판정이 나지 않는다', async () => {
  const server = cookieServer();
  const lock = sharedLock();
  const mk = () => {
    let token = null;
    return createAuthTransport({ fetchImpl: server.fetchImpl, getToken: () => token, setToken: (t) => (token = t), withLock: lock });
  };
  const [a, b] = await Promise.all([mk().refresh(), mk().refresh()]);
  assert.ok(a?.accessToken && b?.accessToken);
  assert.deepEqual(server.stats(), { reused: 0, rotations: 2 });
});

test('잠금이 없으면 같은 순간의 두 탭 갱신은 재사용으로 판정된다(잠금이 필요한 이유)', async () => {
  const server = cookieServer();
  const mk = () => {
    let token = null;
    return createAuthTransport({ fetchImpl: server.fetchImpl, getToken: () => token, setToken: (t) => (token = t) });
  };
  await Promise.all([mk().refresh(), mk().refresh()]);
  assert.equal(server.stats().reused, 1);
});
