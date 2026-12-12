// 공간 배치 엔진: 1,650세트 전 문제에서 L1~L5 위반 0(1024×768, 1280×800), 그려지는 그림 수 = n, verified 확대 배율 ≤ 1: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutSet, checkLayout, stageFor, SUPPORTED_VIEWPORTS } from '../src/domain/visual-math/layoutEngine.js';
import { compile } from '../src/domain/visual-math/compiler.js';
import { getAsset } from '../src/domain/visual-math/assetRegistry.js';
import { registryRequests } from '../scripts/visual-math/emit-sets.mjs';

const REGISTRY = registryRequests().map((r) => compile(r).dsl);
const clone = (x) => structuredClone(x);
const MODEL = { count: 'frame', make10: 'frame', match: 'frame', split: 'split_join', join: 'split_join', compare: 'compare', exist: 'tray', same: 'card' };

/** 게이트를 통과한 512px 그림으로 바꾼 뒤를 흉내 내는 레지스트리(L4 의 구조적 상한을 확인) */
const verifiedRegistry = {
  getAsset: (id) => {
    const real = getAsset(id);
    if (!real) return null;
    const portrait = real.height >= real.width;
    return { ...real, src: `/art/vm/${id}.webp`, width: portrait ? 384 : 512, height: portrait ? 512 : 384, status: 'verified' };
  },
};

function drawnCountsMatch(p, pl) {
  if (p.scene) {
    p.scene.groups.forEach((g, i) => {
      const lg = pl.groups[i];
      assert.equal(lg.role, g.role);
      if (g.role === 'blank') assert.equal(lg.objects.length, 0);
      else {
        assert.equal(lg.objects.length, g.n, `장면 ${g.role} 그림 수`);
        for (const o of lg.objects) assert.equal(o.obj, g.obj);
      }
    });
  } else assert.equal(pl.groups.length, 0);
  p.options.forEach((o, i) => {
    const lo = pl.options[i];
    if (o.kind === 'dots') { assert.equal(lo.dots.length, o.n); assert.equal(lo.objects.length, 0); }
    else if (o.kind === 'numeral') { assert.equal(lo.numeral, o.n); assert.equal(lo.objects.length, 0); }
    else if (o.kind === 'object') assert.equal(lo.objects.length, 1);
    else assert.equal(lo.objects.length, o.n, `보기 ${i + 1} 그림 수`);
  });
}

test('무대 크기: 1024×768 → 장면 928×312 · 보기 928×216, 1280×800 → 장면 1184×325', () => {
  assert.deepEqual(stageFor({ w: 1024, h: 768, dpr: 2 }), { w: 928, h: 544, sceneH: 312, optionsH: 216 });
  assert.equal(stageFor({ w: 1280, h: 800, dpr: 2 }).sceneH, 325);
  assert.equal(stageFor({ w: 1280, h: 800, dpr: 2 }).w, 1184);
});

for (const vp of SUPPORTED_VIEWPORTS) {
  test(`1,650세트 × ${vp.w}×${vp.h}: L1~L5 위반 0, 그려지는 그림 수 = DSL 의 n, 모형 매핑`, () => {
    assert.equal(REGISTRY.length, 1650);
    let problems = 0;
    for (const dsl of REGISTRY) {
      const { layout, layoutViolations } = layoutSet(dsl, vp);
      assert.deepEqual(layoutViolations, [], `${dsl.standard} ${dsl.level} 씨앗 ${dsl.seed}`);
      assert.equal(layout.length, 8);
      dsl.problems.forEach((p, i) => {
        const pl = layout[i];
        assert.equal(pl.model, MODEL[p.form]);
        drawnCountsMatch(p, pl);
        for (const g of pl.groups) if (['frame5', 'frame10'].includes(g.layout)) assert.ok(g.frame && g.frame.slot > 0);
        for (const ob of [...pl.groups.flatMap((g) => g.objects), ...pl.options.flatMap((o) => o.objects)]) assert.match(ob.src, /^\/art\/.+\.webp$/);
        problems++;
      });
    }
    assert.equal(problems, 13200);
  });
}

test('verified 그림(긴 변 512)으로 바꾸면 모든 사물의 renderScale ≤ 1.0 이고 위반 0', () => {
  for (const vp of SUPPORTED_VIEWPORTS) for (const dsl of REGISTRY.filter((_, i) => i % 5 === 0)) {
    const { layout, layoutViolations } = layoutSet(dsl, vp, verifiedRegistry);
    assert.deepEqual(layoutViolations, []);
    for (const pl of layout) for (const ob of [...pl.groups.flatMap((g) => g.objects), ...pl.options.flatMap((o) => o.objects)]) {
      assert.equal(ob.assetStatus, 'verified');
      assert.ok(ob.renderScale <= 1 + 1e-9, `${ob.obj} ${ob.renderScale}`);
    }
  }
});

test('legacy_lowres 그림의 확대 배율은 위반이 아니라 기록으로 남는다', () => {
  const { renderScaleLog, layoutViolations } = layoutSet(REGISTRY[0]);
  assert.deepEqual(layoutViolations, []);
  assert.ok(renderScaleLog.length > 0);
  for (const r of renderScaleLog) { assert.equal(r.status, 'legacy_lowres'); assert.ok(r.renderScale > 0); }
});

test('같은 장면·같은 보기 줄은 칸 크기가 하나(L3), 보기는 96px 이상·간격 8px 이상(L5)', () => {
  for (const dsl of REGISTRY.filter((_, i) => i % 11 === 0)) {
    for (const pl of layoutSet(dsl).layout) {
      assert.ok(new Set(pl.groups.filter((g) => g.objects.length).map((g) => g.cell)).size <= 1);
      assert.ok(new Set(pl.options.filter((o) => o.objects.length).map((o) => o.cell)).size <= 1);
      for (const o of pl.options) assert.ok(Math.min(o.rect.w, o.rect.h) >= 96);
    }
  }
});

test('검사기가 헛돌지 않는다: 겹침·구역 밖·칸 크기·확대·보기 크기를 일부러 깨면 L1~L5 가 각각 나온다', () => {
  const dsl = REGISTRY.find((s) => s.standard === '[4수학01-01]' && s.level === 1);
  const base = layoutSet(dsl).layout[0];
  const rules = (pl) => checkLayout(pl, '문제 1').map((v) => v.rule);
  let pl = clone(base); pl.groups[0].objects[1].rect = { ...pl.groups[0].objects[0].rect };
  assert.ok(rules(pl).includes('L1'));
  pl = clone(base); pl.groups[0].objects[0].rect.x = -50;
  assert.ok(rules(pl).includes('L2'));
  pl = clone(base); pl.groups[0].cell = pl.groups[0].cell / 2;
  assert.ok(rules(pl).includes('L3'));
  pl = clone(base); pl.groups[0].objects[0].assetStatus = 'verified'; pl.groups[0].objects[0].renderScale = 1.5;
  assert.ok(rules(pl).includes('L4'));
  pl = clone(base); pl.options[0].rect.w = 90;
  assert.ok(rules(pl).includes('L5'));
  pl = clone(base); pl.options[1].rect.x = pl.options[0].rect.x + pl.options[0].rect.w + 2;
  assert.ok(rules(pl).includes('L5'));
});

test('같은 DSL·화면이면 같은 좌표(결정론)', () => {
  assert.deepStrictEqual(layoutSet(REGISTRY[7], SUPPORTED_VIEWPORTS[1]), layoutSet(REGISTRY[7], SUPPORTED_VIEWPORTS[1]));
});
