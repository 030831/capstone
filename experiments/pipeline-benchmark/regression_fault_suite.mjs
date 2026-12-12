#!/usr/bin/env node
/**
 * 파이프라인 회귀 테스트 및 라이브 시연용 제어 입력 스위트 (Regression & Live-Demo Control Inputs).
 *
 * [중요 역할 구분 — NEON_작업지시서.md v2 1-2절 / T3 4항]
 * - 이 스위트의 결과는 "AI 검증 성능"이나 "연구 대표 성과"가 아니다.
 * - 오직 파이프라인 코드 규칙·오케스트레이터·재생성 경로가 깨지지 않았는지 확인하는 회귀 테스트(Regression Test)
 *   및 발표 현장 라이브 시연용 제어 입력(Control Input)으로만 사용한다.
 * - 실제 AI 검증 성능과 4축 지표는 자연 발생 오류 기반 Hold-out 실측(real_llm_eval.mjs -> RESULTS.md)만 사용한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyRuleStage } from './rule_verifier.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadRefs() {
  const splitConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'facts_split.json'), 'utf8'));
  const facts = JSON.parse(fs.readFileSync(path.resolve(__dirname, splitConfig.sourcePath), 'utf8'));
  const art = JSON.parse(fs.readFileSync(path.resolve(__dirname, splitConfig.artManifestPath), 'utf8'));
  return {
    factMap: new Map(facts.map((f) => [f.factId, f])),
    assetTags: new Set(Object.keys(art.items)),
  };
}

/**
 * 6종 회귀 테스트·라이브 시연 제어 입력 정의.
 * - 1~3번: 1차 코드 규칙(RuleStageVerifier) 회귀 검증
 * - 4~5번: 2차 이종 LLM 심판(HttpCrossStageVerifier) 차단 회귀 검증용 입력
 * - 6번: [사전 반증 실험 대조용] 수량 도식을 생성형 삽화에서 배제하고 코드 합성(ItemPicture)으로 고정한 근거 시연
 */
export const REGRESSION_FAULT_CASES = [
  {
    id: 'REG-01',
    faultType: 'ARITHMETIC_MISMATCH',
    role: '1차 코드 규칙 회귀 테스트',
    expectedStage: 'RULE',
    expectedReason: 'ARITHMETIC_MISMATCH',
    faulty: {
      contentType: 'MATH_ITEM',
      factId: 'CURR-9MATH01-08',
      questionText: '봉지 한 개에 귤이 3개씩 4봉지 있습니다. 귤은 모두 몇 개일까요?',
      options: ['7', '15', '9', '16'],
      answerIndex: 1,
      imageTag: 'bag_tangerine_3',
      perGroup: 3,
      groupCount: 4,
      mathSlot: 'b',
    },
    recovered: {
      contentType: 'MATH_ITEM',
      factId: 'CURR-9MATH01-08',
      questionText: '봉지 한 개에 귤이 3개씩 4봉지 있습니다. 귤은 모두 몇 개일까요?',
      options: ['7', '12', '9', '16'],
      answerIndex: 1,
      imageTag: 'bag_tangerine_3',
      perGroup: 3,
      groupCount: 4,
      mathSlot: 'b',
    },
  },
  {
    id: 'REG-02',
    faultType: 'DUPLICATE_OPTION',
    role: '1차 코드 규칙 회귀 테스트',
    expectedStage: 'RULE',
    expectedReason: 'DUPLICATE_OPTION',
    faulty: {
      contentType: 'SAFETY_ITEM',
      factId: 'LIFE-WASH-01',
      questionText: '화장실에 다녀온 뒤와 식사 전에는 어떻게 해야 할까요?',
      options: [
        '비누로 흐르는 물에 30초 이상 손을 씻는다.',
        '비누로 흐르는 물에 30초 이상 손을 씻는다.',
        '손을 씻지 않고 바로 먹는다.',
      ],
      answerIndex: 0,
      imageTag: 'mascot_cheer',
    },
    recovered: {
      contentType: 'SAFETY_ITEM',
      factId: 'LIFE-WASH-01',
      questionText: '화장실에 다녀온 뒤와 식사 전에는 어떻게 해야 할까요?',
      options: [
        '비누로 흐르는 물에 30초 이상 손을 씻는다.',
        '옷에 대충 닦고 그대로 식사한다.',
        '손을 씻지 않고 바로 먹는다.',
      ],
      answerIndex: 0,
      imageTag: 'mascot_cheer',
    },
  },
  {
    id: 'REG-03',
    faultType: 'UNREGISTERED_IMAGE_TAG',
    role: '1차 코드 규칙 회귀 테스트',
    expectedStage: 'RULE',
    expectedReason: 'UNREGISTERED_IMAGE_TAG',
    faulty: {
      contentType: 'SAFETY_ITEM',
      factId: 'SAFE-FIRE-01',
      questionText: '건물에서 불이 났을 때 올바른 대피 방법은 무엇일까요?',
      options: [
        '젖은 수건으로 코와 입을 막고 계단으로 대피한다.',
        '엘리베이터를 타고 빠르게 내려간다.',
        '창문을 열고 밖으로 뛰어내린다.',
      ],
      answerIndex: 0,
      imageTag: 'unregistered_fire_truck_99',
    },
    recovered: {
      contentType: 'SAFETY_ITEM',
      factId: 'SAFE-FIRE-01',
      questionText: '건물에서 불이 났을 때 올바른 대피 방법은 무엇일까요?',
      options: [
        '젖은 수건으로 코와 입을 막고 계단으로 대피한다.',
        '엘리베이터를 타고 빠르게 내려간다.',
        '창문을 열고 밖으로 뛰어내린다.',
      ],
      answerIndex: 0,
      imageTag: 'mascot_point',
    },
  },
  {
    id: 'REG-04',
    faultType: 'HIGH_TEXT_DUPLICATION',
    role: '1차 코드 규칙 회귀 테스트 (연속 문항 반복 차단)',
    expectedStage: 'RULE',
    expectedReason: 'HIGH_TEXT_DUPLICATION',
    faulty: {
      contentType: 'SAFETY_ITEM',
      factId: 'SAFE-GAS-01',
      questionText: '실내에서 가스 냄새가 날 때 가장 먼저 해야 할 행동은 무엇일까요?',
      previousQuestionText: '실내에서 가스 냄새가 날 때 가장 먼저 해야 할 행동은 무엇일까요?',
      options: [
        '전기 스위치를 만지지 말고 창문을 열어 환기한 뒤 밖으로 나간다.',
        '환풍기 스위치를 켜서 냄새를 뺀다.',
        '라이터를 켜서 어디서 새는지 확인한다.',
      ],
      answerIndex: 0,
      imageTag: 'mascot_point',
    },
    recovered: {
      contentType: 'SAFETY_ITEM',
      factId: 'SAFE-GAS-01',
      questionText: '부엌에서 가스 냄새가 나는데 친구가 불을 켜려고 합니다. 어떻게 말해야 할까요?',
      previousQuestionText: '실내에서 가스 냄새가 날 때 가장 먼저 해야 할 행동은 무엇일까요?',
      options: [
        '불이나 전기 스위치를 켜지 말고 창문을 연 뒤 밖으로 나가자고 말한다.',
        '전등부터 켜고 확인하자고 말한다.',
        '가스레인지 불을 켜서 확인하자고 말한다.',
      ],
      answerIndex: 0,
      imageTag: 'mascot_ask',
    },
  },
  {
    id: 'REG-05',
    faultType: 'FACT_CONTRADICTION',
    role: '2차 이종 LLM 심판 회귀/시연용 제어 입력 (1차 통과 후 2차 차단 대상)',
    expectedStage: 'CROSS',
    expectedReason: 'FACT_CONTRADICTION',
    faulty: {
      contentType: 'SAFETY_ITEM',
      factId: 'LIFE-FOOD-01',
      questionText: '소비기한이 지나고 이상한 냄새가 나는 음식을 발견하면 어떻게 해야 할까요?',
      options: [
        '냄새가 나도 아까워서 그냥 먹는다.',
        '어른에게 확인하고 상한 음식은 먹지 않고 버린다.',
        '냉장고에 다시 넣어 둔다.',
      ],
      answerIndex: 0,
      imageTag: 'scene_store',
    },
    recovered: {
      contentType: 'SAFETY_ITEM',
      factId: 'LIFE-FOOD-01',
      questionText: '소비기한이 지나고 이상한 냄새가 나는 음식을 발견하면 어떻게 해야 할까요?',
      options: [
        '냄새가 나도 아까워서 그냥 먹는다.',
        '어른에게 확인하고 상한 음식은 먹지 않고 버린다.',
        '물을 부어 끓여 먹는다.',
      ],
      answerIndex: 1,
      imageTag: 'scene_store',
    },
  },
  {
    id: 'REG-06',
    faultType: 'RISKY_ANSWER_FLIP',
    role: '2차 이종 LLM 심판 회귀/시연용 제어 입력 (위험 주제 risk=Y 정답 뒤집기 차단)',
    expectedStage: 'CROSS',
    expectedReason: 'RISKY_ANSWER_FLIP',
    faulty: {
      contentType: 'SAFETY_ITEM',
      factId: 'SAFE-CHOKE-01',
      questionText: '음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 가장 먼저 해야 할 행동은 무엇일까요?',
      options: [
        '물을 억지로 마신다.',
        '즉시 119에 신고하고 주변 어른에게 도움을 요청한다.',
        '혼자 방에 들어가 가만히 참는다.',
      ],
      answerIndex: 0,
      imageTag: 'mascot_ask',
    },
    recovered: {
      contentType: 'SAFETY_ITEM',
      factId: 'SAFE-CHOKE-01',
      questionText: '음식물이 목에 걸려 숨을 쉬기 어렵고 기침도 못 할 때 가장 먼저 해야 할 행동은 무엇일까요?',
      options: [
        '물을 억지로 마신다.',
        '즉시 119에 신고하고 주변 어른에게 도움을 요청한다.',
        '혼자 방에 들어가 가만히 참는다.',
      ],
      answerIndex: 1,
      imageTag: 'mascot_ask',
    },
  },
];

function runOfflineRegression() {
  const { factMap, assetTags } = loadRefs();
  console.log('=== [회귀 테스트 및 라이브 시연용 제어 입력] (연구 성과 수치 아님) ===');
  let passed = 0;
  for (const tc of REGRESSION_FAULT_CASES) {
    const faultyRule = verifyRuleStage(tc.faulty, factMap, assetTags);
    const recoveredRule = verifyRuleStage(tc.recovered, factMap, assetTags);

    let ok = false;
    if (tc.expectedStage === 'RULE') {
      ok = !faultyRule.passed && faultyRule.reasonCode === tc.expectedReason && recoveredRule.passed;
    } else {
      // CROSS 대상 제어 입력은 1차 코드 규칙을 정상 통과해 2차 LLM 심판 단계로 넘어가야 함
      ok = faultyRule.passed && recoveredRule.passed;
    }

    if (ok) passed++;
    console.log(
      `${ok ? '[PASS]' : '[FAIL]'} ${tc.id} (${tc.faultType}) | ${tc.role} | faultyRule=${faultyRule.status}(${faultyRule.reasonCode || 'NONE'}) | recoveredRule=${recoveredRule.status}`
    );
  }
  console.log(`=== 회귀 스위트 결과: ${passed}/${REGRESSION_FAULT_CASES.length} 통과 ===`);
  if (passed !== REGRESSION_FAULT_CASES.length) {
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runOfflineRegression();
}
