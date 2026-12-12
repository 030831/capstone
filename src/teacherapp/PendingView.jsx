// 아직 붙이지 않은 메뉴(오늘·학생·활동·인쇄)의 빈 화면. 무엇이 들어올지와 지금 할 수 있는 일을 적습니다.
import React from 'react';
import { ShieldCheck } from 'lucide-react';

const PENDING = {
  today: {
    title: '오늘',
    what: '수업 중에 학생마다 지금 푸는 문항과 도움 도장을 한 줄씩 보는 화면입니다.',
  },
  students: {
    title: '학생',
    what: '학생 한 명의 기록 격자(혼·말·시 도장)와 회차를 보는 화면입니다.',
  },
  activities: {
    title: '활동',
    what: '문항 묶음을 학생 화면 모양 그대로 보고 학생에게 활동을 주는 화면입니다.',
  },
  print: {
    title: '인쇄',
    what: '종이 활동지, 학생 입장 카드, 회차 기록을 A4로 인쇄하는 화면입니다.',
  },
  settings: {
    title: '설정',
    what: '계정과 학급 설정 화면입니다.',
  },
};

export default function PendingView({ view }) {
  const info = PENDING[view] || PENDING.today;
  return (
    <section className="ta-page" aria-labelledby="ta-pending-title">
      <header className="ta-page-head">
        <h1 id="ta-pending-title" className="ta-page-title">
          {info.title}
        </h1>
      </header>
      <div className="ta-empty">
        <p className="ta-empty-text">{info.what} 이 화면은 다음 작업에서 붙입니다.</p>
        <p className="ta-empty-text">
          지금은 검증·출제 화면에서 공식 근거로 생활·안전 문항을 만들고, 검증을 통과한 문항을 승인해 학급에 낼 수 있습니다.
        </p>
        <a className="ta-btn ta-btn-secondary" href="#/pipeline">
          <ShieldCheck size={18} aria-hidden="true" />
          검증·출제로 가기
        </a>
      </div>
    </section>
  );
}
