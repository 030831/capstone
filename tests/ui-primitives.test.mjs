// 공통 UI 프리미티브 순수 로직(src/ui/primitives/*.js)과 tokens.css 대비 확인: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EMPTY_TYPEAHEAD,
  TYPEAHEAD_RESET_MS,
  computePlacement,
  findSelectedIndex,
  firstEnabled,
  initialActiveIndex,
  isEnabled,
  lastEnabled,
  listKeyAction,
  nextEnabled,
  triggerKeyAction,
  typeaheadStep,
} from '../src/ui/primitives/selectLogic.js';
import {
  AUTO_DISMISS_MS,
  MAX_TOASTS,
  TONE_LABEL,
  autoDismissMs,
  enqueueToast,
  normalizeTone,
  remainingAfterPause,
  removeToast,
} from '../src/ui/primitives/toastLogic.js';
import { activeTabIndex, nextTabIndex, panelId, tabId, tabIndexFor } from '../src/ui/primitives/tabsLogic.js';
import {
  BADGE_TONES,
  ILLUSTRATIONS,
  LIVE_DEFAULT_LABEL,
  LIVE_STATES,
  cssSize,
  lineWidths,
  normalizeBadgeTone,
  normalizeIllustration,
  normalizeLiveState,
} from '../src/ui/primitives/badgeLogic.js';

const opts = (...labels) => labels.map((l, i) => (typeof l === 'string' ? { value: i, label: l } : { value: i, ...l }));

// ---------- PopoverSelect: 키보드 이동 ----------
test('nextEnabled: 비활성 항목은 건너뛰고 끝에서 멈춘다', () => {
  const o = opts('가', { label: '나', disabled: true }, '다', { label: '라', disabled: true });
  assert.equal(nextEnabled(o, 0, 1), 2);
  assert.equal(nextEnabled(o, 2, -1), 0);
  assert.equal(nextEnabled(o, 2, 1), 2, '뒤가 모두 비활성이면 제자리');
  assert.equal(nextEnabled(o, 0, -1), 0, '맨 앞에서 위로 가도 제자리');
});

test('nextEnabled: 활성 위치가 없으면(-1) 아래는 첫 항목, 위는 마지막 활성 항목', () => {
  const o = opts({ label: '가', disabled: true }, '나', '다', { label: '라', disabled: true });
  assert.equal(nextEnabled(o, -1, 1), 1);
  assert.equal(nextEnabled(o, -1, -1), 2);
  assert.equal(nextEnabled([], -1, 1), -1);
});

test('모두 비활성이면 firstEnabled·lastEnabled·nextEnabled 가 -1', () => {
  const o = opts({ label: '가', disabled: true }, { label: '나', disabled: true });
  assert.equal(firstEnabled(o), -1);
  assert.equal(lastEnabled(o), -1);
  assert.equal(nextEnabled(o, -1, 1), -1);
  assert.equal(isEnabled(o[0]), false);
  assert.equal(isEnabled(undefined), false);
});

test('findSelectedIndex: 값은 === 로 비교해 숫자와 문자를 섞지 않는다', () => {
  const o = [
    { value: 1, label: '하나' },
    { value: '2', label: '둘' },
    { value: '', label: '비움' },
  ];
  assert.equal(findSelectedIndex(o, 1), 0);
  assert.equal(findSelectedIndex(o, 2), -1);
  assert.equal(findSelectedIndex(o, '2'), 1);
  assert.equal(findSelectedIndex(o, ''), 2);
});

test('initialActiveIndex: 고른 항목에서 열고, 값이 없거나 비활성이면 첫 활성 항목', () => {
  const o = opts({ label: '가', disabled: true }, '나', { label: '다', disabled: true });
  assert.equal(initialActiveIndex(o, 1), 1);
  assert.equal(initialActiveIndex(o, 99), 1);
  assert.equal(initialActiveIndex(o, 2), 1, '고른 값이 비활성이면 첫 활성');
});

test('triggerKeyAction: ArrowDown·ArrowUp·Enter·Space 는 열고, Home·End 는 처음·끝에서 연다', () => {
  for (const k of ['ArrowDown', 'ArrowUp', 'Enter', ' ']) assert.deepEqual(triggerKeyAction(k), { open: true, active: 'selected' });
  assert.deepEqual(triggerKeyAction('Home'), { open: true, active: 'first' });
  assert.deepEqual(triggerKeyAction('End'), { open: true, active: 'last' });
  assert.equal(triggerKeyAction('a'), null);
  assert.equal(triggerKeyAction('Escape'), null);
});

test('listKeyAction: 화살표·Home·End 이동과 preventDefault', () => {
  const o = opts('가', { label: '나', disabled: true }, '다', '라');
  const base = { options: o, active: 0 };
  let r = listKeyAction({ ...base, key: 'ArrowDown' });
  assert.equal(r.active, 2);
  assert.equal(r.preventDefault, true);
  r = listKeyAction({ ...base, key: 'End' });
  assert.equal(r.active, 3);
  r = listKeyAction({ options: o, active: 3, key: 'Home' });
  assert.equal(r.active, 0);
  r = listKeyAction({ options: o, active: 2, key: 'ArrowUp' });
  assert.equal(r.active, 0, '비활성 건너뜀');
  r = listKeyAction({ ...base, key: 'q' });
  assert.equal(r.preventDefault, false);
  assert.equal(r.active, 0);
});

test('listKeyAction: Enter·Space 는 고르고 닫고 트리거로, Escape 는 고르지 않고 닫고 트리거로, Tab 은 닫기만', () => {
  const o = opts('가', '나');
  for (const key of ['Enter', ' ']) {
    const r = listKeyAction({ options: o, active: 1, key });
    assert.deepEqual([r.commit, r.close, r.focusTrigger], [true, true, true]);
  }
  const esc = listKeyAction({ options: o, active: 1, key: 'Escape' });
  assert.deepEqual([esc.commit, esc.close, esc.focusTrigger], [false, true, true]);
  const tab = listKeyAction({ options: o, active: 1, key: 'Tab' });
  assert.deepEqual([tab.commit, tab.close, tab.focusTrigger, tab.preventDefault], [false, true, false, false]);
});

test('listKeyAction: 활성 항목이 없거나 비활성이면 Enter 로 고르지 않는다', () => {
  const o = opts('가', { label: '나', disabled: true });
  assert.equal(listKeyAction({ options: o, active: -1, key: 'Enter' }).commit, false);
  assert.equal(listKeyAction({ options: o, active: 1, key: 'Enter' }).commit, false);
});

// ---------- PopoverSelect: typeahead ----------
test('typeaheadStep: 글자로 시작하는 항목으로 이동하고 비활성 항목은 건너뛴다', () => {
  const o = opts('사과', { label: '바나나', disabled: true }, '바다', '포도');
  let r = typeaheadStep(EMPTY_TYPEAHEAD, '바', 1000, o, 0);
  assert.equal(r.index, 2, '비활성 바나나를 건너뛰고 바다');
  r = typeaheadStep(EMPTY_TYPEAHEAD, '포', 1000, o, 0);
  assert.equal(r.index, 3);
  r = typeaheadStep(EMPTY_TYPEAHEAD, '허', 1000, o, 0);
  assert.equal(r.index, null);
});

test('typeaheadStep: 0.7초 안에 이어 친 글자는 한 단어로 모은다', () => {
  const o = opts('서울', '서해', '서귀포');
  let r = typeaheadStep(EMPTY_TYPEAHEAD, '서', 1000, o, 0);
  assert.equal(r.index, 0);
  r = typeaheadStep(r.state, '귀', 1000 + 300, o, r.index);
  assert.equal(r.state.buffer, '서귀');
  assert.equal(r.index, 2);
});

test('typeaheadStep: 0.7초가 지나면 새로 시작한다', () => {
  const o = opts('서울', '서해', '동해');
  let r = typeaheadStep(EMPTY_TYPEAHEAD, '서', 1000, o, 0);
  r = typeaheadStep(r.state, '동', 1000 + TYPEAHEAD_RESET_MS + 1, o, r.index);
  assert.equal(r.state.buffer, '동');
  assert.equal(r.index, 2);
});

test('typeaheadStep: 같은 글자를 반복해 치면 그 글자로 시작하는 항목을 차례로 돈다', () => {
  const o = opts('amber', 'apple', 'banana', 'avocado');
  let r = typeaheadStep(EMPTY_TYPEAHEAD, 'a', 0, o, 0);
  assert.equal(r.index, 0, '처음 한 번은 현재 항목이 이미 맞으니 그대로');
  r = typeaheadStep(r.state, 'a', 100, o, r.index);
  assert.equal(r.index, 1);
  r = typeaheadStep(r.state, 'a', 200, o, r.index);
  assert.equal(r.index, 3);
  r = typeaheadStep(r.state, 'a', 300, o, r.index);
  assert.equal(r.index, 0, '끝에서 처음으로');
});

test('typeaheadStep: 대소문자를 가리지 않고, Enter·Arrow 같은 키와 처음 Space 는 무시한다', () => {
  const o = opts('Apple', 'Banana');
  assert.equal(typeaheadStep(EMPTY_TYPEAHEAD, 'b', 0, o, 0).index, 1);
  assert.equal(typeaheadStep(EMPTY_TYPEAHEAD, 'B', 0, o, 0).index, 1);
  const enter = typeaheadStep(EMPTY_TYPEAHEAD, 'Enter', 0, o, 0);
  assert.equal(enter.index, null);
  assert.equal(enter.state, EMPTY_TYPEAHEAD);
  assert.equal(typeaheadStep(EMPTY_TYPEAHEAD, ' ', 0, o, 0).index, null);
});

test('typeaheadStep: 단어 중간의 Space 는 글자로 받는다', () => {
  const o = opts('새 학급', '새싹', '시연반');
  let r = typeaheadStep(EMPTY_TYPEAHEAD, '새', 0, o, 2);
  assert.equal(r.index, 0);
  r = typeaheadStep(r.state, ' ', 100, o, r.index);
  assert.equal(r.state.buffer, '새 ');
  assert.equal(r.index, 0);
});

// ---------- PopoverSelect: 펼침 위치 ----------
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

test('computePlacement: 아래가 넉넉하면 아래로, 트리거 왼쪽에 맞춘다', () => {
  const p = computePlacement({ triggerRect: rect(100, 100, 160, 40), viewport: { width: 1280, height: 800 }, contentHeight: 200, contentWidth: 160 });
  assert.equal(p.side, 'bottom');
  assert.equal(p.top, 146);
  assert.equal(p.left, 100);
  assert.equal(p.width, 160);
});

test('computePlacement: 아래가 모자라고 위가 더 넓으면 위로 펼친다', () => {
  const p = computePlacement({ triggerRect: rect(100, 700, 160, 40), viewport: { width: 1280, height: 800 }, contentHeight: 220, contentWidth: 160 });
  assert.equal(p.side, 'top');
  assert.equal(p.top, 700 - 6 - 220);
});

test('computePlacement: 둘 다 모자라면 더 넓은 쪽에서 maxHeight 로 줄이고 안에서 스크롤', () => {
  const p = computePlacement({ triggerRect: rect(10, 200, 160, 40), viewport: { width: 400, height: 600 }, contentHeight: 900, contentWidth: 160 });
  assert.equal(p.side, 'bottom');
  assert.equal(p.maxHeight, 600 - 240 - 6 - 8);
  const up = computePlacement({ triggerRect: rect(10, 400, 160, 40), viewport: { width: 400, height: 600 }, contentHeight: 900, contentWidth: 160 });
  assert.equal(up.side, 'top');
  assert.equal(up.maxHeight, 400 - 6 - 8);
});

test('computePlacement: 360px 폭에서도 가장자리 8px 안에 머문다(오른쪽 정렬·왼쪽 끝·넓은 목록)', () => {
  const vw = { width: 360, height: 640 };
  const a = computePlacement({ triggerRect: rect(230, 10, 120, 40), viewport: vw, contentHeight: 100, contentWidth: 320 });
  assert.ok(a.left >= 8 && a.left + a.width <= 352, JSON.stringify(a));
  const b = computePlacement({ triggerRect: rect(4, 10, 120, 40), viewport: vw, contentHeight: 100, contentWidth: 120, align: 'end' });
  assert.ok(b.left >= 8, JSON.stringify(b));
  const c = computePlacement({ triggerRect: rect(0, 10, 120, 40), viewport: vw, contentHeight: 100, contentWidth: 900 });
  assert.equal(c.width, 344);
  assert.equal(c.left, 8);
});

test('computePlacement: align=end 는 트리거 오른쪽 끝에 맞추고, 트리거보다 좁아지지 않는다', () => {
  const p = computePlacement({ triggerRect: rect(500, 10, 200, 40), viewport: { width: 1280, height: 800 }, contentHeight: 100, contentWidth: 120, align: 'end' });
  assert.equal(p.width, 200);
  assert.equal(p.left, 500);
  const q = computePlacement({ triggerRect: rect(500, 10, 100, 40), viewport: { width: 1280, height: 800 }, contentHeight: 100, contentWidth: 260, align: 'end' });
  assert.equal(q.left, 600 - 260);
});

// ---------- Toast ----------
const t = (id, tone = 'info') => ({ id, tone, title: `알림 ${id}` });

test('enqueueToast: 최대 3개, 넘치면 오래된 것부터 뺀다', () => {
  assert.equal(MAX_TOASTS, 3);
  let q = [];
  for (const id of ['a', 'b', 'c']) q = enqueueToast(q, t(id));
  assert.deepEqual(q.map((x) => x.id), ['a', 'b', 'c']);
  q = enqueueToast(q, t('d'));
  assert.deepEqual(q.map((x) => x.id), ['b', 'c', 'd']);
  q = enqueueToast(q, t('e', 'success'));
  assert.deepEqual(q.map((x) => x.id), ['c', 'd', 'e']);
});

test('enqueueToast: 같은 id 는 하나로 합쳐 맨 뒤로 보내고, 모르는 tone 은 info 가 된다', () => {
  let q = [t('a'), t('b')];
  q = enqueueToast(q, { id: 'a', tone: 'bogus', title: '다시' });
  assert.deepEqual(q.map((x) => x.id), ['b', 'a']);
  assert.equal(q[1].title, '다시');
  assert.equal(q[1].tone, 'info');
  assert.equal(normalizeTone('caution'), 'caution');
  assert.equal(normalizeTone(undefined), 'info');
});

test('enqueueToast: 원래 배열을 바꾸지 않는다', () => {
  const q = [t('a')];
  const next = enqueueToast(q, t('b'));
  assert.equal(q.length, 1);
  assert.notEqual(next, q);
});

test('removeToast: id 로 하나만 뺀다', () => {
  assert.deepEqual(removeToast([t('a'), t('b'), t('c')], 'b').map((x) => x.id), ['a', 'c']);
  assert.equal(removeToast([t('a')], 'zzz').length, 1);
});

test('autoDismissMs: success·info 는 6초, caution 은 닫기를 누를 때까지(null)', () => {
  assert.equal(AUTO_DISMISS_MS, 6000);
  assert.equal(autoDismissMs('success'), 6000);
  assert.equal(autoDismissMs('info'), 6000);
  assert.equal(autoDismissMs('caution'), null);
  assert.equal(autoDismissMs('???'), 6000);
});

test('remainingAfterPause: 멈추면 지난 시간만큼 줄고, 너무 짧게 끝나지 않게 1.5초는 남긴다', () => {
  assert.equal(remainingAfterPause(6000, 0, 2000), 4000);
  assert.equal(remainingAfterPause(6000, 0, 5900), 1500);
  assert.equal(remainingAfterPause(6000, 1000, 500), 6000, '시계가 거꾸로 가도 늘어나지 않는다');
});

test('TONE_LABEL: 세 가지 종류가 글자로도 읽힌다', () => {
  assert.deepEqual(Object.keys(TONE_LABEL).sort(), ['caution', 'info', 'success']);
});

// ---------- SegmentedTabs ----------
const TABS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('로빙 tabindex: 선택된 탭만 0, 값이 없으면 첫 탭이 0', () => {
  assert.deepEqual(TABS.map((_, i) => tabIndexFor(TABS, 'b', i)), [-1, 0, -1]);
  assert.deepEqual(TABS.map((_, i) => tabIndexFor(TABS, undefined, i)), [0, -1, -1]);
  assert.deepEqual(TABS.map((_, i) => tabIndexFor(TABS, 'zzz', i)), [0, -1, -1]);
  assert.equal(activeTabIndex(TABS, 'c'), 2);
});

test('nextTabIndex: ←/→ 는 순환하고 Home·End 는 처음·끝', () => {
  assert.equal(nextTabIndex(3, 0, 'ArrowRight'), 1);
  assert.equal(nextTabIndex(3, 2, 'ArrowRight'), 0);
  assert.equal(nextTabIndex(3, 0, 'ArrowLeft'), 2);
  assert.equal(nextTabIndex(3, 1, 'Home'), 0);
  assert.equal(nextTabIndex(3, 1, 'End'), 2);
});

test('nextTabIndex: 가로 탭은 ↑/↓ 와 모르는 키를 무시하고, 세로 탭은 ↑/↓ 도 받는다', () => {
  assert.equal(nextTabIndex(3, 0, 'ArrowDown'), null);
  assert.equal(nextTabIndex(3, 0, 'Enter'), null);
  assert.equal(nextTabIndex(3, 0, 'ArrowDown', { vertical: true }), 1);
  assert.equal(nextTabIndex(3, 0, 'ArrowUp', { vertical: true }), 2);
  assert.equal(nextTabIndex(0, 0, 'ArrowRight'), null);
  assert.equal(nextTabIndex(1, 0, 'ArrowRight'), 0);
});

test('탭·패널 id 는 계약대로 `${idPrefix}-tab-${id}`, `${idPrefix}-panel-${id}`', () => {
  assert.equal(tabId('sbx', 'quake'), 'sbx-tab-quake');
  assert.equal(panelId('sbx', 'quake'), 'sbx-panel-quake');
});

// ---------- StatusBadge · LiveDot · Skeleton · EmptyState ----------
test('배지 tone 은 7종이고 모르는 값은 neutral', () => {
  assert.deepEqual([...BADGE_TONES], ['neutral', 'leaf', 'water', 'plum', 'tangerine', 'ink', 'blocked']);
  assert.equal(normalizeBadgeTone('blocked'), 'blocked');
  assert.equal(normalizeBadgeTone('red'), 'neutral');
  assert.equal(normalizeBadgeTone(undefined), 'neutral');
});

test('LiveDot 상태 3종, 모르는 값은 offline, 기본 이름은 모두 글자가 있다', () => {
  assert.deepEqual([...LIVE_STATES], ['live', 'connecting', 'offline']);
  assert.equal(normalizeLiveState('x'), 'offline');
  for (const s of LIVE_STATES) assert.ok(LIVE_DEFAULT_LABEL[s].length > 0);
});

test('EmptyState 그림 6종, 모르는 이름은 items', () => {
  assert.deepEqual([...ILLUSTRATIONS], ['classroom', 'students', 'records', 'search', 'server', 'items']);
  assert.equal(normalizeIllustration('students'), 'students');
  assert.equal(normalizeIllustration('nope'), 'items');
});

test('Skeleton 크기: 숫자는 px, 문자열은 그대로, 없으면 기본값', () => {
  assert.equal(cssSize(16, '1px'), '16px');
  assert.equal(cssSize('100%', '1px'), '100%');
  assert.equal(cssSize(undefined, '40px'), '40px');
  assert.deepEqual(lineWidths(3), [100, 100, 62]);
  assert.deepEqual(lineWidths(1), [100]);
  assert.deepEqual(lineWidths(0), [100]);
});

// ---------- tokens.css 대비(WCAG 2.x) ----------
const css = readFileSync(new URL('../src/ui/tokens.css', import.meta.url), 'utf8');
const token = (name) => {
  const m = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  assert.ok(m, `${name} 토큰이 tokens.css 에 있어야 합니다`);
  return m[1];
};
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('배지 7종: 글자·바탕 대비 4.5:1 이상, bg/ink/line 토큰이 모두 있다', () => {
  for (const tone of BADGE_TONES) {
    const bg = token(`--badge-${tone}-bg`);
    const ink = token(`--badge-${tone}-ink`);
    token(`--badge-${tone}-line`);
    assert.ok(contrast(bg, ink) >= 4.5, `${tone}: ${contrast(bg, ink).toFixed(2)}`);
  }
});

test('보조 글자·포커스 링·연결 점·토스트 글자 대비', () => {
  const muted = token('--muted');
  for (const bgName of ['--surface-canvas', '--surface-card', '--surface-subtle']) {
    assert.ok(contrast(token(bgName), muted) >= 4.5, `muted on ${bgName}`);
  }
  const focus = token('--focus');
  assert.ok(contrast(token('--surface-card'), focus) >= 3, 'focus ring 3:1');
  assert.ok(contrast(token('--surface-canvas'), focus) >= 3);
  for (const dot of ['--live-on', '--live-connecting', '--live-off']) {
    assert.ok(contrast(token('--surface-card'), token(dot)) >= 3, `${dot} 3:1`);
  }
  assert.ok(contrast(token('--surface-card'), token('--ink')) >= 4.5);
  assert.ok(contrast(token('--badge-tangerine-bg'), token('--badge-tangerine-ink')) >= 4.5);
});

test('tokens.css: v2 이름이 모두 있고 기존 학생 앱 값은 그대로다', () => {
  for (const name of [
    '--surface-canvas', '--surface-subtle', '--surface-card', '--surface-elevated', '--surface-glass',
    '--shadow-xs', '--shadow-sm', '--shadow-md', '--shadow-lg', '--ease-out-quart', '--focus-ring',
  ]) {
    assert.ok(css.includes(`${name}:`), name);
  }
  assert.match(css, /--ink:\s*#1d2b24/);
  assert.match(css, /--leaf:\s*#2e7d4f/);
  assert.match(css, /--shadow-choice:\s*0 3px 0 rgba\(29, 43, 36, 0\.16\)/);
  assert.match(css, /--hit-student:\s*72px/);
});

test('tokens.css: 빨강 계열 색을 배지 토큰에 쓰지 않는다', () => {
  for (const tone of BADGE_TONES) {
    for (const part of ['bg', 'ink', 'line']) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(token(`--badge-${tone}-${part}`).slice(i, i + 2), 16));
      assert.ok(!(r > 150 && r > g * 1.6 && r > b * 1.6), `${tone}-${part} 가 빨강에 가깝다`);
    }
  }
});
