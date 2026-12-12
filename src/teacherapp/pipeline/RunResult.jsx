// 검증 실행 한 건의 결과(왼쪽 작업대): 결과 한 줄과 단계별 시간 → 4단계 파이프라인 카드 → 단계 자세히(1차 규칙 7종·근거·2차 심판)
// → 재생성 전후 차이 → 시도별 기록 표 → (교사가 다듬었으면) AI 원본 vs 교사 편집본과 편집 이력.
// 학생 화면 미리보기와 승인·출제는 오른쪽 고정 패널(StudioDock)에 있습니다.
import React, { forwardRef } from 'react';
import { Ban, CheckCircle2, History, Lock, MinusCircle, PenLine } from 'lucide-react';
import { StatusBadge } from '../../ui/primitives/index.js';
import {
  approvalText,
  attemptActionText,
  candidateOf,
  finalActionText,
  finalCandidateOf,
  formatSeconds,
  reasonLabel,
  recordSourceLabel,
  runAdapterLine,
  runTimeTotals,
  shortDateTime,
  stageText,
  taskTypeLabel,
} from '../pipelineLabels.js';
import PipelineStages, { StageDetails } from './PipelineStages.jsx';
import AttemptDiff from './AttemptDiff.jsx';
import { aiFinalCandidateOf } from './studioLogic.js';

function StageCell({ status, reasonCode, detail, ms, label }) {
  const Icon = status === 'PASSED' ? CheckCircle2 : status === 'SKIPPED' || !status ? MinusCircle : Ban;
  return (
    <td className={`ps-cell is-${String(status || 'none').toLowerCase()}`}>
      <span className="ps-cell-status">
        <Icon size={16} aria-hidden="true" />
        <span>
          <span className="ta-visually-hidden">{label} </span>
          {stageText(status)}
        </span>
      </span>
      {reasonCode && <span className="ps-cell-reason">{reasonLabel(reasonCode)}</span>}
      {detail && status !== 'PASSED' && status !== 'SKIPPED' && <span className="ps-cell-detail">{detail}</span>}
      {status !== 'SKIPPED' && <span className="ps-cell-time ta-num">{formatSeconds(ms)}</span>}
    </td>
  );
}

function AttemptTable({ run, judgeLabel }) {
  const attempts = run.attempts || [];
  return (
    // 좁은 화면에서 가로로 밀어 볼 수 있게 키보드 포커스를 받는 영역으로 둡니다.
    <div className="ta-table-wrap ps-table-wrap" tabIndex={0} role="region" aria-label="시도별 결과 표(가로로 밀어 볼 수 있음)">
      <table className="ta-table ps-attempts" data-testid="attempt-table">
        <caption className="ta-visually-hidden">시도별 생성과 검증 결과, 걸린 시간</caption>
        <thead>
          <tr>
            <th scope="col" className="ps-col-no">
              시도
            </th>
            <th scope="col">생성</th>
            <th scope="col">1차 코드 규칙</th>
            <th scope="col">{judgeLabel}</th>
            <th scope="col">조치</th>
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => (
            <tr key={a.id ?? a.attemptNo} data-attempt={a.attemptNo}>
              <th scope="row" className="ps-col-no ta-num">
                {a.attemptNo}
              </th>
              <td className="ps-cell">
                <span className="ps-cell-status">{a.attemptNo === 1 ? '처음 생성' : '사유 넣어 재생성'}</span>
                <span className="ps-cell-time ta-num">
                  {run.generatorAdapter === 'fault-injection' ? '고장 주입 입력' : formatSeconds(a.generationDurationMs)}
                </span>
              </td>
              <StageCell
                label="1차 코드 규칙"
                status={a.ruleStatus}
                reasonCode={a.ruleReasonCode}
                detail={a.ruleDetail}
                ms={a.ruleDurationMs}
              />
              <StageCell
                label={judgeLabel}
                status={a.crossStatus}
                reasonCode={a.crossReasonCode}
                detail={a.crossDetail}
                ms={a.crossDurationMs}
              />
              <td className="ps-cell">
                <span className="ps-cell-status ta-strong">{attemptActionText(a.attemptAction)}</span>
                <span className="ps-cell-time ta-num">시도 전체 {formatSeconds(a.durationMs)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function firstBlockReason(attempt) {
  if (!attempt) return '';
  if (attempt.ruleStatus === 'FAILED') return reasonLabel(attempt.ruleReasonCode);
  if (attempt.crossStatus === 'FAILED' || attempt.crossStatus === 'UNCERTAIN') return reasonLabel(attempt.crossReasonCode);
  return '';
}

function RegenSection({ run }) {
  const attempts = run.attempts || [];
  const n = attempts.length;
  const first = candidateOf(attempts[0]);
  const lastAi = aiFinalCandidateOf(run);
  const discarded = run.finalAction === 'DISCARDED';
  if (n <= 1) {
    return (
      <p className="ps-note-line">
        {discarded ? (
          <>
            <Lock size={15} aria-hidden="true" />
            재생성 없이 막혀 폐기됐습니다. 막히면 다시 만들기 횟수를 늘려 다시 실행할 수 있습니다.
          </>
        ) : (
          <>
            <CheckCircle2 size={15} aria-hidden="true" />
            첫 시도에 통과해 재생성 전후 비교가 없습니다.
          </>
        )}
      </p>
    );
  }
  return (
    <AttemptDiff
      mode="regen"
      before={first}
      after={lastAi}
      beforeTitle="처음 후보 (시도 1)"
      afterTitle={discarded ? `마지막 후보 (시도 ${n}, 폐기)` : `최종 후보 (시도 ${n})`}
      blockedReason={firstBlockReason(attempts[0])}
      discarded={discarded}
    />
  );
}

function EditSection({ run }) {
  const edits = Array.isArray(run.edits) ? run.edits : null;
  return (
    <section className="ps-block" id="ps-edit-compare" aria-labelledby="ps-edit-title" tabIndex={-1}>
      <h3 id="ps-edit-title" className="ps-block-title">
        <PenLine size={16} aria-hidden="true" />
        AI 원본과 교사 편집본
        <span className="ps-block-sub ta-num">편집 {run.editCount ?? edits?.filter((e) => e.applied).length ?? 0}회 반영</span>
      </h3>
      <p className="ps-note-line is-info">
        교사 편집본은 1차 코드 규칙만 다시 거쳤습니다. 2차 AI 심판은 다시 부르지 않았습니다(교사가 최종 판단자).
      </p>
      <AttemptDiff
        mode="edit"
        before={aiFinalCandidateOf(run)}
        after={finalCandidateOf(run)}
        beforeTitle="AI가 만든 최종 후보"
        afterTitle="교사가 다듬어 저장한 문항"
      />
      {edits && edits.length > 0 && (
        <ol className="ps-editlog" aria-label="편집 이력">
          {edits.map((e) => (
            <li key={e.id} className={e.applied ? 'is-applied' : 'is-rejected'}>
              <History size={14} aria-hidden="true" />
              <span className="ta-num ps-editlog-time">{shortDateTime(e.createdAt)}</span>
              {e.applied ? (
                <StatusBadge tone="leaf" size="sm" icon={<CheckCircle2 />}>
                  반영 · 1차 규칙 통과
                </StatusBadge>
              ) : (
                <StatusBadge tone="blocked" size="sm" icon={<Lock />}>
                  반영 안 함 · {reasonLabel(e.ruleReasonCode) || '1차 규칙에 막힘'}
                </StatusBadge>
              )}
              {!e.applied && e.ruleDetail && <span className="ps-editlog-detail">{e.ruleDetail}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const RunResult = forwardRef(function RunResult({ run, fact }, headingRef) {
  const totals = runTimeTotals(run);
  const adapters = runAdapterLine(run);
  const judgeLabel = adapters.judgeLabel;
  const sourceLabel = recordSourceLabel(run);
  const isSafety = run.contentType === 'SAFETY_ITEM';
  const approved = run.approvalState === 'APPROVED';
  const blocked = run.finalAction === 'DISCARDED' || run.approvalState === 'BLOCKED_FROM_TEACHER';
  return (
    <section className="ps-result" aria-labelledby="ps-result-title">
      <header className="ps-result-head">
        <div className="ps-result-main">
          <h2 id="ps-result-title" className="ps-h2" ref={headingRef} tabIndex={-1}>
            검증 결과
          </h2>
          <p className="ps-result-line" data-testid="final-action">
            <strong>{finalActionText(run)}</strong>
            <StatusBadge
              tone={approved ? 'ink' : blocked ? 'blocked' : run.approvalState === 'PENDING_TEACHER_APPROVAL' ? 'water' : 'neutral'}
              icon={blocked ? <Lock /> : approved ? <CheckCircle2 /> : undefined}
              size="sm"
            >
              {approvalText(run.approvalState)}
            </StatusBadge>
          </p>
          <p className="ps-result-meta">
            <span className={`ps-tag ${adapters.realModel ? 'is-live' : ''}`}>{adapters.tag}</span>
            <span className="ps-result-adapters">{adapters.text}</span>
            {sourceLabel && <span className="ps-tag">{sourceLabel}</span>}
            {run.taskType && <span className="ps-tag">{taskTypeLabel(run.taskType)}</span>}
            {run.teacherEdited && <span className="ps-tag is-edited">교사 편집본</span>}
          </p>
        </div>
        <dl className="ps-times" aria-label="단계별 걸린 시간 합">
          <div>
            <dt>생성</dt>
            <dd className="ta-num">{run.generatorAdapter === 'fault-injection' ? '—' : formatSeconds(totals.generation)}</dd>
          </div>
          <div>
            <dt>1차 규칙</dt>
            <dd className="ta-num">{formatSeconds(totals.rule)}</dd>
          </div>
          <div>
            <dt>2차 심판</dt>
            <dd className="ta-num">{adapters.crossCalled ? formatSeconds(totals.cross) : '—'}</dd>
          </div>
          <div className="is-total">
            <dt>전체</dt>
            <dd className="ta-num">{formatSeconds(totals.total)}</dd>
          </div>
        </dl>
      </header>

      <PipelineStages run={run} fact={fact} />

      <StageDetails run={run} fact={fact} judgeLabel={judgeLabel} />

      <section className="ps-block" aria-labelledby="ps-regen-title">
        <h3 id="ps-regen-title" className="ps-block-title">
          재생성 전후 차이
          <span className="ps-block-sub">바뀐 낱말만 표시</span>
        </h3>
        <RegenSection run={run} />
      </section>

      <section className="ps-block" aria-labelledby="ps-attempts-title">
        <h3 id="ps-attempts-title" className="ps-block-title">
          시도별 기록
          <span className="ps-block-sub ta-num">{(run.attempts || []).length}번 시도</span>
        </h3>
        <AttemptTable run={run} judgeLabel={judgeLabel} />
      </section>

      {run.teacherEdited && <EditSection run={run} />}

      {!isSafety && (
        <p className="ps-note-line">
          <MinusCircle size={15} aria-hidden="true" />
          수학 문항 고장 주입은 1차 코드 규칙이 산술 오류를 막는지 보여 주는 회귀 시연입니다. 수학 문항은 규칙으로 만들고 그림은 코드로 그리므로 이 화면에서 승인하지 않습니다.
        </p>
      )}
    </section>
  );
});

export default RunResult;
