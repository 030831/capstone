// 그림 12종 고르기: 라디오 그룹(화살표 키로 옮기면서 고름, 고른 그림에 체크 표시).
import React, { useId } from 'react';
import { Check } from 'lucide-react';
import StudentAvatar from '../../student/avatars.jsx';
import { AVATARS } from '../labels.js';

export default function AvatarPicker({ value, onChange, name, legend = '그림 고르기' }) {
  const uid = useId();
  const group = name || `ta-avatar-${uid}`;
  return (
    <fieldset className="ta-avp" data-testid="avatar-picker">
      <legend className="ta-field-label">{legend}</legend>
      <div className="ta-avp-grid" role="radiogroup" aria-label={legend}>
        {AVATARS.map((a) => {
          const chosen = value === a.id;
          return (
            <label key={a.id} className={`ta-avp-item${chosen ? ' is-chosen' : ''}`}>
              <input
                type="radio"
                name={group}
                value={a.id}
                checked={chosen}
                onChange={() => onChange(a.id)}
                className="ta-avp-input"
              />
              <span className="ta-avp-pic">
                <StudentAvatar id={a.id} size={52} />
                {chosen && (
                  <span className="ta-avp-check" aria-hidden="true">
                    <Check size={13} strokeWidth={3.2} />
                  </span>
                )}
              </span>
              <span className="ta-avp-name">{a.name}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
