// 적응형 엔진 + 격리 버퍼 테스트 (node:assert만 사용)
import assert from 'node:assert/strict';
import { AdaptiveEngine, RULES, CARDS, createRng } from './adaptive_engine.mjs';
import { QuarantineBuffer, QuarantineError, STATUS, CODES } from './quarantine_buffer.mjs';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---------- 공통 도우미 ----------
function makePng(w = 512, h = 512, size = 64) {
  const b = Buffer.alloc(Math.max(size, 33));
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  b.fill(7, 33);
  return b;
}
const goodMeta = () => ({
  expectedWidth: 512, expectedHeight: 512, expectedObjectCount: 3, detectedObjectCount: 3,
  hazardSaturation: 0.2, detectedText: '불조심',
});

// ---------- 적응형 엔진 ----------
function seededStudentSim(engine, rng, injected, promptP) {
  let p = promptP;
  return function step(sid) {
    const { item, reason, rule } = engine.assignNext(sid);
    const promptUsed = rng() < p;
    p *= 0.98;
    const injectedWrong = injected.get(item.correctCard);
    let wrongProb = 0.08;
    let chosen;
    if (injectedWrong && (item.type !== 'contrast' || item.wrongCard === injectedWrong)) {
      wrongProb = 0.6;
      chosen = injectedWrong;
    }
    if (promptUsed) wrongProb *= 0.5;
    const correct = rng() >= wrongProb;
    if (!correct && !chosen) chosen = item.choices.filter((c) => c !== item.correctCard)[Math.floor(rng() * (item.choices.length - 1))];
    engine.recordResponse(sid, item.id, correct, promptUsed, correct ? undefined : chosen);
    return { item, reason, rule, correct, promptUsed };
  };
}

test('몬테카를로 500회: 10명 학생, 혼동 쌍 주입, 규칙·평활화·사유 일관성', () => {
  const engine = new AdaptiveEngine({ seed: 2024 });
  const rng = createRng(777);
  const promptPs = [0.95, 0.9, 0.8, 0.6, 0.4, 0.3, 0.15, 0.1, 0.05, 0.0];
  const students = promptPs.map((pp, i) => {
    const injected = new Map();
    injected.set(CARDS[i % 12], CARDS[(i + 5) % 12]);
    injected.set(CARDS[(i + 3) % 12], CARDS[(i + 8) % 12]);
    return { id: `s${i}`, step: seededStudentSim(engine, rng, injected, pp) };
  });
  const ruleCount = { [RULES.R1]: 0, [RULES.R2]: 0, [RULES.R3]: 0, [RULES.DEFAULT]: 0 };
  let passed = 0;
  for (let i = 0; i < 500; i++) {
    const s = students[i % students.length];
    const r = s.step(s.id);
    ruleCount[r.rule]++;
    assert.ok(r.reason.length > 10, `반복 ${i}: 사유 없음`);
    const prof = engine.getProfile(s.id);
    for (const pair of prof.confusionPairs) {
      assert.ok(pair.smoothed_prob > 0 && pair.smoothed_prob < 1, `반복 ${i}: 확률 범위 위반 ${pair.smoothed_prob}`);
    }
    assert.ok([1, 2].includes(prof.currentLevel));
    passed++;
  }
  const check = engine.formulaConsistencyCheck();
  assert.equal(check.consistent, true, JSON.stringify(check.violations.slice(0, 3)));
  assert.equal(check.checked, 500);
  for (const [rule, n] of Object.entries(ruleCount)) {
    if (rule !== RULES.DEFAULT) assert.ok(n > 0, `${rule}이 한 번도 발동하지 않음: ${JSON.stringify(ruleCount)}`);
  }
  assert.equal(passed, 500);
  console.log(`  규칙 발동 분포: ${JSON.stringify(ruleCount)}`);
  console.log(`${passed}/500 몬테카를로 반복 통과`);
});

test('라플라스 평활화: 확률이 0 또는 1이 되지 않음', () => {
  const e = new AdaptiveEngine({ seed: 1 });
  // 항상 같은 쌍으로만 틀려도 1이 되지 않는다
  for (let i = 0; i < 200; i++) e.recordResponse('a', 'std:fire', false, false, 'stove');
  const pair = e.getProfile('a').confusionPairs[0];
  assert.ok(pair.smoothed_prob < 1 && pair.smoothed_prob > 0.9);
  // 1회 오답만으로는 과적합하지 않음
  e.recordResponse('b', 'std:fire', false, false, 'stove');
  const p1 = e.getProfile('b').confusionPairs[0].smoothed_prob;
  assert.equal(p1, 2 / (1 + (CARDS.length - 1)));
  assert.ok(p1 < 0.25);
});

test('규칙1: 촉구 의존도가 높으면 글자 없는 2지선다 그림 카드 배정', () => {
  const e = new AdaptiveEngine({ seed: 3 });
  for (let i = 0; i < 5; i++) e.recordResponse('s', 'std:car', true, true);
  assert.equal(e.getProfile('s').promptDependency.level, 'high');
  const { item, reason, rule } = e.assignNext('s');
  assert.equal(rule, RULES.R1);
  assert.equal(item.type, 'picture2');
  assert.equal(item.textFree, true);
  assert.equal(item.choices.length, 2);
  assert.match(reason, /규칙1/);
});

test('규칙2: 혼동 쌍이 기준 이상이면 해당 오답 카드를 쓴 대비 문항 배정, 해소 후 해제', () => {
  const e = new AdaptiveEngine({ seed: 4 });
  e.recordResponse('s', 'std:fire', false, false, 'stove');
  assert.notEqual(e.assignNext('s').rule, RULES.R2); // 1회는 기준 미달
  e.recordResponse('s', 'std:fire', false, false, 'stove');
  const { item, reason, rule } = e.assignNext('s');
  assert.equal(rule, RULES.R2);
  assert.equal(item.id, 'contrast:fire>stove');
  assert.equal(item.wrongCard, 'stove');
  assert.match(reason, /2회 헷갈/);
  // 대비 문항을 2회 연속 맞히면 해소
  e.recordResponse('s', item.id, true, false);
  e.recordResponse('s', item.id, true, false);
  assert.notEqual(e.assignNext('s').rule, RULES.R2);
});

test('규칙3: 촉구 없는 연속 정답 3회 이상이면 레벨 2로 승급', () => {
  const e = new AdaptiveEngine({ seed: 5 });
  e.recordResponse('s', 'std:car', true, false);
  e.recordResponse('s', 'std:car', true, false);
  assert.equal(e.assignNext('s').rule, RULES.DEFAULT);
  e.recordResponse('s', 'std:car', true, false);
  const { item, rule, reason } = e.assignNext('s');
  assert.equal(rule, RULES.R3);
  assert.equal(item.level, 2);
  assert.equal(e.getProfile('s').currentLevel, 2);
  assert.match(reason, /연속 3회/);
  // 촉구를 쓰면 연속 기록이 끊긴다
  const e2 = new AdaptiveEngine({ seed: 5 });
  e2.recordResponse('s', 'std:car', true, false);
  e2.recordResponse('s', 'std:car', true, true);
  e2.recordResponse('s', 'std:car', true, false);
  assert.equal(e2.getProfile('s').promptDependency.consecutiveIndependent, 1);
});

test('공식 일관성 검사: 정상 배정은 통과, 조작된 기록은 위반 검출', () => {
  const e = new AdaptiveEngine({ seed: 6 });
  for (let i = 0; i < 30; i++) {
    const { item } = e.assignNext('s');
    e.recordResponse('s', item.id, i % 4 !== 0, i % 3 === 0);
  }
  const ok = e.formulaConsistencyCheck();
  assert.equal(ok.consistent, true);
  assert.equal(ok.checked, 30);
  e.decisions[0].rule = RULES.R1; // 조작
  const bad = e.formulaConsistencyCheck();
  assert.equal(bad.consistent, false);
  assert.ok(bad.violations.length >= 1);
});

test('고정 시드: 같은 시드는 같은 결과, 다른 시드는 다른 결과', () => {
  const run = (seed) => {
    const e = new AdaptiveEngine({ seed });
    const rng = createRng(99);
    const out = [];
    for (let i = 0; i < 60; i++) {
      const { item, reason } = e.assignNext('s');
      e.recordResponse('s', item.id, rng() > 0.3, rng() < 0.3);
      out.push([item.id, reason]);
    }
    return out;
  };
  assert.deepEqual(run(11), run(11));
  assert.notDeepEqual(run(11), run(12));
});

// ---------- 격리 버퍼 ----------
test('정상 경로: 모든 게이트 통과 -> CLEARED, 마운트 가능, 감사 로그 5게이트 서명', async () => {
  const q = new QuarantineBuffer();
  const r = await q.submit(makePng(), goodMeta());
  assert.equal(r.status, STATUS.CLEARED);
  assert.ok(r.signatureToken);
  assert.equal(q.isCleared(r.imageId), true);
  assert.ok(q.verifyToken(r.imageId, r.signatureToken));
  assert.ok(Buffer.isBuffer(q.mount(r.imageId)));
  const log = q.getAuditLog(r.imageId);
  assert.deepEqual(log.map((l) => l.gate), ['integrity', 'hazard', 'text', 'objectCount', 'timeout']);
  assert.ok(log.every((l) => l.result === 'PASS' && l.signature));
});

const gateCases = [
  ['파일 무결성(빈 버퍼)', () => [Buffer.alloc(0), goodMeta()], CODES.INTEGRITY, 'integrity'],
  ['파일 무결성(이미지 아님)', () => [Buffer.from('not an image at all, just text.'), goodMeta()], CODES.INTEGRITY, 'integrity'],
  ['파일 무결성(크기 불일치)', () => [makePng(100, 100), goodMeta()], CODES.INTEGRITY, 'integrity'],
  ['위험 표식', () => [makePng(), { ...goodMeta(), hazardSaturation: 0.95 }], CODES.HAZARD, 'hazard'],
  ['깨진 글자', () => [makePng(), { ...goodMeta(), detectedText: '불조�심' }], CODES.TEXT, 'text'],
  ['객체 개수 불일치', () => [makePng(), { ...goodMeta(), detectedObjectCount: 5 }], CODES.COUNT, 'objectCount'],
];
for (const [label, build, code, gate] of gateCases) {
  test(`게이트 실패: ${label} -> REJECTED(${code}), 이미지 폐기`, async () => {
    const q = new QuarantineBuffer();
    const [buf, meta] = build();
    const r = await q.submit(buf, meta);
    assert.equal(r.status, STATUS.REJECTED);
    assert.equal(r.rejectionCode, code);
    assert.equal(r.signatureToken, undefined);
    assert.equal(q.isCleared(r.imageId), false);
    assert.throws(() => q.mount(r.imageId), QuarantineError);
    const log = q.getAuditLog(r.imageId);
    assert.equal(log.find((l) => l.gate === gate).result, 'FAIL');
    assert.ok(log.every((l) => !l.signature || l.result === 'PASS'));
    assert.ok(!JSON.stringify(r).includes('buffer'));
  });
}

test('타임아웃: 게이트 제한 초과 -> TIMED_OUT, 이미지 폐기', async () => {
  const q = new QuarantineBuffer({ gateTimeoutMs: 20, totalTimeoutMs: 200 });
  const r = await q.submit(makePng(), { ...goodMeta(), simulatedDelayMs: { hazard: 80 } });
  assert.equal(r.status, STATUS.TIMED_OUT);
  assert.equal(r.rejectionCode, CODES.GATE_TIMEOUT);
  assert.throws(() => q.mount(r.imageId), QuarantineError);
  assert.equal(q.getAuditLog(r.imageId).find((l) => l.gate === 'hazard').result, 'TIMEOUT');
});

test('타임아웃: 전체 제한 초과(리허설 논리 시계) -> E_TOTAL_TIMEOUT', async () => {
  const q = new QuarantineBuffer({ rehearsal: true, seed: 1, gateTimeoutMs: 50, totalTimeoutMs: 80 });
  const r = await q.submit(makePng(), { ...goodMeta(), simulatedDelayMs: { integrity: 40, hazard: 40, text: 40 } });
  assert.equal(r.status, STATUS.TIMED_OUT);
  assert.equal(r.rejectionCode, CODES.TOTAL_TIMEOUT);
});

test('기본 설정값: 게이트 500ms, 전체 2000ms', () => {
  const q = new QuarantineBuffer();
  assert.equal(q.gateTimeoutMs, 500);
  assert.equal(q.totalTimeoutMs, 2000);
  assert.equal(q.fallbackThresholdMs, 30);
});

test('미검증 이미지 마운트 시도: PENDING/알 수 없는 ID 모두 예외', async () => {
  const q = new QuarantineBuffer({ gateTimeoutMs: 100 });
  const p = q.submit(makePng(), { ...goodMeta(), simulatedDelayMs: { integrity: 40 } });
  const id = q.listIds().at(-1);
  assert.equal(q.getStatus(id).status, STATUS.PENDING);
  assert.equal(q.isCleared(id), false);
  assert.throws(() => q.mount(id), QuarantineError);
  assert.throws(() => q.mount('img-9999-none'), QuarantineError);
  const r = await p;
  assert.equal(r.status, STATUS.CLEARED);
  assert.ok(q.mount(id));
});

test('리허설 모드: 같은 시드는 토큰·감사 로그까지 동일, 다른 시드는 다른 토큰', async () => {
  const scenario = async (seed) => {
    const q = new QuarantineBuffer({ rehearsal: true, seed });
    const out = [];
    const metas = [goodMeta(), { ...goodMeta(), hazardSaturation: 0.99 }, { ...goodMeta(), simulatedDelayMs: { text: 30 } }, { ...goodMeta(), detectedObjectCount: 1 }];
    for (const m of metas) {
      const r = await q.submit(makePng(), m);
      out.push({ r, log: q.getAuditLog(r.imageId) });
    }
    return out;
  };
  assert.deepEqual(await scenario(42), await scenario(42));
  const a = await scenario(42);
  const b = await scenario(43);
  assert.notEqual(a[0].r.signatureToken, b[0].r.signatureToken);
});

test('통신 지연 폴백: 검증이 30ms를 넘으면 사전 검증 스냅샷으로 대체 (실시간)', async () => {
  const q = new QuarantineBuffer();
  const snapBuf = makePng(512, 512, 80);
  await q.registerSnapshot(snapBuf, goodMeta());
  const live = makePng(512, 512, 120);
  const t0 = performance.now();
  const r = await q.submit(live, { ...goodMeta(), simulatedDelayMs: { hazard: 120 } });
  const dt = performance.now() - t0;
  assert.equal(r.status, STATUS.CLEARED);
  assert.equal(r.usedFallback, true);
  assert.ok(dt < 100, `폴백이 늦음: ${dt}ms`);
  assert.deepEqual(q.mount(r.imageId), snapBuf); // 라이브가 아닌 스냅샷이 마운트됨
  assert.ok(q.getAuditLog(r.imageId).some((l) => l.gate === 'fallback'));
  await new Promise((res) => setTimeout(res, 200)); // 늦게 온 실시간 결과는 무시
  assert.ok(q.getAuditLog(r.imageId).some((l) => l.gate === 'late_live_result' && l.result === 'IGNORED'));
  assert.deepEqual(q.mount(r.imageId), snapBuf);
});

test('통신 지연 폴백: 지연이 없으면 실시간 결과 사용, 스냅샷 없으면 폴백 없음', async () => {
  const q = new QuarantineBuffer();
  await q.registerSnapshot(makePng(512, 512, 80), goodMeta());
  const fast = await q.submit(makePng(), goodMeta());
  assert.equal(fast.usedFallback, false);
  const q2 = new QuarantineBuffer();
  const slow = await q2.submit(makePng(), { ...goodMeta(), simulatedDelayMs: { hazard: 60 } });
  assert.equal(slow.status, STATUS.CLEARED);
  assert.equal(slow.usedFallback, false);
});

test('통신 지연 폴백: 리허설 모드에서도 결정적으로 발동', async () => {
  const q = new QuarantineBuffer({ rehearsal: true, seed: 5 });
  await q.registerSnapshot(makePng(512, 512, 80), goodMeta());
  const r = await q.submit(makePng(), { ...goodMeta(), simulatedDelayMs: { hazard: 31 } });
  assert.equal(r.usedFallback, true);
  const r2 = await q.submit(makePng(), { ...goodMeta(), simulatedDelayMs: { hazard: 30 } });
  assert.equal(r2.usedFallback, false);
});

test('스냅샷 자체가 검증 실패하면 등록 거부', async () => {
  const q = new QuarantineBuffer();
  await assert.rejects(() => q.registerSnapshot(makePng(), { ...goodMeta(), hazardSaturation: 1 }), QuarantineError);
});

test('동시 제출: 서로 간섭하지 않음', async () => {
  const q = new QuarantineBuffer({ gateTimeoutMs: 30 });
  const specs = [];
  for (let i = 0; i < 24; i++) {
    const kind = i % 4;
    specs.push(kind === 0 ? [goodMeta(), STATUS.CLEARED, null]
      : kind === 1 ? [{ ...goodMeta(), hazardSaturation: 0.9 }, STATUS.REJECTED, CODES.HAZARD]
      : kind === 2 ? [{ ...goodMeta(), simulatedDelayMs: { text: 90 } }, STATUS.TIMED_OUT, CODES.GATE_TIMEOUT]
      : [{ ...goodMeta(), detectedText: '�' }, STATUS.REJECTED, CODES.TEXT]);
  }
  const results = await Promise.all(specs.map(([m], i) => q.submit(makePng(512, 512, 64 + i), m)));
  results.forEach((r, i) => {
    assert.equal(r.status, specs[i][1], `#${i}`);
    assert.equal(r.rejectionCode ?? null, specs[i][2], `#${i}`);
    assert.equal(q.isCleared(r.imageId), r.status === STATUS.CLEARED);
  });
  assert.equal(new Set(results.map((r) => r.imageId)).size, 24);
  const tokens = results.filter((r) => r.signatureToken).map((r) => r.signatureToken);
  assert.equal(new Set(tokens).size, tokens.length);
});

test('오류 주입 100회: 무작위 게이트 실패 조합에서도 fail-closed', async () => {
  const rng = createRng(31337);
  const q = new QuarantineBuffer({ gateTimeoutMs: 15, totalTimeoutMs: 2000 });
  const order = ['integrity', 'hazard', 'text', 'objectCount'];
  const codes = { integrity: CODES.INTEGRITY, hazard: CODES.HAZARD, text: CODES.TEXT, objectCount: CODES.COUNT };
  let cleared = 0;
  for (let i = 0; i < 100; i++) {
    const meta = goodMeta();
    let buf = makePng();
    const fault = {};
    for (const g of order) {
      const x = rng();
      fault[g] = x < 0.15 ? 'fail' : x < 0.2 ? 'timeout' : 'ok';
    }
    if (fault.integrity === 'fail') buf = makePng(1, 1);
    if (fault.hazard === 'fail') meta.hazardSaturation = 0.99;
    if (fault.text === 'fail') meta.detectedText = '글�자';
    if (fault.objectCount === 'fail') meta.detectedObjectCount = 9;
    meta.simulatedDelayMs = {};
    for (const g of order) if (fault[g] === 'timeout') meta.simulatedDelayMs[g] = 40;
    let expected = { status: STATUS.CLEARED, code: null };
    for (const g of order) {
      if (fault[g] === 'timeout') { expected = { status: STATUS.TIMED_OUT, code: CODES.GATE_TIMEOUT }; break; }
      if (fault[g] === 'fail') { expected = { status: STATUS.REJECTED, code: codes[g] }; break; }
    }
    const r = await q.submit(buf, meta);
    assert.equal(r.status, expected.status, `반복 ${i}: ${JSON.stringify(fault)}`);
    assert.equal(r.rejectionCode ?? null, expected.code, `반복 ${i}`);
    if (r.status === STATUS.CLEARED) {
      cleared++;
      assert.ok(q.mount(r.imageId));
    } else {
      assert.equal(q.isCleared(r.imageId), false);
      assert.throws(() => q.mount(r.imageId), QuarantineError);
    }
  }
  assert.ok(cleared > 0 && cleared < 100);
});

// ---------- 실행 ----------
let failures = 0;
for (const t of tests) {
  const t0 = performance.now();
  try {
    await t.fn();
    console.log(`✓ ${t.name} (${Math.round(performance.now() - t0)}ms)`);
  } catch (e) {
    failures++;
    console.log(`✗ ${t.name} (${Math.round(performance.now() - t0)}ms)\n    ${e.message}`);
  }
}
if (failures === 0) {
  console.log(`전체 ${tests.length}개 테스트 통과 (실패 0건)`);
} else {
  console.log(`${tests.length}개 중 ${failures}건 실패`);
  process.exit(1);
}
