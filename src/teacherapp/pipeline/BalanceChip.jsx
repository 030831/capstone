// 보기 길이·끝맺음 균형 칩. 서버 OptionBalance 와 같은 알고리즘(studioLogic.optionBalance)으로 화면에서 바로 계산하므로
// 문구 다듬기 중에도 글자를 칠 때마다 바뀝니다. 고름 = 초록, 정답만 김·끝맺음 섞임 = 귤색(빨강 없음).
import React from 'react';
import { AlignJustify, CircleCheck, Ruler } from 'lucide-react';
import { balanceView, optionBalance } from './studioLogic.js';

export default function BalanceChip({ options, answerIndex, showTip = true }) {
  const balance = optionBalance(options, answerIndex);
  const view = balanceView(balance);
  if (!view) return null;
  const Icon = view.status === 'BALANCED' ? CircleCheck : view.status === 'ENDING_MIXED' ? AlignJustify : Ruler;
  return (
    <div className="ps-balance" data-testid="balance-chip" data-status={view.status}>
      <span className={`ps-balance-chip is-${view.tone}`}>
        <Icon size={15} aria-hidden="true" />
        <span>{view.lines.join(' · ')}</span>
      </span>
      <span className="ps-balance-detail ta-num">{view.detail}</span>
      {showTip && view.tip && <p className="ps-balance-tip">{view.tip}</p>}
    </div>
  );
}
