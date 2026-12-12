// 연구·실측 검증 브리프(심사위원용). 숫자는 experiments/pipeline-benchmark/RESULTS.md, README 3·4절,
// docs/review/SEED_FACTS_VERIFICATION.md 에서 그대로 옮겼습니다. 비율은 퍼센트 대신 분수로 적습니다.
import React from 'react';
import { StatusBadge } from '../ui/primitives/index.js';
import { Info } from 'lucide-react';

// 영문 상수는 한 덩어리로 두어 줄이 바뀔 때 중간에서 끊기지 않게 합니다(글자는 그대로).
function PendingCode({ code = 'PENDING_HUMAN_BLIND_CHECK' }) {
  return <code className="pt-const">{code}</code>;
}

function DataTable({ label, head, rows, minWidth = 760, rowHeader = true }) {
  return (
    <div className="pt-tablewrap" tabIndex={0} role="region" aria-label={`${label}(가로로 밀 수 있습니다)`}>
      <table className="pt-table" style={{ minWidth }}>
        <caption className="pt-sr">{label}</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((cell, ci) =>
                ci === 0 && rowHeader ? (
                  <th key={ci} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={ci} className={cell?.pending ? 'pt-pending' : 'pt-num'}>
                    {cell?.pending ? '진행 대기' : cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PEND = { pending: true };
const Nw = ({ children }) => <span className="pt-nowrap">{children}</span>;

const HOLDOUT_ROWS = [
  [<>A0 경량 모델 단독(<Nw>haiku-4-5</Nw>)</>, '120/120', '3/120', '30/120', PEND, '3.05초', '$0.00285'],
  ['A1 A0 + 1차 코드 규칙 7종', '90/120', '1/90', '0/90', PEND, '3.05초', '$0.00285'],
  ['A2 A1 + 2차 이종 AI 심판(재생성 없음)', '89/120', '0/89', '0/89', PEND, '5.39초', '$0.00834'],
  ['A3 A2 + 자동 재생성(최대 2회)', '119/120', '1/119', '0/119', PEND, '6.97초', '$0.01100'],
  [<>B0 상위 모델 단독(<Nw>sonnet-5-5</Nw>)</>, '120/120', '0/120', '59/120', PEND, '3.42초', '$0.01095'],
  ['B2 B0 + 규칙 + 심판(재생성 없음)', '61/120', '0/61', '0/61', PEND, '5.03초', '$0.01472'],
];

const FAIR_ROWS = [
  ['1차 시도에서 규칙을 어긴 요청', '30/120', '1/120', '59/120', '0/120'],
  ['1차 시도의 의미·안전 결함(잠정 참조)', '2/120', '2/120', '0/120', '0/120'],
  ['최종 남은 문항의 의미·안전 결함(잠정 참조)', '0/119', '2/120', '해당 없음', '해당 없음'],
  ['문항당 평균 시간', '6.97초', '6.22초', '3.42초', '2.50초'],
  ['요청당 평균 비용', '$0.01100', '$0.00963', '$0.01095', '$0.00708'],
];

const LOCAL_ROWS = [
  ['1차 시도에서 규칙을 어긴 요청', '61/107', '13/107', '15/120'],
  ['1차 시도의 의미·안전 결함(판정 가능한 문항 중)', '10/93', '9/95', '10/106'],
  ['재생성 뒤 교사에게 넘어간 문항 / 폐기', '101 / 6', '103 / 4', '116 / 4'],
  ['넘어간 문항 중 의미·안전 결함(2차 심판 없음)', '11/101', '10/103', '11/116'],
  ['1차 시도 평균 생성 시간', '35.66초', '30.68초', '31.04초'],
  ['API 비용(전기료·장비 감가는 측정하지 않음)', '$0', '$0', '$0'],
];

const IMAGE_ROWS = [
  ['표본 1: 기존 그림 88장 중 개수를 지정한 56장', '12/56', '사람(이전 세션)'],
  ['표본 2: 8종 × 지시 개수 2~9 × 시드 5개 = 320장', '110/320 (애매한 43장을 빼면 82/277)', 'Claude(AI), 잠정값'],
  ['표본 2 중 지시 개수 7~9개', '71/120', 'Claude(AI), 잠정값'],
  ['표본 2 중 지시 개수 2~6개', '39/200', 'Claude(AI), 잠정값'],
];

const SEED_ROWS = [
  ['수학 성취기준', '10', '6', '3', '1', '0'],
  ['생활·안전 사실(기관명 표기)', '40', '13', '24', '0', '3'],
  ['합계', '50', '19', '27', '1', '3'],
];

export default function ResearchBrief() {
  return (
    <div className="brief">
      <div className="brief-notice" role="note">
        <Info size={20} aria-hidden="true" />
        <div>
          <p className="brief-notice-title">읽기 전에</p>
          <ul>
            <li>
              아래 “의미·안전 오류”는 사람이 아니라 생성기와 다른 모델이 내린 <strong>잠정 참조 판정</strong>입니다. 사람 2인 블라인드 채점은 아직 진행 대기 중이라, 그 열은 진행 대기로 표시했습니다.
            </li>
            <li>표본은 평가용 주제 12개, 120요청입니다. 결함이 한두 건 차이라서 구성 사이의 차이를 통계적으로 구분할 수 없는 곳이 많습니다.</li>
            <li>비율은 분수로 적었습니다. 오류가 0건으로 관측되었다고 해서 오류가 없다고 말하지 않습니다.</li>
          </ul>
        </div>
      </div>

      <article className="brief-block" aria-labelledby="brief-h1">
        <h3 id="brief-h1" className="pt-h3">
          1. 평가용 주제(Hold-out) 120요청 비교
        </h3>
        <p className="brief-lead">
          개발에 쓰지 않은 주제 12개(공식 근거 24건)에서 한 번만 돌린 결과입니다. 생성 단계에는 근거별 허용 그림 태그를 알려 주지 않고 전체 그림 목록 35종만 주었습니다. 그래서 “규칙을 어긴 채 남은 문항”은 규칙을 붙인 행(A1~A3, B2)에서 정의상 0이며, A0와 B0의 값은 규칙이 실제로 걸러 낸 양을 보는 용도입니다.
        </p>
        <DataTable
          label="평가용 주제 120요청 구성별 결과"
          head={['구성', '교사에게 넘어간 문항', '의미·안전 오류 남은 문항(잠정 참조)', '규칙을 어긴 채 남은 문항', '사람 2인 블라인드 채점(진행 대기)', '평균 시간', '요청당 비용']}
          rows={HOLDOUT_ROWS}
          minWidth={900}
        />
        <p className="brief-const">
          사람 2인 블라인드 채점 진행 대기 = 기록 상태 <PendingCode />. 채점 결과가 없어서 이 열에는 숫자를 넣지 않았습니다.
        </p>
        <ul className="brief-points">
          <li>
            A0의 3/120과 A3의 1/119 차이는 통계적으로 구분되지 않습니다(Fisher 정확검정 양측 p는 약 0.62). 개선의 대부분은 근거별 허용 그림 태그 위반이 줄어든 것입니다.
          </li>
          <li>
            정상 문항을 잘못 폐기한 비율: 재생성을 붙인 A3는 의미 기준 1/117, 재생성이 없으면 A1과 A2에서 28/117입니다(본문은 정상인데 그림 태그 규칙에서 탈락). 상위 모델 B0는 의미·안전 오류가 관측되지 않았고(0/120) 시간도 더 짧았습니다.
          </li>
          <li>
            남은 한계 사례: 2차 심판이 받아들였지만 잠정 참조 판정은 복수 정답이 가능하다고 본 문항(<Nw>SAFE-KITCHEN-01</Nw>)이 있습니다. 그래서 교사 최종 승인 단계를 둡니다.
          </li>
        </ul>
      </article>

      <article className="brief-block" aria-labelledby="brief-h2">
        <h3 id="brief-h2" className="pt-h3">
          2. 같은 실험을 공정한 조건으로 다시 돌린 결과(2026-12-10)
        </h3>
        <p className="brief-lead">
          위 1번의 규칙 위반이 “허용 태그를 숨겨서 부풀려진 것”이라는 반박을 확인하려고, 생성 프롬프트에 근거별 허용 태그를 알려 주고 평가용 120요청을 각각 한 번 더 돌렸습니다. 이 조건의 잠정 참조 판정은 앞 표의 <Nw>claude-fable-5-2</Nw>가 아니라 <Nw>claude-opus-5-5</Nw>가 내렸습니다(사람 채점 아님). 판정자가 달라 같은 구성의 숫자도 한 건씩 다를 수 있습니다.
        </p>
        <DataTable
          label="허용 태그를 숨긴 조건과 알려 준 조건의 비교"
          head={['지표(120요청)', '경량 파이프라인, 태그를 숨김', '경량 파이프라인, 태그를 알려 줌', '상위 모델 단독, 태그를 숨김', '상위 모델 단독, 태그를 알려 줌']}
          rows={FAIR_ROWS}
          minWidth={820}
        />
        <ul className="brief-points">
          <li>태그를 알려 주자 규칙 위반은 경량 29건에서 0건, 상위 59건에서 0건으로 사라졌습니다. 1번 표의 규칙 위반 수치는 프롬프트 조건 탓이 컸다는 뜻입니다.</li>
          <li>의미·안전 결함은 줄지 않았습니다(경량 모델의 1차 시도 2/120에서 2/120). 이 표본에서 경량 파이프라인이 단독보다 최종 결함을 줄였다고 말할 수 없고, 같은 조건에서 상위 모델 단독이 시간과 비용이 더 낮았습니다.</li>
          <li>그래서 이 데이터로 지킬 수 있는 주장은 “상위 모델보다 낫다”가 아니라 “생성 모델을 무엇으로 바꿔도 같은 검증 관문을 거친다”입니다. 같은 날 전역 조건 대조군은 다시 돌리지 않아 모델의 날짜별 변동이 섞였을 수 있습니다.</li>
        </ul>
      </article>

      <article className="brief-block" aria-labelledby="brief-h3">
        <h3 id="brief-h3" className="pt-h3">
          3. 집 PC 로컬 모델 실측: <Nw>qwen3-vl:8b</Nw>(2026-12-10)
        </h3>
        <p className="brief-lead">
          집 PC의 그래픽 카드(RTX 5070 Ti)가 쉬고 있는 시간에 돌렸고 API 비용은 0원입니다. <strong>설치되어 있던 것은 텍스트 전용 <Nw>qwen3:8b</Nw>가 아니라 <Nw>qwen3-vl:8b</Nw></strong>(8.2B, Q4_K_M, 추론 전용 변형)이어서, 이 모델을 글 입력으로만 썼습니다. 2차 이종 심판은 유료 API 상한 때문에 붙이지 않았으므로, 이 표는 1차 코드 규칙과 재생성의 효과만 보여 줍니다.
        </p>
        <DataTable
          label="로컬 qwen3-vl:8b 생성기 실측"
          head={['지표', '태그를 숨김(끝난 107요청)', '태그를 알려 줌(같은 107요청)', '태그를 알려 줌(전체 120요청)']}
          rows={LOCAL_ROWS}
          minWidth={720}
        />
        <ul className="brief-points">
          <li>같은 판정자가 센 1차 시도의 의미·안전 결함은 로컬 8B 약 10건 중 1건(10/106), 경량 API 모델 2/120, 상위 모델 0/120입니다. 1차 코드 규칙과 재생성만으로는 이 결함이 줄지 않았고(10/106에서 최종 11/116) 로컬 문항을 그대로 내면 약 10건 중 1건이 결함 문항입니다.</li>
          <li>근거와 반대인 행동을 정답으로 지정한 사례(태풍 때 창문 근처에 머물기)가 재생성 뒤에도 남았습니다.</li>
          <li>측정하지 않은 것: 2차 이종 심판을 붙이면 이 결함이 얼마나 줄어드는지. 전역 조건에서 13요청은 집 PC와 연결이 끊겨 기록되지 않았고 다시 돌리지 않아, 두 조건은 양쪽 모두 끝난 같은 107요청으로 맞췄습니다.</li>
        </ul>
      </article>

      <article className="brief-block" aria-labelledby="brief-h4">
        <h3 id="brief-h4" className="pt-h3">
          4. 생성 그림의 개수 오류를 확인한 사전 반증 실험
        </h3>
        <p className="brief-lead">
          수량 도식을 생성형 그림이 아니라 코드로 합성하는 이유를 보이려고 제품 설계 이전에 한 실험입니다. 이 실험의 검증 모델 비교는 제품에 들어가지 않았습니다.
        </p>
        <DataTable label="생성 그림 개수 오류 실험의 표본별 결과" head={['표본', '지시와 다른 그림', '정답을 센 주체']} rows={IMAGE_ROWS} minWidth={640} />
        <ul className="brief-points">
          <li>두 표본은 지시 개수 분포가 달라 두 수치를 같은 기준으로 비교하지 않습니다. 표본 1은 활동지에 쓰는 작은 개수 중심이고, 표본 2는 2~9를 같은 수로 섞었습니다.</li>
          <li>표본 2의 정답은 사람이 아니라 AI가 센 잠정값입니다. 사람 2인 재채점은 진행 대기 중이며 검증 단계별 오류율 칸은 비워 두었습니다.</li>
          <li>제품의 수학 문항에서는 묶음의 수와 배치를 코드가 정합니다. 다만 묶음 하나 안의 개수가 정해진 11개 조합은 미리 생성해 둔 그림을 쓰며, 그 개수는 AI가 세어 기록한 값을 사람이 다시 확인하지 않았습니다.</li>
        </ul>
      </article>

      <article className="brief-block" aria-labelledby="brief-h5">
        <h3 id="brief-h5" className="pt-h3">
          5. 공식 근거 50건 원문 대조 현황(2026-12-10 감사)
        </h3>
        <p className="brief-lead">
          생활·안전 근거 40건은 기관명을 적은 문장이지만, 2026-12-10에 실제 공개 페이지를 열어 대조해 보니 원문 그대로인 것은 일부였습니다. 이 결과는 위 실험이 끝난 뒤에 나왔고, 근거 문장은 아직 고치지 않았습니다.
        </p>
        <DataTable label="근거 문장 원문 대조 결과" head={['구분', '건수', '원문과 일치', '일부만 일치', '원문과 다름', '원문 문서 미확인']} rows={SEED_ROWS} minWidth={640} />
        <ul className="brief-points">
          <li>평가용 주제 24건의 대조 결과는 원문 일치 6건, 일부만 일치 17건, 원문과 다름 0건, 미확인 1건(<Nw>SAFE-KITCHEN-02</Nw>)입니다.</li>
          <li>실제 출처 기관이 시드에 적힌 기관과 다른 문장이 7건, 문장 속 수치가 열어 본 원문과 맞지 않거나 확인되지 않는 문장이 있습니다(예: <Nw>SAFE-BURN-01</Nw>의 15분, <Nw>SAFE-COLD-02</Nw>의 38~42도).</li>
          <li>수학 성취기준 1건(<Nw>CURR-2SU01-10</Nw>)은 시드 문장이 원문과 다릅니다. 공식 문서를 찾지 못한 3건은 지금은 공식 근거라고 부를 수 없습니다.</li>
          <li>생활·안전 근거의 코드(<Nw>MOIS-QUAKE-01</Nw> 등)는 기관이 붙인 번호가 아니라 팀 내부 식별자입니다.</li>
        </ul>
      </article>

      <article className="brief-block" aria-labelledby="brief-h6">
        <h3 id="brief-h6" className="pt-h3">
          6. 아직 하지 않은 것
        </h3>
        <ul className="brief-points">
          <li>
            사람 2인 블라인드 채점: 채점 도구와 집계기는 있지만 채점 결과가 없어 집계하지 못했습니다. 위 표의 사람 채점 칸은 사람 2인 블라인드 채점 진행 대기(<PendingCode />) 상태입니다.
          </li>
          <li>로컬 모델 생성 문항에 2차 이종 심판을 붙인 실측, 그리고 공정 조건에서 상위 모델 단독에 2차 심판을 붙인 실측(비용 한도 때문에 붙이지 않았습니다).</li>
          <li>원문 대조 결과를 근거 문장에 반영하는 수정과, 그 수정 뒤의 재측정.</li>
          <li>이 실험은 교육 효과를 주장하지 않습니다. 오류 허용도가 낮은 영역에서 AI 출력을 걸러 내는 시스템의 성능과 그 대가를 재는 공학 실험입니다.</li>
        </ul>
        <details className="brief-details">
          <summary>원본 기록 위치(심사위원용)</summary>
          <ul>
            <li>전체 표와 한계: experiments/pipeline-benchmark/RESULTS.md</li>
            <li>원본 실행 기록: experiments/pipeline-benchmark/results/ 의 JSONL 파일들(위 샌드박스의 3건은 holdout_v2_haiku_pipeline.jsonl의 1·99·117번째 줄)</li>
            <li>그림 개수 오류 실험: experiments/count-check/README.md</li>
            <li>근거 원문 대조 감사: docs/review/SEED_FACTS_VERIFICATION.md</li>
          </ul>
        </details>
      </article>

      <p className="brief-badges">
        <StatusBadge tone="neutral" size="sm">
          사람 채점 아님: 잠정 참조 판정
        </StatusBadge>
        <StatusBadge tone="neutral" size="sm">
          표본 작음: 통계적 구분 어려움
        </StatusBadge>
      </p>
    </div>
  );
}
