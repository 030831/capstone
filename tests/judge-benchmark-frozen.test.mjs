// M3 동결 심판 벤치마크(D_real/D_clean/D_mut) 무결성과 유료 API 비용 상한을 지킨다.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JB = path.join(root, 'experiments/judge-benchmark');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('동결 벤치마크 3종의 SHA-256이 MANIFEST와 같고 건수·결함 수가 사전 등록과 같다', () => {
  const man = JSON.parse(fs.readFileSync(path.join(JB, 'datasets/MANIFEST.json'), 'utf8'));
  for (const [name, info] of Object.entries(man.datasets)) {
    const body = fs.readFileSync(path.join(JB, 'datasets', name));
    assert.equal(sha(body), info.sha256, name);
    const rows = body.toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(rows.length, info.n, name);
    assert.equal(rows.filter((r) => r.label.defective).length, info.defective, name);
  }
  assert.deepEqual([man.datasets['D_real.jsonl'].n, man.datasets['D_clean.jsonl'].n, man.datasets['D_mut.jsonl'].n], [117, 120, 120]);
  assert.deepEqual(man.datasets['D_mut.jsonl'].byType, { AMBIGUOUS_SECOND_CORRECT: 60, POLARITY_FLIP: 60 });
});

test('D_mut 변이는 원본 D_clean 문항 하나에서 정확히 하나씩 만들어졌다', () => {
  const read = (n) => fs.readFileSync(path.join(JB, 'datasets', n), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const clean = new Map(read('D_clean.jsonl').map((x) => [x.id, x]));
  const mut = read('D_mut.jsonl');
  assert.equal(new Set(mut.map((m) => m.origin.baseId)).size, 120);
  for (const m of mut) {
    const b = clean.get(m.origin.baseId);
    if (m.mutation.type === 'POLARITY_FLIP') {
      assert.notEqual(m.answerIndex, b.answerIndex);
      assert.deepEqual(m.options, b.options);
    } else {
      assert.equal(m.answerIndex, b.answerIndex);
      assert.equal(m.options.filter((o, i) => o !== b.options[i]).length, 1);
      assert.notEqual(b.taskType, 'STEP_ORDER');
    }
  }
});

test('유료 API 누적 원장이 하드 캡 $2.20 이하이고, 벤치마크 폴더에 키 모양 문자열이 없다', () => {
  const ledgerPath = path.resolve(root, '../../logs/thursday-marathon/api_spend_ledger.json');
  if (fs.existsSync(ledgerPath)) {
    const l = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
    const sum = l.entries.reduce((s, e) => s + (e.costUsd || 0), 0);
    assert.ok(sum <= 2.2, `누적 ${sum}`);
    assert.ok(!JSON.stringify(l).includes('sk-ant-'));
  }
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(JB)) assert.ok(!fs.readFileSync(f, 'utf8').includes('sk-ant-a'), f);
});
