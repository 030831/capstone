// 집 PC 게이트를 통과한 PNG → public/art/cards/*.webp 변환 + visual_cards_manifest.json 작성.
//   node experiments/visual-pipeline/build_manifest.mjs <raw_png 폴더> <cards_state.json> [cards_v2_state.json ...]
// 뒤에 준 상태 파일이 앞의 같은 cardId 를 덮어쓴다(v2 상황·시범 삽화가 v1 을 대체).
// 채택 규칙: 시도 순서대로 보아 'OCR 게이트 v2'(Florence 글자 검출 ∧ Qwen3-VL 글자 있음 또는 영문·한글 2자 이상 연속일 때만 불합격)를
// 포함한 모든 게이트를 처음 통과한 시도. gpuSeconds 는 그 시도까지의 합(시드 호핑이 거기서 멈췄을 것이므로).
// raw_png 폴더에는 집 PC out/ 아래 파일이 같은 상대 경로(tier1/<id>__a<n>.png)로 있어야 한다.
// 게이트를 통과하지 못한 카드는 그림을 넣지 않고 status: "fallback_svg" 로 기록한다(학생 화면은 안전 SVG 로 폴백).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [rawDir, ...stateFiles] = process.argv.slice(2);
if (!rawDir || !stateFiles.length) throw new Error('사용법: build_manifest.mjs <raw_png 폴더> <cards_state.json> [v2...]');

function ocrV2Bad(a) {
  const ch = a.gate.ocr_chars;
  if (!ch) return false;
  return Boolean(a.vlm_text?.yes) || /[A-Za-z가-힣]{2,}/.test(ch);
}
function passV2(a) {
  const g = a.gate;
  return !ocrV2Bad(a) && g.harm_ok && g.target_ok && g.person_ok && g.vlm_ok;
}
const map = JSON.parse(fs.readFileSync(path.join(root, 'src/ui/picture/fact_visual_map.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'experiments/visual-pipeline/anchor.lock.json'), 'utf8'));
const outDir = path.join(root, 'public/art/cards');
fs.mkdirSync(outDir, { recursive: true });

const manifestPaths = [
  path.join(root, 'src/ui/picture/visual_cards_manifest.json'),
  path.join(root, 'server/src/main/resources/visual/visual_cards_manifest.json'),
];
const prev = fs.existsSync(manifestPaths[0]) ? JSON.parse(fs.readFileSync(manifestPaths[0], 'utf8')) : { cards: {} };

const factsOfCard = {};
for (const [fid, e] of Object.entries(map.facts)) {
  for (const o of e.optionCards || []) (factsOfCard[o.cardId] ||= []).push(fid);
}

const cards = { ...prev.cards };
for (const stateFile of stateFiles) {
const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
for (const [jid, r] of Object.entries(state.jobs)) {
  const spec = r.spec;
  if (!['tier1', 'tier1v2', 'tier2', 'tier2v2'].includes(spec.group)) continue;
  const atts = r.attempts.filter((a) => a.gate);
  const pi = atts.findIndex(passV2);
  const used = pi >= 0 ? atts.slice(0, pi + 1) : atts;
  if (!used.length) continue;
  const gpuSeconds = Math.round(used.reduce((s, a) => s + (a.gen_s || 0) + (a.vlm_s || 0) + (a.det_s || 0) + (a.vlm_text?.s || 0), 0) * 10) / 10;
  const base = {
    cardId: jid,
    kind: spec.kind,
    facts: spec.kind === 'card' ? factsOfCard[jid] || [] : [spec.fact],
    attempts: used.length,
    // v1 = Tier-1 첫 판, v2 = 자세·배경색 규칙 판(Tier-1 재생성분과 Tier-2 전부), v2r = Tier-2 에서 4번 불합격 후 프롬프트를 고친 판
    promptVersion: { tier1: 'v1', tier1v2: 'v2', tier2: 'v2', tier2v2: 'v2r' }[spec.group],
    tier: spec.group.startsWith('tier2') ? 2 : 1,
    gpuSeconds,
    anchorSha256: spec.kind === 'card' ? null : lock.sha256,
  };
  if (pi >= 0) {
    const a = atts[pi];
    const src = path.join(rawDir, a.file.replace(/^out[\\/]/, '').replace(/\\/g, '/'));
    const size = spec.kind === 'card' ? 512 : 1024;
    const dst = path.join(outDir, `${jid}.webp`);
    await sharp(src).resize(size, size, { fit: 'cover' }).webp({ quality: 84, effort: 5 }).toFile(dst);
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(dst)).digest('hex');
    const g = a.gate;
    // 앞 판이 모든 시도에서 불합격(fallback_svg)했고 이 판(프롬프트 수정본)이 통과했다면, 앞 판의 실패 기록을 함께 남긴다(수율 정직 보고).
    // 앞 판이 게이트는 통과했지만 육안 검수에서 반려된 경우에도 반려 사유와 앞 판 해시를 남긴다.
    const prior = cards[jid] && cards[jid].promptVersion !== base.promptVersion ? cards[jid] : null;
    const priorInfo = prior ? { promptVersion: prior.promptVersion, status: prior.status, attempts: prior.attempts, gpuSeconds: prior.gpuSeconds, sha256: prior.sha256 } : null;
    cards[jid] = {
      ...base,
      ...(spec.reason || prior?.status === 'fallback_svg' ? { revisionReason: spec.reason || '게이트 4회 불합격' } : {}),
      ...(priorInfo ? { replacedPrior: priorInfo } : {}),
      status: 'gate_passed',
      image: `/art/cards/${jid}.webp`,
      sha256,
      seed: a.seed,
      passedAttempt: a.attempt,
      gateScores: {
        ocrChars: g.ocr_chars,
        ocrSecondOpinionVlmSaysText: a.vlm_text ? a.vlm_text.yes : null,
        person: g.person,
        target: g.target ?? null,
        blood: g.blood,
        vlmAnswer: g.vlm_letter,
        vlmCorrect: g.vlm_correct,
        clipPersonCosToAnchor: a.sim?.clip_person_cos ?? null,
      },
    };
  } else if (r.status !== 'pending' && cards[jid]?.status !== 'gate_passed') {
    // 뒤 판(v2)이 실패해도 앞 판(v1)에서 모든 게이트를 통과한 그림이 있으면 그것을 유지한다(promptVersion 으로 구분).
    const last = atts[atts.length - 1]?.gate || {};
    cards[jid] = { ...base, status: 'fallback_svg', image: null, sha256: null, lastGate: last };
  }
}
}

const sorted = Object.fromEntries(Object.entries(cards).sort(([a], [b]) => a.localeCompare(b)));
const vals = Object.values(sorted);
const manifest = {
  version: map.version,
  anchor: { file: '/art/cards/anchor.webp', sha256Png: lock.sha256 },
  counts: {
    total: vals.length,
    gatePassed: vals.filter((c) => c.status === 'gate_passed').length,
    fallbackSvg: vals.filter((c) => c.status === 'fallback_svg').length,
  },
  cards: sorted,
};
const text = `${JSON.stringify(manifest, null, 2)}\n`;
for (const p of manifestPaths) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}
console.log(JSON.stringify(manifest.counts));
