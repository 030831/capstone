// 회차 결과 화면의 문항 하나(카드 한 장).
//  - 번호, 문항 글, 정답(식 모양: "2 × 3 = 6", 세는 문제는 "2개씩 3묶음 → 6"), 상태
//  - 태블릿 기록: 틀린 횟수, 그림을 누른 횟수, 화면 도움말 (종이 회차는 모두 "해당 없음")
//  - 태블릿: 틀리게 고른 값과 "이 값이 나올 수 있는 이유" / 종이: 학생이 적은 값 옮겨 적기
//  - 사람의 도움(교사가 고름)
import React from 'react';
import { Check, CircleDashed, Minus } from 'lucide-react';
import {
  answerFormula,
  countOrNotApplicable,
  groupWrongChoices,
  hintLabel,
  itemCardId,
  itemStatus,
  slotLabel,
} from './labels';
import ReasonList from './ReasonList';
import PaperAnswerForm from './PaperAnswerForm';
import SupportPicker from './SupportPicker';

export default function ResultItem({ sessionId, medium, row, onSaved }) {
  const paper = medium === 'PAPER';
  const titleId = `tc-item-${row.itemId}`;
  return (
    // id·tabIndex: 위쪽 "이 회차의 기록"의 근거 칩을 누르면 이 카드로 스크롤하고 포커스를 옮깁니다.
    <article
      id={itemCardId(row.label)}
      tabIndex={-1}
      className="tc-item"
      aria-labelledby={titleId}
      data-testid={`item-${row.label}`}
    >
      <header className="tc-item-head">
        <h3 id={titleId}>{row.label}</h3>
        <StatusBadge status={itemStatus(row, medium)} />
      </header>
      <p className="tc-item-text">{row.text}</p>
      <p className="tc-answer">
        정답 <b>{answerFormula(row)}</b>
      </p>

      <div className="tc-item-body">
        <TabletFacts row={row} />
        {paper ? (
          <PaperAnswerForm sessionId={sessionId} row={row} onSaved={onSaved} />
        ) : (
          <WrongChoices row={row} />
        )}
        <SupportPicker sessionId={sessionId} row={row} onSaved={onSaved} />
      </div>
    </article>
  );
}

const STATUS_ICON = { correct: Check, progress: CircleDashed, partial: CircleDashed, empty: Minus };

/** 상태 표시: 색만으로 구분하지 않도록 글자를 항상 함께 둡니다. "틀림"은 빨간 X 대신 글자와 테두리. */
function StatusBadge({ status }) {
  const Icon = STATUS_ICON[status.kind];
  return (
    <span className={`tc-status tc-status-${status.kind}`} data-testid="item-status">
      {Icon && <Icon size={15} aria-hidden="true" />}
      {status.label}
    </span>
  );
}

/** 태블릿이 센 기록 세 칸. 종이 회차는 서버가 null 을 주므로 "해당 없음"으로 보입니다. */
function TabletFacts({ row }) {
  return (
    <dl className="tc-item-facts">
      <div>
        <dt>틀린 횟수</dt>
        <dd data-testid="wrong-count">{countOrNotApplicable(row.wrongCount)}</dd>
      </div>
      <div>
        <dt>그림을 누른 횟수</dt>
        <dd data-testid="tap-count">{countOrNotApplicable(row.tapCount)}</dd>
      </div>
      <div>
        <dt>화면 도움말</dt>
        <dd data-testid="hint">{hintLabel(row.hintOpened)}</dd>
      </div>
    </dl>
  );
}

/** 태블릿 회차: 틀리게 고른 값마다 이 값이 나올 수 있는 이유(서버 규칙). */
function WrongChoices({ row }) {
  const groups = groupWrongChoices(row.wrongChoices);
  const manyBlanks = row.blanks.length > 1;
  const slotOf = (seq) => row.blanks.find((b) => b.seq === seq)?.slot;
  return (
    <div className="tc-wrong" data-testid="wrong-choices">
      <h4>틀리게 고른 값</h4>
      {groups.length === 0 ? (
        <p className="tc-meta">없음</p>
      ) : (
        <ul className="tc-wrong-list">
          {groups.map((g) => (
            <li key={`${g.blankSeq}-${g.value}`}>
              <p className="tc-wrong-value">
                {manyBlanks && <span>{slotLabel(slotOf(g.blankSeq))} 칸 · </span>}
                고른 값 <b>{g.value}</b>
                {g.times > 1 && <span> ({g.times}번)</span>}
              </p>
              <ReasonList reasons={g.reasons} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
