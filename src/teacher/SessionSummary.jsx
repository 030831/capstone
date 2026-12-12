// 회차 결과 화면 맨 위의 "이 회차의 기록": 서버가 규칙으로 만든 요약 문장(기록된 사실)을 보여 줍니다.
// 문장마다 근거 문항 번호를 칩으로 붙이고, 칩을 누르면 그 문항 카드로 스크롤하고 포커스를 옮깁니다.
// 이 문장들은 판정이 아닙니다. 맨 아래의 안내 문장(notice)을 늘 함께 보여 줍니다.
import React from 'react';
import { NotebookText } from 'lucide-react';
import { itemCardId } from './labels';

/** 문항 카드로 가기. 움직임 줄이기를 켠 사람에게는 부드러운 스크롤을 쓰지 않습니다. */
function goToItem(label) {
  const card = document.getElementById(itemCardId(label));
  if (!card) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  card.focus({ preventScroll: true });
}

/**
 * state: { loading } | { data: 요약 응답 } | { error }
 * 요약을 불러오지 못해도 문항 목록은 그대로 쓸 수 있도록, 이 칸 안에서만 오류를 알립니다.
 */
export default function SessionSummary({ state }) {
  const summary = state.data;
  return (
    <section className="tc-summary dp-panel" aria-labelledby="tc-summary-title" data-testid="summary">
      <h2 id="tc-summary-title">
        <NotebookText size={19} aria-hidden="true" />이 회차의 기록
      </h2>
      {state.loading && !summary && <p className="tc-meta">불러오는 중입니다…</p>}
      {state.error && <p className="tc-meta">요약을 불러오지 못했습니다. {state.error.message}</p>}
      {summary && (
        <>
          <ul className="tc-summary-list" aria-live="polite">
            {summary.sentences.map((s, i) => (
              <li key={`${s.kind}-${i}`} data-kind={s.kind}>
                <span className="tc-summary-text">{s.text}</span>
                {s.itemLabels.length > 0 && (
                  <span className="tc-chips" aria-label="근거 문항">
                    {s.itemLabels.map((label) => (
                      <button
                        key={label}
                        type="button"
                        className="tc-chip"
                        aria-label={`${label} 문항으로 가기`}
                        onClick={() => goToItem(label)}
                      >
                        {label}
                      </button>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="tc-summary-notice">{summary.notice}</p>
        </>
      )}
    </section>
  );
}
