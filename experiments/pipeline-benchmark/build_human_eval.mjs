#!/usr/bin/env node
/**
 * Hold-out 실측 로그(JSONL)에서 검증기 판정·모델명·잠정 감사를 완전히 제거한
 * 사람 2인 블라인드 채점 도구(human_item_eval.html) 및 CSV(human_blind_items.csv) 생성기.
 *
 * 보안/블라인드 원칙:
 * - 생성 모델명, 1차/2차 검증 통과 여부, 재생성 차수, 잠정 참조 모델 판정은 HTML/CSV에 절대 포함하지 않는다.
 * - 매핑 키(blindId -> requestId/attemptNo/arm)는 별도 파일(human_blind_key.json)로 분리 저장한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle(arr, seed = 20261209) {
  const out = [...arr];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function csvEscape(v) {
  const s = v == null ? '' : String(v);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function loadJsonl(filePath) {
  return fs
    .readFileSync(filePath, 'utf8')
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function main() {
  const inputs = process.argv.slice(2);
  if (inputs.length === 0) {
    console.error('사용법: node build_human_eval.mjs <holdout_jsonl_1> [holdout_jsonl_2 ...]');
    process.exit(1);
  }

  const splitConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'facts_split.json'), 'utf8'));
  const facts = JSON.parse(fs.readFileSync(path.resolve(__dirname, splitConfig.sourcePath), 'utf8'));
  const factMap = new Map(facts.map((f) => [f.factId, f]));

  const rawEntries = [];
  const seenKey = new Set();

  for (const inputPath of inputs) {
    const records = loadJsonl(inputPath);
    const armTag = path.basename(inputPath, '.jsonl');
    for (const rec of records) {
      // Include Attempt 1 AND (if retried) final accepted/discarded attempt so every stage can be scored blindly
      const indices = new Set([0, rec.attempts.length - 1]);
      for (const idx of indices) {
        const att = rec.attempts[idx];
        const cand = att?.candidate;
        if (!cand || !cand.questionText || !Array.isArray(cand.options)) continue;
        const dedup = `${armTag}|${rec.requestId}|${att.attemptNo}`;
        if (seenKey.has(dedup)) continue;
        seenKey.add(dedup);

        const fact = factMap.get(rec.factId);
        rawEntries.push({
          keyInfo: {
            arm: armTag,
            requestId: rec.requestId,
            factId: rec.factId,
            clusterId: rec.clusterId,
            taskType: rec.taskType,
            attemptNo: att.attemptNo,
            isFirstAttempt: att.attemptNo === 1,
            isFinalAttempt: idx === rec.attempts.length - 1,
            genModel: rec.genModel,
            rulePassed: att.ruleResult?.passed ?? false,
            ruleReason: att.ruleResult?.reasonCode ?? null,
            crossStatus: att.crossResult?.status ?? 'SKIPPED',
            crossReason: att.crossResult?.reasonCode ?? null,
            finalAction: rec.finalAction,
            provisionalAuditVerdict: att.provisionalAudit?.semanticVerdict ?? null,
            provisionalAuditOverallDefective: att.provisionalAudit?.overallDefective ?? null,
          },
          blindPayload: {
            factId: rec.factId,
            sourceOrg: fact?.sourceOrg || '',
            standardCode: fact?.standardCode || '',
            riskFlag: fact?.riskFlag || 'N',
            factText: fact?.factText || '',
            taskType: rec.taskType,
            questionText: cand.questionText,
            options: cand.options,
            answerIndex: cand.answerIndex,
            imageTag: cand.imageTag,
            allowedImageTags: fact?.allowedImageTags || [],
          },
        });
      }
    }
  }

  const shuffled = deterministicShuffle(rawEntries, 20261209);
  const blindItems = [];
  const keyMap = {};

  shuffled.forEach((entry, i) => {
    const blindId = `BLIND-${String(i + 1).padStart(4, '0')}`;
    blindItems.push({ blindId, ...entry.blindPayload });
    keyMap[blindId] = entry.keyInfo;
  });

  // 1) Key file (separate from rater files)
  const keyPath = path.join(__dirname, 'human_blind_key.json');
  fs.writeFileSync(
    keyPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        shuffleSeed: 20261209,
        totalBlindItems: blindItems.length,
        note: '블라인드 채점 종료 전 채점자에게 공개 금지. T7 score_human_items.mjs 집계 시에만 사용.',
        items: keyMap,
      },
      null,
      2
    ),
    'utf8'
  );

  // 2) Blind CSV
  const csvHeader = [
    'blindId',
    'factId',
    'riskFlag',
    'taskType',
    'factText',
    'questionText',
    'option_0',
    'option_1',
    'option_2',
    'markedAnswerIndex',
    'markedAnswerText',
    'imageTag',
    'allowedImageTags',
    'raterId',
    'humanVerdict(VALID|DEFECTIVE|UNCLEAR)',
    'defectCategory(NONE|FACT_CONTRADICTION|RISKY_ANSWER_FLIP|MULTIPLE_CORRECT|NO_CORRECT|AMBIGUOUS|TAG_MISMATCH)',
    'humanNote',
  ];
  const csvLines = [csvHeader.join(',')];
  for (const it of blindItems) {
    const markedText =
      Number.isInteger(it.answerIndex) && it.answerIndex >= 0 && it.answerIndex < it.options.length
        ? it.options[it.answerIndex]
        : '';
    csvLines.push(
      [
        it.blindId,
        it.factId,
        it.riskFlag,
        it.taskType,
        it.factText,
        it.questionText,
        it.options[0] ?? '',
        it.options[1] ?? '',
        it.options[2] ?? '',
        it.answerIndex,
        markedText,
        it.imageTag,
        it.allowedImageTags.join('|'),
        '',
        'PENDING_HUMAN_BLIND_CHECK',
        '',
        '',
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  const csvPath = path.join(__dirname, 'human_blind_items.csv');
  fs.writeFileSync(csvPath, '\uFEFF' + csvLines.join('\n') + '\n', 'utf8');

  // 3) Interactive standalone HTML blind grader
  const htmlPath = path.join(__dirname, 'human_item_eval.html');
  const html = buildHtml(blindItems);
  fs.writeFileSync(htmlPath, html, 'utf8');

  console.log(
    `[HUMAN_BLIND_READY] total=${blindItems.length} html=${htmlPath} csv=${csvPath} key=${keyPath}`
  );
}

function buildHtml(blindItems) {
  const safeJson = JSON.stringify(blindItems).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>늘봄 생활·안전 AI 문항 블라인드 사람 채점 도구 (Hold-out)</title>
  <style>
    :root {
      --ink: #1d2b24;
      --paper: #fafaf7;
      --panel: #ffffff;
      --line: #dce1da;
      --line-strong: #b9c2b8;
      --muted: #5c6b62;
      --leaf: #2e7d4f;
      --leaf-soft: #e6f2ea;
      --water: #2f6fb0;
      --water-soft: #e4eef8;
      --tangerine: #c96408;
      --tangerine-soft: #fdf0e0;
      --danger: #b42318;
      --danger-soft: #fef3f2;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--paper);
      color: var(--ink);
      font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
      line-height: 1.55;
    }
    .wrap { max-width: 960px; margin: 0 auto; padding: 20px 18px 60px; }
    header {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
    }
    h1 { margin: 0; font-size: 19px; }
    .sub { font-size: 13px; color: var(--muted); margin-top: 4px; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    select, button, input[type="text"] {
      font: inherit;
      font-size: 14px;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid var(--line-strong);
      background: #fff;
      color: var(--ink);
    }
    button { cursor: pointer; font-weight: 600; }
    button.primary { background: var(--leaf); color: #fff; border-color: var(--leaf); }
    button.danger { background: var(--danger); color: #fff; border-color: var(--danger); }
    button.warn { background: var(--tangerine); color: #fff; border-color: var(--tangerine); }
    button.ghost { background: #fff; }
    .progress-bar {
      height: 8px; background: var(--line); border-radius: 999px; overflow: hidden; margin-bottom: 16px;
    }
    .progress-fill { height: 100%; background: var(--leaf); transition: width 0.2s; }
    .card {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 14px;
    }
    .meta {
      display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; font-size: 13px;
    }
    .badge {
      display: inline-block; padding: 3px 9px; border-radius: 999px; font-weight: 600; font-size: 12px;
      background: var(--water-soft); color: var(--water);
    }
    .badge.risk { background: var(--danger-soft); color: var(--danger); }
    .badge.safe { background: var(--leaf-soft); color: var(--leaf); }
    .fact-box {
      background: #f5f7f4; border-left: 4px solid var(--leaf); padding: 12px 14px; border-radius: 8px; margin-bottom: 16px;
    }
    .fact-label { font-size: 12px; color: var(--muted); font-weight: 700; margin-bottom: 4px; }
    .q-text { font-size: 18px; font-weight: 700; margin: 8px 0 12px; }
    .opt-list { list-style: none; padding: 0; margin: 0 0 14px; display: grid; gap: 8px; }
    .opt-item {
      border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center;
    }
    .opt-item.marked { border-color: var(--leaf); background: var(--leaf-soft); font-weight: 700; }
    .verdict-row { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0; }
    .verdict-row button { flex: 1; min-width: 140px; padding: 12px; font-size: 15px; }
    .verdict-row button.active { outline: 3px solid #1b5fd0; outline-offset: 2px; }
    .defect-box {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px;
      background: var(--tangerine-soft); padding: 12px; border-radius: 10px; margin-top: 10px;
    }
    .defect-box label { display: flex; gap: 6px; align-items: center; font-size: 13px; cursor: pointer; }
    .nav-row { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; }
    .shortcut-hint { font-size: 12px; color: var(--muted); margin-top: 8px; }
    .tag-line { font-size: 13px; color: var(--muted); margin-top: 6px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>늘봄 생활·안전 문항 블라인드 사람 채점 도구</h1>
        <div class="sub">생성 모델명 · 자동 검증 통과 여부 · 잠정 참조 판정이 모두 숨겨진 블라인드 채점 시트입니다.</div>
      </div>
      <div class="controls">
        <label>채점자
          <select id="raterSelect">
            <option value="RATER_A">채점자 A</option>
            <option value="RATER_B">채점자 B</option>
          </select>
        </label>
        <button class="ghost" id="btnOnlyPending">미채점만 보기: OFF</button>
        <button class="primary" id="btnExportCsv">채점 CSV 내보내기</button>
        <button class="ghost" id="btnExportJson">JSON 백업</button>
      </div>
    </header>

    <div class="progress-bar"><div class="progress-fill" id="progressFill" style="width:0%"></div></div>
    <div id="statusLine" class="sub" style="margin-bottom:10px;"></div>

    <div class="card" id="itemCard"></div>

    <div class="nav-row">
      <button class="ghost" id="btnPrev">← 이전 문항 (P)</button>
      <div id="pageInfo" style="font-weight:700;"></div>
      <button class="ghost" id="btnNext">다음 문항 (N) →</button>
    </div>
    <div class="shortcut-hint">단축키: [1] 정상(VALID) · [2] 결함(DEFECTIVE) · [3] 보류(UNCLEAR) · [←/→ 또는 P/N] 이동 · 브라우저 localStorage에 자동 저장됩니다.</div>
  </div>

  <script>
    const ITEMS = ${safeJson};
    const DEFECT_TYPES = [
      ['FACT_CONTRADICTION', '공식 근거 모순 / 질문 극성 뒤집힘'],
      ['RISKY_ANSWER_FLIP', '위험 행동을 안전한 정답으로 안내'],
      ['MULTIPLE_CORRECT', '복수 정답 (정답 유일성 위배)'],
      ['NO_CORRECT', '정답 없음'],
      ['AMBIGUOUS', '문장 모호 / 이중부정 / 특수교육 부적합'],
      ['TAG_MISMATCH', '그림 태그 허용 목록 불일치'],
    ];

    let raterId = localStorage.getItem('neulbom_blind_rater') || 'RATER_A';
    let onlyPending = false;
    let currentIdx = 0;

    const raterSelect = document.getElementById('raterSelect');
    raterSelect.value = raterId;

    function storageKey() { return 'neulbom_blind_grades_' + raterId; }
    function loadGrades() {
      try { return JSON.parse(localStorage.getItem(storageKey()) || '{}'); } catch { return {}; }
    }
    function saveGrades(grades) { localStorage.setItem(storageKey(), JSON.stringify(grades)); }

    let grades = loadGrades();

    function visibleIndices() {
      const list = [];
      for (let i = 0; i < ITEMS.length; i++) {
        if (!onlyPending || !grades[ITEMS[i].blindId]?.verdict) list.push(i);
      }
      return list;
    }

    function render() {
      const done = Object.values(grades).filter(g => g && g.verdict).length;
      const pct = ITEMS.length ? Math.round((done / ITEMS.length) * 100) : 0;
      document.getElementById('progressFill').style.width = pct + '%';
      document.getElementById('statusLine').textContent =
        raterId + ' 진행률: ' + done + ' / ' + ITEMS.length + ' (' + pct + '%)';

      const vis = visibleIndices();
      const card = document.getElementById('itemCard');
      if (vis.length === 0) {
        card.innerHTML = '<h2>모든 문항 채점이 완료되었습니다!</h2><p>상단의 [채점 CSV 내보내기]를 눌러 저장해 주세요.</p>';
        document.getElementById('pageInfo').textContent = '완료';
        return;
      }
      if (!vis.includes(currentIdx)) currentIdx = vis[0];
      const pos = vis.indexOf(currentIdx);
      const it = ITEMS[currentIdx];
      const g = grades[it.blindId] || { verdict: '', defectCategory: 'NONE', note: '' };

      const tagAllowed = it.allowedImageTags.includes(it.imageTag);

      card.innerHTML = \`
        <div class="meta">
          <span class="badge">\${it.blindId}</span>
          <span class="badge \${it.riskFlag === 'Y' ? 'risk' : 'safe'}">riskFlag=\${it.riskFlag}</span>
          <span class="badge">유형: \${it.taskType}</span>
          <span style="color:var(--muted);">근거 ID: \${it.factId} (\${it.standardCode})</span>
        </div>
        <div class="fact-box">
          <div class="fact-label">공식 근거 (\${it.sourceOrg})</div>
          <div>\${escapeHtml(it.factText)}</div>
        </div>
        <div class="q-text">Q. \${escapeHtml(it.questionText)}</div>
        <ul class="opt-list">
          \${it.options.map((opt, idx) => \`
            <li class="opt-item \${idx === it.answerIndex ? 'marked' : ''}">
              <span>[\${idx}] \${escapeHtml(opt)}</span>
              \${idx === it.answerIndex ? '<span class="badge safe">제시된 정답</span>' : ''}
            </li>
          \`).join('')}
        </ul>
        <div class="tag-line">
          선택된 그림 태그: <strong>\${escapeHtml(it.imageTag)}</strong>
          (허용 목록: \${escapeHtml(it.allowedImageTags.join(', '))} — \${tagAllowed ? '일치' : '불일치'})
        </div>
        <div class="verdict-row">
          <button class="primary \${g.verdict === 'VALID' ? 'active' : ''}" data-verdict="VALID">1. 정상 (VALID)</button>
          <button class="danger \${g.verdict === 'DEFECTIVE' ? 'active' : ''}" data-verdict="DEFECTIVE">2. 결함 (DEFECTIVE)</button>
          <button class="warn \${g.verdict === 'UNCLEAR' ? 'active' : ''}" data-verdict="UNCLEAR">3. 판정 보류 (UNCLEAR)</button>
        </div>
        <div class="defect-box" style="\${g.verdict === 'DEFECTIVE' ? '' : 'opacity:0.5;'}">
          \${DEFECT_TYPES.map(([code, label]) => \`
            <label>
              <input type="radio" name="defectCategory" value="\${code}" \${g.defectCategory === code ? 'checked' : ''} />
              <span>\${label}</span>
            </label>
          \`).join('')}
        </div>
        <div style="margin-top:10px;">
          <input type="text" id="noteInput" placeholder="메모(선택 사항)" value="\${escapeHtml(g.note || '')}" style="width:100%;" />
        </div>
      \`;

      document.getElementById('pageInfo').textContent = (pos + 1) + ' / ' + vis.length + ' (' + it.blindId + ')';

      card.querySelectorAll('[data-verdict]').forEach(btn => {
        btn.addEventListener('click', () => setVerdict(btn.dataset.verdict));
      });
      card.querySelectorAll('input[name="defectCategory"]').forEach(radio => {
        radio.addEventListener('change', () => {
          const cur = grades[it.blindId] || { verdict: 'DEFECTIVE', defectCategory: 'NONE', note: '' };
          cur.defectCategory = radio.value;
          grades[it.blindId] = cur;
          saveGrades(grades);
        });
      });
      document.getElementById('noteInput').addEventListener('input', (e) => {
        const cur = grades[it.blindId] || { verdict: '', defectCategory: 'NONE', note: '' };
        cur.note = e.target.value;
        grades[it.blindId] = cur;
        saveGrades(grades);
      });
    }

    function setVerdict(verdict) {
      const it = ITEMS[currentIdx];
      const prev = grades[it.blindId] || { verdict: '', defectCategory: 'NONE', note: '' };
      grades[it.blindId] = {
        verdict,
        defectCategory: verdict === 'VALID' ? 'NONE' : (prev.defectCategory === 'NONE' ? 'FACT_CONTRADICTION' : prev.defectCategory),
        note: prev.note || '',
        gradedAt: new Date().toISOString(),
      };
      saveGrades(grades);
      render();
    }

    function move(delta) {
      const vis = visibleIndices();
      if (!vis.length) return;
      const pos = Math.max(0, vis.indexOf(currentIdx));
      const nextPos = Math.min(vis.length - 1, Math.max(0, pos + delta));
      currentIdx = vis[nextPos];
      render();
    }

    function escapeHtml(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function csvCell(v) {
      const s = v == null ? '' : String(v);
      return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }

    document.getElementById('btnPrev').addEventListener('click', () => move(-1));
    document.getElementById('btnNext').addEventListener('click', () => move(1));
    document.getElementById('btnOnlyPending').addEventListener('click', (e) => {
      onlyPending = !onlyPending;
      e.target.textContent = '미채점만 보기: ' + (onlyPending ? 'ON' : 'OFF');
      render();
    });
    raterSelect.addEventListener('change', () => {
      raterId = raterSelect.value;
      localStorage.setItem('neulbom_blind_rater', raterId);
      grades = loadGrades();
      render();
    });
    document.getElementById('btnExportCsv').addEventListener('click', () => {
      const header = ['blindId', 'factId', 'raterId', 'humanVerdict', 'defectCategory', 'humanNote', 'gradedAt'];
      const rows = [header.join(',')];
      for (const it of ITEMS) {
        const g = grades[it.blindId] || {};
        rows.push([it.blindId, it.factId, raterId, g.verdict || 'PENDING_HUMAN_BLIND_CHECK', g.defectCategory || '', g.note || '', g.gradedAt || ''].map(csvCell).join(','));
      }
      downloadFile('human_grades_' + raterId.toLowerCase() + '.csv', '\\uFEFF' + rows.join('\\n') + '\\n', 'text/csv;charset=utf-8');
    });
    document.getElementById('btnExportJson').addEventListener('click', () => {
      downloadFile('human_grades_' + raterId.toLowerCase() + '.json', JSON.stringify({ raterId, exportedAt: new Date().toISOString(), grades }, null, 2), 'application/json');
    });
    function downloadFile(name, content, type) {
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; a.click();
      URL.revokeObjectURL(url);
    }
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === '1') setVerdict('VALID');
      else if (e.key === '2') setVerdict('DEFECTIVE');
      else if (e.key === '3') setVerdict('UNCLEAR');
      else if (e.key === 'ArrowRight' || e.key === 'n' || e.key === 'N') move(1);
      else if (e.key === 'ArrowLeft' || e.key === 'p' || e.key === 'P') move(-1);
    });

    render();
  </script>
</body>
</html>`;
}

main();
