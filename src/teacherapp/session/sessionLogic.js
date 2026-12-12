// 회차 상세(SessionDetail)의 순수 함수. React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-session.test.mjs).
//
// 표현 원칙
//  - 안전 문항은 보기의 0부터 번호(0, 1, 2 …)를 화면에 내지 않습니다. "N번째 보기 "문장""으로만 씁니다(N = 값 + 1).
//    서버가 보기 문장(optionLabel)을 아직 주지 않으면 "N번째 보기"로만 씁니다.
//  - 판정하는 말을 쓰지 않습니다. 센 사실과 "…값과 같습니다" 같은 가능한 이유만 씁니다.
import {
  REASONS_SHOWN,
  SLOT_LABEL,
  answerFormula,
  attemptLines,
  josa,
  supportLabel,
  wrongValueGroups,
} from '../labels.js';

/** 안전 문항인지. kind 가 'safety' 이거나 그림 종류가 'safety' 입니다. */
export function isSafetyRow(row) {
  return row?.kind === 'safety' || row?.picture?.pic === 'safety';
}

/** 문항을 번호(seq) 순서로. 서버가 이미 순서대로 줘도 한 번 더 정렬합니다. */
export function sortedItems(items) {
  return [...(items || [])].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
}

// ---------- 안전 문항: 보기 번호와 문장 ----------

/** 보기 문장 앞뒤 공백을 지우고, 비었으면 null. */
function cleanLabel(label) {
  const t = String(label ?? '').trim();
  return t === '' ? null : t;
}

/** 빈칸(blankSeq)의 보기 문장 목록. 없으면 null. */
function optionLabelsOf(row, blankSeq) {
  const blank = (row?.blanks || []).find((b) => b.seq === blankSeq) ?? (row?.blanks || [])[0];
  return Array.isArray(blank?.optionLabels) ? blank.optionLabels : null;
}

/**
 * 보기 하나를 글로: choiceName(1, '…') → '2번째 보기 "…"'.
 * index 는 0부터 번호이고, 화면에는 1을 더해 서수로 씁니다. 문장이 없으면 '2번째 보기'.
 */
export function choiceName(index, label) {
  const n = Number(index);
  const ordinal = Number.isInteger(n) && n >= 0 ? `${n + 1}번째 보기` : '보기';
  const text = cleanLabel(label);
  return text ? `${ordinal} "${text}"` : ordinal;
}

/** 서버가 준 보기 문장(given)이 없으면 문항의 보기 문장 목록에서 찾아 choiceName 을 만듭니다. */
export function safetyChoiceText(row, blankSeq, index, given) {
  const label = cleanLabel(given) ?? cleanLabel(optionLabelsOf(row, blankSeq)?.[index]);
  return choiceName(index, label);
}

// ---------- 정답(교사용) ----------

/** 정답 글. 수학은 식, 안전은 정답 보기 문장(번호는 1부터). 보기 문장을 모르면 번호만. */
export function answerText(row) {
  if (!isSafetyRow(row)) return answerFormula(row);
  const blank = [...(row?.blanks || [])].sort((a, b) => a.seq - b.seq)[0];
  if (!blank || !Number.isInteger(blank.answer)) return '';
  return safetyChoiceText(row, blank.seq, blank.answer, blank.optionLabels?.[blank.answer]);
}

// ---------- 낸 답(태블릿) ----------

function slotNameOf(row, blankSeq) {
  if ((row?.blanks || []).length < 2) return '';
  const slot = row.blanks.find((b) => b.seq === blankSeq)?.slot;
  return SLOT_LABEL[slot] || '';
}

/**
 * 태블릿에서 낸 답을 시간순 한 줄씩(빈칸마다).
 * → [{ blankSeq, slotName, steps:[{ text, correct }], solved, readText }]
 *   수학 steps.text = '10', 안전 steps.text = '2번째 보기 "…"'
 *   readText 는 화면 낭독용: '10 다음 14 다음 12, 맞힘'
 */
export function attemptView(row) {
  const safety = isSafetyRow(row);
  const source = safety ? safetyAttemptLines(row) : attemptLines(row?.attempts).map((l) => ({
    blankSeq: l.blankSeq,
    steps: l.steps.map((s) => ({ text: String(s.value), correct: s.correct })),
  }));
  return source.map((l) => {
    const solved = l.steps.length > 0 && l.steps[l.steps.length - 1].correct === true;
    const readText = `${l.steps.map((s) => s.text).join(' 다음 ')}${solved ? ', 맞힘' : ''}`;
    return { blankSeq: l.blankSeq, slotName: slotNameOf(row, l.blankSeq), steps: l.steps, solved, readText };
  });
}

function safetyAttemptLines(row) {
  const lines = [];
  for (const a of row?.attempts || []) {
    let line = lines.find((l) => l.blankSeq === a.blankSeq);
    if (!line) {
      line = { blankSeq: a.blankSeq, steps: [] };
      lines.push(line);
    }
    line.steps.push({ text: safetyChoiceText(row, a.blankSeq, a.value, a.optionLabel), correct: a.correct === true });
  }
  return lines.sort((x, y) => x.blankSeq - y.blankSeq);
}

// ---------- 틀린 값과 이유 ----------

/**
 * 이유를 보여 줄 만큼과 접어 둘 만큼으로 나눕니다. 접어 둘 것이 있으면 hiddenCount 가 1 이상입니다.
 */
export function reasonSplit(sentences, shown = REASONS_SHOWN) {
  const list = sentences || [];
  return { shown: list.slice(0, shown), hidden: list.slice(shown), hiddenCount: Math.max(0, list.length - shown) };
}

/** "다른 이유 3개 펼치기" / "다른 이유 접기" */
export function reasonToggleText(hiddenCount, expanded) {
  return expanded ? '다른 이유 접기' : `다른 이유 ${hiddenCount}개 펼치기`;
}

/**
 * 틀린 값 묶음. 같은 (빈칸, 값)은 times 로 합칩니다.
 *  수학: { kind:'math', lead:'10은', sentences:[…이유 문장…] }  ← lead 뒤에 문장을 이어 읽음 ("10은 묶음 하나를 덜 센 값과 같습니다.")
 *  안전: { kind:'safety', text:'2번째 보기 "…"', sentences:[] }  ← 이유 문장을 쓰지 않음
 * medium: 'WEB'(wrongChoices) | 'PAPER'(틀린 종이 값. 안전 종이 값은 보기 번호 1부터)
 */
export function wrongView(row, medium) {
  if (isSafetyRow(row)) {
    const source =
      medium === 'PAPER'
        ? (row?.paperAnswers || [])
            .filter((a) => a.writtenValue != null && !a.correct)
            .map((a) => ({ blankSeq: a.blankSeq, value: a.writtenValue - 1, label: a.optionLabel }))
        : (row?.wrongChoices || []).map((w) => ({ blankSeq: w.blankSeq, value: w.value, label: w.optionLabel }));
    const groups = [];
    for (const w of source) {
      const same = groups.find((g) => g.blankSeq === w.blankSeq && g.value === w.value);
      if (same) same.times += 1;
      else groups.push({ ...w, times: 1 });
    }
    return groups.map((g) => ({
      key: `${g.blankSeq}-${g.value}`,
      kind: 'safety',
      blankSeq: g.blankSeq,
      value: g.value,
      times: g.times,
      slotName: '',
      lead: '',
      text: safetyChoiceText(row, g.blankSeq, g.value, g.label),
      sentences: [],
    }));
  }
  return wrongValueGroups(row, medium).map((g) => ({
    key: `${g.blankSeq}-${g.value}`,
    kind: 'math',
    blankSeq: g.blankSeq,
    value: g.value,
    times: g.times,
    slotName: slotNameOf(row, g.blankSeq),
    lead: josa(String(g.value), '은/는'),
    text: '',
    sentences: g.sentences,
  }));
}

// ---------- 화면 기록(태블릿) / 종이로 적은 값 ----------

export const PAPER_NO_SCREEN_TEXT = '종이로 풀어 화면 기록이 없습니다';

/** 횟수 글: 2 → '2번' */
export function timesText(n) {
  return `${n ?? 0}번`;
}

/**
 * 태블릿 기록 줄(사람의 도움과 다른 줄). 안전 문항은 그림을 누를 수 없으므로 누른 횟수를 빼고,
 * 값이 없으면(서버가 null) 그 줄을 넣지 않습니다.
 * → [{ key, name, value }]  예: { key:'wrong', name:'틀린 횟수', value:'2번' }
 */
export function tabletFacts(row) {
  const facts = [];
  if (row?.wrongCount != null) facts.push({ key: 'wrong', name: '틀린 횟수', value: timesText(row.wrongCount) });
  if (!isSafetyRow(row) && row?.tapCount != null) {
    facts.push({ key: 'tap', name: '그림을 누른 횟수', value: timesText(row.tapCount) });
  }
  if (row?.hintOpened != null) {
    facts.push({ key: 'hint', name: '화면 도움말', value: row.hintOpened ? '열림' : '열지 않음' });
  }
  return facts;
}

/**
 * 종이 회차에서 교사가 옮겨 적은 값, 빈칸마다 한 줄.
 * → [{ blankSeq, slotName, written, text, correct }]
 *   수학 text = '12', 안전 text = '3번째 보기 "…"'(적은 번호는 1부터), 적지 않았으면 text = '적지 않음'
 */
export function paperValueView(row) {
  const safety = isSafetyRow(row);
  return [...(row?.blanks || [])]
    .sort((a, b) => a.seq - b.seq)
    .map((b) => {
      const a = (row.paperAnswers || []).find((x) => x.blankSeq === b.seq);
      const written = a != null && a.writtenValue != null;
      let text = '적지 않음';
      if (written) {
        text = safety ? safetyChoiceText(row, b.seq, a.writtenValue - 1, a.optionLabel) : String(a.writtenValue);
      }
      return { blankSeq: b.seq, slotName: slotNameOf(row, b.seq), written, text, correct: written && a.correct === true };
    });
}

// ---------- 문항 고르기 ----------

/** 살펴볼 만한 문항: 틀린 값(태블릿·종이)이 있거나 화면 도움말이 열린 문항. */
export function isNotable(row) {
  if (!row) return false;
  if ((row.wrongChoices || []).length > 0) return true;
  if (row.hintOpened === true) return true;
  return (row.paperAnswers || []).some((a) => a.writtenValue != null && !a.correct);
}

/** 처음에 펼칠 문항의 번호표(label): 살펴볼 만한 첫 문항, 없으면 첫 문항. 문항이 없으면 null. */
export function initialLabel(items) {
  const list = sortedItems(items);
  if (!list.length) return null;
  return (list.find(isNotable) || list[0]).label;
}

/** 고른 번호표가 목록에 없으면 처음 펼칠 문항으로. */
export function resolveSelected(items, selected) {
  const list = items || [];
  if (selected != null && list.some((r) => r.label === selected)) return selected;
  return initialLabel(list);
}

/**
 * 화살표 키로 문항 옮기기. 왼쪽·위 = 앞, 오른쪽·아래 = 뒤, Home/End = 처음/끝.
 * 처음과 끝에서는 돌지 않고 멈춥니다. 다른 키면 null(아무것도 하지 않음).
 */
export function moveIndex(index, key, count) {
  if (count <= 0) return null;
  const last = count - 1;
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return Math.max(0, index - 1);
    case 'ArrowRight':
    case 'ArrowDown':
      return Math.min(last, index + 1);
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
}

// ---------- 사람의 도움 ----------

/** 기록한 뒤 알림 글: "가4에 혼자 풂을 기록했습니다." / 지울 때 "가4의 도움 기록을 지웠습니다." */
export function supportNotice(label, level) {
  if (level === 'NOT_OBSERVED') return `${label}의 도움 기록을 지웠습니다.`;
  return `${label}에 ${josa(supportLabel(level), '을/를')} 기록했습니다.`;
}

// ---------- 이 회차의 기록(요약) ----------

/**
 * 요약 문장의 근거 문항 칩.
 *  - 근거가 모든 문항(회차 전체를 센 문장)이면 칩을 줄줄이 달지 않고 { all: true, count } 하나로.
 *  - 문항이 하나뿐이면 그 문항 칩 하나가 곧 전체이므로 보통 칩으로 둡니다.
 *  - 근거가 없으면 칩 없음.
 */
export function evidenceView(sentence, itemCount) {
  const labels = [...new Set(sentence?.itemLabels || [])];
  if (labels.length === 0) return { all: false, count: 0, labels: [] };
  if (itemCount > 1 && labels.length >= itemCount) return { all: true, count: labels.length, labels };
  return { all: false, count: labels.length, labels };
}

/** 근거가 모든 문항일 때 칩 대신 보이는 글. */
export function allItemsText(count) {
  return `전체 ${count}문항`;
}

/** 문장 종류 → 작은 아이콘 이름(lucide-react). 아이콘은 SessionDetail 이 고릅니다. */
export function sentenceIconName(kind) {
  switch (kind) {
    case 'RESULT':
      return 'ClipboardList';
    case 'SUPPORT_INDEPENDENT':
    case 'SUPPORT_VERBAL':
    case 'SUPPORT_MODELED':
    case 'SUPPORT_NOT_OBSERVED':
      return 'HandHelping';
    case 'SCREEN_HINT':
      return 'Lightbulb';
    case 'SCREEN_TAP':
      return 'MousePointerClick';
    case 'SCREEN_NOT_APPLICABLE':
      return 'FileText';
    case 'WRONG_VALUE':
      return 'Replace';
    case 'SELF_REPORT':
      return 'MessageSquareText';
    default:
      return 'ClipboardList';
  }
}

// ---------- 머리 ----------

/** 상태 글: 마침 / 푸는 중 */
export function statusText(status) {
  return status === 'COMPLETED' ? '마침' : '푸는 중';
}

/** 회차 단독 화면의 제목: "별님의 회차". 가명을 아직 모르면 "회차". */
export function pageTitle(alias) {
  return alias ? `${alias}의 회차` : '회차';
}
