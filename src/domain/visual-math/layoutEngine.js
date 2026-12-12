// 공간 배치 엔진(설계서 4-2절). DSL 의 장면·보기를 화면 좌표로 바꾸고 배치 불변식 L1~L5 를 검사한다.
// 기본 좌표 계산은 잠긴 참고 구현을 바이트 동일로 복사한 sceneLayout.js 의 fitCell·place·frameGeometry·placeDots 를 쓴다.
// UI 는 여기서 나온 rect 만 옮겨 그린다(수·정답·좌표를 다시 계산하지 않는다).
// 순수 ESM — node:*, react, fetch 를 쓰지 않는다.
import { fitCell, place, frameGeometry, placeDots } from './sceneLayout.js';
import { defaultRegistry } from './assetRegistry.js';

/** @typedef {{x:number,y:number,w:number,h:number}} Rect */

export const DEFAULT_VIEWPORT = Object.freeze({ w: 1024, h: 768, dpr: 2 });
export const SUPPORTED_VIEWPORTS = Object.freeze([
  Object.freeze({ w: 1024, h: 768, dpr: 2 }),
  Object.freeze({ w: 1280, h: 800, dpr: 2 }),
]);
const SIDE_MARGIN = 48;      // 화면 좌우 여백(CSS px)
const BASE_H = 768;          // 장면 312 · 보기 216 은 768 높이 기준
const SCENE_H = 312;
const OPTIONS_H = 216;
const STACK_GAP = 16;        // 장면과 보기 줄 사이
const GROUP_PAD = 16;        // 장면 안 모음 구역의 여백
const OPTION_GAP = 24;       // 보기 카드 사이(L5: 8 이상)
const OPTION_PAD = 12;       // 보기 카드 안 여백
export const MIN_OPTION_PX = 96;  // L5
export const MIN_OPTION_GAP = 8;  // L5
const EPS = 1e-6;

/** 화면 크기에서 장면 상자·보기 상자를 정한다. 1024×768 → 장면 928×312, 보기 928×216. */
export function stageFor(viewport = DEFAULT_VIEWPORT) {
  const w = viewport.w - SIDE_MARGIN * 2;
  const sceneH = Math.round((viewport.h * SCENE_H) / BASE_H);
  const optionsH = Math.round((viewport.h * OPTIONS_H) / BASE_H);
  return { w, h: sceneH + STACK_GAP + optionsH, sceneH, optionsH };
}

const MODEL_OF_FORM = { count: 'frame', make10: 'frame', match: 'frame', split: 'split_join', join: 'split_join', compare: 'compare', exist: 'tray', same: 'card' };
const trayLayout = (n) => (n <= 3 ? 'row_narrow' : 'grid3');
const inset = (r, p) => ({ x: r.x + p, y: r.y + p, w: r.w - 2 * p, h: r.h - 2 * p });

/** 장면의 모음 구역(장면 상자 기준 좌표) */
function sceneRegions(scene, box) {
  const W = box.w; const H = box.h;
  const half = (W - GROUP_PAD * 3) / 2;
  if (scene.layout === 'split') {
    const rowH = (H - GROUP_PAD * 3) / 2;
    return {
      whole: { x: GROUP_PAD, y: GROUP_PAD, w: W - GROUP_PAD * 2, h: rowH },
      part: { x: GROUP_PAD, y: GROUP_PAD * 2 + rowH, w: half, h: rowH },
      blank: { x: GROUP_PAD * 2 + half, y: GROUP_PAD * 2 + rowH, w: half, h: rowH },
    };
  }
  if (scene.layout === 'pair') {
    return {
      left: { x: GROUP_PAD, y: GROUP_PAD, w: half, h: H - GROUP_PAD * 2 },
      right: { x: GROUP_PAD * 2 + half, y: GROUP_PAD, w: half, h: H - GROUP_PAD * 2 },
    };
  }
  return null;
}

function assetInfo(registry, obj) {
  const rec = registry.getAsset(obj);
  if (!rec) return { src: null, status: 'unregistered', longSide: null, width: null, height: null };
  return { src: rec.src, status: rec.status, longSide: Math.max(rec.width, rec.height), width: rec.width, height: rec.height };
}

/** 칸(정사각형) 안에 그림 비율대로 맞춘 사각형 */
function fitImage(cellRect, info) {
  if (!info.longSide) return { ...cellRect };
  const s = cellRect.w / info.longSide;
  const w = info.width * s; const h = info.height * s;
  return { x: cellRect.x + (cellRect.w - w) / 2, y: cellRect.y + (cellRect.h - h) / 2, w, h };
}

/** verified 그림은 DPR 에서 확대 없이 그릴 수 있는 크기까지만(L4) */
function capCell(cell, objs, registry, dpr) {
  let c = cell;
  for (const obj of objs) {
    const info = assetInfo(registry, obj);
    if (info.status === 'verified') c = Math.min(c, info.longSide / dpr);
  }
  return c;
}

function placeObjects(layout, n, rect, cell, seed, obj, registry, dpr) {
  const info = assetInfo(registry, obj);
  return place(layout, n, { w: rect.w, h: rect.h }, cell, seed ?? 1).map(({ x, y }) => {
    const cellRect = { x: rect.x + x, y: rect.y + y, w: cell, h: cell };
    return {
      obj,
      src: info.src,
      rect: fitImage(cellRect, info),
      renderScale: info.longSide ? (cell * dpr) / info.longSide : null,
      assetStatus: info.status,
    };
  });
}

function layoutProblem(p, viewport, registry) {
  const dpr = viewport.dpr ?? 2;
  const stage = stageFor(viewport);
  const hasScene = p.scene !== null;
  const sceneRect = { x: 0, y: 0, w: stage.w, h: stage.sceneH };
  const optionsRect = hasScene ? { x: 0, y: stage.sceneH + STACK_GAP, w: stage.w, h: stage.optionsH } : { x: 0, y: 0, w: stage.w, h: stage.h };

  // ----- 장면 -----
  const groups = [];
  if (hasScene) {
    const regions = sceneRegions(p.scene, sceneRect);
    const specs = p.scene.groups.map((g) => {
      const rect = regions ? regions[g.role] : inset(sceneRect, GROUP_PAD);
      return { g, rect };
    });
    const drawn = specs.filter(({ g }) => g.role !== 'blank');
    let cell = Math.min(...drawn.map(({ g, rect }) => fitCell(g.layout, g.n, rect)));
    cell = capCell(cell, drawn.map(({ g }) => g.obj), registry, dpr);
    for (const { g, rect } of specs) {
      if (g.role === 'blank') { groups.push({ role: 'blank', layout: 'blank', rect, cell: null, frame: null, objects: [] }); continue; }
      const fg = frameGeometry(g.layout, rect, cell);
      groups.push({
        role: g.role,
        layout: g.layout,
        rect,
        cell,
        frame: fg ? { x: rect.x + fg.x, y: rect.y + fg.y, slot: fg.slot, cols: fg.cols, rows: fg.rows } : null,
        objects: placeObjects(g.layout, g.n, rect, cell, g.seed, g.obj, registry, dpr),
      });
    }
  }

  // ----- 보기 -----
  const k = p.options.length;
  const cardW = (optionsRect.w - OPTION_GAP * (k - 1)) / k;
  const cards = p.options.map((o, i) => {
    const rect = { x: optionsRect.x + i * (cardW + OPTION_GAP), y: optionsRect.y, w: cardW, h: optionsRect.h };
    const innerRect = inset(rect, OPTION_PAD);
    let layout = null; let n = 0;
    if (o.kind === 'group') { layout = o.layout; n = o.n; }
    else if (o.kind === 'object') { layout = 'single'; n = 1; }
    else if (o.kind === 'tray') { layout = o.n > 0 ? trayLayout(o.n) : null; n = o.n; }
    return { o, rect, innerRect, layout, n };
  });
  const withObjects = cards.filter((c) => c.layout && c.n > 0);
  let optionCell = withObjects.length ? Math.min(...withObjects.map((c) => fitCell(c.layout, c.n, c.innerRect))) : null;
  if (optionCell !== null) optionCell = capCell(optionCell, withObjects.map((c) => c.o.obj), registry, dpr);
  const options = cards.map((c) => {
    const base = { kind: c.o.kind, rect: c.rect, cell: c.layout && c.n > 0 ? optionCell : null, layout: c.layout, objects: [], dots: null, numeral: null };
    if (c.o.kind === 'dots') base.dots = placeDots(c.o.n, { w: c.innerRect.w, h: c.innerRect.h }).map((d) => ({ cx: c.innerRect.x + d.cx, cy: c.innerRect.y + d.cy, r: d.r }));
    else if (c.o.kind === 'numeral') base.numeral = c.o.n;
    else if (c.layout && c.n > 0) base.objects = placeObjects(c.layout, c.n, c.innerRect, optionCell, c.o.seed, c.o.obj, registry, dpr);
    return base;
  });

  return {
    model: MODEL_OF_FORM[p.form] ?? 'card',
    sceneBox: { w: sceneRect.w, h: sceneRect.h },
    stage: { w: stage.w, h: stage.h },
    sceneRect: hasScene ? sceneRect : null,
    optionsRect,
    equation: p.scene?.equation ?? null,
    groups,
    options,
  };
}

// ----- 불변식 -----
const inside = (a, b) => a.x >= b.x - EPS && a.y >= b.y - EPS && a.x + a.w <= b.x + b.w + EPS && a.y + a.h <= b.y + b.h + EPS;
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS;

/** 문제 하나의 L1~L5 위반 */
export function checkLayout(pl, where) {
  const out = [];
  const add = (rule, msg) => out.push({ rule, where, msg });
  const all = [...pl.groups.flatMap((g) => g.objects), ...pl.options.flatMap((o) => o.objects)];
  // L1 겹침
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (overlaps(all[i].rect, all[j].rect)) add('L1', `사물 ${i + 1}과 ${j + 1}이 겹침`);
  }
  // L2 구역 안
  if (pl.sceneRect) {
    if (pl.sceneBox.w !== pl.sceneRect.w || pl.sceneBox.h !== pl.sceneRect.h) add('L2', '장면 상자 크기가 장면 구역과 다름');
    for (const g of pl.groups) {
      if (!inside(g.rect, pl.sceneRect)) add('L2', `모음 ${g.role} 구역이 장면 상자 밖으로 나감`);
      for (const o of g.objects) if (!inside(o.rect, g.rect)) add('L2', `모음 ${g.role}의 사물이 구역 밖으로 나감`);
    }
  }
  const stageRect = { x: 0, y: 0, w: pl.stage.w, h: pl.stage.h };
  if (!inside(pl.optionsRect, stageRect)) add('L2', '보기 상자가 무대 밖으로 나감');
  pl.options.forEach((o, i) => {
    if (!inside(o.rect, pl.optionsRect)) add('L2', `보기 ${i + 1}이 보기 상자 밖으로 나감`);
    for (const ob of o.objects) if (!inside(ob.rect, o.rect)) add('L2', `보기 ${i + 1}의 사물이 보기 칸 밖으로 나감`);
  });
  // L3 같은 칸 크기
  const sceneCells = new Set(pl.groups.filter((g) => g.objects.length).map((g) => g.cell));
  if (sceneCells.size > 1) add('L3', `장면 안 칸 크기가 ${sceneCells.size}가지`);
  const optCells = new Set(pl.options.filter((o) => o.objects.length).map((o) => o.cell));
  if (optCells.size > 1) add('L3', `보기 칸 크기가 ${optCells.size}가지`);
  for (const g of [...pl.groups, ...pl.options]) for (const ob of g.objects) {
    if (ob.rect.w > g.cell + EPS || ob.rect.h > g.cell + EPS) add('L3', '그림이 칸보다 큼');
  }
  // L4 확대 배율
  for (const ob of all) {
    if (ob.assetStatus === 'verified' && !(ob.renderScale <= 1 + EPS)) add('L4', `verified 그림 ${ob.obj} 확대 배율 ${ob.renderScale.toFixed(3)} > 1`);
  }
  // L5 보기 크기·간격
  pl.options.forEach((o, i) => {
    if (Math.min(o.rect.w, o.rect.h) < MIN_OPTION_PX - EPS) add('L5', `보기 ${i + 1}의 한 변 ${Math.min(o.rect.w, o.rect.h).toFixed(1)} < ${MIN_OPTION_PX}`);
    if (i > 0) {
      const prev = pl.options[i - 1].rect;
      const gap = o.rect.x - (prev.x + prev.w);
      if (gap < MIN_OPTION_GAP - EPS) add('L5', `보기 ${i}와 ${i + 1} 사이 ${gap.toFixed(1)} < ${MIN_OPTION_GAP}`);
    }
  });
  return out;
}

/**
 * @param {import('./compiler.js').VisualProblemSetDSL} dsl
 * @param {{w:number,h:number,dpr:number}} [viewport]
 * @param {{getAsset:(id:string)=>object|null}} [registry]
 * @returns {{layout:object[], layoutViolations:Array<{rule:string,where:string,msg:string}>, renderScaleLog:Array<{problem:number,obj:string,status:string,renderScale:number}>}}
 */
export function layoutSet(dsl, viewport = DEFAULT_VIEWPORT, registry = defaultRegistry) {
  const vp = { ...DEFAULT_VIEWPORT, ...(viewport ?? {}) };
  const layout = dsl.problems.map((p) => layoutProblem(p, vp, registry ?? defaultRegistry));
  const layoutViolations = layout.flatMap((pl, i) => checkLayout(pl, `문제 ${i + 1}`));
  // L4: legacy_lowres 는 확대 배율을 기록만 한다(문제마다 사물별 최댓값)
  const renderScaleLog = [];
  layout.forEach((pl, i) => {
    const max = new Map();
    for (const ob of [...pl.groups.flatMap((g) => g.objects), ...pl.options.flatMap((o) => o.objects)]) {
      if (ob.assetStatus !== 'legacy_lowres') continue;
      max.set(ob.obj, Math.max(max.get(ob.obj) ?? 0, ob.renderScale));
    }
    for (const [obj, renderScale] of max) renderScaleLog.push({ problem: i, obj, status: 'legacy_lowres', renderScale: Math.round(renderScale * 1000) / 1000 });
  });
  return { layout, layoutViolations, renderScaleLog };
}
