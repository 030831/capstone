// public/art 의 실제 .webp 파일을 sharp 로 재서 시각 수학 그림 레지스트리를 만든다.
// 출력 1: src/domain/visual-math/asset-registry.data.js (코어가 실행 중에 읽는 유일한 그림 정보)
// 출력 2: src/domain/visual-math/asset-queue.json        (오프라인 그림 생성 파이프라인 입력. 코어는 import 하지 않는다)
//
// 등록 규칙(설계서 4-1절)
//   1) objects.json 의 art 가 가리키는 public/art/<파일>.webp
//        긴 변 >= 512 · 투명 배경 · 게이트 6개 통과 → verified, 그 밖 → legacy_lowres(게이트 null)
//   2) public/art/vm/<objectId>.webp (게이트 6개를 통과한 새 그림. 폴더가 없으면 건너뜀)
//        public/art/vm/gate-records.json 의 게이트 기록이 6개 전부 통과일 때만 verified 로 등록하고 1)을 대신한다.
//   3) 그 밖의 public/art/*.webp 는 사물 레지스트리가 아니라 보조 그림 목록(bundle·backdrop·mascot)으로만 적는다.
//   4) 안전 카드(public/art/cards)는 기존 매니페스트를 그대로 참조하고 다시 등록하지 않는다.
// 쓰는 법: node scripts/visual-math/build-asset-registry.mjs
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const CORE = join(ROOT, 'src/domain/visual-math');
const ART = join(ROOT, 'public/art');
const VM = join(ART, 'vm');
const TARGET_LONG_SIDE = 512;
const GATE_VERSION_PREFIX = 'vm-gate-';

const objects = JSON.parse(readFileSync(join(CORE, 'spec/objects.json'), 'utf8'));
const objectById = new Map(objects.map((o) => [o.id, o]));

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

async function measure(absPath) {
  const buf = readFileSync(absPath);
  const meta = await sharp(buf).metadata();
  if (meta.format !== 'webp') throw new Error(`webp 가 아님: ${absPath} (${meta.format})`);
  return { width: meta.width, height: meta.height, hasAlpha: Boolean(meta.hasAlpha), sha256: sha256(buf) };
}

function gatePasses(gate, m) {
  if (!gate || typeof gate !== 'object') return false;
  return gate.detectedCount === 1
    && gate.ocrChars === ''
    && gate.personScore === 0
    && gate.vlmNameMatch === true
    && typeof gate.gateVersion === 'string' && gate.gateVersion.startsWith(GATE_VERSION_PREFIX)
    && Number.isInteger(gate.attempts) && gate.attempts >= 1
    && m.hasAlpha === true
    && Math.max(m.width, m.height) >= TARGET_LONG_SIDE;
}

function record(objectId, src, m, gate) {
  const longSide = Math.max(m.width, m.height);
  const verified = gate !== null && gatePasses(gate, m);
  return {
    objectId,
    src,
    width: m.width,
    height: m.height,
    hasAlpha: m.hasAlpha,
    sha256: m.sha256,
    status: verified ? 'verified' : 'legacy_lowres',
    maxCssPx: Math.floor(longSide / 2),
    gate: verified ? gate : null,
  };
}

const records = new Map();
const usedRootFiles = new Set();

// 1) objects.json 의 art
for (const o of objects) {
  if (!o.art) continue;
  const abs = join(ART, o.art);
  if (!existsSync(abs)) throw new Error(`objects.json 의 art 파일이 없음: ${o.id} → ${o.art}`);
  usedRootFiles.add(o.art);
  records.set(o.id, record(o.id, `/art/${o.art}`, await measure(abs), null));
}

// 2) public/art/vm (게이트 통과 새 그림)
const skippedVm = [];
if (existsSync(VM)) {
  const gatePath = join(VM, 'gate-records.json');
  const gates = existsSync(gatePath) ? JSON.parse(readFileSync(gatePath, 'utf8')) : {};
  for (const file of readdirSync(VM).filter((f) => f.endsWith('.webp')).sort()) {
    const objectId = file.replace(/\.webp$/, '');
    if (!objectById.has(objectId)) { skippedVm.push(`${file}: objects.json 에 없는 id`); continue; }
    const m = await measure(join(VM, file));
    const gate = gates[objectId] ?? null;
    if (!gatePasses(gate, m)) { skippedVm.push(`${file}: 게이트 6개 미통과`); continue; }
    records.set(objectId, record(objectId, `/art/vm/${file}`, m, gate));
  }
}

// 3) 보조 그림
const KIND_RULES = [
  [/^(bag_|pencil_bundle_|cupnoodle_pack_|juice_pack_|egg_carton_)/, 'bundle'],
  [/^(scene_|table_wood|shelf|counter|box_)/, 'backdrop'],
  [/^mascot_/, 'mascot'],
];
const auxiliary = [];
for (const file of readdirSync(ART).filter((f) => f.endsWith('.webp')).sort()) {
  if (usedRootFiles.has(file)) continue;
  const kind = KIND_RULES.find(([re]) => re.test(file))?.[1] ?? 'unclassified';
  auxiliary.push({ src: `/art/${file}`, kind, ...(await measure(join(ART, file))) });
}

const ordered = objects.map((o) => records.get(o.id)).filter(Boolean);
const safetyManifest = 'src/ui/picture/visual_cards_manifest.json';
if (!existsSync(join(ROOT, safetyManifest))) throw new Error(`안전 카드 매니페스트가 없음: ${safetyManifest}`);

const dataJs = `// 이 파일은 scripts/visual-math/build-asset-registry.mjs 가 sharp 실측으로 만든다. 손으로 고치지 않는다.
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

export const REGISTRY_VERSION = 'vm-registry-1';

/** 사물 그림(objects.json 의 id 기준). verified 또는 legacy_lowres 만 들어 있다. */
export const ASSET_RECORDS = deepFreeze(${JSON.stringify(ordered, null, 2)});

/** 사물 레지스트리에 넣지 않는 보조 그림(묶음·배경·마스코트). 컴파일러는 쓰지 않는다. */
export const AUXILIARY_ASSETS = deepFreeze(${JSON.stringify(auxiliary, null, 2)});

/** 안전 카드는 기존 매니페스트를 그대로 참조한다(중복 등록 없음). */
export const SAFETY_CARD_SOURCE = deepFreeze(${JSON.stringify({ domain: 'safety', manifest: safetyManifest })});
`;
writeFileSync(join(CORE, 'asset-registry.data.js'), dataJs, 'utf8');

// 큐: 레지스트리 모듈의 규칙(queueFor, regenerationTickets)을 그대로 써서 만든다.
const registry = await import(pathToFileURL(join(CORE, 'assetRegistry.js')).href);
const unregistered = objects.map((o) => o.id).filter((id) => !records.has(id));
const tickets = [...registry.regenerationTickets(), ...registry.queueFor(unregistered)];
const counts = { P0: 0, P1: 0, P2: 0 };
for (const t of tickets) counts[t.priority]++;
const queue = {
  version: 'vm-queue-1',
  note: '오프라인 그림 생성 파이프라인 입력. 게이트 6개를 통과한 파일을 public/art/vm/<objectId>.webp 에 두고 build-asset-registry.mjs 를 다시 돌리면 레지스트리로 승격된다.',
  targetLongSide: TARGET_LONG_SIDE,
  counts: { ...counts, total: tickets.length },
  tickets,
};
writeFileSync(join(CORE, 'asset-queue.json'), JSON.stringify(queue, null, 2) + '\n', 'utf8');

const status = { verified: 0, legacy_lowres: 0 };
for (const r of ordered) status[r.status]++;
console.log(`asset-registry.data.js: 사물 ${ordered.length}개 (verified ${status.verified}, legacy_lowres ${status.legacy_lowres}), 보조 ${auxiliary.length}개`);
console.log(`asset-queue.json: P0 ${counts.P0} · P1 ${counts.P1} · P2 ${counts.P2} · 합 ${tickets.length}`);
if (skippedVm.length) console.log('vm 폴더에서 등록하지 않은 파일:\n  ' + skippedVm.join('\n  '));
