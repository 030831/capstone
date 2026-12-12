// 오답 원인 진단·처방: 판정 규칙 8개·결정표 5행, 결정론, 공식 문서체, 숫자 일치, next 를 compile 에 넣으면 위반 0: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { prescribe, attemptSceneLayout, RULE_IDS, FORMAL_ENDING } from '../src/domain/visual-math/prescriber.js';
import { compile } from '../src/domain/visual-math/compiler.js';
import { SPEC } from '../src/domain/visual-math/spec.data.js';

const rec = (i, o = {}) => ({ problemIndex: i, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame5', supportStamp: null, n: 3, countTaps: null, ...o });
const eight = (fn) => Array.from({ length: 8 }, (_, i) => rec(i, fn(i)));
const req = (standard, level, extra = {}) => ({ standard, level, seed: 10, favorites: [], ...extra });
const TEACHER_PHRASES = Object.values(SPEC.errorCodes).map((e) => e.teacher).filter(Boolean);

function assertWellFormed(rx, current) {
  // 문장: 2~4개, 모두 ~함./~음./~임./~됨.
  assert.ok(rx.sentences.length >= 2 && rx.sentences.length <= 4);
  for (const s of rx.sentences) {
    assert.match(s, FORMAL_ENDING, s);
    assert.match(s, /(함|음|임|됨)\.$/, s);
    assert.doesNotMatch(s, /요\.|니다\.|수 있습니다|골랐을/, s);
    for (const t of TEACHER_PHRASES) assert.ok(!s.includes(t), `교사용 구어 문구가 그대로 들어감: ${t}`);
  }
  // 사실 값: stamps 합 = total, 문장 속 숫자 = recordFacts 등에서 온 값
  const f = rx.recordFacts;
  assert.equal(f.stamps.혼 + f.stamps.말 + f.stamps.시, f.total);
  assert.equal(f.move, rx.move);
  const strip = (s) => s.replace(/\[[^\]]*\]/g, '');
  const nums = (s) => (strip(s).match(/\d+/g) ?? []).map(Number);
  assert.deepEqual(nums(rx.sentences[0]), [f.level, f.total, f.firstTryCorrect]);
  assert.deepEqual(nums(rx.sentences[1]), [f.stamps.혼, f.stamps.말, f.stamps.시]);
  assert.ok(rx.sentences[0].startsWith(f.standard));
  const allowed = new Set([f.level, f.total, f.firstTryCorrect, f.stamps.혼, f.stamps.말, f.stamps.시, ...Object.values(f.errorCounts),
    ...rx.bottlenecks.flatMap((b) => Object.values(b.evidence.counts)), rx.next.level, rx.next.constraints?.nMax].filter((v) => v !== undefined));
  for (const s of rx.sentences) for (const n of nums(s)) assert.ok(allowed.has(n), `문장 속 숫자 ${n} 이 사실 값에 없음: ${s}`);
  // 결정론
  assert.deepStrictEqual(prescribe(structuredClone(rx.__records), structuredClone(current), structuredClone(rx.__options)), rx.__fresh);
  // next 는 바로 compile 할 수 있고 위반 0
  assert.equal(rx.next.seed, current.seed + 1);
  const out = compile(rx.next);
  assert.equal(out.report.passed, true);
}
function run(records, current) {
  const rx = prescribe(records, current);
  const fresh = prescribe(records, current);
  assert.deepStrictEqual(rx, fresh, '같은 입력 2회 → 같은 출력');
  assertWellFormed({ ...rx, __records: records, __fresh: fresh }, current);
  return rx;
}
const seenRules = new Set();
const primary = (rx) => { const r = rx.bottlenecks[0]?.evidence.rule; if (r) seenRules.add(r); return r; };

// ---------- 판정 규칙 8개 ----------
test('RX-COUNT-SEQ: 1 차이 오답 2회 이상 + 그 문항의 누름 수 ≠ 목표 수', () => {
  const rx = run(eight((i) => (i < 3 ? { errorCode: 'COUNT_OFF_BY_ONE', promptStage: 1, countTaps: i === 0 ? { taps: 4, expected: 3 } : { taps: 3, expected: 3 } } : {})), req('[2수학01-07]', 2));
  assert.equal(primary(rx), 'RX-COUNT-SEQ');
  assert.equal(rx.recordFacts.primaryCause, 'COUNT_SEQUENCE');
  assert.deepEqual(rx.bottlenecks[0].evidence.counts, { COUNT_OFF_BY_ONE: 3, tapMismatch: 1 });
  // 누름 수가 모두 맞으면 이 규칙은 나오지 않는다
  const none = prescribe(eight((i) => (i < 3 ? { errorCode: 'COUNT_OFF_BY_ONE', countTaps: { taps: 3, expected: 3 } } : {})), req('[2수학01-07]', 2));
  assert.ok(!none.bottlenecks.some((b) => b.evidence.rule === 'RX-COUNT-SEQ'));
});

test('RX-LAYOUT: 흩어진 배치 오답률 − 틀 배치 오답률 ≥ 0.25 (양쪽 2문항 이상)', () => {
  const rx = run(eight((i) => (i < 4 ? { sceneLayout: 'scatter', errorCode: i < 3 ? 'COUNT_OFF_BY_TWO' : null } : { sceneLayout: 'frame10' })), req('[2수학01-07]', 3));
  assert.equal(primary(rx), 'RX-LAYOUT');
  assert.equal(rx.bottlenecks[0].score, 0.75);
});

test('RX-RANGE: n ≥ 6 오답률 − n ≤ 5 오답률 ≥ 0.25', () => {
  const rx = run(eight((i) => (i < 4 ? { n: 8, sceneLayout: 'frame10', errorCode: i < 2 ? 'COUNT_OFF_BY_TWO' : null } : { n: 4, sceneLayout: 'frame10' })), req('[4수학01-01]', 2));
  assert.equal(primary(rx), 'RX-RANGE');
});

test('RX-POLARITY: 반대쪽 모음 오답 2회 이상', () => {
  const rx = run(eight((i) => ({ form: 'compare', ask: 'more', n: 0, sceneLayout: 'scatter', errorCode: i < 3 ? 'COMPARE_OTHER_GROUP' : null })), req('[2수학01-03]', 2));
  assert.equal(primary(rx), 'RX-POLARITY');
});

test('RX-CATEGORY: 같은 분류의 다른 사물 오답 2회 이상', () => {
  const rx = run(eight((i) => ({ form: 'same', ask: 'same', n: 0, sceneLayout: 'single', errorCode: i < 2 ? 'OBJECT_SAME_CATEGORY' : null })), req('[2수학01-02]', 3));
  assert.equal(primary(rx), 'RX-CATEGORY');
});

test('RX-ATTRIBUTE: 다른 분류 사물 + 서로 같은 사물 오답 합 2회 이상', () => {
  const rx = run(eight((i) => ({ form: 'same', ask: i % 2 ? 'different' : 'same', n: 0, sceneLayout: 'single', errorCode: i === 0 ? 'OBJECT_OTHER_CATEGORY' : i === 1 ? 'SAME_NOT_DIFFERENT' : null })), req('[2수학01-02]', 2));
  assert.equal(primary(rx), 'RX-ATTRIBUTE');
});

test('RX-QUANTITY: 없음·하나·여럿 바꿔 고른 오답 2회 이상', () => {
  const rx = run(eight((i) => ({ form: 'exist', ask: 'none', n: 0, sceneLayout: null, errorCode: i < 2 ? 'QUANTITY_KIND_MIXED' : null })), req('[2수학01-06]', 3));
  assert.equal(primary(rx), 'RX-QUANTITY');
});

test('RX-PROMPT: 첫 시도 정답 6 이상인데 도장 「시」 3회 이상', () => {
  const rx = run(eight((i) => ({ supportStamp: i < 3 ? '시' : null })), req('[2수학01-07]', 2));
  assert.equal(primary(rx), 'RX-PROMPT');
  assert.equal(rx.recordFacts.stamps.시, 3);
});

test('판정 규칙 id 는 8개이고 모두 위 입력으로 1번 이상 1순위로 나왔다', () => {
  assert.equal(RULE_IDS.length, 8);
  assert.deepEqual([...seenRules].sort(), [...RULE_IDS].sort());
});

// ---------- 결정표 5행 ----------
test('결정표 1행 step_up: c ≥ 7, 시 0 → 단계 +1 / 3단계면 다음 성취기준 1단계 / 마지막이면 유지', () => {
  const all = eight(() => ({}));
  let rx = run(all, req('[2수학01-07]', 1));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level], ['step_up', '[2수학01-07]', 2]);
  rx = run(all, req('[2수학01-07]', 3));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level], ['step_up', '[2수학01-08]', 1]);
  rx = run(all, req('[6수학01-04]', 3));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level], ['step_up', '[6수학01-04]', 3]);
  assert.equal(rx.recordFacts.primaryCause, 'NONE');
});

test('결정표 2행 hold: c 가 5~6 → 같은 셀, 새 씨앗, 관심 사물 유지', () => {
  const rx = run(eight((i) => (i < 3 ? { errorCode: 'COUNT_OFF_BY_TWO' } : {})), req('[2수학01-10]', 2, { favorites: ['donut'] }));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level, rx.next.seed], ['hold', '[2수학01-10]', 2, 11]);
  assert.deepEqual(rx.next.favorites, ['donut']);
});

test('결정표 3행 hold_restructure: RANGE 는 목표 수 3가지 이상 남는 단계 + nMax 5(없으면 step_down), LAYOUT → 틀 배치 아래 단계', () => {
  let rx = run(eight((i) => (i < 4 ? { n: 8, sceneLayout: 'frame10', errorCode: 'COUNT_OFF_BY_TWO' } : { n: 4, sceneLayout: 'frame10' })), req('[4수학01-01]', 2));
  assert.deepEqual([rx.move, rx.next.level, rx.next.constraints.nMax], ['hold_restructure', 1, 5]);
  assert.ok(rx.sentences[3].includes('1단계에서 5 이하의 수'));

  rx = run(eight((i) => (i < 4 ? { n: 7, sceneLayout: 'frame10', errorCode: 'COUNT_OFF_BY_TWO' } : { n: 3, sceneLayout: 'frame10' })), req('[4수학01-01]', 1));
  assert.deepEqual([rx.move, rx.next.level, rx.next.constraints.nMax], ['hold_restructure', 1, 5]);
  assert.ok(rx.sentences[3].includes('같은 단계에서 5 이하의 수'));

  // [6수학01-04] 1단계와 [4수학01-02] 1단계는 nMax=5에서 3가지 이상 수를 만들 수 없으므로 step_down으로 이동하고 허위 상한 문구를 쓰지 않는다
  for (const std of ['[6수학01-04]', '[4수학01-02]']) {
    const downRx = run(eight((i) => (i < 4 ? { n: 8, sceneLayout: 'frame10', errorCode: 'COUNT_OFF_BY_TWO' } : { n: 4, sceneLayout: 'frame10' })), req(std, 1));
    assert.equal(downRx.move, 'step_down');
    assert.ok(!downRx.sentences.some((s) => s.includes('5 이하의 수')));
  }

  rx = run(eight((i) => (i < 4 ? { sceneLayout: 'scatter', errorCode: 'COUNT_OFF_BY_TWO' } : { sceneLayout: 'frame5' })), req('[2수학01-07]', 3));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level], ['hold_restructure', '[2수학01-07]', 2]);
  assert.equal(SPEC.levels['[2수학01-07]']['2'].sceneLayout, 'frame5');
});

test('패치 2 회귀: c(0~8) × m(0~8) 81칸 × 원인 종류 2가지에서 결정표 단조성 역전 쌍 0개', () => {
  const rank = { step_up: 3, hold: 2, hold_restructure: 1, step_down: 0 };
  const makeRecords = (c, m, restructuredCause) =>
    Array.from({ length: 8 }, (_, i) => {
      const wrong = i >= c;
      const isModel = i < m;
      return rec(i, {
        n: restructuredCause ? (i < 4 ? 4 : 8) : 4,
        sceneLayout: 'frame10',
        errorCode: wrong ? (restructuredCause ? 'COUNT_OFF_BY_TWO' : 'COMPARE_OTHER_GROUP') : null,
        supportStamp: isModel ? '시' : wrong ? '말' : '혼',
      });
    });

  for (const restructuredCause of [false, true]) {
    const grid = [];
    for (let c = 0; c <= 8; c++) {
      for (let m = 0; m <= 8; m++) {
        // RANGE_CEILING 성립을 위해 restructuredCause=true 이고 wrong 이 있을 때 high(n=8) 쪽에 오답이 몰리도록 구성
        const recs = makeRecords(c, m, restructuredCause);
        const rx = prescribe(recs, req('[4수학01-01]', 2));
        grid.push({ c, m, r: rank[rx.move], move: rx.move });
      }
    }
    let inversions = 0;
    for (const high of grid) {
      for (const low of grid) {
        if (low.c <= high.c && low.m >= high.m && low.r > high.r) {
          inversions++;
        }
      }
    }
    assert.equal(inversions, 0, `restructuredCause=${restructuredCause} 에서 단조성 역전 ${inversions}쌍 발생`);
  }
});

test('결정표 4행 step_down: c ≤ 3 또는 시 ≥ 3 → 단계 −1 / 1단계면 앞 성취기준 3단계 / 맨 앞이면 유지', () => {
  const low = eight((i) => (i < 6 ? { errorCode: 'COUNT_OFF_BY_TWO', promptStage: 2 } : {}));
  let rx = run(low, req('[2수학01-07]', 2));
  assert.deepEqual([rx.move, rx.next.level], ['step_down', 1]);
  rx = run(low, req('[2수학01-03]', 1));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level], ['step_down', '[2수학01-02]', 3]);
  rx = run(low, req('[2수학01-02]', 1));
  assert.deepEqual([rx.move, rx.next.standard, rx.next.level], ['step_down', '[2수학01-02]', 1]);
  rx = run(eight((i) => ({ supportStamp: i < 3 ? '시' : null })), req('[4수학01-08]', 3));
  assert.deepEqual([rx.move, rx.next.level], ['step_down', 2]);
});

test('결정표 5행 그 밖 hold: c = 4 이고 1순위가 배치·범위가 아님', () => {
  const rx = run(eight((i) => (i < 4 ? { errorCode: 'COUNT_OFF_BY_TWO', promptStage: 1 } : {})), req('[2수학01-09]', 2));
  assert.equal(rx.recordFacts.firstTryCorrect, 4);
  assert.equal(rx.recordFacts.primaryCause, 'NONE');
  assert.deepEqual([rx.move, rx.next.level], ['hold', 2]);
});

test('도장: supportStamp 가 없으면 promptStage 로 계산(0→혼, 1·2→말, 3→시)', () => {
  const rx = prescribe([rec(0), rec(1, { promptStage: 1, errorCode: 'COUNT_OFF_BY_ONE' }), rec(2, { promptStage: 2, errorCode: 'COUNT_OFF_BY_TWO' }), rec(3, { promptStage: 3, errorCode: 'COUNT_OFF_BY_ONE' })], req('[2수학01-07]', 1));
  assert.deepEqual(rx.recordFacts.stamps, { 혼: 1, 말: 2, 시: 1 });
});

test('잘못된 입력은 TypeError', () => {
  assert.throws(() => prescribe(null, req('[2수학01-07]', 1)), TypeError);
  assert.throws(() => prescribe([], { standard: '[9수학01-08]', level: 1, seed: 1 }), TypeError);
  assert.throws(() => prescribe([], req('[2수학01-07]', 1, { seed: -1 })), TypeError);
  assert.throws(() => prescribe([], req('[2수학01-07]', 1, { seed: 1e21 })), TypeError);
});

test('결함 7 보완: 실제 컴파일 세트에서 직전 2단계(frame5) + 현재 3단계(scatter) 교차 회차 배치 민감도(RX-LAYOUT) 진단 및 기록 오염 0건', () => {
  const prevSet = compile({ standard: '[2수학01-07]', level: 2, seed: 21, favorites: ['donut'] });
  const currSet = compile({ standard: '[2수학01-07]', level: 3, seed: 22, favorites: ['donut'] });
  const priorRecords = prevSet.dsl.problems.map((p, idx) => ({
    problemIndex: idx,
    form: p.form,
    ask: p.ask,
    errorCode: null,
    promptStage: 0,
    sceneLayout: attemptSceneLayout(p),
    supportStamp: '혼',
    n: p.scene?.groups?.[0]?.n ?? 0,
    countTaps: null,
  }));
  const currentRecords = currSet.dsl.problems.map((p, idx) => ({
    problemIndex: idx,
    form: p.form,
    ask: p.ask,
    errorCode: idx < 5 ? 'COUNT_OFF_BY_TWO' : null,
    promptStage: idx < 5 ? 2 : 0,
    sceneLayout: attemptSceneLayout(p),
    supportStamp: idx < 5 ? '말' : '혼',
    n: p.scene?.groups?.[0]?.n ?? 0,
    countTaps: null,
  }));

  const rx = prescribe(currentRecords, { standard: '[2수학01-07]', level: 3, seed: 22, favorites: ['donut'] }, { priorRecords });
  assert.equal(rx.recordFacts.total, 8);
  assert.equal(rx.recordFacts.firstTryCorrect, 3);
  assert.equal(rx.recordFacts.primaryCause, 'LAYOUT_SENSITIVITY');
  assert.equal(rx.move, 'hold_restructure');
  assert.equal(rx.next.level, 2);
  assert.ok(rx.sentences[2].includes('직전 회차를 포함한'));
  assertWellFormed({ ...rx, __records: currentRecords, __options: { priorRecords }, __fresh: rx }, { standard: '[2수학01-07]', level: 3, seed: 22, favorites: ['donut'] });

  // 장면 없는 비교 문항의 attemptSceneLayout 은 정답 보기의 layout 을 반환
  const compareSet = compile({ standard: '[2수학01-03]', level: 2, seed: 5, favorites: ['donut'] });
  const cp0 = compareSet.dsl.problems[0];
  assert.equal(cp0.scene, null);
  assert.equal(attemptSceneLayout(cp0), cp0.options[cp0.answer].layout);
});
