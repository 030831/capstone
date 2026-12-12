// 종이 회차: 학생이 종이에 적은 값을 빈칸마다 옮겨 적고 저장합니다. 비워 두면 "안 적음"입니다.
// 저장하면 서버가 채점한 결과(맞음/틀림/안 적음)와 틀린 값의 가능한 이유가 보입니다. 다시 고쳐 저장할 수 있습니다.
import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { savePaperAnswer } from './api';
import { paperBlankLabel, paperInputsFromRow, parsePaperInputs, slotLabel } from './labels';
import ReasonList from './ReasonList';

export default function PaperAnswerForm({ sessionId, row, onSaved }) {
  const [inputs, setInputs] = useState(() => paperInputsFromRow(row));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const blanks = [...row.blanks].sort((a, b) => a.seq - b.seq);

  const change = (i, value) => setInputs((list) => list.map((v, j) => (j === i ? value : v)));

  const submit = async (e) => {
    e.preventDefault();
    // 보내는 중에는 다시 보내지 않습니다. 버튼을 disabled 로 바꾸면 키보드 포커스가 사라져서 aria-disabled 만 씁니다.
    if (busy) return;
    const parsed = parsePaperInputs(inputs);
    if (parsed.error) {
      setMessage(parsed.error);
      return;
    }
    setBusy(true);
    setMessage('저장하는 중…');
    try {
      const saved = await savePaperAnswer(sessionId, row.itemId, parsed.values);
      onSaved(saved);
      setMessage(`${row.label} 저장했습니다.`);
    } catch (err) {
      setMessage(`저장하지 못했습니다. ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="tc-paper" onSubmit={submit} noValidate data-testid="paper-form">
      <h4>학생이 종이에 적은 값</h4>
      <div className="tc-paper-blanks">
        {blanks.map((b, i) => {
          const inputId = `tc-paper-${row.itemId}-${b.seq}`;
          const saved = row.paperAnswers?.find((a) => a.blankSeq === b.seq);
          const result = paperBlankLabel(saved);
          return (
            <div key={b.seq} className="tc-paper-blank">
              <label className="dp-text-label" htmlFor={inputId}>
                {row.label} {slotLabel(b.slot)} 칸
              </label>
              <input
                id={inputId}
                className="dp-text tc-paper-input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={inputs[i]}
                onChange={(e) => change(i, e.target.value)}
              />
              {/* 서버에 저장된 결과. 아직 저장한 적이 없으면 보이지 않습니다. */}
              {saved && (
                <div className="tc-paper-result" data-testid={`paper-result-${b.seq}`}>
                  <span className={`tc-status tc-status-${result.kind}`}>{result.label}</span>
                  {result.kind === 'incorrect' && <ReasonList reasons={saved.reasons} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button type="submit" className="btn btn-secondary tc-no-print" aria-disabled={busy}>
        <Save size={17} aria-hidden="true" />
        {row.label} 저장
      </button>
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </form>
  );
}
