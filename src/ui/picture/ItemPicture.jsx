// 문항 그림(묶음 그림 여러 개를 계산대·선반·상자 위에 놓은 결정론적 코드 합성 그림).
// 학생 앱(size='lg', 묶음 누르기 가능)과 교사 앱(size='sm'|'md', 읽기 전용)이 함께 씁니다.
//
// 약속한 속성(바꾸지 않습니다):
//   pic         묶음 그림 종류: 'bag' | 'bundle' | 'box' | 'pack' | 'row' | 'tray' | 'week'
//   obj         물건: 'tangerine' | 'pencil' | 'donut' | 'can' | 'cupnoodle' | 'kimbap' | 'ball' | 'egg' | 'chair' | 'day'
//   perGroup    한 묶음의 수
//   groupCount  묶음 수
//   handle      true 면 묶음을 눌렀을 때 그 묶음까지의 합계(2, 4, 6 …)를, false 면 낱개 번호(1 2, 3 4 …)를 붙임
//   size        'sm'(교사 앱 목록) | 'md'(교사 앱 상세) | 'lg'(학생 앱 무대)
//   tapped      누른 묶음 번호를 누른 순서대로 담은 배열(예: [0, 2, 1]). 없으면 빈 배열
//   onTapGroup  (묶음 번호) => void. 없으면 누를 수 없는 그림(교사 앱)
//   label       화면 낭독기용 설명. 없으면 "귤 2개씩 6봉지"처럼 만들어 씀
import React from 'react';
import ART_SIZES from './artSizes.js';
import './ItemPicture.css';

const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';

const OBJ_KO = {
  tangerine: '귤',
  pencil: '연필',
  donut: '도넛',
  can: '음료수',
  cupnoodle: '컵라면',
  kimbap: '삼각김밥',
  ball: '공',
  egg: '달걀',
  chair: '의자',
  day: '날',
};

const OBJ_UNIT = {
  tangerine: '개',
  pencil: '자루',
  donut: '개',
  can: '개',
  cupnoodle: '개',
  kimbap: '개',
  ball: '개',
  egg: '개',
  chair: '개',
  day: '일',
};

const GROUP_KO = {
  bag: '봉지',
  bundle: '묶음',
  box: '상자',
  pack: '묶음',
  row: '줄',
  tray: '판',
  week: '주',
};

const SINGLE_ART = {
  tangerine: 'tangerine',
  pencil: 'pencil',
  donut: 'donut',
  can: 'juice',
  cupnoodle: 'cupnoodle',
  kimbap: 'kimbap',
  ball: 'ball',
  chair: 'chair',
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function artUrl(name) {
  return `${BASE}art/${name}.webp`;
}

function unitArtName(pic, obj, perGroup) {
  if (pic === 'bag' && obj === 'tangerine') {
    const key = `bag_tangerine_${perGroup}`;
    return ART_SIZES[key] ? key : null;
  }
  if (pic === 'bundle' && obj === 'pencil') {
    const key = `pencil_bundle_${perGroup}`;
    return ART_SIZES[key] ? key : null;
  }
  if (pic === 'pack') {
    const prefix = obj === 'can' ? 'juice_pack_' : 'cupnoodle_pack_';
    const key = `${prefix}${perGroup}`;
    return ART_SIZES[key] ? key : null;
  }
  if (pic === 'tray' && obj === 'egg') {
    const key = `egg_carton_${perGroup}`;
    return ART_SIZES[key] ? key : null;
  }
  return null;
}

/** 묶음 k를 눌렀을 때 보여 줄 세기 단서 글자. */
export function countingBadgeText(k, tapped, perGroup, handle) {
  const pos = (tapped || []).indexOf(k);
  if (pos < 0) return '';
  const hi = (pos + 1) * perGroup;
  const lo = pos * perGroup + 1;
  if (handle) return String(hi);
  if (perGroup <= 3) {
    return Array.from({ length: perGroup }, (_, i) => lo + i).join(' ');
  }
  return `${lo}~${hi}`;
}

export function defaultPictureLabel(pic, obj, perGroup, groupCount) {
  const name = OBJ_KO[obj] || obj || '물건';
  const unit = OBJ_UNIT[obj] || '개';
  const grp = GROUP_KO[pic] || '묶음';
  return `${name} ${perGroup}${unit}씩 ${groupCount}${grp}`;
}

function SinglePiece({ obj, style }) {
  const art = SINGLE_ART[obj];
  if (art && ART_SIZES[art]) {
    const [w, h] = ART_SIZES[art];
    return (
      <img
        className="nb-pic-piece"
        src={artUrl(art)}
        width={w}
        height={h}
        alt=""
        draggable={false}
        style={style}
      />
    );
  }
  // 달걀 등 낱개 그림이 없는 물건을 위한 깔끔한 SVG
  return (
    <svg
      className="nb-pic-piece nb-pic-egg"
      viewBox="0 0 40 50"
      aria-hidden="true"
      style={style}
    >
      <ellipse cx="20" cy="27" rx="14" ry="18" fill="#f7e6c4" stroke="#b98d52" strokeWidth="2.5" />
    </svg>
  );
}

function UnitVisual({ pic, obj, perGroup }) {
  const named = unitArtName(pic, obj, perGroup);
  if (named) {
    const [w, h] = ART_SIZES[named];
    return (
      <img
        className="nb-pic-unit-img"
        src={artUrl(named)}
        width={w}
        height={h}
        alt=""
        draggable={false}
      />
    );
  }

  if (pic === 'box') {
    const colsMap = { 1: 1, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3, 7: 3, 8: 4, 9: 3 };
    const shapeMap = {
      1: 'square',
      2: 'long',
      3: 'long3',
      4: 'square',
      5: 'square',
      6: 'wide',
      7: 'square',
      8: 'long',
      9: 'square',
    };
    const cols = colsMap[perGroup] || Math.min(3, Math.max(1, perGroup));
    const rows = perGroup === 5 || perGroup === 7 ? 3 : Math.ceil(perGroup / cols);
    const shape = shapeMap[perGroup] || 'square';
    const boxKey = `box_${shape}`;
    const hasBox = Boolean(ART_SIZES[boxKey]);
    const fivePos = [
      [1, 1],
      [3, 1],
      [2, 2],
      [1, 3],
      [3, 3],
    ];
    const sevenPos = [
      [1, 1],
      [2, 1],
      [3, 1],
      [2, 2],
      [1, 3],
      [2, 3],
      [3, 3],
    ];
    return (
      <div
        className={`nb-pic-box ${hasBox ? '' : 'is-css'}`}
        style={{
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
          aspectRatio: `${cols} / ${rows}`,
          backgroundImage: hasBox ? `url(${artUrl(boxKey)})` : undefined,
        }}
      >
        {Array.from({ length: perGroup }, (_, i) => {
          let cellStyle;
          if (perGroup === 5) {
            cellStyle = { gridColumn: fivePos[i][0], gridRow: fivePos[i][1] };
          } else if (perGroup === 7) {
            cellStyle = { gridColumn: sevenPos[i][0], gridRow: sevenPos[i][1] };
          }
          return <SinglePiece key={i} obj={obj} style={cellStyle} />;
        })}
      </div>
    );
  }

  const cols = perGroup <= 3 ? perGroup : Math.ceil(perGroup / 2);
  return (
    <div className="nb-pic-fallback" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
      {Array.from({ length: perGroup }, (_, i) => (
        <SinglePiece key={i} obj={obj} />
      ))}
    </div>
  );
}

export default function ItemPicture({
  pic = 'bag',
  obj = 'tangerine',
  perGroup = 2,
  groupCount = 2,
  handle = false,
  size = 'md',
  tapped = [],
  onTapGroup,
  label,
}) {
  const accessibleLabel = label || defaultPictureLabel(pic, obj, perGroup, groupCount);
  const interactive = typeof onTapGroup === 'function';
  const gl = GROUP_KO[pic] || '묶음';

  const renderGroup = (k, children, extraClass = '', style = {}) => {
    const badge = countingBadgeText(k, tapped, perGroup, handle);
    const isTapped = Boolean(badge);
    const aria = `${k + 1}번째 ${gl}${isTapped ? `, ${badge}` : ''}`;

    if (interactive) {
      return (
        <button
          key={k}
          type="button"
          className={`nb-pic-group is-interactive ${isTapped ? 'is-tapped' : ''} ${extraClass}`}
          data-group={k}
          aria-pressed={isTapped}
          aria-label={aria}
          style={style}
          onClick={() => onTapGroup(k)}
        >
          {children}
          {badge && (
            <span className="nb-pic-badge" aria-hidden="true">
              {badge}
            </span>
          )}
        </button>
      );
    }

    return (
      <div key={k} className={`nb-pic-group ${extraClass}`} style={style}>
        {children}
        {badge && (
          <span className="nb-pic-badge" aria-hidden="true">
            {badge}
          </span>
        )}
      </div>
    );
  };

  // 1) 달력(주) 도식
  if (pic === 'week') {
    return (
      <div
        className={`nb-pic nb-pic-${size} nb-pic-week`}
        role={interactive ? 'group' : 'img'}
        aria-label={accessibleLabel}
      >
        <div className="nb-pic-cal-head" aria-hidden="true">
          <span className="nb-pic-cal-corner" />
          {WEEKDAYS.map((d) => (
            <span key={d} className="nb-pic-cal-day">
              {d}
            </span>
          ))}
        </div>
        <div className="nb-pic-cal-body">
          {Array.from({ length: groupCount }, (_, k) =>
            renderGroup(
              k,
              <>
                <span className="nb-pic-cal-wk">{k + 1}주</span>
                {Array.from({ length: perGroup }, (_, d) => (
                  <span key={d} className="nb-pic-cal-cell" aria-hidden="true" />
                ))}
              </>,
              'nb-pic-cal-row',
            ),
          )}
        </div>
      </div>
    );
  }

  // 2) 선반 줄(row) 도식
  if (pic === 'row') {
    const compact = groupCount >= 5;
    const itemW =
      size === 'lg'
        ? compact
          ? Math.max(24, Math.min(36, Math.floor(420 / Math.max(1, perGroup))))
          : Math.max(28, Math.min(46, Math.floor(480 / Math.max(1, perGroup))))
        : size === 'sm'
          ? 18
          : 26;
    return (
      <div
        className={`nb-pic nb-pic-${size} nb-pic-rows ${compact ? 'is-compact' : ''}`}
        role={interactive ? 'group' : 'img'}
        aria-label={accessibleLabel}
      >
        {Array.from({ length: groupCount }, (_, k) => (
          <div
            key={k}
            className="nb-pic-shelf-row"
            style={{ '--shelf-url': `url(${artUrl('shelf')})` }}
          >
            {renderGroup(
              k,
              <span className="nb-pic-row-items" style={{ '--iw': `${itemW}px` }}>
                {Array.from({ length: perGroup }, (_, j) => (
                  <SinglePiece key={j} obj={obj} />
                ))}
              </span>,
              'nb-pic-row-group',
            )}
          </div>
        ))}
      </div>
    );
  }

  // 3) 묶음(봉지·다발·상자·팩·판) 도식
  const uaName = unitArtName(pic, obj, perGroup);
  const uaSize = uaName ? ART_SIZES[uaName] : null;
  const slim = Boolean(uaSize && uaSize[0] / uaSize[1] < 0.5);
  const flat = pic === 'box';

  const maxPerRow =
    size === 'sm'
      ? Math.min(groupCount, 5)
      : slim
        ? Math.min(groupCount, 9)
        : groupCount <= 6
          ? groupCount
          : Math.ceil(groupCount / 2);

  const rowCount = Math.ceil(groupCount / Math.max(1, maxPerRow));
  const perRow = Math.min(maxPerRow, groupCount);
  const stageW = size === 'lg' ? 760 : size === 'md' ? 380 : 220;
  const baseW = {
    bag: size === 'lg' ? 114 : size === 'md' ? 74 : 44,
    bundle: size === 'lg' ? 84 : size === 'md' ? 58 : 34,
    box: size === 'lg' ? 124 : size === 'md' ? 84 : 48,
    pack: size === 'lg' ? 154 : size === 'md' ? 104 : 60,
    tray: size === 'lg' ? 156 : size === 'md' ? 104 : 60,
  }[pic] || 96;
  const gap = size === 'lg' ? (perRow >= 6 ? 12 : 18) : 8;
  const maxH = size === 'lg' ? (rowCount > 1 ? 94 : 170) : size === 'md' ? (rowCount > 1 ? 74 : 112) : 64;

  let uw = Math.max(32, Math.min(baseW, Math.floor((stageW - gap * (perRow - 1)) / Math.max(1, perRow))));
  if (uaSize) {
    uw = Math.max(26, Math.min(uw, Math.round((maxH * uaSize[0]) / uaSize[1])));
  } else if (flat && rowCount > 1 && size === 'lg') {
    uw = Math.min(uw, 96);
  }

  const rows = [];
  let idx = 0;
  for (let r = 0; r < rowCount; r++) {
    const countInRow = Math.min(maxPerRow, groupCount - idx);
    const itemsInRow = [];
    for (let j = 0; j < countInRow; j++, idx++) {
      itemsInRow.push(idx);
    }
    rows.push(itemsInRow);
  }

  return (
    <div
      className={`nb-pic nb-pic-${size} ${flat ? 'nb-pic-mat' : 'nb-pic-table-stage'}`}
      role={interactive ? 'group' : 'img'}
      aria-label={accessibleLabel}
    >
      {rows.map((indices, rIdx) => (
        <div
          key={rIdx}
          className={`nb-pic-trow ${flat ? '' : 'is-counter'}`}
          style={{
            '--pic-gap': `${gap}px`,
            '--counter-url': `url(${artUrl('counter')})`,
          }}
        >
          {indices.map((k) =>
            renderGroup(k, <UnitVisual pic={pic} obj={obj} perGroup={perGroup} />, '', {
              width: `${uw}px`,
            }),
          )}
        </div>
      ))}
    </div>
  );
}
