// 승인된 생활·안전 AI 문항용 그림 무대 부품.
// 68개 닫힌 허용 그림 태그(safetyTagCatalog.js)에 매핑된 실제 삽화 또는 다층 SVG 안전 장면을 보여 줍니다.
import React from 'react';
import {
  BellRing,
  CloudRain,
  Droplets,
  Flame,
  FlaskConicalOff,
  Footprints,
  Gauge,
  Hand,
  HeartPulse,
  Home,
  LifeBuoy,
  MapPin,
  PhoneCall,
  Pill,
  Plug,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  TrafficCone,
  Trees,
  Utensils,
  Wind,
  Zap,
} from 'lucide-react';
import { artUrl } from './ItemPicture.jsx';
import { resolveSafetyTagForFact, safetyTopicOf, sourceCodeLabel } from './safetyTagCatalog.js';
import SafetySceneIllustration, { hasSafetyScene } from './SafetySceneIllustration.jsx';
import './SafetyPicture.css';

const ICONS = {
  Bandage: HeartPulse,
  BellRing,
  CloudRain,
  Droplets,
  Flame,
  FlaskConicalOff,
  Footprints,
  Gauge,
  Hand,
  HeartPulse,
  Home,
  LifeBuoy,
  MapPin,
  PhoneCall,
  Pill,
  Plug,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  TrafficCone,
  Trees,
  Utensils,
  Wind,
  Zap,
};

// showSourceCode: 교사 미리보기에서만 true 로 넘긴다. 학생 앱(student.html)은 기본값 false.
//  - false(학생): 영문 근거 기준 코드와 장면 설명 글을 숨긴다. 장면 설명(예: "젖은 수건으로 코와 입 막기")은
//    정답 보기와 같은 말이라 글로 보이면 정답을 알려 주게 된다(DESIGN.md 8절). 대체 글도 주제만 말한다.
//  - true(교사): 근거 기준 코드와 장면 설명을 함께 보여 교사가 그림을 확인할 수 있게 한다.
export default function SafetyPicture({ imageTag, factId, role, label, showSourceCode = false }) {
  // 안전 문항에 수학 소품(빈 나무 식탁 등)이 오면 주제별 안전 장면으로 바꾼다(BLOCKED_MATH_PROPS_IN_SAFETY).
  const entry = resolveSafetyTagForFact(imageTag, factId);
  const topic = safetyTopicOf(factId);
  const TopicIcon = ICONS[topic.icon] || ShieldCheck;
  const TagIcon = entry.icon ? ICONS[entry.icon] || ShieldCheck : null;
  const sourceText = sourceCodeLabel(role, showSourceCode);
  const teacherView = showSourceCode === true;
  const altText = label || (teacherView ? `${topic.topic} 그림: ${entry.label}` : `${topic.topic} 상황 그림`);

  return (
    <div
      className={`nb-safety-stage tone-${topic.tone}`}
      role="img"
      aria-label={altText}
      data-image-tag={entry.key}
    >
      <div className="nb-safety-visual">
        {entry.kind === 'art' ? (
          <img
            className={`nb-safety-art ${entry.art.startsWith('scene_') || entry.art === 'table_wood' ? 'is-scene' : ''}`}
            src={artUrl(entry.art)}
            alt=""
            draggable={false}
          />
        ) : hasSafetyScene(entry.key) ? (
          <SafetySceneIllustration tag={entry.key} />
        ) : (
          <div className="nb-safety-icon-hero" aria-hidden="true">
            {TagIcon && <TagIcon size={76} strokeWidth={2.2} />}
          </div>
        )}
      </div>
      <div className="nb-safety-meta">
        <span className="nb-safety-chip">
          <TopicIcon size={22} strokeWidth={2.4} aria-hidden="true" />
          <span>{topic.topic}</span>
        </span>
        {teacherView && <p className="nb-safety-caption">{entry.label}</p>}
        {sourceText && <span className="nb-safety-source">{sourceText}</span>}
      </div>
    </div>
  );
}
