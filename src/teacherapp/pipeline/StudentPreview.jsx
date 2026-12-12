// 학생 화면 미리보기: 학생 태블릿(1024×660 안전 영역)과 같은 배치를 그대로 그린 뒤 줄여서 보여 줍니다.
// 그림은 학생 앱과 같은 부품(SafetyPicture)을 쓰고, 교사용이므로 근거 기준 코드만 더 보입니다(showSourceCode).
// stage(첫 화면 / 1차 도움 / 2차 도움)에 따라 보기 상태를 학생 앱과 같은 규칙으로 바꿉니다(studioLogic.previewChoiceStates).
// 2차 도움의 정답 강조는 학생이 오답을 모두 지운 뒤의 모습이고, 이 미리보기는 교사 화면에서만 보입니다.
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Sparkles, Volume2 } from 'lucide-react';
import SafetyPicture from '../../ui/picture/SafetyPicture.jsx';
import { artUrl } from '../../ui/picture/ItemPicture.jsx';
import { previewChoiceStates, previewMascotText } from './studioLogic.js';

const FRAME_W = 1024;
const FRAME_H = 660;

const STAGE_SR = {
  none: '첫 화면',
  narrow: '1차 도움: 오답 하나가 흐려진 모습',
  highlight_last: '2차 도움: 오답이 모두 흐려지고 남은 정답 보기가 강조된 모습',
};

export default function StudentPreview({ candidate, factId, standardCode, discarded, stage = 'base' }) {
  const outer = useRef(null);
  const [scale, setScale] = useState(0.34);

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return undefined;
    const fit = () => setScale(Math.min(1, el.clientWidth / FRAME_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [candidate == null]);

  if (!candidate) return null;
  const options = candidate.options || [];
  const { promptStage, states } = previewChoiceStates(options, candidate.answerIndex, stage);
  const mascot = previewMascotText(promptStage);
  const mascotArt = promptStage === 'highlight_last' ? 'mascot_point' : promptStage === 'narrow' ? 'mascot_think' : 'mascot_ask';

  return (
    <figure className="ps-preview">
      <div
        ref={outer}
        className="ps-preview-outer"
        style={{ height: Math.round(FRAME_H * scale) }}
        data-testid="student-preview"
        data-preview-stage={promptStage}
      >
        <div
          className="ps-sp-frame"
          style={{ width: FRAME_W, height: FRAME_H, transform: `scale(${scale})` }}
          aria-hidden="true"
        >
          <div className="ps-sp-top">
            <span className="ps-sp-round">
              <ArrowLeft size={30} />
            </span>
            <span className="ps-sp-dots">
              <i className="is-now" />
              <i />
              <i />
            </span>
            <span className="ps-sp-round">
              <Volume2 size={30} />
            </span>
          </div>
          <p className="ps-sp-prompt">{candidate.questionText}</p>
          <div className="ps-sp-stage">
            <SafetyPicture imageTag={candidate.imageTag} factId={factId} role={standardCode} showSourceCode />
          </div>
          <div className={`ps-sp-mascot is-${promptStage}`}>
            <img src={artUrl(mascotArt)} alt="" draggable={false} />
            <span>{mascot}</span>
          </div>
          <div className={`ps-sp-choices count-${options.length}`}>
            {options.map((o, i) => (
              <span key={i} className={`ps-sp-choice is-${states[i]}`} data-visual-cue={states[i]}>
                {states[i] === 'highlight' && (
                  <span className="ps-sp-cue">
                    <Sparkles size={16} />
                    이 보기를 골라 봅시다
                  </span>
                )}
                <span className="ps-sp-choice-label">{o}</span>
              </span>
            ))}
            <span className="ps-sp-confirm">
              확인 <Check size={30} />
            </span>
          </div>
          {discarded && (
            <div className="ps-sp-veil">
              <span>폐기된 문항은 학생에게 가지 않습니다</span>
            </div>
          )}
        </div>
      </div>
      <div className="ta-visually-hidden">
        <p>
          학생 화면 미리보기({STAGE_SR[promptStage]}): {candidate.questionText}
        </p>
        <p>
          보기:{' '}
          {options
            .map((o, i) => `${o}${states[i] === 'narrowed' ? '(흐려짐)' : states[i] === 'highlight' ? '(강조됨)' : ''}`)
            .join(', ')}
        </p>
      </div>
    </figure>
  );
}
