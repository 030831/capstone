// 학생 앱·교사 앱이 쓰는 그림 파일을 만듭니다: npm run build:art
//
// 원본: multiplication-worksheet/worksheets/art/v5/selected/*.png (손대지 않습니다)
// 결과: public/art/{이름}.webp  — 화면에 보이는 크기의 2배로 줄인 webp
//       src/ui/picture/artSizes.js — 결과 그림의 가로·세로(화면이 자리를 계산하는 데 씀)
// 변환 도구: sharp(npm 공식 패키지, 개발용 의존성).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'multiplication-worksheet', 'worksheets', 'art', 'v5', 'selected');
const OUT = join(ROOT, 'public', 'art');
const SIZES = join(ROOT, 'src', 'ui', 'picture', 'artSizes.js');

// 이름 → 줄이는 방법. h = 결과 높이, w = 결과 가로(둘 중 하나). crop = 원본에서 잘라 쓸 부분(px).
// 표시 크기(가장 크게 보일 때)의 약 2배입니다.
const JOBS = {
  // 묶음 그림(무대에서 최대 높이 약 170px)
  bag_tangerine_2: { h: 360 },
  bag_tangerine_3: { h: 360 },
  bag_tangerine_4: { h: 360 },
  bag_tangerine_5: { h: 360 },
  pencil_bundle_3: { h: 420 },
  pencil_bundle_4: { h: 420 },
  pencil_bundle_5: { h: 420 },
  juice_pack_3: { w: 440 },
  juice_pack_4: { w: 440 },
  cupnoodle_pack_3: { w: 440 },
  egg_carton_6: { w: 440 },
  // 도넛 상자(빈 상자 그림 위에 도넛을 놓음)
  box_square: { w: 360 },
  box_long: { w: 400 },
  box_long3: { w: 400 },
  box_wide: { w: 360 },
  // 낱개(줄로 놓인 물건, 상자 속 도넛, 묶음 그림이 없을 때)
  tangerine: { h: 160 },
  donut: { h: 160 },
  juice: { h: 180 },
  cupnoodle: { h: 170 },
  kimbap: { h: 160 },
  ball: { h: 160 },
  chair: { h: 200 },
  pencil: { h: 260 },
  // 안내 캐릭터 늘봄이(가장 크게 약 240px)
  mascot_wave: { h: 480 },
  mascot_point: { h: 480 },
  mascot_think: { h: 480 },
  mascot_cheer: { h: 480 },
  mascot_ask: { h: 480 },
  // 장소·탁자·선반(가로 1400px 안팎)
  scene_fruit: { w: 1400 },
  scene_stationery: { w: 1400 },
  scene_bakery: { w: 1400 },
  scene_store: { w: 1400 },
  table_wood: { w: 1400 },
  shelf: { w: 1400 },
};
// 원본 하나에서 잘라 만드는 그림
const DERIVED = {
  // 탁자 앞쪽 모서리 띠: 묶음이 이 띠 위에 놓입니다(계산대).
  counter: { from: 'table_wood', crop: { left: 0, top: 440, width: 1344, height: 86 }, w: 1400 },
};

mkdirSync(OUT, { recursive: true });
const sizes = {};

async function make(name, file, job) {
  let img = sharp(join(SRC, file + '.png'));
  if (job.crop) img = img.extract(job.crop);
  img = img.resize({ ...(job.w ? { width: job.w } : { height: job.h }), withoutEnlargement: true });
  const { data, info } = await img.webp({ quality: 84, alphaQuality: 90, effort: 5 }).toBuffer({ resolveWithObject: true });
  writeFileSync(join(OUT, name + '.webp'), data);
  sizes[name] = [info.width, info.height];
  return data.length;
}

let total = 0;
for (const [name, job] of Object.entries(JOBS)) total += await make(name, name, job);
for (const [name, job] of Object.entries(DERIVED)) total += await make(name, job.from, job);

const lines = Object.keys(sizes)
  .sort()
  .map((k) => `  ${k}: [${sizes[k][0]}, ${sizes[k][1]}],`);
writeFileSync(
  SIZES,
  `// scripts/build-art.mjs 가 만든 파일입니다. 손으로 고치지 않습니다.\n// public/art/{이름}.webp 의 [가로, 세로](px).\nconst ART_SIZES = {\n${lines.join('\n')}\n};\nexport default ART_SIZES;\n`,
);
console.log(`build:art 완료: ${Object.keys(sizes).length}개, ${(total / 1024).toFixed(0)} KB → ${relative(ROOT, OUT)}, ${relative(ROOT, SIZES)}`);
