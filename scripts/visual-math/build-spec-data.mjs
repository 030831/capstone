// 잠긴 스펙 복사본(src/domain/visual-math/spec/*.json)을 브라우저·node 가 함께 읽는 순수 ESM 모듈로 바꾼다.
// 출력: src/domain/visual-math/spec.data.js
//   - SPEC        : JSON 6개를 파싱한 값(깊게 얼림)
//   - SPEC_SHA256 : 복사본 8개의 sha256 (잠긴 SHA256SUMS 와 같은 경로 이름)
//   - VERIFIER_VERSION : 'check-problems@' + 잠긴 검사기 sha256 앞 12자
// 쓰는 법: node scripts/visual-math/build-spec-data.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const CORE = join(ROOT, 'src/domain/visual-math');
const SPEC_FILES = ['standards', 'levels', 'objects', 'sentences', 'confusable', 'error-codes'];
const KEY_OF = { 'error-codes': 'errorCodes' };

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

const spec = {};
const hashes = {};
for (const name of SPEC_FILES) {
  const path = join(CORE, 'spec', `${name}.json`);
  spec[KEY_OF[name] ?? name] = JSON.parse(readFileSync(path, 'utf8'));
  hashes[`spec/${name}.json`] = sha256(path);
}
hashes['reference/sceneLayout.js'] = sha256(join(CORE, 'sceneLayout.js'));
hashes['tests/acceptance/check-problems.mjs'] = sha256(join(ROOT, 'tests/vendor/visual-math/check-problems.mjs'));

const sortedHashes = Object.fromEntries(Object.entries(hashes).sort(([a], [b]) => a.localeCompare(b)));
const verifierVersion = `check-problems@${hashes['tests/acceptance/check-problems.mjs'].slice(0, 12)}`;

const out = `// 이 파일은 scripts/visual-math/build-spec-data.mjs 가 만든다. 손으로 고치지 않는다.
// 원본: src/domain/visual-math/spec/*.json (계획 부속 잠금 스펙의 바이트 동일 복사본)
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

export const SPEC = deepFreeze(${JSON.stringify(spec, null, 2)});

export const SPEC_SHA256 = deepFreeze(${JSON.stringify(sortedHashes, null, 2)});

export const VERIFIER_VERSION = ${JSON.stringify(verifierVersion)};
`;

writeFileSync(join(CORE, 'spec.data.js'), out, 'utf8');
console.log(`spec.data.js 생성: 스펙 ${SPEC_FILES.length}개, 해시 ${Object.keys(sortedHashes).length}개, ${verifierVersion}`);
