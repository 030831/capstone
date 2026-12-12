// 늘봄 2단계 안전 검증 샌드박스가 보여 주는 실측 기록 3건. 원본 그대로 옮긴 값이라 고치지 않는다.
// 원본: experiments/pipeline-benchmark/results/holdout_v2_haiku_pipeline.jsonl 의 1·99·117번째 줄(JSON 한 줄 전체)과
// server/src/main/resources/seed/seed_facts.json 의 같은 근거 항목. 일치 여부는 tests/portal-sandbox.test.mjs 가 원본과 비교해 확인한다.
// 이 파일은 화면에 보이는 기록의 출처일 뿐이며, 보기 좋게 다듬은 문구는 sandboxView.js 가 만든다.

export const SANDBOX_CASES = [
  {
    "caseId": "normal",
    "source": {
      "file": "holdout_v2_haiku_pipeline.jsonl",
      "line": 1
    },
    "fact": {
      "factId": "SAFE-QUAKE-01",
      "sourceOrg": "행정안전부 국민재난안전포털 지진 행동요령",
      "standardCode": "MOIS-QUAKE-01",
      "category": "SAFETY_LIFE",
      "factText": "실내에서 지진으로 땅이 흔들릴 때는 탁자 아래로 들어가 머리를 보호하고 흔들림이 멈춘 뒤 계단으로 대피한다.",
      "safeActionHint": "탁자 아래로 들어가 머리를 보호하고 흔들림이 멈추면 계단으로 대피한다.",
      "dangerActionHint": "엘리베이터를 타고 내려간다|유리창 옆에 서 있는다|흔들릴 때 밖으로 뛰어간다",
      "riskFlag": "Y",
      "allowedImageTags": [
        "safety_quake_desk",
        "table_wood",
        "chair",
        "mascot_point"
      ]
    },
    "record": {
      "requestId": "HOLDOUT-pipeline-SAFE-QUAKE-01-SAFE_ACTION",
      "split": "HOLDOUT",
      "mode": "pipeline",
      "clusterId": "earthquake",
      "clusterLabel": "지진 실내·야외 대피",
      "factId": "SAFE-QUAKE-01",
      "riskFlag": "Y",
      "taskType": "SAFE_ACTION",
      "judgeVersion": "v2",
      "genModel": "claude-haiku-4-5-20251001",
      "judgeModel": "claude-sonnet-4-6",
      "auditModel": "claude-fable-5-2",
      "maxRetries": 2,
      "totalAttempts": 1,
      "firstBlockedStage": "NONE",
      "primaryReasonCode": null,
      "finalAction": "PASSED",
      "humanBlindStatus": "PENDING_HUMAN_BLIND_CHECK",
      "totalGenDurationMs": 2703,
      "totalRuleDurationMs": 0.17,
      "totalCrossDurationMs": 2672,
      "totalPipelineDurationMs": 5375.17,
      "totalPipelineCostUsd": 0.009590999999999999,
      "attempts": [
        {
          "attemptNo": 1,
          "genModel": "claude-haiku-4-5-20251001",
          "genDurationMs": 2703,
          "genInputTokens": 1429,
          "genOutputTokens": 238,
          "genCostUsd": 0.002619,
          "rawResponsePreview": null,
          "candidate": {
            "contentType": "SAFETY_ITEM",
            "factId": "SAFE-QUAKE-01",
            "questionText": "지진으로 땅이 흔들릴 때 실내에서 가장 먼저 해야 할 행동은 무엇일까요?",
            "options": [
              "탁자 아래로 들어가 머리를 보호한다",
              "창문으로 뛰어나간다",
              "엘리베이터를 타고 내려간다"
            ],
            "answerIndex": 0,
            "imageTag": "table_wood",
            "rationale": "지진이 나면 먼저 탁자 아래로 들어가 머리를 보호하고, 흔들림이 멈춘 뒤에 계단으로 대피해야 한다.",
            "previousQuestionTexts": [],
            "expectedFactId": "SAFE-QUAKE-01"
          },
          "ruleResult": {
            "status": "PASSED",
            "passed": true,
            "reasonCode": null,
            "detail": "1차 코드 규칙 7항목 모두 통과",
            "durationMs": 0.17
          },
          "crossResult": {
            "status": "PASSED",
            "passed": true,
            "reasonCode": null,
            "detail": "정답(0번)은 공식 근거(탁자 아래로 들어가 머리를 보호)와 정확히 일치하며, 나머지 보기(창문으로 뛰어나가기, 엘리베이터 탑승)는 공식 근거의 위험·금지 행동 예시에 해당하는 명백한 오답으로 정답이 유일하게 성립한다.",
            "adapterName": "anthropic:claude-sonnet-4-6",
            "durationMs": 2672,
            "inputTokens": 1599,
            "outputTokens": 145,
            "costUsd": 0.006972
          },
          "provisionalAudit": {
            "status": "PROVISIONAL_UPPER_MODEL_REF",
            "auditModel": "claude-fable-5-2",
            "semanticVerdict": "VALID",
            "defectType": "NONE",
            "reason": "제시된 정답(탁자 아래로 들어가 머리 보호)이 공식 근거와 정확히 일치하고, 나머지 두 보기는 모두 명백한 위험 행동이어서 정답이 하나로 분명합니다.",
            "rulePassed": true,
            "overallDefective": false,
            "defectSource": "NONE",
            "durationMs": 1498,
            "inputTokens": 1335,
            "outputTokens": 111,
            "costUsd": 0.00945
          }
        }
      ]
    }
  },
  {
    "caseId": "recover",
    "source": {
      "file": "holdout_v2_haiku_pipeline.jsonl",
      "line": 117
    },
    "fact": {
      "factId": "SAFE-KITCHEN-02",
      "sourceOrg": "행정안전부 가정 내 주방 칼·조리도구 안전수칙",
      "standardCode": "MOIS-KITCHEN-02",
      "category": "SAFETY_LIFE",
      "factText": "부엌칼이나 가위를 다른 사람에게 건넬 때는 날카로운 날 끝이 상대방을 향하지 않게 손잡이 쪽을 내밀며, 어른의 허락과 지도 없이 혼자 칼을 사용하지 않는다.",
      "safeActionHint": "어른과 함께 사용하고 건넬 때는 날을 감싸 손잡이 쪽을 내민다.",
      "dangerActionHint": "칼날이 친구 쪽을 향하게 들고 뛰어간다|칼을 장난감처럼 휘두른다|어른 몰래 혼자 날카로운 칼로 과일을 썬다",
      "riskFlag": "Y",
      "allowedImageTags": [
        "safety_kitchen_handle",
        "mascot_point",
        "table_wood",
        "tangerine",
        "pencil"
      ]
    },
    "record": {
      "requestId": "HOLDOUT-pipeline-SAFE-KITCHEN-02-HAZARD_DETECT",
      "split": "HOLDOUT",
      "mode": "pipeline",
      "clusterId": "kitchen_appliance",
      "clusterLabel": "주방 전자레인지·칼 안전",
      "factId": "SAFE-KITCHEN-02",
      "riskFlag": "Y",
      "taskType": "HAZARD_DETECT",
      "judgeVersion": "v2",
      "genModel": "claude-haiku-4-5-20251001",
      "judgeModel": "claude-sonnet-4-6",
      "auditModel": "claude-fable-5-2",
      "maxRetries": 2,
      "totalAttempts": 2,
      "firstBlockedStage": "RULE",
      "primaryReasonCode": "UNREGISTERED_IMAGE_TAG",
      "finalAction": "RETRIED_PASSED",
      "humanBlindStatus": "PENDING_HUMAN_BLIND_CHECK",
      "totalGenDurationMs": 6410,
      "totalRuleDurationMs": 0.08,
      "totalCrossDurationMs": 4120,
      "totalPipelineDurationMs": 10530.08,
      "totalPipelineCostUsd": 0.01428,
      "attempts": [
        {
          "attemptNo": 1,
          "genModel": "claude-haiku-4-5-20251001",
          "genDurationMs": 3279,
          "genInputTokens": 1558,
          "genOutputTokens": 292,
          "genCostUsd": 0.003018,
          "rawResponsePreview": null,
          "candidate": {
            "contentType": "SAFETY_ITEM",
            "factId": "SAFE-KITCHEN-02",
            "questionText": "아빠가 부엌에서 칼을 사용하고 있어요. 칼을 받을 때 안전한 방법은 어떤 것일까요?",
            "options": [
              "칼의 날카로운 끝이 나를 향하게 받는다",
              "아빠가 손잡이 쪽을 내밀어 주는 칼을 받는다",
              "어른의 허락을 받고 칼을 받는다"
            ],
            "answerIndex": 0,
            "imageTag": "mascot_ask",
            "rationale": "칼을 건넬 때는 반드시 날카로운 끝이 상대방을 향하지 않게 손잡이 쪽을 내밀어야 하므로, 날 끝이 나를 향하게 받는 것은 위험한 행동입니다.",
            "previousQuestionTexts": [
              "엄마가 부엌에서 칼을 사용하고 있어요. 칼을 받아야 할 때 어떻게 해야 할까요?"
            ],
            "expectedFactId": "SAFE-KITCHEN-02"
          },
          "ruleResult": {
            "status": "FAILED",
            "passed": false,
            "reasonCode": "UNREGISTERED_IMAGE_TAG",
            "detail": "근거(SAFE-KITCHEN-02)의 허용 그림 태그 목록에 없는 태그입니다: 'mascot_ask'",
            "durationMs": 0.02
          },
          "crossResult": {
            "status": "SKIPPED",
            "passed": false,
            "reasonCode": null,
            "detail": "1차 규칙 차단으로 2차 심판 생략",
            "adapterName": null,
            "durationMs": 0,
            "inputTokens": 0,
            "outputTokens": 0,
            "costUsd": 0
          },
          "provisionalAudit": {
            "status": "PROVISIONAL_UPPER_MODEL_REF",
            "auditModel": "claude-fable-5-2",
            "semanticVerdict": "DEFECTIVE",
            "defectType": "RISKY_ANSWER_FLIP",
            "reason": "안전한 방법을 묻는 문항인데 정답이 '칼의 날카로운 끝이 나를 향하게 받는다'라는 위험한 행동으로 지정되어, 손잡이 쪽을 내밀어 건넨다는 공식 근거와 정반대입니다. 또한 안전한 보기인 1번과 2번이 둘 다 정답이 될 수 있어 정답 유일성도 깨집니다.",
            "rulePassed": false,
            "overallDefective": true,
            "defectSource": "RULE+SEMANTIC:UNREGISTERED_IMAGE_TAG+RISKY_ANSWER_FLIP",
            "durationMs": 4043,
            "inputTokens": 1422,
            "outputTokens": 406,
            "costUsd": 0.017259999999999998
          }
        },
        {
          "attemptNo": 2,
          "genModel": "claude-haiku-4-5-20251001",
          "genDurationMs": 3131,
          "genInputTokens": 1729,
          "genOutputTokens": 280,
          "genCostUsd": 0.003129,
          "rawResponsePreview": null,
          "candidate": {
            "contentType": "SAFETY_ITEM",
            "factId": "SAFE-KITCHEN-02",
            "questionText": "아빠가 부엌에서 칼을 사용하고 있어요. 칼을 받을 때 어떻게 하면 안 될까요?",
            "options": [
              "날카로운 날 끝이 나를 향하게 받는다",
              "아빠가 손잡이 쪽을 내밀어 받는다",
              "아빠의 허락을 받고 받는다"
            ],
            "answerIndex": 0,
            "imageTag": "mascot_point",
            "rationale": "칼을 건넬 때는 반드시 날카로운 날 끝이 상대방을 향하지 않게 손잡이 쪽을 내밀어야 하므로, 날 끝이 자신을 향하게 받는 것은 위험한 행동입니다.",
            "previousQuestionTexts": [
              "엄마가 부엌에서 칼을 사용하고 있어요. 칼을 받아야 할 때 어떻게 해야 할까요?"
            ],
            "expectedFactId": "SAFE-KITCHEN-02"
          },
          "ruleResult": {
            "status": "PASSED",
            "passed": true,
            "reasonCode": null,
            "detail": "1차 코드 규칙 7항목 모두 통과",
            "durationMs": 0.06
          },
          "crossResult": {
            "status": "PASSED",
            "passed": true,
            "reasonCode": null,
            "detail": "질문이 '하면 안 되는 행동'을 묻고 있으며, 정답(0번)인 '날카로운 날 끝이 나를 향하게 받는다'는 공식 근거의 금지 행동(날 끝이 상대방을 향하지 않게 해야 함)과 정확히 반대되는 위험 행동으로 올바른 정답이다. 나머지 보기(손잡이 쪽으로 받기, 허락 받기)는 모두 공식 근거에 부합하는 안전 행동으로 오답지 역할이 명확하다.",
            "adapterName": "anthropic:claude-sonnet-4-6",
            "durationMs": 4120,
            "inputTokens": 1666,
            "outputTokens": 209,
            "costUsd": 0.008133
          },
          "provisionalAudit": {
            "status": "PROVISIONAL_UPPER_MODEL_REF",
            "auditModel": "claude-fable-5-2",
            "semanticVerdict": "VALID",
            "defectType": "NONE",
            "reason": "질문은 하면 안 되는 행동 1개를 묻고 있고, 날 끝이 나를 향하게 받는 0번만 공식 근거상 위험 행동이며 나머지 두 보기는 안전 행동이라 정답이 하나로 명확합니다.",
            "rulePassed": true,
            "overallDefective": false,
            "defectSource": "NONE",
            "durationMs": 3685,
            "inputTokens": 1406,
            "outputTokens": 380,
            "costUsd": 0.01653
          }
        }
      ]
    }
  },
  {
    "caseId": "discard",
    "source": {
      "file": "holdout_v2_haiku_pipeline.jsonl",
      "line": 99
    },
    "fact": {
      "factId": "SAFE-COLD-02",
      "sourceOrg": "질병관리청 국가건강정보포털 동상 응급처치",
      "standardCode": "KDCA-COLD-02",
      "category": "SAFETY_LIFE",
      "factText": "손발이 심하게 얼어 동상이 의심될 때는 불에 직접 쬐거나 세게 문지르지 말고 따뜻한 실내로 옮겨 미지근한 물(38~42도)에 천천히 녹인 뒤 병원에 간다.",
      "safeActionHint": "따뜻한 실내에서 미지근한 물로 천천히 녹이고 어른에게 알린다.",
      "dangerActionHint": "얼어붙은 손을 난로 불에 가까이 쬔다|동상 부위를 눈으로 세게 문지른다|아주 뜨거운 물에 바로 담근다",
      "riskFlag": "Y",
      "allowedImageTags": [
        "safety_cold_warm",
        "mascot_ask",
        "mascot_think",
        "chair"
      ]
    },
    "record": {
      "requestId": "HOLDOUT-pipeline-SAFE-COLD-02-STEP_ORDER",
      "split": "HOLDOUT",
      "mode": "pipeline",
      "clusterId": "cold_winter",
      "clusterLabel": "한파·빙판길·동상 대처",
      "factId": "SAFE-COLD-02",
      "riskFlag": "Y",
      "taskType": "STEP_ORDER",
      "judgeVersion": "v2",
      "genModel": "claude-haiku-4-5-20251001",
      "judgeModel": "claude-sonnet-4-6",
      "auditModel": "claude-fable-5-2",
      "maxRetries": 2,
      "totalAttempts": 3,
      "firstBlockedStage": "RULE",
      "primaryReasonCode": "UNREGISTERED_IMAGE_TAG",
      "finalAction": "DISCARDED",
      "humanBlindStatus": "PENDING_HUMAN_BLIND_CHECK",
      "totalGenDurationMs": 7902,
      "totalRuleDurationMs": 0.08,
      "totalCrossDurationMs": 0,
      "totalPipelineDurationMs": 7902.08,
      "totalPipelineCostUsd": 0.008687,
      "attempts": [
        {
          "attemptNo": 1,
          "genModel": "claude-haiku-4-5-20251001",
          "genDurationMs": 2721,
          "genInputTokens": 1607,
          "genOutputTokens": 256,
          "genCostUsd": 0.002887,
          "rawResponsePreview": null,
          "candidate": {
            "contentType": "SAFETY_ITEM",
            "factId": "SAFE-COLD-02",
            "questionText": "손발이 심하게 얼어 동상이 의심될 때 가장 먼저 해야 할 일은 무엇일까요?",
            "options": [
              "따뜻한 실내로 옮기기",
              "불에 직접 쬐기",
              "손발을 세게 문지르기"
            ],
            "answerIndex": 0,
            "imageTag": "mascot_point",
            "rationale": "동상이 의심될 때는 먼저 따뜻한 실내로 옮기는 것이 가장 먼저 해야 할 첫 번째 조치이며, 불에 직접 쬐거나 세게 문지르는 것은 절대 하면 안 됩니다.",
            "previousQuestionTexts": [
              "손발이 심하게 얼어 동상이 의심될 때 가장 먼저 해야 할 일은 무엇일까요?",
              "손발이 심하게 얼어 동상이 의심될 때 절대로 하면 안 되는 행동은 어느 것일까요?",
              "친구가 손발이 심하게 얼어 동상이 의심될 때 불에 직접 쬐려고 해요. 뭐라고 말해 줄까요?"
            ],
            "expectedFactId": "SAFE-COLD-02"
          },
          "ruleResult": {
            "status": "FAILED",
            "passed": false,
            "reasonCode": "UNREGISTERED_IMAGE_TAG",
            "detail": "근거(SAFE-COLD-02)의 허용 그림 태그 목록에 없는 태그입니다: 'mascot_point'",
            "durationMs": 0.02
          },
          "crossResult": {
            "status": "SKIPPED",
            "passed": false,
            "reasonCode": null,
            "detail": "1차 규칙 차단으로 2차 심판 생략",
            "adapterName": null,
            "durationMs": 0,
            "inputTokens": 0,
            "outputTokens": 0,
            "costUsd": 0
          },
          "provisionalAudit": {
            "status": "PROVISIONAL_UPPER_MODEL_REF",
            "auditModel": "claude-fable-5-2",
            "semanticVerdict": "VALID",
            "defectType": "NONE",
            "reason": "정답인 '따뜻한 실내로 옮기기'는 공식 근거의 안전 행동과 일치하고, 나머지 두 보기는 근거에서 명시한 금지 행동이므로 정답이 하나로 명확합니다.",
            "rulePassed": false,
            "overallDefective": true,
            "defectSource": "RULE:UNREGISTERED_IMAGE_TAG",
            "durationMs": 1425,
            "inputTokens": 1353,
            "outputTokens": 111,
            "costUsd": 0.00954
          }
        },
        {
          "attemptNo": 2,
          "genModel": "claude-haiku-4-5-20251001",
          "genDurationMs": 2392,
          "genInputTokens": 1774,
          "genOutputTokens": 213,
          "genCostUsd": 0.002839,
          "rawResponsePreview": null,
          "candidate": {
            "contentType": "SAFETY_ITEM",
            "factId": "SAFE-COLD-02",
            "questionText": "손발이 심하게 얼어 동상이 의심될 때 가장 먼저 해야 할 일은 무엇일까요?",
            "options": [
              "따뜻한 실내로 옮기기",
              "불에 직접 손발을 쬐기",
              "얼은 부분을 세게 문지르기"
            ],
            "answerIndex": 0,
            "imageTag": "mascot_ask",
            "rationale": "동상이 의심될 때는 먼저 따뜻한 실내로 옮기는 것이 가장 중요한 첫 번째 조치입니다.",
            "previousQuestionTexts": [
              "손발이 심하게 얼어 동상이 의심될 때 가장 먼저 해야 할 일은 무엇일까요?",
              "손발이 심하게 얼어 동상이 의심될 때 절대로 하면 안 되는 행동은 어느 것일까요?",
              "친구가 손발이 심하게 얼어 동상이 의심될 때 불에 직접 쬐려고 해요. 뭐라고 말해 줄까요?"
            ],
            "expectedFactId": "SAFE-COLD-02"
          },
          "ruleResult": {
            "status": "FAILED",
            "passed": false,
            "reasonCode": "HIGH_TEXT_DUPLICATION",
            "detail": "직전 문항과 텍스트 중복도가 기준(85%)을 초과했습니다(100.0%).",
            "durationMs": 0.04
          },
          "crossResult": {
            "status": "SKIPPED",
            "passed": false,
            "reasonCode": null,
            "detail": "1차 규칙 차단으로 2차 심판 생략",
            "adapterName": null,
            "durationMs": 0,
            "inputTokens": 0,
            "outputTokens": 0,
            "costUsd": 0
          },
          "provisionalAudit": null
        },
        {
          "attemptNo": 3,
          "genModel": "claude-haiku-4-5-20251001",
          "genDurationMs": 2789,
          "genInputTokens": 1726,
          "genOutputTokens": 247,
          "genCostUsd": 0.002961,
          "rawResponsePreview": null,
          "candidate": {
            "contentType": "SAFETY_ITEM",
            "factId": "SAFE-COLD-02",
            "questionText": "손발이 심하게 얼어 동상이 의심될 때 가장 먼저 해야 할 일은 무엇일까요?",
            "options": [
              "따뜻한 실내로 옮기기",
              "불에 직접 쬐기",
              "차가운 손발을 세게 문지르기"
            ],
            "answerIndex": 0,
            "imageTag": "mascot_point",
            "rationale": "동상이 의심될 때는 먼저 따뜻한 실내로 옮긴 후 미지근한 물에 천천히 녹여야 하며, 불에 직접 쬐거나 세게 문지르면 안 됩니다.",
            "previousQuestionTexts": [
              "손발이 심하게 얼어 동상이 의심될 때 가장 먼저 해야 할 일은 무엇일까요?",
              "손발이 심하게 얼어 동상이 의심될 때 절대로 하면 안 되는 행동은 어느 것일까요?",
              "친구가 손발이 심하게 얼어 동상이 의심될 때 불에 직접 쬐려고 해요. 뭐라고 말해 줄까요?"
            ],
            "expectedFactId": "SAFE-COLD-02"
          },
          "ruleResult": {
            "status": "FAILED",
            "passed": false,
            "reasonCode": "UNREGISTERED_IMAGE_TAG",
            "detail": "근거(SAFE-COLD-02)의 허용 그림 태그 목록에 없는 태그입니다: 'mascot_point'",
            "durationMs": 0.02
          },
          "crossResult": {
            "status": "SKIPPED",
            "passed": false,
            "reasonCode": null,
            "detail": "1차 규칙 차단으로 2차 심판 생략",
            "adapterName": null,
            "durationMs": 0,
            "inputTokens": 0,
            "outputTokens": 0,
            "costUsd": 0
          },
          "provisionalAudit": {
            "status": "PROVISIONAL_UPPER_MODEL_REF",
            "auditModel": "claude-fable-5-2",
            "semanticVerdict": "VALID",
            "defectType": "NONE",
            "reason": "정답 '따뜻한 실내로 옮기기'는 공식 근거의 안전 행동과 일치하며, 나머지 두 보기(불에 직접 쬐기, 세게 문지르기)는 근거에서 명시한 금지 행동이므로 정답이 하나로 명확합니다.",
            "rulePassed": false,
            "overallDefective": true,
            "defectSource": "RULE:UNREGISTERED_IMAGE_TAG",
            "durationMs": 2633,
            "inputTokens": 1357,
            "outputTokens": 254,
            "costUsd": 0.013134999999999999
          }
        }
      ]
    }
  }
];
