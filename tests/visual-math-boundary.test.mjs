// 도메인 코어 경계: 순수 ESM(브라우저·node --test·벤치마크 CLI 가 같은 코드)인지 import 문과 토큰으로 확인한다: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE = fileURLToPath(new URL('../src/domain/visual-math/', import.meta.url));
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const JS = walk(CORE).filter((p) => p.endsWith('.js'));
const specifiers = (src) => [
  ...src.matchAll(/\bimport\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g),
  ...src.matchAll(/\bexport\s+[^'"]*?\s+from\s+['"]([^'"]+)['"]/g),
  ...src.matchAll(/\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g),
].map((m) => m[1]);

test('코어 파일 목록: 설계서의 모듈이 모두 있다', () => {
  const names = JS.map((p) => p.slice(CORE.length)).sort();
  for (const want of ['assetRegistry.js', 'asset-registry.data.js', 'compiler.js', 'index.js', 'layoutEngine.js', 'prescriber.js', 'router.js', 'sceneLayout.js', 'solver.js', 'spec.data.js', 'verifier.js']) {
    assert.ok(names.includes(want), want);
  }
});

test("코어의 import 에 react·node:·src/ui·src/student·src/teacherapp·src/portal·asset-queue 0건, 상대 경로('./')만", () => {
  const banned = [/^react/, /^node:/, /src\/ui/, /src\/student/, /src\/teacherapp/, /src\/portal/, /asset-queue/, /\.json$/];
  let count = 0;
  for (const file of JS) {
    const src = readFileSync(file, 'utf8');
    for (const spec of specifiers(src)) {
      count++;
      for (const re of banned) assert.doesNotMatch(spec, re, `${file.slice(CORE.length)}: ${spec}`);
      assert.ok(spec.startsWith('./'), `${file.slice(CORE.length)}: 코어 밖 import ${spec}`);
      const target = normalize(join(dirname(file), spec));
      assert.ok(target.startsWith(CORE) && existsSync(target), `${spec} 가 코어 안의 실제 파일이 아님`);
    }
    assert.doesNotMatch(src, /\brequire\s*\(/, `${file}: require`);
  }
  assert.ok(count >= 15, `import 문 ${count}개`);
});

test('코어는 네트워크·프로세스·시계·난수를 쓰지 않는다(결정론)', () => {
  const banned = [/\bfetch\s*\(/, /XMLHttpRequest/, /\bprocess\./, /\bDate\.now\b/, /\bnew Date\b/, /Math\.random/, /performance\.now/, /\blocalStorage\b/, /\bdocument\./, /\bwindow\./];
  for (const file of JS) {
    const src = readFileSync(file, 'utf8');
    for (const re of banned) assert.doesNotMatch(src, re, `${file.slice(CORE.length)}: ${re}`);
  }
});

test('asset-queue.json 은 코어가 읽지 않는 오프라인 파일로만 있다', () => {
  assert.ok(existsSync(join(CORE, 'asset-queue.json')));
  for (const file of JS) assert.ok(!readFileSync(file, 'utf8').includes('asset-queue'), file);
});

test('index.js 배럴이 공개 API 를 모두 내보낸다', async () => {
  const api = await import('../src/domain/visual-math/index.js');
  for (const name of ['getAsset', 'resolveSrc', 'verifiedLibrary', 'queueFor', 'AssetMissingError', 'solve', 'fill', 'verify', 'layoutSet', 'routeByRule', 'compile', 'compileWithPlanner', 'sealSet', 'prescribe', 'SPEC', 'VERIFIER_VERSION', 'PLAN_SCHEMA']) {
    assert.ok(name in api, name);
  }
});
