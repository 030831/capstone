// 하이브리드 시각 수학 컴파일러(설계서 4-2절).
// LLM 은 계획(DSL 힌트)만 내고, 문제의 수·정답·좌표는 결정론 솔버·검증기·배치 엔진이 확정한다.
// 검증을 통과하지 못한 계획은 반례를 붙여 최대 2회 다시 받고, 그래도 실패하면 결정론 솔버 결과를 쓴다.
// 위반이 남은 세트는 어떤 경로로도 반환하지 않는다(CompileError).
// 순수 ESM — node:*, react, fetch 를 쓰지 않는다. 해시는 globalThis.crypto.subtle 만 쓴다.
import { SPEC, SPEC_SHA256, VERIFIER_VERSION } from './spec.data.js';
import { verifiedLibrary, getAsset, defaultRegistry } from './assetRegistry.js';
import { solve, fill, SolveError } from './solver.js';
import { verify } from './verifier.js';
import { layoutSet, DEFAULT_VIEWPORT } from './layoutEngine.js';
import { routeByRule } from './router.js';

/**
 * @typedef {Object} CompileRequest
 * @property {string}   standard
 * @property {1|2|3}    level
 * @property {number}   seed
 * @property {string[]} favorites
 * @property {string[]} [library]
 * @property {PlanHint|null} [plan]
 * @property {{nMax?:number, asks?:string[], avoidObjects?:string[]}} [constraints]
 * @property {{w:number,h:number,dpr:number}} [viewport]
 * @property {'verified'|'logic-only'} [assetPolicy]
 */
/**
 * @typedef {Object} PlanHint
 * @property {'llm'|'rule'} source
 * @property {string} model
 * @property {Array<{index:number, mainObj?:string, n?:number}>} problems
 * @property {string} rationale
 */
/**
 * @typedef {Object} VisualProblemSetDSL
 * @property {string} standard
 * @property {1|2|3} level
 * @property {number} seed
 * @property {string[]} favorites
 * @property {string[]} library
 * @property {Array<object>} problems   정확히 8개
 */
/**
 * @typedef {Object} CompiledSet
 * @property {VisualProblemSetDSL} dsl
 * @property {object[]} layout
 * @property {{passed:true, verifierVersion:string, violations:[], layoutViolations:[], renderScaleLog:object[]}} report
 * @property {{planner:'rule'|'llm', model:string, attempts:number, fallbackUsed:boolean, relaxed:string[], queued:string[],
 *             dslSha256:string|null, specSha256:Record<string,string>, compilerVersion:string}} provenance
 */

export const COMPILER_VERSION = 'vm-compiler-1';
export const SOLVER_MODEL = 'deterministic-solver@1';
export const MAX_REPLANS = 2;
const RELAX_ORDER = ['avoidObjects', 'asks', 'nMax'];
const GENERATED = SPEC.standards.filter((s) => s.generated).map((s) => s.code);
const OBJECT_IDS = SPEC.objects.map((o) => o.id);
const KNOWN = new Set(OBJECT_IDS);

export class CompileError extends Error {
  /** code: BAD_REQUEST | UNSATISFIABLE | VERIFY_FAILED */
  constructor(code, message, details = null) {
    super(message);
    this.name = 'CompileError';
    this.code = code;
    this.details = details;
  }
}

/** LLM 플래너 출력 스키마(설계서 4-2절과 같음) */
export const PLAN_SCHEMA = Object.freeze({
  $id: 'neulbom/visual-math/plan.schema.json',
  type: 'object',
  additionalProperties: false,
  required: ['standard', 'level', 'favorites', 'constraints', 'problems', 'rationale'],
  properties: {
    standard: { enum: GENERATED },
    level: { enum: [1, 2, 3] },
    favorites: { type: 'array', items: { type: 'string' }, maxItems: 5, uniqueItems: true },
    constraints: {
      type: 'object', additionalProperties: false,
      properties: {
        nMax: { type: 'integer', minimum: 1, maximum: 10 },
        asks: { type: 'array', items: { enum: ['more', 'less', 'fewer', 'same', 'different', 'none', 'one', 'some', 'many'] } },
        avoidObjects: { type: 'array', items: { type: 'string' } },
      },
    },
    problems: {
      type: 'array', maxItems: 8,
      items: {
        type: 'object', additionalProperties: false, required: ['index'],
        properties: {
          index: { type: 'integer', minimum: 0, maximum: 7 },
          mainObj: { type: 'string' },
          n: { type: 'integer', minimum: 0, maximum: 10 },
        },
      },
    },
    rationale: { type: 'string', maxLength: 200 },
  },
});

// 위 스키마에서 쓰는 키워드만 다루는 작은 검사기
function typeOk(type, v) {
  if (type === 'object') return v !== null && typeof v === 'object' && !Array.isArray(v);
  if (type === 'array') return Array.isArray(v);
  if (type === 'string') return typeof v === 'string';
  if (type === 'integer') return Number.isInteger(v);
  return true;
}
function validateSchema(schema, v, path, out) {
  if (schema.type && !typeOk(schema.type, v)) { out.push({ rule: 'SCHEMA', where: path, msg: `${schema.type} 가 아님` }); return; }
  if (schema.enum && !schema.enum.includes(v)) out.push({ rule: 'SCHEMA', where: path, msg: `허용 값이 아님: ${JSON.stringify(v)}` });
  if (schema.type === 'integer') {
    if (schema.minimum != null && v < schema.minimum) out.push({ rule: 'SCHEMA', where: path, msg: `${v} < ${schema.minimum}` });
    if (schema.maximum != null && v > schema.maximum) out.push({ rule: 'SCHEMA', where: path, msg: `${v} > ${schema.maximum}` });
  }
  if (schema.type === 'string' && schema.maxLength != null && v.length > schema.maxLength) out.push({ rule: 'SCHEMA', where: path, msg: `길이 ${v.length} > ${schema.maxLength}` });
  if (schema.type === 'array') {
    if (schema.maxItems != null && v.length > schema.maxItems) out.push({ rule: 'SCHEMA', where: path, msg: `항목 ${v.length}개 > ${schema.maxItems}` });
    if (schema.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) out.push({ rule: 'SCHEMA', where: path, msg: '겹치는 항목' });
    if (schema.items) v.forEach((x, i) => validateSchema(schema.items, x, `${path}[${i}]`, out));
  }
  if (schema.type === 'object') {
    for (const k of schema.required ?? []) if (!(k in v)) out.push({ rule: 'SCHEMA', where: path, msg: `필수 칸 없음: ${k}` });
    if (schema.additionalProperties === false) for (const k of Object.keys(v)) if (!(k in (schema.properties ?? {}))) out.push({ rule: 'SCHEMA', where: path, msg: `정해지지 않은 칸: ${k}` });
    for (const [k, sub] of Object.entries(schema.properties ?? {})) if (k in v) validateSchema(sub, v[k], `${path}.${k}`, out);
  }
}
/** @returns {Array<{rule:'SCHEMA', where:string, msg:string}>} */
export function validatePlan(plan) {
  const out = [];
  validateSchema(PLAN_SCHEMA, plan, 'plan', out);
  if (out.length === 0) {
    for (const id of plan.favorites) if (!KNOWN.has(id)) out.push({ rule: 'SCHEMA', where: 'plan.favorites', msg: `objects.json 에 없는 사물: ${id}` });
    const idx = plan.problems.map((p) => p.index);
    if (new Set(idx).size !== idx.length) out.push({ rule: 'SCHEMA', where: 'plan.problems', msg: '같은 index 가 둘 이상' });
  }
  return out;
}

const hasAsset = (id) => getAsset(id) !== null;
const byObjectOrder = (ids) => OBJECT_IDS.filter((id) => ids.has(id));

function normalizeRequest(request) {
  if (!request || typeof request !== 'object') throw new CompileError('BAD_REQUEST', '요청이 객체가 아님');
  const { standard, level, seed } = request;
  if (!GENERATED.includes(standard)) throw new CompileError('BAD_REQUEST', `만드는 성취기준이 아님: ${standard}`);
  if (![1, 2, 3].includes(level)) throw new CompileError('BAD_REQUEST', `수준은 1, 2, 3 가운데 하나: ${level}`);
  if (!Number.isSafeInteger(seed) || seed < 0) throw new CompileError('BAD_REQUEST', `씨앗은 0 이상의 안전한 정수(0..Number.MAX_SAFE_INTEGER): ${seed}`);
  const favorites = Array.isArray(request.favorites) ? [...request.favorites] : [];
  if (favorites.length > 5 || new Set(favorites).size !== favorites.length || favorites.some((id) => !KNOWN.has(id))) {
    throw new CompileError('BAD_REQUEST', `관심 사물은 objects.json 의 id 0~5개(겹침 없음): ${JSON.stringify(favorites)}`);
  }
  const assetPolicy = request.assetPolicy ?? 'verified';
  if (!['verified', 'logic-only'].includes(assetPolicy)) throw new CompileError('BAD_REQUEST', `모르는 assetPolicy: ${assetPolicy}`);
  let library = Array.isArray(request.library) ? [...request.library] : assetPolicy === 'verified' ? verifiedLibrary({ allowLegacy: true }) : [...OBJECT_IDS];
  if (library.some((id) => !KNOWN.has(id)) || new Set(library).size !== library.length) throw new CompileError('BAD_REQUEST', 'library 는 objects.json 의 id 목록(겹침 없음)');
  let queued = [];
  if (assetPolicy === 'verified') {
    queued = byObjectOrder(new Set([...favorites, ...library].filter((id) => !hasAsset(id))));
    library = library.filter(hasAsset);
  }
  const c = request.constraints ?? {};
  const constraints = {};
  if (c.nMax != null) constraints.nMax = c.nMax;
  // 설계서 스키마의 'less' 는 잠긴 스펙의 'fewer' 와 같은 뜻이다.
  if (Array.isArray(c.asks) && c.asks.length) constraints.asks = [...new Set(c.asks.map((a) => (a === 'less' ? 'fewer' : a)))];
  if (Array.isArray(c.avoidObjects) && c.avoidObjects.length) constraints.avoidObjects = [...c.avoidObjects];
  const viewport = { ...DEFAULT_VIEWPORT, ...(request.viewport ?? {}) };
  return { standard, level, seed, favorites, library, constraints, viewport, assetPolicy, queued, plan: request.plan ?? null, routeModel: request.route?.model ?? null };
}

function evaluate(dsl, norm) {
  const v = verify(dsl);
  if (!v.passed) return { passed: false, violations: v.violations, layoutViolations: [], layout: null, renderScaleLog: [] };
  const lay = layoutSet(dsl, norm.viewport, defaultRegistry);
  return { passed: lay.layoutViolations.length === 0, violations: [], layoutViolations: lay.layoutViolations, layout: lay.layout, renderScaleLog: lay.renderScaleLog };
}

function compiledSet(dsl, ev, provenance) {
  return {
    dsl,
    layout: ev.layout,
    report: { passed: true, verifierVersion: VERIFIER_VERSION, violations: [], layoutViolations: [], renderScaleLog: ev.renderScaleLog },
    provenance: { ...provenance, dslSha256: null, specSha256: { ...SPEC_SHA256 }, compilerVersion: COMPILER_VERSION },
  };
}

const solverInput = (norm, constraints, favorites = norm.favorites) => ({
  standard: norm.standard,
  level: norm.level,
  seed: norm.seed,
  favorites,
  library: norm.library,
  constraints,
});

/** 계획 없이 솔버로 만들고, 제약 때문에 풀 수 없으면 avoidObjects → 주 사물 불가 관심 사물 → asks → nMax 순으로 하나씩 푼다. */
function solveWithRelax(norm) {
  let constraints = { ...norm.constraints };
  let favorites = [...norm.favorites];
  const relaxed = [];
  for (;;) {
    let failure;
    let lastSolveErr = null;
    try {
      const dsl = solve(solverInput(norm, constraints, favorites));
      const ev = evaluate(dsl, norm);
      if (ev.passed) return { dsl, ev, relaxed };
      failure = new CompileError('VERIFY_FAILED', '솔버 결과가 검증을 통과하지 못함', {
        queued: norm.queued,
        violations: [...ev.violations, ...ev.layoutViolations],
      });
    } catch (e) {
      if (!(e instanceof SolveError)) throw e;
      lastSolveErr = e;
      failure = new CompileError(
        e.code === 'BAD_REQUEST' ? 'BAD_REQUEST' : 'UNSATISFIABLE',
        e.message,
        e.code === 'BAD_REQUEST' ? null : { queued: norm.queued }
      );
      if (e.code === 'BAD_REQUEST') throw failure;
    }

    if (lastSolveErr?.code === 'FAVORITE_UNUSABLE' && !('avoidObjects' in constraints)) {
      const dropSet = new Set(lastSolveErr.objectIds ?? []);
      const removed = favorites.filter((id) => dropSet.has(id));
      if (removed.length > 0) {
        favorites = favorites.filter((id) => !dropSet.has(id));
        for (const id of removed) relaxed.push(`favorites:${id}`);
        continue;
      }
    }

    const next = RELAX_ORDER.find((k) => k in constraints);
    if (!next) throw failure;
    const { [next]: _dropped, ...rest } = constraints;
    constraints = rest;
    relaxed.push(next);
  }
}

/** 계획을 채워 검증한다. 통과하면 {dsl, ev}, 아니면 {feedback} */
function tryPlan(norm, plan) {
  try {
    const dsl = fill(solverInput(norm, norm.constraints), plan);
    const ev = evaluate(dsl, norm);
    if (ev.passed) return { dsl, ev };
    return { violations: [...ev.violations, ...ev.layoutViolations], stage: ev.violations.length ? 'verify' : 'layout' };
  } catch (e) {
    if (!(e instanceof SolveError)) throw e;
    return { violations: [{ rule: 'SOLVE', where: '세트', msg: e.message }], stage: 'solve' };
  }
}

/**
 * 동기 컴파일(규칙·솔버 경로). request.plan 이 있으면 먼저 채워 보고, 위반이면 솔버로 대체한다(fallbackUsed).
 * @param {CompileRequest} request
 * @returns {CompiledSet}
 */
export function compile(request) {
  const norm = normalizeRequest(request);
  const plan = norm.plan;
  const planner = plan?.source === 'llm' ? 'llm' : 'rule';
  const model = plan?.model ?? norm.routeModel ?? SOLVER_MODEL;
  if (plan) {
    const r = tryPlan(norm, plan);
    if (r.dsl) return compiledSet(r.dsl, r.ev, { planner, model, attempts: 1, fallbackUsed: false, relaxed: [], queued: norm.queued });
  }
  const { dsl, ev, relaxed } = solveWithRelax(norm);
  return compiledSet(dsl, ev, { planner, model, attempts: 1, fallbackUsed: Boolean(plan), relaxed, queued: norm.queued });
}

/**
 * LLM 플래너를 주입한 컴파일. planner: (input, feedback|null) => Promise<PlanResult>, planner.model(선택) 은 모델 이름.
 * 첫 계획 1회 + 위반 반례를 붙인 재계획 최대 2회. 그래도 실패하면 결정론 솔버로 대체한다.
 * @param {{text?:string, standard?:string, level?:1|2|3, favorites?:string[], seed:number}} input
 * @returns {Promise<CompiledSet>}
 */
export async function compileWithPlanner(input, planner) {
  const base = routeByRule(input);
  const model = typeof planner?.model === 'string' ? planner.model : 'planner-port';
  let feedback = null;
  let attempts = 0;
  for (let attempt = 0; attempt <= MAX_REPLANS; attempt++) {
    attempts++;
    let result;
    try {
      result = await planner(input, feedback);
    } catch (e) {
      feedback = { attempt: attempt + 1, stage: 'planner', violations: [{ rule: 'PLANNER', where: 'planner', msg: String(e?.message ?? e) }] };
      continue;
    }
    const schemaErrors = validatePlan(result);
    if (schemaErrors.length) { feedback = { attempt: attempt + 1, stage: 'schema', violations: schemaErrors }; continue; }
    let norm;
    try {
      norm = normalizeRequest({ ...base, standard: result.standard, level: result.level, favorites: result.favorites, constraints: result.constraints, plan: null });
    } catch (e) {
      if (!(e instanceof CompileError)) throw e;
      feedback = { attempt: attempt + 1, stage: 'schema', violations: [{ rule: 'SCHEMA', where: 'plan', msg: e.message }] };
      continue;
    }
    const r = tryPlan(norm, { source: 'llm', model, problems: result.problems, rationale: result.rationale });
    if (r.dsl) return compiledSet(r.dsl, r.ev, { planner: 'llm', model, attempts, fallbackUsed: false, relaxed: [], queued: norm.queued });
    feedback = { attempt: attempt + 1, stage: r.stage, violations: r.violations };
  }
  const fallback = compile({ ...base, plan: null });
  return { ...fallback, provenance: { ...fallback.provenance, planner: 'llm', model, attempts, fallbackUsed: true } };
}

/** 키를 정렬한 JSON(해시 입력이 키 순서에 흔들리지 않게) */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** provenance.dslSha256 을 채운 새 CompiledSet 을 돌려준다(원본은 바꾸지 않음). */
export async function sealSet(compiled) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new CompileError('BAD_REQUEST', 'globalThis.crypto.subtle 를 쓸 수 없는 환경');
  const bytes = new TextEncoder().encode(canonicalJson(compiled.dsl));
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  return { ...compiled, provenance: { ...compiled.provenance, dslSha256: hex } };
}
