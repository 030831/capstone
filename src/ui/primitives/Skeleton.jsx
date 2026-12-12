// 불러오는 동안 자리를 잡아 두는 회색 막대(레이아웃이 덜컥거리지 않게). 장식이라 aria-hidden 이고,
// 감싸는 쪽이 aria-busy 와 "불러오는 중" 안내를 맡습니다. 은은한 빛이 지나가며, 움직임 줄이기 설정이면 멈춥니다.
//   <Skeleton width="100%" height={16} radius={8} />   <Skeleton lines={3} />   <Skeleton circle size={48} />
import React from 'react';
import { cssSize, lineWidths } from './badgeLogic.js';
import './Skeleton.css';

export default function Skeleton({ width, height, radius, lines, circle = false, size, className = '', style }) {
  if (lines && lines > 0) {
    const h = cssSize(height, '14px');
    return (
      <span className={`ui-skel-lines${className ? ` ${className}` : ''}`} aria-hidden="true" style={style}>
        {lineWidths(lines).map((w, i) => (
          <span key={i} className="ui-skel" style={{ width: `${w}%`, height: h, borderRadius: cssSize(radius, '6px') }} />
        ))}
      </span>
    );
  }
  const dim = circle ? cssSize(size, '40px') : null;
  return (
    <span
      className={`ui-skel${circle ? ' is-circle' : ''}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
      style={{
        width: circle ? dim : cssSize(width, '100%'),
        height: circle ? dim : cssSize(height, '16px'),
        borderRadius: circle ? '50%' : cssSize(radius, '8px'),
        ...style,
      }}
    />
  );
}
