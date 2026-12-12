// 사람 2인 블라인드 채점 집계기(experiments/pipeline-benchmark/score_human_items.mjs) 단위·통합 테스트.
// 가상 채점 값은 이 테스트 안에서만 쓰고(임시 폴더, 테스트가 끝나면 삭제) RESULTS.md 등 어떤 저장소 파일에도 쓰지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  wilson, ruleOf3Upper, cohenKappa, mulberry32, quantileSorted, clusterBootstrap,
  parseCsv, parseCsvTable, parseRaterCsvText, consensusOf, classifyGroups, groupsFromKey,
  indexKey, crossCheckGroups, assertGroupSizes, assertSafeOut, runScore, runSelfTest, main,
  loadJsonl, EXPECTED_SIZES, GROUPS,
} from '../experiments/pipeline-benchmark/score_human_items.mjs';

const BENCH = fileURLToPath(new URL('../experiments/pipeline-benchmark/', import.meta.url));
const SCRIPT = path.join(BENCH, 'score_human_items.mjs');
const KEY_PATH = path.join(BENCH, 'human_blind_key.json');
const PIPE_PATH = path.join(BENCH, 'results', 'holdout_v2_haiku_pipeline.jsonl');
const STAND_PATH = path.join(BENCH, 'results', 'holdout_v2_sonnet55_standalone.jsonl');
const RESULTS_MD = path.join(BENCH, 'RESULTS.md');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const key = JSON.parse(fs.readFileSync(KEY_PATH, 'utf8'));
const HEADER = 'blindId,factId,raterId,humanVerdict,defectCategory,humanNote,gradedAt';

/** html 내보내기와 같은 모양의 CSV 본문을 만든다. pick(blindId) → 판정 문자열 또는 '' (미채점) */
function exportCsv(raterId, pick) {
  const lines = [HEADER];
  for (const [id, k] of Object.entries(key.items)) {
    const v = pick(id);
    lines.push([id, k.factId, raterId, v || 'PENDING_HUMAN_BLIND_CHECK', v === 'DEFECTIVE' ? 'AMBIGUOUS' : (v === 'VALID' ? 'NONE' : ''), '', v ? '2026-12-10T00:00:00.000Z' : ''].join(','));
  }
  return '﻿' + lines.join('\n') + '\n';
}

test('Wilson 구간: Newcombe(1998) 공개값·닫힌 형태·경계', () => {
  const cases = [[81, 263, 0.2553, 0.3662], [15, 148, 0.0624, 0.1605], [0, 20, 0, 0.1611], [0, 10, 0, 0.2775]];
  for (const [k, n, lo, hi] of cases) {
    const w = wilson(k, n);
    assert.ok(Math.abs(w.low - lo) < 5e-5 && Math.abs(w.high - hi) < 5e-5, `${k}/${n}`);
  }
  assert.equal(wilson(0, 0), null);
  const z2 = 1.959963984540054 ** 2;
  assert.ok(Math.abs(wilson(0, 89).high - z2 / (89 + z2)) < 1e-12);
  assert.equal(wilson(120, 120).high, 1);
});

test('Rule-of-3 는 0/n 에서만, 상한은 1 이하', () => {
  assert.equal(ruleOf3Upper(0, 89), 3 / 89);
  assert.equal(ruleOf3Upper(1, 89), null);
  assert.equal(ruleOf3Upper(0, 0), null);
  assert.equal(ruleOf3Upper(0, 2), 1);
});

test("Cohen's kappa: 위키백과 예제 0.4, 완전 일치 1, 완전 반대 -1, 빈 입력 NaN", () => {
  const pairs = [...Array(20).fill(['a', 'a']), ...Array(5).fill(['a', 'b']), ...Array(10).fill(['b', 'a']), ...Array(15).fill(['b', 'b'])];
  const k = cohenKappa(pairs);
  assert.ok(Math.abs(k.kappa - 0.4) < 1e-12 && Math.abs(k.po - 0.7) < 1e-12 && Math.abs(k.pe - 0.5) < 1e-12);
  assert.equal(cohenKappa(Array(5).fill(['x', 'x'])).kappa, 1);
  assert.equal(cohenKappa([['a', 'b'], ['b', 'a']]).kappa, -1);
  assert.ok(Number.isNaN(cohenKappa([]).kappa));
});

test('클러스터 부트스트랩: 시드 재현성, 닫힌 형태, 빈 입력', () => {
  const two = [{ n: 10, cons: 0, strict: 0 }, { n: 10, cons: 10, strict: 5 }];
  const bt = clusterBootstrap(two, { B: 20000, seed: 1 });
  assert.equal(bt.cons.low, 0);
  assert.equal(bt.cons.high, 1);
  assert.ok(Math.abs(bt.cons.mean - 0.5) < 0.01);
  const s = [{ n: 8, cons: 1, strict: 0 }, { n: 9, cons: 0, strict: 0 }, { n: 7, cons: 3, strict: 1 }];
  assert.deepEqual(clusterBootstrap(s, { B: 1000, seed: 42 }), clusterBootstrap(s, { B: 1000, seed: 42 }));
  assert.equal(clusterBootstrap([], {}), null);
  const r = mulberry32(3);
  for (let i = 0; i < 1000; i++) { const x = r(); assert.ok(x >= 0 && x < 1); }
  assert.equal(quantileSorted([1, 2, 3, 4], 0.5), 2.5);
});

test('CSV 파서: BOM·따옴표 안 쉼표/줄바꿈·CRLF·빈 입력', () => {
  const rows = parseCsv('﻿blindId,humanNote\r\nB1,"a,b ""q""\nz"\r\n');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].humanNote, 'a,b "q"\nz');
  assert.deepEqual(parseCsvTable(''), { header: [], rows: [] });
});

test('채점자 CSV 읽기: 오류 입력은 모두 거부', () => {
  const items = key.items;
  const bad = (text, re) => assert.throws(() => parseRaterCsvText(text, items, 't'), re);
  bad('', /빈 CSV/);
  bad(`${HEADER}\n`, /채점 행이 없습니다/);
  bad('blindId,factId\nBLIND-0001,F\n', /humanVerdict 열이 없습니다/);
  bad('blindId,humanVerdict\nBLIND-9999,VALID\n', /키 파일에 없는 blindId/);
  bad('blindId,humanVerdict\nBLIND-0001,VALID\nBLIND-0001,VALID\n', /중복 blindId/);
  bad('blindId,humanVerdict\nBLIND-0001,GOOD\n', /알 수 없는 humanVerdict/);
  const ok = parseRaterCsvText('﻿blindId,humanVerdict\nBLIND-0001,valid\nBLIND-0002,PENDING_HUMAN_BLIND_CHECK\n', items, 't');
  assert.equal(ok.grades.get('BLIND-0001').verdict, 'VALID');
  assert.equal(ok.grades.get('BLIND-0002').verdict, '');
  assert.equal(ok.missingRows, 269);
});

test('합의 규칙: 일치 → 그 값, 불일치 → DISAGREE, 미채점 → null', () => {
  assert.equal(consensusOf('VALID', ''), null);
  assert.equal(consensusOf('VALID', 'VALID').value, 'VALID');
  const d = consensusOf('DEFECTIVE', 'UNCLEAR');
  assert.deepEqual([d.value, d.hasDefective, d.bothDefective, d.anyUnclear], ['DISAGREE', true, false, true]);
});

test('군 분모: 원본 JSONL 재구성이 RESULTS.md 4-1절(120/90/89/119/120/61)과 같고 키 기준 재구성과도 일치', () => {
  const pipe = loadJsonl(PIPE_PATH);
  const stand = loadJsonl(STAND_PATH);
  const { idx, problems } = indexKey(key.items, pipe, stand);
  assert.deepEqual(problems, []);
  const groups = classifyGroups(pipe, stand);
  assert.deepEqual(assertGroupSizes(groups), { A0: 120, A1: 90, A2: 89, A3: 119, B0: 120, B2: 61 });
  assert.deepEqual(crossCheckGroups(groups, idx, key.items), []);
  const fromKey = groupsFromKey(key.items);
  for (const { id } of GROUPS) assert.equal(fromKey[id].size, EXPECTED_SIZES[id]);
  assert.equal(Object.keys(key.items).length, 271);
  assert.equal(new Set(Object.values(key.items).map((x) => x.clusterId)).size, 12);
});

test('--self-test 함수가 통과한다', () => {
  const lines = [];
  const n = runSelfTest({ log: (s) => lines.push(s) });
  assert.ok(n >= 40);
  assert.ok(lines[0].startsWith('[SELF-TEST PASSED]'));
});

test('실제 키 + 임시 가상 CSV: 전부 미채점이면 PENDING, 채점하면 분모 120/90/89/119/120/61 로 집계', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'score-human-test-'));
  const before = sha(RESULTS_MD);
  try {
    const a = path.join(tmp, 'a.csv');
    const b = path.join(tmp, 'b.csv');
    fs.writeFileSync(a, exportCsv('RATER_A', () => ''));
    fs.writeFileSync(b, exportCsv('RATER_B', () => ''));
    const pending = runScore({ rater1: a, rater2: b });
    assert.equal(pending.res.bothGraded, 0);
    assert.ok(pending.md.includes('PENDING_HUMAN_BLIND_CHECK'));
    assert.ok(!/\d+\/\d+ = /.test(pending.md));

    // 전부 채점: A 는 전부 VALID, B 는 1~10번만 DEFECTIVE 로 가정 (집계 수식 검증용 가상 값)
    const ids = Object.keys(key.items);
    const bad = new Set(ids.slice(0, 10));
    fs.writeFileSync(a, exportCsv('RATER_A', () => 'VALID'));
    fs.writeFileSync(b, exportCsv('RATER_B', (id) => (bad.has(id) ? 'DEFECTIVE' : 'VALID')));
    const out = path.join(tmp, 'report.md');
    const full = runScore({ rater1: a, rater2: b, out, bootstrapB: 500 });
    assert.equal(full.res.bothGraded, 271);
    assert.deepEqual(Object.fromEntries(full.res.rows.map((r) => [r.gid, r.graded])), EXPECTED_SIZES);
    assert.equal(full.res.disagreements.length, 10);
    for (const r of full.res.rows) assert.equal(r.strict, 0); // A 가 아무것도 결함으로 보지 않으므로 낙관 경계는 0
    assert.ok(full.md.includes('RESULTS.md 4-1절과 일치'));
    // 보수 경계 k = 불일치 10건 중 해당 군에 속하는 문항 수
    const groups = classifyGroups(loadJsonl(PIPE_PATH), loadJsonl(STAND_PATH));
    const idx = indexKey(key.items, loadJsonl(PIPE_PATH), loadJsonl(STAND_PATH)).idx;
    for (const r of full.res.rows) {
      const expected = groups[r.gid].filter((ref) => bad.has(idx.get(`${ref.arm}|${ref.requestId}|${ref.attemptNo}`))).length;
      assert.equal(r.cons, expected, r.gid);
    }
    // main() 이 파일 저장까지 수행
    const logs = [];
    assert.equal(main(['--rater1', a, '--rater2', b, '--out', out, '--bootstrap-b', '300'], { log: (s) => logs.push(s) }), 0);
    assert.ok(fs.readFileSync(out, 'utf8').includes('## 4. 군별 사람 기준 잔존 오류율'));
    // 같은 시드면 같은 출력
    const again = runScore({ rater1: a, rater2: b, bootstrapB: 500 });
    assert.equal(again.md, full.md);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  assert.equal(sha(RESULTS_MD), before, 'RESULTS.md 가 바뀌면 안 된다');
});

test('--out: RESULTS.md·키·입력 파일·비 .md 는 거부(CLI 종료 코드 1), RESULTS.md 는 그대로', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'score-human-out-'));
  const before = sha(RESULTS_MD);
  try {
    const a = path.join(tmp, 'a.csv');
    const b = path.join(tmp, 'b.csv');
    fs.writeFileSync(a, exportCsv('RATER_A', () => ''));
    fs.writeFileSync(b, exportCsv('RATER_B', () => ''));
    for (const out of [RESULTS_MD, path.join(tmp, 'RESULTS.md'), KEY_PATH, a, path.join(tmp, 'x.csv')]) {
      const r = spawnSync(process.execPath, [SCRIPT, '--rater1', a, '--rater2', b, '--out', out], { encoding: 'utf8' });
      assert.equal(r.status, 1, out);
      assert.match(r.stderr, /오류:/);
    }
    assert.throws(() => assertSafeOut(RESULTS_MD), /덮어쓰지 않습니다/);
    // 정상 실행은 종료 코드 0
    const okRun = spawnSync(process.execPath, [SCRIPT, '--rater1', a, '--rater2', b, '--out', path.join(tmp, 'ok.md')], { encoding: 'utf8' });
    assert.equal(okRun.status, 0, okRun.stderr);
    assert.ok(fs.existsSync(path.join(tmp, 'ok.md')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  assert.equal(sha(RESULTS_MD), before);
});

test('CLI --self-test 종료 코드 0', () => {
  const out = execFileSync(process.execPath, [SCRIPT, '--self-test'], { encoding: 'utf8' });
  assert.match(out, /\[SELF-TEST PASSED\]/);
});
