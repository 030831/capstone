// 4단계 파이프라인 카드(공식 근거 구속 → 초안 생성 → 1차 코드 규칙 7종 → 2차 이종 AI 심판)와
// 그 아래 단계 자세히(1차 규칙 7종 체크리스트 · 근거 구속 내용 · 2차 심판 판정).
// 막힘은 빨강 대신 회색 빗금 + 자물쇠, 통과는 초록 체크, 건너뜀·검사 안 함은 회색 점선.
import React from 'react';
import {
  Ban,
  BookMarked,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  FileText,
  Gavel,
  ListChecks,
  Loader,
  Lock,
} from 'lucide-react';
import { StatusBadge } from '../../ui/primitives/index.js';
import { resolveSafetyTag } from '../../ui/picture/safetyTagCatalog.js';
import { reasonLabel, stageText } from '../pipelineLabels.js';
import { pipelineStages, ruleChecklist, sourceAgencyOf } from './studioLogic.js';

const STAGE_ICONS = { fact: BookMarked, generate: FileText, rule: ListChecks, cross: Gavel };

const STATUS_BADGE = {
  passed: { tone: 'leaf', icon: <CircleCheck />, text: null },
  blocked: { tone: 'blocked', icon: <Lock />, text: null },
  uncertain: { tone: 'blocked', icon: <Lock />, text: null },
  skipped: { tone: 'neutral', icon: <CircleDashed />, text: null },
  idle: { tone: 'neutral', icon: <CircleDashed />, text: '기다림' },
  running: { tone: 'water', icon: <Loader />, text: '진행 중' },
};

function StageCard({ stage }) {
  const Icon = STAGE_ICONS[stage.id];
  const b = STATUS_BADGE[stage.status] || STATUS_BADGE.idle;
  return (
    <li className={`ps-stage is-${stage.status}`} data-stage={stage.id} data-status={stage.status}>
      <div className="ps-stage-top">
        <span className="ps-stage-no ta-num" aria-hidden="true">
          {stage.no}
        </span>
        <Icon size={16} aria-hidden="true" className="ps-stage-icon" />
        <h3 className="ps-stage-title">{stage.title}</h3>
      </div>
      <StatusBadge tone={b.tone} icon={b.icon} size="sm" className="ps-stage-badge">
        {b.text || stage.statusText}
      </StatusBadge>
      {stage.reason && <p className="ps-stage-reason">{stage.reason}</p>}
      <p className="ps-stage-meta">
        {stage.timeText && <span className="ps-stage-time ta-num">{stage.timeText}</span>}
        {stage.model && (
          <span className={`ps-model ${stage.stub ? 'is-stub' : ''}`} title={stage.model}>
            {stage.model}
          </span>
        )}
      </p>
      {stage.note && <p className="ps-stage-note">{stage.note}</p>}
    </li>
  );
}

/** 결과가 없을 때(처음·생성 중): 4단계가 무엇을 하는지와 진행 중 표시. 꾸민 진행률은 없습니다. */
export function IdleStages({ running = false, live = null }) {
  const stages = [
    { id: 'fact', no: 1, title: '공식 근거 구속', statusText: running ? '근거 고정' : '—', model: '고른 근거만 씀' },
    { id: 'generate', no: 2, title: '초안 생성', statusText: '—', model: live ? '실제 LLM' : '결정론 스텁', stub: !live },
    { id: 'rule', no: 3, title: '1차 코드 규칙 7종', statusText: '—', model: '코드 규칙' },
    { id: 'cross', no: 4, title: '2차 이종 AI 심판', statusText: '—', model: live ? '생성과 다른 모델' : '결정론 스텁', stub: !live },
  ].map((s, i) => ({
    ...s,
    status: running ? (i === 0 ? 'passed' : 'running') : 'idle',
    reason: '',
    timeText: null,
    note: '',
  }));
  return (
    <ol className="ps-stages" aria-label="4단계 검증 파이프라인" data-testid="pipeline-stages" data-state={running ? 'running' : 'idle'}>
      {stages.map((s) => (
        <StageCard key={s.id} stage={s} />
      ))}
    </ol>
  );
}

export default function PipelineStages({ run, fact }) {
  const stages = pipelineStages(run, fact);
  return (
    <ol className="ps-stages" aria-label="4단계 검증 파이프라인" data-testid="pipeline-stages" data-state="done">
      {stages.map((s) => (
        <StageCard key={s.id} stage={s} />
      ))}
    </ol>
  );
}

const CHECK_ICON = { pass: CircleCheck, blocked: Lock, unchecked: CircleDashed, na: CircleSlash };
const CHECK_TEXT = { pass: '통과', blocked: '막힘', unchecked: '검사 안 함', na: '해당 없음' };

export function RuleChecklist({ attempt, contentType }) {
  const items = ruleChecklist(attempt, contentType);
  return (
    <ol className="ps-checklist" aria-label={`1차 코드 규칙 7종(시도 ${attempt?.attemptNo ?? '-'})`}>
      {items.map((c) => {
        const Icon = CHECK_ICON[c.state];
        return (
          <li key={c.no} className={`ps-check is-${c.state}`} data-check={c.no} data-state={c.state}>
            <Icon size={16} aria-hidden="true" className="ps-check-icon" />
            <span className="ps-check-label">
              <span className="ps-check-no ta-num">{c.no}</span>
              {c.label}
            </span>
            <span className="ps-check-state">
              {CHECK_TEXT[c.state]}
              {c.note && <span className="ps-check-note">{c.note}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** 단계 자세히: 체크리스트(마지막 시도) | 근거 구속 + 2차 심판 판정. */
export function StageDetails({ run, fact, judgeLabel }) {
  const attempts = run.attempts || [];
  const last = attempts[attempts.length - 1] || null;
  const crossStatus = last?.crossStatus;
  const allowed = fact?.allowedImageTags || [];
  return (
    <div className="ps-details">
      <section className="ps-detail-card" aria-labelledby="ps-rule-title">
        <h3 id="ps-rule-title" className="ps-detail-title">
          <ListChecks size={16} aria-hidden="true" />
          1차 코드 규칙 7종
          <span className="ps-detail-sub">시도 {last?.attemptNo ?? '-'} 기준</span>
        </h3>
        <RuleChecklist attempt={last} contentType={run.contentType} />
        {last?.ruleStatus === 'FAILED' && last.ruleDetail && <p className="ps-detail-note">{last.ruleDetail}</p>}
        {run.teacherEdited && (
          <p className="ps-detail-note">교사 편집본은 저장할 때 같은 1차 코드 규칙을 다시 통과했습니다.</p>
        )}
      </section>
      <section className="ps-detail-card" aria-labelledby="ps-bind-title">
        <h3 id="ps-bind-title" className="ps-detail-title">
          <BookMarked size={16} aria-hidden="true" />
          근거 구속과 2차 심판
        </h3>
        <dl className="ps-bind">
          {fact ? (
            <>
              <div>
                <dt>공식 근거</dt>
                <dd>
                  <span className="ps-clamp-3">{fact.factText}</span>
                  <span className="ps-bind-src">
                    {sourceAgencyOf(fact.sourceOrg)} <span className="ta-code-sm">{fact.standardCode}</span>
                  </span>
                </dd>
              </div>
              {fact.safeActionHint && (
                <div>
                  <dt>안전 행동</dt>
                  <dd>{fact.safeActionHint}</dd>
                </div>
              )}
              {allowed.length > 0 && (
                <div>
                  <dt>허용 그림</dt>
                  <dd className="ps-tagchips">
                    {allowed.map((t) => (
                      <span key={t} className="ps-tagchip" title={t}>
                        {resolveSafetyTag(t).label}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </>
          ) : (
            <div>
              <dt>공식 근거</dt>
              <dd>{run.factId || '근거 없음'}</dd>
            </div>
          )}
          <div>
            <dt>{judgeLabel}</dt>
            <dd>
              <span className={`ps-verdict is-${String(crossStatus || 'none').toLowerCase()}`}>
                {crossStatus === 'PASSED' ? (
                  <CircleCheck size={15} aria-hidden="true" />
                ) : crossStatus === 'FAILED' || crossStatus === 'UNCERTAIN' ? (
                  <Ban size={15} aria-hidden="true" />
                ) : (
                  <CircleDashed size={15} aria-hidden="true" />
                )}
                {stageText(crossStatus)}
                {last?.crossReasonCode && ` · ${reasonLabel(last.crossReasonCode)}`}
              </span>
              {last?.crossDetail && <span className="ps-verdict-detail">{last.crossDetail}</span>}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
