// 기준 정하기·고치기: 격자 바로 아래에 펼치는 양식(대화상자 아님).
// 무엇을 셀지, 몇 문항 이상, 몇 번 이어서, 복습 간격(비워도 됨). 기준 문장은 서버가 만든 것을 그대로 보여 준다.
import React, { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import * as api from '../api.js';
import {
  CRITERION_BASIS_OPTIONS,
  CRITERION_HELP,
  criterionFormInitial,
  parseCriterionForm,
} from '../labels.js';

export default function CriterionForm({ assignmentId, criterion, itemCount, onSaved, onClose }) {
  const [form, setForm] = useState(() => criterionFormInitial(criterion, itemCount));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const firstRef = useRef(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const parsed = parseCriterionForm(form, itemCount);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.saveCriterion(assignmentId, parsed.value);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const idBase = `ta-crit-${assignmentId}`;
  return (
    <form
      className="ta-stu-crit"
      onSubmit={submit}
      noValidate
      aria-label="기준 정하기"
      data-testid="criterion-form"
    >
      <p className="ta-stu-crit-help">{CRITERION_HELP}</p>

      <fieldset className="ta-stu-crit-basis">
        <legend className="ta-field-label">무엇을 셀까요</legend>
        {CRITERION_BASIS_OPTIONS.map((o, i) => (
          <label key={o.value} className="ta-stu-radio">
            <input
              ref={i === 0 ? firstRef : undefined}
              type="radio"
              name={`${idBase}-basis`}
              value={o.value}
              checked={form.basis === o.value}
              onChange={set('basis')}
            />
            <span>
              <strong>{o.label}</strong>
              <span className="ta-stu-radio-note">{o.note}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="ta-stu-crit-numbers">
        <div className="ta-field ta-stu-field">
          <label className="ta-field-label" htmlFor={`${idBase}-min`}>
            몇 문항 이상(1부터 {itemCount}까지)
          </label>
          <input
            id={`${idBase}-min`}
            className="ta-input ta-stu-num-input"
            inputMode="numeric"
            maxLength={4}
            value={form.minItems}
            onChange={set('minItems')}
          />
        </div>
        <div className="ta-field ta-stu-field">
          <label className="ta-field-label" htmlFor={`${idBase}-seq`}>
            몇 번 이어서(1부터 10까지)
          </label>
          <input
            id={`${idBase}-seq`}
            className="ta-input ta-stu-num-input"
            inputMode="numeric"
            maxLength={4}
            value={form.consecutiveSessions}
            onChange={set('consecutiveSessions')}
          />
        </div>
        <div className="ta-field ta-stu-field">
          <label className="ta-field-label" htmlFor={`${idBase}-review`}>
            복습 간격(일, 비워도 됩니다)
          </label>
          <input
            id={`${idBase}-review`}
            className="ta-input ta-stu-num-input"
            inputMode="numeric"
            maxLength={4}
            value={form.reviewIntervalDays}
            onChange={set('reviewIntervalDays')}
          />
        </div>
      </div>

      <p className="ta-form-error" role="alert">
        {error}
      </p>
      <div className="ta-stu-form-actions">
        <button type="submit" className="ta-btn ta-btn-primary" aria-disabled={busy}>
          <Check size={18} aria-hidden="true" />
          {busy ? '저장하는 중' : '기준 저장'}
        </button>
        <button type="button" className="ta-btn ta-btn-secondary" onClick={onClose}>
          <X size={18} aria-hidden="true" />
          닫기
        </button>
      </div>
    </form>
  );
}
