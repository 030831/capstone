// 교사 앱 공용 빈 상태·불러오는 중 틀. 문구는 쓰는 쪽이 그대로 넘기고, 여기서는 그림과 틀만 더합니다(E2E 가 문구로 찾음).
import React from 'react';
import { EmptyState, Skeleton } from '../ui/primitives/index.js';

/** 빈 상태 판: 기존 .ta-empty 판 안에 그림 + 문구(+ 다음 할 일 버튼). */
export function EmptyPanel({ illustration = 'items', children, action, testId, className = '', compact = false }) {
  return (
    <div className={`ta-empty${className ? ` ${className}` : ''}`} data-testid={testId}>
      <EmptyState illustration={illustration} title={children} action={action} compact={compact} />
    </div>
  );
}

/** 불러오는 동안 목록 자리를 잡는 줄들(둥근 칸 + 두 줄). 화면 낭독기에는 보이지 않는다(문구는 옆의 status 가 맡음). */
export function SkeletonRows({ count = 4, avatar = true }) {
  return (
    <div className="ta-skel-rows" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ta-skel-row">
          {avatar && <Skeleton circle size={32} />}
          <div className="ta-skel-row-text">
            <Skeleton width={i % 2 ? '38%' : '52%'} height={14} />
            <Skeleton width={i % 2 ? '68%' : '80%'} height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** 큰 덩어리(문서 미리보기·카드 칸) 자리 */
export function SkeletonBlock({ height = 220 }) {
  return (
    <div className="ta-skel-block" aria-hidden="true">
      <Skeleton width="100%" height={height} radius={14} />
    </div>
  );
}
