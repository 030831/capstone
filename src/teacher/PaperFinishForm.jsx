// 종이 회차 마치기: 학생이 종이에 표시한 돌아보기를 옮겨 적고 마칩니다.
import React, { useState } from 'react';
import { Flag } from 'lucide-react';
import { completePaperSession } from './api';
import { PAPER_SELF_REPORT_OPTIONS } from './labels';

export default function PaperFinishForm({ sessionId, onCompleted }) {
  const [choice, setChoice] = useState(null); // 'ALONE' | 'HELPED' | ''(표시 없음) | null(아직 안 고름)
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    // 보내는 중에는 다시 보내지 않습니다. 버튼을 disabled 로 바꾸면 키보드 포커스가 사라져서 aria-disabled 만 씁니다.
    if (busy) return;
    if (choice === null) {
      setMessage(
        '학생이 종이에 표시한 돌아보기를 골라 주세요. 표시가 없으면 "표시 없음"을 고릅니다.',
      );
      return;
    }
    setBusy(true);
    try {
      const done = await completePaperSession(sessionId, choice || null);
      onCompleted(done);
    } catch (err) {
      setMessage(`마치지 못했습니다. ${err.message}`);
      setBusy(false);
    }
  };

  return (
    <form className="tc-finish dp-panel tc-no-print" onSubmit={submit} noValidate>
      <fieldset className="dp-field">
        <legend>학생이 종이에 표시한 돌아보기</legend>
        <div className="dp-pills">
          {PAPER_SELF_REPORT_OPTIONS.map((o) => (
            <label key={o.value} className={`dp-pill ${choice === o.value ? 'selected' : ''}`}>
              <input
                type="radio"
                name="tc-self-report"
                value={o.value}
                checked={choice === o.value}
                onChange={() => setChoice(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="btn btn-primary" aria-disabled={busy}>
        <Flag size={17} aria-hidden="true" />
        마치기
      </button>
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </form>
  );
}
