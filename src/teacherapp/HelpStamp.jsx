// 도움 도장(DESIGN.md 3절): 문항 한 번의 결과를 도장 하나로 그린다. 모든 교사 화면과 인쇄물이 이 부품 하나를 쓴다.
//   모양(글자) = 사람의 도움: 혼(혼자 풂, 잎) · 말(말로 안내함, 물) · 시(시범을 보임, 자두) · ·(기록 없음, 회색)
//   채움       = 결과: 채움(맞힘) / 빈 테두리(아직·입력 안 함) / 빗금(종이에 다른 답을 적음)
//   오른쪽 위 점 = 화면 도움말이 열렸음(태블릿만)
// 색만으로 구분하지 않도록 글자가 항상 들어가고, 화면 낭독기에는 "가2: 맞힘, 말로 안내함, 화면 도움말 열림"처럼 읽힌다.
// 빨강·초록 신호등 조합은 쓰지 않는다. 틀림은 빗금으로만 그린다.
import React, { forwardRef } from 'react';
import { stampInfo, SUPPORT_CHOICES } from './labels.js';
import './HelpStamp.css';

const SIZE = { sm: 28, md: 36, lg: 48 };

/**
 * props
 *  - stamp: { label, status, supportLevel, hintOpened, paperWritten }
 *  - medium: 'WEB' | 'PAPER'
 *  - size: 'sm'(28px, 촘촘한 격자) | 'md'(36px, 기본) | 'lg'(48px, 수업 중 화면)
 *  - empty: 아직 손대지 않은 칸(빈 칸으로 그림. 기록 없음 "·"과 다름)
 *  - current: 지금 푸는 문항(진한 바깥 테두리)
 *  - onClick 이 있으면 <button>, 없으면 <span role="img">
 *  - name: 낭독용 이름을 바꿀 때(없으면 stampInfo 의 name)
 */
const HelpStamp = forwardRef(function HelpStamp(
  { stamp, medium = 'WEB', size = 'md', empty = false, current = false, onClick, name, className = '', ...rest },
  ref,
) {
  const info = stampInfo(stamp, medium);
  const px = SIZE[size] || SIZE.md;
  const label = name || (empty ? `${stamp?.label ? `${stamp.label}: ` : ''}아직 풀지 않음` : info.name);
  // 결과도 사람의 도움 기록도 화면 도움말도 없는 칸은 어느 화면에서나 같은 점선 칸으로 그린다(학생 목록·격자·오늘이 같게).
  // 낭독 이름은 그대로 둔다("가3: 아직 맞히지 않음, 도움 기록 없음").
  if (!empty && isUntouched(stamp)) empty = true;
  const cls = [
    'hs',
    `hs-${size}`,
    empty ? 'hs-empty' : `hs-${info.tone} hs-${info.fill}`,
    current ? 'is-current' : '',
    onClick ? 'is-button' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const body = (
    <>
      <span className="hs-face" aria-hidden="true">
        {empty ? '' : info.short}
      </span>
      {!empty && info.dot && <span className="hs-dot" aria-hidden="true" />}
    </>
  );
  const common = {
    ref,
    className: cls,
    style: { '--hs-size': `${px}px` },
    'data-stamp': empty ? 'empty' : `${info.short}-${info.fill}${info.dot ? '-dot' : ''}`,
    ...rest,
  };
  if (onClick) {
    return (
      <button type="button" {...common} aria-label={label} onClick={onClick}>
        {body}
      </button>
    );
  }
  return (
    <span {...common} role="img" aria-label={label}>
      {body}
    </span>
  );
});

export default HelpStamp;

/** 결과·사람의 도움·화면 도움말·종이 값이 하나도 없는 칸인지. */
export function isUntouched(stamp) {
  if (!stamp) return false;
  if (stamp.status === 'CORRECT' || stamp.status === 'INCORRECT') return false;
  if (stamp.supportLevel && stamp.supportLevel !== 'NOT_OBSERVED') return false;
  return !stamp.hintOpened && !stamp.paperWritten;
}

/** 도장 읽는 법(범례). 격자 위나 인쇄물 아래에 한 줄로 둔다. */
export function StampLegend({ medium = 'BOTH', className = '' }) {
  const sample = (supportLevel, status, extra = {}) => ({ supportLevel, status, ...extra });
  return (
    <div className={`hs-legend ${className}`} aria-label="도장 읽는 법">
      <span className="hs-legend-group">
        {SUPPORT_CHOICES.map((c) => (
          <span key={c.value} className="hs-legend-item">
            <HelpStamp stamp={sample(c.value, 'CORRECT')} size="sm" name={c.label} />
            {c.label}
          </span>
        ))}
        <span className="hs-legend-item">
          <HelpStamp stamp={sample('NOT_OBSERVED', 'CORRECT')} size="sm" name="기록 없음" />
          기록 없음
        </span>
      </span>
      <span className="hs-legend-group">
        <span className="hs-legend-item">
          <HelpStamp stamp={sample('VERBAL', 'CORRECT')} size="sm" name="채움: 맞힘" />
          채움 = 맞힘
        </span>
        <span className="hs-legend-item">
          <HelpStamp stamp={sample('VERBAL', 'IN_PROGRESS')} size="sm" name="빈 테두리: 아직 맞히지 않음" />
          빈 테두리 = 아직 맞히지 않음
        </span>
        <span className="hs-legend-item">
          <HelpStamp stamp={null} empty size="sm" name="점선 칸: 아직 손대지 않음" />
          점선 칸 = 아직 손대지 않음
        </span>
        {medium !== 'WEB' && (
          <span className="hs-legend-item">
            <HelpStamp stamp={sample('VERBAL', 'INCORRECT')} medium="PAPER" size="sm" name="빗금: 종이에 다른 답" />
            빗금 = 종이에 다른 답
          </span>
        )}
        {medium !== 'PAPER' && (
          <span className="hs-legend-item">
            <HelpStamp stamp={sample('VERBAL', 'CORRECT', { hintOpened: true })} size="sm" name="점: 화면 도움말 열림" />
            점 = 화면 도움말 열림
          </span>
        )}
      </span>
    </div>
  );
}
