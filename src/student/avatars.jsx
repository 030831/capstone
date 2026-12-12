// 학생 선택용 동물 그림 아바타(글을 읽기 어려운 학생이 자기 그림을 보고 고릅니다 — DESIGN.md 2절·5절).
import React from 'react';

const BG = {
  rabbit: '#E6F2EA',
  bear: '#FDF0E0',
  cat: '#F0E8F6',
  dog: '#E4EEF8',
  bird: '#E6F2EA',
  fish: '#E4EEF8',
  turtle: '#E6F2EA',
  squirrel: '#FDF0E0',
  penguin: '#E4EEF8',
  frog: '#E6F2EA',
  owl: '#FDF0E0',
  deer: '#F0E8F6',
};

export default function StudentAvatar({ id = 'rabbit', size = 76 }) {
  const bg = BG[id] || '#E6F2EA';

  const drawFace = () => {
    switch (id) {
      case 'bear':
        return (
          <>
            <circle cx="24" cy="24" r="10" fill="#B57B48" />
            <circle cx="56" cy="24" r="10" fill="#B57B48" />
            <circle cx="24" cy="24" r="5" fill="#E6C29C" />
            <circle cx="56" cy="24" r="5" fill="#E6C29C" />
            <circle cx="40" cy="44" r="22" fill="#C98E59" />
            <ellipse cx="40" cy="50" rx="10" ry="8" fill="#F4DFC4" />
            <circle cx="32" cy="40" r="3" fill="#1D2B24" />
            <circle cx="48" cy="40" r="3" fill="#1D2B24" />
            <ellipse cx="40" cy="47" rx="4" ry="3" fill="#1D2B24" />
            <path d="M36 53 Q40 56 44 53" stroke="#1D2B24" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </>
        );
      case 'cat':
        return (
          <>
            <polygon points="20,38 24,14 38,28" fill="#8C6AA8" />
            <polygon points="60,38 56,14 42,28" fill="#8C6AA8" />
            <circle cx="40" cy="45" r="21" fill="#A886C4" />
            <circle cx="32" cy="42" r="3" fill="#1D2B24" />
            <circle cx="48" cy="42" r="3" fill="#1D2B24" />
            <polygon points="37,48 43,48 40,51" fill="#1D2B24" />
            <path d="M22 48 H30 M22 52 H30 M50 48 H58 M50 52 H58" stroke="#1D2B24" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'dog':
        return (
          <>
            <ellipse cx="20" cy="44" rx="8" ry="15" fill="#7D5A3C" />
            <ellipse cx="60" cy="44" rx="8" ry="15" fill="#7D5A3C" />
            <circle cx="40" cy="43" r="21" fill="#D8B384" />
            <ellipse cx="40" cy="50" rx="9" ry="7" fill="#FFF7EB" />
            <circle cx="32" cy="39" r="3" fill="#1D2B24" />
            <circle cx="48" cy="39" r="3" fill="#1D2B24" />
            <ellipse cx="40" cy="47" rx="4" ry="3" fill="#1D2B24" />
            <path d="M36 53 Q40 56 44 53" stroke="#1D2B24" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </>
        );
      case 'bird':
        return (
          <>
            <circle cx="40" cy="44" r="21" fill="#4C8CC9" />
            <circle cx="40" cy="50" r="13" fill="#E4EEF8" />
            <circle cx="32" cy="39" r="3" fill="#1D2B24" />
            <circle cx="48" cy="39" r="3" fill="#1D2B24" />
            <polygon points="35,45 45,45 40,52" fill="#E8801A" />
          </>
        );
      case 'fish':
        return (
          <>
            <polygon points="56,42 70,30 70,54" fill="#2F6FB0" />
            <ellipse cx="38" cy="42" rx="22" ry="16" fill="#4C8CC9" />
            <circle cx="29" cy="39" r="3.5" fill="#FFFFFF" />
            <circle cx="28" cy="39" r="2" fill="#1D2B24" />
            <path d="M38 30 Q46 42 38 54" stroke="#E4EEF8" strokeWidth="3" fill="none" strokeLinecap="round" />
          </>
        );
      case 'turtle':
        return (
          <>
            <ellipse cx="40" cy="48" rx="22" ry="16" fill="#2E7D4F" />
            <circle cx="40" cy="31" r="12" fill="#6BB384" />
            <circle cx="35" cy="29" r="2.5" fill="#1D2B24" />
            <circle cx="45" cy="29" r="2.5" fill="#1D2B24" />
            <path d="M36 35 Q40 38 44 35" stroke="#1D2B24" strokeWidth="2" fill="none" strokeLinecap="round" />
          </>
        );
      case 'squirrel':
        return (
          <>
            <circle cx="25" cy="25" r="8" fill="#B56E38" />
            <circle cx="55" cy="25" r="8" fill="#B56E38" />
            <circle cx="40" cy="44" r="20" fill="#C98249" />
            <ellipse cx="30" cy="49" rx="7" ry="6" fill="#FCE7C8" />
            <ellipse cx="50" cy="49" rx="7" ry="6" fill="#FCE7C8" />
            <circle cx="33" cy="39" r="3" fill="#1D2B24" />
            <circle cx="47" cy="39" r="3" fill="#1D2B24" />
            <circle cx="40" cy="45" r="3" fill="#1D2B24" />
          </>
        );
      case 'penguin':
        return (
          <>
            <circle cx="40" cy="42" r="22" fill="#2C3E50" />
            <ellipse cx="32" cy="66" rx="6" ry="2.6" fill="#E8801A" />
            <ellipse cx="48" cy="66" rx="6" ry="2.6" fill="#E8801A" />
            <ellipse cx="40" cy="52" rx="13" ry="12" fill="#FFFFFF" />
            <circle cx="33.5" cy="37" r="7.5" fill="#FFFFFF" />
            <circle cx="46.5" cy="37" r="7.5" fill="#FFFFFF" />
            <circle cx="34" cy="38" r="2.8" fill="#1D2B24" />
            <circle cx="46" cy="38" r="2.8" fill="#1D2B24" />
            <polygon points="36,45 44,45 40,51" fill="#E8801A" />
          </>
        );
      case 'frog':
        return (
          <>
            <circle cx="28" cy="30" r="10" fill="#4C9A68" />
            <circle cx="52" cy="30" r="10" fill="#4C9A68" />
            <ellipse cx="40" cy="49" rx="25" ry="19" fill="#6BB384" />
            <circle cx="28" cy="30" r="6" fill="#FFFFFF" />
            <circle cx="52" cy="30" r="6" fill="#FFFFFF" />
            <circle cx="28" cy="31" r="3" fill="#1D2B24" />
            <circle cx="52" cy="31" r="3" fill="#1D2B24" />
            <ellipse cx="24" cy="54" rx="4.5" ry="3" fill="#F2C8B6" />
            <ellipse cx="56" cy="54" rx="4.5" ry="3" fill="#F2C8B6" />
            <circle cx="37" cy="45" r="1.4" fill="#1D2B24" />
            <circle cx="43" cy="45" r="1.4" fill="#1D2B24" />
            <path d="M28 52 Q40 63 52 52" stroke="#1D2B24" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </>
        );
      case 'owl':
        return (
          <>
            <polygon points="21,36 25,15 39,28" fill="#8A5A35" />
            <polygon points="59,36 55,15 41,28" fill="#8A5A35" />
            <circle cx="40" cy="46" r="23" fill="#A87348" />
            <ellipse cx="40" cy="58" rx="12" ry="9" fill="#F1DDBF" />
            <circle cx="30.5" cy="41" r="8.5" fill="#FFFFFF" stroke="#7D5A3C" strokeWidth="2" />
            <circle cx="49.5" cy="41" r="8.5" fill="#FFFFFF" stroke="#7D5A3C" strokeWidth="2" />
            <circle cx="31" cy="42" r="3.4" fill="#1D2B24" />
            <circle cx="49" cy="42" r="3.4" fill="#1D2B24" />
            <polygon points="36.5,48 43.5,48 40,55" fill="#E8801A" />
          </>
        );
      case 'deer':
        return (
          <>
            <path
              d="M31 28 L26 11 M27 17 L20 14 M49 28 L54 11 M53 17 L60 14"
              stroke="#7D5A3C"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse cx="21" cy="36" rx="8" ry="4.5" transform="rotate(-25 21 36)" fill="#B98757" />
            <ellipse cx="59" cy="36" rx="8" ry="4.5" transform="rotate(25 59 36)" fill="#B98757" />
            <ellipse cx="40" cy="46" rx="18" ry="22" fill="#D4A06A" />
            <circle cx="32" cy="32" r="2" fill="#F6E3C8" />
            <circle cx="48" cy="32" r="2" fill="#F6E3C8" />
            <ellipse cx="40" cy="57" rx="10" ry="8" fill="#F6E3C8" />
            <circle cx="33" cy="43" r="3" fill="#1D2B24" />
            <circle cx="47" cy="43" r="3" fill="#1D2B24" />
            <ellipse cx="40" cy="54" rx="3.6" ry="2.6" fill="#1D2B24" />
            <path d="M36 60 Q40 63 44 60" stroke="#1D2B24" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </>
        );
      case 'rabbit':
      default:
        return (
          <>
            <ellipse cx="31" cy="22" rx="6.5" ry="16" fill="#FFFFFF" stroke="#B9C2B8" strokeWidth="2" />
            <ellipse cx="49" cy="22" rx="6.5" ry="16" fill="#FFFFFF" stroke="#B9C2B8" strokeWidth="2" />
            <ellipse cx="31" cy="22" rx="3" ry="10" fill="#F2C8B6" />
            <ellipse cx="49" cy="22" rx="3" ry="10" fill="#F2C8B6" />
            <circle cx="40" cy="48" r="20" fill="#FFFFFF" stroke="#B9C2B8" strokeWidth="2" />
            <circle cx="33" cy="45" r="3" fill="#1D2B24" />
            <circle cx="47" cy="45" r="3" fill="#1D2B24" />
            <ellipse cx="40" cy="51" rx="3.5" ry="2.5" fill="#C98A7A" />
            <path d="M36 55 Q40 58 44 55" stroke="#1D2B24" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      aria-hidden="true"
      className="st-avatar-svg"
    >
      <rect width="80" height="80" rx="22" fill={bg} />
      {drawFace()}
    </svg>
  );
}
