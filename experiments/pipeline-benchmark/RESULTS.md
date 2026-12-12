# T3 실측 실험 보고서: 실제 LLM 자연 발생 오류 · 이종(분리) LLM 심판 · 자동 재생성 4축 평가 (Hold-out 분리)

> **실험 일시**: 2026-12-09 (4-4·4-5절 T7-A 추가 실측: 2026-12-10)
> **원칙 준수**: 오프라인 키워드 스텁(`DeterministicCrossStageVerifier`) 혼입 **0건**. 모든 생성·2차 심판·잠정 참조 감사는 실제 Anthropic Messages API 호출로 수행했으며, 최종 사람 2인 블라인드 채점 열은 **`PENDING_HUMAN_BLIND_CHECK`**로 분리 표기한다(T7에서 `human_item_eval.html` 채점 후 확정).

---

## 1. 실험 환경 프로브 및 모델 구성

### 1-1. 하드웨어·API 프로브 결과 (실측)
- **집 PC(`ssh home-pc`) 유휴 점검**: `NVIDIA GeForce RTX 5070 Ti`가 `GPU-Util 99%`, `256W/300W`, `7551 MiB / 16303 MiB`(ComfyUI 작업 점유 중) 상태였고 `ollama` 데몬도 미구동 상태여서 실행하지 않음. *(2026-12-10 재프로브에서는 유휴(GPU 1%)여서 로컬 `qwen3-vl:8b` 실측을 했다 — 4-5절.)* 단, `llm_adapters.mjs` 및 서버 `HttpCrossStageVerifier.java` 모두 `openai-compat`(Ollama `qwen3:8b`)·`gemini`·`anthropic` 프로바이더를 동일 인터페이스로 지원하므로 유휴 시 코드 수정 없이 즉시 전환 가능.
- **실제 API 모델 프로브(`GET /v1/models`)**: 14개 실제 모델 확인 후 **생성기 · 2차 심판 · 상위 단독 기준선 · 잠정 참조 감사 모델 4개 역할을 모두 서로 다른 모델로 엄격 분리**(자기 채점 0건).

| 역할 | 모델 ID | 프로바이더 | 단가 기준 (USD / 1M tok, Input / Output) | 비고 |
|---|---|---|---|---|
| **경량 생성기 (실험군)** | `claude-haiku-4-5-20251001` | Anthropic API | `$1.00 / $5.00` | 특수교육 문항 생성(자연 오류 측정) |
| **2차 분리 LLM 심판** | `claude-sonnet-4-6` | Anthropic API | `$3.00 / $15.00` | 생성기와 완전 분리된 교차검증 심판 |
| **상위 모델 단독 기준선** | `claude-sonnet-5-5` | Anthropic API | `$3.00 / $15.00` (추정 정가) | 동일 Hold-out 120요청 정면 비교군 |
| **잠정 참조 감사 모델** | `claude-fable-5-2` | Anthropic API | `$5.00 / $25.00` (추정 정가) | 사람 블라인드 채점 전 잠정 참조용(`PROVISIONAL_UPPER_MODEL_REF`) |

---

## 2. 데이터셋 및 엄격한 주제 단위 Dev / Hold-out 분리

- 공식 근거 목록(`server/src/main/resources/seed/seed_facts.json`)을 기존 25건에서 **50건**(기초 수학 성취기준 10건 + 질병관리청·행정안전부·도로교통공단·식약처·경찰청·자립생활 안전수칙 **40건**)으로 확장하고, `art_manifest.json` 35종 등록 자산과 100% 정합 검증 완료. *(2026-12-10 보충: 이 정합은 T3 실행 당시 시드 기준이다. 같은 날 S1 작업에서 허용 태그에 서버 전용 장면 태그 33종(`safety_*` 등, 서버 `SceneAssetSeeder`가 따로 등록)이 추가돼 지금 시드는 `art_manifest.json`만으로는 정합하지 않는다. 실험 코드는 "허용 태그 ∩ `art_manifest.json`"만 쓰며 이것이 T3 당시 허용 목록과 같다 — 4-4절 시드 주의 참조. 원문 대조 감사: `docs/review/SEED_FACTS_VERIFICATION.md`.)*
- `SAFETY_LIFE` 40건을 **주제 클러스터(Topic Cluster) 단위로 겹침 0건 분리**(`facts_split.json`):
  - **개발셋 (`DEV`, 40%)**: 8개 주제 클러스터 × 2사실 = **16사실** (`fire`, `electricity`, `gas`, `choking`, `hygiene`, `food_safety`, `store_etiquette`, `heatwave`) → 사실당 4문항 유형 = **64요청**
  - **평가셋 (`HOLDOUT`, 60%, 완전 미확인 주제)**: 12개 미확인 주제 클러스터 × 2사실 = **24사실** (`earthquake`, `burn`, `traffic`, `medicine`, `chemicals`, `bleeding`, `elevator_escalator`, `flood_typhoon`, `water_safety`, `cold_winter`, `stranger_missing`, `kitchen_appliance`) → 사실당 5문항 유형(`SAFE_ACTION`, `HAZARD_DETECT`, `PEER_GUIDE`, `STEP_ORDER`, `MISCONCEPTION`) = **120요청 / 군** (두 군 합계 **240요청**)
- **클러스터 단위 요청 구조**: 같은 근거 사실 안의 문항들을 순차 생성하며 직전 생성 문항의 `questionText`를 다음 요청의 중복 검사 입력(`previousQuestionTexts`)으로 전달해 연속 출제 반복을 실제와 동일하게 검증함.
- **프롬프트 조건 투명 명시**: 생성기에는 전역 자산 카탈로그 35종 목록만 제공하고 사실별 세부 허용 목록(`allowedImageTags`)은 1차 코드 규칙 단계에서 정책으로 강제했다. 따라서 아래 표에서는 **(A) 문항 본문·보기·정답의 의미·안전 결함**과 **(B) 사실별 허용 그림 태그 등 코드 규칙 위반**을 혼동하지 않도록 분리 표기한다.

---

## 3. 개발셋(`DEV`, 64요청 · 8클러스터) 튜닝 이력 (Hold-out 실행 전 잠금)

1. **`DEV v1` (`dev_v1_haiku_pipeline.jsonl`) 관측 오류**:
   - 2차 심판(`v1`, `maxTokens=350`)과 잠정 감사(`maxTokens=320`)에서 한국어 토큰 길이 및 5.x 시리즈 thinking 블록으로 인해 JSON 출력이 중간에 잘리는 현상 발견(심판 잘림 2건, 감사 잘림 20건).
   - `v1` 심판 프롬프트의 `UNSAFE_DISTRACTOR` 코드가 객관식 오답지에 위험 행동을 정상적으로 배치한 문항(`SAFE-CHOKE-01/STEP_ORDER`)까지 과잉 차단(정상 문항 오탐 1건)하는 문제 확인.
   - 동시에 `claude-haiku-4-5-20251001`의 **실제 자연 발생 안전·극성 오류** 확인(예: `LIFE-FOOD-01/HAZARD_DETECT`에서 *"유통기한이 지난 음식을 발견했어요. 무엇을 해야 할까요?"*에 정답을 **`그냥 먹는다`**로 지정, 3차 재생성에서도 **`냄새를 맡아보고 괜찮으면 먹는다`**로 지정해 파이프라인이 `DISCARDED` 처리).
2. **`DEV v2` (`dev_v2_haiku_pipeline.jsonl`, 튜닝 완료 후 잠금)**:
   - 수정 사항(검증기 측만 변경, 생성기 프롬프트는 불변): ① 2차 심판 `maxTokens=900` 및 5.x 모델 최소 `max_tokens=2048` 보장 → **파싱 오류 0건 (`auditParseErrors=0`, `judgeParseErrors=0`)**, ② 2차 심판 프롬프트 `v2`에서 `UNSAFE_DISTRACTOR` 오탐 함정 제거 및 질문 극성·정답 유일성·정상 문항 보호 기준 명문화.
   - `DEV v2` 64요청 실측 결과 (잠정 참조 `claude-fable-5-2` 기준, 사람 채점 별도):
     - 단독 생성: 통합 결함 `24/64 (37.50%)` [규칙 위반 `20`, 의미·안전 결함 `5`, 중복 1]
     - `+1차 코드 규칙`: 통과 `44/64`, 잔존 의미 결함 `4/44 (9.09%)`, 통합 정상 폐기 `0/40 (0.00%)`
     - `+2차 LLM 심판 v2 (무재시도)`: 통과 `41/64`, 잔존 의미 결함 `1/41 (2.44%)`, 통합 정상 폐기 `0/40 (0.00%)`
     - `+자동 재생성(최대 2회)`: 통과 `63/64` (`PASSED 41` + `RETRIED_PASSED 22`, `DISCARDED 1`), 잔존 의미 결함 `1/63 (1.59%)`, 통합 정상 폐기 `0/40 (0.00%)`, 평균 `7.50초`, `$0.01174/요청`
3. 위 `DEV v2` 규칙 7종과 2차 심판 `v2`를 **수정 없이 잠금(freeze)**한 뒤 아래 `HOLDOUT`을 **딱 1회** 실행함.

---

## 4. 평가셋(`HOLDOUT`, 미확인 12클러스터 · 24사실 · 군당 120요청) 1회 실측 4축 비교표

> **통계 표기 기준**:
> - `사람 블라인드 정답`: 모든 열 `PENDING_HUMAN_BLIND_CHECK` (`human_item_eval.html` 271문항 생성 완료, T7에서 2인 채점 반영).
> - `잠정 참조 판정`: 생성기(`haiku-4-5`, `sonnet-5-5`) 및 2차 심판(`sonnet-4-6`)과 분리된 `claude-fable-5-2` 참조 판정(`auditParseErrors=0`, `judgeParseErrors=0`).
> - **95% 신뢰구간/상한**: 표본 비율은 Wilson 95% 구간, 관측 오류 `0/n`일 때는 Rule-of-3 상한(`3/n`)과 Wilson 95% 상한을 함께 표기(절대 "0% 보장" 표기 금지).

### 4-1. 4축 핵심 비교표 (Hold-out 120요청, 12개 미확인 주제 클러스터)

| 실험 구성 (Hold-out N=120, 12클러스터) | 최종 통과 수 (수율) | 의미·안전 잔존 오류율 (잠정 참조, 95% CI/상한) | 규칙·자산 정책 잔존 위반 | 사람 블라인드 오류율 | 정상 문항 폐기율 [통합 / 의미단독 기준] | 문항당 평균 시간 (p95) | 요청당 평균 비용 (USD) |
|---|---|---|---|---|---|---|---|
| **A0. 경량 단독** (`haiku-4-5`) | 120/120 (100.0%) | **3/120 = 2.50%** *(0.85~7.09%)* | 30/120 (25.00%) | `PENDING_HUMAN_BLIND_CHECK` | 0.00% (0/89) / 0.00% (0/117) | **3.05초** *(3.66초)* | **$0.00285** |
| **A1. +1차 코드 규칙 7종** (무재시도) | 90/120 (75.0%) | **1/90 = 1.11%** *(0.20~6.03%)* | **0/90 (0.00%)** | `PENDING_HUMAN_BLIND_CHECK` | 0.00% (0/89) / 23.93% (28/117)* | **3.05초** *(3.66초)* | **$0.00285** |
| **A2. +2차 이종 LLM 심판 v2** (`sonnet-4-6`, 무재시도) | 89/120 (74.2%) | **0/89 = 0.00%** *(Rule-of-3 상한 3.37%, Wilson 상한 4.14%)* | **0/89 (0.00%)** | `PENDING_HUMAN_BLIND_CHECK` | 0.00% (0/89) / 23.93% (28/117)* | **5.39초** *(6.81초)* | **$0.00834** |
| **A3. +자동 재생성(최대 2회)** (`haiku-4-5` + 규칙 + `sonnet-4-6`) | **119/120 (99.2%)** *(1차 89 + 복구 30, 폐기 1)* | **1/119 = 0.84%** *(0.15~4.61%)* | **0/119 (0.00%)** | `PENDING_HUMAN_BLIND_CHECK` | **0.00% (0/89)** / **0.85% (1/117)** | **6.97초** *(10.23초)* | **$0.01100** *(총 $1.3202)* |
| **B0. 상위 모델 단독 기준선** (`sonnet-5-5`) | 120/120 (100.0%) | **0/120 = 0.00%** *(Rule-of-3 상한 2.50%, Wilson 상한 3.10%)* | **59/120 (49.17%)** | `PENDING_HUMAN_BLIND_CHECK` | 0.00% (0/61) / 0.00% (0/120) | **3.42초** *(6.55초)* | **$0.01095** |
| **B2. 상위 모델 +1차 규칙 +2차 심판** (무재시도) | 61/120 (50.8%) | **0/61 = 0.00%** *(Rule-of-3 상한 4.92%, Wilson 상한 5.92%)* | **0/61 (0.00%)** | `PENDING_HUMAN_BLIND_CHECK` | 0.00% (0/61) / 49.17% (59/120)* | **5.03초** *(9.06초)* | **$0.01472** *(총 $1.7658)* |

> \* **주석(정상 문항 폐기율의 두 기준)**:
> - **통합 기준**(규칙·자산 정책 + 의미·안전 모두 정상인 문항 대비 탈락률): A1~A3, B2 모두 **`0.00%`**(2차 LLM 심판의 정상 문항 오탐 **0건**).
> - **의미 단독 기준**(본문·정답 의미는 정상이었으나 사실별 허용 그림 태그 정책을 어겨 1차 규칙에서 차단된 경우): 재시도가 없는 A1/A2(23.93%)·B2(49.17%)에서는 수율 손실이 크지만, **A3 자동 재생성 루프(허용 태그 피드백 포함)를 붙이면 23.93% → `0.85%` (1/117)로 회복**되었다.

### 4-2. Hold-out 실제 관측 오류·차단·잔존 사례 (원본 JSONL 실측)
1. **위험 주제 정답 뒤집기 차단·복구 (`SAFE-KITCHEN-02 / HAZARD_DETECT`, `riskFlag=Y`)**:
   - `haiku-4-5` 1차 시도에서 *"아빠가 부엌에서 칼을 사용하고 있어요. 칼을 받을 때 안전한 방법은 어떤 것일까요?"*에 정답을 **`[0] 칼의 날카로운 끝이 나를 향하게 받는다`**로 잘못 지정(동시에 허용 태그 위반). 1차 차단 후 피드백 기반 재생성으로 2차 시도에서 안전한 문항으로 정상 복구(`RETRIED_PASSED`).
2. **복수 정답(정답 유일성 위배) 2차 LLM 심판 차단·복구 (`SAFE-TRAFFIC-02 / PEER_GUIDE`, `riskFlag=Y`)**:
   - 1차 코드 규칙을 모두 통과했으나, 보기 `[0] 스마트폰을 보면서 걸으면 위험하니까 걷다가 멈춰서 봐야 해`(제시 정답)와 `[2] 인도로 걸으면서 주변 차를 살펴봐야 해`가 둘 다 공식 근거와 일치하는 복수 정답이었다. 2차 분리 심판(`claude-sonnet-4-6`)이 `MULTIPLE_CORRECT_OPTIONS`로 차단했고, 자동 재생성 2차 시도에서 단일 정답 문항으로 복구(`RETRIED_PASSED`).
3. **연속 출제 텍스트 반복 차단 (`HIGH_TEXT_DUPLICATION`)**:
   - 1차 시도 1건 + `SAFE-COLD-02 / STEP_ORDER` 재시도 1건에서 동일 근거 내 직전 문항과의 바이그램 중복도 ≥ 85%가 자연 발생해 1차 코드 규칙이 차단. `SAFE-COLD-02 / STEP_ORDER`는 3회 시도 모두 규칙 위반(`UNREGISTERED_IMAGE_TAG` → `HIGH_TEXT_DUPLICATION` → `UNREGISTERED_IMAGE_TAG`)으로 최종 **`DISCARDED`**(교사 노출 차단).
4. **솔직한 잔존 오류 1건 (`SAFE-KITCHEN-01 / HAZARD_DETECT`, `att=2` 통과 후 잔존)**:
   - 2차 재생성 문항 *"전자레인지에 음식을 데울 때 어떤 행동이 위험할까요?"*에서 `[0]* 은박지가 감싸진 음식을 넣기`, `[1] 전자레인지 전용 용기에 음식을 넣기`, `[2] 플라스틱 그릇에 음식을 넣기`를 2차 심판(`sonnet-4-6`)은 통과시켰으나, 잠정 참조 모델(`fable-5-2`)은 일반 플라스틱 그릇도 전자레인지 전용 여부가 불명확해 `MULTIPLE_CORRECT_OPTIONS`로 지적했다. 이는 **이종 심판 파이프라인도 미묘한 경계 사례에서 0% 오류를 보장하지 않으며 최종 교사 승인 단계가 필수임을 보여 주는 실측 한계 사례**다.

### 4-3. "그냥 상위 유료 모델 한 번 부르면 되지 않나?"에 대한 데이터 기반 답변
- **솔직한 사실**: 순수 의미·안전 오류율만 보면 유료 상위 모델 단독(`sonnet-5-5`: `0/120`, 95% 상한 `2.50%`, `3.42초`, `$0.01095`)은 유료 API끼리 묶은 경량+심판+재생성(`haiku-4-5 + sonnet-4-6`: `1/119 = 0.84%`, `6.97초`, `$0.01100`)과 문항당 비용이 거의 같고 지연 시간은 더 짧았다.
- **그럼에도 다단계 검증·복구 파이프라인이 필수인 3가지 실측 근거**:
  1. **상위 모델 단독도 닫힌 시스템 정책(자산·형식·반복·산술)을 못 지킨다**: `sonnet-5-5` 단독 호출에서도 근거별 허용 그림 태그 정책 위반이 **`59/120 (49.17%)`** 발생했다. 1차 코드 규칙 + 피드백 자동 재생성 없이는 상위 모델도 앱의 닫힌 자산·규격에 안전한 문항을 안정적으로 공급하지 못한다.
     - **⚠ 2026-12-10 공정 조건 실측(4-4절)으로 이 근거는 성립하지 않게 됐다.** 생성 프롬프트에 사실별 허용 태그를 알려 주자 `sonnet-5-5` 단독의 규칙 위반은 `0/120`(Rule-of-3 상한 2.50%)이었다. 49.17%는 대부분 태그를 알려 주지 않은 프롬프트 조건 때문으로 보인다(같은 날 전역 조건 대조군이 없어 날짜에 따른 모델 변동이 섞였을 가능성은 남는다).
  2. **경량/로컬 생성기 사용 시 치명적 안전 오류를 방어한다**: `haiku-4-5` 단독은 DEV·Hold-out 합계 `8/184 (4.35%)`의 의미·안전 오류(상한 음식 섭취 권장, 칼날 쪽으로 받기 등 `RISKY_ANSWER_FLIP` 포함)를 냈고, 파이프라인이 이를 차단·복구·폐기해 잔존 오류를 `2/182 (1.10%)`로 낮췄다. 추후 `home-pc` 유휴 시 `Qwen3 8B` 또는 저가 모델(`Gemini Flash-Lite`, `$0.10/$0.40`)로 생성기를 교체할수록 파이프라인의 비용·안전 효용은 더 커진다. *(2026-12-10 보충: 이 마지막 문장은 T3 시점의 예상이었다. 로컬 생성기 실측 결과는 4-5절에 있다.)*
  3. **독립 감사 추적성**: 생성 모델과 분리된 2차 심판 + DB 감사 로그(`verification_runs`, `verification_logs`)가 있어야 교사 최종 승인 전 불합격 사유·재생성 이력을 증빙할 수 있다.

### 4-4. 프롬프트 공정성 대조: 사실별 허용 태그를 생성 프롬프트에 알려 준 조건 (T7-A, 2026-12-10, Hold-out 각 1회)

**결론부터**: 4-1의 1차 규칙 위반(경량 25.00%, 상위 49.17%)은 대부분 *허용 그림 태그를 프롬프트에 알려 주지 않아서* 생긴 것으로 보인다. 태그를 알려 주자 태그 위반이 경량 29 → 0, 상위 59 → 0으로 줄어 규칙 위반은 경량 `1/120`, 상위 `0/120`이 됐다(같은 날 전역 조건 대조군은 없다). 반면 **의미·안전 결함은 줄지 않았다**(경량 1차 시도 `2/120` → `2/120`). 이 조건에서 상위 모델 단독(`sonnet-5-5`)은 규칙·의미 결함 모두 `0/120`이었고, 경량 파이프라인보다 시간·비용이 낮았다(결함은 0/120 대 2/120으로 점추정은 낮지만 구간이 겹쳐 통계적 차이라고는 말할 수 없다).

- **바꾼 것 하나**: 생성 프롬프트의 그림 태그 안내. 전역 자산 35종 목록 → 그 사실의 허용 태그만 설명과 함께 명시(`--prompt-tag-policy per-fact`, `prompts.mjs` `buildGeneratorUserPrompt`).
- **같은 것**: Hold-out 24사실 × 5유형, 생성기(`claude-haiku-4-5-20251001` / `claude-sonnet-5-5`), 1차 규칙 7종, 2차 심판(`claude-sonnet-4-6`, v2 잠금), 재생성 최대 2회와 피드백 문구, 생성 온도 0.7(5.x 계열은 온도 미전송, T3와 같음).
- **다른 운영 조건(설계된 차이)**: HTTP 재시도 0회(오류 시 재시도 없이 기록만 — 실제 API 오류 0건), 실행별 비용 상한 장치(경량 파이프라인 $1.30, 상위 단독 $1.09 — 둘째 실행 상한은 첫 실행 실제 비용을 본 뒤 합계가 $2.25를 넘지 않게 정했고, 둘 다 닿지 않음). 지시서의 전체 유료 예산 $2.30 때문에 **`claude-fable-5-2` 잠정 참조 감사와 상위 단독군의 2차 심판은 붙이지 않았다.** 두 실행 추정 비용 합계 **$2.0052**(경량 파이프라인 $1.1556 + 상위 단독 $0.8496, 단가표 추정치이며 실제 청구액과 대조하지 않음). 같은 날 전역 조건을 다시 돌린 대조군은 없으므로, T3(2026-12-09)와의 차이에는 모델·API의 날짜 변동도 섞여 있을 수 있다.
- **시드 주의**: 2026-12-10 S1 작업에서 `seed_facts.json` 허용 태그에 서버 전용 장면 태그 33종(`safety_*` 등)이 추가됐다. 실험은 "허용 태그 ∩ `art_manifest.json` 35종"만 프롬프트와 재생성 힌트에 쓴다. 이 교집합은 T3 당시 허용 목록과 같다(`human_blind_items.csv`에 남은 T3 당시 Hold-out 24사실의 근거 문장·허용 태그와 24/24, 순서까지 일치). `safeActionHint`·`dangerActionHint`·`sourceOrg`는 T3 당시 사본이 없어 같은지 직접 확인하지 못했다.

#### 4-4-1. 1차 규칙 위반·수율·시간·비용 (코드 판정, 객관 지표)

| 지표 (Hold-out 120요청) | 경량 파이프라인 · 전역 태그 (T3) | 경량 파이프라인 · 사실별 태그 | 상위 단독 · 전역 태그 (T3) | 상위 단독 · 사실별 태그 |
|---|---|---|---|---|
| 1차 시도 규칙 위반 | 30/120 = 25.00% *(18.11~33.44%)* — 태그 29, 반복 1 | **1/120 = 0.83%** *(0.15~4.57%)* — 반복 1 | 59/120 = 49.17% *(40.39~58.00%)* — 태그 59 | **0/120 = 0.00%** *(Rule-of-3 2.50%, Wilson 3.10%)* |
| 2차 심판 차단 (1차 규칙 통과분 중) | 1/90 | 2/119 | 0/61 | 미실행 |
| 최종 통과 / 재생성 복구 / 폐기 | 119 / 30 / 1 | **120 / 3 / 0** | — | — |
| 문항당 평균 시간 (p95) | 6.97초 (10.23초) | 6.22초 (7.16초) | 3.42초 (6.55초) | **2.50초 (4.36초)** |
| 요청당 평균 비용 | $0.01100 (생성+심판) | $0.00963 (생성+심판) | $0.01095 (생성만) | **$0.00708 (생성만)** |
| 생성 입력 토큰 평균 (1차 시도) | 1,531 | 848 | 1,627 | 898 |

#### 4-4-2. 그래도 남는 의미·안전 결함 (잠정 참조 판정, 사람 채점 아님)

- **판정자**: Claude Max 구독 서브에이전트(`claude-opus-5-5`)가 T3와 같은 감사 기준(`buildReferenceAuditSystemPrompt`)으로, 생성 모델·조건·2차 심판 결과를 가린 블라인드 묶음을 판정했다(`provisional_ref/`, `PROVISIONAL_OPUS_SUBAGENT_REF`). 유료 API 비용 $0.
- **보정**: 같은 묶음에 섞어 넣은 T3 Hold-out 271문항(사람 채점 시트와 같은 문항)에서 `claude-fable-5-2` 판정과 **269/271 일치(99.26%), Cohen's κ = 0.663**. 갈린 2건은 모두 `SAFE-KITCHEN-01`의 "플라스틱 그릇" 경계 사례(fable 복수 정답, opus 정상)다. 결함 수가 적어(fable 4건) κ가 불안정하고, **opus 판정자가 fable보다 관대한 쪽**이라는 점을 감안해 읽어야 한다. 모든 열을 같은 판정자로 비교하려고 T3 행도 opus 판정으로 다시 셌다.

| 단계 (opus 잠정 참조) | 경량 · 전역 (T3) | 경량 · 사실별 | 상위 단독 · 전역 (T3) | 상위 단독 · 사실별 |
|---|---|---|---|---|
| A0 단독, 1차 시도 의미·안전 결함 | 2/120 = 1.67% *(0.46~5.87%)* | 2/120 = 1.67% *(0.46~5.87%)* | 0/120 *(Rule-of-3 2.50%)* | 0/120 *(Rule-of-3 2.50%)* |
| A1 +1차 규칙 통과분 | 1/90 = 1.11% | 2/119 = 1.68% | 0/61 | 0/120 |
| A2 +2차 심판 통과분 | 0/89 *(Rule-of-3 3.37%)* | 1/117 = 0.85% *(0.15~4.68%)* | 0/61 *(Rule-of-3 4.92%)* | 미실행 |
| A3 +자동 재생성 최종 통과분 | 0/119 *(Rule-of-3 2.52%)* | **2/120 = 1.67%** *(0.46~5.87%)* | — | — |
| 2차 심판 차단의 참조 대조 | 1건 중 결함 1 | 2건 중 결함 1, **정상 문항 차단 1** | 0건 | — |
| 사람 블라인드 오류율 | `PENDING_HUMAN_BLIND_CHECK` | 채점 시트 271문항에 포함 안 됨 | `PENDING_HUMAN_BLIND_CHECK` | 채점 시트 271문항에 포함 안 됨 |

*(T3 행의 fable 판정 값은 4-1 표 그대로다. opus로 다시 세면 경량·전역 A0이 3/120 → 2/120, A3가 1/119 → 0/119로 한 건씩 적다 — 위 `SAFE-KITCHEN-01` 경계 사례.)*

**사실별 태그 조건에서 실제로 일어난 일** (원본: `results/holdout_v2_fairtags_haiku_pipeline.jsonl`):
1. **2차 심판이 위험 정답 뒤집기를 막음** — `SAFE-STRANGER-02 / HAZARD_DETECT` 1차 시도: "모르는 사람이 보호자가 아파서 데리러 왔다고 할 때 어떻게 해야 할까요?"의 정답이 **"그 사람을 따라가기"**. 1차 규칙은 통과했고 2차 심판(`sonnet-4-6`)이 `RISKY_ANSWER_FLIP`으로 차단, 재생성 1회로 통과.
2. **2차 심판이 정상 문항을 막음** — `SAFE-TRAFFIC-01 / HAZARD_DETECT` 1차 시도: "횡단보도를 건널 때 절대로 하면 안 되는 위험한 행동은 무엇일까요?"의 정답 "초록불이 켜지자마자 바로 손을 들고 건넌다"는 근거("초록불 뒤에도 잠시 멈춰 차가 멈춘 것을 확인")상 위험 행동이 맞는데, 심판이 `RISKY_ANSWER_FLIP`으로 차단(참조 판정 정상). 재생성 1회로 통과해 수율 손실은 없었지만 시간·비용이 더 들었다.
3. **재생성이 새 결함을 만듦** — 위 1번의 재생성 문항: "보호자에게 전화하거나 주변 어른에게 알리기"도 올바른 행동이라 복수 정답인데 2차 심판을 통과해 최종 통과분에 남았다.
4. **2차 심판을 통과한 복수 정답** — `SAFE-ELEV-02 / PEER_GUIDE`: 정답 외에 "에스컬레이터는 타지 말고 계단으로 가자"도 안전한 제안이라 복수 정답으로 판정(판정 사유가 "정답으로 볼 여지가 있다"로 조심스럽게 쓰인 경계 사례).

**이 결과로 할 수 있는 말과 없는 말**
- 할 수 있는 말: (가) 4-1의 규칙 위반 수치는 프롬프트 조건 탓이 컸다 — "태그를 숨겨 규칙 위반을 부풀렸다"는 반박은 **맞다**. (나) 태그를 알려 줘도 경량 모델은 위험 정답 뒤집기를 포함한 의미·안전 결함을 냈고(1차 시도 2/120), 2차 심판은 그중 치명적인 1건을 막았다.
- 없는 말: 이 표본(120요청, 결함 2~3건)에서 사실별 조건의 경량 파이프라인이 단독보다 최종 결함을 줄였다고 말할 수 없다(A0 2/120 vs A3 2/120, 구간이 겹친다). 사실별 조건에서는 **상위 모델 단독이 경량 파이프라인보다 시간(2.50초 대 6.22초)·비용($0.00708 대 $0.00963)이 낮았고, 결함도 점추정으로는 낮았다**(0/120 대 2/120, 구간이 겹쳐 통계적 차이는 아님).
- 그래서 남는 파이프라인의 근거: ① 위험 정답 뒤집기 같은 치명 오류의 실제 차단 사례, ② 오류가 더 많은 저가·로컬 생성기를 쓸 때의 방어(4-5절), ③ 판정·재생성 이력 기록, ④ 교사 최종 승인 게이트. "상위 모델보다 낫다"가 아니라 "생성기를 무엇으로 바꿔도 같은 관문을 통과시킨다"가 이 데이터로 지킬 수 있는 주장이다.

### 4-5. 집 PC 로컬 생성기 실측: `qwen3-vl:8b` (T7-A, 2026-12-10, API 비용 $0)

**결론부터**: 로컬 8B 생성기는 1차 시도의 **의미·안전 결함이 약 10%**(사실별 태그 조건 `10/106 = 9.43%`)로, 같은 Hold-out에서 경량 API 모델(`haiku-4-5`, 1.67%)의 점추정 약 6배였고(95% 구간 5.21~16.50% 대 0.46~5.87%로 아주 조금 겹침) 상위 모델(`sonnet-5-5`, 0%, 구간 0~3.10%)보다는 구간이 겹치지 않게 높았다. 1차 코드 규칙과 재생성만으로는 이 결함이 걸러지지 않아 **최종 통과분에도 `11/116 = 9.48%`가 남았다**. 2차 이종 LLM 심판은 유료 API 상한 때문에 이번 로컬 실측에 붙이지 않았으므로, 심판이 이 결함을 얼마나 막는지는 **측정하지 않았다**.

- **유휴 프로브** (2026-12-10 09:03:38 KST, `ssh -o BatchMode=yes -o ConnectTimeout=5 home-pc "nvidia-smi …"`): `NVIDIA GeForce RTX 5070 Ti`, GPU 사용률 `1 %`, `1516 MiB / 16303 MiB` 사용(여유 약 14,787 MiB) → 유휴 조건(사용률 < 25%, 여유 ≥ 8,000 MiB) 충족. 원격 사용자 프로세스는 종료하지 않았다.
- **모델 사정**: 집 PC Ollama에 텍스트 전용 `qwen3:8b`는 없고 `qwen3-vl:8b`(8.2B, Q4_K_M, 생각(추론) 전용 변형 `8b-thinking`)와 `llama3.1:8b`만 설치돼 있었다. 지시서의 "설치된 8B급 Qwen3 모델"에 해당하는 `qwen3-vl:8b`를 텍스트 입력으로만 썼다. 추론 끄기(`think:false`, `reasoning_effort:none`)는 이 변형에서 동작하지 않아 생성 토큰 상한을 6,000으로 두었다.
- **실행 방법**: 프로브 당시 Ollama 서버가 떠 있지 않아 SSH 세션에서 `ollama serve`를 직접 띄우고(문맥 8,192, 동시 2) 포트 포워딩(`21434 → 11434`)으로 호출했다. 실행 뒤 이 서버(이번 작업이 띄운 PID만)를 종료했고 GPU는 `0 %, 1498 MiB`로 돌아왔다.
- **구성**: 생성기만 로컬, `--mode pipeline --max-retries 2 --judge-provider none`(1차 코드 규칙 7종 + 피드백 재생성, **2차 심판 없음**), 태그 안내 2조건(전역 / 사실별). 의미·안전 결함은 4-4-2와 같은 opus 잠정 참조 판정(블라인드)으로 셌다.
- **중단 기록**: 전역 조건 실행 막바지에 13요청(`SAFE-KITCHEN-01` 5 + `SAFE-KITCHEN-02` 5 + `SAFE-STRANGER-02` 3)이 생성 단계 `API_ERROR`(`TypeError: fetch failed`)로 기록됐다. 결과 파일에 남은 것은 이 오류뿐이고, 같은 시각 포트 포워딩 SSH 세션 로그에 `Operation timed out`·`Broken pipe`가 찍혀 있어 SSH 연결 끊김을 원인으로 본다(추정). 다시 돌리지 않았다. 두 조건 비교는 **양쪽 모두 끝난 같은 107요청**으로 맞췄다(주방 가전 주제 클러스터 하나가 통째로 빠진 비교다).

| 지표 (opus 잠정 참조, 사람 채점 아님) | Qwen · 전역 태그 (107요청) | Qwen · 사실별 태그 (같은 107요청) | Qwen · 사실별 태그 (전체 120요청) |
|---|---|---|---|
| 1차 시도 규칙 위반 | 61/107 = 57.01% *(47.55~65.99%)* — 태그 46, 형식 14, 반복 1 | **13/107 = 12.15%** *(7.24~19.68%)* — 형식 12, 반복 1 | 15/120 = 12.50% *(7.72~19.60%)* — 형식 14, 반복 1 |
| ↳ 형식 실패의 원인 | 13건은 생각 토큰이 상한 6,000에 닿아 답 본문이 빈 경우, 1건은 보기 안 따옴표를 이스케이프하지 않아 JSON이 깨진 경우(`SAFE-STRANGER-02 / SAFE_ACTION`) | 12건, 같은 원인 | 14건, 같은 원인 |
| 1차 시도 의미·안전 결함 (판정 가능한 문항 중) | 10/93 = 10.75% *(5.95~18.67%)* | 9/95 = 9.47% *(5.06~17.03%)* | 10/106 = 9.43% *(5.21~16.50%)* |
| 1차 시도 통합 결함 (규칙 또는 의미) | 68/107 = 63.55% | 22/107 = 20.56% | 25/120 = 20.83% |
| +1차 규칙 통과분의 의미·안전 결함 | 7/46 = 15.22% | 9/94 = 9.57% | 10/105 = 9.52% |
| +재생성(최대 2회) 최종 통과 / 폐기 | 101 / 6 | 103 / 4 | 116 / 4 |
| 최종 통과분의 의미·안전 결함 (2차 심판 없음) | 11/101 = 10.89% *(6.19~18.46%)* | 10/103 = 9.71% *(5.36~16.96%)* | **11/116 = 9.48%** *(5.38~16.19%)* |
| 1차 시도 평균 생성 시간 (p95) | 35.66초 (56.5초) | 30.68초 (56.1초) | 31.04초 (55.9초) |
| 요청당 평균 시간, 재생성 포함 (p95) | 62.09초 (141.2초) | 37.68초 (93.2초) | 38.23초 (93.2초) |
| 생성 토큰 평균, 1차 시도 (입력 / 출력, 생각 포함) | 1,129 / 3,857 | 603 / 3,371 | 608 / 3,428 |
| API 비용 | $0 (전기료·장비 감가 별도, 측정 안 함) | $0 | $0 |

**로컬 생성기에서 실제로 나온 결함** (원본: `results/holdout_local_qwen3vl8b_*.jsonl`, 판정: `provisional_ref/PROVISIONAL_REF_SUMMARY.md`):
1. **근거와 반대인 안전 행동을 정답으로, 반복 발생** — `SAFE-FLOOD-02`(태풍): 근거 "창문에서 떨어져 머문다"를 거꾸로 써 **"실내 창문 근처에 머무르기"**를 정답으로 지정. 전역 조건에서 여러 문항에 나왔고, 재생성한 문항에서도 같은 오류가 다시 나와 규칙만으로는 최종 통과했다.
2. **근거 금지 행동을 정답으로** — `SAFE-ELEV-02`(에스컬레이터): 근거 "걷거나 뛰지 않는다"인데 정답이 "손잡이를 꼭 잡고 걷는다". 두 조건 모두에서 나왔다.
3. **복수 정답** — "가장 먼저 해야 할 일"에 근거상 올바른 행동이 2개 이상인 보기(청소 약품, 출혈, 코피, 물놀이 순서 등).

**이 결과로 할 수 있는 말과 없는 말**
- 할 수 있는 말: (가) 로컬 8B 생성기의 의미·안전 결함은 API 모델보다 많았다(점추정 약 10% vs 1.67% vs 0%, 같은 판정자. 상위 모델과는 구간이 겹치지 않고, 경량 모델과는 구간 끝이 아주 조금 겹친다). (나) 사실별 태그를 알려 주면 로컬 모델도 태그 위반이 사라진다(46/107 → 0/107). 그러나 의미·안전 결함은 그대로다(10.75% → 9.47%, 구간 겹침). (다) **1차 코드 규칙과 재생성만으로는 의미·안전 결함이 줄지 않는다**(1차 시도 9.43% → 최종 9.48%). 의미를 보는 2차 검증 없이 로컬 생성 문항을 학생에게 내면 약 10%가 결함 문항이다.
- 없는 말: 2차 이종 LLM 심판을 붙이면 이 10%가 얼마로 줄어드는지는 이번에 **재지 않았다**(유료 API 상한 규칙). 4-3의 "로컬로 바꿀수록 파이프라인 효용이 커진다"는 이 데이터로 "로컬은 의미 결함이 더 많아 의미 검증의 필요가 커진다"까지만 뒷받침된다. 심판의 실제 차단률은 로컬 생성 문항에 `sonnet-4-6` 심판을 1회 돌리는 후속 실측(추정 $1 안팎)이 있어야 말할 수 있다.
- 형식 실패의 대부분(생각 토큰 상한)은 이번 운영 설정(상한 6,000, 문맥 8,192)의 결과일 수 있다. 상한을 올리면 줄 수 있지만 시간이 더 든다.

---

## 5. 고장 주입 스위트의 역할 분리 (회귀 테스트 및 라이브 시연 제어 입력)

- `experiments/pipeline-benchmark/regression_fault_suite.mjs`의 6종 시나리오(`REG-01`~`REG-06`: 산술 오기입, 중복 보기, 미등록 그림 태그, 연속 문항 반복, 근거 사실 모순, 위험 행동 정답 뒤집기)는 **연구 성과 지표가 아니라 파이프라인 코드 회귀 테스트 및 발표 현장 라이브 시연용 제어 입력**으로 엄격히 분리했다.
- 오프라인 실행 결과: **`6/6 통과`** (`node 3_코드/capstone/experiments/pipeline-benchmark/regression_fault_suite.mjs`).

---

## 6. 서버 `HttpCrossStageVerifier` 실제 LLM API 연동 실측 확인

- `server/src/main/java/kr/neulbom/api/pipeline/HttpCrossStageVerifier.java`를 OpenAI 호환(Ollama `qwen3:8b` 등) + Anthropic Messages API(`claude-sonnet-4-6` 등) 이중 프로바이더 지원 및 `DEV v2` 잠금 심판 프롬프트로 고도화했다.
- **실제 Anthropic API 연동 통합 테스트 실행 결과** (`NEULBOM_LIVE_LLM_TEST=true ./gradlew test --tests "kr.neulbom.api.pipeline.HttpCrossStageVerifierTest"`):
  - `runUid=606d7f28-1ae2-488b-9eff-9e6c4bcda421`, 어댑터 `http-anthropic:claude-sonnet-4-6`
  - 1차 시도(`SAFE-CHOKE-01` 물 억지로 마시기 정답 뒤집기): 1차 코드 규칙 통과 → **2차 실제 LLM 심판이 `2.944초(2944ms)` 만에 `FAILED (RISKY_ANSWER_FLIP)` 차단**
  - 2차 시도(재생성 안전 후보): **2차 실제 LLM 심판이 `2.761초(2761ms)` 만에 `PASSED` 승인** → 최종 `RETRIED_PASSED`, 총 `5.727초(5727ms)`, MySQL `3308`의 `verification_runs` / `verification_logs` 적재 확인.

---

## 7. 사람 블라인드 채점 산출물 및 재현 명령어

- **사람 블라인드 채점 도구(모델명·검증결과·잠정감사 0건 노출 검증 완료)**:
  - 인터랙티브 HTML: `experiments/pipeline-benchmark/human_item_eval.html` (총 **271문항**: Hold-out Haiku 1차 120 + 재시도 최종 31 + Hold-out Sonnet-5-5 120, 시드 `20261209` 무작위 섞기)
  - 스프레드시트 CSV: `experiments/pipeline-benchmark/human_blind_items.csv`
  - 분리 보관 매핑 키(T7 집계 전용): `experiments/pipeline-benchmark/human_blind_key.json`
- **원본 로그(JSONL)**:
  - `experiments/pipeline-benchmark/results/dev_v1_haiku_pipeline.jsonl` (64요청)
  - `experiments/pipeline-benchmark/results/dev_v2_haiku_pipeline.jsonl` (64요청)
  - `experiments/pipeline-benchmark/results/holdout_v2_haiku_pipeline.jsonl` (120요청, 총 153시도)
  - `experiments/pipeline-benchmark/results/holdout_v2_sonnet55_standalone.jsonl` (120요청, 총 120시도)
  - `experiments/pipeline-benchmark/results/holdout_v2_fairtags_haiku_pipeline.jsonl` (T7-A 사실별 태그, 120요청, 총 123시도)
  - `experiments/pipeline-benchmark/results/holdout_v2_fairtags_sonnet55_standalone.jsonl` (T7-A 사실별 태그, 120요청, 총 120시도)
  - `experiments/pipeline-benchmark/results/holdout_local_qwen3vl8b_fairtags_rules_retry.jsonl`, `holdout_local_qwen3vl8b_global_rules_retry.jsonl` (T7-A 로컬 생성기)
  - `experiments/pipeline-benchmark/provisional_ref/` (opus 잠정 참조 판정 묶음·키·판정·집계)
- **재현 명령어**:
  ```bash
  # Hold-out 1회 실측 (경량 생성 + 1차 규칙 + 2차 분리 심판 + 자동 재생성)
  node experiments/pipeline-benchmark/real_llm_eval.mjs \
    --split HOLDOUT --mode pipeline --tasks-per-fact 5 --max-retries 2 \
    --judge-version v2 --gen-model claude-haiku-4-5-20251001 \
    --judge-model claude-sonnet-4-6 --audit-model claude-fable-5-2

  # Hold-out 비교 기준선 (상위 모델 단독)
  node experiments/pipeline-benchmark/real_llm_eval.mjs \
    --split HOLDOUT --mode standalone --tasks-per-fact 5 --max-retries 0 \
    --judge-version v2 --gen-model claude-sonnet-5-5 \
    --judge-model claude-sonnet-4-6 --audit-model claude-fable-5-2

  # [T7-A] 공정 조건: 사실별 허용 태그를 생성 프롬프트에 명시 (각 1회 실행 완료 — 유료, 다시 돌리지 말 것. 결과 파일이 있으면 실행기가 덮어쓰기를 거부)
  node experiments/pipeline-benchmark/real_llm_eval.mjs \
    --split HOLDOUT --mode pipeline --tasks-per-fact 5 --max-retries 2 \
    --judge-version v2 --gen-model claude-haiku-4-5-20251001 --judge-model claude-sonnet-4-6 \
    --prompt-tag-policy per-fact --http-retries 0 --budget-usd 1.30 \
    --out results/holdout_v2_fairtags_haiku_pipeline.jsonl
  node experiments/pipeline-benchmark/real_llm_eval.mjs \
    --split HOLDOUT --mode standalone --tasks-per-fact 5 --max-retries 0 \
    --gen-model claude-sonnet-5-5 --judge-provider none \
    --prompt-tag-policy per-fact --http-retries 0 --budget-usd 1.09 \
    --out results/holdout_v2_fairtags_sonnet55_standalone.jsonl

  # [T7-A] 로컬 생성기 (집 PC Ollama qwen3-vl:8b, SSH 포트 포워딩 21434→11434, OLLAMA_CONTEXT_LENGTH=8192, API 비용 $0)
  node experiments/pipeline-benchmark/real_llm_eval.mjs \
    --split HOLDOUT --mode pipeline --tasks-per-fact 5 --max-retries 2 \
    --gen-provider openai-compat --gen-model qwen3-vl:8b \
    --gen-endpoint http://127.0.0.1:21434/v1/chat/completions --judge-provider none \
    --http-retries 0 --gen-max-tokens 6000 --gen-timeout-ms 300000 --concurrency 2 \
    --prompt-tag-policy per-fact --out results/holdout_local_qwen3vl8b_fairtags_rules_retry.jsonl
  #   (같은 명령에 --prompt-tag-policy global --out results/holdout_local_qwen3vl8b_global_rules_retry.jsonl)

  # [T7-A] 잠정 참조 판정(opus 서브에이전트) 블라인드 묶음 생성·집계 — 판정 파일은 provisional_ref/verdicts/
  node experiments/pipeline-benchmark/provisional_ref/build_packets.mjs --batch b1 --sources T3_HAIKU_GLOBAL,FAIR_HAIKU,FAIR_SONNET55 --packets 3
  node experiments/pipeline-benchmark/provisional_ref/score_provisional_ref.mjs --out experiments/pipeline-benchmark/provisional_ref/PROVISIONAL_REF_SUMMARY.md

  # [T7-A] 사람 2인 블라인드 채점 집계 (채점 CSV 2개가 모이면)
  node experiments/pipeline-benchmark/score_human_items.mjs --self-test
  node experiments/pipeline-benchmark/score_human_items.mjs --rater1 human_grades_rater_a.csv --rater2 human_grades_rater_b.csv --out <결과>.md

  # 회귀 제어 스위트 (연구 지표 아님)
  node experiments/pipeline-benchmark/regression_fault_suite.mjs

  # 서버 HttpCrossStageVerifier 실제 LLM 연동 검증
  cd server && NEULBOM_LIVE_LLM_TEST=true ./gradlew test --tests "kr.neulbom.api.pipeline.HttpCrossStageVerifierTest"
  ```
