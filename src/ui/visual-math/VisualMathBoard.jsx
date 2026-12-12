import React from 'react';
import { Check, Sparkles, Volume2 } from 'lucide-react';
import PositionedSprite from './PositionedSprite.jsx';
import {
  buildSymbolicBridge,
  isNumeralAllowed,
  koreanCountPhrase,
  objectKo,
  objectSrc,
} from '../../visual-math-app/studioData.js';

const ORGANIC_ROTATIONS = [
  '-rotate-8',
  'rotate-8',
  '-rotate-4',
  'rotate-10',
  '-rotate-11',
  'rotate-5',
  '-rotate-2',
  'rotate-12',
  '-rotate-6',
  'rotate-3',
];

function depthScaleClass(pctY) {
  if (pctY == null) return 'scale-100';
  if (pctY < 56) return 'scale-[0.78]';
  if (pctY < 66) return 'scale-[0.90]';
  if (pctY < 75) return 'scale-[1.02]';
  return 'scale-[1.12]';
}

function shadowScaleClass(pctY) {
  if (pctY == null) return 'w-14';
  if (pctY < 56) return 'w-11';
  if (pctY < 66) return 'w-13';
  if (pctY < 75) return 'w-15';
  return 'w-17';
}

function objectImgClass(objId, baseClass, variantIdx = 0, pctY = null) {
  const depth = depthScaleClass(pctY);
  const rot =
    objId === 'pencil'
      ? '-rotate-35 scale-110'
      : ORGANIC_ROTATIONS[variantIdx % ORGANIC_ROTATIONS.length];
  const toneClass = objId === 'ball' ? 'saturate-80 contrast-95' : '';
  return `${baseClass} ${depth} ${rot} ${toneClass}`.trim();
}

export function spreadOnTablePolygon(objects, box) {
  if (!objects?.length || !box) return [];
  const raw = objects.map((ob) => ({
    cx: (ob.rect.x + ob.rect.w / 2) / box.w,
    cy: (ob.rect.y + ob.rect.h / 2) / box.h,
  }));

  if (raw.length === 1) {
    return [{ pctX: 50, pctY: 66 }];
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    if (p.cx < minX) minX = p.cx;
    if (p.cx > maxX) maxX = p.cx;
    if (p.cy < minY) minY = p.cy;
    if (p.cy > maxY) maxY = p.cy;
  }
  const spanX = Math.max(0.08, maxX - minX);
  const spanY = Math.max(0.08, maxY - minY);

  const pts = raw.map((p) => ({
    x: 17 + ((p.cx - minX) / spanX) * 66,
    y: 52 + ((p.cy - minY) / spanY) * 30,
  }));

  const minDx = 15.5;
  const minDy = 17.5;
  for (let pass = 0; pass < 28; pass++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[j].x - pts[i].x;
        const dy = pts[j].y - pts[i].y;
        const nx = dx / minDx;
        const ny = dy / minDy;
        const dist = Math.hypot(nx, ny);
        if (dist < 1.0) {
          const push = (1.05 - dist) * 0.5;
          const ux = dist > 1e-4 ? nx / dist : j % 2 === 0 ? 1 : -1;
          const uy = dist > 1e-4 ? ny / dist : i % 2 === 0 ? 1 : -1;
          pts[i].x -= ux * push * minDx * 0.55;
          pts[i].y -= uy * push * minDy * 0.55;
          pts[j].x += ux * push * minDx * 0.55;
          pts[j].y += uy * push * minDy * 0.55;
        }
      }
    }
    for (const p of pts) {
      p.x = Math.max(15, Math.min(85, p.x));
      p.y = Math.max(51, Math.min(84, p.y));
    }
  }

  return pts.map((p) => ({ pctX: p.x, pctY: p.y }));
}

function ObjectTile({
  objId,
  index,
  pctY = null,
  tapped = false,
  tapOrder = null,
  showNumbers = true,
  interactive = false,
  withTableShadow = false,
  onTap,
  sizeClass = 'h-16 w-16',
}) {
  const src = objectSrc(objId, index);
  const alt = `${objectKo(objId)} ${index + 1}`;
  const badgeLabel = showNumbers && tapOrder ? String(tapOrder) : '✓';

  const tappedOutlineGlow = tapped
    ? 'drop-shadow-[0_0_2px_rgba(255,255,255,0.98)] drop-shadow-[0_0_5px_rgba(22,163,74,0.85)]'
    : withTableShadow
      ? 'drop-shadow-[4px_6px_5px_rgba(66,38,16,0.26)]'
      : '';

  const spriteNode = (
    <div className="relative flex flex-col items-center justify-center">
      <img
        src={src}
        alt={alt}
        data-vm-obj={objId}
        className={`relative z-10 ${objectImgClass(objId, sizeClass, index, pctY)} ${tappedOutlineGlow} object-contain select-none transition-transform duration-150`}
        draggable={false}
      />
      {withTableShadow && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none -mt-3 translate-x-1.5 h-2.5 ${shadowScaleClass(pctY)} rounded-full bg-amber-950/50 mix-blend-multiply blur-[2px]`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none -mt-2 translate-x-2.5 h-4 ${shadowScaleClass(pctY)} scale-x-120 rounded-full bg-amber-900/26 mix-blend-multiply blur-[5px]`}
          />
        </>
      )}
    </div>
  );

  if (!interactive) {
    return <div className="relative flex items-center justify-center p-0.5">{spriteNode}</div>;
  }

  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={`${alt} 세기 표시`}
      className="group relative flex items-center justify-center bg-transparent p-1 transition-transform duration-150 hover:scale-106 active:scale-96 focus:outline-none"
    >
      {spriteNode}
      {tapped && (
        <span className="absolute -top-1 -right-1 z-20 inline-flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full border-2 border-surface bg-leaf px-1.5 text-xs font-extrabold text-on-accent shadow-md">
          <span>{badgeLabel}</span>
          <Check size={11} strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

function FrameTray({
  totalSlots = 10,
  objId,
  count,
  highlightEmpty = false,
  interactive,
  tappedOrders,
  showNumbers,
  onToggleTap,
  compact,
}) {
  const slots = Array.from({ length: totalSlots }, (_, idx) => idx < count);
  const tileSize = compact ? 'h-9 w-9' : totalSlots === 5 ? 'h-14 w-14' : 'h-12 w-12';
  const cellHeight = compact ? 'h-12' : totalSlots === 5 ? 'h-18' : 'h-16';

  return (
    <div className="w-full max-w-xl mx-auto rounded-2xl border-2 border-amber-950/25 bg-surface/94 backdrop-blur-xs p-2.5 shadow-md">
      <div className="grid grid-cols-5 gap-2">
        {slots.map((filled, idx) => {
          const order = tappedOrders?.get(`main-${idx}`) ?? null;
          return (
            <div
              key={idx}
              className={`relative flex ${cellHeight} items-center justify-center rounded-xl border transition-colors ${
                filled
                  ? 'border-line bg-elevated shadow-2xs'
                  : highlightEmpty
                    ? 'border-2 border-dashed border-action bg-action-soft/65'
                    : 'border-dashed border-line bg-sunken/70'
              }`}
            >
              <span className="absolute top-0.5 left-1.5 text-[11px] font-extrabold text-ink/70 select-none tabular-nums">
                {idx + 1}
              </span>
              {filled ? (
                <ObjectTile
                  objId={objId}
                  index={idx}
                  tapped={Boolean(order)}
                  tapOrder={order}
                  showNumbers={showNumbers}
                  interactive={interactive}
                  onTap={() => onToggleTap?.(`main-${idx}`)}
                  sizeClass={tileSize}
                />
              ) : (
                highlightEmpty && (
                  <span className="text-xs font-extrabold text-action-ink">빈칸</span>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SplitJoinScene({ scene, promptStage, interactive, tappedOrders, showNumbers, onToggleTap, compact }) {
  const tileSize = compact ? 'h-8 w-8' : 'h-11 w-11';

  if (scene.layout === 'split') {
    const whole = scene.groups.find((g) => g.role === 'whole');
    const part = scene.groups.find((g) => g.role === 'part');
    return (
      <div className="w-full max-w-xl mx-auto flex flex-col gap-2">
        <div className="rounded-2xl border border-line bg-surface/94 px-3.5 py-2 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-ink/80">전체 모음</span>
            <span className="rounded-full bg-sunken border border-line px-2.5 py-0.5 text-xs font-extrabold text-ink">
              모두 {whole?.n ?? 0}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-10">
            {Array.from({ length: whole?.n ?? 0 }, (_, idx) => {
              const key = `whole-${idx}`;
              const isRemaining = promptStage >= 2 && idx >= (part?.n ?? 0);
              return (
                <div
                  key={key}
                  className={isRemaining ? 'rounded-2xl ring-2 ring-action bg-action-soft/50 p-0.5' : ''}
                >
                  <ObjectTile
                    objId={whole.obj}
                    index={idx}
                    tapped={Boolean(tappedOrders?.get(key))}
                    tapOrder={tappedOrders?.get(key)}
                    showNumbers={showNumbers}
                    interactive={interactive}
                    onTap={() => onToggleTap?.(key)}
                    sizeClass={tileSize}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-leaf/40 bg-surface/95 px-3 py-2 shadow-2xs">
            <span className="block text-xs font-bold text-leaf-ink mb-0.5">가른 한쪽</span>
            <div className="flex flex-wrap items-center justify-center gap-1 min-h-10">
              {Array.from({ length: part?.n ?? 0 }, (_, idx) => (
                <ObjectTile
                  key={`part-${idx}`}
                  objId={part.obj}
                  index={idx}
                  interactive={false}
                  sizeClass={tileSize}
                />
              ))}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-action bg-surface/95 px-3 py-2 flex flex-col items-center justify-center">
            <span className="text-xs font-bold text-action-ink mb-0.5">나머지 한쪽</span>
            <span className="flex h-8 w-14 items-center justify-center rounded-xl bg-action-soft/60 text-lg font-extrabold text-action-ink border border-action/40">
              ?
            </span>
          </div>
        </div>
      </div>
    );
  }

  const left = scene.groups.find((g) => g.role === 'left');
  const right = scene.groups.find((g) => g.role === 'right');

  return (
    <div className="w-full max-w-xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className={`rounded-2xl border bg-surface/95 p-2.5 shadow-sm ${promptStage >= 2 ? 'border-leaf ring-2 ring-leaf/30' : 'border-line'}`}>
        <span className="block text-xs font-bold text-ink/80 mb-1">왼쪽 모음</span>
        <div className="flex flex-wrap items-center justify-center gap-1 min-h-11">
          {Array.from({ length: left?.n ?? 0 }, (_, idx) => {
            const key = `left-${idx}`;
            return (
              <ObjectTile
                key={key}
                objId={left.obj}
                index={idx}
                tapped={Boolean(tappedOrders?.get(key))}
                tapOrder={tappedOrders?.get(key)}
                showNumbers={showNumbers}
                interactive={interactive}
                onTap={() => onToggleTap?.(key)}
                sizeClass={tileSize}
              />
            );
          })}
        </div>
      </div>

      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-base font-extrabold text-leaf-ink border border-leaf/40 shadow-2xs">
        +
      </div>

      <div className={`rounded-2xl border bg-surface/95 p-2.5 shadow-sm ${promptStage >= 2 ? 'border-water ring-2 ring-water/30' : 'border-line'}`}>
        <span className="block text-xs font-bold text-ink/80 mb-1">오른쪽 모음</span>
        <div className="flex flex-wrap items-center justify-center gap-1 min-h-11">
          {Array.from({ length: right?.n ?? 0 }, (_, idx) => {
            const key = `right-${idx}`;
            return (
              <ObjectTile
                key={key}
                objId={right.obj}
                index={idx}
                tapped={Boolean(tappedOrders?.get(key))}
                tapOrder={tappedOrders?.get(key)}
                showNumbers={showNumbers}
                interactive={interactive}
                onTap={() => onToggleTap?.(key)}
                sizeClass={tileSize}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * 알약형 보기 버튼 우측의 미니 수채화 사물 묶음 (5개씩 줄 맞춰 배치해 수 감각을 직관화)
 */
/**
 * 학생 선택지 우측의 5칸×2줄(또는 5칸×1줄) 10칸 틀 미리보기:
 * 채워진 수만큼 수채화 사물을 보여 주고 나머지는 빈 칸 윤곽으로 두어 상자 안 빈 구멍을 없애고 '5+α' 묶음 구조를 직관화한다.
 */
function MiniSpriteCluster({ objId, count }) {
  const ko = objectKo(objId);
  const capped = Math.min(10, Math.max(0, count));
  return (
    <div
      aria-hidden="true"
      className="inline-grid grid-cols-5 gap-1 items-center justify-items-center rounded-2xl border border-line bg-student-tray p-1.5"
    >
      {Array.from({ length: 10 }, (_, idx) => {
        const filled = idx < capped;
        return (
          <span
            key={idx}
            className={`flex h-6.5 w-6.5 items-center justify-center rounded-md ${
              filled
                ? 'border border-line-subtle bg-student-surface shadow-2xs'
                : 'border border-dashed border-line-strong/40 bg-sunken/35'
            }`}
          >
            {filled && (
              <img
                src={objectSrc(objId, idx)}
                alt={ko}
                className="h-5 w-5 object-contain select-none"
                draggable={false}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}

function OptionContent({
  option,
  mainObj,
  level,
  allowNumerals,
  promptStage,
  compact,
  isComparePair,
  maxCompareN,
}) {
  // 숫자·수량 선택지: 72px 급 대형 숫자 + 한글 수량어와 5×2 10칸 틀 사이 최소 16px 이상 간격 확보
  if (option.kind === 'numeral' || (option.kind === 'dots' && allowNumerals && level >= 2)) {
    return (
      <div className="flex w-full items-center justify-between gap-4 sm:gap-5 pl-7 pr-0.5">
        <div className="flex items-baseline gap-2 shrink-0">
          <span
            className={`${
              compact ? 'text-[30px]' : 'text-[52px] sm:text-[64px] lg:text-[70px]'
            } font-extrabold text-ink tabular-nums tracking-tight leading-none`}
          >
            {option.n}
          </span>
          <span className="text-[14px] sm:text-[15px] font-extrabold text-ink/85 whitespace-nowrap">
            {koreanCountPhrase(option.n, mainObj)}
          </span>
        </div>
        {option.n != null && option.n <= 10 && (
          <MiniSpriteCluster objId={mainObj} count={option.n} />
        )}
      </div>
    );
  }

  if (option.kind === 'dots') {
    return (
      <div className="flex w-full items-center justify-between gap-3 pl-7 pr-1">
        <span className="text-[15px] font-extrabold text-ink whitespace-nowrap">
          {koreanCountPhrase(option.n, mainObj)}
        </span>
        <MiniSpriteCluster objId={mainObj} count={option.n} />
      </div>
    );
  }

  if (option.kind === 'object') {
    return (
      <div className="flex items-center justify-center gap-2.5 py-0.5 pl-5">
        <img
          src={objectSrc(option.obj, 0)}
          alt={objectKo(option.obj)}
          data-vm-obj={option.obj}
          className={`${objectImgClass(option.obj, compact ? 'h-13 w-13' : 'h-15 w-15')} object-contain drop-shadow-xs select-none`}
          draggable={false}
        />
        <span className="text-sm font-extrabold text-ink">{objectKo(option.obj)}</span>
      </div>
    );
  }

  const count = option.n ?? 0;
  if (count === 0) {
    return (
      <div className="flex items-center justify-center py-1 pl-5">
        <div className="flex h-11 w-28 items-center justify-center rounded-xl border-2 border-dashed border-line-strong/60 bg-student-tray">
          <span className="text-xs font-extrabold text-ink/80">비어 있음</span>
        </div>
      </div>
    );
  }

  const imgSize = compact ? 'h-7 w-7' : count <= 4 ? 'h-9 w-9' : 'h-7.5 w-7.5';

  return (
    <div className="flex items-center justify-center w-full pl-6">
      <div
        className={`grid ${
          isComparePair && promptStage >= 2 ? 'grid-cols-5' : count <= 3 ? 'grid-cols-3' : 'grid-cols-5'
        } gap-1.5 items-center justify-items-center rounded-2xl bg-student-tray px-3 py-1.5 border border-line`}
      >
        {Array.from({ length: isComparePair && promptStage >= 2 ? maxCompareN : count }, (_, idx) =>
          idx < count ? (
            <img
              key={idx}
              src={objectSrc(option.obj, idx)}
              alt={`${objectKo(option.obj)} ${idx + 1}`}
              data-vm-obj={option.obj}
              className={`${objectImgClass(option.obj, imgSize, idx)} object-contain drop-shadow-2xs select-none`}
              draggable={false}
            />
          ) : (
            <span
              key={idx}
              className="h-5 w-5 rounded-lg border border-dashed border-action/60 bg-action-soft/30"
              title="비교 빈자리"
            />
          ),
        )}
      </div>
    </div>
  );
}

/**
 * 교사 스튜디오 미리보기용 슬림 선택지 구성 바 (최소 글자 크기 13px, 칩 높이 26px)
 */
function TeacherCompactOptionsBar({ problem }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-sunken/55 px-3.5 py-2">
      <span className="text-[13px] font-extrabold text-muted">학생 선택지 구성</span>
      <div className="flex flex-wrap items-center gap-2">
        {problem.options.map((opt, idx) => {
          const isAnswer = idx === problem.answer;
          const label =
            opt.n != null
              ? `${opt.n} (${koreanCountPhrase(opt.n, opt.obj || problem.mainObj)})`
              : objectKo(opt.obj || problem.mainObj);
          return (
            <span
              key={idx}
              className={`inline-flex h-7 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-extrabold tabular-nums ${
                isAnswer
                  ? 'border-leaf bg-leaf-soft/80 text-ink shadow-2xs'
                  : 'border-line bg-surface text-muted'
              }`}
            >
              <span className="text-xs font-bold opacity-80">보기 {idx + 1}</span>
              <span className="text-ink">{label}</span>
              {isAnswer && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-leaf px-2 py-0.5 text-[11px] font-extrabold text-on-accent">
                  <Check size={10} strokeWidth={3} />
                  정답
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function VisualMathBoard({
  problem,
  problemLayout,
  standardCode = '[4수학01-01]',
  level = 1,
  theme,
  themeMode = 'light',
  promptStage = 0,
  wrongFeedback = null,
  disabledOptions = [],
  selectedOption = null,
  solved = false,
  interactive = false,
  tappedOrders = null,
  onToggleTap,
  onSelectOption,
  onSpeak,
  compact = false,
}) {
  if (!problem) return null;

  const hasScene = problem.scene !== null;
  const mainGroup = problem.scene?.groups?.[0] ?? null;
  const layoutGroup = problemLayout?.groups?.[0] ?? null;
  const isComparePair = problem.form === 'compare';
  const maxCompareN = isComparePair ? Math.max(...problem.options.map((o) => o.n ?? 0)) : 0;
  const allowNumerals = isNumeralAllowed(standardCode);
  const showNumbers = allowNumerals && level >= 2;
  const isDark = themeMode === 'dark';
  const tableSrc = theme?.tableSrc || './art/vm-studio/stage_bakery_table.webp';
  const symbolicBridge = buildSymbolicBridge(problem, standardCode, level);

  const isTabletopScatter =
    hasScene &&
    mainGroup?.layout === 'scatter' &&
    promptStage < 2 &&
    layoutGroup?.objects?.length > 0 &&
    Boolean(problemLayout?.sceneBox);

  const tabletopPoints = isTabletopScatter
    ? spreadOnTablePolygon(layoutGroup.objects, problemLayout.sceneBox)
    : [];

  const optionColsClass =
    problem.options.length === 2
      ? 'grid-cols-2'
      : problem.options.length === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : 'grid-cols-1 sm:grid-cols-3';

  return (
    <div className={`flex flex-col w-full ${compact ? 'gap-2.5' : 'flex-1 min-h-0 gap-3'}`}>
      <div
        className={`relative w-full ${
          compact ? 'aspect-[16/7.55]' : 'flex-1 min-h-[260px] max-h-[70dvh]'
        } overflow-hidden rounded-3xl border-2 border-line bg-surface shadow-md`}
      >
        <img
          src={tableSrc}
          alt={theme?.label || '빵집 나무 식탁 무대'}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none ${
            isDark ? 'brightness-90 contrast-105 saturate-95' : ''
          }`}
          draggable={false}
        />

        <div className="absolute top-3 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2">
          <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface/95 backdrop-blur-xs px-3.5 py-1.5 shadow-sm">
            {theme && (
              <span className="inline-flex h-6 items-center rounded-lg border border-line-subtle bg-sunken px-2.5 text-xs font-extrabold text-ink">
                {theme.label}
              </span>
            )}
            <h3
              className={`${
                compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
              } font-extrabold text-ink tracking-tight leading-snug`}
            >
              {problem.text}
            </h3>
            {symbolicBridge && (
              <span className="inline-flex h-6 items-center rounded-xl border border-water/45 bg-water-soft px-2.5 text-xs font-extrabold text-ink tabular-nums">
                {symbolicBridge}
              </span>
            )}
          </div>

          {onSpeak && (
            <button
              type="button"
              onClick={() => onSpeak(problem.text)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface/95 backdrop-blur-xs px-3.5 py-2 text-[13px] font-extrabold text-ink shadow-sm hover:bg-elevated transition-colors"
            >
              <Volume2 size={15} className="text-leaf" />
              <span>문제 읽어 주기</span>
            </button>
          )}
        </div>

        {isTabletopScatter ? (
          <div className="absolute inset-0 z-10">
            {layoutGroup.objects.map((ob, idx) => {
              const key = `main-${idx}`;
              const order = tappedOrders?.get(key) ?? null;
              const pt = tabletopPoints[idx] || { pctX: 50, pctY: 68 };
              return (
                <PositionedSprite
                  key={key}
                  pctX={pt.pctX}
                  pctY={pt.pctY}
                  rect={ob.rect}
                  box={problemLayout.sceneBox}
                >
                  <ObjectTile
                    objId={ob.obj}
                    index={idx}
                    pctY={pt.pctY}
                    tapped={Boolean(order)}
                    tapOrder={order}
                    showNumbers={showNumbers}
                    interactive={interactive}
                    withTableShadow
                    onTap={() => onToggleTap?.(key)}
                    sizeClass={compact ? 'h-14 w-14 sm:h-16 sm:w-16' : 'h-16 w-16 sm:h-19 sm:w-19'}
                  />
                </PositionedSprite>
              );
            })}
          </div>
        ) : (
          hasScene && (
            <div className="absolute inset-x-4 bottom-3 top-[38%] z-10 flex flex-col justify-center">
              {mainGroup?.layout === 'scatter' && promptStage >= 2 && (
                <div className="mb-1.5 flex items-center justify-center">
                  <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-line bg-surface/95 px-3 text-xs font-extrabold text-ink shadow-xs">
                    <Sparkles size={13} className="text-leaf" />
                    흩어진 그림을 5칸씩 줄 맞춰 정리했어요
                  </span>
                </div>
              )}

              {(problem.scene.layout === 'frame5' ||
                problem.scene.layout === 'frame10' ||
                (mainGroup?.layout === 'scatter' && promptStage >= 2)) &&
                mainGroup && (
                  <FrameTray
                    totalSlots={
                      problem.scene.layout === 'frame5' ||
                      (mainGroup.layout === 'scatter' && mainGroup.n <= 5)
                        ? 5
                        : 10
                    }
                    objId={mainGroup.obj}
                    count={mainGroup.n}
                    highlightEmpty={problem.form === 'make10' && promptStage >= 2}
                    interactive={interactive}
                    tappedOrders={tappedOrders}
                    showNumbers={showNumbers}
                    onToggleTap={onToggleTap}
                    compact={compact}
                  />
                )}

              {(problem.scene.layout === 'split' || problem.scene.layout === 'pair') && (
                <SplitJoinScene
                  scene={problem.scene}
                  promptStage={promptStage}
                  interactive={interactive}
                  tappedOrders={tappedOrders}
                  showNumbers={showNumbers}
                  onToggleTap={onToggleTap}
                  compact={compact}
                />
              )}

              {!['frame5', 'frame10', 'split', 'pair', 'scatter'].includes(problem.scene.layout) &&
                mainGroup && (
                  <div className="w-full max-w-xl mx-auto rounded-2xl border-2 border-line bg-surface/94 px-4 py-2.5 shadow-md">
                    <div className="flex flex-wrap items-center justify-center gap-2.5 min-h-12">
                      {Array.from({ length: mainGroup.n }, (_, idx) => {
                        const key = `main-${idx}`;
                        const order = tappedOrders?.get(key) ?? null;
                        return (
                          <ObjectTile
                            key={key}
                            objId={mainGroup.obj}
                            index={idx}
                            tapped={Boolean(order)}
                            tapOrder={order}
                            showNumbers={showNumbers}
                            interactive={interactive}
                            onTap={() => onToggleTap?.(key)}
                            sizeClass={
                              mainGroup.layout === 'single'
                                ? compact
                                  ? 'h-14 w-14'
                                  : 'h-18 w-18'
                                : compact
                                  ? 'h-11 w-11'
                                  : 'h-13 w-13'
                            }
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>
          )
        )}
      </div>

      {promptStage > 0 && !solved && (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-student-surface px-4 py-2 shadow-sm">
          <img
            src="./art/vm-studio/avatar_minho.webp"
            alt="늘봄이 도움 안내"
            className="h-9 w-9 object-contain shrink-0"
          />
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-ink leading-relaxed">
            {wrongFeedback?.badge && (
              <span className="inline-flex h-6 items-center rounded-lg border border-action/45 bg-action-soft px-2.5 text-xs font-extrabold text-ink">
                {wrongFeedback.badge}
              </span>
            )}
            <span>
              {wrongFeedback?.message
                ? wrongFeedback.message
                : promptStage === 1
                  ? '천천히 다시 세어 볼까요? 식탁 위 그림을 손가락으로 하나씩 눌러 보세요.'
                  : promptStage === 2
                    ? '눈으로 세기 편하도록 그림을 5칸씩 줄 맞춰 정리했어요.'
                    : '알맞은 카드를 비춰 주었어요. 강조된 카드를 직접 눌러 완성해 보세요!'}
            </span>
          </div>
        </div>
      )}

      {compact ? (
        <TeacherCompactOptionsBar problem={problem} />
      ) : (
        <div className={`grid ${optionColsClass} gap-3`}>
          {problem.options.map((opt, idx) => {
            const isDisabled = disabledOptions.includes(idx);
            const isSelected = selectedOption === idx;
            const isAnswer = problem.answer === idx;
            const modelHighlight = promptStage >= 3 && isAnswer && !solved;
            const solvedHighlight = solved && isAnswer;

            return (
              <button
                key={idx}
                type="button"
                disabled={isDisabled || solved}
                onClick={() => onSelectOption?.(idx)}
                className={`group relative flex min-h-27 items-center justify-center rounded-3xl border-2 border-b-[5px] px-5 py-3 transition-all duration-150 focus:outline-none ${
                  solvedHighlight
                    ? 'border-leaf bg-leaf-soft/85 ring-3 ring-leaf/45 shadow-[0_0_24px_rgba(46,125,79,0.28)] scale-[1.03] animate-[vm-pop_260ms_cubic-bezier(0.22,1.25,0.36,1)]'
                    : modelHighlight
                      ? 'border-plum bg-student-surface ring-4 ring-plum/30 shadow-lg scale-[1.02]'
                      : isSelected
                        ? 'border-leaf bg-student-surface ring-3 ring-leaf/35 shadow-md scale-[1.03]'
                        : isDisabled
                          ? 'border-line-subtle bg-sunken/45 opacity-40 cursor-not-allowed border-b-2'
                          : 'border-line-strong/65 bg-student-surface shadow-sm hover:border-leaf hover:scale-[1.015] hover:shadow-md active:translate-y-[2px] active:border-b-2'
                }`}
              >
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border border-line-strong/60 bg-student-tray text-[13px] font-extrabold text-ink group-hover:border-leaf tabular-nums">
                  {idx + 1}
                </span>

                <OptionContent
                  option={opt}
                  mainObj={problem.mainObj}
                  level={level}
                  allowNumerals={allowNumerals}
                  promptStage={promptStage}
                  compact={false}
                  isComparePair={isComparePair}
                  maxCompareN={maxCompareN}
                />

                {solvedHighlight && (
                  <span className="absolute -top-2.5 right-3.5 inline-flex h-6 items-center gap-1 rounded-full bg-leaf px-2.5 text-xs font-extrabold text-on-accent shadow-xs">
                    <Check size={12} strokeWidth={3} />
                    정답
                  </span>
                )}
                {modelHighlight && (
                  <span className="absolute -top-2.5 right-3.5 inline-flex h-6 items-center rounded-full bg-plum px-2.5 text-xs font-extrabold text-on-accent shadow-xs">
                    여기예요
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
