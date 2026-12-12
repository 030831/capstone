// 선반 위의 묶음 카드: 장소 그림 + 짧은 제목 + 문항 수. 변형(기본·한 번 더·단)은 카드 안 칩.
import React from 'react';
import { artUrl } from '../../ui/picture/ItemPicture.jsx';
import { countText } from './activityLogic.js';

export default function ShelfCard({ card, openSetId, onOpen }) {
  const open = card.sets.some((s) => s.id === openSetId);
  const base = card.sets[0];
  const scene = card.art.startsWith('scene_');
  return (
    <li
      className={`ta-act-card${open ? ' is-open' : ''}`}
      data-testid="item-set-card"
      data-code={card.code}
    >
      <button
        type="button"
        className="ta-act-card-main"
        aria-expanded={open}
        aria-controls="ta-act-detail"
        onClick={() => onOpen(open ? openSetId : base.id, true)}
      >
        <span className={`ta-act-card-art${scene ? '' : ' is-mascot'}`}>
          <img src={artUrl(card.art)} alt="" draggable={false} />
        </span>
        <span className="ta-act-card-title">{card.title}</span>
        <span className="ta-act-card-count ta-num">{countText(base.itemCount)}</span>
      </button>
      {card.sets.length > 1 && (
        <div className="ta-act-chips" role="group" aria-label={`${card.title} 종류`}>
          {card.sets.map((s) => (
            <button
              key={s.id}
              type="button"
              className="ta-act-chip"
              data-set-code={s.code}
              aria-pressed={s.id === openSetId}
              onClick={() => onOpen(s.id, !open)}
            >
              {s.chip}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
