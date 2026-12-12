// 시각 수학 그림 레지스트리: 실제 파일·해시·크기·투명 배경, 없는 그림의 처리, 생성 큐 분리: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { ASSET_RECORDS, AUXILIARY_ASSETS, SAFETY_CARD_SOURCE } from '../src/domain/visual-math/asset-registry.data.js';
import {
  getAsset, resolveSrc, verifiedLibrary, queueFor, regenerationTickets, gatePasses, AssetMissingError,
  REQUIRED_GATES, TARGET_LONG_SIDE,
} from '../src/domain/visual-math/assetRegistry.js';
import { compile } from '../src/domain/visual-math/compiler.js';
import { SPEC } from '../src/domain/visual-math/spec.data.js';

const ROOT = new URL('../', import.meta.url);
const publicFile = (src) => new URL(`public${src}`, ROOT);
const GENERATED = SPEC.standards.filter((s) => s.generated).map((s) => s.code);

test('레지스트리의 모든 src 파일이 public/ 에 실존하고 sha256·width·height·hasAlpha 가 실측과 같다', async () => {
  assert.ok(ASSET_RECORDS.length >= 8);
  for (const rec of [...ASSET_RECORDS, ...AUXILIARY_ASSETS]) {
    const url = publicFile(rec.src);
    assert.ok(existsSync(url), `${rec.src} 파일 없음`);
    const buf = readFileSync(url);
    assert.equal(createHash('sha256').update(buf).digest('hex'), rec.sha256, `${rec.src} sha256`);
    const meta = await sharp(buf).metadata();
    assert.equal(meta.format, 'webp', rec.src);
    assert.equal(meta.width, rec.width, `${rec.src} width`);
    assert.equal(meta.height, rec.height, `${rec.src} height`);
    assert.equal(Boolean(meta.hasAlpha), rec.hasAlpha, `${rec.src} hasAlpha`);
  }
});

test('src 는 .webp 만, 도형 그림·글자 그림 경로는 없다', () => {
  for (const rec of [...ASSET_RECORDS, ...AUXILIARY_ASSETS]) {
    assert.match(rec.src, /^\/art\/[a-z0-9_/]+\.webp$/, rec.src);
    assert.doesNotMatch(rec.src, /\.svg|data:|emoji/i);
  }
  const source = readFileSync(new URL('src/domain/visual-math/assetRegistry.js', ROOT), 'utf8');
  assert.doesNotMatch(source, /\.svg['"`]|data:image|\p{Extended_Pictographic}/u, '대체 SVG·이모지 반환 코드 없음');
});

test('레코드 모양: objects.json id, 상태 2종, maxCssPx = floor(긴 변 / 2), verified 는 게이트 6개 실통과', () => {
  const ids = new Set(SPEC.objects.map((o) => o.id));
  for (const rec of ASSET_RECORDS) {
    assert.ok(ids.has(rec.objectId), rec.objectId);
    assert.ok(['verified', 'legacy_lowres'].includes(rec.status), rec.status);
    assert.equal(rec.maxCssPx, Math.floor(Math.max(rec.width, rec.height) / 2));
    if (rec.status === 'verified') {
      assert.ok(gatePasses(rec), `${rec.objectId} verified 인데 게이트 미통과`);
      assert.ok(Math.max(rec.width, rec.height) >= TARGET_LONG_SIDE);
    } else {
      assert.equal(rec.gate, null);
    }
  }
});

test('오늘 등록: objects.json 의 art 8종(사물 can → juice.webp)이 legacy_lowres, 긴 변 160~260', () => {
  const art = SPEC.objects.filter((o) => o.art);
  assert.deepEqual(ASSET_RECORDS.map((r) => r.objectId), art.map((o) => o.id));
  assert.equal(getAsset('can').src, '/art/juice.webp');
  for (const rec of ASSET_RECORDS) {
    const long = Math.max(rec.width, rec.height);
    assert.equal(rec.status, 'legacy_lowres');
    assert.ok(long >= 160 && long <= 260, `${rec.objectId} ${long}`);
    assert.equal(rec.hasAlpha, true);
  }
});

test("getAsset·resolveSrc: 없는 사물은 null / AssetMissingError, 대체 그림을 돌려주지 않는다", () => {
  assert.equal(getAsset('puppy'), null);
  assert.throws(() => resolveSrc('puppy'), (e) => e instanceof AssetMissingError && e instanceof Error && e.objectId === 'puppy');
  assert.throws(() => resolveSrc('no-such-thing'), AssetMissingError);
  assert.equal(resolveSrc('tangerine'), '/art/tangerine.webp');
});

test('verifiedLibrary: 기본은 legacy 포함 8종(objects 순서), allowLegacy:false 면 verified 만', () => {
  assert.deepEqual(verifiedLibrary(), ['tangerine', 'donut', 'kimbap', 'can', 'cupnoodle', 'pencil', 'chair', 'ball']);
  assert.deepEqual(verifiedLibrary({ allowLegacy: true }), verifiedLibrary());
  assert.deepEqual(verifiedLibrary({ allowLegacy: false }), ASSET_RECORDS.filter((r) => r.status === 'verified').map((r) => r.objectId));
});

test('verifiedLibrary() 사물만으로 33셀 전부 컴파일된다(셀마다 씨앗 3개)', () => {
  let cells = 0;
  for (const standard of GENERATED) for (const level of [1, 2, 3]) {
    for (const seed of [1, 2, 3]) {
      const out = compile({ standard, level, seed, favorites: [] });
      assert.equal(out.report.passed, true);
      assert.deepEqual(out.dsl.library, verifiedLibrary());
      for (const p of out.dsl.problems) assert.ok(verifiedLibrary().includes(p.mainObj));
    }
    cells++;
  }
  assert.equal(cells, 33);
});

test('queueFor: 등록되지 않은 id 만, P0(counter_chip)·P1(시연 관심 사물)·P2 순서', () => {
  const q = queueFor(['tangerine', 'puppy', 'acorn', 'counter_chip', 'puppy', 'no-such-thing']);
  assert.deepEqual(q.map((t) => [t.objectId, t.priority]), [['counter_chip', 'P0'], ['puppy', 'P1'], ['acorn', 'P2']]);
  for (const t of q) {
    assert.equal(t.targetLongSide, 512);
    assert.deepEqual(t.requiredGates, [...REQUIRED_GATES]);
    assert.ok(t.en.length > 0);
  }
  assert.equal(q.find((t) => t.objectId === 'puppy').en, SPEC.objects.find((o) => o.id === 'puppy').en);
});

test('asset-queue.json: P0 9건(legacy 8종 + counter_chip) + 나머지 92건 = regenerationTickets + queueFor(미등록)', () => {
  const file = JSON.parse(readFileSync(new URL('src/domain/visual-math/asset-queue.json', ROOT), 'utf8'));
  const unregistered = SPEC.objects.map((o) => o.id).filter((id) => !getAsset(id));
  assert.equal(unregistered.length, 92);
  assert.deepStrictEqual(file.tickets, [...regenerationTickets(), ...queueFor(unregistered)]);
  assert.equal(file.counts.P0, 9);
  assert.equal(file.counts.total, 101);
  assert.deepEqual(file.tickets.filter((t) => t.priority === 'P0').map((t) => t.objectId), [...verifiedLibrary(), 'counter_chip']);
});

test('보조 그림(묶음·배경·마스코트)은 사물 레지스트리와 섞이지 않고, 안전 카드는 기존 매니페스트를 참조만 한다', () => {
  const kinds = new Set(AUXILIARY_ASSETS.map((a) => a.kind));
  for (const k of kinds) assert.ok(['bundle', 'backdrop', 'mascot'].includes(k), k);
  assert.equal(AUXILIARY_ASSETS.filter((a) => a.kind === 'bundle').length, 11);
  const objectSrc = new Set(ASSET_RECORDS.map((r) => r.src));
  for (const a of AUXILIARY_ASSETS) assert.ok(!objectSrc.has(a.src));
  assert.equal(SAFETY_CARD_SOURCE.domain, 'safety');
  assert.ok(existsSync(new URL(SAFETY_CARD_SOURCE.manifest, ROOT)));
});
