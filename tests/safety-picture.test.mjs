// SafetyPicture: 근거 기준 코드 숨김(showSourceCode)과 안전 아이콘 33종 장면 렌더링 검증.
// JSX 는 node 가 바로 읽지 못하므로 vite(이미 설치된 개발 도구)로 서버 렌더용 묶음을 만들어 불러온다.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SAFETY_TAG_CATALOG, sourceCodeLabel } from '../src/ui/picture/safetyTagCatalog.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let SafetyPicture;
let SAFETY_SCENE_KEYS;

before(async () => {
  const outDir = path.join(root, 'node_modules', '.cache', 'safety-picture-test');
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, entry] of [
    ['picture', 'src/ui/picture/SafetyPicture.jsx'],
    ['scene', 'src/ui/picture/SafetySceneIllustration.jsx'],
  ]) {
    const result = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [react()],
      build: {
        ssr: path.join(root, entry),
        write: false,
        rollupOptions: { output: { format: 'es' } },
      },
    });
    const out = Array.isArray(result) ? result[0] : result;
    const chunk = out.output.find((o) => o.type === 'chunk' && o.isEntry);
    fs.writeFileSync(path.join(outDir, `${name}.mjs`), chunk.code);
  }
  SafetyPicture = (await import(pathToFileURL(path.join(outDir, 'picture.mjs')).href)).default;
  SAFETY_SCENE_KEYS = (await import(pathToFileURL(path.join(outDir, 'scene.mjs')).href)).SAFETY_SCENE_KEYS;
});

const iconTags = Object.entries(SAFETY_TAG_CATALOG)
  .filter(([, v]) => v.kind === 'icon')
  .map(([k]) => k);

test('sourceCodeLabel: 기본값은 숨김, showSourceCode=true 이고 코드가 있을 때만 문구를 만든다', () => {
  assert.equal(sourceCodeLabel('MOIS-QUAKE-01'), null);
  assert.equal(sourceCodeLabel('MOIS-QUAKE-01', false), null);
  assert.equal(sourceCodeLabel('MOIS-QUAKE-01', true), '근거 기준 · MOIS-QUAKE-01');
  assert.equal(sourceCodeLabel('', true), null);
  assert.equal(sourceCodeLabel(undefined, true), null);
});

test('SafetyPicture: 학생 기본 렌더에는 영문 근거 코드가 없고, showSourceCode={true} 에서만 보인다', () => {
  const props = { imageTag: 'safety_quake_desk', factId: 'SAFE-QUAKE-01', role: 'MOIS-QUAKE-01' };
  const child = renderToStaticMarkup(React.createElement(SafetyPicture, props));
  assert.ok(!child.includes('MOIS-QUAKE-01'));
  assert.ok(!child.includes('근거 기준'));
  assert.ok(child.includes('지진 안전'));
  const teacher = renderToStaticMarkup(React.createElement(SafetyPicture, { ...props, showSourceCode: true }));
  assert.ok(teacher.includes('근거 기준 · MOIS-QUAKE-01'));
});

test('안전 아이콘 33종 모두 다층 SVG 장면이 있고 단일 아이콘 대체 표시로 떨어지지 않는다', () => {
  assert.equal(iconTags.length, 33);
  assert.deepEqual([...SAFETY_SCENE_KEYS].sort(), [...iconTags].sort());
  for (const tag of iconTags) {
    const html = renderToStaticMarkup(
      React.createElement(SafetyPicture, { imageTag: tag, factId: 'SAFE-QUAKE-01', role: 'X-1' }),
    );
    assert.ok(html.includes(`data-scene="${tag}"`), `${tag} 장면 없음`);
    assert.ok(!html.includes('nb-safety-icon-hero'), `${tag} 가 단일 아이콘으로 표시됨`);
    assert.ok(html.includes('viewBox="0 0 360 205"'), `${tag} 크기 상자 불일치`);
    assert.ok((html.match(/<(path|rect|circle|ellipse|polygon|g)\b/g) || []).length >= 12, `${tag} 층이 너무 적음`);
    assert.ok(!html.includes('X-1'), `${tag} 에 기준 코드 노출`);
  }
});

test('안전 장면은 외부 그림 파일을 쓰지 않고 정답을 알려 주는 글자를 SVG 안에 넣지 않는다', () => {
  for (const tag of iconTags) {
    const html = renderToStaticMarkup(React.createElement(SafetyPicture, { imageTag: tag, factId: 'SAFE-FIRE-01' }));
    assert.ok(!/<(img|image)\b/.test(html), `${tag} 외부 이미지 사용`);
    const texts = [...html.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    for (const t of texts) assert.match(t, /^[0-9!]+$/, `${tag} SVG 글자: ${t}`);
  }
});

test('안전 장면 SVG 는 읽는 글을 바깥 무대에 맡기고(aria-hidden), 그러데이션·움직임·형광 빨강을 쓰지 않는다', () => {
  for (const tag of iconTags) {
    const html = renderToStaticMarkup(
      React.createElement(SafetyPicture, { imageTag: tag, factId: 'SAFE-FIRE-01', role: 'MOIS-FIRE-01', label: '테스트 설명' }),
    );
    assert.ok(html.includes('role="img"') && html.includes('aria-label="테스트 설명"'), `${tag} 바깥 대체 글 없음`);
    const svg = html.match(/<svg\b[^>]*>/)[0];
    assert.ok(svg.includes('aria-hidden="true"'), `${tag} svg 가 aria-hidden 이 아님`);
    assert.ok(!/<(linearGradient|radialGradient|animate|animateTransform|animateMotion|style)\b/i.test(html), `${tag} 그러데이션·움직임 사용`);
    assert.ok(!/#ff0000|#f00\b|#e00000|#d32f2f|red/i.test(html), `${tag} 빨강 사용`);
    assert.ok(!html.includes('MOIS-FIRE-01'), `${tag} 학생 기본값에서 근거 코드 노출`);
    assert.ok(html.includes('stroke="#7c4fa3"') || html.includes('fill="#2e7d4f"'), `${tag} 판정 배지(체크/금지) 없음`);
  }
});

test('실제 삽화 태그(kind: art)는 기존처럼 이미지로 그려진다', () => {
  const html = renderToStaticMarkup(React.createElement(SafetyPicture, { imageTag: 'scene_fruit', factId: 'X' }));
  assert.ok(html.includes('<img'));
  assert.ok(!html.includes('data-scene'));
});

test('학생 기본값에서는 장면 설명 글(정답과 같은 말)과 근거 코드가 화면·대체 글 어디에도 없고, 교사 미리보기에서만 보인다', () => {
  for (const tag of iconTags) {
    const label = SAFETY_TAG_CATALOG[tag].label;
    const student = renderToStaticMarkup(
      React.createElement(SafetyPicture, { imageTag: tag, factId: 'SAFE-FIRE-01', role: 'MOIS-FIRE-01' }),
    );
    assert.ok(!student.includes(label), `${tag} 학생 화면에 장면 설명 노출: ${label}`);
    assert.ok(!student.includes('nb-safety-caption'), `${tag} 학생 화면에 설명 줄`);
    assert.ok(student.includes('aria-label="화재 안전 상황 그림"'), `${tag} 학생 대체 글은 주제만`);
    const teacher = renderToStaticMarkup(
      React.createElement(SafetyPicture, { imageTag: tag, factId: 'SAFE-FIRE-01', role: 'MOIS-FIRE-01', showSourceCode: true }),
    );
    assert.ok(teacher.includes(label) && teacher.includes('근거 기준 · MOIS-FIRE-01'), `${tag} 교사 미리보기 설명·코드 없음`);
  }
});
