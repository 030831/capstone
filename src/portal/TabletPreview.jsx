// 학생 태블릿 화면 미리보기: 실제 학생 화면 부품(SafetyPicture)과 학생 앱 원칙(한 화면 한 과제, 큰 보기, 정답 표시 없음, 시간 제한 없음)으로 그린 그림입니다.
// 누를 수 없는 미리보기이며, 교사용 근거 기준 코드와 장면 설명은 학생 화면과 같게 숨깁니다.
import React from 'react';
import { Lock } from 'lucide-react';
import SafetyPicture from '../ui/picture/SafetyPicture.jsx';

export default function TabletPreview({ candidate, factId, caption, locked = false, className = '' }) {
  return (
    <figure className={`pt-tablet${className ? ` ${className}` : ''}`}>
      <div className="pt-tablet-body" role="group" aria-label={locked ? '폐기된 문항: 학생 태블릿에 나가지 않음' : '학생 태블릿 화면 미리보기'}>
        <div className="pt-tablet-screen">
          {locked ? (
            <div className="pt-tablet-lock">
              <span className="pt-tablet-lock-icon" aria-hidden="true">
                <Lock size={34} strokeWidth={2.2} />
              </span>
              <p className="pt-tablet-lock-title">학생 화면에 나가지 않습니다</p>
              <p className="pt-tablet-lock-text">폐기된 문항은 교사 화면에도 나오지 않고, 승인 단추도 열리지 않습니다.</p>
            </div>
          ) : (
            <>
              <div className="pt-tablet-top" aria-hidden="true">
                <span className="pt-tablet-dot" />
                <span className="pt-tablet-top-text">오늘의 안전 약속</span>
              </div>
              <div className="pt-tablet-stage">
                <SafetyPicture imageTag={candidate.imageTag} factId={factId} />
              </div>
              <p className="pt-tablet-q">{candidate.questionText}</p>
              <ul className="pt-tablet-options">
                {candidate.options.map((o, i) => (
                  <li key={o} className="pt-tablet-option">
                    <span className="pt-tablet-option-no" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span>{o}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      {caption && <figcaption className="pt-tablet-caption">{caption}</figcaption>}
    </figure>
  );
}
