// 생활·안전 장면 33종을 PNG로 그려 눈으로 확인하는 스크립트(빌드 산출물에 들어가지 않음).
// 사용: node scripts/render-safety-scenes.mjs [태그 일부 문자열 ...]
//  - test-results/safety-scenes/NN-태그.png : 실제 학생 무대와 같은 크기(720×280)의 SafetyPicture 1장씩
//  - test-results/safety-scenes/_grid.png   : 33종 격자(장면만, 한 칸 360×205)
//  - test-results/safety-scenes/_small.png  : 작게 줄인 격자(칸 180×103, 작은 크기에서 형태가 읽히는지 확인)
// 서버를 띄우지 않고 vite 의 ssrLoadModule 로 컴포넌트를 HTML로 만든 뒤 Playwright(chromium)로 캡처한다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'test-results', process.env.STAGE ? `safety-scenes-${process.env.STAGE}` : 'safety-scenes');
fs.mkdirSync(outDir, { recursive: true });
const filters = process.argv.slice(2);
// 무대 크기를 바꿔 보려면 STAGE=976x300 node scripts/render-safety-scenes.mjs (기본 720x280)
const [stageW, stageH] = (process.env.STAGE || '720x280').split('x').map(Number);

const vite = await createServer({
  root,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true },
});

try {
  const Picture = (await vite.ssrLoadModule('/src/ui/picture/SafetyPicture.jsx')).default;
  const Scene = (await vite.ssrLoadModule('/src/ui/picture/SafetySceneIllustration.jsx')).default;
  const { SAFETY_TAG_CATALOG } = await vite.ssrLoadModule('/src/ui/picture/safetyTagCatalog.js');

  const tags = Object.entries(SAFETY_TAG_CATALOG)
    .filter(([, v]) => v.kind === 'icon')
    .map(([k, v]) => ({ tag: k, label: v.label }))
    .filter(({ tag }) => !filters.length || filters.some((f) => tag.includes(f)));

  // 장면 태그 → 대표 근거 문항 번호(칩에 주제 이름이 맞게 나오도록)
  const FACT_BY_PART = {
    fire: 'SAFE-FIRE-01', elec: 'SAFE-ELEC-01', gas: 'SAFE-GAS-01', quake: 'SAFE-QUAKE-01', burn: 'SAFE-BURN-01',
    choke: 'SAFE-CHOKE-01', traffic: 'SAFE-TRAFFIC-01', med: 'SAFE-MED-01', chem: 'SAFE-CHEM-01', bleed: 'SAFE-BLEED-01',
    heat: 'SAFE-HEAT-01', elev: 'SAFE-ELEV-01', escalator: 'SAFE-ELEV-02', flood: 'SAFE-FLOOD-01', typhoon: 'SAFE-FLOOD-02',
    water: 'SAFE-WATER-01', cold: 'SAFE-COLD-01', missing: 'SAFE-STRANGER-01', stranger: 'SAFE-STRANGER-02',
    kitchen: 'SAFE-KITCHEN-01', hand: 'LIFE-WASH-01',
  };
  const factOf = (tag) => FACT_BY_PART[tag.replace(/^(safety|life)_/, '').split('_')[0]] || 'SAFE-X';

  const css = ['src/ui/tokens.css', 'src/ui/picture/SafetyPicture.css']
    .map((f) => fs.readFileSync(path.join(root, f), 'utf8'))
    .join('\n');
  const fontUrl = (f) => pathToFileURL(path.join(root, 'public/fonts', f)).href;
  const page_css = `
    @font-face{font-family:'NanumSquareRound';src:url('${fontUrl('NanumSquareRoundB.woff2')}') format('woff2');font-weight:700}
    @font-face{font-family:'NanumSquareRound';src:url('${fontUrl('NanumSquareRoundEB.woff2')}') format('woff2');font-weight:800}
    ${css}
    html,body{margin:0;background:#fafaf7;font-family:'NanumSquareRound',system-ui,sans-serif;font-weight:700;word-break:keep-all}
    .st-stage{width:${stageW}px;height:${stageH}px;background:#fff;border:2px solid #dce1da;border-radius:14px;display:flex;align-items:center;justify-content:center;overflow:hidden;box-sizing:border-box}
    .grid{display:grid;gap:14px;padding:14px;width:max-content}
    .cell{font-size:13px;color:#1d2b24}
    .cell .nm{margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .cell svg{display:block;width:var(--w);height:auto;aspect-ratio:360/205;max-height:none}
  `;
  const doc = (body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${page_css}</style></head><body>${body}</body></html>`;
  const h = (el) => renderToStaticMarkup(el);
  const e = React.createElement;

  const browser = await chromium.launch({ channel: 'chromium', args: ['--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: stageW + 40, height: stageH + 40 }, deviceScaleFactor: 1 });

  let n = 0;
  for (const { tag } of tags) {
    n += 1;
    const html = doc(
      `<div class="st-stage is-safety" id="s">${h(e(Picture, { imageTag: tag, factId: factOf(tag), role: 'X' }))}</div>`,
    );
    const file = path.join(outDir, `_tmp.html`);
    fs.writeFileSync(file, html);
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => document.fonts.ready);
    const idx = Object.keys(SAFETY_TAG_CATALOG).filter((k) => SAFETY_TAG_CATALOG[k].kind === 'icon').indexOf(tag) + 1;
    await page.locator('#s').screenshot({ path: path.join(outDir, `${String(idx).padStart(2, '0')}-${tag}.png`) });
  }

  for (const [name, w, cols] of [['_grid', 360, 4], ['_small', 180, 6]]) {
    const cells = tags
      .map(
        ({ tag, label }) =>
          `<div class="cell" style="--w:${w}px">${h(e(Scene, { tag }))}<div class="nm" style="width:${w}px">${tag.replace('safety_', '')} ${w > 200 ? label : ''}</div></div>`,
      )
      .join('');
    const gp = await browser.newPage({ viewport: { width: cols * (w + 14) + 14, height: 400 }, deviceScaleFactor: 1 });
    fs.writeFileSync(path.join(outDir, '_tmp.html'), doc(`<div class="grid" id="g" style="grid-template-columns:repeat(${cols},${w}px)">${cells}</div>`));
    await gp.goto(pathToFileURL(path.join(outDir, '_tmp.html')).href);
    await gp.evaluate(() => document.fonts.ready);
    await gp.locator('#g').screenshot({ path: path.join(outDir, `${name}.png`) });
    await gp.close();
  }
  fs.rmSync(path.join(outDir, '_tmp.html'), { force: true });
  await browser.close();
  console.log(`장면 ${tags.length}종 → ${outDir}`);
} finally {
  await vite.close();
}
