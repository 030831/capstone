// 학급 화면 위쪽의 "살펴볼 것": 서버가 모은 기록 사실(판단이 아님)을 종류별로 묶어 보여 줍니다.
// 항목을 누르면 그 학생(활동에 관한 항목)이나 그 회차(회차에 관한 항목)로 갑니다.
import React from 'react';
import { CalendarClock, ChevronRight, EyeOff, FileClock, ListChecks, Target } from 'lucide-react';
import { groupOverview, itemSetBriefName, overviewHref } from './labels';

const KIND_ICON = {
  CRITERION_MET: Target,
  REVIEW_DUE: CalendarClock,
  OBSERVATION_MISSING: EyeOff,
  PAPER_NOT_FINISHED: FileClock,
};

/** state: { loading } | { data: 살펴볼 것 응답 } | { error }. 불러오지 못해도 학급 화면의 나머지는 쓸 수 있습니다. */
export default function OverviewPanel({ state }) {
  const groups = state.data ? groupOverview(state.data.items) : [];
  return (
    <section className="tc-section tc-overview dp-panel" aria-labelledby="tc-overview-title" data-testid="overview">
      <h2 id="tc-overview-title">
        <ListChecks size={19} aria-hidden="true" />
        살펴볼 것
      </h2>
      {state.loading && <p className="tc-meta">불러오는 중입니다…</p>}
      {state.error && <p className="tc-meta">살펴볼 것을 불러오지 못했습니다. {state.error.message}</p>}
      {state.data && groups.length === 0 && <p className="tc-empty">지금 살펴볼 것이 없습니다.</p>}
      {groups.map((g) => {
        const Icon = KIND_ICON[g.kind];
        return (
          <div key={g.kind} className="tc-overview-group" data-kind={g.kind}>
            <h3>
              <Icon size={16} aria-hidden="true" />
              {g.label} <span className="tc-meta">{g.items.length}개</span>
            </h3>
            <ul className="tc-rows">
              {g.items.map((item, i) => (
                <li key={`${item.assignmentId}-${item.sessionId ?? 'a'}-${i}`}>
                  <a className="tc-card tc-overview-item" href={overviewHref(item)}>
                    <span>
                      <strong>{item.studentAlias}</strong>
                      <span className="tc-meta">{itemSetBriefName(item.itemSet)}</span>
                      <span className="tc-overview-text">{item.text}</span>
                    </span>
                    <ChevronRight size={20} aria-hidden="true" className="tc-card-arrow" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
