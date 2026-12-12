// 학생 화면의 활동 하나에 붙는 "기준" 칸.
//  - 기준 문장과 지금 상태 문장(서버가 만든 사실 문장), 복습 간격이 지났으면 "마지막으로 마친 지 n일 지났습니다."
//  - 마친 회차별 센 값을 작은 표로(날짜, 태블릿/종이, 센 문항 수, 기준 이상 여부를 글자로)
//  - 기준 정하기·고치기 폼과 기준 없애기
// 기준을 정하는 것은 교사이고, 서비스는 기록이 그 기준에 닿았는지만 알려 줍니다. 판정 낱말·비율·그래프는 쓰지 않습니다.
import React, { useId, useState } from 'react';
import { CalendarClock, Pencil, Save, Target, Trash2, X } from 'lucide-react';
import { deleteCriterion, saveCriterion } from './api';
import {
  CRITERION_BASIS_OPTIONS,
  CRITERION_HELP,
  criterionBasisLabel,
  criterionFormInitial,
  formatDate,
  MEDIUM_LABEL,
  meetsLabel,
  parseCriterionForm,
  reviewDueLine,
  reviewIntervalLine,
  teacherHref,
} from './labels';

/** progress: 서버의 "학생이 받은 활동" 한 줄. onChange(새 progress): 저장·삭제 뒤 서버가 돌려준 값. */
export default function CriterionPanel({ progress, onChange, name }) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const c = progress.criterion;
  const due = reviewDueLine(progress.review);

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('기준을 없애는 중…');
    try {
      const next = await deleteCriterion(progress.assignmentId);
      onChange(next);
      setEditing(false);
      setMessage('기준을 없앴습니다.');
    } catch (err) {
      setMessage(`기준을 없애지 못했습니다. ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tc-criterion" aria-labelledby={titleId} data-testid="criterion">
      <h3 id={titleId}>
        <Target size={16} aria-hidden="true" />
        기준
      </h3>
      {c ? (
        <>
          <p className="tc-criterion-text" data-testid="criterion-text">
            {progress.criterionText}
            {reviewIntervalLine(c) && <span className="tc-meta">{reviewIntervalLine(c)}</span>}
          </p>
          <p className="tc-criterion-status" data-testid="criterion-status">
            {progress.statusText}
          </p>
          {due && (
            <p className="tc-review-due" data-testid="review-due">
              <CalendarClock size={16} aria-hidden="true" />
              {due}
            </p>
          )}
          <CountedTable progress={progress} />
        </>
      ) : (
        <p className="tc-meta" data-testid="criterion-status">
          {progress.statusText}
        </p>
      )}

      {editing ? (
        <CriterionForm
          progress={progress}
          name={name}
          onCancel={() => setEditing(false)}
          onSaved={(next) => {
            onChange(next);
            setEditing(false);
            setMessage('기준을 저장했습니다.');
          }}
        />
      ) : (
        <div className="tc-criterion-actions">
          <button
            type="button"
            className="btn btn-secondary"
            aria-label={`${name}: ${c ? '기준 고치기' : '기준 정하기'}`}
            onClick={() => {
              setEditing(true);
              setMessage('');
            }}
          >
            <Pencil size={16} aria-hidden="true" />
            {c ? '기준 고치기' : '기준 정하기'}
          </button>
          {c && (
            <button
              type="button"
              className="btn btn-ghost"
              aria-label={`${name}: 기준 없애기`}
              aria-disabled={busy}
              onClick={remove}
            >
              <Trash2 size={16} aria-hidden="true" />
              기준 없애기
            </button>
          )}
          <p className="tc-criterion-help">{CRITERION_HELP}</p>
        </div>
      )}
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </section>
  );
}

/** 마친 회차별 센 값. 진행 중인 회차는 서버가 넣지 않습니다. */
function CountedTable({ progress }) {
  const rows = progress.completedSessions;
  if (rows.length === 0) return <p className="tc-meta">아직 마친 회차가 없습니다.</p>;
  const what = criterionBasisLabel(progress.criterion.basis);
  return (
    <div className="tc-table-wrap">
      <table className="tc-mini-table" data-testid="counted-table">
        <caption className="dp-visually-hidden">마친 회차별 {what}</caption>
        <thead>
          <tr>
            <th scope="col">마친 날짜</th>
            <th scope="col">푼 방식</th>
            <th scope="col">{what}</th>
            <th scope="col">기준({progress.criterion.minItems}문항 이상)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.sessionId}>
              <td>
                <a href={teacherHref('result', r.sessionId)}>{formatDate(r.completedAt)}</a>
              </td>
              <td>{MEDIUM_LABEL[r.medium]}</td>
              <td>{r.countedValue}문항</td>
              <td>{meetsLabel(r.meetsMinItems)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 기준 정하기·고치기. 무엇을 셀지(2가지), 몇 문항 이상, 몇 번 이어서, 복습 간격(일, 비워 둘 수 있음). */
function CriterionForm({ progress, name, onCancel, onSaved }) {
  const [form, setForm] = useState(() => criterionFormInitial(progress.criterion, progress.itemCount));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useId();
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const parsed = parseCriterionForm(form, progress.itemCount);
    if (parsed.error) {
      setMessage(parsed.error);
      return;
    }
    setBusy(true);
    setMessage('저장하는 중…');
    try {
      onSaved(await saveCriterion(progress.assignmentId, parsed.value));
    } catch (err) {
      setMessage(`저장하지 못했습니다. ${err.message}`);
      setBusy(false);
    }
  };

  return (
    <form className="tc-criterion-form" onSubmit={submit} noValidate aria-label={`${name} 기준`}>
      <p className="tc-criterion-help">{CRITERION_HELP}</p>
      <fieldset className="dp-field">
        <legend>무엇을 셀지</legend>
        <div className="tc-basis-options">
          {CRITERION_BASIS_OPTIONS.map((o) => (
            <label key={o.value} className={`tc-basis ${form.basis === o.value ? 'selected' : ''}`}>
              <input
                type="radio"
                name={`${id}-basis`}
                value={o.value}
                checked={form.basis === o.value}
                onChange={set('basis')}
              />
              <span>
                <strong>{o.label}</strong>
                <span className="tc-meta">{o.note}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="tc-form-row">
        <div className="tc-field">
          <label className="dp-text-label" htmlFor={`${id}-min`}>
            몇 문항 이상 (1~{progress.itemCount})
          </label>
          <input
            id={`${id}-min`}
            className="dp-text"
            inputMode="numeric"
            autoComplete="off"
            value={form.minItems}
            onChange={set('minItems')}
          />
        </div>
        <div className="tc-field">
          <label className="dp-text-label" htmlFor={`${id}-times`}>
            몇 번 이어서 (1~10)
          </label>
          <input
            id={`${id}-times`}
            className="dp-text"
            inputMode="numeric"
            autoComplete="off"
            value={form.consecutiveSessions}
            onChange={set('consecutiveSessions')}
          />
        </div>
        <div className="tc-field">
          <label className="dp-text-label" htmlFor={`${id}-review`}>
            복습 간격(일, 비워 둘 수 있음)
          </label>
          <input
            id={`${id}-review`}
            className="dp-text"
            inputMode="numeric"
            autoComplete="off"
            value={form.reviewIntervalDays}
            onChange={set('reviewIntervalDays')}
          />
        </div>
      </div>
      <div className="tc-criterion-actions">
        <button type="submit" className="btn btn-primary" aria-disabled={busy}>
          <Save size={16} aria-hidden="true" />
          기준 저장
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          <X size={16} aria-hidden="true" />
          취소
        </button>
      </div>
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </form>
  );
}
