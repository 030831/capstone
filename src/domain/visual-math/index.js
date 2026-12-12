// 시각 수학 도메인 코어 공개 API. UI(F3)·서버 골든 파일(F4)·벤치마크(F5)는 이 파일만 불러온다.
// 순수 ESM — 브라우저와 node --test 가 같은 코드를 쓴다.
export { SPEC, SPEC_SHA256, VERIFIER_VERSION } from './spec.data.js';
export {
  getAsset, resolveSrc, verifiedLibrary, queueFor, regenerationTickets, gatePasses, AssetMissingError,
  defaultRegistry, REQUIRED_GATES, TARGET_LONG_SIDE, DEMO_FAVORITES, REGISTRY_VERSION,
} from './assetRegistry.js';
export { solve, fill, SolveError, SET_SIZE, renderSentence } from './solver.js';
export { verify, buildSpecIndex, problemKey } from './verifier.js';
export { layoutSet, checkLayout, stageFor, DEFAULT_VIEWPORT, SUPPORTED_VIEWPORTS, MIN_OPTION_PX, MIN_OPTION_GAP } from './layoutEngine.js';
export { routeByRule, ROUTER_MODEL, DEFAULT_STANDARD } from './router.js';
export {
  compile, compileWithPlanner, sealSet, validatePlan, canonicalJson, CompileError,
  PLAN_SCHEMA, COMPILER_VERSION, SOLVER_MODEL, MAX_REPLANS,
} from './compiler.js';
export { prescribe, attemptSceneLayout, PRESCRIBER_VERSION, RULE_IDS, MOVES, FORMAL_ENDING } from './prescriber.js';
