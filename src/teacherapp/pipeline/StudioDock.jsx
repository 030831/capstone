// 오른쪽 고정 패널: 태블릿 라이브 프레임(첫 화면 / 1차 도움 / 2차 도움) + 보기 균형 칩 + 문구 다듬기 + 고정 출제 바.
// 출제 바(승인·세트 담기)는 패널 맨 아래에 붙어 있어 1280×800 첫 화면에서도 항상 보입니다.
import React, { useEffect, useRef } from 'react';
import { CheckCircle2, CircleSlash, ExternalLink, Layers, ListPlus, Lock, PenLine, Send } from 'lucide-react';
import { SegmentedTabs, StatusBadge } from '../../ui/primitives/index.js';
import { approveLock, approveMessage } from '../pipelineLabels.js';
import { studentEntryUrl } from '../labels.js';
import StudentPreview from './StudentPreview.jsx';
import TabletFrame from './TabletFrame.jsx';
import BalanceChip from './BalanceChip.jsx';
import { PREVIEW_STAGES, TRAY_MAX } from './studioLogic.js';

function PublishBar({
  run,
  classroom,
  studentCount,
  editing,
  approving,
  result,
  error,
  onApprove,
  addLock,
  onAddToSet,
  inTray,
  trayCount,
  onOpenTray,
}) {
  const base = approveLock(run, classroom);
  const lock =
    editing && !base.locked ? { locked: true, reason: '문구 다듬기를 저장하거나 취소한 뒤 승인할 수 있습니다.' } : base;
  const approved = run?.approvalState === 'APPROVED';
  const joinCode = result?.joinCode || classroom?.joinCode;
  const url = joinCode ? studentEntryUrl(joinCode, window.location.href) : null;
  const doneRef = useRef(null);
  const wasApproved = useRef(approved);
  useEffect(() => {
    // 승인 버튼이 사라지면 포커스가 갈 곳을 잃으므로 승인 결과 문구로 옮깁니다.
    if (approved && !wasApproved.current) doneRef.current?.focus();
    wasApproved.current = approved;
  }, [approved]);
  const addBlocked = addLock.locked || editing;
  const addReason = editing ? '문구 다듬기를 마친 뒤 담을 수 있습니다.' : addLock.reason;

  return (
    <div className={`ps-publish ${approved ? 'is-done' : lock.locked ? 'is-locked' : ''}`} data-testid="approve-box">
      <div className="ps-publish-info">
        {approved ? (
          <div className="ps-approve-done" role="status" data-testid="approve-done" ref={doneRef} tabIndex={-1}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <p>{result ? approveMessage(result, result.classroomName || classroom?.name) : '이미 승인해 출제한 문항입니다.'}</p>
          </div>
        ) : lock.locked ? (
          <p id="ps-approve-lock" className="ps-approve-lock">
            <CircleSlash size={15} aria-hidden="true" />
            {lock.reason}
          </p>
        ) : (
          <p className="ps-approve-text">
            누르면 승인과 동시에 {classroom.name}
            {studentCount != null ? ` 학생 ${studentCount}명` : ' 학생'} 모두의 「생활·안전」 활동에 이 문항이 들어갑니다.
          </p>
        )}
        {error && (
          <p className="ps-inline-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {approved ? (
        url && (
          <a className="ps-btn ps-btn-secondary ps-btn-wide" href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={17} aria-hidden="true" />
            학생 화면 열기
            <span className="ta-visually-hidden">(새 탭)</span>
          </a>
        )
      ) : (
        <button
          type="button"
          className="ps-btn ps-btn-primary ps-btn-approve"
          disabled={lock.locked || approving}
          aria-describedby={lock.locked ? 'ps-approve-lock' : undefined}
          onClick={onApprove}
          data-testid="approve-button"
        >
          {lock.locked ? <Lock size={17} aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
          {approving ? '승인하고 출제하는 중입니다' : '교사 최종 승인 및 현재 학급 출제'}
        </button>
      )}
      <div className="ps-publish-row">
        <button
          type="button"
          className="ps-btn ps-btn-secondary"
          disabled={addBlocked}
          onClick={onAddToSet}
          aria-describedby={addBlocked && run ? 'ps-add-lock' : undefined}
          data-testid="add-to-set"
        >
          {inTray ? <CheckCircle2 size={16} aria-hidden="true" /> : <ListPlus size={16} aria-hidden="true" />}
          {inTray ? '세트에 담김' : '세트에 담기'}
        </button>
        <button
          type="button"
          className="ps-btn ps-btn-quiet ps-tray-btn"
          onClick={onOpenTray}
          aria-haspopup="dialog"
          data-testid="open-set-tray"
        >
          <Layers size={16} aria-hidden="true" />
          맞춤 세트
          <span className={`ps-tray-count ta-num ${trayCount > 0 ? 'is-on' : ''}`}>
            {trayCount}/{TRAY_MAX}
          </span>
        </button>
      </div>
      {addBlocked && run && !inTray && (
        <p id="ps-add-lock" className="ps-publish-hint">
          {addReason}
        </p>
      )}
      {inTray && (
        <p id="ps-add-lock" className="ta-visually-hidden">
          {addReason}
        </p>
      )}
    </div>
  );
}

export default function StudioDock({
  run,
  fact,
  candidate,
  stage,
  onStage,
  editing,
  editLock,
  onEdit,
  editor,
  onShowEditCompare,
  classroom,
  studentCount,
  approving,
  approveResult,
  approveError,
  onApprove,
  addLock,
  onAddToSet,
  inTray,
  trayCount,
  onOpenTray,
}) {
  const isSafety = !run || run.contentType === 'SAFETY_ITEM';
  const showPreview = Boolean(candidate) && isSafety;
  return (
    <aside className="ps-dock" aria-labelledby="ps-dock-title">
      <div className="ps-dock-head">
        <div className="ps-dock-titlerow">
          <h2 id="ps-dock-title" className="ps-dock-title">
            학생 태블릿 미리보기
          </h2>
          <span className="ps-dock-device">가로 1024×660</span>
        </div>
        {showPreview && (
          <div className="ps-stage-tabs" data-testid="studio-preview-stage" data-stage={stage}>
            <SegmentedTabs
              idPrefix="ps-stage"
              ariaLabel="미리보기 촉구 단계"
              value={stage}
              onChange={onStage}
              fullWidth
              tabs={PREVIEW_STAGES.map((s) => ({ id: s.id, label: s.label, hint: s.hint }))}
            />
          </div>
        )}
      </div>

      <div className="ps-dock-body">
        <div
          className="ps-dock-screen"
          {...(showPreview ? { role: 'tabpanel', id: `ps-stage-panel-${stage}`, 'aria-labelledby': `ps-stage-tab-${stage}` } : {})}
        >
          <TabletFrame
            empty={
              run && !isSafety
                ? '수학 문항 고장 주입은 학생 화면 미리보기가 없습니다.'
                : '공식 근거를 골라 문항을 만들면 학생 태블릿에 보일 모습이 여기에 나옵니다.'
            }
          >
            {showPreview ? (
              <StudentPreview
                candidate={candidate}
                factId={run?.factId}
                standardCode={fact?.standardCode}
                discarded={run?.finalAction === 'DISCARDED'}
                stage={stage}
              />
            ) : null}
          </TabletFrame>
        </div>
        {showPreview && (
          <p className="ps-dock-caption">
            {stage === 'highlight'
              ? '2차 도움의 정답 강조는 학생이 오답을 모두 지운 뒤의 모습입니다. 처음부터 정답을 보여 주지 않습니다.'
              : '그림 아래 근거 기준 코드는 교사 화면에만 보이고 학생 화면에는 없습니다.'}
          </p>
        )}

        {showPreview && (
          <div className="ps-dock-status">
            {Number.isInteger(candidate.answerIndex) && (
              <BalanceChip options={candidate.options} answerIndex={candidate.answerIndex} />
            )}
            {run?.teacherEdited && !editing && (
              <div className="ps-edited" data-testid="edited-badge">
                <StatusBadge tone="water" icon={<PenLine />} size="sm">
                  교사 편집본 · 1차 코드 규칙 다시 통과
                </StatusBadge>
                <p className="ps-edited-note">
                  2차 AI 심판은 다시 부르지 않았습니다.{' '}
                  <button type="button" className="ps-link" onClick={onShowEditCompare}>
                    AI 원본과 비교
                  </button>
                </p>
              </div>
            )}
            {!editing && (
              <div className="ps-edit-row">
                <button
                  type="button"
                  className="ps-btn ps-btn-secondary ps-btn-sm"
                  onClick={onEdit}
                  disabled={editLock.locked}
                  aria-describedby={editLock.locked ? 'ps-edit-lock' : undefined}
                  data-testid="edit-toggle"
                >
                  <PenLine size={15} aria-hidden="true" />
                  문구 다듬기
                </button>
                {editLock.locked && (
                  <span id="ps-edit-lock" className="ps-edit-lock">
                    {editLock.reason}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {editing && editor}
      </div>

      <PublishBar
        run={run}
        classroom={classroom}
        studentCount={studentCount}
        editing={editing}
        approving={approving}
        result={approveResult}
        error={approveError}
        onApprove={onApprove}
        addLock={addLock}
        onAddToSet={onAddToSet}
        inTray={inTray}
        trayCount={trayCount}
        onOpenTray={onOpenTray}
      />
    </aside>
  );
}
