// 내 활동 화면: 받은 활동(기초 수학 + 검증·승인된 생활·안전 AI 문항)을 장소 그림 카드로 한 줄에 두 개씩 보여 줍니다.
import React from 'react';
import { LogOut, RefreshCw, ShieldCheck, Volume2 } from 'lucide-react';
import StudentAvatar from './avatars.jsx';
import { assignmentLabel, isSafetyAssignment, unitSceneArt } from './logic.js';
import { speakKorean } from './tts.js';
import { artUrl } from '../ui/picture/ItemPicture.jsx';

export default function HomeScreen({
  student,
  assignments,
  loading,
  error,
  notice,
  onReload,
  onSelectAssignment,
  onLogout,
}) {
  const handleListen = () => {
    if (!assignments || assignments.length === 0) {
      speakKorean('아직 받은 활동이 없습니다. 선생님께 알려 주세요.');
      return;
    }
    speakKorean(`내 활동이 ${assignments.length}개 있습니다. 공부할 그림을 눌러 봅시다.`);
  };

  return (
    <div className="st-shell st-home-shell">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <div className="st-student-pill">
            <StudentAvatar id={student?.avatar || 'rabbit'} size={44} />
            <span className="st-student-name">{student?.alias || '학생'}</span>
          </div>
        </div>

        <div className="st-topbar-center">
          <h1 className="st-topbar-heading">내 활동</h1>
        </div>

        <div className="st-topbar-right">
          <button
            type="button"
            className="st-listen-btn"
            onClick={handleListen}
            aria-label="내 활동 안내 듣기"
          >
            <Volume2 size={26} aria-hidden="true" />
            <span>듣기</span>
          </button>
          <button
            type="button"
            className="st-nav-btn"
            onClick={onLogout}
            aria-label="다른 이름으로 들어가기"
          >
            <LogOut size={22} aria-hidden="true" />
            <span>나가기</span>
          </button>
        </div>
      </header>

      <main className="st-home-main">
        {notice && (
          <p className="st-notice-banner" role="status" aria-live="polite">
            {notice}
          </p>
        )}

        {loading && (
          <div className="st-empty-panel" aria-busy="true">
            <p className="st-empty-text">활동을 불러오고 있습니다.</p>
          </div>
        )}

        {!loading && error && (
          <div className="st-empty-panel" role="alert">
            <p className="st-empty-text">{error}</p>
            <button type="button" className="st-primary-btn st-confirm-tangerine" onClick={onReload}>
              <RefreshCw size={22} aria-hidden="true" />
              <span>다시 불러오기</span>
            </button>
          </div>
        )}

        {!loading && !error && assignments && assignments.length === 0 && (
          <div className="st-empty-panel">
            <img src={artUrl('mascot_wave')} alt="" className="st-empty-mascot" />
            <p className="st-empty-text">아직 받은 활동이 없습니다. 선생님께 알려 주세요.</p>
          </div>
        )}

        {!loading && !error && assignments && assignments.length > 0 && (
          <ul className="st-activity-grid" aria-label="받은 활동 목록">
            {assignments.map((a) => {
              const safety = isSafetyAssignment(a);
              const scene = unitSceneArt(a.unit?.label);
              const count = Math.max(0, Number(a.itemCount || 0));
              const dotCount = Math.min(count, 8);
              return (
                <li key={a.assignmentId}>
                  <button
                    type="button"
                    className={`st-activity-card ${safety ? 'is-safety' : ''}`}
                    onClick={() => onSelectAssignment(a)}
                    data-testid={`activity-${a.itemSetCode}`}
                  >
                    <div className="st-activity-thumb">
                      <img
                        src={artUrl(scene)}
                        alt=""
                        className={scene.startsWith('scene_') ? 'is-cover' : 'is-mascot'}
                        draggable={false}
                      />
                      <span className={`st-activity-kind ${safety ? 'is-safety' : ''}`}>
                        {safety ? (
                          <>
                            <ShieldCheck size={18} aria-hidden="true" />
                            <span>생활·안전</span>
                          </>
                        ) : (
                          <span>{a.unit?.place || '기초 수학'}</span>
                        )}
                      </span>
                    </div>
                    <div className="st-activity-body">
                      <span className="st-activity-title">{assignmentLabel(a)}</span>
                      <span className="st-activity-sub">
                        <span className="st-mini-dots" aria-hidden="true">
                          {Array.from({ length: dotCount }, (_, idx) => (
                            <span key={idx} className="st-mini-dot" />
                          ))}
                        </span>
                        <span>{count}문제</span>
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
