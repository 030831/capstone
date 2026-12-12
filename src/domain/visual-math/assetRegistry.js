// 검증된 AI 그림 레지스트리(설계서 4-1절). 순수 ESM — node:*, react, fetch, src/ui, 오프라인 생성 큐 파일을 불러오지 않는다.
// 그림이 없는 사물에 대신 그릴 도형·글자 그림을 돌려주지 않는다. 없으면 AssetMissingError 를 던진다.
import { SPEC } from './spec.data.js';
import { ASSET_RECORDS, AUXILIARY_ASSETS, REGISTRY_VERSION, SAFETY_CARD_SOURCE } from './asset-registry.data.js';

/**
 * @typedef {Object} AssetGate
 * @property {number}  detectedCount   검출기가 센 개체 수. 1 이어야 통과
 * @property {string}  ocrChars        검출된 글자. '' 이어야 통과
 * @property {number}  personScore     0 이어야 통과
 * @property {boolean} vlmNameMatch    VLM 이 고른 이름 = objects.json 의 en
 * @property {string}  gateVersion     예: 'vm-gate-1'
 * @property {number}  attempts        통과까지 생성 횟수
 */
/**
 * @typedef {Object} AssetRecord
 * @property {string}  objectId
 * @property {string}  src        public/ 기준 경로, .webp 만
 * @property {number}  width
 * @property {number}  height
 * @property {boolean} hasAlpha
 * @property {string}  sha256
 * @property {'verified'|'legacy_lowres'} status
 * @property {number}  maxCssPx   floor(max(width,height) / 2)
 * @property {AssetGate|null} gate
 */
/**
 * @typedef {Object} QueueTicket
 * @property {string} objectId
 * @property {string} en
 * @property {512}    targetLongSide
 * @property {'P0'|'P1'|'P2'} priority
 * @property {string[]} requiredGates
 */

export { REGISTRY_VERSION, AUXILIARY_ASSETS, SAFETY_CARD_SOURCE };
export const TARGET_LONG_SIDE = 512;
export const REQUIRED_GATES = Object.freeze(['detectedCount==1', 'ocrChars==""', 'personScore==0', 'vlmNameMatch', 'hasAlpha', 'longSide>=512']);
/** 시연에서 관심 사물로 쓰는 사물(잠긴 검사기의 표준 관심 사물 조건과 같음) → 큐 우선순위 P1 */
export const DEMO_FAVORITES = Object.freeze(['puppy', 'car', 'apple', 'ball', 'flower']);
/** objects.json 밖이지만 그림이 필요한 보조 사물 */
const EXTRA_OBJECTS = Object.freeze({ counter_chip: Object.freeze({ en: 'a single round flat counting chip' }) });

const BY_ID = new Map(ASSET_RECORDS.map((r) => [r.objectId, r]));
const OBJECT_EN = new Map(SPEC.objects.map((o) => [o.id, o.en]));
const OBJECT_ORDER = SPEC.objects.map((o) => o.id);
const LEGACY_IDS = new Set(ASSET_RECORDS.filter((r) => r.status === 'legacy_lowres').map((r) => r.objectId));

export class AssetMissingError extends Error {
  constructor(objectId) {
    super(`등록된 그림이 없음: ${objectId}`);
    this.name = 'AssetMissingError';
    this.objectId = objectId;
  }
}

/** @returns {AssetRecord|null} */
export function getAsset(objectId) {
  return BY_ID.get(objectId) ?? null;
}

/** @returns {string} 등록된 .webp 경로. 없으면 AssetMissingError */
export function resolveSrc(objectId) {
  const rec = BY_ID.get(objectId);
  if (!rec) throw new AssetMissingError(objectId);
  return rec.src;
}

/** 컴파일에 쓸 수 있는 사물 id (objects.json 순서). allowLegacy 기본값 true: 오늘 실존하는 저해상도 8종도 쓴다. */
export function verifiedLibrary({ allowLegacy = true } = {}) {
  return OBJECT_ORDER.filter((id) => {
    const rec = BY_ID.get(id);
    return rec && (rec.status === 'verified' || (allowLegacy && rec.status === 'legacy_lowres'));
  });
}

/** 레코드가 verified 조건(긴 변 512 이상·투명 배경·게이트 6개)을 실제로 만족하는지 */
export function gatePasses(rec) {
  if (!rec || !rec.gate) return false;
  const g = rec.gate;
  return g.detectedCount === 1 && g.ocrChars === '' && g.personScore === 0 && g.vlmNameMatch === true
    && typeof g.gateVersion === 'string' && g.gateVersion.startsWith('vm-gate-')
    && Number.isInteger(g.attempts) && g.attempts >= 1
    && rec.hasAlpha === true && Math.max(rec.width, rec.height) >= TARGET_LONG_SIDE;
}

function enOf(objectId) {
  return OBJECT_EN.get(objectId) ?? EXTRA_OBJECTS[objectId]?.en ?? null;
}

function priorityOf(objectId) {
  if (LEGACY_IDS.has(objectId) || objectId in EXTRA_OBJECTS) return 'P0';
  if (DEMO_FAVORITES.includes(objectId)) return 'P1';
  return 'P2';
}

function ticket(objectId, priority) {
  return { objectId, en: enOf(objectId), targetLongSide: TARGET_LONG_SIDE, priority, requiredGates: [...REQUIRED_GATES] };
}

/** 등록되지 않은 id 만 생성 요청표로 만든다. 모르는 id(그림 설명이 없는 것)는 넣지 않는다. 순서: 우선순위 → 입력 순서 */
export function queueFor(objectIds) {
  const seen = new Set();
  const out = [];
  for (const id of objectIds) {
    if (seen.has(id) || BY_ID.has(id) || enOf(id) === null) continue;
    seen.add(id);
    out.push(ticket(id, priorityOf(id)));
  }
  const rank = { P0: 0, P1: 1, P2: 2 };
  return out.map((t, i) => [t, i]).sort((a, b) => rank[a[0].priority] - rank[b[0].priority] || a[1] - b[1]).map(([t]) => t);
}

/** P0 재생성 요청: 저해상도로 등록된 사물 + 보조 사물(counter_chip) */
export function regenerationTickets() {
  return [...ASSET_RECORDS.filter((r) => r.status === 'legacy_lowres').map((r) => ticket(r.objectId, 'P0')),
    ...Object.keys(EXTRA_OBJECTS).filter((id) => !BY_ID.has(id)).map((id) => ticket(id, 'P0'))];
}

/** 레이아웃 엔진에 넘기는 기본 레지스트리 포트 */
export const defaultRegistry = Object.freeze({ getAsset, resolveSrc });
