// 규칙 라우터(설계서 4-2절). 교사가 쓴 문장·성취기준·관심 사물 이름을 CompileRequest 로 바꾼다.
// LLM 없이 키워드 표와 objects.json 의 한국어 이름 대조만 쓴다. 순수 ESM.
import { SPEC } from './spec.data.js';

export const ROUTER_MODEL = 'rule-router@2';
export const DEFAULT_STANDARD = '[2수학01-07]';
const GENERATED = SPEC.standards.filter((s) => s.generated).map((s) => s.code);
const MAX_FAVORITES = 5;

// 위에서부터 처음 맞는 줄 하나. 더 구체적인 표현을 먼저 둔다.
const KEYWORD_TABLE = [
  { standard: '[6수학01-04]', any: ['10 만들기', '열 만들기', '10이 되', '열이 되', '10을 만들', '열을 만들', '10 만들'] },
  { standard: '[2수학01-08]', any: ['같은 수', '수가 같은', '놓인 모양', '배열이 다른', '모양이 달라도'] },
  { standard: '[2수학01-09]', any: ['가르기', '가른', '갈라', '둘로 나', '나누어 보', '나누기'] },
  { standard: '[4수학01-08]', any: ['더하기', '덧셈', '더해서', '9까지', '아홉까지'] },
  { standard: '[2수학01-10]', any: ['모으기', '모아', '모은', '모으면', '합치'] },
  { standard: '[4수학01-02]', all: [['많은', '적은', '비교', '더 많', '더 적'], ['세어', '세서', '열까지', '열 개', '열개', '10']] },
  { standard: '[2수학01-03]', any: ['많은', '적은', '많고', '비교', '더 많', '더 적'] },
  { standard: '[2수학01-06]', any: ['있고 없', '있다 없', '없는', '없다', '하나와 여러', '여러 개', '한 개와'] },
  { standard: '[4수학01-01]', all: [['세기', '세어', '세는', '몇 개', '개수'], ['열까지', '열 개', '열개', '10']] },
  { standard: '[2수학01-07]', any: ['세기', '세어', '세는', '몇 개', '개수', '다섯까지'] },
  { standard: '[2수학01-02]', any: ['같은 것', '다른 것', '같은 그림', '다른 그림', '같은지', '짝 찾'] },
];

const PARTICLES = ['이랑', '으로', '에서', '처럼', '하고', '까지', '부터', '들을', '들이', '들', '로', '을', '를', '이', '가', '은', '는', '와', '과', '랑', '도', '만', '의', '에'];
const KO_TO_ID = new Map(SPEC.objects.map((o) => [o.ko, o.id]));
const KNOWN_IDS = new Set(SPEC.objects.map((o) => o.id));
const EASY_TO_STD = new Map(SPEC.standards.filter((s) => s.generated).map((s) => [s.easy, s.code]));

function matchByKeywordTable(target) {
  for (const row of KEYWORD_TABLE) {
    if (row.any && row.any.some((k) => target.includes(k))) return { standard: row.standard, reason: `키워드 ${row.any.find((k) => target.includes(k))}` };
    if (row.all && row.all.every((group) => group.some((k) => target.includes(k)))) return { standard: row.standard, reason: `키워드 조합 ${row.all.map((g) => g.find((k) => target.includes(k))).join('+')}` };
  }
  return null;
}

function matchStandard(text) {
  const code = text.match(/\[\d수학\d{2}-\d{2}\]/)?.[0];
  if (code && GENERATED.includes(code)) return { standard: code, reason: `성취기준 코드 ${code}` };

  // 따옴표로 명시한 학습 목표가 있으면 배경 맥락('간식 나누기 활동' 등)보다 먼저 대조한다.
  for (const m of text.matchAll(/['"‘’“”]([^'"‘’“”]{2,32})['"‘’“”]/g)) {
    const quoted = m[1].trim();
    if (EASY_TO_STD.has(quoted)) return { standard: EASY_TO_STD.get(quoted), reason: `따옴표 목표 ${quoted}` };
    const qMatch = matchByKeywordTable(quoted);
    if (qMatch) return qMatch;
  }

  // 수업 배경 표현('간식 나누기 활동', '나눠 주기 전')을 걷어낸 뒤 목표 키워드가 잡히면 그쪽을 우선한다.
  const deframed = text.replace(/(?:교실\s*)?간식\s*나누기\s*(?:활동|시간|수업)|나눠\s*주기\s*(?:전|활동|시간)/g, ' ');
  return matchByKeywordTable(deframed) ?? matchByKeywordTable(text);
}

function matchLevel(text) {
  const m = text.match(/([123])\s*(단계|수준)/);
  if (m) return Number(m[1]);
  if (/(중간\s*(?:단계|수준)|기호[·\s]*연결|수식[·\s]*기호.*연결|두\s*번째\s*단계)/.test(text)) return 2;
  if (/(첫|처음|쉬운|쉽게|시각\s*중심)/.test(text)) return 1;
  if (/(어려운|어렵게|확장|심화)/.test(text)) return 3;
  return null;
}

function matchNMax(text) {
  const words = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
  const toVal = (tok) => (/\d/.test(tok) ? Number(tok) : words[tok]);

  // 1순위: 명시적 상한 제약('최대 5개를 넘지 않도록', '5개 이하', '5개 이내') — 성취기준 제목('열까지 세기')보다 우선
  const explicitPatterns = [
    /최대\s*(\d{1,2}|한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|마리|권|자루|대|송이|그루|장)?/,
    /(\d{1,2}|한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|마리|권|자루|대|송이|그루|장)?\s*(?:이하|이내|를\s*넘지\s*않|을\s*넘지\s*않)/,
  ];
  for (const re of explicitPatterns) {
    const em = text.match(re);
    if (em) {
      const v = toVal(em[1]);
      if (v >= 1 && v <= 10) return v;
    }
  }

  // 2순위: 기존 '~까지 / ~이하' 표현 호환 유지
  const m = text.match(/(\d{1,2}|다섯|여섯|일곱|여덟|아홉|열)\s*(까지|이하)/);
  if (!m) return null;
  const v = toVal(m[1]);
  return v >= 1 && v <= 10 ? v : null;
}

/** 낱말마다 사물 이름과 그대로 맞추고, 안 맞으면 끝의 조사를 떼고 다시 맞춘다(한 글자 이름이 다른 낱말 속에서 잘못 잡히지 않게). */
function matchObjects(text) {
  const out = [];
  for (const raw of text.split(/[\s,.!?·/()[\]'"~]+/).filter(Boolean)) {
    let id = KO_TO_ID.get(raw);
    if (!id) for (const p of PARTICLES) {
      if (raw.length > p.length && raw.endsWith(p) && KO_TO_ID.has(raw.slice(0, -p.length))) { id = KO_TO_ID.get(raw.slice(0, -p.length)); break; }
    }
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * @param {{text?:string, standard?:string, level?:1|2|3, favorites?:string[], seed?:number}} input
 * @returns {import('./compiler.js').CompileRequest & {route:{model:string, reasons:string[]}}}
 */
export function routeByRule(input = {}) {
  const text = typeof input.text === 'string' ? input.text : '';
  const reasons = [];
  let standard = GENERATED.includes(input.standard) ? input.standard : null;
  if (standard) reasons.push(`지정 성취기준 ${standard}`);
  else {
    const m = matchStandard(text);
    if (m) { standard = m.standard; reasons.push(m.reason); }
    else { standard = DEFAULT_STANDARD; reasons.push(`일치 키워드 없음 → 기본 ${DEFAULT_STANDARD}`); }
  }
  const level = [1, 2, 3].includes(input.level) ? input.level : (matchLevel(text) ?? 1);
  const named = matchObjects(text);
  const given = Array.isArray(input.favorites) ? input.favorites.filter((id) => KNOWN_IDS.has(id)) : [];
  const favorites = [...new Set([...given, ...named])].slice(0, MAX_FAVORITES);
  if (named.length) reasons.push(`사물 이름 ${named.join(', ')}`);
  const constraints = {};
  const nMax = matchNMax(text);
  if (nMax !== null) { constraints.nMax = nMax; reasons.push(`수 상한 ${nMax}`); }
  const seed = Number.isInteger(input.seed) ? input.seed : 1;
  return { standard, level, seed, favorites, plan: null, constraints, route: { model: ROUTER_MODEL, reasons } };
}
