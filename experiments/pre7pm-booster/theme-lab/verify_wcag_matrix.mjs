#!/usr/bin/env node
// verify_wcag_matrix.mjs - themes_v3.css의 모든 글자/배경 조합을 WCAG 2.1 공식으로 검증한다.
// Node 표준 라이브러리만 사용. 모두 통과하면 종료 코드 0, 하나라도 실패하면 1.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cssPath = process.argv[2] || join(here, "themes_v3.css");
const css = readFileSync(cssPath, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

// ---------- CSS 파싱 ----------
function parseBlocks(text) {
  const blocks = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(text))) {
    const decls = {};
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i < 0) continue;
      decls[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
    blocks.push({ selector: m[1].trim(), decls });
  }
  return blocks;
}
const blocks = parseBlocks(css);
const primitives = {};
const themes = {};
for (const b of blocks) {
  if (b.selector === ":root") Object.assign(primitives, b.decls);
  const tm = b.selector.match(/^\[data-theme="([^"]+)"\]$/);
  if (tm) themes[tm[1]] = Object.assign(themes[tm[1]] || {}, b.decls);
}

function resolve(name, vars, seen = new Set()) {
  let v = vars[name] ?? primitives[name];
  if (v === undefined) throw new Error(`정의되지 않은 토큰: ${name}`);
  const m = v.match(/^var\((--[\w-]+)\)$/);
  if (!m) return v;
  if (seen.has(name)) throw new Error(`순환 참조: ${name}`);
  seen.add(name);
  return resolve(m[1], vars, seen);
}

function parseHex(h) {
  const m = h.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) throw new Error(`6자리 hex 색상이 아님: ${h}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---------- WCAG 2.1 ----------
const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
function contrast(fg, bg) {
  const a = luminance(fg), b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// ---------- 검사할 조합 ----------
const T = "--color-";
const textTokens = ["text-primary", "text-secondary", "text-tertiary", "text-link"];
const surfaces = ["bg-primary", "bg-secondary", "bg-tertiary", "input-bg"];
const pairs = []; // {fg, bg, min, kind}
const add = (fg, bg, min = 4.5, kind = "텍스트") => pairs.push({ fg: T + fg, bg: T + bg, min, kind });

for (const t of textTokens) for (const s of [...surfaces.slice(0, 3)]) add(t, s);
add("accent", "bg-primary"); add("accent", "bg-secondary"); // 강조색을 글자로 쓰는 경우
for (const a of ["accent", "accent-hover", "accent-active"]) add("text-inverse", a);
for (const k of ["success", "danger", "warning", "info"]) add(`status-${k}-text`, `status-${k}-bg`);
for (const k of ["safe", "danger", "warning", "info"]) add(`badge-${k}-text`, `badge-${k}-bg`);
add("button-primary-text", "button-primary-bg");
add("button-primary-text", "button-primary-hover");
add("button-secondary-text", "button-secondary-bg");
add("button-secondary-text", "button-secondary-hover");
add("button-ghost-text", "bg-primary"); add("button-ghost-text", "bg-secondary");
add("button-ghost-text", "button-ghost-hover");
add("input-text", "input-bg"); add("input-placeholder", "input-bg");
// 카드 글자
pairs.push({ fg: "--card-text", bg: "--card-bg", min: 4.5, kind: "텍스트" });
// 헤더 글자 (그라데이션은 양 끝 색 모두 검사)
for (const e of ["--header-bg-from", "--header-bg-to"]) pairs.push({ fg: "--header-text", bg: e, min: 4.5, kind: "텍스트" });
// 큰 글자(18px 이상 또는 굵은 14px 이상)로만 쓰이는 보조 정보도 3:1은 반드시 만족해야 하므로,
// 위 4.5:1 검사가 통과하면 큰 글자 기준(3:1)도 자동 통과한다. 표에는 둘 다 표시한다.
// 글자가 아닌 UI 요소(WCAG 1.4.11): 3:1
add("input-border", "input-bg", 3, "UI요소");
add("input-focus-ring", "input-bg", 3, "UI요소");
add("input-focus-ring", "bg-primary", 3, "UI요소");

// ---------- 실행 ----------
const pad = (s, n) => String(s).padEnd(n);
let total = 0, failed = 0;
const failures = [];
const short = (t) => t.replace(/^--color-/, "").replace(/^--/, "");

for (const [name, vars] of Object.entries(themes)) {
  console.log(`\n=== 테마: ${name} ===`);
  console.log(`${pad("글자/요소", 28)} ${pad("배경", 26)} ${pad("색상(전경/배경)", 19)} ${pad("대비", 7)} ${pad("일반 4.5", 9)} ${pad("큰글자 3", 9)} 판정`);
  for (const p of pairs) {
    let fgHex, bgHex;
    try { fgHex = resolve(p.fg, vars); bgHex = resolve(p.bg, vars); }
    catch (e) { console.log(`  [오류] ${e.message}`); failed++; total++; failures.push({ name, p, reason: e.message }); continue; }
    const ratio = contrast(parseHex(fgHex), parseHex(bgHex));
    const okNormal = ratio >= 4.5, okLarge = ratio >= 3;
    const ok = ratio >= p.min;
    total++;
    if (!ok) { failed++; failures.push({ name, p, fgHex, bgHex, ratio }); }
    console.log(`${pad(short(p.fg), 28)} ${pad(short(p.bg), 26)} ${pad(fgHex + "/" + bgHex, 19)} ${pad(ratio.toFixed(2), 7)} ${pad(p.kind === "UI요소" ? "-" : okNormal ? "통과" : "실패", 9)} ${pad(okLarge ? "통과" : "실패", 9)} ${ok ? "통과" : "실패"}`);
  }
}

// 필수 토큰 누락 검사 (모든 테마가 같은 토큰 집합을 정의해야 함)
const all = new Set(Object.values(themes).flatMap((v) => Object.keys(v)));
let missing = 0;
for (const [name, vars] of Object.entries(themes)) {
  for (const k of all) if (!(k in vars)) { console.log(`[누락] ${name}: ${k}`); missing++; }
}

console.log(`\n테마 ${Object.keys(themes).length}개, 검사 ${total}건, 통과 ${total - failed}건, 실패 ${failed}건, 토큰 누락 ${missing}건`);
if (failures.length) {
  console.log("\n--- 실패 상세 ---");
  for (const f of failures) {
    console.log(`[${f.name}] ${short(f.p.fg)} on ${short(f.p.bg)}: ${f.reason ?? `${f.fgHex} / ${f.bgHex} = ${f.ratio.toFixed(2)}:1 (필요 ${f.p.min}:1)`}`);
  }
}
const okAll = failed === 0 && missing === 0 && Object.keys(themes).length >= 5;
console.log(okAll ? "\n결과: 전체 통과" : "\n결과: 실패");
process.exit(okAll ? 0 : 1);
