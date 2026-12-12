// 생활·안전 AI 문항의 닫힌 허용 그림 태그 68종 카탈로그.
// - 35종: 검증·등록된 실제 웹 삽화(public/art/*.webp)
// - 33종: 생활·안전 주제별 닫힌 SVG 장면 부품(SafetySceneIllustration.jsx, icon 값은 장면 없을 때의 대체 아이콘).
//   label 은 장면에 실제로 그려진 것(하는 행동 + 금지 표시가 붙은 물건)과 맞아야 한다.
// LLM 이 허용 목록 밖의 태그를 출력하면 1차 코드 규칙(RuleStageVerifier)이 차단하며,
// 학생 화면은 이 68개 닫힌 매핑만 결정론적으로 렌더링합니다.

export const SAFETY_TAG_CATALOG = {
  // ===== 1. 등록된 실제 웹 삽화 35종 (public/art/*.webp) =====
  bag_tangerine_2: { kind: 'art', art: 'bag_tangerine_2', label: '귤 2개 봉지', tone: 'wood' },
  bag_tangerine_3: { kind: 'art', art: 'bag_tangerine_3', label: '귤 3개 봉지', tone: 'wood' },
  bag_tangerine_4: { kind: 'art', art: 'bag_tangerine_4', label: '귤 4개 봉지', tone: 'wood' },
  bag_tangerine_5: { kind: 'art', art: 'bag_tangerine_5', label: '귤 5개 봉지', tone: 'wood' },
  ball: { kind: 'art', art: 'ball', label: '공과 운동장 놀이', tone: 'water' },
  box_long: { kind: 'art', art: 'box_long', label: '긴 상자', tone: 'wood' },
  box_long3: { kind: 'art', art: 'box_long3', label: '세 칸 상자', tone: 'wood' },
  box_square: { kind: 'art', art: 'box_square', label: '정사각형 상자', tone: 'wood' },
  box_wide: { kind: 'art', art: 'box_wide', label: '넓은 상자', tone: 'wood' },
  chair: { kind: 'art', art: 'chair', label: '실내 의자와 자리', tone: 'wood' },
  counter: { kind: 'art', art: 'counter', label: '가게 계산대', tone: 'wood' },
  cupnoodle: { kind: 'art', art: 'cupnoodle', label: '뜨거운 컵라면', tone: 'wood' },
  cupnoodle_pack_3: { kind: 'art', art: 'cupnoodle_pack_3', label: '컵라면 묶음', tone: 'wood' },
  donut: { kind: 'art', art: 'donut', label: '빵집 간식 도넛', tone: 'wood' },
  egg_carton_6: { kind: 'art', art: 'egg_carton_6', label: '달걀과 주방 식재료', tone: 'wood' },
  juice: { kind: 'art', art: 'juice', label: '음료수 병과 마실 것', tone: 'water' },
  juice_pack_3: { kind: 'art', art: 'juice_pack_3', label: '음료수 3개 묶음', tone: 'water' },
  juice_pack_4: { kind: 'art', art: 'juice_pack_4', label: '음료수 4개 묶음', tone: 'water' },
  kimbap: { kind: 'art', art: 'kimbap', label: '김밥과 음식 안전', tone: 'leaf' },
  mascot_ask: { kind: 'art', art: 'mascot_ask', label: '질문하는 늘봄이', tone: 'water' },
  mascot_cheer: { kind: 'art', art: 'mascot_cheer', label: '응원하는 늘봄이', tone: 'leaf' },
  mascot_point: { kind: 'art', art: 'mascot_point', label: '안전 행동을 안내하는 늘봄이', tone: 'leaf' },
  mascot_think: { kind: 'art', art: 'mascot_think', label: '생각하는 늘봄이', tone: 'plum' },
  mascot_wave: { kind: 'art', art: 'mascot_wave', label: '인사하는 늘봄이', tone: 'leaf' },
  pencil: { kind: 'art', art: 'pencil', label: '연필과 학용품', tone: 'wood' },
  pencil_bundle_3: { kind: 'art', art: 'pencil_bundle_3', label: '연필 3자루 묶음', tone: 'wood' },
  pencil_bundle_4: { kind: 'art', art: 'pencil_bundle_4', label: '연필 4자루 묶음', tone: 'wood' },
  pencil_bundle_5: { kind: 'art', art: 'pencil_bundle_5', label: '연필 5자루 묶음', tone: 'wood' },
  scene_bakery: { kind: 'art', art: 'scene_bakery', label: '빵집 가게 안', tone: 'wood' },
  scene_fruit: { kind: 'art', art: 'scene_fruit', label: '과일 가게 안', tone: 'wood' },
  scene_stationery: { kind: 'art', art: 'scene_stationery', label: '문구점 안', tone: 'plum' },
  scene_store: { kind: 'art', art: 'scene_store', label: '편의점과 마트', tone: 'water' },
  shelf: { kind: 'art', art: 'shelf', label: '선반 정리', tone: 'wood' },
  table_wood: { kind: 'art', art: 'table_wood', label: '실내 나무 탁자', tone: 'wood' },
  tangerine: { kind: 'art', art: 'tangerine', label: '과일 귤', tone: 'wood' },

  // ===== 2. 생활·안전 주제별 닫힌 아이콘 부품 33종 =====
  safety_fire_exit: { kind: 'icon', icon: 'Footprints', label: '비상 계단 대피', tone: 'leaf' },
  safety_fire_alarm: { kind: 'icon', icon: 'Flame', label: '화재 알림과 119 신고', tone: 'wood' },
  safety_fire_towel: { kind: 'icon', icon: 'Wind', label: '젖은 수건으로 코와 입 막기', tone: 'water' },
  safety_elec_plug: { kind: 'icon', icon: 'Plug', label: '마른 손으로 플러그 잡기', tone: 'plum' },
  safety_elec_multitap: { kind: 'icon', icon: 'Zap', label: '멀티탭에 정해진 개수만 꽂기', tone: 'plum' },
  safety_gas_window: { kind: 'icon', icon: 'Wind', label: '가스 냄새 시 스위치 대신 창문 열기', tone: 'water' },
  safety_gas_valve: { kind: 'icon', icon: 'Gauge', label: '가스 중간 밸브 잠그기', tone: 'water' },
  safety_quake_desk: { kind: 'icon', icon: 'ShieldCheck', label: '지진 시 탁자 아래 머리 보호', tone: 'leaf' },
  safety_quake_park: { kind: 'icon', icon: 'Trees', label: '지진 시 넓은 운동장 대피', tone: 'leaf' },
  safety_burn_water: { kind: 'icon', icon: 'Droplets', label: '화상 시 얼음 대신 흐르는 물로 식히기', tone: 'water' },
  safety_choke_119: { kind: 'icon', icon: 'PhoneCall', label: '목에 걸리면 물 대신 119와 어른에게 도움 요청', tone: 'water' },
  safety_choke_chew: { kind: 'icon', icon: 'Utensils', label: '작게 잘라 천천히 씹어 먹기', tone: 'leaf' },
  safety_traffic_crosswalk: { kind: 'icon', icon: 'TrafficCone', label: '횡단보도 좌우 살피고 건너기', tone: 'leaf' },
  safety_traffic_sidewalk: { kind: 'icon', icon: 'Footprints', label: '인도로 걷고 휴대전화 보지 않기', tone: 'leaf' },
  safety_med_water: { kind: 'icon', icon: 'Pill', label: '어른 확인 후 음료수 말고 물과 함께 약 먹기', tone: 'water' },
  safety_chem_bottle: { kind: 'icon', icon: 'FlaskConicalOff', label: '청소 약품 만지지 않기', tone: 'plum' },
  safety_chem_vent: { kind: 'icon', icon: 'Wind', label: '청소 시 세제를 섞지 않고 창문 열기', tone: 'water' },
  safety_bleed_nose: { kind: 'icon', icon: 'HeartPulse', label: '코피 시 고개 앞으로 숙이기', tone: 'plum' },
  safety_bleed_gauze: { kind: 'icon', icon: 'Bandage', label: '깨끗한 거즈로 상처 눌러 지혈', tone: 'leaf' },
  safety_heat_shade: { kind: 'icon', icon: 'Sun', label: '폭염 시 그늘 휴식과 물 마시기', tone: 'wood' },
  safety_elev_button: { kind: 'icon', icon: 'BellRing', label: '엘리베이터 문 대신 비상호출 버튼 누르기', tone: 'water' },
  safety_escalator_rail: { kind: 'icon', icon: 'Hand', label: '에스컬레이터 손잡이 잡고 뛰지 않기', tone: 'leaf' },
  safety_flood_high: { kind: 'icon', icon: 'CloudRain', label: '호우·침수 시 높은 곳 대피', tone: 'water' },
  safety_typhoon_indoor: { kind: 'icon', icon: 'Home', label: '태풍·강풍 시 실내 머물기', tone: 'water' },
  safety_water_vest: { kind: 'icon', icon: 'LifeBuoy', label: '물놀이 구명조끼 착용', tone: 'water' },
  safety_water_throw: { kind: 'icon', icon: 'LifeBuoy', label: '물에 뜨는 물건 던져 주기', tone: 'water' },
  safety_cold_gloves: { kind: 'icon', icon: 'Snowflake', label: '빙판길 장갑 끼고 작은 보폭', tone: 'water' },
  safety_cold_warm: { kind: 'icon', icon: 'Thermometer', label: '동상 시 불 대신 미지근한 물로 녹이기', tone: 'plum' },
  safety_missing_stop: { kind: 'icon', icon: 'MapPin', label: '길 잃으면 제자리에서 도움 요청', tone: 'leaf' },
  safety_stranger_no: { kind: 'icon', icon: 'ShieldAlert', label: '낯선 사람 거절하고 안전한 곳으로', tone: 'plum' },
  safety_kitchen_microwave: { kind: 'icon', icon: 'Utensils', label: '전자레인지 전용 용기 사용', tone: 'wood' },
  safety_kitchen_handle: { kind: 'icon', icon: 'Scissors', label: '칼·가위는 손잡이 쪽 건네기', tone: 'wood' },
  life_hand_wash: { kind: 'icon', icon: 'Sparkles', label: '비누로 30초 이상 손 씻기', tone: 'leaf' },
};

export const SAFETY_TAG_COUNT = Object.keys(SAFETY_TAG_CATALOG).length;

/** 공식 근거 factId 접두사에 맞는 생활·안전 주제 정보. */
const TOPIC_BY_PREFIX = [
  ['SAFE-QUAKE', { topic: '지진 안전', icon: 'ShieldCheck', tone: 'leaf', fallbackTag: 'safety_quake_desk' }],
  ['SAFE-FIRE', { topic: '화재 안전', icon: 'Flame', tone: 'wood', fallbackTag: 'safety_fire_exit' }],
  ['SAFE-ELEC', { topic: '전기 안전', icon: 'Zap', tone: 'plum', fallbackTag: 'safety_elec_plug' }],
  ['SAFE-GAS', { topic: '가스 안전', icon: 'Wind', tone: 'water', fallbackTag: 'safety_gas_window' }],
  ['SAFE-CHOKE', { topic: '응급·음식 안전', icon: 'PhoneCall', tone: 'water', fallbackTag: 'safety_choke_119' }],
  ['SAFE-BURN', { topic: '화상 응급처치', icon: 'Droplets', tone: 'water', fallbackTag: 'safety_burn_water' }],
  ['SAFE-TRAFFIC', { topic: '교통 안전', icon: 'Footprints', tone: 'leaf', fallbackTag: 'safety_traffic_crosswalk' }],
  ['SAFE-MED', { topic: '의약품 안전', icon: 'Pill', tone: 'water', fallbackTag: 'safety_med_water' }],
  ['SAFE-CHEM', { topic: '생활화학 안전', icon: 'FlaskConicalOff', tone: 'plum', fallbackTag: 'safety_chem_bottle' }],
  ['SAFE-BLEED', { topic: '출혈 응급처치', icon: 'HeartPulse', tone: 'plum', fallbackTag: 'safety_bleed_gauze' }],
  ['SAFE-HEAT', { topic: '폭염·건강 안전', icon: 'Sun', tone: 'wood', fallbackTag: 'safety_heat_shade' }],
  ['SAFE-ELEV', { topic: '승강기 안전', icon: 'BellRing', tone: 'water', fallbackTag: 'safety_elev_button' }],
  ['SAFE-FLOOD', { topic: '호우·태풍 안전', icon: 'CloudRain', tone: 'water', fallbackTag: 'safety_flood_high' }],
  ['SAFE-WATER', { topic: '물놀이 안전', icon: 'LifeBuoy', tone: 'water', fallbackTag: 'safety_water_vest' }],
  ['SAFE-COLD', { topic: '한파·빙판 안전', icon: 'Snowflake', tone: 'water', fallbackTag: 'safety_cold_gloves' }],
  ['SAFE-STRANGER', { topic: '실종·유괴 예방', icon: 'MapPin', tone: 'leaf', fallbackTag: 'safety_missing_stop' }],
  ['SAFE-KITCHEN', { topic: '주방 안전', icon: 'Utensils', tone: 'wood', fallbackTag: 'safety_kitchen_microwave' }],
  ['LIFE-WASH', { topic: '위생·손씻기', icon: 'Sparkles', tone: 'leaf', fallbackTag: 'life_hand_wash' }],
  ['LIFE-FOOD', { topic: '음식·보관 안전', icon: 'Utensils', tone: 'leaf', fallbackTag: 'kimbap' }],
  ['LIFE-STORE', { topic: '가게 이용 예절', icon: 'Home', tone: 'water', fallbackTag: 'scene_store' }],
];

export function resolveSafetyTag(tag) {
  const key = String(tag || '').trim();
  if (key === 'scene_fruit_alt') {
    return { key, ...SAFETY_TAG_CATALOG.scene_fruit };
  }
  const entry = SAFETY_TAG_CATALOG[key];
  if (entry) {
    return { key, ...entry };
  }
  return { key: 'mascot_point', ...SAFETY_TAG_CATALOG.mascot_point };
}

/** 근거 기준 표시 문구. 교사 미리보기(showSourceCode=true)에서 기준 코드가 있을 때만 값이 있고, 그 밖에는 null. */
export function sourceCodeLabel(role, showSourceCode = false) {
  if (showSourceCode !== true) return null;
  const code = String(role ?? '').trim();
  return code ? `근거 기준 · ${code}` : null;
}

export function safetyTopicOf(factId) {
  const id = String(factId || '').toUpperCase();
  for (const [prefix, info] of TOPIC_BY_PREFIX) {
    if (id.startsWith(prefix)) return info;
  }
  return { topic: '생활·안전', icon: 'ShieldCheck', tone: 'leaf' };
}

/**
 * 생활·안전 문항에서 쓰면 안 되는 수학 소품 태그(빈 나무 식탁·의자·귤·상자·개수 묶음).
 * 안전 문항(factId 가 SAFE-/LIFE-)에 이 태그가 오면 주제별 안전 장면으로 바꿔 그린다(영구 봉쇄).
 */
export const BLOCKED_MATH_PROPS_IN_SAFETY = Object.freeze([
  'table_wood', 'chair', 'tangerine', 'shelf',
  'box_long', 'box_long3', 'box_square', 'box_wide',
  'bag_tangerine_2', 'bag_tangerine_3', 'bag_tangerine_4', 'bag_tangerine_5',
  'pencil_bundle_3', 'pencil_bundle_4', 'pencil_bundle_5',
  'cupnoodle_pack_3', 'juice_pack_3', 'juice_pack_4',
]);
const BLOCKED_SET = new Set(BLOCKED_MATH_PROPS_IN_SAFETY);

export function isSafetyFact(factId) {
  return /^(SAFE|LIFE)-/i.test(String(factId || '').trim());
}

/** factId 를 함께 보고 태그를 고른다. 안전 문항의 수학 소품 태그는 주제별 안전 장면 태그로 바꾸고 blockedFrom 에 원래 태그를 남긴다. */
export function resolveSafetyTagForFact(tag, factId) {
  const key = String(tag || '').trim();
  if (isSafetyFact(factId) && BLOCKED_SET.has(key)) {
    const fallback = safetyTopicOf(factId).fallbackTag || 'mascot_point';
    return { ...resolveSafetyTag(fallback), blockedFrom: key };
  }
  return resolveSafetyTag(key);
}
