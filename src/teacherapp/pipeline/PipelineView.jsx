// 교사 앱 「검증·출제」: 공식 근거 선택 → 문항 생성·다단계 검증(1차 코드 규칙 + 2차 이종 LLM 심판 + 자동 재생성/폐기)
// → 시도별 차단 사유·재생성 전후 비교·학생 화면 미리보기 → 교사 최종 승인 및 현재 학급 출제.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CircleAlert, Play, RefreshCw, TriangleAlert } from 'lucide-react';
import * as api from '../api.js';
import { resolveSafetyTag } from '../../ui/picture/safetyTagCatalog.js';
import {
  adapterBadge,
  currentStep,
  TASK_TYPES,
} from '../pipelineLabels.js';
import { FactList, RunList } from './SourceLists.jsx';
import RunResult from './RunResult.jsx';
import { PopoverSelect } from '../../ui/primitives/index.js';
import AuxPanel from './AuxPanel.jsx';
import { SkeletonRows } from '../panels.jsx';

const RETRY_OPTIONS = [0, 1, 2, 3].map((n) => ({ value: n, label: n === 0 ? '하지 않음' : `최대 ${n}번` }));

const STEPS = ['공식 근거 고르기', '생성·다단계 검증', '차단 사유·전후 비교 확인', '승인·학급 출제'];

function AdapterBadge({ summary }) {
  if (!summary) return null;
  const badge = adapterBadge(summary);
  return (
    <p className={`ta-badge-mode is-${badge.mode}`} data-testid="adapter-badge" data-mode={badge.mode}>
      {badge.mode === 'stub' ? <TriangleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
      <span>
        <strong>[{badge.text}]</strong>
        {badge.detail && <span className="ta-badge-detail">{badge.detail}</span>}
      </span>
    </p>
  );
}

function SummaryStrip({ summary }) {
  if (!summary) return null;
  const items = [
    ['전체 실행', summary.totalRuns],
    ['첫 시도 통과', summary.passedFirstTry],
    ['재생성 뒤 통과', summary.retriedPassed],
    ['폐기', summary.discarded],
    ['승인 대기', summary.pendingTeacherApproval],
  ];
  return (
    <dl className="ta-stats" aria-label="검증 기록 집계">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd className="ta-num">{v ?? 0}</dd>
        </div>
      ))}
    </dl>
  );
}

function Steps({ step }) {
  return (
    <ol className="ta-steps" aria-label="진행 단계">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const state = n < step ? 'done' : n === step ? 'now' : 'todo';
        return (
          <li key={label} className={`ta-step is-${state}`} aria-current={state === 'now' ? 'step' : undefined}>
            <span className="ta-step-dot" aria-hidden="true">
              {state === 'done' ? <Check size={14} strokeWidth={3} /> : n}
            </span>
            <span className="ta-step-label">
              {label}
              <span className="ta-visually-hidden">{state === 'done' ? ' (끝남)' : state === 'now' ? ' (지금 단계)' : ''}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function FactPanel({ fact, taskType, onTaskType, maxRetries, onMaxRetries, busy, onRun, live }) {
  if (!fact) {
    return (
      <section className="ta-panel ta-fact-empty" aria-label="고른 공식 근거">
        <p className="ta-empty-text">왼쪽에서 공식 근거를 하나 고르세요. 고른 근거 안에서만 문항을 만듭니다.</p>
      </section>
    );
  }
  return (
    <section className="ta-panel ta-fact" aria-labelledby="ta-fact-title" data-testid="fact-panel">
      <div className="ta-fact-top">
        <h2 id="ta-fact-title" className="ta-h2">
          {fact.topic}
        </h2>
        {fact.riskFlag === 'Y' && (
          <span className="ta-risk">
            <TriangleAlert size={14} aria-hidden="true" />
            위험 주제
          </span>
        )}
      </div>
      <p className="ta-fact-text">{fact.factText}</p>
      <dl className="ta-fact-meta">
        <div>
          <dt>출처</dt>
          <dd>
            {fact.sourceOrg} <span className="ta-code-sm">{fact.standardCode}</span>
          </dd>
        </div>
        {fact.safeActionHint && (
          <div>
            <dt>안전 행동</dt>
            <dd>{fact.safeActionHint}</dd>
          </div>
        )}
        <div>
          <dt>허용 그림</dt>
          <dd className="ta-chips">
            {(fact.allowedImageTags || []).map((t) => (
              <span key={t} className="ta-chip" title={t}>
                {resolveSafetyTag(t).label}
              </span>
            ))}
          </dd>
        </div>
      </dl>
      <div className="ta-run-controls">
        <div className="ta-field ta-field-inline">
          <label className="ta-field-label" htmlFor="ta-run-tasktype">
            문항 유형
          </label>
          <PopoverSelect
            id="ta-run-tasktype"
            value={taskType}
            options={TASK_TYPES}
            onChange={onTaskType}
            disabled={busy}
          />
        </div>
        <div className="ta-field ta-field-inline">
          <label className="ta-field-label" htmlFor="ta-run-retries">
            막히면 다시 만들기
          </label>
          <PopoverSelect
            id="ta-run-retries"
            value={maxRetries}
            options={RETRY_OPTIONS}
            onChange={onMaxRetries}
            disabled={busy}
          />
        </div>
        <button
          type="button"
          className="ta-btn ta-btn-primary ta-btn-run"
          onClick={onRun}
          disabled={busy}
          data-testid="generate-button"
        >
          <Play size={18} aria-hidden="true" />
          문항 생성·다단계 검증 실행
        </button>
      </div>
      {live === false && (
        <p className="ta-fact-note">지금은 오프라인 스텁이 문항을 만들고 검사합니다. 실제 LLM 성능이 아닙니다.</p>
      )}
    </section>
  );
}

function useElapsed(active) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    setSec(0);
    const started = Date.now();
    const id = setInterval(() => setSec(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(id);
  }, [active]);
  return sec;
}

export default function PipelineView({ classroom }) {
  const [summary, setSummary] = useState(null);
  const [facts, setFacts] = useState(null);
  const [runs, setRuns] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [runsError, setRunsError] = useState(null);
  const [tab, setTab] = useState('facts');
  const [query, setQuery] = useState('');
  const [factId, setFactId] = useState(null);
  const [taskType, setTaskType] = useState('SAFE_ACTION');
  const [maxRetries, setMaxRetries] = useState(2);
  const [run, setRun] = useState(null);
  const [busy, setBusy] = useState(null); // 'generate' | 'approve' | fault 유형
  const [error, setError] = useState(null);
  const [approveResult, setApproveResult] = useState(null);
  const [approveError, setApproveError] = useState(null);
  const [studentCount, setStudentCount] = useState(null);
  const resultHeading = useRef(null);
  const elapsed = useElapsed(Boolean(busy) && busy !== 'approve');

  const factsById = useMemo(() => new Map((facts || []).map((f) => [f.factId, f])), [facts]);
  const fact = factId ? factsById.get(factId) : null;
  const runFact = run?.factId ? factsById.get(run.factId) : null;

  const refreshMeta = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([api.pipelineSummary(), api.listRuns(40)]);
      setSummary(s);
      setRuns(r);
      setRunsError(null);
    } catch (e) {
      if (e.kind !== 'auth') setRunsError(e.message);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [s, f, r] = await Promise.all([api.pipelineSummary(), api.listFacts(), api.listRuns(40)]);
      setSummary(s);
      setFacts(f);
      setRuns(r);
    } catch (e) {
      if (e.kind !== 'auth') setLoadError(e.message);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    let live = true;
    setStudentCount(null);
    if (classroom?.id) {
      api
        .listStudents(classroom.id)
        .then((list) => live && setStudentCount(list.filter((s) => s.active !== false).length))
        .catch(() => live && setStudentCount(null));
    }
    return () => {
      live = false;
    };
  }, [classroom?.id]);

  const pendingFocus = useRef(false);
  const showRun = (next) => {
    pendingFocus.current = true;
    setRun(next);
    setApproveResult(null);
    setApproveError(null);
  };

  // 새 결과가 그려진 뒤 결과 제목으로 포커스와 화면을 옮깁니다(키보드·화면 낭독기 사용자도 결과로 바로 이동).
  useEffect(() => {
    if (!run || !pendingFocus.current) return;
    pendingFocus.current = false;
    const el = resultHeading.current;
    if (el) {
      el.focus({ preventScroll: true });
      el.closest('section')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [run]);

  const generate = async () => {
    if (!fact) return;
    setBusy('generate');
    setError(null);
    try {
      const next = await api.generateItem({ factId: fact.factId, taskType, maxRetries });
      showRun(next);
      refreshMeta();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const inject = async (faultType) => {
    setBusy(faultType);
    setError(null);
    try {
      const next = await api.injectFault(faultType);
      if (next.factId && factsById.has(next.factId)) setFactId(next.factId);
      showRun(next);
      refreshMeta();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const approve = async () => {
    if (!run || !classroom) return;
    setBusy('approve');
    setApproveError(null);
    try {
      const res = await api.approveRun(run.id, classroom.id);
      // 승인한 학급의 이름·입장 코드를 결과와 함께 둡니다(그 뒤 위 줄에서 학급을 바꿔도 결과 문구는 승인한 학급 기준).
      setApproveResult({ ...res, classroomName: classroom.name, joinCode: classroom.joinCode });
      const fresh = await api.getRun(run.id).catch(() => ({ ...run, approvalState: res.approvalState }));
      setRun(fresh);
      refreshMeta();
    } catch (e) {
      setApproveError(e.message);
      if (e.status === 409) api.getRun(run.id).then(setRun).catch(() => {});
    } finally {
      setBusy(null);
    }
  };

  const selectRun = async (r) => {
    setError(null);
    if (r.factId && factsById.has(r.factId)) setFactId(r.factId);
    showRun(r);
  };

  const live = summary ? adapterBadge(summary).mode === 'live' : null;
  const step = currentStep({ fact, run, busy: busy === 'generate' });

  if (loadError) {
    return (
      <section className="ta-page" aria-labelledby="ta-pipe-title">
        <header className="ta-page-head">
          <h1 id="ta-pipe-title" className="ta-page-title">
            검증·출제
          </h1>
        </header>
        <div className="ta-error-box" role="alert">
          <CircleAlert size={22} aria-hidden="true" />
          <div>
            <p>{loadError}</p>
            <button type="button" className="ta-btn ta-btn-secondary" onClick={loadAll}>
              <RefreshCw size={18} aria-hidden="true" />
              다시 불러오기
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="ta-page ta-pipeline" aria-labelledby="ta-pipe-title">
      <header className="ta-page-head ta-pipe-head">
        <div>
          <h1 id="ta-pipe-title" className="ta-page-title">
            검증·출제
          </h1>
          <p className="ta-page-sub">
            고른 공식 근거로 AI가 문항을 만들면, 코드 규칙과 생성 모델이 아닌 다른 AI가 차례로 검사합니다. 막히면 사유를 넣어 다시 만들고, 끝내 막히면 버립니다.
          </p>
        </div>
        <AdapterBadge summary={summary} />
      </header>

      <div className="ta-pipe-bar">
        <Steps step={step} />
        <SummaryStrip summary={summary} />
      </div>

      <div className="ta-pipe-grid">
        <aside className="ta-pipe-side" aria-label="공식 근거와 검증 기록">
          <div className="ta-tabs" role="tablist" aria-label="왼쪽 목록">
            <button
              type="button"
              role="tab"
              id="ta-tab-facts"
              aria-controls="ta-tab-facts-panel"
              aria-selected={tab === 'facts'}
              className={`ta-tab ${tab === 'facts' ? 'is-active' : ''}`}
              onClick={() => setTab('facts')}
            >
              공식 근거
              <span className="ta-num ta-tab-count">
                {facts ? facts.filter((f) => f.category === 'SAFETY_LIFE').length : '…'}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              id="ta-tab-runs"
              aria-controls="ta-tab-runs-panel"
              aria-selected={tab === 'runs'}
              className={`ta-tab ${tab === 'runs' ? 'is-active' : ''}`}
              onClick={() => setTab('runs')}
            >
              검증 기록
              <span className="ta-num ta-tab-count">{runs ? runs.length : '…'}</span>
            </button>
          </div>
          {tab === 'facts' ? (
            facts ? (
              <FactList
                facts={facts}
                query={query}
                onQuery={setQuery}
                selectedFactId={factId}
                disabled={Boolean(busy)}
                onSelect={(id) => {
                  setFactId(id);
                  if (run && run.factId !== id) setRun(null);
                }}
              />
            ) : (
              <div className="ta-src" role="tabpanel" id="ta-tab-facts-panel" aria-labelledby="ta-tab-facts">
                <p className="ta-src-empty" role="status">공식 근거를 불러오는 중입니다.</p>
                <SkeletonRows count={5} avatar={false} />
              </div>
            )
          ) : (
            <RunList
              runs={runs}
              factsById={factsById}
              selectedRunId={run?.id}
              disabled={Boolean(busy)}
              onSelect={selectRun}
              error={runsError}
              onRetry={refreshMeta}
            />
          )}
        </aside>

        <div className="ta-pipe-main">
          <FactPanel
            fact={fact || runFact}
            taskType={taskType}
            onTaskType={setTaskType}
            maxRetries={maxRetries}
            onMaxRetries={setMaxRetries}
            busy={Boolean(busy)}
            onRun={generate}
            live={live}
          />

          <div className="ta-live-region" aria-live="polite" role="status">
            {busy === 'generate' && (
              <p className="ta-progress" data-testid="generate-progress">
                <span className="ta-spinner" aria-hidden="true" />
                문항을 만들고 검증하는 중입니다.
                {live && ' 실제 모델은 한 번에 수 초에서 수십 초 걸립니다.'}
                {/* 경과 초는 화면 낭독기가 매초 읽지 않도록 알림 영역에서 뺍니다. */}
                <span className="ta-num ta-muted" aria-hidden="true">
                  {elapsed}초 지남
                </span>
              </p>
            )}
            {busy && busy !== 'generate' && busy !== 'approve' && (
              <p className="ta-progress">
                <span className="ta-spinner" aria-hidden="true" />
                고장 난 문항을 넣고 검증하는 중입니다.
              </p>
            )}
          </div>
          {error && (
            <div className="ta-error-box" role="alert">
              <CircleAlert size={22} aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {run && (
            <RunResult
              ref={resultHeading}
              run={run}
              fact={runFact}
              classroom={classroom}
              studentCount={studentCount}
              approving={busy === 'approve'}
              approveResult={approveResult}
              approveError={approveError}
              onApprove={approve}
            />
          )}

          <AuxPanel busyFault={busy} disabled={Boolean(busy)} onInject={inject} />
        </div>
      </div>
    </section>
  );
}
