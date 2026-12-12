// 활동 화면: 문항 하나를 학생 화면 모양 그대로 작게 보여 줍니다(지시문 → 그림 → 식 → 보기).
// 학생 문제 화면(src/student/ProblemScreen.jsx)과 같은 그림 부품을 쓰고, 교사용이므로 정답을 작게 표시합니다.
import React from 'react';
import { Check } from 'lucide-react';
import ItemPicture from '../../ui/picture/ItemPicture.jsx';
import SafetyPicture from '../../ui/picture/SafetyPicture.jsx';
import { splitBoldNumbers } from '../../student/logic.js';
import { SLOT_LABEL } from '../labels.js';
import FitFrame from '../print/FitFrame.jsx';
import { answerText, blankChoices, equationTokens, isSafetyItem } from './itemShape.js';

function Prompt({ text }) {
  return (
    <p className="ta-act-mini-prompt">
      {splitBoldNumbers(text).map((seg, i) =>
        seg.bold ? (
          <strong key={i}>{seg.text}</strong>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        ),
      )}
    </p>
  );
}

function Choices({ item, safety }) {
  const blanks = blankChoices(item).filter((b) => b.options.length > 0);
  if (blanks.length === 0) return null;
  return (
    <div className="ta-act-mini-choices">
      {blanks.map((b) => (
        <div key={b.seq} className={`ta-act-mini-choice-row${safety ? ' is-text' : ''}`}>
          {blanks.length > 1 && (
            <span className="ta-act-mini-choice-slot">
              {SLOT_LABEL[b.slot] || `빈칸 ${b.seq + 1}`}
            </span>
          )}
          <ul
            className="ta-act-mini-options"
            aria-label={blanks.length > 1 ? `${SLOT_LABEL[b.slot] || '빈칸'} 보기` : '보기'}
          >
            {b.options.map((o) => (
              <li key={o.value} className={`ta-act-mini-option${o.isAnswer ? ' is-answer' : ''}`}>
                {o.mark && <span className="ta-act-mini-mark">{o.mark}</span>}
                <span className="ta-act-mini-option-text ta-num">{o.label}</span>
                {o.isAnswer && (
                  <span className="ta-act-mini-answer-tag">
                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                    정답
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function MiniProblem({ item }) {
  const safety = isSafetyItem(item);
  const tokens = safety ? [] : equationTokens(item);
  const pic = item.picture || {};
  return (
    <article
      className={`ta-act-mini${safety ? ' is-safety' : ''}`}
      data-testid="act-item"
      data-item-label={item.label}
    >
      <header className="ta-act-mini-head">
        <span className="ta-act-mini-no">{item.label}</span>
        {safety && item.factId && (
          <span className="ta-act-mini-src ta-muted">근거 {item.factId}</span>
        )}
      </header>
      <Prompt text={item.text} />
      <div className={`ta-act-mini-stage${safety ? ' is-safety' : ''}`}>
        {safety ? (
          <FitFrame width={560} height={260}>
            <div className="ta-act-safety-frame">
              <SafetyPicture
                imageTag={pic.obj}
                factId={item.factId}
                role={item.role}
                showSourceCode
              />
            </div>
          </FitFrame>
        ) : (
          <ItemPicture
            pic={pic.pic}
            obj={pic.obj}
            perGroup={pic.perGroup}
            groupCount={pic.groupCount}
            handle={pic.handle}
            size="sm"
          />
        )}
      </div>
      {tokens.length > 0 && (
        <p className={`ta-act-eq ta-num${tokens.length > 8 ? ' is-compact' : ''}`}>
          {tokens.map((t, i) =>
            t.type === 'blank' ? (
              <span key={i} className="ta-act-blank" role="img" aria-label="빈칸" />
            ) : (
              <span key={i} className={`ta-act-eq-${t.type}`}>
                {t.value}
              </span>
            ),
          )}
        </p>
      )}
      <Choices item={item} safety={safety} />
      <p className="ta-act-mini-solution ta-muted">{answerText(item)}</p>
    </article>
  );
}
