// 사람 블라인드 채점 도구 → 집계기 연결 End-to-End: npm run test:e2e:human-eval
//
// 확인하는 것
//  1) human_item_eval.html 을 file:// 로 열어 채점자 A·B 가 몇 문항을 채점한다 (버튼·결함 분류·메모·키보드 단축키)
//  2) [채점 CSV 내보내기] 로 내려받은 CSV 의 열 이름·BOM·쉼표/따옴표 처리가 집계기가 읽는 형식과 같다
//  3) 그 CSV 2개를 score_human_items.mjs 에 넣으면 정상 집계된다 (일치율·불일치 목록·경고)
//  4) 채점 화면 캡처(test-results/human-eval/*.png)와 가로 넘침·글자 잘림 검사
//
// 테스트용 채점값은 가상이며, 내려받은 CSV 와 집계 결과는 test-results/human-eval/tmp/ 에만 둔다.
// human_item_eval.html · human_blind_key.json · human_blind_items.csv · RESULTS.md 는 읽기만 하고(해시 비교로 확인) 쓰지 않는다.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseCsv, cohenKappa } from '../../experiments/pipeline-benchmark/score_human_items.mjs';

test.skip(!process.env.HUMAN_EVAL_E2E, '채점 도구 → 집계기 연결 테스트입니다. npm run test:e2e:human-eval 으로 실행합니다.');
test.describe.configure({ mode: 'serial' });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BENCH = path.join(ROOT, 'experiments', 'pipeline-benchmark');
const HTML = path.join(BENCH, 'human_item_eval.html');
const SCRIPT = path.join(BENCH, 'score_human_items.mjs');
const PROTECTED = ['human_item_eval.html', 'human_blind_key.json', 'human_blind_items.csv', 'RESULTS.md'].map((f) => path.join(BENCH, f));
const SHOTS = path.join(ROOT, 'test-results', 'human-eval');
const TMP = path.join(SHOTS, 'tmp');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const PENDING = 'PENDING_HUMAN_BLIND_CHECK';
const NOTE = '메모, "쉼표"와 따옴표';

let before;

test.beforeAll(() => {
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  before = Object.fromEntries(PROTECTED.map((p) => [p, sha(p)]));
});

test.afterAll(() => {
  for (const p of PROTECTED) expect(sha(p), `${path.basename(p)} 가 바뀌면 안 됩니다`).toBe(before[p]);
});

async function overflowReport(page) {
  return page.evaluate(() => {
    const bad = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) bad.push(`문서 가로 넘침 ${doc.scrollWidth} > ${doc.clientWidth}`);
    for (const el of document.querySelectorAll('header *, #itemCard *, .nav-row *, .shortcut-hint')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'inline') continue;
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible') bad.push(`잘림 ${el.tagName}.${el.className}`);
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > doc.clientWidth + 1 || r.left < -1)) bad.push(`화면 밖 ${el.tagName}.${el.className} [${Math.round(r.left)},${Math.round(r.right)}]`);
    }
    return bad;
  });
}

async function download(page, name) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#btnExportCsv').click()]);
  const file = path.join(TMP, name);
  await dl.saveAs(file);
  return { file, suggested: dl.suggestedFilename() };
}

test('채점자 A·B 가 채점 → CSV 내보내기 → 집계기 정상 집계', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(pathToFileURL(HTML).href);
  await expect(page.locator('#statusLine')).toContainText('RATER_A 진행률: 0 / 271');
  await expect(page.locator('#itemCard .badge').first()).toHaveText('BLIND-0001');

  // ── 채점자 A: 버튼으로 채점 ──
  // 1번 VALID
  await page.locator('[data-verdict="VALID"]').click();
  await expect(page.locator('#statusLine')).toContainText('1 / 271');
  await page.locator('#btnNext').click();
  // 2번 DEFECTIVE + 결함 분류 + 메모(쉼표·큰따옴표)
  await page.locator('[data-verdict="DEFECTIVE"]').click();
  await page.locator('input[name="defectCategory"][value="RISKY_ANSWER_FLIP"]').check();
  await page.locator('#noteInput').fill(NOTE);
  await expect(page.locator('#itemCard .badge').first()).toHaveText('BLIND-0002');
  await page.screenshot({ path: path.join(SHOTS, 'grading-1280-defective.png'), fullPage: true });
  expect(await overflowReport(page)).toEqual([]);
  await page.locator('#btnNext').click();
  // 3번 UNCLEAR
  await page.locator('[data-verdict="UNCLEAR"]').click();
  await page.locator('#btnNext').click();
  // 4번: 판정 버튼 없이 결함 분류 라디오만 클릭 (html 이 DEFECTIVE 로 저장하되 gradedAt 을 비우는 경우)
  await page.locator('input[name="defectCategory"][value="AMBIGUOUS"]').check();
  await page.locator('#btnNext').click();
  // 5번 VALID
  await page.locator('[data-verdict="VALID"]').click();
  await expect(page.locator('#statusLine')).toContainText('RATER_A 진행률: 5 / 271');

  const a = await download(page, 'human_grades_rater_a.csv');
  expect(a.suggested).toBe('human_grades_rater_a.csv');

  // ── 채점자 B: 키보드 단축키로 채점 (1=VALID 2=DEFECTIVE 3=UNCLEAR, →=다음) ──
  await page.locator('#raterSelect').selectOption('RATER_B');
  await expect(page.locator('#statusLine')).toContainText('RATER_B 진행률: 0 / 271');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  for (let i = 0; i < 4; i++) await page.locator('#btnPrev').click(); // 채점자 A 가 5번에서 멈췄으므로 1번으로 돌아간다
  await expect(page.locator('#pageInfo')).toContainText('1 / 271');
  for (const [key, id] of [['1', 'BLIND-0001'], ['2', 'BLIND-0002'], ['1', 'BLIND-0003'], ['2', 'BLIND-0004'], ['1', 'BLIND-0005']]) {
    await expect(page.locator('#itemCard .badge').first()).toHaveText(id);
    await page.keyboard.press(key);
    await page.keyboard.press('ArrowRight');
  }
  await expect(page.locator('#statusLine')).toContainText('RATER_B 진행률: 5 / 271');
  await page.locator('#btnPrev').click(); // 6번 → 5번으로 돌아와 채점 결과가 보이게 한다
  await page.screenshot({ path: path.join(SHOTS, 'grading-1280-rater-b.png'), fullPage: true });
  expect(await overflowReport(page)).toEqual([]);
  const b = await download(page, 'human_grades_rater_b.csv');
  expect(b.suggested).toBe('human_grades_rater_b.csv');

  // 좁은 화면(태블릿 1024, 휴대폰 390)에서도 글자 잘림·가로 넘침이 없어야 한다
  for (const [w, h, name] of [[1024, 768, 'grading-1024.png'], [390, 844, 'grading-390.png']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.locator('#raterSelect').selectOption('RATER_A');
    await expect(page.locator('#statusLine')).toContainText('RATER_A');
    // 채점자 A 의 결함 분류·메모가 있는 BLIND-0002 를 화면에 둔다
    for (let i = 0; i < 6 && !(await page.locator('#pageInfo').innerText()).includes('BLIND-0002'); i++) {
      const info = await page.locator('#pageInfo').innerText();
      await page.locator(Number(info.split('/')[0]) > 2 ? '#btnPrev' : '#btnNext').click();
    }
    await expect(page.locator('#pageInfo')).toContainText('BLIND-0002');
    await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
    expect(await overflowReport(page), `${w}px`).toEqual([]);
  }

  // ── 내려받은 CSV 형식 점검 (집계기가 읽는 형식과 같은지) ──
  for (const f of [a.file, b.file]) {
    const bytes = fs.readFileSync(f);
    expect([...bytes.subarray(0, 3)], 'UTF-8 BOM').toEqual([0xef, 0xbb, 0xbf]);
    const text = bytes.toString('utf8');
    expect(text.split('\n')[0]).toBe('﻿blindId,factId,raterId,humanVerdict,defectCategory,humanNote,gradedAt');
    const rows = parseCsv(text);
    expect(rows).toHaveLength(271);
    expect(new Set(rows.map((r) => r.blindId)).size).toBe(271);
    expect(rows.filter((r) => r.humanVerdict !== PENDING)).toHaveLength(5);
    expect(rows.filter((r) => r.humanVerdict === PENDING).every((r) => r.gradedAt === '' && r.defectCategory === '')).toBe(true);
  }
  const rowsA = parseCsv(fs.readFileSync(a.file, 'utf8'));
  expect(rowsA.map((r) => r.humanVerdict).slice(0, 5)).toEqual(['VALID', 'DEFECTIVE', 'UNCLEAR', 'DEFECTIVE', 'VALID']);
  expect(rowsA[1].humanNote).toBe(NOTE);               // 쉼표·큰따옴표가 든 메모 왕복
  expect(rowsA[1].defectCategory).toBe('RISKY_ANSWER_FLIP');
  expect(rowsA[3].gradedAt).toBe('');                  // 라디오만 눌러 저장된 행: 판정은 있으나 gradedAt 은 빈 칸
  expect(new Set(rowsA.map((r) => r.raterId))).toEqual(new Set(['RATER_A']));
  const rowsB = parseCsv(fs.readFileSync(b.file, 'utf8'));
  expect(rowsB.map((r) => r.humanVerdict).slice(0, 5)).toEqual(['VALID', 'DEFECTIVE', 'VALID', 'DEFECTIVE', 'VALID']);

  // ── 집계기에 그대로 넣는다 ──
  const report = path.join(TMP, 'report.md');
  const out = execFileSync(process.execPath, [SCRIPT, '--rater1', a.file, '--rater2', b.file, '--out', report, '--bootstrap-b', '500'], { encoding: 'utf8' });
  expect(fs.readFileSync(report, 'utf8')).toBe(out.replace(/\n$/, ''));
  expect(out).toContain('군 분모 검증: A0 120 / A1 90 / A2 89 / A3 119 / B0 120 / B2 61');
  expect(out).toContain('| 전체 블라인드 문항 | 271 |');
  expect(out).toContain('| 채점자 1 채점 완료 (VALID 2 / DEFECTIVE 2 / UNCLEAR 1) | 5 |');
  expect(out).toContain('| 채점자 2 채점 완료 (VALID 3 / DEFECTIVE 2 / UNCLEAR 0) | 5 |');
  expect(out).toContain('| 두 채점자 모두 완료 (집계 대상) | 5 |');
  // 5문항 중 3번(UNCLEAR vs VALID)만 불일치 → 일치 4/5 = 80.0%
  const kap = cohenKappa([['VALID', 'VALID'], ['DEFECTIVE', 'DEFECTIVE'], ['UNCLEAR', 'VALID'], ['DEFECTIVE', 'DEFECTIVE'], ['VALID', 'VALID']]);
  expect(out).toContain(`| 3범주 (VALID / DEFECTIVE / UNCLEAR) | 5 | 4 | 80.0% | ${kap.kappa.toFixed(4)} |`);
  expect(out).toContain('불일치 문항 (1건)');
  expect(out).toMatch(/\| BLIND-0003 \| \S+ \| \S+ \| \d+ \| UNCLEAR \| VALID \|/);
  // gradedAt 이 빈 DEFECTIVE(4번) 경고가 채점자 1 쪽에만 뜬다
  expect(out).toMatch(/채점자 1 CSV 의 1개 행은 채점 시각\(gradedAt\)이 비어 있는데 판정이 있습니다.*BLIND-0004/);
  expect(out).not.toMatch(/채점자 2 CSV 의 \d+개 행은 채점 시각/);
  expect(out).toContain('### 4-3.');
  // 위 수치는 이 테스트용 가상 채점이며 집계 결과는 test-results/human-eval/tmp/ 에만 있다.
  expect(report.startsWith(TMP)).toBe(true);
});

test('집계기는 RESULTS.md 덮어쓰기를 거부한다', async () => {
  const a = path.join(TMP, 'human_grades_rater_a.csv');
  const b = path.join(TMP, 'human_grades_rater_b.csv');
  test.skip(!fs.existsSync(a) || !fs.existsSync(b), '앞 테스트가 만든 CSV 가 필요합니다.');
  let err;
  try {
    execFileSync(process.execPath, [SCRIPT, '--rater1', a, '--rater2', b, '--out', path.join(BENCH, 'RESULTS.md')], { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) { err = e; }
  expect(err?.status).toBe(1);
  expect(String(err?.stderr)).toContain('덮어쓰지 않습니다');
});
