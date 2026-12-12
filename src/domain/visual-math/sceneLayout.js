// 그림을 놓는 자리 계산(참고 구현). 순수 함수만 있다. 화면 코드(React)와 무관하다.
// 제품에서는 src/ui/picture/sceneLayout.js 로 옮겨 그대로 써도 되고, 같은 시험(scene-layout.test.mjs)을 통과하는 다른 구현으로 바꿔도 된다.
//
// 좌표계: 상자(box)의 왼쪽 위가 (0,0), 단위는 px. 사물 하나는 한 변이 cell 인 정사각형 칸에 그린다.
// 쓰는 순서: 1) fitCell 로 칸 크기를 정한다(한 장면 안, 또는 한 문제의 보기들 사이에서는 가장 작은 값을 함께 쓴다)
//            2) place 로 자리를 받는다.

export const LAYOUTS = {
  single: { max: 1 },
  row_wide: { max: 5, gap: 0.6 },
  row_narrow: { max: 5, gap: 0.15 },
  grid3: { max: 6, cols: 3, gap: 0.15 }, // 한 줄에 3개씩, 칸 보기(tray) 안에서 4개 이상일 때 쓴다
  frame5: { max: 5, cols: 5, rows: 1 },
  frame10: { max: 10, cols: 5, rows: 2 },
  scatter: { max: 12, cols: 4, rows: 3, fill: 0.65, jitter: 0.1 },
};
const FRAME_PAD = 0.12; // 틀의 한 칸 안에서 사물 둘레에 두는 여백(칸 크기에 대한 비율)

function assertArgs(layout, n) {
  const L = LAYOUTS[layout];
  if (!L) throw new Error('모르는 배치: ' + layout);
  if (!Number.isInteger(n) || n < 0 || n > L.max) throw new Error(`${layout}에는 0~${L.max}개만 놓을 수 있다: ${n}`);
  return L;
}

// 씨앗으로 정해지는 난수(0 이상 1 미만)
function rngOf(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// n개를 이 배치로 상자에 놓을 때 쓸 수 있는 가장 큰 칸 크기
export function fitCell(layout, n, box) {
  const L = assertArgs(layout, n);
  const k = Math.max(n, 1);
  if (layout === 'single') return Math.min(box.w, box.h);
  if (layout === 'row_wide' || layout === 'row_narrow') return Math.min(box.h, box.w / (k + (k - 1) * L.gap));
  if (layout === 'grid3') { const rows = Math.ceil(k / L.cols); const cols = Math.min(k, L.cols); return Math.min(box.w / (cols + (cols - 1) * L.gap), box.h / (rows + (rows - 1) * L.gap)); }
  if (layout === 'frame5' || layout === 'frame10') return Math.min(box.w / L.cols, box.h / L.rows) * (1 - 2 * FRAME_PAD);
  return Math.min(box.w / L.cols, box.h / L.rows) * L.fill; // scatter
}

// 자리: [{x, y}] (칸의 왼쪽 위). cell 은 fitCell 이 준 값 이하여야 한다.
export function place(layout, n, box, cell, seed = 1) {
  const L = assertArgs(layout, n);
  const out = [];
  if (n === 0) return out;
  if (layout === 'single') return [{ x: (box.w - cell) / 2, y: (box.h - cell) / 2 }];
  if (layout === 'row_wide' || layout === 'row_narrow') {
    const step = cell * (1 + L.gap);
    const total = cell + step * (n - 1);
    const x0 = (box.w - total) / 2;
    for (let i = 0; i < n; i++) out.push({ x: x0 + step * i, y: (box.h - cell) / 2 });
    return out;
  }
  if (layout === 'grid3') {
    const rows = Math.ceil(n / L.cols); const step = cell * (1 + L.gap);
    const y0 = (box.h - (cell + step * (rows - 1))) / 2;
    for (let r = 0; r < rows; r++) {
      const inRow = Math.min(L.cols, n - r * L.cols);
      const x0 = (box.w - (cell + step * (inRow - 1))) / 2;
      for (let c = 0; c < inRow; c++) out.push({ x: x0 + step * c, y: y0 + step * r });
    }
    return out;
  }
  if (layout === 'frame5' || layout === 'frame10') {
    const slot = cell / (1 - 2 * FRAME_PAD); // 틀의 한 칸
    const x0 = (box.w - slot * L.cols) / 2;
    const y0 = (box.h - slot * L.rows) / 2;
    for (let i = 0; i < n; i++) {
      const c = i % L.cols; const r = Math.floor(i / L.cols);
      out.push({ x: x0 + slot * c + (slot - cell) / 2, y: y0 + slot * r + (slot - cell) / 2 });
    }
    return out;
  }
  // scatter: 보이지 않는 격자에서 씨앗으로 n칸을 고르고 칸 안에서 조금 흔든다
  const grid = cell / L.fill;
  const x0 = (box.w - grid * L.cols) / 2;
  const y0 = (box.h - grid * L.rows) / 2;
  const rng = rngOf(seed);
  const cells = Array.from({ length: L.cols * L.rows }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  for (const idx of cells.slice(0, n).sort((a, b) => a - b)) {
    const c = idx % L.cols; const r = Math.floor(idx / L.cols);
    const jx = (rng() * 2 - 1) * L.jitter * grid; const jy = (rng() * 2 - 1) * L.jitter * grid;
    out.push({ x: x0 + grid * c + (grid - cell) / 2 + jx, y: y0 + grid * r + (grid - cell) / 2 + jy });
  }
  return out;
}

// 틀의 선을 그릴 때 쓰는 값: 틀 전체의 자리와 한 칸의 크기
export function frameGeometry(layout, box, cell) {
  const L = LAYOUTS[layout];
  if (!L || !L.cols || layout === 'scatter' || layout === 'grid3') return null;
  const slot = cell / (1 - 2 * FRAME_PAD);
  return { x: (box.w - slot * L.cols) / 2, y: (box.h - slot * L.rows) / 2, slot, cols: L.cols, rows: L.rows };
}

// 점 보기: 왼쪽부터 놓고 5개마다 줄을 바꾼다. 돌려주는 값은 점의 중심과 반지름.
export function placeDots(n, box) {
  if (!Number.isInteger(n) || n < 1 || n > 10) throw new Error('점은 1~10개: ' + n);
  const cols = Math.min(n, 5); const rows = Math.ceil(n / 5);
  const slot = Math.min(box.w / 5, box.h / 2); // 개수와 상관없이 점 크기를 같게 하려고 늘 5×2 기준으로 잡는다
  const r = slot * 0.32;
  const x0 = (box.w - slot * cols) / 2; const y0 = (box.h - slot * rows) / 2;
  return Array.from({ length: n }, (_, i) => ({ cx: x0 + slot * (i % 5) + slot / 2, cy: y0 + slot * Math.floor(i / 5) + slot / 2, r }));
}
