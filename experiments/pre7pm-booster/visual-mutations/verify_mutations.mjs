import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const gt = JSON.parse(fs.readFileSync(path.join(HERE, 'ground_truth.json'), 'utf8'));
let pass = 0;
const perCat = {};
for (const m of gt.mutations) {
  const errs = [];
  const p = path.join(HERE, m.output_file);
  if (!fs.existsSync(p)) errs.push('파일 없음');
  else {
    const buf = fs.readFileSync(p);
    if (crypto.createHash('sha256').update(buf).digest('hex') !== m.sha256) errs.push('SHA-256 불일치');
    const { width, height } = await sharp(buf).metadata();
    const b = m.bbox;
    const ok = [b.x, b.y, b.w, b.h].every(Number.isInteger) && b.w > 0 && b.h > 0 && b.x >= 0 && b.x < width && b.y >= 0 && b.y < height && b.x + b.w <= width && b.y + b.h <= height;
    if (!ok) errs.push(`bbox 범위 오류 ${JSON.stringify(b)} (이미지 ${width}x${height})`);
  }
  perCat[m.category] ??= { pass: 0, total: 0 };
  perCat[m.category].total++;
  if (errs.length === 0) { pass++; perCat[m.category].pass++; console.log(`PASS ${m.id}`); }
  else console.log(`FAIL ${m.id}: ${errs.join(', ')}`);
}
if (gt.mutations.length !== 120) console.log(`FAIL 항목 수 ${gt.mutations.length} != 120`);
for (const [c, v] of Object.entries(perCat)) console.log(`${c}: ${v.pass}/${v.total}`);
console.log(`합계: ${pass}/${gt.mutations.length}`);
process.exit(pass === 120 && gt.mutations.length === 120 ? 0 : 1);
