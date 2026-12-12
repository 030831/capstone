// 빈 상태 카드: 늘봄 색(잎·물·종이)으로 직접 그린 그림 6종 + 제목 + 설명 + 다음 할 일 버튼.
//   <EmptyState illustration="students" title="아직 학생이 없습니다." description="…" action={<button/>} compact />
// 그림은 장식이라 aria-hidden 입니다(뜻은 제목과 설명이 전합니다). 제목은 제목 태그가 아니라 문단이라 문서의 제목 순서를 흐트러뜨리지 않습니다.
import React from 'react';
import { normalizeIllustration } from './badgeLogic.js';
import './EmptyState.css';

// 모든 그림은 160×120 칸. 바탕 얼룩(잎 옅은색) + 먹색 선 2px + 잎·물·종이 면.
function Base({ children }) {
  return (
    <>
      <ellipse cx="80" cy="104" rx="56" ry="6" className="il-shadow" />
      <path d="M22 70c0-26 22-46 58-46s58 18 58 44-24 36-58 36-58-8-58-34z" className="il-blob" />
      {children}
    </>
  );
}

const ART = {
  // 교실: 칠판과 화분
  classroom: (
    <Base>
      <rect x="28" y="28" width="84" height="56" rx="6" className="il-board" />
      <rect x="28" y="28" width="84" height="56" rx="6" className="il-line il-nofill" />
      <path d="M40 44h36M40 56h24" className="il-chalk" />
      <path d="M84 62l5 5 10-12" className="il-chalk il-chalk-accent" />
      <path d="M22 88h116" className="il-line" />
      <path d="M118 88v-9h16v9z" className="il-paper il-line" />
      <path d="M126 79v-9" className="il-line" />
      <path d="M126 74c-7-1-9-6-8-10 6 0 9 4 8 10z" className="il-leaf il-line" />
      <path d="M126 71c1-6 5-8 9-8 0 5-3 8-9 8z" className="il-leaf il-line" />
    </Base>
  ),
  // 학생: 사람 셋과 더하기
  students: (
    <Base>
      <circle cx="56" cy="52" r="11" className="il-water il-line" />
      <path d="M36 92c0-13 9-21 20-21s20 8 20 21z" className="il-water il-line" />
      <circle cx="104" cy="52" r="11" className="il-leaf il-line" />
      <path d="M84 92c0-13 9-21 20-21s20 8 20 21z" className="il-leaf il-line" />
      <circle cx="80" cy="46" r="13" className="il-paper il-line" />
      <path d="M58 94c0-16 10-25 22-25s22 9 22 25z" className="il-paper il-line" />
      <circle cx="122" cy="32" r="10" className="il-accent" />
      <path d="M122 27v10M117 32h10" className="il-plus" />
    </Base>
  ),
  // 기록: 도장이 찍히는 격자 종이
  records: (
    <Base>
      <rect x="40" y="22" width="80" height="76" rx="8" className="il-paper il-line" />
      <path d="M40 42h80M40 62h80M40 82h80M72 42v56M96 42v56" className="il-grid" />
      <path d="M52 32h28" className="il-chalk-dark" />
      <circle cx="56" cy="52" r="5" className="il-leaf il-line-thin" />
      <circle cx="84" cy="52" r="5" className="il-water il-line-thin" />
      <circle cx="56" cy="72" r="5" className="il-water il-line-thin" />
      <circle cx="108" cy="72" r="5" className="il-leaf il-line-thin" />
      <circle cx="84" cy="90" r="5" className="il-leaf il-line-thin" />
    </Base>
  ),
  // 검색: 돋보기와 목록
  search: (
    <Base>
      <rect x="36" y="30" width="70" height="60" rx="8" className="il-paper il-line" />
      <path d="M48 46h30M48 58h22M48 70h26" className="il-chalk-dark" />
      <circle cx="98" cy="68" r="17" className="il-glass il-line" />
      <path d="M90 66a9 9 0 0 1 8-8" className="il-shine" />
      <path d="M110 80l16 16" className="il-handle" />
    </Base>
  ),
  // 서버: 쌓인 상자와 빠진 선
  server: (
    <Base>
      <rect x="42" y="28" width="76" height="24" rx="6" className="il-paper il-line" />
      <rect x="42" y="58" width="76" height="24" rx="6" className="il-paper il-line" />
      <circle cx="56" cy="40" r="3.5" className="il-leaf il-line-thin" />
      <circle cx="56" cy="70" r="3.5" className="il-water il-line-thin" />
      <path d="M70 40h34M70 70h34" className="il-chalk-dark" />
      <path d="M80 82v10c0 6-8 6-8 12" className="il-line il-nofill" />
      <path d="M92 92v6" className="il-line il-nofill" />
      <rect x="86" y="98" width="12" height="7" rx="2" className="il-leaf il-line" />
    </Base>
  ),
  // 문항: 겹친 카드와 새싹
  items: (
    <Base>
      <rect x="50" y="30" width="64" height="58" rx="8" className="il-water il-line" transform="rotate(6 82 59)" />
      <rect x="44" y="26" width="64" height="58" rx="8" className="il-paper il-line" />
      <path d="M56 42h30M56 54h40M56 66h22" className="il-chalk-dark" />
      <path d="M104 84v-14" className="il-line" />
      <path d="M104 74c-9-1-12-8-10-13 8 0 12 5 10 13z" className="il-leaf il-line" />
      <path d="M104 70c1-8 6-11 12-11 0 7-4 11-12 11z" className="il-leaf il-line" />
    </Base>
  ),
};

export default function EmptyState({ illustration = 'items', title, description, action, compact = false, className = '' }) {
  const name = normalizeIllustration(illustration);
  return (
    <div className={`ui-empty${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`} data-illustration={name}>
      <svg
        className="ui-empty-art"
        viewBox="0 0 160 120"
        width={compact ? 104 : 160}
        height={compact ? 78 : 120}
        aria-hidden="true"
        focusable="false"
      >
        {ART[name]}
      </svg>
      <div className="ui-empty-text">
        {title && <p className="ui-empty-title">{title}</p>}
        {description && <p className="ui-empty-desc">{description}</p>}
      </div>
      {action && <div className="ui-empty-action">{action}</div>}
    </div>
  );
}
