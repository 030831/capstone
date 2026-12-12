// 검증·출제 화면 왼쪽: 「공식 근거」 목록과 「검증 기록」 목록(탭 두 개).
import React from 'react';
import { Search, TriangleAlert } from 'lucide-react';
import { finalActionText, groupFacts, runAdapterLine,
  recordSourceLabel, shortDateTime, approvalText } from '../pipelineLabels.js';
import { FAULT_BUTTONS } from '../pipelineLabels.js';
import { SkeletonRows } from '../panels.jsx';

// disabled: 생성·승인이 진행 중일 때 다른 근거를 고르면 늦게 온 이전 결과가 새 선택 아래 그려지므로 잠급니다.
export function FactList({ facts, query, onQuery, selectedFactId, onSelect, disabled = false }) {
  const groups = groupFacts(facts, query);
  const total = (facts || []).filter((f) => f.category === 'SAFETY_LIFE').length;
  return (
    <div className="ta-src" role="tabpanel" id="ta-tab-facts-panel" aria-labelledby="ta-tab-facts">
      <div className="ta-src-search">
        <Search size={18} aria-hidden="true" className="ta-src-search-icon" />
        <label className="ta-visually-hidden" htmlFor="ta-fact-query">
          공식 근거 찾기
        </label>
        <input
          id="ta-fact-query"
          className="ta-input ta-input-search"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="주제나 낱말로 찾기 (예: 지진)"
        />
      </div>
      {groups.length === 0 ? (
        <p className="ta-src-empty">
          {total === 0 ? '등록된 생활·안전 근거가 없습니다. 서버의 근거 자료를 확인하세요.' : `"${query}"와 맞는 근거가 없습니다. 다른 낱말로 찾아보세요.`}
        </p>
      ) : (
        <div className="ta-src-scroll">
          {groups.map((g) => (
            <section key={g.topic} className="ta-src-group" aria-label={g.topic}>
              <h3 className="ta-src-group-title">
                {g.topic}
                <span className="ta-num ta-muted">{g.facts.length}</span>
              </h3>
              <ul className="ta-src-items">
                {g.facts.map((f) => {
                  const selected = f.factId === selectedFactId;
                  return (
                    <li key={f.factId}>
                      <button
                        type="button"
                        className={`ta-src-item ${selected ? 'is-selected' : ''}`}
                        aria-current={selected ? 'true' : undefined}
                        disabled={disabled}
                        onClick={() => onSelect(f.factId)}
                        data-fact-id={f.factId}
                      >
                        <span className="ta-src-item-text">{f.factText}</span>
                        <span className="ta-src-item-meta">
                          <span className="ta-code-sm">{f.factId}</span>
                          {f.riskFlag === 'Y' && (
                            <span className="ta-risk">
                              <TriangleAlert size={14} aria-hidden="true" />
                              위험 주제
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function faultLabel(type) {
  return FAULT_BUTTONS.find((b) => b.value === type)?.label || type;
}

export function RunList({ runs, factsById, selectedRunId, onSelect, error, onRetry, disabled = false }) {
  if (error) {
    return (
      <div className="ta-src" role="tabpanel" id="ta-tab-runs-panel" aria-labelledby="ta-tab-runs">
        <p className="ta-src-empty">
          {error}{' '}
          <button type="button" className="ta-link-btn" onClick={onRetry}>
            다시 불러오기
          </button>
        </p>
      </div>
    );
  }
  return (
    <div className="ta-src" role="tabpanel" id="ta-tab-runs-panel" aria-labelledby="ta-tab-runs">
      {!runs ? (
        <>
          <p className="ta-src-empty" role="status">검증 기록을 불러오는 중입니다.</p>
          <SkeletonRows count={4} avatar={false} />
        </>
      ) : runs.length === 0 ? (
        <p className="ta-src-empty">아직 검증 기록이 없습니다. 공식 근거를 골라 문항을 만들면 여기에 쌓입니다.</p>
      ) : (
        <ul className="ta-src-scroll ta-src-items">
          {runs.map((r) => {
            const fact = factsById.get(r.factId);
            const adapters = runAdapterLine(r);
            const selected = r.id === selectedRunId;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  className={`ta-src-item ta-run-item ${selected ? 'is-selected' : ''}`}
                  aria-current={selected ? 'true' : undefined}
                  disabled={disabled}
                  onClick={() => onSelect(r)}
                  data-run-id={r.id}
                >
                  <span className="ta-run-item-top">
                    <span className="ta-run-item-topic">{fact?.topic || r.factId || '근거 없음'}</span>
                    <span className="ta-num ta-muted">{shortDateTime(r.createdAt)}</span>
                  </span>
                  <span className="ta-run-item-result">{finalActionText(r)}</span>
                  <span className="ta-src-item-meta">
                    {r.faultType ? (
                      <span className="ta-tag">고장 주입: {faultLabel(r.faultType)}</span>
                    ) : (
                      <span className={`ta-tag ${adapters.realModel ? 'is-live' : ''}`}>
                        {adapters.live ? '실제 LLM' : adapters.realModel ? adapters.tag : '스텁'}
                      </span>
                    )}
                    {recordSourceLabel(r) && <span className="ta-tag">{recordSourceLabel(r)}</span>}
                    <span className="ta-muted">{approvalText(r.approvalState)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
