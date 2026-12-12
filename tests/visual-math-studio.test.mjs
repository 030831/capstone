// 시각 수학 라이브 스튜디오 어댑터(studioData.js · studioApi.js) 전수 조합, 3단계 비계, 오답 원인 처방, 서버·로컬 영속 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERATIVE_STANDARDS,
  INITIAL_STUDENTS,
  LEVEL_LABELS,
  SCENE_THEMES,
  buildSymbolicBridge,
  describeWrongChoiceFeedback,
  isNumeralAllowed,
  objectSrc,
  prescribe,
  routeByRule,
  safeCompile,
  stampFromAttempt,
} from '../src/visual-math-app/studioData.js';
import {
  createStudioSyncClient,
  resolveStudioApiBase,
} from '../src/visual-math-app/studioApi.js';
import { supportInfo } from '../src/teacherapp/labels.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('studioData: 11개 생성형 성취기준 × 3단계 × 4테마(132조합) 전수 컴파일 위반 0건', () => {
  assert.equal(GENERATIVE_STANDARDS.length, 11);
  assert.equal(SCENE_THEMES.length, 4);

  let count = 0;
  for (const std of GENERATIVE_STANDARDS) {
    for (const level of [1, 2, 3]) {
      for (const th of SCENE_THEMES) {
        const { compiled } = safeCompile({
          standard: std.code,
          level,
          seed: 500 + count,
          favorites: th.favorites,
        });
        assert.equal(compiled.report.passed, true);
        assert.equal(compiled.dsl.problems.length, 8);
        assert.equal(compiled.layout.length, 8);
        count++;
      }
    }
  }
  assert.equal(count, 132);
});

test('studioData: 공식 3단계 명칭(시각 중심 → 기호 연결 → 확장)과 576x576 수채화 에셋 매핑', () => {
  assert.equal(LEVEL_LABELS[1].badge, '시각 중심');
  assert.equal(LEVEL_LABELS[2].badge, '기호 연결');
  assert.equal(LEVEL_LABELS[3].badge, '확장');

  assert.match(objectSrc('donut', 0), /^\.\/art\/vm-studio\/donut_/);
  assert.match(objectSrc('can', 0), /^\.\/art\/vm-studio\/drink_/);
  assert.equal(objectSrc('kimbap', 0), './art/vm-studio/kimbap_wc.webp');
  assert.equal(objectSrc('cupnoodle', 0), './art/vm-studio/cupnoodle_wc.webp');
  assert.equal(objectSrc('tangerine', 0), './art/vm-studio/tangerine_wc.webp');
  assert.equal(objectSrc('chair', 0), './art/vm-studio/chair_wc.webp');

  const joinProblem = {
    form: 'join',
    mainObj: 'donut',
    scene: {
      groups: [
        { role: 'left', n: 4 },
        { role: 'right', n: 3 },
      ],
    },
  };
  assert.equal(buildSymbolicBridge(joinProblem, '[4수학01-01]', 1), null);
  assert.equal(buildSymbolicBridge(joinProblem, '[4수학01-01]', 2), '4 + 3 = ?');
});

test('studioData: 7종 오답 코드별 착각 원인 처방 안내가 모두 비어 있지 않다', () => {
  const sampleProb = { form: 'compare', ask: 'fewer', mainObj: 'donut' };
  for (const code of [
    'COUNT_OFF_BY_ONE',
    'COUNT_OFF_BY_TWO',
    'COMPARE_OTHER_GROUP',
    'OBJECT_OTHER_CATEGORY',
    'OBJECT_SAME_CATEGORY',
    'SAME_NOT_DIFFERENT',
    'QUANTITY_KIND_MIXED',
  ]) {
    const guide = describeWrongChoiceFeedback(code, sampleProb, { n: 6 });
    assert.equal(guide.code, code);
    assert.ok(guide.badge.length >= 4);
    assert.ok(guide.message.length >= 15);
  }
});

test('studioData: 도움 도장(혼·말·시)이 teacherapp HelpStamp(INDEPENDENT·VERBAL·MODELED)와 정확히 일치', () => {
  const solo = stampFromAttempt({ problemIndex: 0, promptStage: 0, supportStamp: '혼' });
  const verbal = stampFromAttempt({ problemIndex: 1, promptStage: 2, supportStamp: '말' });
  const modeled = stampFromAttempt({ problemIndex: 2, promptStage: 3, supportStamp: '시' });

  assert.equal(supportInfo(solo.supportLevel).short, '혼');
  assert.equal(supportInfo(solo.supportLevel).tone, 'leaf');
  assert.equal(supportInfo(verbal.supportLevel).short, '말');
  assert.equal(supportInfo(verbal.supportLevel).tone, 'water');
  assert.equal(supportInfo(modeled.supportLevel).short, '시');
  assert.equal(supportInfo(modeled.supportLevel).tone, 'plum');
});

test('studioData: 초기 4명 학생 프로필의 처방·다음 세트 재컴파일·학년군 숫자 노출 규칙 정합성', () => {
  assert.equal(INITIAL_STUDENTS.length, 4);
  for (const st of INITIAL_STUDENTS) {
    const rx = prescribe(st.history, st.currentRequest);
    assert.equal(rx.sentences.length, 4);
    assert.ok(Array.isArray(st.recentSessions) && st.recentSessions.length === 4);
    const { compiled } = safeCompile(rx.next);
    assert.equal(compiled.report.passed, true);
  }
  assert.equal(isNumeralAllowed('[2수학01-07]'), false);
  assert.equal(isNumeralAllowed('[4수학01-01]'), true);

  const routed = routeByRule({ text: '마트 현장학습 전에 귤과 음료수로 다섯까지 모으기 1단계 세트', seed: 77 });
  assert.equal(routed.standard, '[2수학01-10]');
  assert.equal(routed.level, 1);
});

test('studioApi: 서버 연결 시 원격 영속 API로 저장·복원하고, 오프라인 시 로컬 저장소로 무중단 폴백한다', async () => {
  assert.equal(resolveStudioApiBase({ hostname: '127.0.0.1', protocol: 'http:' }), 'http://127.0.0.1:8080');
  assert.equal(resolveStudioApiBase({ hostname: '030831.github.io', protocol: 'https:' }), null);

  const storage = createMemoryStorage();
  const offlineClient = createStudioSyncClient({ apiBase: null, fetchImpl: null, storage });
  const minho = INITIAL_STUDENTS[0];
  const rx = prescribe(minho.history, minho.currentRequest);

  const offlineSaved = await offlineClient.persistCompletedSession({
    student: minho,
    medium: 'PAPER',
    themeId: 'bakery',
    request: { ...minho.currentRequest, level: 2 },
    dslSha256: 'c'.repeat(64),
    attempts: minho.history,
    prescription: rx,
  });
  assert.equal(offlineSaved.syncMode, 'local');
  assert.equal(offlineSaved.sessionCount, 5);

  const hydratedOffline = await offlineClient.hydrateStudents(INITIAL_STUDENTS);
  assert.equal(hydratedOffline.syncMode, 'local');
  assert.equal(hydratedOffline.students[0].currentRequest.level, 2);
  assert.equal(hydratedOffline.students[0].recentSessions.at(-1).medium, 'PAPER');

  // 서버 온라인 시뮬레이션: demo-login → PUT prescription → GET state
  let serverRecord = null;
  const mockFetch = async (url, init = {}) => {
    if (url.endsWith('/api/auth/refresh')) {
      return { ok: false, status: 401, json: async () => ({}) };
    }
    if (url.endsWith('/api/auth/teacher/demo-login')) {
      return { ok: true, status: 200, json: async () => ({ accessToken: 'demo-jwt' }) };
    }
    if (url.includes('/api/teacher/visual-math/students/minho/prescription') && init.method === 'PUT') {
      const body = JSON.parse(init.body);
      serverRecord = {
        studentKey: 'minho',
        alias: body.alias,
        gradeLabel: body.gradeLabel,
        themeId: body.themeId,
        standard: body.standard,
        level: body.level,
        seed: body.seed,
        nMax: body.nMax,
        favorites: body.favorites,
        latestHistory: body.history,
        sessionCount: 6,
        recentSessions: [],
      };
      return { ok: true, status: 200, json: async () => serverRecord };
    }
    if (url.endsWith('/api/teacher/visual-math/state')) {
      return { ok: true, status: 200, json: async () => ({ students: serverRecord ? [serverRecord] : [] }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const onlineClient = createStudioSyncClient({
    apiBase: 'http://127.0.0.1:8080',
    fetchImpl: mockFetch,
    storage: createMemoryStorage(),
  });
  const rxRes = await onlineClient.persistPrescription(
    minho,
    { ...minho.currentRequest, level: 2, seed: 999 },
    'bakery',
  );
  assert.equal(rxRes.syncMode, 'server');
  const hydratedOnline = await onlineClient.hydrateStudents(INITIAL_STUDENTS);
  assert.equal(hydratedOnline.syncMode, 'server');
  assert.equal(hydratedOnline.students[0].currentRequest.seed, 999);
  assert.equal(hydratedOnline.students[0].sessionCount, 6);
});
