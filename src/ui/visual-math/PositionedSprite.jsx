import React from 'react';

/**
 * 테이블탑 위 비겹침(L1~L5) 정규화 중심 좌표(pctX, pctY)에 사물을 배치하는 단일 스프라이트 래퍼.
 * 인라인 style 선언을 이 마이크로 컴포넌트 1곳으로 격리해 상위 보드 JSX를 순수 시맨틱 클래스로 유지한다.
 */
export default function PositionedSprite({ pctX, pctY, rect, box, children, className = '' }) {
  const left =
    pctX != null
      ? `${Number(pctX).toFixed(2)}%`
      : `${(((rect.x + rect.w / 2) / box.w) * 100).toFixed(2)}%`;
  const top =
    pctY != null
      ? `${Number(pctY).toFixed(2)}%`
      : `${(((rect.y + rect.h / 2) / box.h) * 100).toFixed(2)}%`;

  return (
    <div
      className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center transition-transform duration-200 ${className}`}
      style={{ left, top }}
    >
      {children}
    </div>
  );
}
