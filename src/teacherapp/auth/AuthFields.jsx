// 인증·계정 화면이 함께 쓰는 입력 부품: 글자 칸, 눈 아이콘 토글 비밀번호 칸, 강도 미터, 조건 체크표, 칸 아래 안내.
// 주의(기존 E2E 호환): 눈 아이콘 버튼 이름에 "비밀번호"·"이메일"을 넣지 않는다. Playwright getByLabel 은 aria-label 도 부분 일치로 잡는다.
import React, { useState } from 'react';
import { Check, Circle, CircleAlert, Eye, EyeOff } from 'lucide-react';
import { passwordChecks, passwordStrength } from './passwordPolicy.js';

export function FieldError({ id, error }) {
  if (!error) return null;
  return (
    <p id={id} className="au-field-error">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{error}</span>
    </p>
  );
}

function describedBy(...ids) {
  const list = ids.filter(Boolean);
  return list.length ? list.join(' ') : undefined;
}

export function TextField({ id, label, optional, error, hint, inputRef, className = '', ...input }) {
  const errId = error ? `${id}-error` : null;
  const hintId = hint ? `${id}-hint` : null;
  return (
    <div className={`au-field ${className}`}>
      <label className="au-label" htmlFor={id}>
        {label}
        {optional && <span className="au-optional">선택</span>}
      </label>
      <input
        id={id}
        ref={inputRef}
        className="au-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hintId, errId)}
        {...input}
      />
      {hint && (
        <p id={hintId} className="au-hint">
          {hint}
        </p>
      )}
      <FieldError id={errId} error={error} />
    </div>
  );
}

export function PasswordField({ id, label, error, inputRef, describedExtra, children, ...input }) {
  const [shown, setShown] = useState(false);
  const errId = error ? `${id}-error` : null;
  return (
    <div className="au-field">
      <label className="au-label" htmlFor={id}>
        {label}
      </label>
      <div className="au-input-wrap">
        <input
          id={id}
          ref={inputRef}
          className="au-input au-input-pw"
          type={shown ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(describedExtra, errId)}
          {...input}
        />
        <button
          type="button"
          className="au-eye"
          aria-label="입력한 글자 보이기"
          aria-pressed={shown}
          aria-controls={id}
          title={shown ? '입력한 글자 숨기기' : '입력한 글자 보이기'}
          onClick={() => setShown((v) => !v)}
        >
          {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {children}
      <FieldError id={errId} error={error} />
    </div>
  );
}

/** 강도 4단계 바 + 조건 체크표. id 는 입력칸 aria-describedby 로 이어집니다. */
export function PasswordMeter({ id, password, email }) {
  const strength = passwordStrength(password, email);
  const checks = passwordChecks(password, email);
  return (
    <div id={id} className="au-meter" data-level={strength.level}>
      <div className="au-meter-row">
        <div className="au-meter-bars" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={`au-meter-bar${strength.level >= n ? ' is-on' : ''}`} />
          ))}
        </div>
        <span className="au-meter-label" aria-live="polite">
          {strength.level ? `강도 ${strength.label}` : '강도를 보려면 입력하세요'}
        </span>
      </div>
      <ul className="au-checks">
        {checks.map((c) => {
          const ok = Boolean(password) && c.ok;
          return (
            <li key={c.id} className={`au-check${ok ? ' is-ok' : ''}`} data-check={c.id} data-ok={ok}>
              {ok ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
              <span>{c.label}</span>
              <span className="ta-visually-hidden">{ok ? '(지킴)' : '(아직)'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
