// 다문항 맞춤 활동 세트 빌더(오른쪽 드로어). 담은 문항(트레이) 순서 바꾸기·빼기, 세트 이름, 대상(학급 전체 / 학생 고르기),
// [세트 만들어 출제] → POST /api/teacher/item-sets/custom-safety. 트레이 내용은 sessionStorage 에 남습니다(PipelineView).
import React, { useId } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCircle2, CircleSlash, Layers, PenLine, Send, X } from 'lucide-react';
import { SlideDrawer, StatusBadge } from '../../ui/primitives/index.js';
import StudentAvatar from '../../student/avatars.jsx';
import { SET_TITLE_MAX, TRAY_MAX, TRAY_MIN, setSubmitLock } from './studioLogic.js';

export default function SetBuilder({
  open,
  onClose,
  items,
  onMove,
  onRemove,
  title,
  onTitle,
  target,
  onTarget,
  students,
  pickedIds,
  onTogglePick,
  classroom,
  busy,
  error,
  result,
  onSubmit,
}) {
  const uid = useId();
  const lock = setSubmitLock({ items, title, classroom, target, studentIds: pickedIds });
  const activeStudents = (students || []).filter((s) => s.active !== false);
  const targetCount = target === 'pick' ? pickedIds.length : activeStudents.length;

  const footer = (
    <div className="ps-set-foot">
      {lock.locked ? (
        <p className="ps-set-lock" id={`${uid}-lock`}>
          <CircleSlash size={15} aria-hidden="true" />
          {lock.reason}
        </p>
      ) : (
        <p className="ps-set-summary ta-num">
          {items.length}문항 · {classroom?.name} 학생 {targetCount}명에게 냅니다
        </p>
      )}
      <button
        type="button"
        className="ps-btn ps-btn-primary ps-btn-wide"
        disabled={lock.locked || busy}
        aria-describedby={lock.locked ? `${uid}-lock` : undefined}
        onClick={onSubmit}
        data-testid="set-submit"
      >
        <Send size={17} aria-hidden="true" />
        {busy ? '세트를 만들어 내는 중입니다' : '세트 만들어 출제'}
      </button>
    </div>
  );

  return (
    <SlideDrawer
      open={open}
      onClose={onClose}
      title="맞춤 활동 세트"
      description={`여러 문항을 한 활동으로 묶어 학급에 냅니다. ${TRAY_MIN}~${TRAY_MAX}문항, 담은 순서가 학생이 푸는 순서입니다.`}
      footer={footer}
      className="ps-set-drawer"
      testId="set-drawer"
    >
      {result && (
        <div className="ps-set-result" role="status" data-testid="set-result">
          <CheckCircle2 size={18} aria-hidden="true" />
          <p>{result}</p>
        </div>
      )}
      {error && (
        <p className="ps-inline-error" role="alert">
          {error}
        </p>
      )}

      <div className="ps-efield">
        <div className="ps-efield-top">
          <label htmlFor={`${uid}-title`} className="ps-field-label">
            세트 이름
          </label>
          <span className="ps-counter ta-num" aria-hidden="true">
            {title.length}/{SET_TITLE_MAX}
          </span>
        </div>
        <input
          id={`${uid}-title`}
          className="ps-input"
          value={title}
          maxLength={SET_TITLE_MAX}
          onChange={(e) => onTitle(e.target.value)}
          placeholder="겨울철 교실 안전 약속"
          data-testid="set-title-input"
        />
        <p className="ps-efield-help">학생 활동 카드에 이 이름이 보입니다.</p>
      </div>

      <section aria-labelledby={`${uid}-tray`} className="ps-set-section">
        <h3 id={`${uid}-tray`} className="ps-set-h3">
          <Layers size={16} aria-hidden="true" />
          담은 문항
          <span className="ps-tray-count ta-num is-on">
            {items.length}/{TRAY_MAX}
          </span>
        </h3>
        {items.length === 0 ? (
          <p className="ps-list-empty">
            아직 담은 문항이 없습니다. 검증을 통과한 문항을 고른 뒤 출제 바의 [세트에 담기]를 누르세요.
          </p>
        ) : (
          <ol className="ps-tray" data-testid="set-tray">
            {items.map((it, i) => (
              <li key={it.runId} className="ps-tray-item" data-tray-run-id={it.runId}>
                <span className="ps-tray-no ta-num" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="ps-tray-body">
                  <p className="ps-tray-q">{it.questionText}</p>
                  <p className="ps-tray-meta">
                    <span className="ps-fact-topic">{it.topic || it.factId}</span>
                    {it.approvalState === 'APPROVED' ? (
                      <StatusBadge tone="ink" size="sm" icon={<CheckCircle2 />}>
                        승인함
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="water" size="sm">
                        승인 대기 · 세트를 만들면 함께 승인
                      </StatusBadge>
                    )}
                    {it.teacherEdited && (
                      <StatusBadge tone="neutral" size="sm" icon={<PenLine />}>
                        교사 편집본
                      </StatusBadge>
                    )}
                  </p>
                </div>
                <div className="ps-tray-actions">
                  <button
                    type="button"
                    className="ps-icon-btn"
                    onClick={() => onMove(i, -1)}
                    disabled={i === 0 || busy}
                    aria-label={`${i + 1}번 문항을 위로`}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="ps-icon-btn"
                    onClick={() => onMove(i, 1)}
                    disabled={i === items.length - 1 || busy}
                    aria-label={`${i + 1}번 문항을 아래로`}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="ps-icon-btn"
                    onClick={() => onRemove(it.runId)}
                    disabled={busy}
                    aria-label={`${i + 1}번 문항 빼기`}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <fieldset className="ps-set-section ps-efieldset">
        <legend className="ps-set-h3">받을 학생</legend>
        <div className="ps-seg-radio">
          {[
            ['all', `학급 전체${activeStudents.length ? ` ${activeStudents.length}명` : ''}`],
            ['pick', '학생 고르기'],
          ].map(([value, label]) => (
            <label key={value} className={`ps-seg-opt ${target === value ? 'is-on' : ''}`}>
              <input
                type="radio"
                className="ps-sr-input"
                name={`${uid}-target`}
                value={value}
                checked={target === value}
                onChange={() => onTarget(value)}
                data-testid={`set-target-${value}`}
              />
              {label}
            </label>
          ))}
        </div>
        {target === 'pick' &&
          (activeStudents.length === 0 ? (
            <p className="ps-list-empty">이 학급에 학생이 없습니다. 학생 화면에서 학생을 먼저 추가하세요.</p>
          ) : (
            <ul className="ps-pick" aria-label="세트를 줄 학생">
              {activeStudents.map((s) => {
                const on = pickedIds.includes(s.id);
                return (
                  <li key={s.id}>
                    <label className={`ps-pick-opt ${on ? 'is-on' : ''}`}>
                      <input
                        type="checkbox"
                        className="ps-sr-input"
                        checked={on}
                        onChange={() => onTogglePick(s.id)}
                        data-testid={`set-pick-${s.id}`}
                      />
                      <StudentAvatar id={s.avatar} size={36} />
                      <span className="ps-pick-name">{s.alias}</span>
                      <span className="ps-pick-check" aria-hidden="true">
                        {on && <Check size={14} />}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ))}
      </fieldset>
    </SlideDrawer>
  );
}
