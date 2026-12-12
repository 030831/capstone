// 왼쪽 작업대 위: 공식 근거 탐색기(주제 칩 8개 + 검색 + 근거 카드) / 검증 기록 목록(탭 두 개) + 고른 근거와 생성 조절.
import React from 'react';
import {
  CloudLightning,
  CookingPot,
  Flame,
  HandHeart,
  HeartPulse,
  LayoutGrid,
  Pill,
  Play,
  Search,
  TrafficCone,
  TriangleAlert,
} from 'lucide-react';
import { PopoverSelect, SegmentedTabs } from '../../ui/primitives/index.js';
import {
  approvalText,
  FAULT_BUTTONS,
  finalActionText,
  recordSourceLabel,
  runAdapterLine,
  shortDateTime,
  TASK_TYPES,
} from '../pipelineLabels.js';
import { SkeletonRows } from '../panels.jsx';
import { FACT_GROUPS, factGroupCounts, factUsageText, filterFacts, sourceAgencyOf } from './studioLogic.js';

const GROUP_ICONS = {
  all: LayoutGrid,
  disaster: CloudLightning,
  fire: Flame,
  traffic: TrafficCone,
  kitchen: CookingPot,
  emergency: HeartPulse,
  chem: Pill,
  life: HandHeart,
};

const RETRY_OPTIONS = [0, 1, 2, 3].map((n) => ({ value: n, label: n === 0 ? '하지 않음' : `최대 ${n}번` }));

function faultLabel(type) {
  return FAULT_BUTTONS.find((b) => b.value === type)?.label || type;
}

function FactList({ facts, group, query, selectedFactId, onSelect, disabled }) {
  const list = filterFacts(facts, { group, query });
  const total = (facts || []).filter((f) => f.category === 'SAFETY_LIFE').length;
  if (list.length === 0) {
    return (
      <p className="ps-list-empty">
        {total === 0
          ? '등록된 생활·안전 근거가 없습니다. 서버의 근거 자료를 확인하세요.'
          : query
            ? `"${query}"와 맞는 근거가 없습니다. 다른 낱말로 찾거나 주제를 「전체」로 바꿔 보세요.`
            : '이 주제의 근거가 없습니다.'}
      </p>
    );
  }
  return (
    <ul className="ps-list" aria-label={`공식 근거 ${list.length}개`}>
      {list.map((f) => {
        const selected = f.factId === selectedFactId;
        const usage = factUsageText(f);
        return (
          <li key={f.factId}>
            <button
              type="button"
              className={`ps-fact ${selected ? 'is-selected' : ''}`}
              aria-current={selected ? 'true' : undefined}
              disabled={disabled}
              onClick={() => onSelect(f.factId)}
              data-fact-id={f.factId}
            >
              <span className="ps-fact-top">
                <span className="ps-fact-topic">{f.topic}</span>
                <span className="ta-code-sm">{f.factId}</span>
              </span>
              <span className="ps-fact-text">{f.factText}</span>
              <span className="ps-fact-meta">
                <span className="ps-agency">{sourceAgencyOf(f.sourceOrg)}</span>
                {f.riskFlag === 'Y' && (
                  <span className="ps-risk">
                    <TriangleAlert size={12} aria-hidden="true" />
                    위험 주제
                  </span>
                )}
                {usage && <span className="ps-usage ta-num">{usage}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SummaryLine({ summary }) {
  if (!summary) return null;
  const items = [
    ['전체 실행', summary.totalRuns],
    ['첫 시도 통과', summary.passedFirstTry],
    ['재생성 뒤 통과', summary.retriedPassed],
    ['폐기', summary.discarded],
    ['승인 대기', summary.pendingTeacherApproval],
  ];
  return (
    <dl className="ps-summary" aria-label="검증 기록 집계">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd className="ta-num">{v ?? 0}</dd>
        </div>
      ))}
    </dl>
  );
}

function RunList({ runs, factsById, selectedRunId, onSelect, error, onRetry, disabled, summary }) {
  if (error) {
    return (
      <p className="ps-list-empty">
        {error}{' '}
        <button type="button" className="ta-link-btn" onClick={onRetry}>
          다시 불러오기
        </button>
      </p>
    );
  }
  if (!runs) {
    return (
      <>
        <p className="ps-list-empty" role="status">
          검증 기록을 불러오는 중입니다.
        </p>
        <SkeletonRows count={3} avatar={false} />
      </>
    );
  }
  return (
    <>
      <SummaryLine summary={summary} />
      {runs.length === 0 ? (
        <p className="ps-list-empty">아직 검증 기록이 없습니다. 공식 근거를 골라 문항을 만들면 여기에 쌓입니다.</p>
      ) : (
        <ul className="ps-list" aria-label={`검증 기록 ${runs.length}건`}>
          {runs.map((r) => {
            const fact = factsById.get(r.factId);
            const adapters = runAdapterLine(r);
            const selected = r.id === selectedRunId;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  className={`ps-fact ps-run ${selected ? 'is-selected' : ''}`}
                  aria-current={selected ? 'true' : undefined}
                  disabled={disabled}
                  onClick={() => onSelect(r)}
                  data-run-id={r.id}
                >
                  <span className="ps-fact-top">
                    <span className="ps-fact-topic">{fact?.topic || r.factId || '근거 없음'}</span>
                    <span className="ta-num ps-run-time">{shortDateTime(r.createdAt)}</span>
                  </span>
                  <span className="ps-run-result">{finalActionText(r)}</span>
                  <span className="ps-fact-meta">
                    {r.faultType ? (
                      <span className="ps-tag">고장 주입: {faultLabel(r.faultType)}</span>
                    ) : (
                      <span className={`ps-tag ${adapters.realModel ? 'is-live' : ''}`}>
                        {adapters.live ? '실제 LLM' : adapters.realModel ? adapters.tag : '스텁'}
                      </span>
                    )}
                    {recordSourceLabel(r) && <span className="ps-tag">{recordSourceLabel(r)}</span>}
                    {r.teacherEdited && <span className="ps-tag is-edited">교사 편집본</span>}
                    <span className="ps-run-state">{approvalText(r.approvalState)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function FactPanel({ fact, taskType, onTaskType, maxRetries, onMaxRetries, busy, onRun, live }) {
  if (!fact) {
    return (
      <div className="ps-factpanel is-empty">
        <p>목록에서 공식 근거를 하나 고르세요. 고른 근거 안에서만 문항을 만듭니다.</p>
      </div>
    );
  }
  return (
    <section className="ps-factpanel" aria-labelledby="ps-fact-title" data-testid="fact-panel">
      <div className="ps-factpanel-badges">
        <span className="ps-agency">{sourceAgencyOf(fact.sourceOrg)}</span>
        {fact.riskFlag === 'Y' && (
          <span className="ps-risk">
            <TriangleAlert size={12} aria-hidden="true" />
            위험 주제
          </span>
        )}
      </div>
      <h2 id="ps-fact-title" className="ps-factpanel-title">
        {fact.topic}
        <span className="ta-code-sm">{fact.standardCode}</span>
      </h2>
      <p className="ps-factpanel-text">{fact.factText}</p>
      <div className="ps-factpanel-controls">
        <div className="ps-field">
          <label className="ps-field-label" htmlFor="ta-run-tasktype">
            문항 유형
          </label>
          <PopoverSelect id="ta-run-tasktype" value={taskType} options={TASK_TYPES} onChange={onTaskType} disabled={busy} fullWidth />
        </div>
        <div className="ps-field">
          <label className="ps-field-label" htmlFor="ta-run-retries">
            막히면 다시 만들기
          </label>
          <PopoverSelect id="ta-run-retries" value={maxRetries} options={RETRY_OPTIONS} onChange={onMaxRetries} disabled={busy} fullWidth />
        </div>
        <button type="button" className="ps-btn ps-btn-primary ps-btn-run" onClick={onRun} disabled={busy} data-testid="generate-button">
          <Play size={17} aria-hidden="true" />
          문항 생성·다단계 검증 실행
        </button>
      </div>
      {live === false && <p className="ps-factpanel-note">지금은 오프라인 스텁이 만들고 검사합니다. 실제 LLM 성능이 아닙니다.</p>}
    </section>
  );
}

export default function FactBrowser({
  tab,
  onTab,
  facts,
  runs,
  runsError,
  onRetryRuns,
  summary,
  factsById,
  group,
  onGroup,
  query,
  onQuery,
  factId,
  onSelectFact,
  selectedRunId,
  onSelectRun,
  busy,
  panel,
}) {
  const safetyCount = facts ? facts.filter((f) => f.category === 'SAFETY_LIFE').length : null;
  const counts = factGroupCounts(facts, query);
  return (
    <section className="ps-browser" aria-label="공식 근거와 검증 기록">
      <div className="ps-browser-head">
        <SegmentedTabs
          idPrefix="ta"
          ariaLabel="왼쪽 목록"
          value={tab}
          onChange={onTab}
          size="md"
          tabs={[
            { id: 'facts', label: `공식 근거 ${safetyCount ?? '…'}` },
            { id: 'runs', label: `검증 기록 ${runs ? runs.length : '…'}` },
          ]}
        />
        {tab === 'facts' && (
          <div className="ps-search">
            <Search size={16} aria-hidden="true" className="ps-search-icon" />
            <label className="ta-visually-hidden" htmlFor="ta-fact-query">
              공식 근거 찾기
            </label>
            <input
              id="ta-fact-query"
              className="ps-input ps-input-search"
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="주제나 낱말로 찾기 (예: 지진)"
            />
          </div>
        )}
      </div>
      {tab === 'facts' && (
        <div className="ps-chips" role="group" aria-label="주제로 거르기">
          {FACT_GROUPS.map((g) => {
            const Icon = GROUP_ICONS[g.id];
            const on = group === g.id;
            return (
              <button
                key={g.id}
                type="button"
                className={`ps-chip ${on ? 'is-on' : ''}`}
                aria-pressed={on}
                onClick={() => onGroup(g.id)}
                data-testid="fact-filter-chip"
                data-group={g.id}
              >
                <Icon size={14} aria-hidden="true" />
                {g.label}
                <span className="ps-chip-count ta-num">{facts ? counts[g.id] : ''}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="ps-browser-body">
        <div className="ps-browser-list" role="tabpanel" id={`ta-panel-${tab}`} aria-labelledby={`ta-tab-${tab}`}>
          {tab === 'facts' ? (
            facts ? (
              <FactList
                facts={facts}
                group={group}
                query={query}
                selectedFactId={factId}
                onSelect={onSelectFact}
                disabled={busy}
              />
            ) : (
              <>
                <p className="ps-list-empty" role="status">
                  공식 근거를 불러오는 중입니다.
                </p>
                <SkeletonRows count={3} avatar={false} />
              </>
            )
          ) : (
            <RunList
              runs={runs}
              factsById={factsById}
              selectedRunId={selectedRunId}
              onSelect={onSelectRun}
              error={runsError}
              onRetry={onRetryRuns}
              disabled={busy}
              summary={summary}
            />
          )}
        </div>
        <div className="ps-browser-panel">{panel}</div>
      </div>
    </section>
  );
}

export { FactPanel };
