// 동결 데이터 무결성: 공식 근거 50건(seed_facts.json)은 실험·평가의 기준이므로 1바이트도 바뀌면 안 된다.
// 새 시각 매핑은 seed 를 고치지 않고 fact_visual_map.json 으로만 덧붙인다(이 테스트가 그 약속을 지킨다).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED = path.join(root, 'server/src/main/resources/seed/seed_facts.json');
const FROZEN_SHA256 = '946a0c3eb34b8eec66fd297dbe6240323a01820a5ead7b79ab73f30cf290b926';

test('seed_facts.json SHA-256 이 동결 해시와 같다', () => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(SEED)).digest('hex');
  assert.equal(h, FROZEN_SHA256);
});

test('fact_visual_map.json 은 생활·안전 40개 근거를 1·2수준에 정확히 한 번씩 매핑하고, 프론트·서버 사본이 같다', () => {
  const facts = JSON.parse(fs.readFileSync(SEED, 'utf8'));
  const life = facts.map((f) => f.factId).filter((id) => /^(SAFE|LIFE)-/.test(id));
  assert.equal(life.length, 40);
  const front = fs.readFileSync(path.join(root, 'src/ui/picture/fact_visual_map.json'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server/src/main/resources/visual/fact_visual_map.json'), 'utf8');
  assert.equal(front, server, '프론트·서버 사본 불일치');
  const map = JSON.parse(front);
  assert.deepEqual(Object.keys(map.facts).sort(), [...life].sort());
  for (const [fid, e] of Object.entries(map.facts)) {
    assert.ok(e.picturableLevel === 1 || e.picturableLevel === 2, fid);
    if (e.picturableLevel === 1) {
      assert.equal(e.optionCards.length, 3, fid);
      assert.equal(e.optionCards.filter((o) => o.correct).length, 1, `${fid} 정답 카드는 정확히 1장`);
      assert.equal(e.optionCards[0].correct, true, `${fid} 첫 카드가 정답 슬롯`);
      for (const o of e.optionCards) assert.ok(map.cards[o.cardId], `${fid} → 없는 카드 ${o.cardId}`);
    } else {
      assert.ok(e.level2Reason && e.correctShortPhrase, fid);
    }
  }
});
