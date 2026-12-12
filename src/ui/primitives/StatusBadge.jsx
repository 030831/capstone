// 상태 알약(범용 부품). tone 7종: neutral leaf water plum tangerine ink blocked. 빨강은 쓰지 않습니다.
//  - 차단·폐기는 blocked(회색 바탕 + 진한 글자) 에 자물쇠 같은 아이콘을 붙여 그립니다.
//  - 글자가 항상 들어가므로 색만으로 뜻을 전하지 않습니다. 글자·바탕 대비는 모두 4.5:1 이상(tokens.css 주석).
import React from 'react';
import { normalizeBadgeTone } from './badgeLogic.js';
import './StatusBadge.css';

export default function StatusBadge({ tone = 'neutral', icon, size = 'md', className = '', children, ...rest }) {
  const t = normalizeBadgeTone(tone);
  return (
    <span className={`ui-badge is-${t} is-${size}${className ? ` ${className}` : ''}`} data-tone={t} {...rest}>
      {icon && (
        <span className="ui-badge-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="ui-badge-text">{children}</span>
    </span>
  );
}
