// 시각 수학 라이브 스튜디오 상태·테마·학생 초기 이력·오답 원인 비계 어댑터
// 모든 문제 세트와 오답 원인 처방은 정적 샘플이 아니라 src/domain/visual-math/ 코어가 실시간 계산한다.
import {
  SPEC,
  compile,
  routeByRule,
  prescribe,
  sealSet,
  getAsset,
  CompileError,
} from '../domain/visual-math/index.js';

export const GENERATIVE_STANDARDS = SPEC.standards.filter((s) => s.generated);

export const OBJECT_META = new Map(SPEC.objects.map((o) => [o.id, o]));

export const DONUT_FLAVOR_SRCS = [
  './art/vm-studio/donut_strawberry.webp',
  './art/vm-studio/donut_choco.webp',
  './art/vm-studio/donut_honey.webp',
  './art/vm-studio/donut_pistachio.webp',
];

export const DRINK_FLAVOR_SRCS = [
  './art/vm-studio/drink_orange.webp',
  './art/vm-studio/drink_strawberry.webp',
];

export const WATERCOLOR_OBJECT_SRCS = {
  kimbap: './art/vm-studio/kimbap_wc.webp',
  cupnoodle: './art/vm-studio/cupnoodle_wc.webp',
  tangerine: './art/vm-studio/tangerine_wc.webp',
  chair: './art/vm-studio/chair_wc.webp',
};

function toRelativeArtSrc(src) {
  if (typeof src === 'string' && src.startsWith('/art/')) {
    return `.${src}`;
  }
  return src;
}

export function isNumeralAllowed(standardCode) {
  const std = GENERATIVE_STANDARDS.find((s) => s.code === standardCode);
  return Boolean(std?.numerals);
}

const KOREAN_NATIVE_COUNTS = {
  0: '없음',
  1: '한',
  2: '두',
  3: '세',
  4: '네',
  5: '다섯',
  6: '여섯',
  7: '일곱',
  8: '여덟',
  9: '아홉',
  10: '열',
};

export function koreanCountPhrase(n, objId) {
  const unit = objectUnit(objId);
  const word = KOREAN_NATIVE_COUNTS[n];
  if (!word) return `${n}${unit}`;
  if (n === 0) return '없음';
  return `${word} ${unit}`;
}

// 공식 3단계 명칭: 시각 중심 → 기호 연결 → 확장
export const LEVEL_LABELS = {
  1: {
    short: '1단계 · 시각 중심',
    badge: '시각 중심',
    chip: '5·10칸 틀',
    actionLabel: '1단계 시각 중심 전환',
    desc: '직관적인 그림 배열과 정렬 틀로 수량을 파악합니다',
  },
  2: {
    short: '2단계 · 기호 연결',
    badge: '기호 연결',
    chip: '10칸 틀·기호',
    actionLabel: '2단계 10칸 틀 전환',
    desc: '10칸 틀에 정리된 그림 구조와 수 기호를 나란히 연결합니다',
  },
  3: {
    short: '3단계 · 확장',
    badge: '확장',
    chip: '자유 배치·확장',
    actionLabel: '3단계 확장 전환',
    desc: '자유롭게 놓인 사물과 수 기호 추론으로 개념을 확장합니다',
  },
};

export const CAUSE_LABELS = {
  COUNT_SEQUENCE: {
    title: '하나씩 짚어 세는 순서가 흔들림',
    tag: '짚어 세기 연습',
    tone: 'warn',
    summary: '사물을 짚는 횟수와 세는 순서가 어긋나 하나 차이 오답이 반복됩니다.',
    proposal: '터치 번호 단서를 켜고 세어 보기',
    guide: '사물을 누를 때마다 번호가 뜨는 세기 단서를 함께 켜 줍니다.',
  },
  LAYOUT_SENSITIVITY: {
    title: '흩어진 그림을 셀 때 중간에 빠뜨림',
    tag: '자유 배치 시선 흔들림',
    tone: 'warn',
    summary: '10칸 틀에서는 4문항 모두 맞혔으나, 자유 배치에서는 시선이 흔들려 오답이 발생했습니다.',
    proposal: '2단계 기호 연결(10칸 틀)로 바꾸어 세어 보기',
    guide: '식탁 위에 10칸 틀을 놓아 다섯 개씩 눈으로 끊어 세도록 지원합니다.',
  },
  RANGE_CEILING: {
    title: '6 이상 큰 수에서 세기 부담이 커짐',
    tag: '6 이상 큰 수 부담',
    tone: 'warn',
    summary: '5 이하에서는 안정적이나 6 이상에서 묶어 세기 부담으로 오답이 늘어납니다.',
    proposal: '5 이하 작은 수 세트로 먼저 성공 경험 쌓기',
    guide: '5 이하의 수 범위에서 묶어 세기 감각을 먼저 단단히 익힙니다.',
  },
  QUESTION_POLARITY: {
    title: '더 많은 쪽과 더 적은 쪽 질문을 헷갈림',
    tag: '많다·적다 방향 혼동',
    tone: 'warn',
    summary: '더 적은 쪽을 물을 때 습관적으로 더 많은 모음을 고르는 경향이 있습니다.',
    proposal: '1단계 시각 중심으로 일대일 비교 단서 켜기',
    guide: '질문 핵심어 읽어 주기와 일대일 짝짓기 비교 단서를 함께 제시합니다.',
  },
  CATEGORY_DISCRIMINATION: {
    title: '비슷하게 생긴 사물 구별을 어려워함',
    tag: '유사 사물 변별 연습',
    tone: 'warn',
    summary: '같은 종류 안의 닮은 사물끼리 비교할 때 모양 구별이 흔들립니다.',
    proposal: '기준 사물을 나란히 두고 모양 비교하기',
    guide: '기준 사물을 보기 옆에 나란히 놓아 모양 차이를 또렷하게 비춥니다.',
  },
  ATTRIBUTE_ATTENTION: {
    title: '같은 것·다른 것 찾기 기준이 흔들림',
    tag: '비교 기준 유지 연습',
    tone: 'warn',
    summary: '같은 것과 다른 것 찾기가 바뀔 때 기준 사물에 대한 주의가 흐트러집니다.',
    proposal: '같은 사물 묶음 테두리 단서와 함께 풀기',
    guide: '같은 사물끼리 묶음 테두리를 먼저 표시해 비교 기준을 분명히 합니다.',
  },
  QUANTITY_CONCEPT: {
    title: '없음·하나·여럿 수량 구별이 헷갈림',
    tag: '수량 경계 구별 연습',
    tone: 'warn',
    summary: '비어 있는 칸과 한 개·여러 개의 수량 구분이 아직 단단하지 않습니다.',
    proposal: '빈 트레이와 채운 트레이 대비해 보기',
    guide: '빈 트레이·한 개·여러 개 트레이를 나란히 놓아 시각 대비를 높입니다.',
  },
  PROMPT_DEPENDENCE: {
    title: '시범 안내를 기다렸다 고르는 편임',
    tag: '스스로 고르기 연습',
    tone: 'warn',
    summary: '정답에 도달하지만 시범 안내 비중이 높아 스스로 확정하는 연습이 필요합니다.',
    proposal: '한 단계 친숙한 구성에서 스스로 확정하기',
    guide: '친숙한 시각 단서에서 시범 없이 스스로 고르는 경험을 늘립니다.',
  },
  NONE: {
    title: '스스로 안정적으로 풀어 다음 단계 준비됨',
    tag: '다음 단계 준비 완료',
    tone: 'ready',
    summary: '시범 도움 없이 첫 시도에 안정적으로 해결해 다음 단계로 나아갈 준비가 되었습니다.',
    proposal: '다음 단계로 올려 확장 문제 도전하기',
    guide: '다음 단계로 올려 자유 배치와 수 기호 연결로 자연스럽게 이어 갑니다.',
  },
};

export const MOVE_LABELS = {
  step_up: '다음 단계 확장',
  hold: '같은 단계 유지',
  hold_restructure: '2단계 기호 연결(10칸 틀) 전환',
  step_down: '1단계 시각 중심 강화',
};

/**
 * 2단계(기호 연결) 및 3단계(확장)에서 그림 구조와 수 기호를 잇는 연결 다리 문자열을 만든다.
 * 정답 숫자를 직접 노출하지 않고 5단위 묶음이나 가르기·모으기 구조만 수식으로 비춘다.
 */
export function buildSymbolicBridge(problem, standardCode, level) {
  if (!problem || !isNumeralAllowed(standardCode) || level < 2) {
    return null;
  }
  if (problem.scene?.equation) {
    return problem.scene.equation;
  }
  const groups = problem.scene?.groups ?? [];
  if (problem.form === 'join') {
    const left = groups.find((g) => g.role === 'left')?.n;
    const right = groups.find((g) => g.role === 'right')?.n;
    if (left != null && right != null) return `${left} + ${right} = ?`;
  }
  if (problem.form === 'split') {
    const whole = groups.find((g) => g.role === 'whole')?.n;
    const part = groups.find((g) => g.role === 'part')?.n;
    if (whole != null && part != null) return `${whole} = ${part} + ?`;
  }
  if (problem.form === 'make10') {
    const main = groups[0]?.n;
    if (main != null) return `${main} + ? = 10`;
  }
  if (problem.form === 'count') {
    const n = groups[0]?.n;
    if (n != null && n > 5 && level === 2) {
      return '윗줄 5 + 아랫줄 ? = 모두 몇 개';
    }
    if (n != null && level === 2) {
      return '1칸씩 채운 수 → 숫자 기호 연결';
    }
  }
  return null;
}

/**
 * 학생이 오답 보기를 골랐을 때 빨간 X 없이 착각 원인별 시각 처방 안내를 돌려준다.
 */
export function describeWrongChoiceFeedback(errorCode, problem, chosenOption = null) {
  const ko = objectKo(problem?.mainObj || 'donut');
  const unit = objectUnit(problem?.mainObj || 'donut');
  const chosenN = chosenOption?.n;

  switch (errorCode) {
    case 'COUNT_OFF_BY_ONE':
      return {
        code: 'COUNT_OFF_BY_ONE',
        badge: '하나 차이 셈 점검',
        message:
          chosenN != null
            ? `방금 ${chosenN}${unit} 카드를 골랐어요. 빠뜨리거나 두 번 짚은 ${ko}이 없는지 번호 배지를 보며 한 번 더 세어 볼까요?`
            : `하나 차이로 아쉽게 비껴갔어요. 식탁 위 ${ko}을 차례대로 눌러 번호를 확인해 보세요.`,
      };
    case 'COUNT_OFF_BY_TWO':
      return {
        code: 'COUNT_OFF_BY_TWO',
        badge: '5개씩 끊어 세기',
        message: `윗줄 다섯 개를 먼저 확인한 뒤, 아랫줄에 남은 ${ko}을 이어서 세면 훨씬 정확해져요!`,
      };
    case 'COMPARE_OTHER_GROUP':
      return {
        code: 'COMPARE_OTHER_GROUP',
        badge: problem?.ask === 'fewer' ? '더 적은 쪽 확인' : '더 많은 쪽 확인',
        message:
          problem?.ask === 'fewer'
            ? '질문은 더 적은 쪽을 찾고 있어요! 점선 빈자리가 남은 더 짧은 줄을 골라 보세요.'
            : '질문은 더 많은 쪽을 찾고 있어요! 그림이 더 길게 채워진 모음을 골라 보세요.',
      };
    case 'OBJECT_OTHER_CATEGORY':
      return {
        code: 'OBJECT_OTHER_CATEGORY',
        badge: '기준 그림 모양 대조',
        message: `종류가 다른 물건이에요. 위쪽 기준 ${ko}의 모양과 색을 보고 똑같은 그림을 찾아보세요.`,
      };
    case 'OBJECT_SAME_CATEGORY':
      return {
        code: 'OBJECT_SAME_CATEGORY',
        badge: '닮은 사물 세밀 비교',
        message: `비슷한 종류지만 세부 모양이 달라요. 기준 ${ko}과 겉모양이 꼭 맞는 카드를 골라 보세요.`,
      };
    case 'SAME_NOT_DIFFERENT':
      return {
        code: 'SAME_NOT_DIFFERENT',
        badge: '혼자 다른 하나 찾기',
        message: '방금 고른 그림은 다른 카드들과 서로 같은 그림이에요. 혼자 모양이 다른 하나를 찾아보세요!',
      };
    case 'QUANTITY_KIND_MIXED':
      return {
        code: 'QUANTITY_KIND_MIXED',
        badge: '비어 있음·하나·여럿 비교',
        message: '그릇이 비어 있는지, 한 개만 있는지, 여러 개가 모였는지 테두리 안을 다시 살펴보세요.',
      };
    default:
      return {
        code: 'COUNT_OFF_BY_ONE',
        badge: '시각 단서 켜짐',
        message: `천천히 다시 살펴볼까요? ${ko}을 하나씩 눌러 세어 본 뒤 남은 카드를 골라 보세요.`,
      };
  }
}

export const SCENE_THEMES = [
  {
    id: 'bakery',
    label: '햇살 빵집 식탁',
    shortLabel: '빵집 도넛',
    tableSrc: './art/vm-studio/stage_bakery_table.webp',
    sceneSrc: './art/vm-studio/stage_bakery_table.webp',
    iconSrc: './art/vm-studio/donut_strawberry.webp',
    favorites: ['donut', 'can', 'kimbap', 'cupnoodle'],
    caption: '햇살이 들어오는 빵집 나무 식탁 위에서 맛별 도넛과 간식 개수를 정확히 셉니다',
  },
  {
    id: 'fruit',
    label: '간식 시간 식탁',
    shortLabel: '음료·과일',
    tableSrc: './art/vm-studio/stage_bakery_table.webp',
    sceneSrc: './art/scene_fruit.webp',
    iconSrc: './art/vm-studio/tangerine_wc.webp',
    favorites: ['tangerine', 'can', 'donut', 'kimbap'],
    caption: '정돈된 나무 식탁 위에서 5와 10의 묶음 구조를 익힙니다',
  },
  {
    id: 'stationery',
    label: '교실 나무 책상',
    shortLabel: '교실·가구',
    tableSrc: './art/vm-studio/stage_bakery_table.webp',
    sceneSrc: './art/scene_stationery.webp',
    iconSrc: './art/vm-studio/chair_wc.webp',
    favorites: ['chair', 'pencil'],
    caption: '익숙한 교실 책상 사물로 일대일 대응과 가르기를 연습합니다',
  },
  {
    id: 'store',
    label: '장보기 정리 식탁',
    shortLabel: '장터·간식',
    tableSrc: './art/vm-studio/stage_bakery_table.webp',
    sceneSrc: './art/scene_store.webp',
    iconSrc: './art/vm-studio/cupnoodle_wc.webp',
    favorites: ['cupnoodle', 'kimbap', 'donut', 'can'],
    caption: '친숙한 생활 장보기 사물로 끝까지 흥미롭게 문제를 완성합니다',
  },
];

// 학생 4명마다 고유 576x576 AI 캐릭터 아바타 + 최근 5회차 누적 추이(recentSessions) 기본 탑재
export const INITIAL_STUDENTS = [
  {
    id: 'minho',
    alias: '민호',
    gradeLabel: '3학년 2반',
    avatarSrc: './art/vm-studio/avatar_minho.webp',
    avatarTone: 'bg-leaf-soft/70 border-leaf/35',
    themeId: 'bakery',
    sessionCount: 4,
    currentRequest: {
      standard: '[4수학01-01]',
      level: 3,
      seed: 204,
      favorites: ['donut', 'can', 'kimbap', 'cupnoodle'],
      plan: {
        source: 'rule',
        model: 'deterministic-solver@1',
        problems: [{ index: 0, mainObj: 'donut', n: 7 }],
        rationale: '빵집 간식 주제에 맞춰 첫 문항을 도넛 7개 세기로 구성',
      },
    },
    recentSessions: [
      { sessionId: 101, medium: 'WEB', standard: '[4수학01-01]', level: 1, firstTryCorrect: 6, soloCount: 6, verbalCount: 2, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
      { sessionId: 102, medium: 'PAPER', standard: '[4수학01-01]', level: 2, firstTryCorrect: 7, soloCount: 7, verbalCount: 1, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
      { sessionId: 103, medium: 'WEB', standard: '[4수학01-01]', level: 2, firstTryCorrect: 7, soloCount: 7, verbalCount: 1, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
      { sessionId: 104, medium: 'WEB', standard: '[4수학01-01]', level: 3, firstTryCorrect: 4, soloCount: 4, verbalCount: 3, modeledCount: 1, diagnosedCause: 'LAYOUT_SENSITIVITY', recommendedMove: 'hold_restructure' },
    ],
    history: [
      { problemIndex: 0, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 6, countTaps: { taps: 6, expected: 6 } },
      { problemIndex: 1, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 7, countTaps: { taps: 7, expected: 7 } },
      { problemIndex: 2, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 7, countTaps: null },
      { problemIndex: 3, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 8, countTaps: { taps: 8, expected: 8 } },
      { problemIndex: 4, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 6, countTaps: null },
      { problemIndex: 5, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_TWO', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 8, countTaps: null },
      { problemIndex: 6, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 5, countTaps: { taps: 5, expected: 5 } },
      { problemIndex: 7, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 3, sceneLayout: 'scatter', supportStamp: '시', n: 7, countTaps: null },
    ],
  },
  {
    id: 'seoju',
    alias: '서준',
    gradeLabel: '4학년 1반',
    avatarSrc: './art/vm-studio/avatar_seoju.webp',
    avatarTone: 'bg-water-soft/70 border-water/35',
    themeId: 'fruit',
    sessionCount: 4,
    currentRequest: {
      standard: '[4수학01-01]',
      level: 2,
      seed: 312,
      favorites: ['tangerine', 'can', 'donut', 'kimbap'],
    },
    recentSessions: [
      { sessionId: 201, medium: 'WEB', standard: '[4수학01-01]', level: 1, firstTryCorrect: 5, soloCount: 5, verbalCount: 2, modeledCount: 1, diagnosedCause: 'RANGE_CEILING', recommendedMove: 'hold' },
      { sessionId: 202, medium: 'WEB', standard: '[4수학01-01]', level: 1, firstTryCorrect: 7, soloCount: 7, verbalCount: 1, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
      { sessionId: 203, medium: 'PAPER', standard: '[4수학01-01]', level: 2, firstTryCorrect: 5, soloCount: 5, verbalCount: 3, modeledCount: 0, diagnosedCause: 'RANGE_CEILING', recommendedMove: 'hold' },
      { sessionId: 204, medium: 'WEB', standard: '[4수학01-01]', level: 2, firstTryCorrect: 4, soloCount: 4, verbalCount: 3, modeledCount: 1, diagnosedCause: 'RANGE_CEILING', recommendedMove: 'hold_restructure' },
    ],
    history: [
      { problemIndex: 0, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 4, countTaps: null },
      { problemIndex: 1, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 5, countTaps: null },
      { problemIndex: 2, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 2, sceneLayout: 'frame10', supportStamp: '말', n: 8, countTaps: null },
      { problemIndex: 3, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 5, countTaps: null },
      { problemIndex: 4, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_TWO', promptStage: 2, sceneLayout: 'frame10', supportStamp: '말', n: 9, countTaps: null },
      { problemIndex: 5, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 2, sceneLayout: 'frame10', supportStamp: '말', n: 7, countTaps: null },
      { problemIndex: 6, form: 'count', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 4, countTaps: null },
      { problemIndex: 7, form: 'count', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 3, sceneLayout: 'frame10', supportStamp: '시', n: 9, countTaps: null },
    ],
  },
  {
    id: 'harin',
    alias: '하린',
    gradeLabel: '4학년 1반',
    avatarSrc: './art/vm-studio/avatar_harin.webp',
    avatarTone: 'bg-plum-soft/70 border-plum/35',
    themeId: 'stationery',
    sessionCount: 4,
    currentRequest: {
      standard: '[6수학01-04]',
      level: 1,
      seed: 118,
      favorites: ['chair', 'pencil'],
    },
    recentSessions: [
      { sessionId: 301, medium: 'WEB', standard: '[6수학01-04]', level: 1, firstTryCorrect: 5, soloCount: 5, verbalCount: 3, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'hold' },
      { sessionId: 302, medium: 'PAPER', standard: '[6수학01-04]', level: 1, firstTryCorrect: 6, soloCount: 6, verbalCount: 2, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'hold' },
      { sessionId: 303, medium: 'WEB', standard: '[6수학01-04]', level: 1, firstTryCorrect: 7, soloCount: 7, verbalCount: 1, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
      { sessionId: 304, medium: 'WEB', standard: '[6수학01-04]', level: 1, firstTryCorrect: 7, soloCount: 7, verbalCount: 1, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
    ],
    history: [
      { problemIndex: 0, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 7, countTaps: null },
      { problemIndex: 1, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 8, countTaps: null },
      { problemIndex: 2, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 6, countTaps: null },
      { problemIndex: 3, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 9, countTaps: null },
      { problemIndex: 4, form: 'make10', ask: null, errorCode: 'COUNT_OFF_BY_ONE', promptStage: 1, sceneLayout: 'frame10', supportStamp: '말', n: 5, countTaps: null },
      { problemIndex: 5, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 7, countTaps: null },
      { problemIndex: 6, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 8, countTaps: null },
      { problemIndex: 7, form: 'make10', ask: null, errorCode: null, promptStage: 0, sceneLayout: 'frame10', supportStamp: '혼', n: 6, countTaps: null },
    ],
  },
  {
    id: 'jiwoo',
    alias: '지우',
    gradeLabel: '2학년 3반',
    avatarSrc: './art/vm-studio/avatar_jiwoo.webp',
    avatarTone: 'bg-action-soft/70 border-action/35',
    themeId: 'store',
    sessionCount: 4,
    currentRequest: {
      standard: '[2수학01-03]',
      level: 2,
      seed: 405,
      favorites: ['cupnoodle', 'kimbap', 'donut', 'can'],
    },
    recentSessions: [
      { sessionId: 401, medium: 'WEB', standard: '[2수학01-03]', level: 1, firstTryCorrect: 6, soloCount: 6, verbalCount: 2, modeledCount: 0, diagnosedCause: 'NONE', recommendedMove: 'step_up' },
      { sessionId: 402, medium: 'WEB', standard: '[2수학01-03]', level: 2, firstTryCorrect: 4, soloCount: 4, verbalCount: 3, modeledCount: 1, diagnosedCause: 'QUESTION_POLARITY', recommendedMove: 'step_down' },
      { sessionId: 403, medium: 'PAPER', standard: '[2수학01-03]', level: 2, firstTryCorrect: 4, soloCount: 4, verbalCount: 4, modeledCount: 0, diagnosedCause: 'QUESTION_POLARITY', recommendedMove: 'step_down' },
      { sessionId: 404, medium: 'WEB', standard: '[2수학01-03]', level: 2, firstTryCorrect: 3, soloCount: 3, verbalCount: 4, modeledCount: 1, diagnosedCause: 'QUESTION_POLARITY', recommendedMove: 'step_down' },
    ],
    history: [
      { problemIndex: 0, form: 'compare', ask: 'more', errorCode: null, promptStage: 0, sceneLayout: 'scatter', supportStamp: '혼', n: 6, countTaps: null },
      { problemIndex: 1, form: 'compare', ask: 'fewer', errorCode: 'COMPARE_OTHER_GROUP', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 3, countTaps: null },
      { problemIndex: 2, form: 'compare', ask: 'more', errorCode: null, promptStage: 0, sceneLayout: 'scatter', supportStamp: '혼', n: 7, countTaps: null },
      { problemIndex: 3, form: 'compare', ask: 'fewer', errorCode: 'COMPARE_OTHER_GROUP', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 2, countTaps: null },
      { problemIndex: 4, form: 'compare', ask: 'fewer', errorCode: 'COMPARE_OTHER_GROUP', promptStage: 3, sceneLayout: 'scatter', supportStamp: '시', n: 3, countTaps: null },
      { problemIndex: 5, form: 'compare', ask: 'more', errorCode: null, promptStage: 0, sceneLayout: 'scatter', supportStamp: '혼', n: 8, countTaps: null },
      { problemIndex: 6, form: 'compare', ask: 'fewer', errorCode: 'COMPARE_OTHER_GROUP', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 4, countTaps: null },
      { problemIndex: 7, form: 'compare', ask: 'fewer', errorCode: 'COMPARE_OTHER_GROUP', promptStage: 2, sceneLayout: 'scatter', supportStamp: '말', n: 2, countTaps: null },
    ],
  },
];

export function safeCompile(req) {
  const start = performance.now();
  try {
    const compiled = compile(req);
    const favoritesRelaxed = (compiled.provenance?.relaxed ?? []).some((r) => r.startsWith('favorites:'));
    return {
      compiled,
      compileMs: Number((performance.now() - start).toFixed(2)),
      favoritesRelaxed,
    };
  } catch (err) {
    if (err instanceof CompileError && err.code === 'UNSATISFIABLE') {
      const compiled = compile({
        ...req,
        favorites: ['donut', 'kimbap'],
      });
      return {
        compiled,
        compileMs: Number((performance.now() - start).toFixed(2)),
        favoritesRelaxed: true,
      };
    }
    throw err;
  }
}

export function stampFromAttempt(record) {
  const short = record.supportStamp ?? (record.promptStage === 0 ? '혼' : record.promptStage === 3 ? '시' : '말');
  const supportLevel = short === '혼' ? 'INDEPENDENT' : short === '시' ? 'MODELED' : 'VERBAL';
  return {
    label: `문항 ${record.problemIndex + 1}`,
    status: 'CORRECT',
    supportLevel,
    hintOpened: record.promptStage > 0,
  };
}

export function objectSrc(objId, variantIdx = 0) {
  if (objId === 'donut') {
    return DONUT_FLAVOR_SRCS[variantIdx % DONUT_FLAVOR_SRCS.length];
  }
  if (objId === 'can') {
    return DRINK_FLAVOR_SRCS[variantIdx % DRINK_FLAVOR_SRCS.length];
  }
  if (WATERCOLOR_OBJECT_SRCS[objId]) {
    return WATERCOLOR_OBJECT_SRCS[objId];
  }
  return toRelativeArtSrc(getAsset(objId)?.src) || DONUT_FLAVOR_SRCS[0];
}

export function objectKo(objId) {
  return OBJECT_META.get(objId)?.ko || objId;
}

export function objectUnit(objId) {
  return OBJECT_META.get(objId)?.unit || '개';
}

export function problemSummaryBadge(prob) {
  const ans = prob.options[prob.answer];
  if (ans?.n != null) {
    return `${ans.n}${objectUnit(prob.mainObj)}`;
  }
  if (prob.form === 'compare') {
    return prob.ask === 'fewer' ? '적은 쪽' : '많은 쪽';
  }
  if (prob.form === 'same') {
    return prob.ask === 'different' ? '다른 것' : '같은 것';
  }
  return '수량 구별';
}

export function speakKorean(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ko-KR';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // 브라우저 음성 합성 미지원 시 텍스트 피드백 유지
  }
}

export { sealSet, routeByRule, prescribe };
