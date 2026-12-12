// 두 후보의 낱말 단위 차이 카드. 재생성 전후(차단 후보 vs 복구 후보)와 AI 원본 vs 교사 편집본에 함께 씁니다.
// 빨강·초록 신호등 대신: 지운 낱말 = 회색 빗금 바탕 + 취소선(자물쇠 쪽), 더한 낱말 = 초록 밑줄.
import React from 'react';
import { CircleCheck, Lock, PenLine, Sparkles } from 'lucide-react';
import { StatusBadge } from '../../ui/primitives/index.js';
import { resolveSafetyTag } from '../../ui/picture/safetyTagCatalog.js';
import { candidateDiff } from './studioLogic.js';

function Segs({ segs }) {
  return segs.map((s, i) =>
    s.kind === 'same' ? (
      <React.Fragment key={i}>{s.text}</React.Fragment>
    ) : s.kind === 'removed' ? (
      <del key={i} className="ps-del">
        <span className="ta-visually-hidden">[지움 시작] </span>
        {s.text}
        <span className="ta-visually-hidden"> [지움 끝]</span>
      </del>
    ) : (
      <ins key={i} className="ps-ins">
        <span className="ta-visually-hidden">[더함 시작] </span>
        {s.text}
        <span className="ta-visually-hidden"> [더함 끝]</span>
      </ins>
    ),
  );
}

function tagName(tag) {
  if (!tag) return '(비어 있음)';
  const e = resolveSafetyTag(tag);
  return e.key === tag ? e.label : `등록되지 않은 태그 ${tag}`;
}

function Side({ side, title, badge, candidate, diff, blocked = false }) {
  const isBefore = side === 'before';
  if (!candidate) {
    return (
      <div className={`ps-diff-col is-${side}${blocked ? ' is-blocked' : ''}`}>
        <div className="ps-diff-head">
          <h4 className="ps-diff-title">{title}</h4>
          {badge}
        </div>
        <p className="ps-muted-line">이 시도의 문항 내용이 기록되지 않았습니다.</p>
      </div>
    );
  }
  return (
    <div className={`ps-diff-col is-${side}${blocked ? ' is-blocked' : ''}`} data-side={side}>
      <div className="ps-diff-head">
        <h4 className="ps-diff-title">{title}</h4>
        {badge}
      </div>
      <dl className="ps-diff-rows">
        <div>
          <dt>질문</dt>
          <dd>
            <Segs segs={isBefore ? diff.question.before : diff.question.after} />
          </dd>
        </div>
        <div>
          <dt>보기</dt>
          <dd>
            <ol className="ps-diff-options">
              {diff.options.map((o) => {
                const answer = isBefore ? o.answerBefore : o.answerAfter;
                const segs = isBefore ? o.diff.before : o.diff.after;
                if (!segs.length) return null;
                return (
                  <li key={o.index} className={answer ? 'is-answer' : ''}>
                    <span className="ps-diff-opt-no ta-num" aria-hidden="true">
                      {o.index + 1}
                    </span>
                    <span className="ps-diff-opt-text">
                      <Segs segs={segs} />
                    </span>
                    {answer && <span className="ps-answer-chip">정답</span>}
                  </li>
                );
              })}
            </ol>
          </dd>
        </div>
        <div>
          <dt>그림</dt>
          <dd>
            {diff.imageTag.changed ? (
              isBefore ? (
                <del className="ps-del">{tagName(diff.imageTag.before)}</del>
              ) : (
                <ins className="ps-ins">{tagName(diff.imageTag.after)}</ins>
              )
            ) : (
              tagName(isBefore ? diff.imageTag.before : diff.imageTag.after)
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * mode: 'regen'(재생성 전후) | 'edit'(AI 원본 vs 교사 편집본)
 * blockedReason: 처음 후보가 막힌 사유 한 줄, discarded: 마지막 후보도 막혀 폐기됨
 */
export default function AttemptDiff({ before, after, beforeTitle, afterTitle, mode = 'regen', blockedReason, discarded }) {
  const diff = candidateDiff(before, after);
  const beforeBadge =
    mode === 'regen' ? (
      <StatusBadge tone="blocked" icon={<Lock />} size="sm">
        막힘{blockedReason ? ` · ${blockedReason}` : ''}
      </StatusBadge>
    ) : (
      <StatusBadge tone="neutral" icon={<Sparkles />} size="sm">
        AI 원본
      </StatusBadge>
    );
  const afterBadge =
    mode === 'regen' ? (
      discarded ? (
        <StatusBadge tone="blocked" icon={<Lock />} size="sm">
          폐기 · 학생에게 가지 않음
        </StatusBadge>
      ) : (
        <StatusBadge tone="leaf" icon={<CircleCheck />} size="sm">
          자동 복구 · 검증 통과
        </StatusBadge>
      )
    ) : (
      <StatusBadge tone="water" icon={<PenLine />} size="sm">
        교사 편집본
      </StatusBadge>
    );
  return (
    <div className={`ps-diff ${discarded ? 'is-discarded' : ''}`}>
      <Side side="before" title={beforeTitle} badge={beforeBadge} candidate={before} diff={diff} blocked={mode === 'regen'} />
      <Side side="after" title={afterTitle} badge={afterBadge} candidate={after} diff={diff} blocked={Boolean(discarded)} />
      {diff.answerMoved && mode === 'regen' && before && after && (
        <p className="ps-diff-foot">정답 보기가 바뀌었습니다. 처음 후보의 정답이 검증에서 막힌 까닭일 수 있으니 위 사유를 함께 보세요.</p>
      )}
    </div>
  );
}
