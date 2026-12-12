// 안전 문항에 수학 소품(빈 나무 식탁·의자·귤·상자)이 렌더링되는 경로를 영구 봉쇄했는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCKED_MATH_PROPS_IN_SAFETY, resolveSafetyTagForFact } from '../src/ui/picture/safetyTagCatalog.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('안전 문항의 수학 소품 태그는 주제별 안전 장면으로 바뀐다', () => {
  for (const tag of ['table_wood', 'chair', 'tangerine', 'box_long', 'box_square']) {
    const e = resolveSafetyTagForFact(tag, 'SAFE-QUAKE-01');
    assert.equal(e.key, 'safety_quake_desk', tag);
    assert.equal(e.blockedFrom, tag);
  }
  assert.equal(resolveSafetyTagForFact('table_wood', 'SAFE-CHOKE-01').key, 'safety_choke_119');
  assert.equal(resolveSafetyTagForFact('chair', 'SAFE-FIRE-01').key, 'safety_fire_exit');
});

test('수학 문항과 안전 문항의 허용 태그는 그대로 둔다', () => {
  assert.equal(resolveSafetyTagForFact('table_wood', 'CURR-2MATH01-07').key, 'table_wood');
  assert.equal(resolveSafetyTagForFact('kimbap', 'LIFE-FOOD-01').key, 'kimbap');
  assert.equal(resolveSafetyTagForFact('safety_fire_towel', 'SAFE-FIRE-01').key, 'safety_fire_towel');
});

test('프론트 차단 목록과 fact_visual_map.json 의 차단 목록이 같다', () => {
  const map = JSON.parse(fs.readFileSync(path.join(root, 'src/ui/picture/fact_visual_map.json'), 'utf8'));
  assert.deepEqual([...map.blockedMathPropsInSafety].sort(), [...BLOCKED_MATH_PROPS_IN_SAFETY].sort());
});
