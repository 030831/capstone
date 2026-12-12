// 활동 주기: 학생을 고르고(이미 받은 학생은 고를 수 없음) 버튼으로 활동을 줍니다.
import React from 'react';
import { Send } from 'lucide-react';
import StudentAvatar from '../../student/avatars.jsx';
import { josa } from '../labels.js';
import { selectionText } from './activityLogic.js';

export default function GivePanel({
  setTitle,
  students,
  received,
  eligible,
  selected,
  onToggle,
  onToggleAll,
  onGive,
  giving,
  message,
  error,
}) {
  const allPicked = eligible.length > 0 && eligible.every((id) => selected.includes(id));
  return (
    <section className="ta-act-give" aria-labelledby="ta-act-give-title" data-testid="act-give">
      <h3 id="ta-act-give-title" className="ta-act-give-title">
        {josa(`${setTitle} 활동`, '을/를')} 줄 학생
      </h3>

      {students.length === 0 ? (
        <div className="ta-act-give-empty">
          <p className="ta-empty-text">
            아직 학생이 없습니다. 학생을 추가하면 활동을 줄 수 있습니다.
          </p>
          <a className="ta-btn ta-btn-secondary" href="#/students">
            학생 추가하러 가기
          </a>
        </div>
      ) : (
        <>
          <div className="ta-act-give-bar">
            <button
              type="button"
              className="ta-btn ta-btn-secondary"
              onClick={onToggleAll}
              disabled={eligible.length === 0}
              aria-pressed={allPicked}
            >
              {allPicked ? '모두 빼기' : '모두 고르기'}
            </button>
            <span className="ta-act-give-count ta-num">{selectionText(selected.length)}</span>
          </div>

          <ul className="ta-act-students" aria-label="학생">
            {students.map((s) => {
              const got = received.has(s.id);
              const checked = !got && selected.includes(s.id);
              return (
                <li key={s.id} data-student-id={s.id}>
                  <label
                    className={`ta-act-student${got ? ' is-received' : ''}${checked ? ' is-checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      className="ta-act-check"
                      checked={checked}
                      disabled={got}
                      onChange={() => onToggle(s.id)}
                    />
                    <StudentAvatar id={s.avatar} size={32} />
                    <span className="ta-act-student-name">{s.alias}</span>
                    {got && <span className="ta-act-received">이미 받음</span>}
                  </label>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            className="ta-btn ta-btn-primary ta-btn-block"
            onClick={onGive}
            disabled={selected.length === 0 || giving}
            aria-busy={giving ? 'true' : undefined}
          >
            <Send size={18} aria-hidden="true" />
            {giving ? '주는 중' : '활동 주기'}
          </button>
        </>
      )}

      {error && (
        <p className="ta-inline-error" role="alert">
          {error}
        </p>
      )}
      <p className="ta-act-result" role="status" aria-live="polite" data-testid="assign-result">
        {message}
      </p>
    </section>
  );
}
