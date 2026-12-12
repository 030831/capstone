// 인쇄 화면의 작은 공용 부품(불러오는 중·오류·빈 화면).
import React from 'react';
import { EmptyPanel, SkeletonBlock } from '../panels.jsx';

export function Loading({ text }) {
  return (
    <>
      <p className="ta-print-loading" role="status">
        <span className="ta-spinner" aria-hidden="true" />
        {text}
      </p>
      <SkeletonBlock height={200} />
    </>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="ta-error-box" role="alert">
      <div>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="ta-btn ta-btn-secondary" onClick={onRetry}>
            다시 불러오기
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyBox({ children, linkHref, linkText, illustration = 'items' }) {
  return (
    <EmptyPanel
      illustration={illustration}
      action={
        linkHref ? (
          <a className="ta-btn ta-btn-secondary" href={linkHref}>
            {linkText}
          </a>
        ) : null
      }
    >
      {children}
    </EmptyPanel>
  );
}
