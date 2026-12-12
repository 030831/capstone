// 사람의 도움: 옆에서 본 사람이 네 가지 중 하나를 고르면 바로 저장합니다(태블릿·종이 회차 모두).
// 화면 도움말(hintOpened)과는 다른 기록이며, 이것을 바꿔도 화면 도움말은 그대로입니다.
// "기록 없음"은 "혼자 풂"이 아니므로 고른 표시도 중립 색으로 둡니다(teacher.css 의 .tc-support-none).
import React, { useState } from 'react';
import { saveSupportLevel } from './api';
import { SUPPORT_LEVELS, supportLevelLabel } from './labels';

export default function SupportPicker({ sessionId, row, onSaved }) {
  // 저장하는 동안 고른 값을 먼저 보여 주고, 실패하면 서버 값(row.supportLevel)으로 되돌립니다.
  const [pending, setPending] = useState(null);
  const [message, setMessage] = useState('');
  const current = pending ?? row.supportLevel;

  const choose = async (level) => {
    // 저장 중에는 다음 선택을 받지 않습니다(입력칸을 disabled 로 바꾸면 키보드 포커스가 사라지므로).
    if (level === current || pending !== null) return;
    setPending(level);
    setMessage('저장하는 중…');
    try {
      const saved = await saveSupportLevel(sessionId, row.itemId, level);
      onSaved(saved);
      setMessage(`저장했습니다: ${supportLevelLabel(saved.supportLevel)}`);
    } catch (err) {
      setMessage(`저장하지 못했습니다. ${err.message}`);
    } finally {
      setPending(null);
    }
  };

  return (
    <fieldset className="dp-field tc-support" data-testid="support">
      <legend>사람의 도움 (옆에서 본 사람이 기록)</legend>
      <div className="dp-pills tc-no-print">
        {SUPPORT_LEVELS.map((s) => {
          const selected = current === s.value;
          const none = s.value === 'NOT_OBSERVED';
          return (
            <label
              key={s.value}
              className={`dp-pill ${selected ? 'selected' : ''} ${none ? 'tc-support-none' : ''}`}
            >
              <input
                type="radio"
                name={`tc-support-${row.itemId}`}
                value={s.value}
                checked={selected}
                onChange={() => choose(s.value)}
              />
              {s.label}
            </label>
          );
        })}
      </div>
      {/* 인쇄할 때는 고른 것만 글자로 */}
      <p className="tc-print-only">{supportLevelLabel(row.supportLevel)}</p>
      <p className="tc-live" aria-live="polite">
        {message}
      </p>
    </fieldset>
  );
}
