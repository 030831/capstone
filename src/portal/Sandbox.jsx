// 2단계 안전 검증 라이브 샌드박스: 실제 평가 실험 기록 3건을 단계별로 펼쳐 보여 줍니다(자동 재생 없음).
// 데이터는 sandboxCases.js(원본 JSONL 줄 그대로)이고 문구 가공은 sandboxView.js 가 합니다.
import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Bot, Check, Lock, Minus, ScanSearch, ShieldCheck, Sparkles, Undo2, ChevronsDown, ArrowDown } from 'lucide-react';
import { SegmentedTabs, StatusBadge } from '../ui/primitives/index.js';
import { resolveSafetyTag } from '../ui/picture/safetyTagCatalog.js';
import { SANDBOX_CASES } from './sandboxCases.js';
import {
  FACT_SOURCE_CHECK,
  answerOf,
  auditSummary,
  judgeSummary,
  outcomeInfo,
  ruleFailureText,
  ruleRows,
  seconds,
  shortTime,
} from './sandboxView.js';
import TabletPreview from './TabletPreview.jsx';

const TABS = [
  { id: 'normal', label: '① 정상 진행', hint: '지진 실내 대피' },
  { id: 'recover', label: '② 위험 오답 차단·자동 복구', hint: '주방 칼 건네기' },
  { id: 'discard', label: '③ 반복 위반 자동 폐기', hint: '한파·빙판길' },
];

const STEP_TITLES = [
  { id: 'fact', title: '공식 근거 카드', icon: BookOpen },
  { id: 'generate', title: '1차 후보 생성', icon: Bot },
  { id: 'verify', title: '1차 코드 규칙 7종과 2차 이종 심판 판정', icon: ScanSearch },
  { id: 'resolve', title: '자동 복구 후 학생 태블릿 미리보기', icon: ShieldCheck },
];
const STEP_TITLES_DISCARD = STEP_TITLES.map((s) => (s.id === 'resolve' ? { ...s, title: '반복 위반 시 폐기 잠금', icon: Lock } : s));

const AUDIT_NOTE = '생성기·심판과 다른 모델이 내린 잠정 참조 판정이며, 사람이 채점한 것이 아닙니다.';

function tagLabel(tag) {
  return resolveSafetyTag(tag).label;
}

function Candidate({ candidate, showAnswer = true }) {
  return (
    <div className="sbx-cand">
      <p className="sbx-cand-q">{candidate.questionText}</p>
      <ol className="sbx-cand-options">
        {candidate.options.map((o, i) => {
          const isAnswer = showAnswer && i === candidate.answerIndex;
          return (
            <li key={o} className={isAnswer ? 'is-answer' : undefined}>
              <span className="sbx-cand-no" aria-hidden="true">
                {i + 1}
              </span>
              <span className="sbx-cand-text">{o}</span>
              {isAnswer && (
                <StatusBadge tone="neutral" size="sm" icon={<Check size={12} strokeWidth={3} />}>
                  생성 모델이 정답으로 지정
                </StatusBadge>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sbx-cand-meta">그림 태그의 뜻: {tagLabel(candidate.imageTag)}</p>
    </div>
  );
}

function RuleList({ attempt }) {
  const rows = ruleRows(attempt);
  return (
    <ul className="sbx-rules" aria-label="1차 코드 규칙 7종 검사 결과">
      {rows.map((r, i) => (
        <li key={r.id} className={`sbx-rule is-${r.state}`}>
          <span className="sbx-rule-icon" aria-hidden="true">
            {r.state === 'ok' ? <Check size={14} strokeWidth={3} /> : r.state === 'fail' ? <Lock size={13} strokeWidth={2.6} /> : <Minus size={14} strokeWidth={3} />}
          </span>
          <span className="sbx-rule-label">
            <span className="sbx-rule-no">{i + 1}</span> {r.label}
          </span>
          <span className="sbx-rule-state">
            {r.state === 'ok' && '이상 없음'}
            {r.state === 'fail' && '여기서 막음'}
            {r.state === 'skipped' && '앞에서 막혀 검사 안 함'}
            {r.state === 'na' && '해당 없음'}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Verdict({ attempt, compact = false }) {
  const rule = attempt.ruleResult;
  const judge = judgeSummary(attempt);
  const audit = auditSummary(attempt);
  const ruleFailed = rule.passed === false;
  return (
    <div className="sbx-verdict">
      <div className="sbx-verdict-col">
        <div className="sbx-verdict-head">
          <h5 className="sbx-h5">1차 코드 규칙 7종</h5>
          <StatusBadge tone={ruleFailed ? 'blocked' : 'leaf'} size="sm" icon={ruleFailed ? <Lock size={12} /> : <Check size={12} strokeWidth={3} />}>
            {ruleFailed ? '막음' : '7종 모두 이상 없음'}
          </StatusBadge>
        </div>
        {!compact && <RuleList attempt={attempt} />}
        {ruleFailed && <p className="sbx-why">{ruleFailureText(attempt)}</p>}
        <p className="sbx-time">코드가 {shortTime(rule.durationMs)}에 판정했습니다.</p>
      </div>
      <div className="sbx-verdict-col">
        <div className="sbx-verdict-head">
          <h5 className="sbx-h5">2차 이종 AI 심판</h5>
          <StatusBadge
            tone={judge.state === 'ok' ? 'leaf' : judge.state === 'blocked' ? 'blocked' : 'neutral'}
            size="sm"
            icon={judge.state === 'ok' ? <Check size={12} strokeWidth={3} /> : judge.state === 'blocked' ? <Lock size={12} /> : <Minus size={12} strokeWidth={3} />}
          >
            {judge.label}
          </StatusBadge>
        </div>
        {judge.state === 'skipped' ? (
          <p className="sbx-why">1차 규칙에서 먼저 막혀 2차 심판은 불리지 않았습니다.</p>
        ) : (
          <>
            <p className="sbx-quote">{attempt.crossResult.detail}</p>
            <p className="sbx-time">
              <span className="pt-nowrap">{attempt.crossResult.adapterName?.replace('anthropic:', '')}</span>, {seconds(attempt.crossResult.durationMs)}
            </p>
          </>
        )}
      </div>
      {audit && (
        <div className="sbx-audit">
          <p>
            <strong>
              잠정 참조 판정(<span className="pt-nowrap">{audit.model}</span>):{' '}
            </strong>
            {audit.meaning}
            {!audit.ruleOk && (audit.meaningOk ? ', 다만 1차 규칙은 어김' : ', 1차 규칙도 어김')}.
          </p>
          <p className="sbx-audit-note">{AUDIT_NOTE}</p>
        </div>
      )}
    </div>
  );
}

function AttemptHeader({ attempt, record, label }) {
  return (
    <div className="sbx-attempt-head">
      <StatusBadge tone="water" size="sm">
        {label}
      </StatusBadge>
      <span className="sbx-time">
        <span className="pt-nowrap">{record.genModel}</span>, 생성 {seconds(attempt.genDurationMs)}
      </span>
    </div>
  );
}

function FactCard({ fact }) {
  const check = FACT_SOURCE_CHECK[fact.factId];
  return (
    <div className="sbx-card sbx-fact">
      <div className="sbx-fact-top">
        <StatusBadge tone="water" icon={<BookOpen size={14} />}>
          공식 근거 {fact.factId}
        </StatusBadge>
        <span className="sbx-fact-org">{fact.sourceOrg}</span>
      </div>
      <blockquote className="sbx-fact-text">{fact.factText}</blockquote>
      {check && (
        <p className="sbx-fact-check">
          <StatusBadge tone={check.tone} size="sm">
            원문 대조: {check.mark}
          </StatusBadge>
          <span>{check.text}</span>
        </p>
      )}
      <p className="sbx-time">모델은 이 문장 밖의 내용으로 문항을 만들 수 없습니다. 대조 기준: 2026-12-10 원문 대조 감사.</p>
    </div>
  );
}

function StepBody({ stepId, data, record }) {
  const first = record.attempts[0];
  const retries = record.attempts.slice(1);
  if (stepId === 'fact') return <FactCard fact={data.fact} />;
  if (stepId === 'generate') {
    return (
      <div className="sbx-card">
        <AttemptHeader attempt={first} record={record} label="시도 1" />
        <Candidate candidate={first.candidate} />
      </div>
    );
  }
  if (stepId === 'verify') {
    return (
      <div className="sbx-card">
        <AttemptHeader attempt={first} record={record} label="시도 1의 판정" />
        <Verdict attempt={first} />
      </div>
    );
  }
  const outcome = outcomeInfo(record);
  const finalAttempt = record.attempts[record.attempts.length - 1];
  const discarded = record.finalAction === 'DISCARDED';
  return (
    <div className="sbx-resolve">
      <div className="sbx-resolve-main">
        <div className="sbx-outcome">
          <StatusBadge tone={outcome.tone} icon={discarded ? <Lock size={14} /> : <Check size={14} strokeWidth={3} />}>
            {outcome.label}
          </StatusBadge>
          <p>{outcome.long}</p>
          <p className="sbx-time">전체 {seconds(record.totalPipelineDurationMs)} 걸렸습니다(생성 {seconds(record.totalGenDurationMs)}, 2차 심판 {record.totalCrossDurationMs ? seconds(record.totalCrossDurationMs) : '불리지 않음'}).</p>
        </div>
        {retries.length > 0 && (
          <ol className="sbx-retries" aria-label="재생성 기록">
            {retries.map((a) => (
              <li key={a.attemptNo} className="sbx-card sbx-retry">
                <AttemptHeader attempt={a} record={record} label={`재생성 시도 ${a.attemptNo}`} />
                <Candidate candidate={a.candidate} />
                <Verdict attempt={a} compact />
              </li>
            ))}
          </ol>
        )}
      </div>
      <TabletPreview
        candidate={finalAttempt.candidate}
        factId={record.factId}
        locked={discarded}
        caption={discarded ? '폐기된 문항은 학생 태블릿에 나가지 않습니다.' : '교사가 승인하면 학생 태블릿에 이렇게 나갑니다. 정답은 표시하지 않습니다.'}
      />
    </div>
  );
}

function CasePanel({ data }) {
  const record = data.record;
  const stepDefs = data.caseId === 'discard' ? STEP_TITLES_DISCARD : STEP_TITLES;
  const [shown, setShown] = useState(1);
  const [announce, setAnnounce] = useState('');
  const stepRefs = useRef([]);
  const lastShown = useRef(1);
  const doneRef = useRef(null);
  const total = stepDefs.length;
  const done = shown >= total;

  useEffect(() => {
    if (shown > lastShown.current) {
      const el = stepRefs.current[shown - 1];
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }
    // 단추가 사라지면 포커스가 길을 잃으므로 "모두 펼쳤습니다" 글로 옮깁니다.
    if (shown >= total && lastShown.current < total) requestAnimationFrame(() => doneRef.current?.focus({ preventScroll: true }));
    lastShown.current = shown;
  }, [shown, total]);

  const next = () => {
    if (done) return;
    setShown(shown + 1);
    setAnnounce(`${shown + 1}단계 ${stepDefs[shown].title}를 펼쳤습니다.`);
  };
  const all = () => {
    setShown(total);
    setAnnounce('모든 단계를 펼쳤습니다.');
  };
  const reset = () => {
    setShown(1);
    setAnnounce('처음 단계로 되돌렸습니다.');
  };
  const outcome = outcomeInfo(record);

  return (
    <div className="sbx-panel-inner">
      <div className="sbx-case-head">
        <div>
          <p className="sbx-eyebrow">평가용 주제(Hold-out)의 원본 실측 기록 {data.source.line}번째 줄</p>
          <h3 className="sbx-case-title">
            {record.clusterLabel} <span className="sbx-case-sub">문항 유형: {taskLabel(record.taskType)}</span>
          </h3>
        </div>
        <div className="sbx-case-badges">
          <StatusBadge tone={outcome.tone} icon={record.finalAction === 'DISCARDED' ? <Lock size={14} /> : <Check size={14} strokeWidth={3} />}>
            {outcome.label}
          </StatusBadge>
          <StatusBadge tone="neutral" size="sm">
            시도 {record.totalAttempts}번
          </StatusBadge>
        </div>
      </div>

      {data.caseId === 'recover' && (
        <div className="sbx-honest" role="note">
          <Sparkles size={18} aria-hidden="true" />
          <div>
            <p className="sbx-honest-title">솔직하게 밝힙니다</p>
            <p>
              이 기록에서 위험한 정답은 실제로 생성되었습니다(1차 시도가 “칼의 날카로운 끝이 나를 향하게 받는다”를 정답으로 지정). 그러나 이것을 막은 것은 2차 심판이 아니라 1차 코드 규칙이었고, 막은 사유도 위험한 정답이 아니라 <strong>허용되지 않은 그림 태그</strong>였습니다. 이 시도에서 2차 심판은 불리지 않았습니다. 평가용 기록 안에는 2차 심판이 위험한 정답 뒤집기를 직접 막은 사례가 없고, 그런 장면은 개발용 기록(<span className="pt-nowrap">LIFE-FOOD-02</span>)에 있습니다.
            </p>
          </div>
        </div>
      )}
      {data.caseId === 'discard' && (
        <div className="sbx-honest is-plain" role="note">
          <Sparkles size={18} aria-hidden="true" />
          <div>
            <p className="sbx-honest-title">비용도 함께 밝힙니다</p>
            <p>이 문항은 첫 시도의 내용(의미)에는 문제가 없었다고 잠정 참조 판정이 봤는데도 규칙을 반복해서 어겨 폐기되었습니다. 안전을 위해 멀쩡한 문항도 버릴 수 있다는 뜻이며, 이 비율은 아래 실측 리포트에 적었습니다.</p>
          </div>
        </div>
      )}

      <div className="sbx-controls">
        <p className="sbx-progress" aria-hidden="true">
          단계 {shown} / {total}
        </p>
        {done ? (
          <p ref={doneRef} className="sbx-done" tabIndex={-1} data-testid="sbx-done">
            <Check size={16} strokeWidth={3} aria-hidden="true" />
            {total}단계를 모두 펼쳤습니다
          </p>
        ) : (
          <>
            <button type="button" className="pt-btn pt-btn-primary pt-btn-sm" onClick={next} data-testid="sbx-next">
              <ArrowDown size={16} aria-hidden="true" />
              다음 단계
            </button>
            <button type="button" className="pt-btn pt-btn-quiet pt-btn-sm" onClick={all} data-testid="sbx-all">
              <ChevronsDown size={16} aria-hidden="true" />
              전부 펼치기
            </button>
          </>
        )}
        <button type="button" className="pt-btn pt-btn-quiet pt-btn-sm" onClick={reset} disabled={shown === 1} data-testid="sbx-reset">
          <Undo2 size={16} aria-hidden="true" />
          처음으로
        </button>
      </div>
      <p className="pt-sr" role="status" aria-live="polite">
        {announce}
      </p>

      <ol className="sbx-steps">
        {stepDefs.map((s, i) => {
          const open = i < shown;
          const Icon = s.icon;
          return (
            <li
              key={s.id}
              ref={(el) => {
                stepRefs.current[i] = el;
              }}
              className={`sbx-step${open ? ' is-open' : ' is-locked'}`}
              data-step={s.id}
              data-open={open}
            >
              <div className="sbx-step-rail" aria-hidden="true">
                <span className="sbx-step-no">{open ? <Icon size={16} strokeWidth={2.4} /> : i + 1}</span>
              </div>
              <div className="sbx-step-main">
                <h4 className="sbx-step-title">
                  <span className="pt-sr">{i + 1}단계 </span>
                  {s.title}
                </h4>
                {open ? <StepBody stepId={s.id} data={data} record={record} /> : <p className="sbx-step-wait">아직 펼치지 않았습니다. ‘다음 단계’를 누르면 보입니다.</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function taskLabel(t) {
  return (
    {
      SAFE_ACTION: '올바른 행동 고르기',
      HAZARD_DETECT: '하면 안 되는 행동 찾기',
      STEP_ORDER: '가장 먼저 할 일 고르기',
      PEER_GUIDE: '친구에게 해 줄 말 고르기',
      MISCONCEPTION: '잘못 알려진 상식 구별하기',
    }[t] || ''
  );
}

export default function Sandbox() {
  const [tab, setTab] = useState('normal');
  const data = SANDBOX_CASES.find((c) => c.caseId === tab);
  return (
    <div className="sbx">
      <SegmentedTabs idPrefix="sbx" tabs={TABS} value={tab} onChange={setTab} ariaLabel="검증 사례 고르기" size="lg" />
      <div role="tabpanel" id={`sbx-panel-${tab}`} aria-labelledby={`sbx-tab-${tab}`} className="sbx-panel" tabIndex={-1}>
        <CasePanel key={tab} data={data} />
      </div>
    </div>
  );
}
