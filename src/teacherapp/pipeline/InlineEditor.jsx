// 교사 인라인 문구 다듬기. 질문·보기 글과 그림 태그(그 근거가 허용한 태그만)를 고치고 [저장하고 다시 검사]를 누르면
// 서버가 1차 코드 규칙으로 즉시 다시 검사합니다(PATCH). 막히면(422) 사유를 해당 입력칸 옆에 보이고 편집을 그대로 둡니다.
// 정답 위치와 보기 개수는 바꿀 수 없습니다(의미 검증을 우회하지 않도록). 2차 AI 심판은 다시 부르지 않습니다.
import React, { useEffect, useId, useRef } from 'react';
import { Check, CircleAlert, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { resolveSafetyTag } from '../../ui/picture/safetyTagCatalog.js';
import { EDIT_LIMITS, optionLength } from './studioLogic.js';

function Counter({ value, max }) {
  const n = String(value || '').length;
  return (
    <span className={`ps-counter ta-num ${n > max ? 'is-over' : ''}`} aria-hidden="true">
      {n}/{max}
    </span>
  );
}

export default function InlineEditor({ draft, onChange, allowedTags, error, problems, saving, changed, onSave, onCancel }) {
  const uid = useId();
  const firstRef = useRef(null);
  const errorRef = useRef(null);

  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true });
    firstRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  const set = (patch) => onChange({ ...draft, ...patch });
  const setOption = (i, v) => {
    const options = [...draft.options];
    options[i] = v;
    set({ options });
  };

  const problemOf = (field, index) =>
    problems.find((p) => p.field === field && (index === undefined || p.index === index));
  const ruleOn = (field, index) => {
    if (!error || error.kind !== 'rule' || error.field !== field) return false;
    if (field === 'options' && error.optionIndexes.length) return error.optionIndexes.includes(index);
    return true;
  };
  const errId = `${uid}-err`;
  const tags = allowedTags.length ? allowedTags : draft.imageTag ? [draft.imageTag] : [];
  const blocked = problems.length > 0 || saving || !changed;

  return (
    <form
      className="ps-editor"
      aria-labelledby={`${uid}-title`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!blocked) onSave();
      }}
      data-testid="inline-editor"
    >
      <div className="ps-editor-head">
        <h3 id={`${uid}-title`} className="ps-editor-title">
          문구 다듬기
        </h3>
        <p className="ps-editor-sub">
          <Lock size={13} aria-hidden="true" />
          정답 위치와 보기 개수는 바꿀 수 없습니다.
        </p>
      </div>

      {error && (
        <div className={`ps-editor-error ${error.kind === 'rule' ? 'is-rule' : ''}`} role="alert" id={errId} ref={errorRef} data-testid="edit-error">
          <CircleAlert size={18} aria-hidden="true" />
          <div>
            {error.kind === 'rule' ? (
              <>
                <p className="ps-editor-error-title">1차 코드 규칙에 막혀 저장하지 않았습니다: {error.reasonText}</p>
                {error.detail && <p className="ps-editor-error-detail">{error.detail}</p>}
                <p className="ps-editor-error-detail">고친 내용은 그대로 남아 있습니다. 표시된 칸을 고친 뒤 다시 저장하세요.</p>
              </>
            ) : (
              <p className="ps-editor-error-title">{error.message}</p>
            )}
          </div>
        </div>
      )}

      <div className="ps-efield">
        <div className="ps-efield-top">
          <label htmlFor={`${uid}-q`} className="ps-field-label">
            질문
          </label>
          <Counter value={draft.questionText} max={EDIT_LIMITS.question} />
        </div>
        <textarea
          id={`${uid}-q`}
          ref={firstRef}
          className={`ps-input ps-textarea ${ruleOn('questionText') || problemOf('questionText') ? 'is-invalid' : ''}`}
          rows={2}
          maxLength={EDIT_LIMITS.question + 20}
          value={draft.questionText}
          onChange={(e) => set({ questionText: e.target.value })}
          aria-invalid={ruleOn('questionText') || Boolean(problemOf('questionText')) || undefined}
          aria-describedby={ruleOn('questionText') ? errId : undefined}
          data-testid="edit-question"
        />
        {problemOf('questionText') && <p className="ps-efield-msg">{problemOf('questionText').message}</p>}
      </div>

      <fieldset className="ps-efield ps-efieldset">
        <legend className="ps-field-label">보기</legend>
        <ol className="ps-eoptions">
          {draft.options.map((o, i) => {
            const invalid = ruleOn('options', i) || Boolean(problemOf('options', i));
            const answer = i === draft.answerIndex;
            return (
              <li key={i} className={answer ? 'is-answer' : ''}>
                <label htmlFor={`${uid}-o${i}`} className="ps-eoption-label">
                  <span className="ta-num">보기 {i + 1}</span>
                  {answer && <span className="ps-answer-chip">정답</span>}
                </label>
                <div className="ps-eoption-row">
                  <input
                    id={`${uid}-o${i}`}
                    className={`ps-input ${invalid ? 'is-invalid' : ''}`}
                    value={o}
                    maxLength={EDIT_LIMITS.option + 20}
                    onChange={(e) => setOption(i, e.target.value)}
                    aria-invalid={invalid || undefined}
                    aria-describedby={ruleOn('options', i) ? errId : undefined}
                    data-testid={`edit-option-${i}`}
                  />
                  <span className="ps-eoption-len ta-num">
                    {optionLength(o)}자
                  </span>
                </div>
                {problemOf('options', i) && <p className="ps-efield-msg">{problemOf('options', i).message}</p>}
                {ruleOn('options', i) && <p className="ps-efield-msg is-rule">{error.reasonText}</p>}
              </li>
            );
          })}
        </ol>
      </fieldset>

      <fieldset className={`ps-efield ps-efieldset ${ruleOn('imageTag') ? 'is-invalid' : ''}`} aria-describedby={ruleOn('imageTag') ? errId : undefined}>
        <legend className="ps-field-label">그림 (이 근거가 허용한 그림만)</legend>
        <div className="ps-tagradio">
          {tags.map((t) => {
            const on = draft.imageTag === t;
            return (
              <label key={t} className={`ps-tagopt ${on ? 'is-on' : ''}`}>
                <input
                  type="radio"
                  className="ps-sr-input"
                  name={`${uid}-tag`}
                  value={t}
                  checked={on}
                  onChange={() => set({ imageTag: t })}
                />
                {on && <Check size={14} aria-hidden="true" />}
                <span>{resolveSafetyTag(t).label}</span>
              </label>
            );
          })}
        </div>
        {ruleOn('imageTag') && <p className="ps-efield-msg is-rule">{error.reasonText}</p>}
      </fieldset>

      <div className="ps-efield">
        <div className="ps-efield-top">
          <label htmlFor={`${uid}-r`} className="ps-field-label">
            정답 이유 (교사용, 학생 화면에는 안 보임)
          </label>
          <Counter value={draft.rationale} max={EDIT_LIMITS.rationale} />
        </div>
        <textarea
          id={`${uid}-r`}
          className={`ps-input ps-textarea ${problemOf('rationale') ? 'is-invalid' : ''}`}
          rows={2}
          maxLength={EDIT_LIMITS.rationale + 20}
          value={draft.rationale}
          onChange={(e) => set({ rationale: e.target.value })}
        />
      </div>

      <p className="ps-editor-note">
        <ShieldCheck size={14} aria-hidden="true" />
        저장하면 1차 코드 규칙 7종으로 다시 검사합니다. 2차 AI 심판은 다시 부르지 않습니다.
      </p>
      <div className="ps-editor-actions">
        <button type="button" className="ps-btn ps-btn-quiet" onClick={onCancel} disabled={saving}>
          <RotateCcw size={16} aria-hidden="true" />
          취소
        </button>
        <button type="submit" className="ps-btn ps-btn-primary" disabled={blocked} data-testid="edit-save">
          <ShieldCheck size={16} aria-hidden="true" />
          {saving ? '다시 검사하는 중입니다' : '저장하고 다시 검사'}
        </button>
      </div>
    </form>
  );
}
