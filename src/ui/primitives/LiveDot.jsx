// 실시간 연결 상태 점. 깜빡이지 않는 정적인 모양입니다(점멸 금지).
//  - live: 꽉 찬 점 + 바깥 고리 / connecting: 반쯤 찬 점(회전 없음) / offline: 속이 빈 점
//  - 모양이 달라 색을 못 보아도 구분되고, 글자(label)가 항상 옆에 나옵니다. showLabel={false} 면 글자는 화면 낭독기에만 읽힙니다.
import React from 'react';
import { LIVE_DEFAULT_LABEL, normalizeLiveState } from './badgeLogic.js';
import './LiveDot.css';

export default function LiveDot({ state = 'offline', label, showLabel = true, className = '' }) {
  const s = normalizeLiveState(state);
  const text = label || LIVE_DEFAULT_LABEL[s];
  return (
    <span className={`ui-live is-${s}${className ? ` ${className}` : ''}`} data-state={s}>
      <svg className="ui-live-dot" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
        {s === 'live' && (
          <>
            <circle cx="7" cy="7" r="6" className="ui-live-ring" />
            <circle cx="7" cy="7" r="3.5" className="ui-live-fill" />
          </>
        )}
        {s === 'connecting' && (
          <>
            <circle cx="7" cy="7" r="5" className="ui-live-outline" />
            <path d="M7 2a5 5 0 0 0 0 10z" className="ui-live-fill" />
          </>
        )}
        {s === 'offline' && <circle cx="7" cy="7" r="4.5" className="ui-live-outline" />}
      </svg>
      <span className={showLabel ? 'ui-live-text' : 'ui-live-hidden'}>{text}</span>
    </span>
  );
}
