// 생활·안전 아이콘 태그 33종을 글 없이도 읽히는 다층 SVG 장면으로 그리는 부품.
// - 한 장면 = 배경(방·거리·물가 …) + 주인공 인물의 행동 + 보조 단서(화살표·금지 표시) + 오른쪽 위 판정 배지.
// - 외부 그림 파일, 외부 패키지 없이 SVG 도형만 쓴다. 무대(360×205)에 그대로 들어간다. 움직임 없음.
// - 그림체: 먹색 윤곽선(3), 같은 인물 비율(키 약 128), 토큰 팔레트와 그 옅은 색, 평평한 색(그러데이션 없음).
// - 약속: "하는 행동"은 잎 초록 체크 배지, "하지 않는 행동"은 자두색 금지 원(빗금). 위험한 물건 옆에는
//   작은 자두색 금지 원을 겹쳐 둔다. 빨강 X, 피, 불에 탄 사람은 그리지 않는다. 색만이 아니라 모양(체크/빗금)으로 구분.
// - 그림 속 글자는 쓰지 않는다(119, 30 같은 꼭 필요한 숫자만 예외).
import React from 'react';

const INK = '#1d2b24';
const SKIN = '#f4c6a0';
const SKIN_D = '#e8ac84';
const HAIR = '#3d2a20';
const WHITE = '#ffffff';
const LEAF = '#2e7d4f';
const PLUM = '#7c4fa3';
const ORANGE = '#e8801a';
const YELLOW = '#f6c94a';
const WATER = '#5aa9e6';
const WATER_L = '#cfe6f7';
const WATER_D = '#2f6fb0';
const WOOD = '#c99a63';
const WOOD_D = '#a87a45';
const METAL = '#b9c2b8';
const METAL_D = '#6b7a72';
const GRAY = '#dfe5e1';
const SKY = '#e3f2fb';
const GRASS = '#c6e4b6';
const FLOOR = '#ecdcc2';
const TREE = '#4aa56f';
const TREE_D = '#3f9d63';

const TONE_WALL = {
  leaf: '#e6f2ea',
  water: '#e4eef8',
  plum: '#f0e8f6',
  wood: '#fdf0e0',
};

/* ───────── 공통 부품 ───────── */

function Bg({ kind, tone }) {
  if (kind === 'out') {
    return (
      <g>
        <rect width="360" height="205" fill={SKY} />
        <rect y="158" width="360" height="47" fill={GRASS} />
        <path d="M0 158 H360" stroke="#8fc27a" strokeWidth="4" />
      </g>
    );
  }
  return (
    <g>
      <rect width="360" height="205" fill={TONE_WALL[tone] || TONE_WALL.leaf} />
      <rect y="158" width="360" height="47" fill={FLOOR} />
      <path d="M0 158 H360" stroke="#c9b48f" strokeWidth="4" />
    </g>
  );
}

/** 먹색 윤곽 + 안쪽 색을 겹쳐 그리는 굵은 선(팔·다리·호스·손 등). */
function Tube({ d, w = 16, c = SKIN, o = INK, k }) {
  return (
    <g key={k}>
      <path d={d} stroke={o} strokeWidth={w + 6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={d} stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  );
}

function Hand({ x, y, r = 9, c = SKIN }) {
  return <circle cx={x} cy={y} r={r} fill={c} stroke={INK} strokeWidth="2.8" />;
}

/**
 * 주인공 인물. 발바닥이 (0,0), 키 약 128. 모든 장면이 같은 인물을 쓴다.
 * lh·rh: 왼손·오른손 끝 위치(몸 기준, [손x,손y] 또는 팔꿈치까지 [손x,손y,팔꿈치x,팔꿈치y]), legs: stand|walk|squat|sit, d: 상체를 내리는 정도(쭈그려 앉기).
 */
function Kid({
  x = 0,
  y = 0,
  s = 1,
  shirt = WATER_D,
  pants = '#3d4f5c',
  hair = HAIR,
  lh = [-26, -36],
  rh = [26, -36],
  legs = 'stand',
  d = 0,
  hat,
  glove,
  flip = false,
  mouth = 'smile',
  girl = false,
  look = 0,
  shadow = true,
  children,
}) {
  const hand = glove || SKIN;
  const legPaths = {
    stand: ['M-8,-34 L-9,-4', 'M8,-34 L9,-4'],
    walk: ['M-8,-34 L-20,-4', 'M8,-34 L16,-9'],
    squat: [`M-9,${-34 + d} L-25,-6`, `M9,${-34 + d} L25,-6`],
    sit: ['M-8,-30 L-36,-6', 'M8,-30 L36,-6'],
  };
  const feet = {
    stand: [[-10, -2], [10, -2]],
    walk: [[-23, -2], [19, -7]],
    squat: [[-28, -2], [28, -2]],
    sit: [],
  }[legs];
  const arm = (to, k) => (
    <g key={k}>
      <Tube d={to.length > 2 ? `M${k * 15},-70 L${to[2]},${to[3]} L${to[0]},${to[1]}` : `M${k * 15},-70 L${to[0]},${to[1]}`} w={10} c={shirt} />
      <Hand x={to[0]} y={to[1]} r={8.5} c={hand} />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      {shadow && legs !== 'sit' && <ellipse cx="0" cy="0" rx="30" ry="6" fill={INK} opacity="0.13" />}
      {legPaths[legs].map((p, i) => (
        <Tube key={i} d={p} w={9} c={pants} />
      ))}
      {feet.map(([fx, fy], i) => (
        <ellipse key={i} cx={fx} cy={fy} rx="10.5" ry="5" fill={INK} />
      ))}
      <g transform={`translate(0 ${d})`}>
        <rect x="-17" y="-80" width="34" height="52" rx="12" fill={shirt} stroke={INK} strokeWidth="3" />
        {girl && <path d="M-24,-100 C-28,-134 28,-134 24,-100 L26,-72 Q0,-66 -26,-72 Z" fill={hair} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />}
        <circle cx="-21" cy="-98" r="4.5" fill={SKIN} stroke={INK} strokeWidth="2.5" />
        <circle cx="21" cy="-98" r="4.5" fill={SKIN} stroke={INK} strokeWidth="2.5" />
        <circle cx="0" cy="-99" r="21" fill={SKIN} stroke={INK} strokeWidth="3" />
        {hat ? (
          <g>
            <path d="M-22,-111 A22 22 0 0 1 22,-111 Z" fill={hat} stroke={INK} strokeWidth="3" />
            <rect x="-24" y="-114" width="48" height="10" rx="5" fill={hat} stroke={INK} strokeWidth="3" />
            <circle cx="0" cy="-132" r="6" fill={WHITE} stroke={INK} strokeWidth="2.5" />
          </g>
        ) : (
          <path d="M-21,-102 C-21,-128 21,-128 21,-102 C12,-111 -9,-111 -21,-102 Z" fill={hair} stroke={INK} strokeWidth="2.5" />
        )}
        <circle cx={-7 + look * 2.5} cy="-98" r="2.9" fill={INK} />
        <circle cx={7 + look * 2.5} cy="-98" r="2.9" fill={INK} />
        {mouth === 'open' && <ellipse cx="0" cy="-89" rx="4.5" ry="5.5" fill={INK} />}
        {mouth === 'smile' && <path d="M-6,-90 Q0,-84 6,-90" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />}
        {mouth === 'flat' && <path d="M-5,-88 H5" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" />}
        {mouth === 'chew' && (
          <>
            <circle cx="-13" cy="-90" r="4.5" fill={SKIN_D} />
            <circle cx="13" cy="-90" r="4.5" fill={SKIN_D} />
            <path d="M-6,-89 Q0,-85 6,-89" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </>
        )}
        {arm(lh, -1)}
        {arm(rh, 1)}
        {children}
      </g>
    </g>
  );
}

function Arrow({ x1, y1, x2, y2, c = INK, w = 7 }) {
  const ang = (Math.atan2(x2 - x1, -(y2 - y1)) * 180) / Math.PI;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  return (
    <g>
      <path d={`M${x1},${y1} L${x2 - ux * 8},${y2 - uy * 8}`} stroke={WHITE} strokeWidth={w + 5} strokeLinecap="round" />
      <path d={`M${x1},${y1} L${x2 - ux * 8},${y2 - uy * 8}`} stroke={c} strokeWidth={w} strokeLinecap="round" />
      <polygon
        points="0,-12 13,10 -13,10"
        fill={c}
        stroke={WHITE}
        strokeWidth="3"
        strokeLinejoin="round"
        transform={`translate(${x2} ${y2}) rotate(${ang})`}
      />
    </g>
  );
}

/** 굽은 화살표: 곡선 d 의 끝(x,y)에 ang 도 방향(0=위, 90=오른쪽) 화살촉. */
function CurveArrow({ d, x, y, ang, c = LEAF, w = 7 }) {
  return (
    <g>
      <path d={d} stroke={WHITE} strokeWidth={w + 5} fill="none" strokeLinecap="round" />
      <path d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" />
      <polygon
        points="0,-12 13,10 -13,10"
        fill={c}
        stroke={WHITE}
        strokeWidth="3"
        strokeLinejoin="round"
        transform={`translate(${x} ${y}) rotate(${ang})`}
      />
    </g>
  );
}

/** 오른쪽 위 판정 배지: 체크(하는 행동) / 금지 원(하지 않는 행동). */
function Badge({ ok = true }) {
  return (
    <g transform="translate(324 33)">
      <circle r="24" fill={WHITE} stroke={INK} strokeWidth="3" />
      <circle r="19" fill={ok ? LEAF : PLUM} />
      {ok ? (
        <path d="M-9,1 L-2,8 L10,-8" stroke={WHITE} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <>
          <circle r="11" fill="none" stroke={WHITE} strokeWidth="4" />
          <path d="M-8,-8 L8,8" stroke={WHITE} strokeWidth="4.5" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

/** 위험한 물건(children, 원점 기준 지름 2r 안에 그림) 위에 겹치는 자두색 금지 원. */
function Forbid({ x, y, r = 30, children }) {
  const sw = Math.max(5, r * 0.22);
  const k = r * 0.68;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={WHITE} />
      {children}
      <circle r={r - sw / 2} fill="none" stroke={INK} strokeWidth={sw + 4} />
      <circle r={r - sw / 2} fill="none" stroke={PLUM} strokeWidth={sw} />
      <path d={`M${-k},${-k} L${k},${k}`} stroke={INK} strokeWidth={sw + 4} strokeLinecap="round" />
      <path d={`M${-k},${-k} L${k},${k}`} stroke={PLUM} strokeWidth={sw} strokeLinecap="round" />
    </g>
  );
}

function Wave({ x, y, n = 3, w = 20, c = INK, sw = 4 }) {
  let dd = `M${x},${y} q${w / 2},${-w * 0.7} ${w},0`;
  for (let i = 1; i < n; i += 1) dd += ` t${w},0`;
  return <path d={dd} stroke={c} strokeWidth={sw} fill="none" strokeLinecap="round" />;
}

function Drop({ x, y, s = 1, c = WATER }) {
  return (
    <path
      d="M0,-12 C8,-2 10,3 10,6 A10 10 0 0 1 -10,6 C-10,3 -8,-2 0,-12 Z"
      fill={c}
      stroke={INK}
      strokeWidth="2.5"
      transform={`translate(${x} ${y}) scale(${s})`}
    />
  );
}

function Window({ x, y, w, h, open = true, sky = SKY }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={sky} stroke={INK} strokeWidth="4" />
      <path d={`M${x + w / 2},${y} V${y + h} M${x},${y + h / 2} H${x + w}`} stroke={INK} strokeWidth="3" />
      <path d={`M${x + 8},${y + h - 12} q20,-22 40,0`} stroke={WHITE} strokeWidth="5" fill="none" strokeLinecap="round" />
      {open && <path d={`M${x + w},${y} l22,10 v${h - 20} l-22,10 Z`} fill="#cfe6f5" stroke={INK} strokeWidth="3" strokeLinejoin="round" />}
    </g>
  );
}

function Flame({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0,-44 C16,-26 26,-14 26,0 A26 26 0 0 1 -26,0 C-26,-12 -16,-22 -10,-32 C-6,-24 -2,-30 0,-44 Z" fill={ORANGE} stroke={INK} strokeWidth="3" />
      <path d="M0,-18 C9,-8 12,-2 12,4 A12 12 0 0 1 -12,4 C-12,-4 -6,-10 0,-18 Z" fill={YELLOW} stroke={INK} strokeWidth="2.5" />
    </g>
  );
}

function Cloud({ x, y, c = WHITE, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="3" fill={c}>
      <path d="M-34,10 A16 16 0 0 1 -26,-16 A22 22 0 0 1 12,-22 A18 18 0 0 1 36,2 A12 12 0 0 1 30,10 Z" />
    </g>
  );
}

function Phone({ x, y, s = 1, ear = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-9" y="-16" width="18" height="32" rx="5" fill={INK} />
      {!ear && <rect x="-6" y="-12" width="12" height="22" rx="2" fill={WHITE} />}
    </g>
  );
}

function Tree({ x, y, s = 1, c = TREE }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-7" y="-52" width="14" height="52" fill={WOOD_D} stroke={INK} strokeWidth="3" />
      <circle cx="0" cy="-70" r="32" fill={c} stroke={INK} strokeWidth="3.2" />
    </g>
  );
}

function Glass({ x, y, s = 1, level = true }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-13,-44 H13 L10,0 H-10 Z" fill="#eaf5fc" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      {level && <path d="M-11.5,-26 H11.5 L10,0 H-10 Z" fill={WATER} />}
      <path d="M-7,-18 H7" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

function Bottle({ x, y, s = 1, body = WATER, cap = INK, trigger = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-15" y="-46" width="30" height="46" rx="8" fill={body} stroke={INK} strokeWidth="3" />
      <rect x="-6" y="-60" width="12" height="16" fill={cap} />
      {trigger && <path d="M6,-56 h16 l5,9 h-14" fill={cap} />}
      <rect x="-9" y="-34" width="18" height="16" rx="3" fill={WHITE} stroke={INK} strokeWidth="2.2" />
    </g>
  );
}

function Floor({ y = 150, c = WOOD }) {
  return <rect x="-2" y={y} width="364" height={206 - y} fill={c} stroke={INK} strokeWidth="3.5" />;
}

/* ───────── 장면 33종 ───────── */

/** 비상 계단 대피: 엘리베이터는 금지, 계단 난간을 잡고 내려가기. */
function FireExit() {
  const steps = 'M126,92 H160 V110 H194 V128 H228 V146 H262 V164 H296 V182 H330 V205 H126 Z';
  return (
    <>
      <Bg kind="room" tone="leaf" />
      <rect x="14" y="14" width="92" height="46" rx="10" fill={LEAF} stroke={INK} strokeWidth="3" />
      <path d="M30,37 H74 M60,24 L76,37 L60,50" stroke={WHITE} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="76" width="82" height="82" rx="6" fill={GRAY} stroke={INK} strokeWidth="3.5" />
      <path d="M59,76 V158" stroke={INK} strokeWidth="3.5" />
      <path d="M44,90 l8,-9 l8,9 M64,90 l8,9 l8,-9" stroke={METAL_D} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Forbid x={59} y={122} r={34} />
      <path d={steps} fill={GRAY} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M126,92 H160 M160,110 H194 M194,128 H228 M228,146 H262" stroke={WHITE} strokeWidth="3" strokeLinecap="round" opacity="0.9" />
      <path d="M132,28 L340,122" stroke={INK} strokeWidth="12" strokeLinecap="round" />
      <path d="M132,28 L340,122" stroke={ORANGE} strokeWidth="7" strokeLinecap="round" />
      <path d="M150,36 V92 M214,65 V128 M278,94 V164" stroke={INK} strokeWidth="4" />
      <Kid x={211} y={116} s={0.78} shirt={WATER_D} legs="walk" lh={[-22, -40]} rh={[28, -50]} look={0.6} />
      <Arrow x1={140} y1={128} x2={184} y2={152} c={LEAF} />
      <Badge />
    </>
  );
}

/** 화재 알림과 119 신고: 비상벨, 큰 목소리, 전화. */
function FireAlarm() {
  return (
    <>
      <Bg kind="room" tone="wood" />
      <rect x="30" y="24" width="64" height="70" rx="12" fill={ORANGE} stroke={INK} strokeWidth="3.5" />
      <path d="M50,72 A12 14 0 0 1 74,72 Z" fill={YELLOW} stroke={INK} strokeWidth="3" />
      <path d="M44,72 H80" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M62,48 V54" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <circle cx="62" cy="80" r="4.5" fill={INK} />
      <path d="M16,42 q-8,16 0,32 M108,42 q8,16 0,32 M4,34 q-14,24 0,48 M120,34 q14,24 0,48" stroke={ORANGE} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <Flame x={62} y={152} s={0.95} />
      <path d="M150,14 H262 a10 10 0 0 1 10,10 V58 a10 10 0 0 1 -10,10 H236 L222,84 L218,68 H150 a10 10 0 0 1 -10,-10 V24 a10 10 0 0 1 10,-10 Z" fill={WHITE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <text x="206" y="55" fontSize="38" fontWeight="800" fill={INK} textAnchor="middle" fontFamily="inherit">119</text>
      <Kid x={226} y={198} s={1.0} shirt={PLUM} lh={[-26, -36]} rh={[22, -104]} mouth="open" look={-0.5}>
        <Phone x={30} y={-112} s={0.95} ear />
        <Hand x={22} y={-104} r={8.5} />
      </Kid>
      <path d="M262,92 q10,8 0,18 M272,84 q16,17 0,34" stroke={WATER_D} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Badge />
    </>
  );
}

/** 젖은 수건으로 코와 입 막고 자세 낮추기: 연기는 위, 아이는 아래. */
function FireTowel() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <path d="M0,0 H360 V58 Q338,82 310,60 Q282,86 250,62 Q222,92 190,64 Q160,90 128,62 Q98,88 66,62 Q34,84 0,60 Z" fill="#c4cdc8" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <Cloud x={92} y={44} c="#a8b3ae" s={1.0} />
      <Cloud x={214} y={36} c="#a8b3ae" s={0.9} />
      <Kid x={176} y={198} s={1.0} shirt={ORANGE} legs="squat" d={30} lh={[-20, -88]} rh={[20, -88]} mouth="flat">
        <rect x="-21" y="-100" width="42" height="21" rx="8" fill={WATER} stroke={INK} strokeWidth="3" />
        <path d="M-13,-93 H13 M-13,-86 H13" stroke={WHITE} strokeWidth="2.5" strokeLinecap="round" />
        <Hand x={-20} y={-88} r={8.5} />
        <Hand x={20} y={-88} r={8.5} />
      </Kid>
      <Drop x={92} y={128} s={1.2} />
      <Drop x={110} y={150} s={0.9} />
      <Arrow x1={262} y1={96} x2={262} y2={160} c={WATER_D} />
      <Badge />
    </>
  );
}

/** 마른 손으로 플러그 몸체 잡기: 젖은 손은 금지. */
function ElecPlug() {
  return (
    <>
      <Bg kind="room" tone="plum" />
      <rect x="276" y="92" width="62" height="78" rx="12" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <rect x="292" y="108" width="10" height="18" rx="3" fill={INK} />
      <rect x="312" y="108" width="10" height="18" rx="3" fill={INK} />
      <rect x="292" y="138" width="10" height="18" rx="3" fill={INK} />
      <rect x="312" y="138" width="10" height="18" rx="3" fill={INK} />
      <path d="M226,128 C226,166 170,172 90,176" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M226,128 C226,166 170,172 90,176" stroke={METAL_D} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <rect x="226" y="108" width="44" height="40" rx="9" fill="#3b4a43" stroke={INK} strokeWidth="3" />
      <rect x="268" y="114" width="12" height="6" fill={METAL} stroke={INK} strokeWidth="2.2" />
      <rect x="268" y="136" width="12" height="6" fill={METAL} stroke={INK} strokeWidth="2.2" />
      <Kid x={162} y={198} s={1.0} shirt={LEAF} lh={[-34, -52]} rh={[62, -86]} look={0.8}>
        <rect x="-50" y="-66" width="28" height="22" rx="5" fill={WHITE} stroke={INK} strokeWidth="2.8" transform="rotate(-14 -36 -55)" />
        <path d="M-46,-60 H-26 M-46,-52 H-26" stroke={WATER_L} strokeWidth="3" strokeLinecap="round" transform="rotate(-14 -36 -55)" />
        <Hand x={-34} y={-52} r={8.5} />
        <Hand x={62} y={-86} r={8.5} />
      </Kid>
      <Forbid x={62} y={62} r={40}>
        <rect x="-11" y="-6" width="22" height="26" rx="8" fill={SKIN} stroke={INK} strokeWidth="2.8" />
        <rect x="-15" y="-18" width="7" height="16" rx="3.5" fill={SKIN} stroke={INK} strokeWidth="2.5" />
        <rect x="-7" y="-24" width="7" height="20" rx="3.5" fill={SKIN} stroke={INK} strokeWidth="2.5" />
        <rect x="1" y="-24" width="7" height="20" rx="3.5" fill={SKIN} stroke={INK} strokeWidth="2.5" />
        <rect x="9" y="-18" width="7" height="16" rx="3.5" fill={SKIN} stroke={INK} strokeWidth="2.5" />
        <Drop x={-16} y={14} s={0.7} />
        <Drop x={14} y={22} s={0.6} />
      </Forbid>
      <Badge />
    </>
  );
}

/** 멀티탭 안전 사용: 정해진 개수만 꽂기, 문어발은 금지. */
function ElecMultitap() {
  return (
    <>
      <Bg kind="room" tone="plum" />
      <path d="M104,114 C104,76 92,40 86,-4" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M104,114 C104,76 92,40 86,-4" stroke={METAL_D} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M168,114 C168,76 180,40 186,-4" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M168,114 C168,76 180,40 186,-4" stroke={METAL_D} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <rect x="90" y="108" width="28" height="30" rx="8" fill="#3b4a43" stroke={INK} strokeWidth="3" />
      <rect x="154" y="108" width="28" height="30" rx="8" fill="#3b4a43" stroke={INK} strokeWidth="3" />
      <rect x="72" y="132" width="148" height="42" rx="14" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      {[104, 136, 168, 200].map((cx) => (
        <rect key={cx} x={cx - 13} y="144" width="26" height="18" rx="5" fill="#e8ecea" stroke={INK} strokeWidth="2.4" />
      ))}
      <circle cx="82" cy="153" r="4" fill={LEAF} stroke={INK} strokeWidth="1.8" />
      <Kid x={30} y={198} s={0.94} shirt={LEAF} lh={[-24, -34]} rh={[40, -56]} look={0.9} />
      <rect x="240" y="78" width="108" height="112" rx="14" fill="#f4eefa" stroke={INK} strokeWidth="3.5" />
      <rect x="252" y="160" width="84" height="22" rx="9" fill={WHITE} stroke={INK} strokeWidth="3.2" />
      {[268, 286, 304, 322].map((px, i) => (
        <g key={px}>
          <path d={`M${px},146 C${px},124 ${px + (i % 2 ? -22 : 22)},118 ${px + (i % 2 ? -18 : 18)},98`} stroke={INK} strokeWidth="6" fill="none" strokeLinecap="round" />
          <rect x={px - 7} y="142" width="14" height="22" rx="3" fill={METAL_D} stroke={INK} strokeWidth="2.2" />
        </g>
      ))}
      <path d="M262,96 q9,-12 18,0 t18,0 t18,0 t18,0" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" transform="translate(0 -4)" />
      <Forbid x={248} y={86} r={24} />
      <Badge />
    </>
  );
}

/** 가스 냄새: 스위치·라이터 금지, 창문 열어 환기. */
function GasWindow() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <Window x={236} y={34} w={88} h={92} />
      <rect x="14" y="116" width="92" height="46" rx="8" fill="#9aa5a0" stroke={INK} strokeWidth="3.5" />
      <circle cx="42" cy="132" r="11" fill={METAL_D} stroke={INK} strokeWidth="3" />
      <circle cx="78" cy="132" r="11" fill={METAL_D} stroke={INK} strokeWidth="3" />
      <path d="M22,150 H98" stroke={INK} strokeWidth="3" />
      <Wave x={20} y={104} n={4} w={22} c="#d9a514" sw={6} />
      <Wave x={20} y={84} n={4} w={22} c="#d9a514" sw={6} />
      <Wave x={32} y={64} n={3} w={22} c="#d9a514" sw={6} />
      <rect x="118" y="50" width="22" height="34" rx="5" fill={WHITE} stroke={INK} strokeWidth="3" />
      <rect x="125" y="58" width="8" height="14" rx="2" fill={METAL_D} stroke={INK} strokeWidth="2" />
      <Forbid x={129} y={67} r={26} />
      <Kid x={196} y={198} s={1.0} shirt={LEAF} lh={[-26, -36]} rh={[38, -96]} look={0.8} />
      <Arrow x1={228} y1={146} x2={270} y2={146} c={WATER_D} />
      <Badge />
    </>
  );
}

/** 가스 중간 밸브 잠그기: 손잡이를 배관과 가로로 돌린다. */
function GasValve() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <rect x="0" y="86" width="360" height="22" fill={METAL} stroke={INK} strokeWidth="3.5" />
      <path d="M44,86 V108 M316,86 V108" stroke={INK} strokeWidth="3" />
      <rect x="26" y="108" width="14" height="30" fill={METAL} stroke={INK} strokeWidth="3" />
      <rect x="12" y="136" width="86" height="28" rx="6" fill="#9aa5a0" stroke={INK} strokeWidth="3.5" />
      <ellipse cx="38" cy="136" rx="17" ry="6" fill={METAL_D} stroke={INK} strokeWidth="3" />
      <ellipse cx="72" cy="136" rx="17" ry="6" fill={METAL_D} stroke={INK} strokeWidth="3" />
      <rect x="132" y="70" width="52" height="56" rx="10" fill={YELLOW} stroke={INK} strokeWidth="3.5" />
      <rect x="150" y="36" width="16" height="38" fill={METAL_D} stroke={INK} strokeWidth="3" />
      <rect x="150" y="12" width="16" height="64" rx="8" fill={ORANGE} stroke={INK} strokeWidth="3.5" />
      <circle cx="158" cy="98" r="9" fill={METAL} stroke={INK} strokeWidth="3" />
      <CurveArrow d="M206,28 A42 42 0 0 1 214,74" x={215} y={82} ang={175} c={LEAF} />
      <Kid x={262} y={198} s={1.0} shirt={ORANGE} lh={[-70, -76]} rh={[24, -36]} look={-0.8} />
      <Badge />
    </>
  );
}

/** 지진 실내: 탁자 아래로 들어가 머리 보호. */
function QuakeDesk() {
  return (
    <>
      <Bg kind="room" tone="leaf" />
      <path d="M30,56 l-14,12 l14,12 l-14,12 M330,66 l14,12 l-14,12 l14,12" stroke={ORANGE} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="rotate(-18 262 36)">
        <rect x="236" y="18" width="46" height="36" rx="4" fill={WHITE} stroke={INK} strokeWidth="3" />
        <path d="M244,46 l10,-12 l8,8 l6,-6 l8,10 Z" fill={LEAF} />
      </g>
      <path d="M96,24 V0" stroke={INK} strokeWidth="3" />
      <path d="M80,30 H112 L104,46 H88 Z" fill={YELLOW} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="76" y="82" width="208" height="18" rx="5" fill={WOOD} stroke={INK} strokeWidth="3.5" />
      <rect x="88" y="100" width="14" height="94" fill={WOOD_D} stroke={INK} strokeWidth="3.5" />
      <rect x="258" y="100" width="14" height="94" fill={WOOD_D} stroke={INK} strokeWidth="3.5" />
      <Kid x={180} y={194} s={0.82} shirt={ORANGE} legs="squat" d={20} lh={[-9, -126, -40, -100]} rh={[9, -126, 40, -100]} mouth="flat" shadow={false} />
      <Arrow x1={180} y1={20} x2={180} y2={68} c={LEAF} />
      <Badge />
    </>
  );
}

/** 지진 야외: 건물·담장에서 멀리 떨어져 넓은 운동장으로, 머리 보호. */
function QuakePark() {
  return (
    <>
      <Bg kind="out" tone="leaf" />
      <rect x="14" y="56" width="76" height="104" fill={GRAY} stroke={INK} strokeWidth="3.5" />
      {[0, 1].map((r) =>
        [0, 1].map((c) => (
          <rect key={`${r}${c}`} x={26 + c * 32} y={72 + r * 36} width="22" height="24" fill={SKY} stroke={INK} strokeWidth="2.5" />
        )),
      )}
      <path d="M52,56 L46,80 L58,96 L48,124" stroke={INK} strokeWidth="3" fill="none" strokeLinejoin="round" />
      <path d="M2,92 l-10,10 M98,92 l10,10 M96,126 l12,-4" stroke={ORANGE} strokeWidth="4.5" strokeLinecap="round" />
      <Tree x={320} y={160} s={0.8} />
      <Kid x={214} y={198} s={1.0} shirt={ORANGE} legs="squat" d={12} lh={[-10, -128, -42, -102]} rh={[10, -128, 42, -102]} mouth="flat" />
      <Arrow x1={112} y1={142} x2={160} y2={142} c={LEAF} />
      <path d="M126,182 H168" stroke="#8fc27a" strokeWidth="4" strokeDasharray="4 10" strokeLinecap="round" />
      <Badge />
    </>
  );
}

/** 화상: 시원한 흐르는 물로 식히기, 얼음은 금지. */
function BurnWater() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <rect x="34" y="14" width="120" height="26" rx="12" fill={METAL} stroke={INK} strokeWidth="3.5" />
      <rect x="86" y="36" width="34" height="26" rx="8" fill={METAL} stroke={INK} strokeWidth="3.5" />
      <rect x="94" y="64" width="18" height="76" fill={WATER} stroke={INK} strokeWidth="2.5" />
      <path d="M100,68 V134" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
      <path d="M50,150 H170 V190 H50 Z" fill={GRAY} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M58,160 H162 V178 H58 Z" fill={WATER} stroke={INK} strokeWidth="2.5" />
      <Wave x={64} y={170} n={4} w={24} c={WHITE} sw={3} />
      <Kid x={226} y={198} s={1.0} shirt={LEAF} lh={[-88, -66]} rh={[26, -36]} look={-0.8} />
      <Drop x={72} y={132} s={0.8} />
      <Drop x={134} y={136} s={0.8} />
      <Forbid x={300} y={126} r={38}>
        <rect x="-30" y="-28" width="40" height="40" rx="8" fill="#8fc6ec" stroke={INK} strokeWidth="3.2" transform="rotate(-12)" />
        <rect x="-8" y="-4" width="36" height="36" rx="8" fill="#bfe0f5" stroke={INK} strokeWidth="3.2" transform="rotate(12)" />
        <path d="M-22,-18 l12,-3 M2,10 l10,0" stroke={WHITE} strokeWidth="4.5" strokeLinecap="round" />
      </Forbid>
      <Badge />
    </>
  );
}

/** 목에 걸림: 119에 전화하고 어른에게 알리기, 물을 억지로 먹이지 않기. */
function Choke119() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <path d="M118,14 H246 a10 10 0 0 1 10,10 V58 a10 10 0 0 1 -10,10 H214 L200,84 L196,68 H118 a10 10 0 0 1 -10,-10 V24 a10 10 0 0 1 10,-10 Z" fill={WHITE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <text x="182" y="55" fontSize="38" fontWeight="800" fill={INK} textAnchor="middle" fontFamily="inherit">119</text>
      <Kid x={64} y={198} s={1.0} shirt={ORANGE} lh={[-26, -36]} rh={[22, -104]} mouth="open" look={0.5}>
        <Phone x={30} y={-112} s={0.95} ear />
        <Hand x={22} y={-104} r={8.5} />
      </Kid>
      <path d="M14,70 q-9,9 0,18 M4,62 q-16,17 0,34" stroke={WATER_D} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Kid x={226} y={198} s={0.96} shirt={PLUM} pants="#2b3a33" lh={[-26, -36]} rh={[4, -82]} mouth="open" girl hair="#5a3a2a" />
      <path d="M200,112 q-10,8 0,18 M192,104 q-16,17 0,34" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Forbid x={312} y={142} r={34}>
        <Glass x={0} y={22} s={1.0} />
      </Forbid>
      <Badge />
    </>
  );
}

/** 작게 잘라 천천히 씹어 먹기: 큰 덩어리는 금지. */
function ChokeChew() {
  return (
    <>
      <Bg kind="room" tone="leaf" />
      <Kid x={246} y={214} s={1.18} shirt={WATER_D} lh={[-30, -36]} rh={[30, -36]} mouth="chew" look={-0.6} shadow={false} />
      <path d="M-2,150 H362 V206 H-2 Z" fill={WOOD} stroke={INK} strokeWidth="3.5" />
      <ellipse cx="162" cy="160" rx="68" ry="17" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <ellipse cx="162" cy="159" rx="48" ry="9" fill="#f3f5f2" stroke="#c9d0cc" strokeWidth="2" />
      {[
        [130, 154, ORANGE],
        [150, 160, LEAF],
        [172, 153, WOOD],
        [192, 160, ORANGE],
        [142, 147, YELLOW],
        [182, 146, LEAF],
      ].map(([cx, cy, c], i) => (
        <rect key={i} x={cx - 8} y={cy - 7} width="16" height="14" rx="5" fill={c} stroke={INK} strokeWidth="2.5" />
      ))}
      <Forbid x={62} y={108} r={46}>
        <ellipse cx="0" cy="8" rx="34" ry="22" fill="#f6ecd8" stroke={INK} strokeWidth="3" />
        <path d="M-20,2 Q0,-6 20,2" stroke="#d9c6a0" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M-26,18 Q0,28 26,18" stroke="#d9c6a0" strokeWidth="3" fill="none" strokeLinecap="round" />
      </Forbid>
      <path d="M196,80 q-9,9 0,18 M188,72 q-15,17 0,34" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Badge />
    </>
  );
}

/** 횡단보도: 초록불에도 멈춰 좌우 확인, 손 들고 건너기. */
function TrafficCrosswalk() {
  return (
    <>
      <rect width="360" height="205" fill={SKY} />
      <rect y="124" width="360" height="26" fill="#e6dccb" />
      <rect y="150" width="360" height="55" fill="#8f9a94" />
      <path d="M0,124 H360 M0,150 H360" stroke={INK} strokeWidth="3.5" />
      {[14, 66, 118, 170, 222, 274, 326].map((x) => (
        <rect key={x} x={x} y="158" width="30" height="40" rx="3" fill={WHITE} />
      ))}
      <rect x="262" y="40" width="10" height="86" fill={METAL_D} stroke={INK} strokeWidth="3" />
      <rect x="240" y="8" width="54" height="80" rx="10" fill={INK} />
      <circle cx="267" cy="28" r="11" fill="#4b5651" />
      <circle cx="267" cy="62" r="16" fill={WHITE} />
      <circle cx="267" cy="62" r="13" fill={LEAF} />
      <circle cx="267" cy="53" r="3.5" fill={WHITE} />
      <path d="M267,57 V68 M267,60 L261,66 M267,60 L273,66 M267,68 L262,76 M267,68 L272,76" stroke={WHITE} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Kid x={130} y={140} s={0.9} shirt={ORANGE} lh={[-22, -40]} rh={[26, -122]} look={0.9} />
      <Arrow x1={76} y1={16} x2={34} y2={16} c={WATER_D} w={6} />
      <Arrow x1={184} y1={16} x2={226} y2={16} c={WATER_D} w={6} />
      <g>
        <rect x="294" y="164" width="60" height="22" rx="8" fill={YELLOW} stroke={INK} strokeWidth="3" />
        <rect x="304" y="152" width="38" height="16" rx="6" fill={YELLOW} stroke={INK} strokeWidth="3" />
        <rect x="310" y="156" width="10" height="8" fill={SKY} />
        <rect x="324" y="156" width="10" height="8" fill={SKY} />
        <circle cx="308" cy="188" r="8" fill={INK} />
        <circle cx="342" cy="188" r="8" fill={INK} />
      </g>
      <Badge />
    </>
  );
}

/** 인도로 걷기: 차도 아님, 걸으며 휴대전화 보지 않기. */
function TrafficSidewalk() {
  return (
    <>
      <rect width="360" height="205" fill={SKY} />
      <rect y="62" width="360" height="40" fill="#8f9a94" />
      <path d="M0,82 H360" stroke={WHITE} strokeWidth="4" strokeDasharray="22 16" />
      <rect y="102" width="360" height="103" fill="#e6dccb" />
      <path d="M0,102 H360" stroke={INK} strokeWidth="4" />
      <path d="M0,150 H360 M70,102 V205 M160,102 V205 M250,102 V205 M340,102 V205" stroke="#cdbfa6" strokeWidth="2.5" />
      {[84, 174, 264].map((x) => (
        <rect key={x} x={x - 5} y="106" width="10" height="26" rx="4" fill={YELLOW} stroke={INK} strokeWidth="3" />
      ))}
      <rect x="196" y="40" width="72" height="28" rx="10" fill={WATER} stroke={INK} strokeWidth="3" />
      <rect x="208" y="28" width="40" height="18" rx="7" fill={WATER} stroke={INK} strokeWidth="3" />
      <circle cx="214" cy="70" r="8" fill={INK} />
      <circle cx="250" cy="70" r="8" fill={INK} />
      <Tree x={36} y={96} s={0.7} />
      <Kid x={170} y={198} s={0.95} shirt={LEAF} legs="walk" lh={[-26, -44]} rh={[26, -40]} look={0.8} />
      <Arrow x1={226} y1={178} x2={290} y2={178} c={LEAF} />
      <Forbid x={60} y={158} r={30}>
        <rect x="-11" y="-20" width="22" height="40" rx="5" fill={INK} />
        <rect x="-8" y="-15" width="16" height="27" rx="2" fill={WHITE} />
        <circle cx="0" cy="-3" r="4" fill={WATER} />
      </Forbid>
      <Badge />
    </>
  );
}

/** 약: 어른이 확인해 준 약만, 물과 함께. 음료수는 금지. */
function MedWater() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <Kid x={84} y={186} s={0.88} shirt={ORANGE} lh={[-24, -34]} rh={[30, -62]} look={0.8}>
        <Glass x={34} y={-52} s={0.7} />
        <Hand x={30} y={-62} r={8.5} />
      </Kid>
      <Kid x={266} y={190} s={1.08} shirt={PLUM} pants="#2b3a33" lh={[-40, -64]} rh={[24, -36]} girl hair="#5a3a2a" look={-0.8}>
        <ellipse cx="-42" cy="-72" rx="9" ry="4.5" fill={WHITE} stroke={INK} strokeWidth="2.2" transform="rotate(-24 -42 -72)" />
        <path d="M-47,-70 l10,-6" stroke="#f08aa0" strokeWidth="4" strokeLinecap="round" />
      </Kid>
      <Floor y="152" />
      <Forbid x={170} y={112} r={36}>
        <rect x="-14" y="-18" width="28" height="42" rx="6" fill={ORANGE} stroke={INK} strokeWidth="3" />
        <ellipse cx="0" cy="-18" rx="14" ry="5" fill={METAL} stroke={INK} strokeWidth="2.6" />
        <rect x="-14" y="-4" width="28" height="12" fill={WHITE} stroke={INK} strokeWidth="2" />
        <path d="M2,-22 L10,-36" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      </Forbid>
      <Badge />
    </>
  );
}

/** 청소 약품은 만지지 않기: 어른에게 맡기기. */
function ChemBottle() {
  return (
    <>
      <Bg kind="room" tone="plum" />
      <g transform="translate(0 -16)">
        <rect x="18" y="78" width="300" height="14" rx="4" fill={WOOD} stroke={INK} strokeWidth="3.5" />
        <Bottle x={56} y={78} s={0.9} body={WATER} trigger />
        <rect x="104" y="30" width="46" height="48" rx="10" fill={YELLOW} stroke={INK} strokeWidth="3" />
        <path d="M150,42 q18,0 18,14 q0,12 -18,12" fill="none" stroke={INK} strokeWidth="5" />
        <rect x="112" y="46" width="30" height="20" rx="4" fill={WHITE} stroke={INK} strokeWidth="2.5" />
        <rect x="118" y="20" width="14" height="12" fill={INK} />
        <Bottle x={210} y={78} s={0.95} body="#7fc79a" />
        <Bottle x={266} y={78} s={0.9} body={ORANGE} trigger />
      </g>
      <Kid x={158} y={200} s={0.98} shirt={LEAF} lh={[-34, -92, -46, -66]} rh={[34, -92, 46, -66]} mouth="flat" look={0}>
        <Hand x={-34} y={-92} r={12} />
        <Hand x={34} y={-92} r={12} />
      </Kid>
      <Forbid x={280} y={140} r={40}>
        <Bottle x={10} y={24} s={0.85} body={WATER} trigger />
        <Hand x={-14} y={-8} r={13} />
      </Forbid>
      <Badge ok={false} />
    </>
  );
}

/** 청소할 때 창문 열어 환기: 세제를 섞지 않기. */
function ChemVent() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <Window x={238} y={40} w={84} h={92} />
      <Arrow x1={226} y1={86} x2={178} y2={86} c={WATER_D} />
      <circle cx="196" cy="54" r="8" fill={WHITE} stroke={INK} strokeWidth="2.5" />
      <circle cx="166" cy="68" r="6" fill={WHITE} stroke={INK} strokeWidth="2.5" />
      <Kid x={116} y={198} s={1.0} shirt={LEAF} lh={[-26, -36]} rh={[40, -88]} look={0.8}>
        <Bottle x={46} y={-88} s={0.55} body={WATER} trigger />
        <Hand x={40} y={-88} r={8.5} />
      </Kid>
      <path d="M170,112 q14,-4 12,8 M174,128 q16,-4 12,8" stroke={WATER_D} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M232,184 H320" stroke={WATER_D} strokeWidth="5" strokeLinecap="round" strokeDasharray="2 12" />
      <Forbid x={44} y={70} r={40}>
        <Bottle x={-14} y={22} s={0.55} body={WATER} />
        <Bottle x={14} y={22} s={0.55} body={ORANGE} />
        <path d="M-5,-6 H5 M0,-11 V-1" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      </Forbid>
      <Badge />
    </>
  );
}

/** 코피: 고개를 앞으로 숙이고 콧방울 누르기. */
function BleedNose() {
  return (
    <>
      <Bg kind="room" tone="plum" />
      <path d="M92,205 C92,156 126,134 164,134 C204,134 224,156 224,205 Z" fill={ORANGE} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <g transform="rotate(16 170 120)">
        <circle cx="170" cy="86" r="44" fill={SKIN} stroke={INK} strokeWidth="3.5" />
        <path d="M126,84 C122,34 186,24 212,58 C196,52 158,58 126,84 Z" fill={HAIR} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <circle cx="194" cy="90" r="3.6" fill={INK} />
        <path d="M184,118 q10,5 20,0" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        <path d="M208,82 q10,8 -2,16" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="172" cy="90" r="5" fill={SKIN_D} />
        <path d="M200,98 L220,104 L204,112" fill="none" stroke={INK} strokeWidth="0" />
        <rect x="204" y="94" width="22" height="26" rx="7" fill={WHITE} stroke={INK} strokeWidth="3" />
        <Hand x={224} y={114} r={10} />
      </g>
      <rect x="22" y="124" width="56" height="42" rx="9" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <path d="M36,124 q9,-16 18,0 M52,124 q10,-14 18,0" stroke={INK} strokeWidth="3" fill="none" />
      <CurveArrow d="M246,26 A64 64 0 0 1 270,92" x={272} y={100} ang={168} c={LEAF} />
      <Badge />
    </>
  );
}

/** 상처 지혈: 깨끗한 거즈로 꾹 누르고 어른에게 알리기. */
function BleedGauze() {
  return (
    <>
      <Bg kind="room" tone="leaf" />
      <Kid x={86} y={200} s={0.96} shirt={ORANGE} lh={[-24, -34]} rh={[78, -64]} mouth="open" look={0.8} />
      <Kid x={268} y={200} s={1.08} shirt={PLUM} pants="#2b3a33" lh={[-80, -64]} rh={[24, -36]} girl hair="#5a3a2a" look={-0.8} />
      <rect x="152" y="118" width="44" height="40" rx="6" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <path d="M174,124 V152 M158,138 H190" stroke="#c9d0cc" strokeWidth="4" />
      <Hand x={186} y={130} r={11} />
      <Arrow x1={174} y1={30} x2={174} y2={96} c={LEAF} />
      <rect x="20" y="146" width="56" height="42" rx="9" fill={LEAF} stroke={INK} strokeWidth="3.5" />
      <path d="M48,154 V180 M35,167 H61" stroke={WHITE} strokeWidth="8" strokeLinecap="round" />
      <Badge />
    </>
  );
}

/** 폭염: 그늘에서 쉬고 물 마시기. */
function HeatShade() {
  return (
    <>
      <Bg kind="out" tone="wood" />
      <circle cx="58" cy="52" r="26" fill={YELLOW} stroke={INK} strokeWidth="3.5" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5;
        return (
          <path
            key={i}
            d={`M${58 + Math.cos(a) * 36},${52 + Math.sin(a) * 36} L${58 + Math.cos(a) * 50},${52 + Math.sin(a) * 50}`}
            stroke={ORANGE}
            strokeWidth="5"
            strokeLinecap="round"
          />
        );
      })}
      <Wave x={30} y={118} n={4} w={22} c={ORANGE} sw={4} />
      <ellipse cx="248" cy="176" rx="96" ry="16" fill="#a5cf93" />
      <rect x="296" y="86" width="22" height="90" fill={WOOD_D} stroke={INK} strokeWidth="3.5" />
      <circle cx="270" cy="62" r="46" fill={TREE_D} stroke={INK} strokeWidth="3.5" />
      <circle cx="226" cy="92" r="32" fill={TREE} stroke={INK} strokeWidth="3.5" />
      <circle cx="310" cy="84" r="34" fill={TREE} stroke={INK} strokeWidth="3.5" />
      <Kid x={236} y={188} s={1.0} shirt={ORANGE} lh={[-26, -36]} rh={[14, -94]} look={0.4}>
        <rect x="6" y="-122" width="18" height="38" rx="6" fill={WATER} stroke={INK} strokeWidth="2.8" />
        <rect x="11" y="-130" width="8" height="10" fill={INK} />
        <path d="M9,-100 H21" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
        <Hand x={14} y={-94} r={8.5} />
      </Kid>
      <rect x="170" y="150" width="124" height="14" rx="4" fill={WOOD} stroke={INK} strokeWidth="3.5" />
      <path d="M182,164 V184 M282,164 V184" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <Drop x={130} y={152} s={1.0} />
      <Badge />
    </>
  );
}

/** 엘리베이터에 갇힘: 문을 억지로 열지 말고 비상호출 버튼 누르기. */
function ElevButton() {
  return (
    <>
      <rect width="360" height="205" fill="#e8ecea" />
      <rect y="158" width="360" height="47" fill="#c9d0cc" />
      <path d="M0,158 H360" stroke={INK} strokeWidth="3.5" />
      <rect x="14" y="20" width="168" height="138" fill="#cfd6d2" stroke={INK} strokeWidth="3.5" />
      <path d="M98,20 V158" stroke={INK} strokeWidth="3.5" />
      <Forbid x={98} y={70} r={34}>
        <path d="M-10,0 H-26 M-20,-7 L-27,0 L-20,7 M10,0 H26 M20,-7 L27,0 L20,7" stroke={INK} strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-5,-12 V12 M5,-12 V12" stroke={METAL_D} strokeWidth="4" strokeLinecap="round" />
      </Forbid>
      <rect x="238" y="30" width="82" height="136" rx="14" fill="#cfd6d2" stroke={INK} strokeWidth="4" />
      {[54, 84].map((cy) => (
        <circle key={cy} cx="279" cy={cy} r="11" fill={WHITE} stroke={INK} strokeWidth="3" />
      ))}
      <circle cx="279" cy="132" r="28" fill="none" stroke={ORANGE} strokeWidth="4" strokeDasharray="3 8" strokeLinecap="round" />
      <circle cx="279" cy="132" r="20" fill={YELLOW} stroke={INK} strokeWidth="3.5" />
      <path d="M270,139 H288 M271,139 A8.5 9.5 0 0 1 287,139 M279,120 V125 M277,141 A2.5 2.5 0 0 0 281,141" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M232,106 q-9,14 0,28 M222,98 q-16,22 0,44" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Kid x={186} y={198} s={0.98} shirt={LEAF} lh={[-26, -36]} rh={[46, -64]} look={0.9} />
      <Badge />
    </>
  );
}

/** 에스컬레이터: 노란 안전선 안쪽에 서서 손잡이 꼭 잡기, 뛰지 않기. */
function EscalatorRail() {
  return (
    <>
      <rect width="360" height="205" fill="#eef1ef" />
      <polygon points="10,176 332,22 332,205 10,205" fill="#aeb8b3" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <polygon points="10,176 332,22 332,58 10,212" fill={GRAY} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M${30 + i * 26},${166 - i * 12.4} l0,34`} stroke="#8f9a94" strokeWidth="3" />
      ))}
      <path d="M10,176 L332,22" stroke={YELLOW} strokeWidth="7" />
      <path d="M22,100 L330,-6" stroke={INK} strokeWidth="14" strokeLinecap="round" />
      <path d="M22,100 L330,-6" stroke="#4a5a52" strokeWidth="8" strokeLinecap="round" />
      <path d="M62,86 V136 M142,58 V108 M222,30 V80" stroke={METAL_D} strokeWidth="4" />
      <Kid x={158} y={124} s={0.86} shirt={ORANGE} lh={[-22, -36]} rh={[26, -70]} look={0.6} />
      <Forbid x={288} y={118} r={30}>
        <circle cx="0" cy="-14" r="6" fill={INK} />
        <path d="M0,-8 L-4,8 L-14,16 M0,-6 L10,2 M-4,8 L6,14 L8,24" stroke={INK} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Forbid>
      <Badge />
    </>
  );
}

/** 호우·침수: 하천·물에서 떨어져 높은 곳으로. */
function FloodHigh() {
  return (
    <>
      <rect width="360" height="205" fill="#d3dde5" />
      <Cloud x={70} y={34} c="#9fb0bc" s={1.5} />
      <Cloud x={176} y={28} c="#b3c1cb" s={1.2} />
      {[40, 70, 100, 140, 170, 210].map((x) => (
        <path key={x} d={`M${x},62 l-6,18`} stroke={WATER_D} strokeWidth="3.5" strokeLinecap="round" />
      ))}
      <path d="M150,205 V176 L228,128 H360 V205 Z" fill={GRASS} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <rect x="28" y="104" width="62" height="58" fill={WHITE} stroke={INK} strokeWidth="3" />
      <polygon points="20,104 59,72 98,104" fill={ORANGE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M0,146 q22,-14 44,0 t44,0 t44,0 t44,0 V205 H0 Z" fill={WATER} stroke={INK} strokeWidth="3" />
      <Wave x={10} y={174} n={6} w={26} c={WHITE} sw={3} />
      <Kid x={278} y={130} s={0.8} shirt={LEAF} legs="walk" lh={[-26, -42]} rh={[34, -88]} look={0.6} />
      <Arrow x1={120} y1={186} x2={188} y2={140} c={LEAF} />
      <Badge />
    </>
  );
}

/** 태풍·강풍: 외출하지 않고 창문에서 떨어져 실내에 머물기. */
function TyphoonIndoor() {
  return (
    <>
      <Bg kind="room" tone="water" />
      <rect x="18" y="24" width="140" height="116" fill="#a9b9c4" stroke={INK} strokeWidth="4.5" />
      <path d="M88,24 V140 M18,82 H158" stroke={INK} strokeWidth="4" />
      {[36, 64, 106, 134].map((x) => (
        <path key={x} d={`M${x},36 l-8,20 M${x - 10},94 l-8,20`} stroke={WHITE} strokeWidth="3.5" strokeLinecap="round" />
      ))}
      <path d="M26,70 C50,56 70,76 96,60 C112,52 130,62 150,50" stroke={WHITE} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M26,128 C52,114 74,134 104,118" stroke={WHITE} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M12,140 H164" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <rect x="186" y="44" width="62" height="114" rx="6" fill={WOOD} stroke={INK} strokeWidth="3.5" />
      <circle cx="236" cy="104" r="5" fill={INK} />
      <Forbid x={217} y={96} r={32} />
      <Kid x={304} y={198} s={0.98} shirt={LEAF} lh={[-26, -36]} rh={[26, -36]} look={-0.6} />
      <Badge />
    </>
  );
}

/** 물놀이: 구명조끼 입고 어른이 보이는 곳에서. */
function WaterVest() {
  return (
    <>
      <rect width="360" height="205" fill={SKY} />
      <circle cx="56" cy="44" r="22" fill={YELLOW} stroke={INK} strokeWidth="3.5" />
      <path d="M0,118 H360 V205 H0 Z" fill={WATER} />
      <path d="M226,118 H360 V158 H226 Z" fill="#ecd9a8" stroke={INK} strokeWidth="3.5" />
      <Kid x={262} y={118} s={0.86} shirt={PLUM} pants="#2b3a33" lh={[-26, -36]} rh={[36, -70]} girl hair="#5a3a2a" look={-0.7} />
      <Kid x={150} y={178} s={1.0} shirt={WATER_D} lh={[-34, -74]} rh={[34, -74]}>
        <path d="M-17,-80 H-6 V-30 H-17 Z M6,-80 H17 V-30 H6 Z" fill={ORANGE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M-17,-62 H17 V-30 H-17 Z" fill={ORANGE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M-6,-80 V-62 M6,-80 V-62" stroke={INK} strokeWidth="3" />
        <rect x="-8" y="-52" width="16" height="10" rx="2" fill={YELLOW} stroke={INK} strokeWidth="2.5" />
      </Kid>
      <path d="M0,134 q22,-14 44,0 t44,0 t44,0 t44,0 t44,0 t44,0 t44,0 t44,0 V205 H0 Z" fill={WATER} stroke={INK} strokeWidth="3.5" />
      <Wave x={14} y={166} n={6} w={26} c={WHITE} sw={3.5} />
      <Wave x={190} y={186} n={5} w={26} c={WHITE} sw={3.5} />
      <Badge />
    </>
  );
}

/** 물에 빠진 사람: 뛰어들지 않고 물에 뜨는 물건 던져 주기. */
function WaterThrow() {
  return (
    <>
      <rect width="360" height="205" fill={SKY} />
      <path d="M0,118 H214 L246,152 H360 V205 H0 Z" fill={WATER} />
      <path d="M214,118 L250,152 H360 V205 H236 Z" fill="#ecd9a8" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M0,118 H214 L250,152" stroke={INK} strokeWidth="3.5" fill="none" />
      <path d="M62,134 L40,100 M98,134 L124,98" stroke={INK} strokeWidth="15" strokeLinecap="round" />
      <path d="M62,134 L40,100 M98,134 L124,98" stroke={SKIN} strokeWidth="9" strokeLinecap="round" />
      <circle cx="80" cy="124" r="19" fill={SKIN} stroke={INK} strokeWidth="3" />
      <path d="M61,120 C61,102 99,102 99,120 C90,113 70,113 61,120 Z" fill={HAIR} stroke={INK} strokeWidth="2.5" />
      <circle cx="73" cy="126" r="2.6" fill={INK} />
      <circle cx="88" cy="126" r="2.6" fill={INK} />
      <ellipse cx="80" cy="135" rx="4" ry="3" fill={INK} />
      <path d="M0,136 q18,-12 36,0 t36,0 t36,0 t36,0 t36,0 t36,0 H0 Z" fill={WATER} stroke={INK} strokeWidth="3" />
      <Wave x={10} y={172} n={5} w={30} c={WHITE} sw={3.5} />
      <Kid x={296} y={154} s={0.9} shirt={ORANGE} legs="walk" lh={[-26, -40]} rh={[-36, -100]} look={-0.8} />
      <path d="M258,80 Q214,34 168,82" stroke={INK} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray="3 9" />
      <circle cx="146" cy="98" r="26" fill="none" stroke={INK} strokeWidth="22" />
      <circle cx="146" cy="98" r="26" fill="none" stroke={ORANGE} strokeWidth="16" />
      <circle cx="146" cy="98" r="26" fill="none" stroke={WHITE} strokeWidth="16" strokeDasharray="20 20.4" />
      <Badge />
    </>
  );
}

/** 빙판길: 주머니에서 손 빼고 장갑 끼고 작은 보폭으로. */
function ColdGloves() {
  return (
    <>
      <rect width="360" height="205" fill="#e8f1f8" />
      <rect y="146" width="360" height="59" fill="#f4f8fb" />
      <path d="M0,146 H360" stroke="#b6c8d6" strokeWidth="4" />
      <ellipse cx="190" cy="184" rx="156" ry="14" fill="#cfe6f5" stroke="#8fb6d0" strokeWidth="3" />
      {[[36, 40], [86, 84], [136, 30], [250, 50], [290, 104], [56, 124], [320, 150]].map(([x, y], i) => (
        <g key={i} stroke={WATER_D} strokeWidth="3" strokeLinecap="round">
          <path d={`M${x - 7},${y} H${x + 7} M${x},${y - 7} V${y + 7} M${x - 5},${y - 5} L${x + 5},${y + 5} M${x + 5},${y - 5} L${x - 5},${y + 5}`} />
        </g>
      ))}
      <Kid x={206} y={194} s={1.0} shirt={PLUM} legs="walk" hat={ORANGE} glove={YELLOW} lh={[-42, -70]} rh={[42, -70]} look={0.8} />
      {[
        [82, 190],
        [106, 184],
        [130, 190],
      ].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="9" ry="4.5" fill="#8fb6d0" />
      ))}
      <Badge />
    </>
  );
}

/** 동상 응급처치: 따뜻한 실내에서 미지근한 물에 녹이기. 불에 직접 쬐지 않기. */
function ColdWarm() {
  return (
    <>
      <Bg kind="room" tone="plum" />
      <rect x="150" y="136" width="52" height="40" rx="6" fill={WOOD} stroke={INK} strokeWidth="3.5" />
      <Kid x={176} y={176} s={0.98} shirt={ORANGE} legs="sit" lh={[-26, -34]} rh={[26, -34]} look={0.4} />
      <path d="M96,146 H256 L242,196 H110 Z" fill={WHITE} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M102,160 H250 L242,196 H110 Z" fill={WATER} />
      <Wave x={110} y={160} n={5} w={26} c={WHITE} sw={3.5} />
      <path d="M112,132 q-8,-10 0,-20 q8,-10 0,-20" stroke="#9aa5a0" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M244,130 q-8,-10 0,-20 q8,-10 0,-20" stroke="#9aa5a0" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <rect x="290" y="30" width="28" height="112" rx="14" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <circle cx="304" cy="152" r="20" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <circle cx="304" cy="152" r="13" fill={YELLOW} stroke={INK} strokeWidth="2.5" />
      <rect x="298" y="92" width="12" height="60" fill={YELLOW} stroke={INK} strokeWidth="2.5" />
      <path d="M284,58 H292 M284,86 H292 M284,114 H292" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <Forbid x={58} y={104} r={44}>
        <Flame x={0} y={22} s={0.9} />
        <path d="M-30,24 H30" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      </Forbid>
      <Badge />
    </>
  );
}

/** 길을 잃음: 그 자리에 멈춰 서서 직원이나 어른에게 도움 요청. */
function MissingStop() {
  return (
    <>
      <Bg kind="room" tone="leaf" />
      <rect x="0" y="60" width="360" height="12" fill={WOOD} stroke={INK} strokeWidth="3" />
      {[[10, ORANGE], [44, LEAF], [78, YELLOW], [112, WATER], [146, ORANGE], [180, LEAF]].map(([bx, c]) => (
        <rect key={bx} x={bx} y="36" width="28" height="24" rx="5" fill={c} stroke={INK} strokeWidth="2.6" />
      ))}
      <rect x="0" y="112" width="360" height="12" fill={WOOD} stroke={INK} strokeWidth="3" />
      {[[20, WATER], [58, YELLOW], [96, ORANGE], [134, LEAF], [172, WATER]].map(([bx, c]) => (
        <rect key={bx} x={bx} y="86" width="30" height="26" rx="5" fill={c} stroke={INK} strokeWidth="2.6" />
      ))}
      <ellipse cx="128" cy="192" rx="52" ry="11" fill={WHITE} opacity="0.6" />
      <ellipse cx="128" cy="192" rx="52" ry="11" fill="none" stroke={LEAF} strokeWidth="5" strokeDasharray="6 8" strokeLinecap="round" />
      <Kid x={128} y={192} s={0.98} shirt={ORANGE} lh={[-26, -36]} rh={[40, -112]} mouth="open" look={0.9} shadow={false} />
      <path d="M128,6 C112,6 104,18 104,28 C104,42 128,58 128,58 C128,58 152,42 152,28 C152,18 144,6 128,6 Z" fill={PLUM} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <circle cx="128" cy="28" r="9" fill={WHITE} stroke={INK} strokeWidth="3" />
      <Kid x={292} y={198} s={1.08} shirt={WATER_D} pants="#2b3a33" lh={[-26, -36]} rh={[26, -36]} flip look={-0.9}>
        <path d="M-17,-72 H17 V-34 H-17 Z" fill={YELLOW} stroke={INK} strokeWidth="2.5" />
        <rect x="-6" y="-66" width="12" height="8" rx="2" fill={WHITE} stroke={INK} strokeWidth="2" />
      </Kid>
      <path d="M204,118 q14,-8 22,6 M206,136 q18,-6 24,10" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Badge />
    </>
  );
}

/** 낯선 사람의 유혹: 싫어요 하고 거절, 사람 많은 곳으로. */
function StrangerNo() {
  return (
    <>
      <Bg kind="out" tone="plum" />
      <rect x="16" y="92" width="72" height="66" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <polygon points="8,92 52,56 96,92" fill={ORANGE} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <rect x="40" y="120" width="24" height="38" rx="4" fill={WOOD} stroke={INK} strokeWidth="3" />
      <Kid x={170} y={198} s={1.0} shirt={ORANGE} lh={[-26, -36]} rh={[50, -88]} mouth="open" look={0.8}>
        <Hand x={50} y={-88} r={13} />
      </Kid>
      <Kid x={310} y={200} s={1.06} shirt="#5c6b62" pants="#2b3a33" hair="#2b2b2b" lh={[-26, -36]} rh={[44, -76]} flip mouth="flat" look={0.9} />
      <g transform="translate(262 120) rotate(-10)">
        <rect x="-9" y="-6" width="18" height="12" rx="6" fill="#f08aa0" stroke={INK} strokeWidth="2.6" />
        <path d="M-9,0 l-8,-6 v12 Z M9,0 l8,-6 v12 Z" fill={PLUM} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      </g>
      <Forbid x={244} y={54} r={26}>
        <g transform="rotate(-10)">
          <rect x="-11" y="-8" width="22" height="16" rx="8" fill="#f08aa0" stroke={INK} strokeWidth="2.8" />
          <path d="M-11,0 l-10,-8 v16 Z M11,0 l10,-8 v16 Z" fill={PLUM} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      </Forbid>
      <Arrow x1={128} y1={182} x2={96} y2={182} c={LEAF} />
      <Badge ok={false} />
    </>
  );
}

/** 전자레인지: 전용 그릇만, 금속·은박지는 금지. */
function KitchenMicrowave() {
  return (
    <>
      <Bg kind="room" tone="wood" />
      <Floor y="160" />
      <rect x="14" y="44" width="184" height="116" rx="14" fill={GRAY} stroke={INK} strokeWidth="4" />
      <rect x="28" y="58" width="120" height="86" rx="8" fill="#31413a" stroke={INK} strokeWidth="3.5" />
      <path d="M62,104 H116 L110,132 H68 Z" fill="#eaf5fc" stroke={WHITE} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M66,110 H112 L108,128 H70 Z" fill="#f2c25c" />
      <rect x="160" y="58" width="26" height="26" rx="5" fill="#31413a" stroke={INK} strokeWidth="3" />
      <path d="M166,71 H180" stroke={LEAF} strokeWidth="4" strokeLinecap="round" />
      {[0, 1].map((i) => (
        <circle key={i} cx={166 + i * 15} cy="104" r="6" fill={WHITE} stroke={INK} strokeWidth="2.5" />
      ))}
      <Kid x={252} y={198} s={0.92} shirt={LEAF} lh={[-34, -74]} rh={[26, -36]} look={-0.6}>
        <path d="M-52,-84 H-24 L-28,-62 H-48 Z" fill="#eaf5fc" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
        <Hand x={-34} y={-74} r={8.5} />
      </Kid>
      <Forbid x={324} y={134} r={30}>
        <ellipse cx="0" cy="8" rx="20" ry="14" fill={METAL} stroke={INK} strokeWidth="3" />
        <path d="M-14,0 H14" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
        <path d="M-22,-4 l-6,-6 M22,-4 l6,-6" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      </Forbid>
      <Badge />
    </>
  );
}

/** 칼·가위 건네기: 날은 내 쪽, 손잡이를 상대에게. */
function KitchenHandle() {
  return (
    <>
      <Bg kind="room" tone="wood" />
      <Kid x={84} y={200} s={0.96} shirt={ORANGE} lh={[-24, -34]} rh={[78, -62]} look={0.8} />
      <Kid x={274} y={200} s={1.08} shirt={PLUM} pants="#2b3a33" lh={[-70, -62]} rh={[24, -36]} girl hair="#5a3a2a" look={-0.8} />
      <g transform="translate(-68 -53.6) scale(1.4)">
      <path d="M142,134 L184,124 L184,142 Z" fill={METAL} stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M142,134 L184,142 L184,128 Z" fill="#d6dcd8" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <circle cx="198" cy="124" r="12" fill={ORANGE} stroke={INK} strokeWidth="3.2" />
      <circle cx="198" cy="144" r="12" fill={ORANGE} stroke={INK} strokeWidth="3.2" />
      <circle cx="198" cy="124" r="5.5" fill="#f6e2c8" stroke={INK} strokeWidth="2.2" />
      <circle cx="198" cy="144" r="5.5" fill="#f6e2c8" stroke={INK} strokeWidth="2.2" />
      <Hand x={162} y={134} r={10} />
      </g>
      <Arrow x1={140} y1={86} x2={212} y2={86} c={LEAF} />
      <Badge />
    </>
  );
}

/** 손 씻기: 비누로 흐르는 물에 30초 이상. */
function LifeHandWash() {
  return (
    <>
      <Bg kind="room" tone="leaf" />
      <rect x="70" y="14" width="104" height="26" rx="12" fill={METAL} stroke={INK} strokeWidth="3.5" />
      <rect x="122" y="36" width="30" height="24" rx="8" fill={METAL} stroke={INK} strokeWidth="3.5" />
      <rect x="128" y="62" width="18" height="46" fill={WATER} stroke={INK} strokeWidth="2.5" />
      <path d="M134,66 V104" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
      <rect x="40" y="148" width="134" height="57" rx="10" fill="#cfd6d2" stroke={INK} strokeWidth="3.5" />
      <rect x="56" y="156" width="102" height="20" rx="8" fill={WATER_L} stroke={INK} strokeWidth="2.6" />
      <Kid x={226} y={198} s={1.0} shirt={WATER_D} lh={[-72, -74]} rh={[-60, -90]} look={-0.8} />
      {[[126, 130, 11], [148, 122, 9], [114, 146, 8], [152, 142, 10], [134, 112, 7]].map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill={WHITE} stroke={INK} strokeWidth="2.5" />
      ))}
      <Drop x={106} y={134} s={0.7} />
      <circle cx="304" cy="118" r="38" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <path d="M304,118 V84 A34 34 0 1 1 270,118 Z" fill="#e6f2ea" />
      <text x="304" y="130" fontSize="34" fontWeight="800" textAnchor="middle" fill={INK} fontFamily="inherit">30</text>
      <path d="M304,84 V91" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <Badge />
    </>
  );
}

const SCENES = {
  safety_fire_exit: FireExit,
  safety_fire_alarm: FireAlarm,
  safety_fire_towel: FireTowel,
  safety_elec_plug: ElecPlug,
  safety_elec_multitap: ElecMultitap,
  safety_gas_window: GasWindow,
  safety_gas_valve: GasValve,
  safety_quake_desk: QuakeDesk,
  safety_quake_park: QuakePark,
  safety_burn_water: BurnWater,
  safety_choke_119: Choke119,
  safety_choke_chew: ChokeChew,
  safety_traffic_crosswalk: TrafficCrosswalk,
  safety_traffic_sidewalk: TrafficSidewalk,
  safety_med_water: MedWater,
  safety_chem_bottle: ChemBottle,
  safety_chem_vent: ChemVent,
  safety_bleed_nose: BleedNose,
  safety_bleed_gauze: BleedGauze,
  safety_heat_shade: HeatShade,
  safety_elev_button: ElevButton,
  safety_escalator_rail: EscalatorRail,
  safety_flood_high: FloodHigh,
  safety_typhoon_indoor: TyphoonIndoor,
  safety_water_vest: WaterVest,
  safety_water_throw: WaterThrow,
  safety_cold_gloves: ColdGloves,
  safety_cold_warm: ColdWarm,
  safety_missing_stop: MissingStop,
  safety_stranger_no: StrangerNo,
  safety_kitchen_microwave: KitchenMicrowave,
  safety_kitchen_handle: KitchenHandle,
  life_hand_wash: LifeHandWash,
};

/** 장면이 그려지는 안전 아이콘 태그 목록(카탈로그의 kind:'icon' 33종과 같아야 한다). */
export const SAFETY_SCENE_KEYS = Object.keys(SCENES);

export function hasSafetyScene(tag) {
  return Object.prototype.hasOwnProperty.call(SCENES, tag);
}

/** 1개 안전 태그를 360×205 SVG 장면으로 그린다. 장식이므로 읽어 주는 글은 바깥 무대가 맡는다. */
export default function SafetySceneIllustration({ tag }) {
  const Scene = SCENES[tag];
  if (!Scene) return null;
  return (
    <svg
      className="nb-safety-scene"
      viewBox="0 0 360 205"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-scene={tag}
    >
      <Scene />
    </svg>
  );
}
