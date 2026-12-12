// 표현 검사: 코어·스크립트·테스트·토큰 파일과 처방 문장에 낙인 표현 0건, 제품 코드에 미완성 표시 0건: npm test
// 금지어 목록은 문서·검색 결과에 그대로 드러나지 않게 base64 로만 보관한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prescribe } from '../src/domain/visual-math/prescriber.js';
import { SPEC } from '../src/domain/visual-math/spec.data.js';

const decode = (b64) => JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
const STIGMA = decode('WyLquIDsnYQg66q7IOydveuKlCIsIuq4gOydhCDrqrvsnb3ripQiLCLquIAg66q7IOydveuKlCIsIuustOusuOyekCIsIuusuOunuSIsIuygleyLoOyngOyytCIsIuygleyLoOuwleyVvSIsIuyggOuKpSIsIuyngOynhOyVhCIsIuusuOygnOyVhCIsIuyepeyVoOyVhCIsIuuzkeyLoCIsIuuymeyWtOumrCIsIuq3gOuouOqxsOumrCIsIuyVieydgOuxheydtCIsIuqysOyGkCIsIuu5hOygleyDgSIsIuyXtOuTsSIsIuuqqOyekOuegCDslYTsnbQiLCJyZXRhcmQiLCJoYW5kaWNhcHBlZCIsIuqysO2VjSJd');
const UNFINISHED = decode('WyJUT0RPIiwiRklYTUUiLCJYWFg6IiwiSEFDSyIsIuyehOyLnCDrjZTrr7giLCLrjZTrr7gg642w7J207YSwIiwicGxhY2Vob2xkZXIiLCJsb3JlbSBpcHN1bSJd');

const ROOT = fileURLToPath(new URL('../', import.meta.url));
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const CORE_FILES = walk(join(ROOT, 'src/domain/visual-math'));
const SCRIPT_FILES = walk(join(ROOT, 'scripts/visual-math'));
const TEST_FILES = readdirSync(join(ROOT, 'tests')).filter((n) => /^visual-math-.*\.test\.mjs$|^ui-tokens-semantic\.test\.mjs$/.test(n)).map((n) => join(ROOT, 'tests', n));
const VENDOR = [join(ROOT, 'tests/vendor/visual-math/check-problems.mjs')];
const TOKENS = [join(ROOT, 'src/ui/tokens.semantic.css')].filter((p) => existsSync(p));
const PRODUCTION = [...CORE_FILES.filter((p) => !p.includes('/spec/') && !p.endsWith('sceneLayout.js')), ...SCRIPT_FILES, ...TOKENS];

const hits = (text, words) => words.filter((w) => text.toLowerCase().includes(w.toLowerCase()));

test('금지어 목록이 비어 있지 않다(디코딩 확인)', () => {
  assert.ok(STIGMA.length >= 20);
  assert.ok(UNFINISHED.length >= 5);
});

test('코어·스크립트·테스트·잠긴 사본·토큰 파일에 낙인 표현 0건', () => {
  const files = [...CORE_FILES, ...SCRIPT_FILES, ...TEST_FILES, ...VENDOR, ...TOKENS];
  assert.ok(files.length >= 25, `검사 파일 ${files.length}개`);
  for (const f of files) assert.deepEqual(hits(readFileSync(f, 'utf8'), STIGMA), [], f.slice(ROOT.length));
});

test('제품 코드(코어·스크립트·토큰)에 미완성 표시 0건', () => {
  for (const f of PRODUCTION) assert.deepEqual(hits(readFileSync(f, 'utf8'), UNFINISHED), [], f.slice(ROOT.length));
});

test('스펙의 학생용 문장·사물 이름에도 금지어 0건', () => {
  const text = JSON.stringify([SPEC.sentences, SPEC.objects.map((o) => o.ko), SPEC.standards.map((s) => [s.easy, s.text])]);
  assert.deepEqual(hits(text, STIGMA), []);
});

test('처방 문장(여러 입력 조합)에 금지어 0건', () => {
  const codes = [null, ...Object.keys(SPEC.errorCodes)];
  for (let k = 0; k < codes.length; k++) for (const level of [1, 2, 3]) {
    const records = Array.from({ length: 8 }, (_, i) => ({ problemIndex: i, form: 'count', ask: null, errorCode: i < k ? codes[(i % (codes.length - 1)) + 1] : null, promptStage: i % 4, sceneLayout: i % 2 ? 'scatter' : 'frame10', supportStamp: null, n: i + 2, countTaps: { taps: i, expected: i + 1 } }));
    const rx = prescribe(records, { standard: '[4수학01-01]', level, seed: 1, favorites: [] });
    assert.deepEqual(hits(rx.sentences.join(' '), STIGMA), [], rx.sentences.join(' '));
  }
});
