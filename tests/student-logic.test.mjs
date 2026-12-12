import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignmentLabel,
  createItemState,
  isSafetyItem,
  mathEquationModel,
  normalizeItem,
  parseStudentRoute,
  praiseSentence,
  remainingOptions,
  splitBoldNumbers,
  visualPromptStage,
} from '../src/student/logic.js';
import {
  SAFETY_TAG_CATALOG,
  SAFETY_TAG_COUNT,
  resolveSafetyTag,
  safetyTopicOf,
} from '../src/ui/picture/safetyTagCatalog.js';

test('학생 해시 라우팅: 학급 코드(#/c/CODE), 활동(#/a/ID), 기본 홈(#/)을 해석한다', () => {
  assert.deepEqual(parseStudentRoute('#/c/ab12cd'), { view: 'join', joinCode: 'AB12CD' });
  assert.deepEqual(parseStudentRoute('#/a/42'), { view: 'activity', assignmentId: 42 });
  assert.deepEqual(parseStudentRoute('#/'), { view: 'home' });
  assert.deepEqual(parseStudentRoute(''), { view: 'home' });
});

test('68개 닫힌 생활·안전 그림 태그 카탈로그가 정확히 68종이며 미등록 태그는 안전하게 폴백한다', () => {
  assert.equal(SAFETY_TAG_COUNT, 68);
  assert.equal(Object.keys(SAFETY_TAG_CATALOG).length, 68);
  assert.equal(resolveSafetyTag('table_wood').kind, 'art');
  assert.equal(resolveSafetyTag('safety_quake_desk').kind, 'icon');
  assert.equal(resolveSafetyTag('scene_fruit_alt').art, 'scene_fruit');
  assert.equal(resolveSafetyTag('unknown_tag_xyz').key, 'mascot_point');
  assert.equal(safetyTopicOf('SAFE-QUAKE-01').topic, '지진 안전');
  assert.equal(safetyTopicOf('LIFE-WASH-01').topic, '위생·손씻기');
});

test('생활·안전 문항의 단계별 시각 촉구는 정답 정보 없이 오답 소거만으로 보기 줄이기 → 마지막 보기 강조를 계산한다', () => {
  const item = normalizeItem({
    itemId: 901,
    seq: 0,
    label: '안1',
    kind: 'safety',
    form: null,
    role: 'MOIS-QUAKE-01',
    text: '지진으로 땅이 흔들릴 때 가장 먼저 해야 할 행동은 무엇일까요?',
    factId: 'SAFE-QUAKE-01',
    picture: { pic: 'safety', obj: 'table_wood', perGroup: 1, groupCount: 1, handle: false },
    blanks: [
      {
        seq: 0,
        slot: 'c',
        options: [0, 1, 2],
        optionLabels: [
          '탁자 아래로 들어가 머리를 보호한다',
          '창문 가까이 서서 구경한다',
          '엘리베이터를 타고 내려간다',
        ],
      },
    ],
  });

  assert.equal(isSafetyItem(item), true);
  let state = createItemState(item);
  assert.equal(visualPromptStage(item, state), 'none');
  assert.equal(remainingOptions(item, state).length, 3);

  // 1회 오답: 보기 줄이기 단계
  state = { ...state, triedByBlank: [[1]] };
  assert.equal(visualPromptStage(item, state), 'narrow');
  assert.equal(remainingOptions(item, state).length, 2);

  // 2회 오답: 남은 보기가 1개뿐 → 마지막 보기 강조 단계
  state = { ...state, triedByBlank: [[1, 2]] };
  assert.equal(visualPromptStage(item, state), 'highlight_last');
  assert.equal(remainingOptions(item, state).length, 1);
  assert.equal(remainingOptions(item, state)[0].value, 0);
});

test('수학 문항 식 모델: count, build(add), mul(빈칸 3개)와 구체적 칭찬 문장을 만든다', () => {
  const countItem = normalizeItem({
    itemId: 1,
    seq: 0,
    label: '가1',
    kind: 'count',
    form: null,
    role: '도입',
    text: '귤이 한 봉지에 2개씩 들어 있습니다. 6봉지가 있습니다.',
    picture: { pic: 'bag', obj: 'tangerine', perGroup: 2, groupCount: 6, handle: true },
    blanks: [{ seq: 0, slot: 'b', options: [10, 12, 13, 14] }],
  });

  const stateSelected = { ...createItemState(countItem), selected: 12 };
  const eq = mathEquationModel(countItem, stateSelected);
  assert.equal(eq.tokens[1].value, '12');
  assert.equal(eq.tokens[1].status, 'active');

  const stateSolved = { ...createItemState(countItem), done: true, solvedValues: [12] };
  assert.equal(praiseSentence(countItem, stateSolved), '귤 12개를 찾았습니다.');

  const segments = splitBoldNumbers(countItem.text);
  assert.ok(segments.some((s) => s.bold && s.text === '2개씩'));
  assert.ok(segments.some((s) => s.bold && s.text === '6봉지'));
});

test('활동 이름: 수학 활동과 생활·안전 활동 모두 간결한 한 줄 제목을 만든다', () => {
  assert.equal(
    assignmentLabel({ itemSetCode: 'mult-가', dan: null, variant: false, unit: { label: '가', place: '과일 가게' } }),
    '과일 가게',
  );
  assert.equal(
    assignmentLabel({ itemSetCode: 'mult-다-3', dan: 3, variant: false, unit: { label: '다', place: '빵집' } }),
    '빵집 · 3단',
  );
  assert.equal(
    assignmentLabel({
      itemSetCode: 'safety-life',
      dan: null,
      variant: false,
      unit: { label: '안', place: '생활·안전', title: '생활 속 안전을 지켜 봅시다' },
    }),
    '생활 속 안전을 지켜 봅시다',
  );
});
