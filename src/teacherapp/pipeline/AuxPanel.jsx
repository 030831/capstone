// 보조 영역: 회귀 테스트용 고장 주입 시연(문항·안전 5종) + 사전 반증 실험 요약 안내. 접어 둘 수 있습니다(기본은 펼침).
// 생성 삽화 개수 불일치 입고(ILLUSTRATION_COUNT_MISMATCH)는 제품에서 뺀 경로라 버튼이 없습니다.
import React, { useState } from 'react';
import { ChevronDown, FlaskConical, Wrench } from 'lucide-react';
import { FAULT_BUTTONS } from '../pipelineLabels.js';

export default function AuxPanel({ busyFault, disabled, onInject }) {
  const [open, setOpen] = useState(true);
  return (
    <section className={`ps-aux ${open ? 'is-open' : ''}`} aria-labelledby="ta-fault-title">
      <h2 className="ps-aux-heading">
        <button
          type="button"
          id="ta-fault-title"
          className="ps-aux-toggle"
          aria-expanded={open}
          aria-controls="ps-aux-body"
          onClick={() => setOpen((v) => !v)}
        >
          <Wrench size={16} aria-hidden="true" />
          <span>회귀 테스트용 고장 주입 시연</span>
          <span className="ps-aux-count ta-num">{FAULT_BUTTONS.length}종</span>
          <ChevronDown size={18} aria-hidden="true" className="ps-aux-chev" />
        </button>
      </h2>
      <div id="ps-aux-body" className="ps-aux-body" hidden={!open}>
        <div className="ps-aux-fault">
          <p className="ps-aux-text">
            일부러 틀리게 만든 문항을 넣어 검증 계층이 막고 다시 만드는지 확인합니다. 연구 성과가 아니라 파이프라인이 고장 나지 않았는지 보는 제어 입력입니다.
          </p>
          <ul className="ps-fault-list">
            {FAULT_BUTTONS.map((f) => (
              <li key={f.value}>
                <button
                  type="button"
                  className="ps-fault-btn"
                  disabled={disabled}
                  onClick={() => onInject(f.value)}
                  data-fault={f.value}
                >
                  <span className="ps-fault-name">{busyFault === f.value ? '넣는 중입니다' : f.label}</span>
                  <span className="ps-fault-stage">{f.stage}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <aside className="ps-aux-note" aria-labelledby="ta-ablation-title" data-testid="ablation-card">
          <h3 id="ta-ablation-title" className="ps-aux-note-title">
            <FlaskConical size={16} aria-hidden="true" />
            사전 반증 실험 요약
          </h3>
          <p className="ps-aux-text">
            개수 지정 56장 중 12장(21%)·320장(잠정 34.4%, 7개 이상 59%) 수량 오류 실측에 따라 수량 도식은 100% 코드 합성(ItemPicture) 단일 경로로 설계했습니다.
          </p>
          <p className="ps-aux-small">
            두 실험은 조건이 다릅니다. 56장은 활동지에 쓰는 작은 개수 중심, 320장은 개수 2~9 균등이며 320장 수치는 사람 재채점 전 잠정값입니다. 그래서 생성 그림의 개수를 검사하는 입고 단계는 제품에 두지 않습니다.
          </p>
        </aside>
      </div>
    </section>
  );
}
