// PIN 4칸 입력: 칸마다 숫자 하나, 입력하면 다음 칸으로, 붙여넣기·지우기·화살표 키를 지원합니다(순수 규칙은 rosterLogic.js).
import React, { useRef } from 'react';
import { PIN_LENGTH, pinArrow, pinBackspace, pinPasted, pinTyped } from './rosterLogic.js';

export default function PinField({ value, onChange, label = 'PIN 숫자 4자리', idPrefix = 'ta-pin', autoFocus = false }) {
  const refs = useRef([]);
  const focusAt = (i) => {
    const el = refs.current[i];
    if (el) {
      el.focus();
      el.select?.();
    }
  };
  const apply = (res) => {
    onChange(res.pin);
    requestAnimationFrame(() => focusAt(res.focus));
  };
  return (
    <div className="ta-pinfield" role="group" aria-label={label}>
      {Array.from({ length: PIN_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={`${idPrefix}-${i}`}
          className="ta-pinfield-box"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus && i === 0}
          aria-label={`${label} ${i + 1}번째 칸`}
          value={value[i] || ''}
          onFocus={(e) => e.target.select()}
          onChange={(e) => apply(pinTyped(value, i, e.target.value))}
          onPaste={(e) => {
            e.preventDefault();
            apply(pinPasted(value, i, e.clipboardData.getData('text')));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace') {
              e.preventDefault();
              apply(pinBackspace(value, i));
              return;
            }
            const to = pinArrow(i, e.key);
            if (to != null) {
              e.preventDefault();
              focusAt(to);
            }
          }}
        />
      ))}
    </div>
  );
}
