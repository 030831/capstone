// 마치기 화면(DESIGN.md 5절): "어떻게 했나요?" → 혼자서 했어요 / 도움을 받았어요 / 그냥 마치기.
// 별, 점수, 순위, 정답률(%)을 절대 표시하지 않습니다.
import React from 'react';
import { ArrowLeft, HandHelping, RefreshCw, UserCheck, Volume2 } from 'lucide-react';
import { artUrl } from '../ui/picture/ItemPicture.jsx';
import { speakKorean } from './tts.js';

export default function FinishScreen({
  unitTitle,
  completed,
  busy,
  error,
  onComplete,
  onBackToSession,
  onBackHome,
}) {
  const handleListen = () => {
    if (completed) {
      speakKorean('오늘 공부를 마쳤습니다. 내 활동으로 돌아갈 수 있습니다.');
    } else {
      speakKorean('문제를 모두 풀었습니다. 어떻게 했나요? 혼자서 했어요, 또는 도움을 받았어요를 골라 봅시다.');
    }
  };

  return (
    <div className="st-shell st-finish-shell">
      <header className="st-topbar">
        <div className="st-topbar-left">
          {!completed && (
            <button
              type="button"
              className="st-nav-btn"
              onClick={onBackToSession}
              aria-label="문제로 돌아가기"
            >
              <ArrowLeft size={26} aria-hidden="true" />
              <span>문제 보기</span>
            </button>
          )}
        </div>

        <div className="st-topbar-center">
          <span className="st-code-badge">{unitTitle || '활동 마치기'}</span>
        </div>

        <div className="st-topbar-right">
          <button
            type="button"
            className="st-listen-btn"
            onClick={handleListen}
            aria-label="안내 듣기"
          >
            <Volume2 size={26} aria-hidden="true" />
            <span>듣기</span>
          </button>
        </div>
      </header>

      <main className="st-finish-main">
        {completed ? (
          <section className="st-finish-card" data-testid="finish-done">
            <img src={artUrl('mascot_wave')} alt="" className="st-finish-mascot" draggable={false} />
            <h1 className="st-finish-title">오늘 공부를 마쳤습니다</h1>
            <p className="st-finish-sub">차분하게 끝까지 풀었습니다.</p>
            <button
              type="button"
              className="st-primary-btn st-next-leaf"
              onClick={onBackHome}
            >
              내 활동으로
            </button>
          </section>
        ) : (
          <section className="st-finish-card" data-testid="finish-report">
            <img src={artUrl('mascot_cheer')} alt="" className="st-finish-mascot" draggable={false} />
            <h1 className="st-finish-title">어떻게 했나요?</h1>

            <div className="st-report-row">
              <button
                type="button"
                className="st-report-btn is-alone"
                disabled={busy}
                onClick={() => onComplete('ALONE')}
              >
                <UserCheck size={34} aria-hidden="true" />
                <span>혼자서 했어요</span>
              </button>
              <button
                type="button"
                className="st-report-btn is-helped"
                disabled={busy}
                onClick={() => onComplete('HELPED')}
              >
                <HandHelping size={34} aria-hidden="true" />
                <span>도움을 받았어요</span>
              </button>
            </div>

            <button
              type="button"
              className="st-plain-finish-btn"
              disabled={busy}
              onClick={() => onComplete(null)}
            >
              그냥 마치기
            </button>

            {error && (
              <div className="st-offline-bar" role="alert">
                <span>{error}</span>
                <button
                  type="button"
                  className="st-resend-btn"
                  disabled={busy}
                  onClick={() => onComplete(null)}
                >
                  <RefreshCw size={20} aria-hidden="true" />
                  <span>다시 보내기</span>
                </button>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
