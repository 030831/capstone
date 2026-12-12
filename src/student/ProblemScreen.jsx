// 학생 문제 화면(DESIGN.md 5절): 1024×768 및 1280×800 무스크롤, 고정 자리 배치.
// - 기초 수학 문항: ItemPicture 결정론적 코드 합성 + 터치 단계별 세기 단서 + 빈칸 1~3개 식.
// - 승인된 생활·안전 AI 문항: SafetyPicture(68태그 닫힌 카탈로그) + 오답 시 빨간 X/흔들기 없는
//   단계별 시각 촉구(보기 줄이기 → 마지막 남은 보기 강조) + 서버 도움말.
import React from 'react';
import { ArrowLeft, ArrowRight, Check, RefreshCw, Sparkles, Volume2 } from 'lucide-react';
import ItemPicture, { artUrl } from '../ui/picture/ItemPicture.jsx';
import SafetyPicture from '../ui/picture/SafetyPicture.jsx';
import {
  isSafetyItem,
  mathEquationModel,
  praiseSentence,
  splitBoldNumbers,
  visualPromptStage,
} from './logic.js';
import { speakKorean } from './tts.js';

export default function ProblemScreen({
  items,
  statesById,
  currentIndex,
  onSelectIndex,
  onExit,
  onTapGroup,
  onSelectOption,
  onConfirm,
  onResend,
  onNext,
}) {
  const item = items[currentIndex];
  const state = item ? statesById[item.id] : null;
  if (!item || !state) return null;

  const safety = isSafetyItem(item);
  const blankIndex = state.done ? item.blanks.length - 1 : state.currentBlank;
  const blank = item.blanks[blankIndex] || item.blanks[0];
  const triedValues = state.done ? [] : state.triedByBlank[state.currentBlank] || [];
  const promptStage = safety ? visualPromptStage(item, state) : 'none';
  const locked = state.sending || Boolean(state.pendingSubmit);
  const isLastItem = currentIndex === items.length - 1;
  const allSolved = items.every((it) => statesById[it.id]?.done);

  const solvedChoiceValue = state.done
    ? state.solvedValues[item.blanks.length - 1]
    : null;

  const promptSegments = splitBoldNumbers(item.text);
  const equation = !safety ? mathEquationModel(item, state) : null;

  const buildListenText = () => {
    if (safety) {
      const activeLabels = blank.options
        .filter((o) => !triedValues.includes(o.value))
        .map((o, i) => `${i + 1}번, ${o.label}`)
        .join('. ');
      const extra = state.hintText ? ` 도움말. ${state.hintText}` : '';
      return `${item.text} ${activeLabels}.${extra}`;
    }
    return `${item.text}${state.hintText ? ` ${state.hintText}` : ''}`;
  };

  // 늘봄이 안내 문구 결정 (빨강/X/흔들기 금지 — 차분한 텍스트 + 음성 버튼)
  let mascotArt = 'mascot_wave';
  let mascotText = '';
  let mascotKind = 'idle';

  if (state.done) {
    mascotArt = 'mascot_cheer';
    mascotText = praiseSentence(item, state);
    mascotKind = 'correct';
  } else if (state.feedback === 'next') {
    mascotArt = 'mascot_point';
    mascotText = '좋아요. 다음 빈칸을 골라 봅시다.';
    mascotKind = 'info';
  } else if (state.feedback === 'retry' || state.hintOpened) {
    mascotArt = state.hintText || promptStage === 'highlight_last' ? 'mascot_point' : 'mascot_think';
    if (safety && promptStage === 'highlight_last') {
      mascotText = state.hintText
        ? `다시 해 봅시다. ${state.hintText} 남은 보기를 골라 봅시다.`
        : '다시 해 봅시다. 강조된 보기를 눌러 확인해 봅시다.';
    } else if (safety && promptStage === 'narrow') {
      mascotText = state.hintText
        ? `다시 해 봅시다. ${state.hintText}`
        : '다시 해 봅시다. 남은 보기 중에서 골라 봅시다.';
    } else {
      mascotText = state.hintText ? `다시 해 봅시다. ${state.hintText}` : '다시 해 봅시다.';
    }
    mascotKind = 'retry';
  } else if (safety) {
    mascotArt = 'mascot_ask';
    mascotText = '알맞은 보기를 고르고 확인을 눌러 봅시다.';
    mascotKind = 'idle';
  }

  return (
    <div className={`st-shell st-problem-shell ${safety ? 'is-safety-item' : 'is-math-item'}`}>
      {/* 위 줄 64px~72px: 나가기 · 진행 점(지금 문제는 크게) · 고정 듣기 */}
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button
            type="button"
            className="st-nav-btn"
            onClick={onExit}
            aria-label="내 활동으로 나가기"
          >
            <ArrowLeft size={26} aria-hidden="true" />
            <span>나가기</span>
          </button>
        </div>

        <nav className="st-progress" aria-label="문제 순서">
          {items.map((it, idx) => {
            const st = statesById[it.id];
            const isCurrent = idx === currentIndex;
            const isDone = Boolean(st?.done);
            return (
              <button
                key={it.id}
                type="button"
                className={`st-dot ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`${idx + 1}번 문제${isDone ? ', 풀었음' : ''}`}
                onClick={() => onSelectIndex(idx)}
              >
                <span className="st-dot-core" aria-hidden="true" />
              </button>
            );
          })}
        </nav>

        <div className="st-topbar-right">
          <button
            type="button"
            className="st-listen-btn"
            onClick={() => speakKorean(buildListenText())}
            aria-label="문제 다시 듣기"
            data-testid="btn-tts"
          >
            <Volume2 size={26} aria-hidden="true" />
            <span>듣기</span>
          </button>
        </div>
      </header>

      <main className="st-problem-main">
        {/* 지시문 1문장(최대 2줄), 수는 굵게 */}
        <h1 className="st-prompt" data-testid="item-prompt">
          {promptSegments.map((seg, i) =>
            seg.bold ? (
              <strong key={i} className="st-prompt-num">
                {seg.text}
              </strong>
            ) : (
              <React.Fragment key={i}>{seg.text}</React.Fragment>
            ),
          )}
        </h1>

        {/* 무대(화면 높이의 40% 이상): 수학 ItemPicture 또는 생활·안전 SafetyPicture */}
        <section
          className={`st-stage ${safety ? 'is-safety' : 'is-math'}`}
          aria-label={safety ? '생활 안전 그림' : '문제 그림'}
          data-testid="item-stage"
        >
          {safety ? (
            <SafetyPicture
              imageTag={item.picture.obj}
              factId={item.factId}
              role={item.role}
            />
          ) : (
            <ItemPicture
              pic={item.picture.pic}
              obj={item.picture.obj}
              perGroup={item.picture.perGroup}
              groupCount={item.picture.groupCount}
              handle={item.picture.handle}
              size="lg"
              tapped={state.tappedGroups}
              onTapGroup={(groupIdx) => onTapGroup(item.id, groupIdx)}
            />
          )}
        </section>

        {/* 식 / 늘봄이 안내 줄 (고정 높이 영역) */}
        <div className="st-midbar">
          {mascotText && (
            <div
              className={`st-mascot-bar is-${mascotKind}`}
              role="status"
              aria-live="polite"
              data-testid="feedback-bar"
            >
              <img src={artUrl(mascotArt)} alt="" className="st-mascot-thumb" draggable={false} />
              <span className="st-mascot-text">{mascotText}</span>
              <button
                type="button"
                className="st-mini-speak"
                onClick={() => speakKorean(mascotText)}
                aria-label="안내 문장 듣기"
              >
                <Volume2 size={20} aria-hidden="true" />
              </button>
            </div>
          )}

          {!safety && equation && (
            <div
              className={`st-equation ${equation.compact ? 'is-compact' : ''}`}
              aria-label="문제 식"
              data-testid="math-equation"
            >
              {equation.tokens.map((tok, i) => {
                if (tok.type === 'blank') {
                  return (
                    <span
                      key={i}
                      className={`st-blank is-${tok.status}`}
                      data-testid={`blank-${tok.index}`}
                    >
                      {tok.value}
                    </span>
                  );
                }
                if (tok.type === 'unit') {
                  return (
                    <span key={i} className="st-eq-unit">
                      {tok.value}
                    </span>
                  );
                }
                return (
                  <span key={i} className={tok.type === 'op' ? 'st-eq-op' : 'st-eq-num'}>
                    {tok.value}
                  </span>
                );
              })}
            </div>
          )}

          {state.pendingSubmit && (
            <div className="st-offline-bar" role="alert" data-testid="offline-bar">
              <span>보내지 못했습니다.</span>
              <button
                type="button"
                className="st-resend-btn"
                disabled={state.sending}
                onClick={() => onResend(item.id)}
              >
                <RefreshCw size={20} aria-hidden="true" />
                <span>다시 보내기</span>
              </button>
            </div>
          )}
        </div>

        {/* 보기 + 확인/다음 고정 자리 줄 */}
        <div className="st-actionbar">
          <div
            className={`st-choices ${safety ? 'is-safety-choices' : 'is-math-choices'} count-${blank.options.length}`}
            role="group"
            aria-label="보기"
          >
            {blank.options.map((opt) => {
              const isTried = !state.done && triedValues.includes(opt.value);
              const isSelected = !state.done && state.selected === opt.value;
              const isRightSolved = state.done && solvedChoiceValue === opt.value;
              const isRestSolved = state.done && solvedChoiceValue !== opt.value;
              const isHighlightedCue =
                safety && !state.done && !isTried && promptStage === 'highlight_last';
              const disabled = state.done || isTried;

              return (
                <button
                  key={opt.value}
                  type="button"
                  data-value={opt.value}
                  data-testid={`choice-${opt.value}`}
                  data-visual-cue={isHighlightedCue ? 'highlight' : isTried ? 'narrowed' : 'normal'}
                  className={[
                    'st-choice',
                    safety ? 'is-text-choice' : 'is-num-choice',
                    isSelected ? 'is-selected' : '',
                    isTried ? 'is-tried' : '',
                    isRightSolved ? 'is-right' : '',
                    isRestSolved ? 'is-rest' : '',
                    isHighlightedCue ? 'is-cue-highlight' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-pressed={!disabled ? isSelected : undefined}
                  aria-disabled={!disabled && locked ? 'true' : undefined}
                  disabled={disabled}
                  onClick={() => {
                    if (locked || disabled) return;
                    onSelectOption(item.id, opt.value);
                  }}
                >
                  {isRightSolved && (
                    <span className="st-choice-check" aria-hidden="true">
                      <Check size={24} strokeWidth={3} />
                    </span>
                  )}
                  {isHighlightedCue && (
                    <span className="st-cue-pill">
                      <Sparkles size={16} aria-hidden="true" />
                      <span>이 보기를 골라 봅시다</span>
                    </span>
                  )}
                  <span className="st-choice-label">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="st-confirm-slot">
            {state.done ? (
              <button
                type="button"
                className="st-confirm-btn is-next"
                onClick={onNext}
                data-testid="btn-next"
              >
                <span>{isLastItem || allSolved ? '마치기' : '다음'}</span>
                <ArrowRight size={28} strokeWidth={2.8} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="st-confirm-btn is-confirm"
                disabled={state.selected == null || locked}
                aria-busy={state.sending ? 'true' : undefined}
                onClick={() => onConfirm(item.id)}
                data-testid="btn-confirm"
              >
                <span>{state.sending ? '확인 중' : '확인'}</span>
                <Check size={28} strokeWidth={2.8} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
