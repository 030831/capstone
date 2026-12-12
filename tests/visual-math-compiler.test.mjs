// 하이브리드 컴파일러: 결정론, 가짜 LLM 플래너(스키마 위반·검증 위반·예외·고쳐 오는 계획), 재계획 상한, 제약 완화, 성능: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, compileWithPlanner, sealSet, validatePlan, CompileError, MAX_REPLANS, COMPILER_VERSION } from '../src/domain/visual-math/compiler.js';
import { prescribe } from '../src/domain/visual-math/prescriber.js';
import { routeByRule } from '../src/domain/visual-math/router.js';
import { verify } from '../src/domain/visual-math/verifier.js';
import { layoutSet } from '../src/domain/visual-math/layoutEngine.js';
import { SPEC, SPEC_SHA256 } from '../src/domain/visual-math/spec.data.js';
import { checkSet, loadSpec } from './vendor/visual-math/check-problems.mjs';
import { fileURLToPath } from 'node:url';

const spec = loadSpec(fileURLToPath(new URL('../src/domain/visual-math/spec', import.meta.url)));
const GENERATED = SPEC.standards.filter((s) => s.generated).map((s) => s.code);
const assertClean = (out) => {
  assert.equal(out.report.passed, true);
  assert.deepEqual(out.report.violations, []);
  assert.deepEqual(out.report.layoutViolations, []);
  assert.deepEqual(checkSet(out.dsl, spec), []);
  assert.equal(verify(out.dsl).passed, true);
  assert.deepEqual(layoutSet(out.dsl).layoutViolations, []);
};

/** 호출 기록을 남기는 가짜 플래너 */
function fakePlanner(fn, model = 'fake-llm@test') {
  const calls = [];
  const planner = async (input, feedback) => { calls.push(feedback); return fn(calls.length, feedback); };
  planner.model = model;
  planner.calls = calls;
  return planner;
}
const goodPlan = (over = {}) => ({ standard: '[2수학01-07]', level: 2, favorites: ['tangerine'], constraints: {}, problems: [{ index: 0, mainObj: 'tangerine', n: 3 }], rationale: '귤로 다섯까지 세기', ...over });

test('같은 요청 2회 → deepStrictEqual (모든 33셀)', () => {
  for (const standard of GENERATED) for (const level of [1, 2, 3]) {
    const req = { standard, level, seed: 17, favorites: ['donut'] };
    const a = compile(req); const b = compile(req);
    assert.deepStrictEqual(a, b);
    assertClean(a);
  }
});

test('provenance: 규칙 경로, 스펙 해시, 컴파일러 버전, 그림 없는 관심 사물은 queued', () => {
  const out = compile({ standard: '[2수학01-07]', level: 1, seed: 3, favorites: ['puppy', 'tangerine'] });
  assert.equal(out.provenance.planner, 'rule');
  assert.equal(out.provenance.fallbackUsed, false);
  assert.equal(out.provenance.attempts, 1);
  assert.deepEqual(out.provenance.queued, ['puppy']);
  assert.deepEqual(out.provenance.specSha256, { ...SPEC_SHA256 });
  assert.equal(out.provenance.compilerVersion, COMPILER_VERSION);
  assert.equal(out.provenance.dslSha256, null);
  assert.ok(!out.dsl.library.includes('puppy'));
  assert.equal(out.layout.length, 8);
});

test('잘못된 요청은 CompileError(BAD_REQUEST), 사물 라이브러리 자체가 부족하면 UNSATISFIABLE(details.queued 유지)', () => {
  assert.throws(
    () => compile({ standard: '[2수학01-07]', level: 1, seed: 1, favorites: ['puppy'], library: ['tangerine', 'donut', 'puppy'] }),
    (e) => e instanceof CompileError && e.code === 'UNSATISFIABLE' && Array.isArray(e.details?.queued) && e.details.queued.includes('puppy')
  );
  assert.throws(() => compile({ standard: '[9수학01-08]', level: 1, seed: 1 }), (e) => e instanceof CompileError && e.code === 'BAD_REQUEST');
  assert.throws(() => compile({ standard: '[2수학01-07]', level: 4, seed: 1 }), CompileError);
  assert.throws(() => compile({ standard: '[2수학01-07]', level: 1, seed: 1, favorites: ['dragon'] }), CompileError);
  assert.throws(() => compile({ standard: '[2수학01-07]', level: 1, seed: -1 }), (e) => e instanceof CompileError && e.code === 'BAD_REQUEST');
  assert.throws(() => compile({ standard: '[2수학01-07]', level: 1, seed: 1e21 }), (e) => e instanceof CompileError && e.code === 'BAD_REQUEST');
});

test('패치 1 회귀: 주 사물이 될 수 없는 관심 사물만 favorites:<id> 로 완화해 200/200 무위반 컴파일', () => {
  for (const favId of ['tangerine', 'pencil', 'chair', 'ball']) {
    for (let seed = 1; seed <= 50; seed++) {
      const out = compile({ standard: '[2수학01-02]', level: 3, seed, favorites: [favId] });
      assertClean(out);
      assert.deepEqual(out.provenance.relaxed, [`favorites:${favId}`]);
      assert.ok(!out.dsl.favorites.includes(favId));
    }
  }
  for (const favId of ['donut', 'kimbap', 'can', 'cupnoodle']) {
    const out = compile({ standard: '[2수학01-02]', level: 3, seed: 1, favorites: [favId] });
    assertClean(out);
    assert.deepEqual(out.provenance.relaxed, []);
  }
  const keepConstraints = compile({
    standard: '[2수학01-02]',
    level: 3,
    seed: 1,
    favorites: ['ball'],
    constraints: { nMax: 5, asks: ['same'] },
  });
  assertClean(keepConstraints);
  assert.deepEqual(keepConstraints.provenance.relaxed, ['favorites:ball']);

  // 33셀 × 관심 사물 조건 9가지 × 대표 풀이 패턴 5종 = 1,485건 폐루프 next 재컴파일 100% 성공
  const favCases = [[], ['tangerine'], ['donut'], ['kimbap'], ['can'], ['cupnoodle'], ['pencil'], ['chair'], ['ball']];
  const recordSets = [
    Array.from({ length: 8 }, (_, i) => ({ problemIndex: i, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 5, countTaps: null })),
    Array.from({ length: 8 }, (_, i) => ({ problemIndex: i, form: 'count', ask: null, errorCode: i < 2 ? 'COUNT_OFF_BY_ONE' : null, promptStage: i < 2 ? 1 : 0, sceneLayout: 'frame10', supportStamp: null, n: 5, countTaps: null })),
    Array.from({ length: 8 }, (_, i) => ({ problemIndex: i, form: 'count', ask: null, errorCode: i < 4 ? 'COUNT_OFF_BY_TWO' : null, promptStage: i < 4 ? 2 : 0, sceneLayout: i < 4 ? 'scatter' : 'frame10', supportStamp: null, n: 5, countTaps: null })),
    Array.from({ length: 8 }, (_, i) => ({ problemIndex: i, form: 'count', ask: null, errorCode: i < 4 ? 'COUNT_OFF_BY_TWO' : null, promptStage: i < 4 ? 2 : 0, sceneLayout: 'frame10', supportStamp: null, n: i < 4 ? 8 : 4, countTaps: null })),
    Array.from({ length: 8 }, (_, i) => ({ problemIndex: i, form: 'count', ask: null, errorCode: i < 6 ? 'COUNT_OFF_BY_TWO' : null, promptStage: i < 6 ? 3 : 0, sceneLayout: 'frame10', supportStamp: null, n: 5, countTaps: null })),
  ];
  let closedLoopCount = 0;
  for (const standard of GENERATED) {
    for (const level of [1, 2, 3]) {
      for (const favorites of favCases) {
        const current = { standard, level, seed: 41, favorites };
        assertClean(compile(current));
        for (const recs of recordSets) {
          const rx = prescribe(recs, current);
          assertClean(compile(rx.next));
          closedLoopCount++;
        }
      }
    }
  }
  assert.equal(closedLoopCount, 33 * 9 * 5);
});

test('스키마 위반 계획만 내는 플래너: 재계획 2회 뒤 결정론 폴백, 반환 세트 위반 0', async () => {
  const planner = fakePlanner(() => ({ ...goodPlan(), extra: true }));
  const out = await compileWithPlanner({ text: '귤로 다섯까지 세기 2단계', seed: 5 }, planner);
  assertClean(out);
  assert.equal(out.provenance.fallbackUsed, true);
  assert.equal(out.provenance.planner, 'llm');
  assert.equal(out.provenance.model, 'fake-llm@test');
  assert.equal(planner.calls.length, 1 + MAX_REPLANS);
  assert.equal(planner.calls.filter(Boolean).length, MAX_REPLANS, '재계획 호출 수 ≤ 2');
  assert.equal(planner.calls[0], null);
  assert.deepEqual(planner.calls.slice(1).map((f) => [f.attempt, f.stage]), [[1, 'schema'], [2, 'schema']]);
  assert.ok(planner.calls[1].violations.some((v) => v.rule === 'SCHEMA' && v.msg.includes('extra')));
});

test('검증 위반 계획만 내는 플래너(범위 밖 n·목록 밖 사물): 반례(rule·where·msg)를 넘기고 폴백, 위반 0', async () => {
  const planner = fakePlanner(() => goodPlan({ problems: [{ index: 0, n: 9 }, { index: 1, mainObj: 'puppy' }] }));
  const out = await compileWithPlanner({ text: '귤 세기', seed: 2 }, planner);
  assertClean(out);
  assert.equal(out.provenance.fallbackUsed, true);
  assert.ok(planner.calls.filter(Boolean).length <= 2);
  const fb = planner.calls[1];
  assert.equal(fb.stage, 'verify');
  const rules = new Set(fb.violations.map((v) => v.rule));
  assert.ok(rules.has('F4') && rules.has('S6'), [...rules].join(','));
  for (const v of fb.violations) assert.deepEqual(Object.keys(v).sort(), ['msg', 'rule', 'where']);
});

test('예외를 던지는 플래너도 폴백으로 끝난다', async () => {
  const planner = fakePlanner(() => { throw new Error('network down'); });
  const out = await compileWithPlanner({ text: '많은 쪽 고르기', seed: 9 }, planner);
  assertClean(out);
  assert.equal(out.provenance.fallbackUsed, true);
  assert.equal(planner.calls[1].stage, 'planner');
});

test('반례를 받고 고쳐 오는 플래너: 2번째 시도에 채택, fallbackUsed false, 계획한 칸이 그대로', async () => {
  const planner = fakePlanner((n) => (n === 1 ? goodPlan({ problems: [{ index: 0, n: 7 }] }) : goodPlan({ problems: [{ index: 0, mainObj: 'tangerine', n: 4 }, { index: 3, n: 2 }] })));
  const out = await compileWithPlanner({ text: '귤로 다섯까지 세기', seed: 4 }, planner);
  assertClean(out);
  assert.equal(out.provenance.fallbackUsed, false);
  assert.equal(out.provenance.attempts, 2);
  assert.equal(out.dsl.problems[0].mainObj, 'tangerine');
  assert.equal(out.dsl.problems[0].scene.groups[0].n, 4);
  assert.equal(out.dsl.problems[3].scene.groups[0].n, 2);
  assert.equal(out.dsl.standard, '[2수학01-07]');
  assert.equal(out.dsl.level, 2);
});

test('처음부터 맞는 계획은 1회에 채택된다', async () => {
  const planner = fakePlanner(() => goodPlan());
  const out = await compileWithPlanner({ text: '귤 세기', seed: 1 }, planner);
  assertClean(out);
  assert.deepEqual([out.provenance.attempts, out.provenance.fallbackUsed, planner.calls.length], [1, false, 1]);
});

test('compile 에 직접 넣은 잘못된 PlanHint 도 솔버로 대체되고 위반 0', () => {
  const out = compile({ standard: '[4수학01-01]', level: 1, seed: 8, favorites: [], plan: { source: 'llm', model: 'm', problems: [{ index: 2, n: 10 }], rationale: '' } });
  assertClean(out);
  assert.equal(out.provenance.fallbackUsed, true);
});

test('제약을 풀 수 없으면 avoidObjects → asks → nMax 순으로 풀고 relaxed 에 적는다', () => {
  const a = compile({ standard: '[4수학01-01]', level: 2, seed: 1, favorites: [], constraints: { nMax: 3 } });
  assertClean(a);
  assert.deepEqual(a.provenance.relaxed, ['nMax']);
  const b = compile({ standard: '[2수학01-07]', level: 1, seed: 1, favorites: [], constraints: { avoidObjects: ['tangerine', 'donut', 'kimbap', 'can', 'cupnoodle', 'pencil'], asks: ['more'] } });
  assertClean(b);
  assert.deepEqual(b.provenance.relaxed, ['avoidObjects']);
  const c = compile({ standard: '[2수학01-03]', level: 1, seed: 1, favorites: [], constraints: { asks: ['fewer'], nMax: 9 } });
  assertClean(c);
  assert.deepEqual(c.provenance.relaxed, ['asks']);
  const ok = compile({ standard: '[4수학01-01]', level: 2, seed: 1, favorites: [], constraints: { nMax: 6 } });
  assertClean(ok);
  assert.deepEqual(ok.provenance.relaxed, []);
  for (const p of ok.dsl.problems) assert.ok(p.scene.groups[0].n <= 6);
});

test('PLAN_SCHEMA 검사: 필수 칸·허용 값·범위·겹침', () => {
  assert.deepEqual(validatePlan(goodPlan()), []);
  assert.ok(validatePlan({ ...goodPlan(), level: 4 }).length > 0);
  assert.ok(validatePlan({ ...goodPlan(), problems: [{ index: 8 }] }).length > 0);
  assert.ok(validatePlan({ ...goodPlan(), favorites: ['a', 'a'] }).length > 0);
  assert.ok(validatePlan({ ...goodPlan(), rationale: 'x'.repeat(201) }).length > 0);
  const { rationale: _r, ...missing } = goodPlan();
  assert.ok(validatePlan(missing).some((v) => v.msg.includes('rationale')));
});

test('routeByRule: 자연어 → 성취기준·수준·관심 사물·수 상한', () => {
  const r = routeByRule({ text: '귤로 다섯까지 세기 2단계', seed: 3 });
  assert.deepEqual([r.standard, r.level, r.favorites, r.constraints.nMax, r.seed], ['[2수학01-07]', 2, ['tangerine'], 5, 3]);
  assert.equal(routeByRule({ text: '10 만들기 연습' }).standard, '[6수학01-04]');
  assert.equal(routeByRule({ text: '수가 같은 것 찾기' }).standard, '[2수학01-08]');
  assert.equal(routeByRule({ text: '공책과 연필로 같은 것 찾기' }).standard, '[2수학01-02]');
  assert.deepEqual(routeByRule({ text: '공책과 연필로 같은 것 찾기' }).favorites, ['notebook', 'pencil']);
  assert.deepEqual(routeByRule({ text: '색연필이 몇 개인지 세어 봐요' }).favorites, ['colorpencil']);
  assert.equal(routeByRule({ text: '열까지 세어 보기' }).standard, '[4수학01-01]');
  assert.equal(routeByRule({ text: '[2수학01-10] 어려운 문제' }).level, 3);
  assert.equal(routeByRule({ standard: '[4수학01-08]', text: '아무 말' }).standard, '[4수학01-08]');
  assert.equal(routeByRule({ text: '' }).standard, '[2수학01-07]');
  const routed = routeByRule({ text: '강아지랑 사과로 더 많은 쪽 고르기', seed: 2 });
  assert.deepEqual(routed.favorites, ['puppy', 'apple']);
  assert.equal(routed.standard, '[2수학01-03]');
  assertClean(compile(routed));

  // v2 보강: 명시적 상한('최대 5개를 넘지 않도록') 우선, '중간 단계'→2, 수업 배경 '간식 나누기 활동' 중의성 해소
  const v2Cap = routeByRule({ text: '열까지 세기([4수학01-01]) 2단계 문제를 만들되, 이번 차시에는 개수가 최대 5개를 넘지 않도록 제한해서 도넛 그림으로 구성해 주세요.', seed: 9 });
  assert.equal(v2Cap.standard, '[4수학01-01]');
  assert.equal(v2Cap.level, 2);
  assert.equal(v2Cap.constraints.nMax, 5);
  const v2Ctx = routeByRule({ text: "교실 간식 나누기 활동에 쓸 '다섯까지 모으기' 활동 세트 부탁해요. 삼각김밥하고 음료수 그림을 넣어 주시고, 시각 모형과 수식·기호를 함께 연결해 보는 중간 단계로 맞춰 주세요.", seed: 11 });
  assert.equal(v2Ctx.standard, '[2수학01-10]');
  assert.equal(v2Ctx.level, 2);
  assert.deepEqual(v2Ctx.favorites, ['kimbap', 'can']);
});

test('sealSet: dslSha256(64자 16진수)을 채우고, 같은 DSL 이면 같은 해시, 원본은 그대로', async () => {
  const out = compile({ standard: '[2수학01-10]', level: 2, seed: 11, favorites: [] });
  const sealed = await sealSet(out);
  const again = await sealSet(compile({ standard: '[2수학01-10]', level: 2, seed: 11, favorites: [] }));
  assert.match(sealed.provenance.dslSha256, /^[0-9a-f]{64}$/);
  assert.equal(sealed.provenance.dslSha256, again.provenance.dslSha256);
  assert.equal(out.provenance.dslSha256, null);
  const other = await sealSet(compile({ standard: '[2수학01-10]', level: 2, seed: 12, favorites: [] }));
  assert.notEqual(other.provenance.dslSha256, sealed.provenance.dslSha256);
});

const P95_LIMIT_MS = 10;
test(`컴파일+검증 200회 p95 < ${P95_LIMIT_MS}ms`, () => {
  const times = [];
  for (let i = 0; i < 200; i++) {
    const standard = GENERATED[i % GENERATED.length];
    const level = (i % 3) + 1;
    const t0 = performance.now();
    const out = compile({ standard, level, seed: 1000 + i, favorites: [] });
    verify(out.dsl);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.ceil(times.length * 0.95) - 1];
  console.log(`compile+verify p95 ${p95.toFixed(3)}ms, p50 ${times[99].toFixed(3)}ms, max ${times[199].toFixed(3)}ms`);
  assert.ok(p95 < P95_LIMIT_MS, `p95 ${p95.toFixed(2)}ms`);
});
