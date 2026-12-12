// 교실·태블릿 화면: 교사 콘솔과 학생 태블릿의 핵심 흐름을 실제 화면 부품(StudentAvatar, HelpStamp, SafetyPicture)으로 그린 미리보기.
// 모든 값은 예시이며 실제 학급 기록이 아닙니다. 숫자·가짜 기능 없음.
import React from 'react';
import { ClipboardCheck, PenLine, School, Tablet } from 'lucide-react';
import StudentAvatar from '../student/avatars.jsx';
import HelpStamp from '../teacherapp/HelpStamp.jsx';
import { SUPPORT_CHOICES } from '../teacherapp/labels.js';
import { SANDBOX_CASES } from './sandboxCases.js';
import TabletPreview from './TabletPreview.jsx';

const FLOW = [
  { icon: ClipboardCheck, title: '교사가 읽고 승인', text: '검증을 거친 문항을 선생님이 읽고, 낼 문항만 승인합니다.' },
  { icon: School, title: '학급에 출제', text: '승인한 문항만 우리 반 학생 태블릿으로 나갑니다.' },
  { icon: Tablet, title: '학생이 한 화면에 한 문제', text: '큰 보기를 눌러 풉니다. 시간 제한이 없고 정답은 미리 보내지 않습니다.' },
  { icon: PenLine, title: '도움을 도장으로 기록', text: '옆에서 본 도움을 혼·말·시 도장 하나로 남깁니다.' },
];

// 예시 도장: 한 줄이 학생 한 명의 문항 5개. 틀림을 빨강으로 그리지 않고, 도움 종류를 글자로 구분합니다.
const ROWS = [
  { alias: '별님', avatar: 'rabbit', stamps: [['INDEPENDENT', 'CORRECT'], ['VERBAL', 'CORRECT'], ['INDEPENDENT', 'CORRECT'], ['VERBAL', 'CORRECT', true], ['INDEPENDENT', 'IN_PROGRESS']] },
  { alias: '하늘', avatar: 'bear', stamps: [['MODELED', 'CORRECT'], ['VERBAL', 'CORRECT'], ['VERBAL', 'CORRECT'], ['INDEPENDENT', 'CORRECT'], ['NOT_OBSERVED', 'IN_PROGRESS']] },
  { alias: '바다', avatar: 'cat', stamps: [['INDEPENDENT', 'CORRECT'], ['INDEPENDENT', 'CORRECT'], ['VERBAL', 'CORRECT', true], ['NOT_OBSERVED', 'IN_PROGRESS'], ['NOT_OBSERVED', 'IN_PROGRESS']] },
];

// 도장 읽는 법. 교사 앱의 범례(StampLegend)와 같은 부품이되, 글자 "·"(기록 없음) 도장은 이 포털 문장 규칙과 맞지 않아 뺐고, 혼·말·시는 바로 위 큰 도장이 설명하므로 겹치지 않게 뺐습니다.
function Legend() {
  const s = (supportLevel, status, extra = {}) => ({ supportLevel, status, ...extra });
  return (
    <div className="hs-legend cls-legend" aria-label="도장 읽는 법">
      <span className="hs-legend-group">
        <span className="hs-legend-item">
          <HelpStamp stamp={s('VERBAL', 'CORRECT')} size="sm" name="채움: 맞힘" />
          채움은 맞힘
        </span>
        <span className="hs-legend-item">
          <HelpStamp stamp={s('VERBAL', 'IN_PROGRESS')} size="sm" name="빈 테두리: 아직 맞히지 않음" />
          빈 테두리는 아직 맞히지 않음
        </span>
        <span className="hs-legend-item">
          <HelpStamp stamp={null} empty size="sm" name="점선 칸: 아직 손대지 않음" />
          점선 칸은 아직 손대지 않음
        </span>
        <span className="hs-legend-item">
          <HelpStamp stamp={s('VERBAL', 'CORRECT', { hintOpened: true })} size="sm" name="점: 화면 도움말 열림" />
          오른쪽 위 점은 화면 도움말 열림
        </span>
      </span>
    </div>
  );
}

export default function Classroom() {
  const approved = SANDBOX_CASES[0];
  const candidate = approved.record.attempts[0].candidate;
  return (
    <div className="cls">
      <ol className="cls-flow" aria-label="한 수업의 흐름">
        {FLOW.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="cls-flow-item">
            <span className="cls-flow-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={2.2} />
            </span>
            <p className="cls-flow-title">
              <span className="pt-sr">{i + 1}단계 </span>
              {title}
            </p>
            <p className="cls-flow-text">{text}</p>
          </li>
        ))}
      </ol>

      <div className="cls-stage">
        <figure className="cls-window">
          <div className="cls-window-bar" aria-hidden="true">
            <span className="cls-window-title">교사 콘솔 오늘 화면(미리보기)</span>
          </div>
          <div className="cls-window-body" role="group" aria-label="교사 콘솔 미리보기">
            <ul className="cls-rows">
              {ROWS.map((r) => (
                <li key={r.alias} className="cls-row">
                  <StudentAvatar id={r.avatar} size={40} />
                  <span className="cls-row-name">{r.alias}</span>
                  <span className="cls-row-stamps">
                    {r.stamps.map(([support, status, hint], i) => (
                      <HelpStamp
                        key={i}
                        size="md"
                        stamp={{ label: `${i + 1}번`, supportLevel: support, status, hintOpened: Boolean(hint) }}
                      />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <div className="cls-pick">
              <p className="cls-pick-title">옆에서 본 도움을 두 번 눌러 기록</p>
              <div className="cls-pick-row">
                {SUPPORT_CHOICES.map((c) => (
                  <span key={c.value} className="cls-pick-item">
                    <HelpStamp stamp={{ supportLevel: c.value, status: 'CORRECT' }} size="lg" name={c.label} />
                    <span>{c.label}</span>
                  </span>
                ))}
              </div>
            </div>
            <Legend />
          </div>
          <figcaption className="cls-caption">예시 화면입니다. 학생 이름·도장은 실제 학급 기록이 아닙니다.</figcaption>
        </figure>
        <TabletPreview
          className="cls-tablet"
          candidate={candidate}
          factId={approved.record.factId}
          caption="학생 태블릿 미리보기: 한 화면에 한 문제, 큰 보기, 정답 표시 없음."
        />
      </div>
    </div>
  );
}
