// 학생 앱 순수 로직(React 미사용 — node --test 로 직접 단위 검증).
// 정답을 알지 못한 채 서버 응답(ItemProgress, SubmitResponse)만으로 상태를 복원·표시합니다.

export const AVATARS = [
  { id: 'rabbit', name: '토끼' },
  { id: 'bear', name: '곰' },
  { id: 'cat', name: '고양이' },
  { id: 'dog', name: '강아지' },
  { id: 'bird', name: '새' },
  { id: 'fish', name: '물고기' },
  { id: 'turtle', name: '거북' },
  { id: 'squirrel', name: '다람쥐' },
  { id: 'penguin', name: '펭귄' },
  { id: 'frog', name: '개구리' },
  { id: 'owl', name: '부엉이' },
  { id: 'deer', name: '사슴' },
];

const OBJ_KO = {
  tangerine: '귤',
  pencil: '연필',
  donut: '도넛',
  can: '음료수',
  cupnoodle: '컵라면',
  kimbap: '삼각김밥',
  ball: '공',
  egg: '달걀',
  chair: '의자',
  day: '날',
};

const OBJ_UNIT = {
  tangerine: '개',
  pencil: '자루',
  donut: '개',
  can: '개',
  cupnoodle: '개',
  kimbap: '개',
  ball: '개',
  egg: '개',
  chair: '개',
  day: '일',
};

const UNIT_SCENE = {
  가: 'scene_fruit',
  나: 'scene_stationery',
  다: 'scene_bakery',
  라: 'scene_store',
  마: 'mascot_cheer',
  안: 'mascot_point',
};

/** 해시 주소 해석: #/c/ABC123 | #/a/12 | #/ */
export function parseStudentRoute(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'c' && parts[1]) {
    const code = decodeURIComponent(parts[1]).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code) return { view: 'join', joinCode: code };
  }
  if (parts[0] === 'a' && /^\d+$/.test(parts[1] || '')) {
    return { view: 'activity', assignmentId: Number(parts[1]) };
  }
  return { view: 'home' };
}

export function avatarName(id) {
  return AVATARS.find((a) => a.id === id)?.name || '친구';
}

export function unitSceneArt(unitLabel) {
  return UNIT_SCENE[unitLabel] || 'mascot_wave';
}

export function isSafetyItem(item) {
  return item?.kind === 'safety';
}

export function isSafetyAssignment(assignment) {
  return (
    assignment?.unit?.label === '안' ||
    String(assignment?.itemSetCode || '').startsWith('safety')
  );
}

/** 서버 StudentItemView → 화면 내부 문항 구조(정답 필드 없음). */
export function normalizeItem(raw) {
  return {
    id: raw.itemId,
    seq: raw.seq,
    label: raw.label,
    kind: raw.kind,
    form: raw.form,
    role: raw.role,
    text: raw.text,
    factId: raw.factId || null,
    picture: {
      pic: raw.picture?.pic || 'bag',
      obj: raw.picture?.obj || 'tangerine',
      perGroup: raw.picture?.perGroup ?? 1,
      groupCount: raw.picture?.groupCount ?? 1,
      handle: Boolean(raw.picture?.handle),
    },
    blanks: (raw.blanks || []).map((b) => ({
      seq: b.seq,
      slot: b.slot,
      options: (b.options || []).map((val, idx) => ({
        value: val,
        label: Array.isArray(b.optionLabels) && b.optionLabels[idx] != null
          ? String(b.optionLabels[idx])
          : String(val),
      })),
    })),
  };
}

/** 문항 초기 상태 또는 서버 ItemProgress 복원 상태. */
export function createItemState(item, progress = null) {
  const blankCount = item.blanks.length;
  const triedByBlank = Array.from({ length: blankCount }, () => []);
  if (!progress) {
    return {
      currentBlank: 0,
      selected: null,
      triedByBlank,
      solvedValues: [],
      done: false,
      wrongCount: 0,
      tapCount: 0,
      tappedGroups: [],
      hintOpened: false,
      hintText: '',
      feedback: null, // null | 'retry' | 'next' | 'correct'
      sending: false,
      pendingSubmit: null,
    };
  }
  const done = progress.status === 'CORRECT';
  const currentBlank = progress.currentBlank ?? 0;
  if (!done && triedByBlank[currentBlank]) {
    triedByBlank[currentBlank] = [...(progress.triedValues || [])];
  }
  return {
    currentBlank,
    selected: null,
    triedByBlank,
    solvedValues: [...(progress.solvedValues || [])],
    done,
    wrongCount: progress.wrongCount ?? 0,
    tapCount: progress.tapCount ?? 0,
    tappedGroups: [],
    hintOpened: Boolean(progress.hintOpened),
    hintText: '',
    feedback: done ? 'correct' : null,
    sending: false,
    pendingSubmit: null,
  };
}

/** 현재 빈칸에서 아직 시도(오답)하지 않은 보기 목록. */
export function remainingOptions(item, state) {
  if (!item || !state || state.done) return [];
  const blank = item.blanks[state.currentBlank];
  if (!blank) return [];
  const tried = state.triedByBlank[state.currentBlank] || [];
  return blank.options.filter((opt) => !tried.includes(opt.value));
}

/**
 * 생활·안전 AI 문항의 단계별 시각 촉구 상태(정답 사전 노출 없이 오직 오답 소거로만 계산).
 *  - 'none': 아직 틀리지 않음
 *  - 'narrow': 1회 이상 틀려서 보기가 줄어든 상태(남은 보기 2개 이상)
 *  - 'highlight_last': 오답이 모두 소거되어 남은 보기가 딱 1개인 상태 → 학생이 스스로 선택하도록 부드럽게 강조
 */
export function visualPromptStage(item, state) {
  if (!item || !state || state.done) return 'none';
  const tried = state.triedByBlank[state.currentBlank] || [];
  if (tried.length === 0) return 'none';
  const left = remainingOptions(item, state);
  if (left.length === 1) return 'highlight_last';
  return 'narrow';
}

/** 지시문에서 숫자와 단위(2개씩, 6봉지 등)를 강조할 조각으로 나눕니다. */
export function splitBoldNumbers(text) {
  const src = String(text || '');
  const regex = /(\d+(?:천 원|개씩|자루씩|명씩|봉지|묶음|줄|판|주|일|개|명|초|분)?)/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(src)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: src.slice(lastIndex, match.index), bold: false });
    }
    parts.push({ text: match[0], bold: true });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < src.length) {
    parts.push({ text: src.slice(lastIndex), bold: false });
  }
  return parts;
}

/** 수학 문항 식 구성 조각 반환. */
export function mathEquationModel(item, state) {
  const unit = OBJ_UNIT[item.picture.obj] || '개';
  const m = item.picture.perGroup;
  const g = item.picture.groupCount;
  const valOf = (idx) => {
    if (state.solvedValues[idx] != null) return { value: String(state.solvedValues[idx]), status: 'ok' };
    if (!state.done && idx === state.currentBlank) {
      return { value: state.selected != null ? String(state.selected) : '', status: 'active' };
    }
    return { value: '', status: 'idle' };
  };

  if (item.kind === 'count') {
    return {
      compact: false,
      tokens: [
        { type: 'text', value: '모두' },
        { type: 'blank', index: 0, ...valOf(0) },
        { type: 'unit', value: unit },
      ],
    };
  }
  if (item.kind === 'build' && item.form === 'add') {
    const tokens = [];
    for (let i = 0; i < g; i++) {
      if (i > 0) tokens.push({ type: 'op', value: '+' });
      tokens.push({ type: 'num', value: String(m) });
    }
    tokens.push({ type: 'op', value: '=' });
    tokens.push({ type: 'blank', index: 0, ...valOf(0) });
    tokens.push({ type: 'unit', value: unit });
    return { compact: g >= 5, tokens };
  }
  if (item.kind === 'mul') {
    return {
      compact: false,
      tokens: [
        { type: 'blank', index: 0, ...valOf(0) },
        { type: 'op', value: '×' },
        { type: 'blank', index: 1, ...valOf(1) },
        { type: 'op', value: '=' },
        { type: 'blank', index: 2, ...valOf(2) },
        { type: 'unit', value: unit },
      ],
    };
  }
  return {
    compact: false,
    tokens: [
      { type: 'num', value: String(m) },
      { type: 'op', value: '×' },
      { type: 'num', value: String(g) },
      { type: 'op', value: '=' },
      { type: 'blank', index: 0, ...valOf(0) },
      { type: 'unit', value: unit },
    ],
  };
}

/**
 * 맞았을 때 늘봄이가 하는 구체적 문장(DESIGN.md 7절: 한 일을 그대로 말함, 되풀이 칭찬 금지).
 */
export function praiseSentence(item, state) {
  if (isSafetyItem(item)) {
    const chosenVal = state.solvedValues[0];
    const opt = item.blanks[0]?.options.find((o) => o.value === chosenVal);
    if (opt && opt.label.length <= 28) {
      return `"${opt.label}"을(를) 골랐습니다.`;
    }
    return '상황에 알맞은 안전한 행동을 찾았습니다.';
  }
  const objName = OBJ_KO[item.picture.obj] || '물건';
  const unit = OBJ_UNIT[item.picture.obj] || '개';
  const total = state.solvedValues[state.solvedValues.length - 1];
  if (total != null) {
    return `${objName} ${total}${unit}를 찾았습니다.`;
  }
  return '알맞은 수를 찾았습니다.';
}

/** 활동 이름 한 줄(DESIGN.md 7절: 제목은 한 줄, 문장으로). */
export function assignmentLabel(a) {
  if (isSafetyAssignment(a)) {
    // 교사가 이름을 붙인 맞춤 세트(title)면 그 이름을 카드 제목으로 씁니다.
    const title = typeof a.title === 'string' ? a.title.trim() : '';
    return title || a.unit?.title || '생활 속 안전을 지켜 봅시다';
  }
  const parts = [a.unit?.place || a.itemSetCode];
  if (a.dan != null) parts.push(`${a.dan}단`);
  if (a.variant) parts.push('한 번 더');
  return parts.join(' · ');
}
