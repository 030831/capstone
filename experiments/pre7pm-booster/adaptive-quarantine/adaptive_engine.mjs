// 적응형 문항 조립·배정 엔진 (설명 가능, 학생별)
// Node 표준 라이브러리만 사용. 고정 시드면 결정적(deterministic)으로 동작한다.

/** mulberry32 시드 난수 생성기 */
export function createRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CARDS = [
  'fire', 'knife', 'stove', 'outlet', 'stairs', 'pool',
  'medicine', 'car', 'stranger', 'window', 'scissors', 'hotwater',
];

export const RULES = {
  R1: 'R1_HIGH_PROMPT_DEPENDENCY',
  R2: 'R2_CONFUSION_PAIR',
  R3: 'R3_PROMOTE_LEVEL2',
  DEFAULT: 'DEFAULT',
};

/** 문항 은행 생성. Level1 = 사물 카드, Level2 = 문장/맥락 카드 */
export function buildItemBank(cards = CARDS) {
  const items = [];
  const n = cards.length;
  cards.forEach((c, i) => {
    const d1 = cards[(i + 1) % n];
    const d2 = cards[(i + 2) % n];
    const d3 = cards[(i + 3) % n];
    items.push({ id: `std:${c}`, level: 1, type: 'standard', textFree: false, correctCard: c, choices: [c, d1, d2, d3] });
    items.push({ id: `pic2:${c}`, level: 1, type: 'picture2', textFree: true, correctCard: c, choices: [c, d1] });
    items.push({ id: `sent:${c}`, level: 2, type: 'sentence', textFree: false, correctCard: c, choices: [c, d1, d2, d3] });
    cards.forEach((w) => {
      if (w !== c) {
        items.push({ id: `contrast:${c}>${w}`, level: 1, type: 'contrast', textFree: false, correctCard: c, wrongCard: w, choices: [c, w] });
      }
    });
  });
  return items;
}

export class StudentProfile {
  constructor(studentId) {
    this.studentId = studentId;
    /** key `${correct}|${wrong}` -> {correct, wrong, count, smoothed_prob, remediationStreak} */
    this.confusionPairs = new Map();
    /** 정답 카드별 오답 총횟수 (라플라스 분모) */
    this.wrongTotals = new Map();
    this.promptDependency = { level: 'medium', consecutiveIndependent: 0 };
    this.currentLevel = 1;
    this.recent = []; // 최근 응답의 촉구 사용 여부 (최대 WINDOW개)
    this.totalResponses = 0;
    this.lastItemId = null;
  }
}

const WINDOW = 5;

/** 순수 함수: 상태 스냅샷으로부터 적용 규칙을 계산한다. formulaConsistencyCheck도 이 함수를 재사용한다. */
export function evaluateRule(snap, opts = {}) {
  const promoteAfter = opts.promoteAfter ?? 3;
  if (snap.dependencyLevel === 'high') return RULES.R1;
  if (snap.level === 1 && snap.consecutiveIndependent >= promoteAfter) return RULES.R3;
  if (snap.activePair) return RULES.R2;
  return RULES.DEFAULT;
}

export class AdaptiveEngine {
  /**
   * @param {object} o
   * @param {number} o.seed 난수 시드
   * @param {number} o.confusionThreshold 반복 혼동으로 보는 최소 횟수 (기본 2)
   * @param {number} o.promoteAfter 승급에 필요한 연속 독립 정답 수 (기본 3)
   * @param {number} o.remediationStreak 대비 문항 연속 정답 시 혼동 해소 (기본 2)
   */
  constructor({ seed = 1, cards = CARDS, confusionThreshold = 2, promoteAfter = 3, remediationStreak = 2 } = {}) {
    this.rng = createRng(seed);
    this.cards = cards;
    this.bank = buildItemBank(cards);
    this.itemsById = new Map(this.bank.map((it) => [it.id, it]));
    this.confusionThreshold = confusionThreshold;
    this.promoteAfter = promoteAfter;
    this.remediationStreakNeeded = remediationStreak;
    this.profiles = new Map();
    this.decisions = [];
  }

  _profile(studentId) {
    if (!this.profiles.has(studentId)) this.profiles.set(studentId, new StudentProfile(studentId));
    return this.profiles.get(studentId);
  }

  getProfile(studentId) {
    const p = this._profile(studentId);
    return {
      studentId: p.studentId,
      currentLevel: p.currentLevel,
      promptDependency: { ...p.promptDependency },
      confusionPairs: [...p.confusionPairs.values()].map((x) => ({ ...x })),
      totalResponses: p.totalResponses,
      recentPromptUse: [...p.recent],
      decisions: this.decisions.filter((d) => d.studentId === studentId).map((d) => ({ ...d })),
    };
  }

  _activePair(p) {
    let best = null;
    for (const [key, pair] of [...p.confusionPairs.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (pair.count >= this.confusionThreshold && pair.remediationStreak < this.remediationStreakNeeded) {
        if (!best || pair.count > best.count) best = pair;
      }
    }
    return best;
  }

  _pick(list, avoidId) {
    const pool = list.length > 1 ? list.filter((x) => x.id !== avoidId) : list;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  assignNext(studentId) {
    const p = this._profile(studentId);
    const pair = this._activePair(p);
    const promptCount = p.recent.filter(Boolean).length;
    const snap = {
      dependencyLevel: p.promptDependency.level,
      consecutiveIndependent: p.promptDependency.consecutiveIndependent,
      level: p.currentLevel,
      activePair: pair ? { correct: pair.correct, wrong: pair.wrong, count: pair.count } : null,
      recentCount: p.recent.length,
      promptCount,
    };
    const rule = evaluateRule(snap, { promoteAfter: this.promoteAfter });
    let item;
    let reason;
    if (rule === RULES.R1) {
      item = this._pick(this.bank.filter((i) => i.type === 'picture2'), p.lastItemId);
      reason = `[규칙1] 촉구 의존도가 '높음'(최근 ${snap.recentCount}회 중 ${promptCount}회 촉구 사용)이므로, 글자 없는 2지선다 그림 카드 '${item.correctCard}'를 배정했습니다.`;
    } else if (rule === RULES.R3) {
      p.currentLevel = 2;
      item = this._pick(this.bank.filter((i) => i.level === 2), p.lastItemId);
      reason = `[규칙3] 촉구 없이 연속 ${snap.consecutiveIndependent}회 정답(기준 ${this.promoteAfter}회 이상)이므로, 레벨 1에서 레벨 2로 올려 문장/맥락 카드 '${item.correctCard}'를 배정했습니다.`;
    } else if (rule === RULES.R2) {
      item = this.itemsById.get(`contrast:${pair.correct}>${pair.wrong}`);
      reason = `[규칙2] '${pair.correct}'를 '${pair.wrong}'로 ${pair.count}회 헷갈렸으므로(기준 ${this.confusionThreshold}회 이상), 두 카드를 구분하는 대비 문항을 배정했습니다.`;
    } else {
      const lvl = p.currentLevel;
      item = this._pick(this.bank.filter((i) => (lvl === 1 ? i.type === 'standard' : i.type === 'sentence')), p.lastItemId);
      reason = `[기본] 적용할 적응 규칙이 없어 현재 레벨 ${lvl}의 기본 문항 '${item.correctCard}'를 배정했습니다.`;
    }
    p.lastItemId = item.id;
    this.decisions.push({ studentId, itemId: item.id, rule, snapshot: snap, reason });
    return { item, reason, rule };
  }

  /**
   * 응답 기록. 오답이면 혼동 행렬을 갱신하고 라플라스 평활화 확률을 다시 계산한다.
   * chosenCard: 오답으로 고른 카드(생략 시 문항의 wrongCard 또는 첫 오답 보기)
   */
  recordResponse(studentId, itemId, correct, promptUsed, chosenCard) {
    const p = this._profile(studentId);
    const item = this.itemsById.get(itemId);
    if (!item) throw new Error(`알 수 없는 문항: ${itemId}`);
    p.totalResponses++;

    if (!correct) {
      const wrong = chosenCard ?? item.wrongCard ?? item.choices.find((c) => c !== item.correctCard);
      const key = `${item.correctCard}|${wrong}`;
      let pair = p.confusionPairs.get(key);
      if (!pair) {
        pair = { correct: item.correctCard, wrong, count: 0, smoothed_prob: 0, remediationStreak: 0 };
        p.confusionPairs.set(key, pair);
      }
      pair.count++;
      pair.remediationStreak = 0;
      p.wrongTotals.set(item.correctCard, (p.wrongTotals.get(item.correctCard) ?? 0) + 1);
      this._smooth(p, item.correctCard);
    } else if (item.type === 'contrast') {
      const pair = p.confusionPairs.get(`${item.correctCard}|${item.wrongCard}`);
      if (pair) pair.remediationStreak++;
    }

    // 촉구 의존도 갱신
    p.recent.push(!!promptUsed);
    if (p.recent.length > WINDOW) p.recent.shift();
    if (correct && !promptUsed) p.promptDependency.consecutiveIndependent++;
    else p.promptDependency.consecutiveIndependent = 0;
    const rate = p.recent.filter(Boolean).length / p.recent.length;
    p.promptDependency.level = p.recent.length >= 3 && rate >= 0.6 ? 'high' : p.recent.length >= 3 && rate < 0.2 ? 'low' : 'medium';
  }

  /** 라플라스 평활화: (count + 1) / (오답 총횟수 + 가능한 오답 카드 수). 항상 0 < p < 1 */
  _smooth(p, correctCard) {
    const k = this.cards.length - 1;
    const total = p.wrongTotals.get(correctCard) ?? 0;
    for (const pair of p.confusionPairs.values()) {
      if (pair.correct === correctCard) pair.smoothed_prob = (pair.count + 1) / (total + k);
    }
  }

  /** 모든 배정 사유가 실제 적용된 규칙·수치와 일치하는지 검증 */
  formulaConsistencyCheck() {
    const violations = [];
    for (const [idx, d] of this.decisions.entries()) {
      const item = this.itemsById.get(d.itemId);
      const expected = evaluateRule(d.snapshot, { promoteAfter: this.promoteAfter });
      const fail = (msg) => violations.push({ index: idx, studentId: d.studentId, itemId: d.itemId, message: msg });
      if (expected !== d.rule) fail(`규칙 불일치: 기대 ${expected}, 실제 ${d.rule}`);
      if (!d.reason || d.reason.length < 10) fail('사유 문장이 비어 있음');
      const s = d.snapshot;
      if (d.rule === RULES.R1) {
        if (!(item.type === 'picture2' && item.textFree && item.choices.length === 2)) fail('규칙1 문항이 글자 없는 2지선다가 아님');
        if (!d.reason.includes('[규칙1]') || !d.reason.includes(`${s.promptCount}회 촉구`)) fail('규칙1 사유 수치 불일치');
      } else if (d.rule === RULES.R2) {
        if (!(item.type === 'contrast' && item.correctCard === s.activePair.correct && item.wrongCard === s.activePair.wrong)) fail('규칙2 문항이 해당 혼동 쌍이 아님');
        if (!d.reason.includes('[규칙2]') || !d.reason.includes(`${s.activePair.count}회 헷갈`)) fail('규칙2 사유 수치 불일치');
      } else if (d.rule === RULES.R3) {
        if (item.level !== 2) fail('규칙3 문항이 레벨 2가 아님');
        if (!d.reason.includes('[규칙3]') || !d.reason.includes(`연속 ${s.consecutiveIndependent}회`)) fail('규칙3 사유 수치 불일치');
      } else {
        if (!d.reason.includes('[기본]')) fail('기본 사유 표식 없음');
        if (item.level !== s.level) fail('기본 문항 레벨이 학생 레벨과 다름');
      }
    }
    return { consistent: violations.length === 0, checked: this.decisions.length, violations };
  }
}
