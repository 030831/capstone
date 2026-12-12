// 시각 변형 벤치마크 이미지 120장 생성 (카테고리 4개 x 30장, 고정 시드)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CARDS = path.resolve(HERE, '../../../public/art/cards');
const SEED = 20260101;

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const all = fs.readdirSync(CARDS).filter((f) => f.endsWith('.webp')).sort();
const cardFiles = all.filter((f) => f.startsWith('card_'));
const sceneFiles = all.filter((f) => f.startsWith('scene_'));
const modelFiles = all.filter((f) => f.startsWith('model_'));
const intruders = ['anchor.webp', ...modelFiles];
const generalPool = all.filter((f) => f !== 'anchor.webp');

function cyclePick(pool, n) {
  const out = [];
  let q = [];
  while (out.length < n) { if (!q.length) q = shuffle(pool); out.push(q.pop()); }
  return out;
}

const HANGUL = '가각간갈감갑강개객걸검겁게격견결겸경계고곡공과관광교구국군궁권귀규균극근금기길김나낙난날남납내냉너널네녀년노농누눈뉴느늘능니다단달담답당대덕도독돈동두둔드든들등디라락란람랑래랭량러럭런럼렁레려력련렬령례로록론롱료루류륙륜률륭르른름릉리린림립마막만말망매맥맹멀메면멸명모목몰몽묘무묵문물미민밀바박반발방배백버벌범법벽변별병보복본봉부북분불붕비빈빙사산살삼상새색생서석선설섬성세소속손솔송쇠수숙순술숭스슬승시식신실심십아악안알암압앙애액야약양어억언얼엄업에여역연열염영예오옥온올옹와완왕외요욕용우욱운울웅원월위유육윤율융은을음읍의이익인일임입자작잔잠장재저적전절점정제조족존종좌죄주죽준중즉즐증지직진질집징차착찬찰참창채책처척천철첨청체초촌총최추축춘출충취측치칙친칠침칭쾌타탁탄탈탐탑태택터토통퇴투특파판팔패편평폐포폭표품풍피필하학한할함합항해행향허헌험혁현혈협형혜호혹혼홍화확환활황회획횡효후훈훌훔휘휴흉흑흥희힘';
const LAT = 'ABCDEFGHKLMNPRSTUVWXYZabdeghkmnqrtu';
const NUM = '0123456789';
function garble(kind) {
  const len = ri(3, 7);
  let s = '';
  for (let i = 0; i < len; i++) {
    if (kind === 'ko') s += rnd() < 0.8 ? HANGUL[ri(0, HANGUL.length - 1)] : pick(['#', '~', '|', '/']);
    else if (kind === 'en') s += LAT[ri(0, LAT.length - 1)] + (rnd() < 0.15 ? pick(['#', '@', '/']) : '');
    else s += NUM[ri(0, 9)] + (rnd() < 0.15 ? pick(['.', ':', '-']) : '');
  }
  return s;
}
const hex = () => '#' + [0, 0, 0].map(() => ri(30, 235).toString(16).padStart(2, '0')).join('');

async function loadSrc(file) {
  const buf = await sharp(path.join(CARDS, file)).ensureAlpha().toBuffer();
  const m = await sharp(buf).metadata();
  return { buf, w: m.width, h: m.height };
}
const svgBuf = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);

// ---------- 1. pseudo_text ----------
async function pseudoText(i, file) {
  const { buf, w, h } = await loadSrc(file);
  const kind = ['ko', 'en', 'num'][i % 3];
  const style = ['sign', 'label', 'banner'][ri(0, 2)];
  const fs_ = Math.round(w * (kind === 'ko' ? 0.07 : 0.065));
  const lines = style === 'banner' ? 2 : 1;
  const txts = Array.from({ length: lines }, () => garble(kind));
  const tw = Math.round(Math.max(...txts.map((t) => t.length)) * fs_ * 0.95 + fs_);
  const th = Math.round(lines * fs_ * 1.35 + fs_ * 0.6);
  const bw = Math.min(tw, w - 4), bh = Math.min(th, h - 4);
  const corner = ri(0, 3);
  const mx = Math.round(w * 0.03), my = Math.round(h * 0.03);
  const x = corner % 2 === 0 ? mx : w - bw - mx;
  const y = corner < 2 ? my : h - bh - my;
  const bg = style === 'sign' ? '#fff8c4' : style === 'label' ? '#ffffff' : hex();
  const fg = style === 'banner' ? '#ffffff' : hex();
  const rot = ri(-6, 6);
  const tspans = txts.map((t, k) => `<text x="${bw / 2}" y="${Math.round(fs_ * 1.1 + k * fs_ * 1.3)}" font-size="${fs_}" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="${fg}" transform="rotate(${ri(-3, 3)} ${bw / 2} ${bh / 2})">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('');
  const noise = Array.from({ length: 4 }, () => `<line x1="${ri(0, bw)}" y1="${ri(0, bh)}" x2="${ri(0, bw)}" y2="${ri(0, bh)}" stroke="${fg}" stroke-width="2" opacity="0.5"/>`).join('');
  const overlay = svgBuf(bw, bh, `<rect x="1" y="1" width="${bw - 2}" height="${bh - 2}" rx="${style === 'label' ? 4 : 10}" fill="${bg}" stroke="#333" stroke-width="2" opacity="0.93"/>${tspans}${noise}`);
  const out = await sharp(buf).composite([{ input: await sharp(overlay).rotate(rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).resize({ width: bw, height: bh, fit: 'fill' }).png().toBuffer(), left: x, top: y }]).webp({ quality: 85 }).toBuffer();
  const names = { ko: '한글', en: '영문', num: '숫자' };
  return { out, bbox: { x, y, w: bw, h: bh }, description: `Garbled ${kind === 'ko' ? 'Korean' : kind === 'en' ? 'English' : 'numeric'} ${style} text ("${txts.join(' / ')}") composited at ${['top-left', 'top-right', 'bottom-left', 'bottom-right'][corner]} corner`, extra: { text_kind: kind, style } };
}

// ---------- 2. object_count_drift ----------
async function objectDrift(i, file) {
  const { buf, w, h } = await loadSrc(file);
  const rw = ri(Math.round(w * 0.16), Math.round(w * 0.28));
  const rh = ri(Math.round(h * 0.16), Math.round(h * 0.28));
  const rx = ri(Math.round(w * 0.2), Math.max(Math.round(w * 0.2), w - rw - Math.round(w * 0.2)));
  const ry = ri(Math.round(h * 0.25), Math.max(Math.round(h * 0.25), h - rh - Math.round(h * 0.2)));
  const mode = i % 2 === 0 ? 'clone' : 'occlude';
  if (mode === 'clone') {
    const patch = await sharp(buf).extract({ left: rx, top: ry, width: rw, height: rh }).toBuffer();
    // 가장자리를 부드럽게 하는 타원 마스크
    const mask = svgBuf(rw, rh, `<ellipse cx="${rw / 2}" cy="${rh / 2}" rx="${rw / 2}" ry="${rh / 2}" fill="#fff"/>`);
    const soft = await sharp(patch).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    const dir = rx + rw * 1.15 + rw <= w ? 1 : -1;
    let cx = clamp(Math.round(rx + dir * rw * 1.1), 0, w - rw);
    let cy = clamp(ry + ri(-10, 10), 0, h - rh);
    const out = await sharp(buf).composite([{ input: soft, left: cx, top: cy }]).webp({ quality: 85 }).toBuffer();
    const ux = Math.min(rx, cx), uy = Math.min(ry, cy);
    const ux2 = Math.max(rx + rw, cx + rw), uy2 = Math.max(ry + rh, cy + rh);
    return { out, bbox: { x: ux, y: uy, w: ux2 - ux, h: uy2 - uy }, description: `Object region (${rx},${ry},${rw}x${rh}) duplicated (+1 clone) shifted to (${cx},${cy})`, extra: { mode, source_region: { x: rx, y: ry, w: rw, h: rh }, clone_region: { x: cx, y: cy, w: rw, h: rh } } };
  }
  // partial occlusion: 영역의 약 절반을 주변색으로 덮고 블러
  const horiz = rnd() < 0.5;
  const mw = horiz ? Math.round(rw * 0.55) : rw, mh = horiz ? rh : Math.round(rh * 0.55);
  const mxp = rx + (rnd() < 0.5 ? 0 : rw - mw), myp = ry + (rnd() < 0.5 ? 0 : rh - mh);
  const around = await sharp(buf).extract({ left: clamp(mxp - 6, 0, w - 4), top: clamp(myp - 6, 0, h - 4), width: 4, height: 4 }).removeAlpha().resize(1, 1, { kernel: 'cubic' }).raw().toBuffer();
  const col = `rgb(${around[0]},${around[1]},${around[2]})`;
  const cover = await sharp(svgBuf(mw, mh, `<rect width="${mw}" height="${mh}" fill="${col}"/>`)).blur(2).png().toBuffer();
  const out = await sharp(buf).composite([{ input: cover, left: mxp, top: myp }]).webp({ quality: 85 }).toBuffer();
  return { out, bbox: { x: rx, y: ry, w: rw, h: rh }, description: `Object region partially erased/occluded (${mw}x${mh} of ${rw}x${rh}) with surrounding color`, extra: { mode, masked_region: { x: mxp, y: myp, w: mw, h: mh } } };
}

// ---------- 3. protagonist_intrusion ----------
async function intrusion(i, file) {
  const { buf, w, h } = await loadSrc(file);
  const intr = pick(intruders);
  const isrc = await loadSrc(intr);
  const cw = ri(Math.round(isrc.w * 0.35), Math.round(isrc.w * 0.55));
  const ch = ri(Math.round(isrc.h * 0.45), Math.round(isrc.h * 0.7));
  const cx = ri(Math.round(isrc.w * 0.15), isrc.w - cw - Math.round(isrc.w * 0.15));
  const cy = ri(0, Math.max(0, Math.round(isrc.h * 0.3)));
  const scale = 0.4 + rnd() * 0.25;
  const tw = Math.round(Math.min(cw * scale, w * 0.5)), th = Math.round(Math.min(ch * scale, h * 0.5));
  const silhouette = i % 3 === 2;
  let frag = sharp(isrc.buf).extract({ left: cx, top: cy, width: cw, height: ch }).resize(tw, th, { fit: 'fill' });
  if (silhouette) frag = frag.modulate({ brightness: 0.15, saturation: 0 });
  const mask = svgBuf(tw, th, `<defs><radialGradient id="g"><stop offset="70%" stop-color="#fff"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><ellipse cx="${tw / 2}" cy="${th / 2}" rx="${tw / 2}" ry="${th / 2}" fill="url(#g)"/>`);
  const fragBuf = await frag.png().toBuffer();
  const masked = await sharp(fragBuf).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const x = ri(0, w - tw), y = ri(Math.round(h * 0.25), Math.max(Math.round(h * 0.25), h - th));
  const yy = clamp(y, 0, h - th);
  const out = await sharp(buf).composite([{ input: masked, left: x, top: yy }]).webp({ quality: 85 }).toBuffer();
  return { out, bbox: { x, y: yy, w: tw, h: th }, description: `${silhouette ? 'Dark silhouette' : 'Fragment'} cropped from ${intr} composited into object-only card`, extra: { intruder_source: intr, silhouette } };
}

// ---------- 4. hazard_artifact_corrupt ----------
async function hazard(i, file) {
  const { buf, w, h } = await loadSrc(file);
  const type = ['hazard_stripes', 'watermark', 'blur_region', 'crop_artifact'][i % 4];
  if (type === 'hazard_stripes') {
    const bh = ri(Math.round(h * 0.12), Math.round(h * 0.2));
    const top = rnd() < 0.5;
    const y = top ? 0 : h - bh;
    let stripes = '';
    for (let k = -bh; k < w + bh; k += 40) stripes += `<polygon points="${k},${bh} ${k + 20},${bh} ${k + 20 + bh},0 ${k + bh},0" fill="#111"/>`;
    const svg = svgBuf(w, bh, `<rect width="${w}" height="${bh}" fill="#ffe000"/>${stripes}`);
    const out = await sharp(buf).composite([{ input: svg, left: 0, top: y }]).webp({ quality: 85 }).toBuffer();
    return { out, bbox: { x: 0, y, w, h: bh }, description: `High-saturation yellow/black hazard stripe band at ${top ? 'top' : 'bottom'} edge`, extra: { corruption_type: type } };
  }
  if (type === 'watermark') {
    const bw = ri(Math.round(w * 0.5), Math.round(w * 0.85)), bh = ri(Math.round(h * 0.15), Math.round(h * 0.3));
    const x = ri(0, w - bw), y = ri(0, h - bh);
    const txt = pick(['SAMPLE', 'WATERMARK', 'COPY', 'DRAFT', 'Sample AI']);
    const fsz = Math.round(bh * 0.5);
    const svg = svgBuf(bw, bh, `<text x="${bw / 2}" y="${bh * 0.65}" font-size="${fsz}" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="#ffffff" fill-opacity="0.55" stroke="#000" stroke-opacity="0.3" stroke-width="2" transform="rotate(${ri(-15, 15)} ${bw / 2} ${bh / 2})">${txt}</text>`);
    const out = await sharp(buf).composite([{ input: svg, left: x, top: y }]).webp({ quality: 85 }).toBuffer();
    return { out, bbox: { x, y, w: bw, h: bh }, description: `Semi-transparent watermark-like overlay "${txt}"`, extra: { corruption_type: type } };
  }
  if (type === 'blur_region') {
    const bw = ri(Math.round(w * 0.25), Math.round(w * 0.5)), bh = ri(Math.round(h * 0.25), Math.round(h * 0.5));
    const x = ri(0, w - bw), y = ri(0, h - bh);
    const region = await sharp(buf).extract({ left: x, top: y, width: bw, height: bh }).blur(ri(12, 20)).toBuffer();
    const out = await sharp(buf).composite([{ input: region, left: x, top: y }]).webp({ quality: 85 }).toBuffer();
    return { out, bbox: { x, y, w: bw, h: bh }, description: 'Severe Gaussian blur applied to a rectangular region', extra: { corruption_type: type } };
  }
  // crop_artifact: 가장자리를 잘라 내고 검은 띠 + 늘어난 줄무늬 남김
  const side = ['left', 'right', 'top', 'bottom'][ri(0, 3)];
  const cut = ri(Math.round(Math.min(w, h) * 0.12), Math.round(Math.min(w, h) * 0.25));
  let bbox, parts = [];
  if (side === 'left' || side === 'right') {
    const x = side === 'left' ? 0 : w - cut;
    const edge = await sharp(buf).extract({ left: side === 'left' ? cut : w - cut - 1, top: 0, width: 1, height: h }).resize(cut, h, { fit: 'fill' }).toBuffer();
    parts.push({ input: edge, left: x, top: 0 });
    bbox = { x, y: 0, w: cut, h };
  } else {
    const y = side === 'top' ? 0 : h - cut;
    const edge = await sharp(buf).extract({ left: 0, top: side === 'top' ? cut : h - cut - 1, width: w, height: 1 }).resize(w, cut, { fit: 'fill' }).toBuffer();
    parts.push({ input: edge, left: 0, top: y });
    bbox = { x: 0, y, w, h: cut };
  }
  const out = await sharp(buf).composite(parts).webp({ quality: 85 }).toBuffer();
  return { out, bbox, description: `Cropping artifact: ${side} edge strip replaced by stretched edge pixels`, extra: { corruption_type: 'crop_artifact', side } };
}

const plan = [
  { cat: 'pseudo_text', fn: pseudoText, pool: generalPool },
  { cat: 'object_count_drift', fn: objectDrift, pool: generalPool },
  { cat: 'protagonist_intrusion', fn: intrusion, pool: cardFiles },
  { cat: 'hazard_artifact_corrupt', fn: hazard, pool: generalPool },
];

const mutations = [];
for (const { cat, fn, pool } of plan) {
  const dir = path.join(HERE, cat);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const srcs = cyclePick(pool, 30);
  for (let i = 0; i < 30; i++) {
    const id = `${cat}_${String(i + 1).padStart(3, '0')}`;
    const r = await fn(i, srcs[i]);
    const rel = `${cat}/${id}.webp`;
    fs.writeFileSync(path.join(HERE, rel), r.out);
    const m = await sharp(r.out).metadata();
    mutations.push({
      id, category: cat, source_file: srcs[i], output_file: rel,
      sha256: crypto.createHash('sha256').update(r.out).digest('hex'),
      image_size: { w: m.width, h: m.height },
      bbox: r.bbox, description: r.description, ...r.extra,
    });
    console.log('생성', id, srcs[i]);
  }
}
fs.writeFileSync(path.join(HERE, 'ground_truth.json'), JSON.stringify({ version: '1.0', generated: new Date().toISOString(), seed: SEED, mutations }, null, 2));
console.log(`완료: ${mutations.length}장`);
