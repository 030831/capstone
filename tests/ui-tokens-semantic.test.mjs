// 듀얼 테마 시맨틱 토큰(src/ui/tokens.semantic.css) 무결성·대비 검사(설계서 5-4절 ② 1~7): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const BASE_CSS = read('src/ui/tokens.css');
const SEM_CSS = read('src/ui/tokens.semantic.css');
const HELPSTAMP_CSS = read('src/teacherapp/HelpStamp.css');

function blocks(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    selector: sel.trim().replace(/\s+/g, ' '),
    decls: Object.fromEntries(body.split(';').map((d) => d.trim().match(/^(--[\w-]+)\s*:\s*([\s\S]+)$/)).filter(Boolean).map(([, k, v]) => [k, v.trim()])),
  }));
}
const baseRoot = Object.assign({}, ...blocks(BASE_CSS).filter((b) => b.selector === ':root').map((b) => b.decls));
const semBlocks = blocks(SEM_CSS);
const LIGHT = semBlocks.find((b) => b.selector.startsWith(':root'));
const DARK = semBlocks.find((b) => b.selector === 'html[data-theme="dark"]');
const SCOPE = { light: { ...baseRoot, ...LIGHT.decls }, dark: { ...baseRoot, ...LIGHT.decls, ...DARK.decls } };

function resolve(scope, name, seen = []) {
  if (seen.includes(name)) throw new Error(`순환 참조: ${[...seen, name].join(' → ')}`);
  const v = scope[name];
  if (v === undefined) throw new Error(`정의되지 않은 이름: ${name} (경로 ${seen.join(' → ')})`);
  return v.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, ref) => resolve(scope, ref, [...seen, name]));
}
const hex = (theme, name) => {
  const v = resolve(SCOPE[theme], name).toLowerCase();
  assert.match(v, /^#[0-9a-f]{6}$/, `${theme} ${name} = ${v} (#rrggbb 가 아님)`);
  return v;
};
const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

const THEME_INVARIANT = ['--leaf-deep', '--leaf-deeper', '--leaf-hover', '--on-deep-muted'];
const isColorValue = (v) => /#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(v);
const BADGES = ['neutral', 'leaf', 'water', 'plum', 'tangerine', 'ink', 'blocked'];
const ACCENTS = ['primary', 'info', 'model', 'action'];

/** 글자 쌍(4.5:1) */
const TEXT_PAIRS = [
  ...['--text-primary', '--text-secondary'].flatMap((fg) => ['--bg-canvas', '--bg-surface', '--bg-elevated'].map((bg) => [fg, bg])),
  ...ACCENTS.flatMap((a) => [[`--accent-${a}-ink`, '--bg-surface'], [`--accent-${a}-ink`, `--accent-${a}-soft`]]),
  ['--accent-primary', '--bg-surface'], ['--accent-info', '--bg-surface'], ['--accent-model', '--bg-surface'],
  ['--text-on-accent', '--accent-primary'], ['--text-on-accent', '--accent-info'], ['--text-on-accent', '--accent-model'], ['--text-on-action', '--accent-action'],
  ...BADGES.map((t) => [`--badge-${t}-ink`, `--badge-${t}-bg`]),
];
/** 글자가 아닌 쌍(3:1) */
const UI_PAIRS = [['--border-strong', '--bg-surface'], ['--focus', '--bg-surface'], ['--stamp-none', '--bg-surface']];

test('0) tokens.css 는 그대로다(설계서 실측 sha256 3c94a2da…8263)', () => {
  const h = createHash('sha256').update(BASE_CSS).digest('hex');
  assert.ok(h.startsWith('3c94a2da') && h.endsWith('8263'), h);
  assert.ok(LIGHT && DARK, '라이트·다크 블록이 모두 있어야 함');
  assert.equal(LIGHT.selector, ':root, html[data-theme="light"]');
});

test('1) tokens.css 의 기존 색 19개 값이 고정 표와 같다', () => {
  const FIXED = {
    '--ink': '#1d2b24', '--paper': '#fafaf7', '--panel': '#ffffff', '--line': '#dce1da', '--line-strong': '#b9c2b8', '--muted': '#5c6b62',
    '--leaf': '#2e7d4f', '--leaf-soft': '#e6f2ea', '--water': '#2f6fb0', '--water-soft': '#e4eef8', '--plum': '#7c4fa3', '--plum-soft': '#f0e8f6',
    '--tangerine': '#e8801a', '--tangerine-ink': '#8a4a06', '--tangerine-soft': '#fdf0e0', '--wood': '#c99a63', '--none': '#8c978f', '--focus': '#1b5fd0',
    '--surface-canvas': '#f5f6f1',
  };
  assert.equal(Object.keys(FIXED).length, 19);
  for (const [k, v] of Object.entries(FIXED)) assert.equal(baseRoot[k], v, k);
});

test('2) 새 시맨틱 이름 집합이 라이트·다크 블록에서 같고, 라이트 블록은 기존 이름을 하나도 다시 정의하지 않는다(픽셀 변화 0)', () => {
  const lightNames = Object.keys(LIGHT.decls).sort();
  const darkNew = Object.keys(DARK.decls).filter((k) => !(k in baseRoot)).sort();
  assert.deepEqual(darkNew, lightNames);
  for (const k of lightNames) assert.ok(!(k in baseRoot), `라이트 블록이 기존 이름 ${k} 를 덮어씀`);
  for (const k of ['--bg-canvas', '--bg-sunken', '--bg-surface', '--bg-elevated', '--text-primary', '--text-secondary', '--text-on-accent', '--border-subtle', '--border-default', '--border-strong', '--elevation-surface', '--elevation-elevated', '--stamp-solo', '--stamp-verbal', '--stamp-model', '--stamp-none']) {
    assert.ok(lightNames.includes(k), k);
  }
});

test('3) 라이트 값은 --text-on-accent 하나만 빼고 전부 var(--기존이름)이고, 그 이름이 tokens.css 에 있다', () => {
  for (const [k, v] of Object.entries(LIGHT.decls)) {
    if (k === '--text-on-accent') { assert.equal(v, '#ffffff'); continue; }
    const m = v.match(/^var\((--[\w-]+)\)$/);
    assert.ok(m, `${k}: ${v}`);
    assert.ok(m[1] in baseRoot, `${k} → ${m[1]} 가 tokens.css 에 없음`);
  }
});

test('4) tokens.css 의 색 토큰은 테마 무관 4개를 빼고 전부 다크 블록에서 재지정된다', () => {
  const colorTokens = Object.entries(baseRoot).filter(([, v]) => isColorValue(v)).map(([k]) => k);
  assert.ok(colorTokens.length >= 60, `색 토큰 ${colorTokens.length}개`);
  for (const k of colorTokens) {
    if (THEME_INVARIANT.includes(k)) assert.ok(!(k in DARK.decls), `테마 무관 ${k} 를 다크에서 바꿈`);
    else assert.ok(k in DARK.decls, `다크에서 재지정되지 않은 색 토큰: ${k}`);
  }
  for (const k of THEME_INVARIANT) assert.ok(colorTokens.includes(k), k);
});

const measured = { text: Infinity, ui: Infinity };
test('5) 대비: 글자 쌍 4.5:1 이상, 테두리·포커스·기록 없음 점 3:1 이상 (양 테마 직접 계산)', () => {
  const failures = [];
  for (const theme of ['light', 'dark']) {
    for (const [fg, bg] of TEXT_PAIRS) {
      const r = contrast(hex(theme, fg), hex(theme, bg));
      measured.text = Math.min(measured.text, r);
      if (r < 4.5) failures.push(`${theme} ${fg} on ${bg} = ${r.toFixed(2)}`);
    }
    for (const [fg, bg] of UI_PAIRS) {
      const r = contrast(hex(theme, fg), hex(theme, bg));
      measured.ui = Math.min(measured.ui, r);
      if (r < 3) failures.push(`${theme} ${fg} on ${bg} = ${r.toFixed(2)}`);
    }
  }
  assert.deepEqual(failures, []);
  assert.equal(TEXT_PAIRS.length, 6 + 8 + 3 + 4 + 7);
  console.log(`WCAG 최소 대비: 글자 ${measured.text.toFixed(2)}:1, 비글자 ${measured.ui.toFixed(2)}:1 (쌍 ${TEXT_PAIRS.length + UI_PAIRS.length}개 × 2테마)`);
});

test('6) 다크 휘도 canvas < surface < elevated, 라이트 canvas ≠ surface 이고 --elevation-elevated 가 none 이 아님', () => {
  const [c, s, e] = ['--bg-canvas', '--bg-surface', '--bg-elevated'].map((n) => lum(hex('dark', n)));
  assert.ok(c < s && s < e, `${c} < ${s} < ${e}`);
  assert.notEqual(hex('light', '--bg-canvas'), hex('light', '--bg-surface'));
  for (const theme of ['light', 'dark']) {
    const v = resolve(SCOPE[theme], '--elevation-elevated');
    assert.ok(v !== 'none' && /rgba\(/.test(v), `${theme}: ${v}`);
  }
});

test('7) 순환 참조 0건: 양 테마의 모든 이름이 var() 를 따라가면 실제 값에 닿는다', () => {
  for (const theme of ['light', 'dark']) {
    for (const name of Object.keys(SCOPE[theme])) {
      const v = resolve(SCOPE[theme], name);
      assert.doesNotMatch(v, /var\(/, `${theme} ${name}`);
    }
  }
});

test('HelpStamp 호환: HelpStamp.css 가 쓰는 기존 색 이름은 모두 다크에서 재지정된다', () => {
  const used = [...new Set([...HELPSTAMP_CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].filter((k) => k in baseRoot && isColorValue(baseRoot[k]));
  assert.deepEqual(used.sort(), ['--ink', '--leaf', '--leaf-soft', '--line-strong', '--muted', '--none', '--panel', '--plum', '--plum-soft', '--water', '--water-soft'].sort());
  for (const k of used) assert.ok(k in DARK.decls, k);
  assert.ok(contrast(hex('dark', '--leaf'), hex('dark', '--panel')) >= 4.5);
});
