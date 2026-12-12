// 코어 컴파일러로 문제 세트를 대량으로 만들어 JSON 파일로 저장한다(잠긴 검사기에 그대로 넣는 입력).
// 쓰는 법:
//   node scripts/visual-math/emit-sets.mjs --expect standard --out <경로>
//     잠긴 검사기의 표준 입력: 생성형 성취기준 11 × 수준 3 × 씨앗 1~50 × 관심 사물 조건 3 = 4,950세트,
//     library 는 objects.json 의 100개 전부(같은 순서), assetPolicy 'logic-only'.
//   node scripts/visual-math/emit-sets.mjs --expect registry --out <경로>
//     오늘 레지스트리에 등록된 그림 사물만으로: 33셀 × 씨앗 1~50 = 1,650세트(관심 사물 없음), assetPolicy 'verified'.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, SPEC } from '../../src/domain/visual-math/index.js';

export const EXPECT_SEEDS = 50;
export const EXPECT_FAVORITES = [[], ['puppy'], ['puppy', 'car', 'apple', 'ball', 'flower']];
const GENERATED = SPEC.standards.filter((s) => s.generated).map((s) => s.code);

export function standardRequests() {
  const library = SPEC.objects.map((o) => o.id);
  const out = [];
  for (const standard of GENERATED) for (const level of [1, 2, 3]) for (let seed = 1; seed <= EXPECT_SEEDS; seed++) {
    for (const favorites of EXPECT_FAVORITES) out.push({ standard, level, seed, favorites: [...favorites], library: [...library], assetPolicy: 'logic-only' });
  }
  return out;
}

export function registryRequests() {
  const out = [];
  for (const standard of GENERATED) for (const level of [1, 2, 3]) for (let seed = 1; seed <= EXPECT_SEEDS; seed++) {
    out.push({ standard, level, seed, favorites: [], assetPolicy: 'verified' });
  }
  return out;
}

function main(argv) {
  let expect = null; let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--expect') expect = argv[++i];
    else if (argv[i] === '--out') out = argv[++i];
  }
  if (!['standard', 'registry'].includes(expect) || !out) {
    console.error('쓰는 법: node scripts/visual-math/emit-sets.mjs --expect standard|registry --out <경로>');
    process.exit(2);
  }
  const requests = expect === 'standard' ? standardRequests() : registryRequests();
  const t0 = performance.now();
  const sets = requests.map((r) => compile(r).dsl);
  const ms = performance.now() - t0;
  const path = resolve(out);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(sets), 'utf8');
  console.log(`세트 ${sets.length}개 (${expect}) → ${path} · 컴파일+검증+배치 ${ms.toFixed(0)}ms`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
