// "이 값이 나올 수 있는 이유": 서버 규칙이 고른 설명을 보여 줍니다. 판정이 아니므로 단정하지 않습니다.
// 이유가 3개 이상이면 처음 2개만 보이고 "다른 이유 n개 더 보기"로 펼칩니다(인쇄할 때는 모두 보임).
import React, { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { reasonSentences, splitReasons } from './labels';

export default function ReasonList({ reasons }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const sentences = reasonSentences(reasons);
  const { shown, more } = splitReasons(sentences);
  return (
    <div className="tc-reasons">
      <p className="tc-reasons-title">이 값이 나올 수 있는 이유</p>
      <ul id={listId} className={open ? '' : 'tc-reasons-collapsed'}>
        {shown.map((sentence, i) => (
          <li key={i}>{sentence}</li>
        ))}
        {more.map((sentence, i) => (
          <li key={`more-${i}`} className="tc-reason-more">
            {sentence}
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <button
          type="button"
          className="btn btn-ghost tc-reasons-toggle tc-no-print"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? (
            <ChevronUp size={15} aria-hidden="true" />
          ) : (
            <ChevronDown size={15} aria-hidden="true" />
          )}
          {open ? '다른 이유 접기' : `다른 이유 ${more.length}개 더 보기`}
        </button>
      )}
    </div>
  );
}
