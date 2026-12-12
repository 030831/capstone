// 활동 화면의 순수 함수. React 를 쓰지 않으므로 node --test 로 확인합니다(tests/teacherapp-activities.test.mjs).
// 표현 원칙은 labels.js 와 같습니다: 센 수만 쓰고 판정하는 말을 만들지 않습니다.
import { groupItemSets, unitName, variantLabel } from '../labels.js';
import { unitSceneArt } from '../../student/logic.js';

export { optionMark, isSafetyItem, equationTokens, blankChoices, answerText } from './itemShape.js';

const SAFETY_PREFIX = 'safety-';

/** 승인된 생활·안전 묶음인지(코드가 safety- 로 시작). */
export function isSafetySet(set) {
  return String(set?.code || '').startsWith(SAFETY_PREFIX);
}

/**
 * 이 학급에 보여 줄 묶음만 남깁니다. 서버가 ?classroomId= 로 거르기 전이나 후나 같게 보이도록,
 * 다른 학급의 안전 묶음(safety-c<학급 번호>)은 뺍니다. 공용(safety-life)과 수학은 그대로 둡니다.
 */
export function visibleSets(sets, classroomId) {
  return (sets || []).filter((s) => {
    const m = /^safety-c(\d+)$/.exec(String(s.code || ''));
    return !m || Number(m[1]) === Number(classroomId);
  });
}

/** 안전 묶음 카드 제목. 교사가 이름을 붙인 맞춤 세트(title)면 그 이름. */
export function safetyTitle(set) {
  const title = typeof set?.title === 'string' ? set.title.trim() : '';
  if (title) return title;
  return set?.code === 'safety-life' ? '공용 생활·안전' : '우리 학급 생활·안전';
}

/**
 * 선반에 놓을 카드. 수학은 묶음(가~마)마다 하나(변형은 칩), 안전은 묶음 하나가 카드 하나.
 * → { math: Card[], safety: Card[] }
 * Card = { key, code(첫 묶음의 코드), title, itemCount, art, safety, sets: [{ id, code, chip, itemCount }] }
 */
export function buildShelves(sets, classroomId) {
  const usable = visibleSets(sets, classroomId);
  const math = groupItemSets(usable.filter((s) => !isSafetySet(s))).map((g) => {
    const first = g.sets[0];
    return {
      key: `math-${g.label}`,
      code: first.code,
      title: unitName(first) || String(g.label),
      itemCount: Number(first.itemCount) || 0,
      art: unitSceneArt(g.unit?.label ?? g.label),
      safety: false,
      sets: g.sets.map((s) => ({
        id: s.id,
        code: s.code,
        chip: variantLabel(s),
        itemCount: Number(s.itemCount) || 0,
      })),
    };
  });
  const safety = usable
    .filter(isSafetySet)
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
    .map((s) => ({
      key: `safety-${s.code}`,
      code: s.code,
      title: safetyTitle(s),
      itemCount: Number(s.itemCount) || 0,
      art: 'mascot_point',
      safety: true,
      sets: [{ id: s.id, code: s.code, chip: '', itemCount: Number(s.itemCount) || 0 }],
    }));
  return { math, safety };
}

/** 묶음 id 가 들어 있는 카드(없으면 null). */
export function cardOfSet(shelves, setId) {
  for (const card of [...(shelves?.math || []), ...(shelves?.safety || [])]) {
    if (card.sets.some((s) => s.id === setId)) return card;
  }
  return null;
}

/** 열린 묶음의 이름 한 줄: "가 과일 가게 (한 번 더)" 대신 카드 제목 + 칩. */
export function openedTitle(card, set) {
  if (!card || !set) return '';
  return set.chip && set.chip !== '기본' ? `${card.title} (${set.chip})` : card.title;
}

/** 문항 수 글: "7문항". */
export function countText(n) {
  return `${Number(n) || 0}문항`;
}

// ---------- 학생 고르기 ----------

/** 활동을 이미 받은 학생 번호(그 묶음을 받은 것만). */
export function receivedStudentIds(assignments, itemSetId) {
  return new Set(
    (assignments || []).filter((a) => a.itemSetId === itemSetId).map((a) => a.studentId),
  );
}

/** 학생 목록(사용 중인 학생만). */
export function activeStudents(students) {
  return (students || []).filter((s) => s.active !== false);
}

/** 이 묶음을 아직 받지 않은 학생 번호(고를 수 있는 학생). */
export function eligibleIds(students, received) {
  return activeStudents(students)
    .filter((s) => !received.has(s.id))
    .map((s) => s.id);
}

/** 주소의 ?student= 로 미리 고를 학생: 학급에 있는 학생일 때만 [번호]. */
export function preselectedIds(queryStudent, students) {
  const id = Number(queryStudent);
  if (!Number.isInteger(id) || id <= 0) return [];
  return activeStudents(students).some((s) => s.id === id) ? [id] : [];
}

export function toggleId(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** 모두 고르기: 고를 수 있는 학생이 다 골라져 있으면 모두 빼고, 아니면 모두 고릅니다. */
export function toggleAll(selected, eligible) {
  const all = eligible.length > 0 && eligible.every((id) => selected.includes(id));
  return all ? [] : [...eligible];
}

/** 골라 둔 학생 중 이 묶음에서 고를 수 있는 학생만(받은 학생은 빠짐). 학생 목록 순서를 지킵니다. */
export function effectiveSelection(selected, eligible) {
  return eligible.filter((id) => selected.includes(id));
}

/** 학생 번호 → 가명(활동 주기 결과 문구용). */
export function namesById(students) {
  return Object.fromEntries((students || []).map((s) => [s.id, s.alias]));
}

/** 고른 학생 수 글: "3명을 골랐습니다" / "고른 학생이 없습니다". */
export function selectionText(count) {
  return count > 0 ? `${count}명을 골랐습니다` : '고른 학생이 없습니다';
}
