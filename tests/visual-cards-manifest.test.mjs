// ComfyUI 시각 카드 매니페스트 무결성: 게이트를 통과한 카드는 webp 가 실제로 있고 SHA-256 이 맞아야 하며,
// 통과하지 못한 카드는 그림 없이 fallback_svg 로 정직하게 기록돼야 한다. 프론트·서버 사본은 같아야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const front = path.join(root, 'src/ui/picture/visual_cards_manifest.json');
const server = path.join(root, 'server/src/main/resources/visual/visual_cards_manifest.json');
const manifest = JSON.parse(fs.readFileSync(front, 'utf8'));
const map = JSON.parse(fs.readFileSync(path.join(root, 'src/ui/picture/fact_visual_map.json'), 'utf8'));

test('매니페스트 프론트·서버 사본이 같다', () => {
  assert.equal(fs.readFileSync(front, 'utf8'), fs.readFileSync(server, 'utf8'));
});

test('gate_passed 카드는 webp 파일이 있고 SHA-256 이 일치한다', () => {
  const passed = Object.values(manifest.cards).filter((c) => c.status === 'gate_passed');
  assert.ok(passed.length > 0);
  for (const c of passed) {
    const file = path.join(root, 'public', c.image);
    assert.ok(fs.existsSync(file), `${c.cardId} 파일 없음`);
    const h = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    assert.equal(h, c.sha256, `${c.cardId} 해시 불일치`);
  }
});

test('fallback_svg 카드는 그림을 가리키지 않는다', () => {
  for (const c of Object.values(manifest.cards).filter((x) => x.status === 'fallback_svg')) {
    assert.equal(c.image, null, c.cardId);
  }
  for (const c of Object.values(manifest.cards)) {
    assert.ok(['gate_passed', 'fallback_svg'].includes(c.status), `${c.cardId} 상태 ${c.status}`);
  }
});

test('Tier-1 근거 16개는 상황·시범 삽화와 (1수준이면) 그림 보기 카드 3장이 모두 매니페스트에 기록돼 있다', () => {
  const tier1 = Object.entries(map.facts).filter(([, e]) => e.tier === 1);
  assert.equal(tier1.length, 16);
  for (const [fid, e] of tier1) {
    assert.ok(manifest.cards[e.sceneCardId], `${fid} 상황 삽화 기록 없음`);
    assert.ok(manifest.cards[e.modelingCardId], `${fid} 시범 삽화 기록 없음`);
    for (const o of e.optionCards || []) assert.ok(manifest.cards[o.cardId], `${fid} 카드 ${o.cardId} 기록 없음`);
  }
});

test('상황·시범 삽화는 잠긴 원본 앵커 해시를 참조한다', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'experiments/visual-pipeline/anchor.lock.json'), 'utf8'));
  for (const c of Object.values(manifest.cards)) {
    if (c.kind === 'scene' || c.kind === 'model') assert.equal(c.anchorSha256, lock.sha256, c.cardId);
  }
});

test('40개 생활·안전 근거 전수: 상황·시범 삽화와 (1수준이면) 그림 보기 카드가 모두 매니페스트에 기록돼 있다(M2)', () => {
  const facts = Object.entries(map.facts);
  assert.equal(facts.length, 40);
  for (const [fid, e] of facts) {
    for (const id of [e.sceneCardId, e.modelingCardId, ...(e.optionCards || []).map((o) => o.cardId)]) {
      const c = manifest.cards[id];
      assert.ok(c, `${fid} ${id} 기록 없음`);
      if (c.status === 'gate_passed') assert.equal(c.image, `/art/cards/${id}.webp`, id);
    }
  }
});

test('매니페스트 개수 요약이 실제 카드 상태와 일치한다', () => {
  const vals = Object.values(manifest.cards);
  assert.equal(manifest.counts.total, vals.length);
  assert.equal(manifest.counts.gatePassed, vals.filter((c) => c.status === 'gate_passed').length);
  assert.equal(manifest.counts.fallbackSvg, vals.filter((c) => c.status === 'fallback_svg').length);
});
