// 학생이 지금 태블릿에서 보고 있는 화면을 교사용으로 다시 그린다(보기만 하는 화면, 누를 수 없다).
// 지시문 → 그림 → 식 → 보기 순서와 보기 모양은 학생 문제 화면(src/student/ProblemScreen.jsx)을 따른다.
// 틀린 보기는 점선 테두리로 흐려지고(빨강·X 없음), 보기가 하나 남으면 잎색 테두리로 강조된다. 정답 표시는 하지 않는다.
import React from 'react';
import { Sparkles } from 'lucide-react';
import ItemPicture from '../../ui/picture/ItemPicture.jsx';
import SafetyPicture from '../../ui/picture/SafetyPicture.jsx';
import { splitBoldNumbers } from '../../student/logic.js';
import FitFrame from '../print/FitFrame.jsx';

function Prompt({ text }) {
  return (
    <p className="tl-mirror-prompt">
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

export default function StudentMirror({ model, slotName }) {
  const { safety, picture } = model;
  return (
    <div className="tl-tablet" data-testid="mirror-screen" data-prompt-stage={model.promptStage}>
      <div className="tl-tablet-screen">
        <Prompt text={model.text} />
        <div className={`tl-mirror-stage${safety ? ' is-safety' : ''}`}>
          {safety ? (
            <FitFrame width={560} height={260}>
              <div className="tl-safety-frame">
                <SafetyPicture imageTag={picture.obj} factId={model.factId} role={model.role} />
              </div>
            </FitFrame>
          ) : (
            <ItemPicture
              pic={picture.pic}
              obj={picture.obj}
              perGroup={picture.perGroup}
              groupCount={picture.groupCount}
              handle={picture.handle}
              size="md"
            />
          )}
        </div>
        {model.tokens.length > 0 && (
          <p className={`tl-mirror-eq ta-num${model.tokens.length > 8 ? ' is-compact' : ''}`} aria-label="문제 식">
            {model.tokens.map((t, i) =>
              t.type === 'blank' ? (
                <span key={i} className={`tl-blank is-${t.status}`} role="img" aria-label={t.value ? `빈칸 ${t.value}` : '빈칸'}>
                  {t.value}
                </span>
              ) : (
                <span key={i} className={`tl-eq-${t.type}`}>
                  {t.value}
                </span>
              ),
            )}
          </p>
        )}
        {slotName && <p className="tl-mirror-slot">지금 고르는 칸: {slotName}</p>}
        <ul className={`tl-choices${safety ? ' is-text' : ' is-num'}`} aria-label="학생에게 보이는 보기">
          {model.options.map((o) => (
            <li
              key={o.value}
              className={`tl-choice is-${o.state}`}
              data-testid="mirror-option"
              data-state={o.state}
            >
              {o.mark && <span className="tl-choice-mark">{o.mark}</span>}
              <span className="tl-choice-label ta-num">{o.label}</span>
              {o.state === 'tried' && <span className="tl-choice-note">줄어듦</span>}
              {o.state === 'cue' && (
                <span className="tl-choice-cue">
                  <Sparkles size={13} aria-hidden="true" />
                  강조됨
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
