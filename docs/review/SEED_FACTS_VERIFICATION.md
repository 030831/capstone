# 공식 근거 50건 원문 대조 감사 (`seed_facts.json`)

- 감사일·원문 열람일: 2026-12-10 · 대상: `server/src/main/resources/seed/seed_facts.json` 50건(수학 성취기준 10 + 생활·안전 40)
- 이 문서만 새로 썼다. `seed_facts.json`, `art_manifest.json`, 코드, `RESULTS.md`는 고치지 않았다. 고칠 점은 3절에 "수정 권고"로만 적었다.

## 1. 결론

**50건 중 원문 일치 ○ 19건, 부분 일치 △ 27건, 원문과 다름 ✕ 1건, 미확인 3건.**

| 판정 | 건수 | 내용 |
|---|---|---|
| ○ | 19 | 수학 6 + 생활·안전 13 |
| △ | 27 | 수학 3 + 생활·안전 24 |
| ✕ | 1 | 수학 `CURR-2SU01-10` |
| 미확인 | 3 | `LIFE-STORE-01`, `LIFE-STORE-02`, `SAFE-KITCHEN-02` (공식 원문을 찾지 못함) |

이전 감사(2026-12-09)에서는 생활·안전 40건의 원문 대조가 0건이었다. 이번에 국민안전24(행정안전부), 질병관리청, 식품의약품안전처, 경찰청 안전Dream 등의 페이지를 실제로 열어 37건을 판정했다. 판정 기준은 4절에 있다.

### 발표 전에 알아야 할 문제

| # | 무엇이 | 어느 사실에서 | 어떤 영향 |
|---|---|---|---|
| 1 | 성취기준 원문에 없는 내용이 시드 문장에 들어 있다. "묶어 세기와 뛰어 세기로 곱셈의 의미를 이해한다"는 원문 문장이 아니다. 원문은 "곱셈이 이루어지는 실생활 상황과 연결하여 곱셈의 의미를 이해한다"이다. | `CURR-2SU01-10` (✕) | 학생에게 나가는 문항의 근거 문장이 틀렸다. "공식 성취기준 그대로"라고 발표하면 사실과 다르다. |
| 2 | 시드에 적힌 기관과 내용이 실제로 나온 기관이 다르다. 내용 자체는 다른 공식 기관 문서에서 확인된다. | 7건: `SAFE-TRAFFIC-01`(행안부→손 들기는 도로교통공단 보도자료), `SAFE-TRAFFIC-02`(도로교통공단→주로 행안부), `SAFE-MED-01`(질병관리청→식약처), `LIFE-FOOD-01`(질병관리청→식약처), `SAFE-CHEM-02`(질병관리청→한국소비자원), `SAFE-KITCHEN-01`(행안부→식약처), `SAFE-COLD-02`(질병관리청→행안부 한파 행동요령) | "질병관리청·행안부 원문에 근거"라고 말하면 이 7건은 틀린다. 기관 표기를 바로잡아야 한다. |
| 3 | 시드의 수치가 열어 본 원문과 맞지 않거나 원문에서 확인되지 않는다. | `SAFE-BURN-01`: 시드 "15분 이상". 질병관리청 보도자료(2026-02-13)는 "15분 이상", 같은 기관의 국가건강정보포털 `화상` 문서(업데이트 2026-06-04)는 "20분 이상", 행안부 안전24는 "10~15분". / `SAFE-COLD-02`: 시드 "38~42도". 열어 본 질병관리청 문서(`겨울철 동상 및 동창 예방요령`)에는 수치가 없고 행안부 문서는 "약 40°C". | 같은 기관 안에서도 수치가 다르다. Hold-out 24사실에 들어 있어 평가에 쓰인 문장이다. |
| 4 | 시드 문장에만 있고 열어 본 원문에는 없는 문구가 있다. 예: "물을 억지로 먹이지 말고"(목에 걸렸을 때), "'안 돼요, 싫어요'라고 외치며", "튜브나 페트병을 던져 준다", "정해진 개수만 꽂아 사용한다". | `SAFE-CHOKE-01`, `SAFE-STRANGER-02`, `SAFE-WATER-02`, `SAFE-ELEC-02` 등 △ 판정 24건 중 다수 | 어린이용 풀어쓰기일 수 있다. 그러나 "원문 문장"이라고 소개하면 안 된다. 3절에 건별 권고가 있다. |
| 5 | 공식 문서를 못 찾은 3건 | `LIFE-STORE-01/02`(출처명이 "특수교육 실생활 자립생활 기본 수칙"인데 기관이 아니고 문서도 못 찾음), `SAFE-KITCHEN-02`(칼 건네기 수칙을 공식 기관 문서에서 못 찾음) | 근거 사실 50건 중 3건은 현재 "공식 근거"라고 부를 수 없다. |
| 6 | 생활·안전 40건의 `standardCode`(`MOIS-QUAKE-01` 등)는 기관이 발급한 코드가 아니라 팀 내부 식별자다. | 40건 | 발표·문서에서 "공식 코드"라고 쓰면 안 된다. 수학 10건의 `[2수학01-07]` 등은 교육부 고시의 실제 성취기준 코드다. |
| 7 | `seed_facts.json`이 이전 감사 이후(2026-12-10 04:09 수정) 바뀌었다. `RESULTS.md` 25줄의 "`art_manifest.json` 35종과 100% 정합" 문구는 지금 시드와 맞지 않는다. | 40건 | 40건의 허용 태그에 `art_manifest.json`에 없는 아이콘 태그 33종이 들어 있다(서버는 시작할 때 `SceneAssetSeeder`가 따로 등록한다). 실험 로그와 시드를 같은 판으로 보면 안 된다. |

### 그림 태그·위험 표시 확인 결과

- `safetyTagCatalog.js`의 태그 수를 실제로 세었다. **68개**(그림 `art` 35 + 아이콘 `icon` 33). 지시서의 68태그가 맞다.
- 50건이 쓰는 태그는 **67종**이고 모두 카탈로그에 있다. 사용하지 않는 태그는 `counter` 1종이다. 한 사실 안의 중복은 0건이다.
- 아이콘 33종은 40건의 허용 태그에 모두 들어 있다. `art_manifest.json`(35종)에는 없지만 서버 `SceneTags.java`의 33종과 카탈로그 아이콘 33종은 이름이 정확히 같고, `SceneAssetSeeder`가 시작할 때 `assets`에 등록한다. 수학 10건의 태그는 전부 `art_manifest.json`에 있다.
- `art_manifest.json`↔카탈로그 불일치 2종은 그대로다. 매니페스트에만 `scene_fruit_alt`, 카탈로그·`public/art`에만 `counter`. 시드는 이 둘을 쓰지 않는다.
- 안전·생활 40건 허용 태그 167개 중 마스코트가 73개(44%)다. 마스코트만 허용된 사실은 `LIFE-WASH-02` 1건이다(이전 감사 8건). 내용과 무관한 `chair`가 7건(`SAFE-FIRE-01`, `SAFE-QUAKE-01`, `SAFE-BLEED-01`, `SAFE-CHOKE-02`, `SAFE-BLEED-02`, `SAFE-FLOOD-02`, `SAFE-COLD-02`), `pencil`·`tangerine`이 `SAFE-KITCHEN-02`에 있다.
- `riskFlag`: `SAFE-*` 34건과 수학 10건은 맞다(안전 34건 Y, 수학 N). `LIFE-*` 6건은 N이다. 그중 `LIFE-FOOD-01/02`는 위험 행동 힌트가 "상한 음식 먹기", "음식을 오래 방치"라서 Y로 볼 여지가 있다(3절).
- Hold-out 24사실의 원문 대조: ○ 6건, △ 17건, ✕ 0건, 미확인 1건. 상세는 3절 끝의 표에 있다.

## 2. 50건 감사표

범례 — ○ 열어 본 원문과 일치 / △ 부분 일치(시드에 원문에 없는 내용이 있거나 기관이 다름) / ✕ 원문과 다름 / 미확인(원문을 못 찾음). 기관이 시드와 다르면 최고 △로 두었다. "열람"은 모두 2026-12-10이다. `국민안전24`는 시드에 적힌 "국민재난안전포털"의 현재 이름이다(사이트 머리글 표기).

### 2-1. 수학 10건 (원문 = `sources/` 발췌, 국가교육과정정보센터 PDF 기반)

기관(`sourceOrg`)은 10건 모두 발췌 머리글의 고시 번호와 같다(기본 교육과정 "교육부 고시 제2022-34호", 공통 "제2022-33호"). 코드는 10건 모두 발췌에 있다. 원문 URL은 발췌의 출처 안내인 https://ncic.re.kr/inv/org/list.do 이다. PDF를 직접 열지는 않았다.

| factId | 판정 | 원문과 다른 점 |
|---|---|---|
| `CURR-2MATH01-07` | △ | 본문 "다섯 개 이하 구체물의 개수를 센다." 해설 "하나, 둘, 셋, 넷, 다섯으로 … 직접 세어". 시드의 "전체 개수를 안다"는 원문에 없다. |
| `CURR-4MATH01-01` | ○ | 본문 "열 개 이하의 구체물 개수를 센다." 해설 "일대일로 대응하며 세고 마지막 구체물에 대응하는 개수의 이름이 전체의 개수". |
| `CURR-4MATH01-08` | ○ | 본문 "합이 9 이하인 더하기를 하고 덧셈식으로 나타낸다." 해설 "구체물과 반 구체물을 활용하여". |
| `CURR-6MATH01-04` | ○ | 본문 "합이 10이 되는 더하기…" 해설 "10의 보수 관계를 파악", "구체물을 가르고 모으는 활동". |
| `CURR-9MATH01-08` | ○ | 본문 "실생활에서 활용되는 곱셈의 의미를 안다." 해설 "곱셈의 의미는 배의 개념과 동수누가를 통해 다룬다". |
| `CURR-9MATH01-09` | ○ | 본문 "곱셈구구의 원리를 알고 1단부터 9단까지 나타낸다." 시드는 "곱셈식으로"만 덧붙임(의미 같음). |
| `CURR-9MATH01-10` | △ | 본문 "곱셈구구를 활용하여 실생활 문제를 해결한다." "가게에서 묶음 물건의 전체 개수"는 시드가 좁힌 표현. |
| `CURR-2SU01-10` | ✕ | 본문 "곱셈이 이루어지는 실생활 상황과 연결하여 곱셈의 의미를 이해한다." 시드의 "묶어 세기와 뛰어 세기로"는 곱셈 문장이 아니다. 발췌의 "묶어 세기, 뛰어 세기"는 "수 세기가 필요한 장면" 고려사항이다. `safeActionHint`의 "뛰어 세기"도 같은 이유로 근거 없음. |
| `CURR-2SU01-11` | ○ | 본문 "곱셈구구를 이해하고, 한 자리 수의 곱셈을 할 수 있다." 시드는 "정확하게"만 덧붙임. |
| `CURR-12MATH01-11` | △ | 본문 "실생활에서 활용되는 나눗셈의 의미를 안다." "물건을 똑같이 나누어 담는 상황"은 발췌에 근거가 없다. |

### 2-2. 생활·안전 40건

기관 칸의 화살표(→)는 "시드가 적은 기관 → 내용이 실제로 나온 기관"이다. 인용은 열어 본 원문의 구절이다. `국민안전24 행동요령`의 URL은 모두 `https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=…` 형태이고, 아래에는 `category` 값까지 적었다.

| factId | 기관 | 판정 | 원문과 다른 점 (원문 구절) | 원문 URL |
|---|---|---|---|---|
| `SAFE-CHOKE-01` | 질병관리청 포털(해당 페이지 `cntnts_sn=6227`은 본문이 비어 못 읽음) → 질병관리청 정책뉴스, E-Gen | △ | "기침을 하지 못하는 성인이나 1세 이상의 소아환자를 발견하면 즉시 등 두드리기를 시행한다 … 5회의 복부 밀어내기를 시행한다". E-Gen "주변에 119에 신고를 요청한다". 시드의 "물을 억지로 먹이지 말고"는 열어 본 원문에 없다. 시드는 등 두드리기·복부 밀어내기를 빼고 119·어른 요청만 남겼다. | https://www.korea.kr/news/policyNewsView.do?newsId=148959537 · https://www.e-gen.or.kr/egen/first_aid_basics.do?contentsno=19 |
| `SAFE-FIRE-01` | 행정안전부 국민안전24 일치 | ○ | "대피할 때는 엘리베이터를 절대 이용하지 않고 계단을 통하여", "젖은 수건 또는 담요를 활용하여 계단을 통해 밖으로 대피", 영상 안내 "몸을 낮추고 젖은손수건으로 코와 입을 막고". 시드 "비상 계단"은 원문 "계단". | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=fires |
| `SAFE-FIRE-02` | 행정안전부 국민안전24 일치 | ○ | "“불이야!”라고 소리치거나 비상벨을 눌러 주변에 알리도록", "안전하게 대피한 후 119에 신고합니다." | 같은 URL (`category=fires`) |
| `SAFE-ELEC-01` | 행정안전부 국민안전24 일치 | ○ | "손이 젖었을 때에는 반드시 물기를 닦고", "전기코드는 반드시 플러그를 잡고 뽑아야", "젖은 손으로 플러그나 스위치를 잡으면 안 됩니다." ("마른 수건"은 시드 표현) | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=electircGasAccident |
| `SAFE-GAS-01` | 행정안전부 국민안전24 일치 | △ | 원문 "(가스 누출 시) 먼저 코크와 중간밸브, 용기밸브를 잠그고 창문과 출입문을 열어 환기를 시킵니다 … 전기기구는 절대 조작하지 않습니다." 시드에는 밸브 잠금 단계가 없고, "라이터"와 "밖으로 나와 신고"는 이 문서에 없다. 절차 순서가 다르다. | 같은 URL (`category=electircGasAccident`) |
| `SAFE-QUAKE-01` | 행정안전부 국민안전24 일치 | ○ | "흔들리는 동안은 탁자 아래로 들어가 몸을 보호하고, 탁자 다리를 꼭 잡습니다.", "흔들림이 멈추면 전기와 가스를 차단하고", "계단을 이용 (엘리베이터 사용 금지)". 시드 "머리를 보호"는 원문 "몸을 보호". | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=earthQuake |
| `SAFE-BURN-01` | 질병관리청 일치 | △ | **수치 확인.** 질병관리청 정책뉴스(2026-02-13) "흐르는 찬물을 이용하며 15분 이상 화상 부위를 식혀준다 … 얼음을 직접 대지 말고 … 연고나 로션, 치약 등을 바르지 않는다". 같은 기관의 포털 `화상`(업데이트 2026-06-04)은 "흐르는 찬물로 20분 이상". 안전24는 "10~15분". 시드의 "된장"은 열어 본 질병관리청 문서에 없다. | https://www.korea.kr/news/policyNewsView.do?newsId=148959537 · https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6584 |
| `SAFE-TRAFFIC-01` | 행정안전부 → 행안부 + 도로교통공단 | △ | 안전24 "우선 멈추어 좌우를 살피는 습관", "횡단보도에서 신호가 바뀌더라도 차량의 진행유무를 반드시 확인합시다". "차가 멈추는 것을 확인한 후 손을 들고 걷기"는 도로교통공단 보도자료(작성 2021-03-05)에만 있다. | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=trafficAccident · https://www.koroad.or.kr/main/board/6/7568/board_view.do |
| `SAFE-MED-01` | 질병관리청 → 식품의약품안전처 | △ | 의약품안전나라 "정해진 용량과 용법에 따라 어린이에게 약을 주고, 어린이가 혼자서 약을 먹게 하지 마세요." "다른 사람의 약이나 모르는 알약은 먹지 않는다"는 열어 본 원문에 없다. 질병관리청 포털 해당 문서는 못 찾음. | https://nedrug.mfds.go.kr/cntnts/127 |
| `SAFE-CHEM-01` | 질병관리청 일부 일치 | △ | 질병관리청 포털 `가정 내 아동안전`: "생활 화학제품은 어린이 보호 포장이 되어 있는지 확인하고, 사용 후 어린이의 손이 닿지 않는 곳에 보관", 눈에 들어가면 "비비지 말고 흐르는 물로 씻어 낸 후 응급실". 시드의 "음료수 병에 옮겨 담지 않으며"는 열어 본 원문에 없다(검색 결과 요약에만 있고 해당 질병관리청 페이지는 404). | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=5481 |
| `SAFE-BLEED-01` | 질병관리청 일치 | △ | 포털 `코피(비출혈)`(업데이트 2026-07-21): "고개를 앞으로 숙여서 흡인을 방지", "고개를 숙인 상태에서 10~5분정도 엄지와 검지로 코를 꼭 쥐어보는 것". 시드의 "콧방울을 부드럽게"는 원문과 다르다(원문은 "꼭"). 소방청 정책뉴스는 "움푹 파인 곳을 누르고". | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=3768 · https://www.korea.kr/news/policyNewsView.do?newsId=148900570 |
| `SAFE-HEAT-01` | 질병관리청 일치 | △ | 포털 `기후변화에 의한 폭염`: "휴식을 위해 그늘 또는 통풍이 잘되는 장소", "매 20분마다 한 컵"의 물. 안전24 "야외활동을 최대한 자제하고", "창문이 닫힌 자동차 안에는 노약자나 어린이를 홀로 남겨두지 않습니다". 시드의 "한낮"이라는 시간대 문구는 찾지 못함. | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=3848 · https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=heatWave |
| `LIFE-WASH-01` | 질병관리청 일치 | ○ | 포털 `손씻기` 요약 "물과 비누를 이용해 30초 이상 꼼꼼하게". 정책뉴스 "흐르는 물에 비누로 30초 이상", "집에 와서! 화장실 다녀와서! 음식 먹기 전!". (같은 포털 본문에는 "약 15~30초 정도가 적당"도 함께 적혀 있어 문서 안에서 표기가 갈린다.) | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6545 · https://www.korea.kr/news/policyNewsView.do?newsId=148906974 |
| `LIFE-FOOD-01` | 질병관리청 → 식품의약품안전처 | △ | 식약처 소비기한 Q&A(정책브리핑 2023-01-30) "소비기한이 경과된 제품을 섭취해서는 안 됩니다." "이상한 냄새가 나는 음식", "어른에게 확인한 뒤 버린다"는 열어 본 원문에 없다. | https://www.korea.kr/news/healthView.do?newsId=148911057 |
| `LIFE-STORE-01` | "특수교육 실생활 자립생활 기본 수칙" (기관 아님) | 미확인 | 이 이름의 문서·기관을 검색으로 찾지 못함(교육부·국립특수교육원 자료 포함). 열 수 있는 원문 없음. | 없음 |
| `SAFE-ELEC-02` | 행정안전부 국민안전24 일치 | △ | "하나의 콘센트나 멀티탭에 여러 개의 고용량 전기기기를 동시에 연결하여 사용 하지 맙시다.", "정격전압·정격전류 및 허용전력 범위 내에서 사용", "사용하지 않는 전열기구는 전원을 끄고 … 플러그를 뽑아 둡시다". 시드의 "정해진 개수만"은 원문의 기준(허용 전력)과 다르다. | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=electircGasAccident |
| `SAFE-GAS-02` | 행정안전부 국민안전24 일치 | △ | "가스사용 후에는 연소기 코크와 중간밸브를 꼭 잠가야합니다." "퓨즈콕"이라는 용어와 "불이 완전히 꺼졌는지 확인"은 이 문서에 없다. "가스레인지 주위에는 가연성 물질(빨래, 스프레이 통 등)을 가까이 두지 맙시다"는 위험 힌트와 일치. | 같은 URL (`category=electircGasAccident`) |
| `SAFE-CHOKE-02` | 질병관리청 일치 | △ | 질병관리청 정책뉴스(2026-02-13) 예방수칙 "잘게 썰고, 꼭꼭 씹으세요." "(수칙) 영유아·고령자는 보호자 관찰하에 식사". 시드의 "떡이나 젤리, 사탕"과 "앉은 자세"는 원문에 없다. | https://www.korea.kr/news/policyNewsView.do?newsId=148959537 |
| `LIFE-WASH-02` | 질병관리청(당시 질병관리본부 보도자료) 일치 | ○ | "손이 아닌 휴지, 손수건으로 입과 코를 가리고 하고, 사용한 휴지는 휴지통에 버리기", "손이 아닌 옷소매 위쪽으로", "기침한 후에는 흐르는 물에 비누로 손 씻기". 보건복지부 게시(작성 2015-07-08). | https://mohw.go.kr/board.es?act=view&bid=0027&cg_code=&list_no=324117&mid=a10503010300&tag= |
| `LIFE-FOOD-02` | 식품의약품안전처 일치 | ○ | "냉장식품은 5˚C 이하", "조리한 음식이 상온에 오랜시간 방치되지 않도록", "가급적 조리후 2시간 이내 섭취", "나물무침, 김밥, 샐러드 등"에 대한 안내. 시드는 수치를 쓰지 않았다. | https://www.mfds.go.kr/brd/m_827/view.do?seq=3609 |
| `LIFE-STORE-02` | "특수교육 실생활 자립생활 기본 수칙" (기관 아님) | 미확인 | `LIFE-STORE-01`과 같다. | 없음 |
| `SAFE-HEAT-02` | 질병관리청 일치 | ○ | 포털 `기후변화에 의한 폭염`: "통풍이 잘 되는 그늘이나 에어컨이 작동되는 실내로 이동", "의식이 없는 경우에는 물이 기도로 흘러 들어가 질식사를 할 수 있기 때문에 절대 물을 먹이지 않습니다", "119에 신고". 옷은 포털 "옷을 벗기고", 안전24 "환자의 옷을 느슨하게". | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=3848 · https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=heatWave |
| `SAFE-QUAKE-02` | 행정안전부 국민안전24 일치 | △ | "건물 밖에서는 가방이나 손으로 머리를 보호하며, 건물과 거리를 두고", "운동장이나 공원 등 넓은 공간으로 대피합니다.(차량 이용 금지)". 시드의 "담장이나 전봇대, 유리창 가까이 서지 말고"는 열어 본 페이지에 없다(행안부 소책자 PDF는 열지 못함). | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=earthQuake |
| `SAFE-BURN-02` | 질병관리청 일부 일치 | △ | 포털 `가정 내 아동안전`: "뜨거운 물에 젖은 옷은 강제로 벗기지 말고 가위로 제거해". E-Gen "뜨거운 액체에 화상을 입은 경우 옷을 벗기지 않고 냉각시킨다". "옷 위로 시원한 물을 부어" 방법과 "어른과 함께 병원"은 원문과 표현이 다르다. | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=5481 · https://www.e-gen.or.kr/egen/heat_iced_damage.do?contentsno=37 |
| `SAFE-TRAFFIC-02` | 도로교통공단 → 행안부 + 도로교통공단 | △ | 안전24 보행자 "보행 중 휴대폰과 이어폰 사용하지 않기", "주위를 살피면서 걷기", "사람은 인도로 다니고". 도로교통공단 보도자료는 "이어폰을 낀 채 휴대전화 등을 가지고 놀며 걷지 않기"만 확인. "도로교통공단 어린이·보행자 교통안전 수칙"이라는 문서는 못 찾음. | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=pedestrianSafety · https://www.koroad.or.kr/main/board/6/7568/board_view.do |
| `SAFE-MED-02` | 식품의약품안전처 일치 | △ | 의약품안전나라 "의사나 약사의 특별한 지시가 없는 한 충분한 양의 물과 함께 복용", "커피, 차, 주스, 탄산음료 등과 복용할 경우 일부 약물의 작용에 영향을 미칠 수 있으니 주의". 시드의 "깨끗한 미지근한 물", "속이 상하지 않는다"와 우유는 열어 본 페이지에 없다. 원문은 "일부 약물"로 한정. | https://nedrug.mfds.go.kr/cntnts/127 |
| `SAFE-CHEM-02` | 질병관리청 → 한국소비자원 | △ | "산성계 세정제 + 염소계 표백제(락스)성분 함께 사용 → 인체에 치명적인 염소가스 발생". 시드의 "식초"와 "창문을 열어 환기"는 열어 본 페이지에 없다. | https://www.kca.go.kr/webzine/board/view?menuId=MENU00307&linkId=36&div=kca_1904 |
| `SAFE-BLEED-02` | 질병관리청 일치 | ○ | 포털 `가정 내 아동안전`: "출혈이 있으면 소독 거즈나 깨끗한 천으로 상처 부위를 완전히 덮고 손가락이나 손바닥으로 압박해 지혈합니다." "수건"은 시드 표현, "어른에게 알린다"는 시드가 덧붙임. | https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=5481 |
| `SAFE-ELEV-01` | 행정안전부 국민안전24 일치 | ○ | "엘리베이터에 갇힌 경우 무리한 탈출은 위험합니다. 당황하지 말고 비상버튼을 눌러 구조요청을 합니다.", "비상환기구는 탈출구가 아니므로 열려고 하지 맙시다.", "출입문을 강제로 개방하는 행위를 하지 맙시다." | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=elevatorSafetyAccident |
| `SAFE-ELEV-02` | 행정안전부 국민안전24 일치 | △ | "핸드레일을 잡아주세요.", "황색 안전선 안쪽에 타야 합니다.", "핸드레일 밖으로 머리나 팔을 내밀지 말아야 합니다.", "주행방향을 거슬러 타거나 장난을 하지 맙시다." 시드의 "걷거나 뛰지 않는다"는 이 문서에 없다. | 같은 URL (`category=elevatorSafetyAccident`) |
| `SAFE-FLOOD-01` | 행정안전부 국민안전24 일치 | ○ | "개울가, 하천변, 해안가 등 급류에 휩쓸릴 수 있는 지역 … 접근하지 말고", "침수된 도로, 지하차도, 교량 등은 사람과 차량의 통행을 엄격히 금지", "하수도, 맨홀 근처는 … 접근을 금지", "건물 안에 물이 조금이라도 차오를 경우 즉시 높은 곳 혹은 주변 대피장소로 이동". | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=heavyRain · https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=inundation |
| `SAFE-FLOOD-02` | 행정안전부 국민안전24 일치 | △ | "외출을 삼가하며", "창문이나 유리문에서 되도록 떨어져 있도록 합니다.", "공사장, 가로등, 신호등, 전신주, 지하공간 등 위험지역에는 접근하지 않도록", "바닷가로 나가지 않습니다." 시드의 "간판 … 가로수 아래로 지나가지 말고"는 원문에 이 표현이 없다(간판·가로수는 파손 위험 설명에만 나옴). | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=typhoon · https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=strongWind |
| `SAFE-WATER-01` | 행정안전부 일치 | △ | 행안부 안전 배움터 "물에 들어가기 전에는 반드시 준비운동", "물에 들어가기 전에 심장에서 먼 곳부터 물을 적십니다", "구명조끼를 입는다", "보호자의 관찰이나 안전요원이 있는 곳에서". 시드의 "다리·팔 순서"는 이 페이지에서 "손, 발을 물에 적신다". | https://www.mois.go.kr/chd/sub/a06/summer/screen.do · https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=summerWaterPlay |
| `SAFE-WATER-02` | 행정안전부 일치 | △ | 안전24 "익수사고 발생 시 주위에 소리쳐 알리고(즉시 119에 신고) 구조하려고 함부로 물속에 뛰어 들지 않아야 합니다.", "물놀이 현장에 비치된 안전장비 (구명환, 구명조끼, 구명 로프 등)". 시드의 "튜브나 페트병"은 열어 본 원문에 없다(원문은 구명환·구명조끼·로프, 긴 나뭇가지·밧줄). | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=summerWaterPlay |
| `SAFE-COLD-01` | 행정안전부 국민안전24 일치 | ○ | "옷 주머니에 손을 넣거나, 스마트폰을 보면서 걷지 않습니다.", "보폭을 평소보다 10~20% 줄입니다.", "외출 시 목도리, 장갑 모자 등을 착용하고 주머니 손 넣지 않기". | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=coldWave |
| `SAFE-COLD-02` | 질병관리청 → 행정안전부 한파 행동요령 | △ | **수치 확인 불가.** 안전24 "동상에 걸렸을 때는 비비거나 갑자기 불에 쬐어서는 안 되며, 따뜻한 물(약 40°C)로 세척 후에 보온을 유지한 채로 즉시 병원". 질병관리청 `겨울철 동상 및 동창 예방요령`은 "뜨겁지 않은 따뜻한 물(팔꿈치를 담가서 불편하지 않은 정도)"이며 수치가 없다. "38~42도"는 열어 본 원문에 없다. 질병관리청 포털 `동상`(`cntnts_sn=5354`)은 본문이 비어 못 읽음. | https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=coldWave · https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=2050 |
| `SAFE-STRANGER-01` | 경찰청·행정안전부 → 경찰청 안전Dream 일치 | ○ | "쇼핑몰이나 공원 등에서 길을 잃을 경우, 무작정 길을 걷지 말고 그 자리에서 멈춰 서서 기다리게 하고, 주위 어른들이나 경찰관에게 도움을 요청". 시드의 "매장 직원"은 "주위 어른" 안에 든다. | https://www.safe182.go.kr/cont/homeLogContents.do?contentsNm=182_abduct_main |
| `SAFE-STRANGER-02` | 경찰청 일치 | △ | 안전Dream "낯선 사람이 주는 음식, 선물은 받지 않습니다.", "낯선 사람이 자신의 이름을 부르며 데려 가려고 할 때에는 소리를 질러 주위 사람들에게 도움", "부모가 병원에 입원했다고 거짓말하거나" 유인하는 수법. 행안부 정책뉴스(2026-02-24) "아는 어른이나, 도움을 요청하는 어른도 보호자 허락 없이는 절대 따라가지 않아요.", "큰소리로 도움을 요청해요". 시드의 인용 문구 "'안 돼요, 싫어요'"와 "사람이 많은 곳으로 피한다"는 열어 본 원문에 없다. | https://www.safe182.go.kr/cont/homeLogContents.do?contentsNm=182_abduct_main · https://www.korea.kr/news/policyNewsView.do?newsId=148959884 |
| `SAFE-KITCHEN-01` | 행정안전부 → 식품의약품안전처(식품안전나라) | △ | "금속 재질의 용기나 알루미늄 호일 등은 … 불꽃을 일으켜 화재 위험이 있으니 사용하면 안 됩니다.", "계란, 밤 등 껍질이 있는 식품은 껍질을 제거하거나 칼집을 낸 후 조리". 시드의 "터질 수 있으므로"라는 설명은 원문에 없다. 행안부 문서가 아니다. | https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?menu_no=2694&bbs_no=bbs231&ntctxt_no=1082132 |
| `SAFE-KITCHEN-02` | 행정안전부 | 미확인 | "칼·가위를 건넬 때 손잡이 쪽을 내민다"를 담은 공식 기관 문서를 못 찾음. 찾은 것은 어린이집 교육 자료(비공식)와, 정책브리핑의 "칼이나 포크·가위·채칼 등 날카로운 물건은 아이들의 손이 닿지 않는 곳에 보관"뿐. | 없음 |

## 3. 수정 권고 (이번에 고치지 않음)

seed를 바꾸면 이미 끝난 Hold-out 실험 로그와 문장이 달라지므로, 바꾸는 시점은 사용자가 정한다.

### 3-1. 원문과 다른 문장

| factId | 무엇을 | 무엇으로 |
|---|---|---|
| `CURR-2SU01-10` | `factText`의 "묶어 세기와 뛰어 세기로" 삭제. `safeActionHint`의 "뛰어 세기" 삭제 | "곱셈이 이루어지는 실생활 상황과 연결하여 곱셈의 의미를 이해한다." (원문). 같은 개수씩 묶인 것을 더하는 행동 안내는 `[9수학01-08~10]` 해설의 "배의 개념과 동수누가"로 대체 |
| `CURR-2MATH01-07` | "전체 개수를 안다" | 삭제 또는 `safeActionHint`로 이동 |
| `CURR-9MATH01-10`, `CURR-12MATH01-11` | 시드가 좁힌 상황 문장("가게에서 묶음 물건", "똑같이 나누어 담는") | `factText`는 성취기준 본문 그대로, 상황 서술은 `safeActionHint`로 이동 |
| `SAFE-BURN-01` | "15분 이상", "된장" | 출처를 "질병관리청 설 연휴 안전수칙(2026-02-13, 15분 이상)"으로 못 박거나, 포털 현행 문서에 맞춰 "20분 이상"으로 변경. "된장"은 질병관리청 근거를 찾을 때까지 힌트에서 빼기 |
| `SAFE-COLD-02` | "38~42도" | 행안부 문구 "따뜻한 물(약 40°C)" 또는 질병관리청 문구 "뜨겁지 않은 따뜻한 물"로 교체. 질병관리청 포털 `동상` 본문은 열지 못했으므로 그 페이지를 확인한 뒤 수치 결정 |
| `SAFE-GAS-01` | 밸브 잠금 단계 없음, "라이터", "밖으로 나와 신고" | 원문 순서 "코크·중간밸브 잠금 → 창문 열어 환기 → 전기기구 조작 금지". "라이터"와 "신고"는 다른 근거(한국가스안전공사 등)를 확보한 뒤 유지 |
| `SAFE-ELEC-02` | "정해진 개수만" | "허용 전력 범위 안에서" |
| `SAFE-CHOKE-01` | "물을 억지로 먹이지 말고" | 근거를 못 찾았으므로 삭제하거나 근거 문서 확보. 원문 절차(기침 유도 → 등 두드리기 5회 → 복부 밀어내기 5회, 119 신고 요청)와의 차이를 의도한 단순화인지 확인 |
| `SAFE-CHOKE-02` | "떡이나 젤리, 사탕", "앉은 자세" | "잘게 썰고 꼭꼭 씹는다", "영유아·고령자는 보호자 관찰하에 식사" |
| `SAFE-BLEED-01` | "콧방울을 부드럽게" | "엄지와 검지로 코를 꼭 쥐고 5~10분"(원문 표기 "10~5분") |
| `SAFE-WATER-01` | "다리·팔 순서" | "손·발부터 물을 적신다" |
| `SAFE-WATER-02` | "튜브나 페트병" | "구명환·구명조끼·구명 로프 등 비치된 장비" |
| `SAFE-FLOOD-02` | "간판·가로수 아래" | "공사장·가로등·전신주·지하공간 등 위험지역에 접근하지 않는다" |
| `SAFE-ELEV-02` | "걷거나 뛰지 않는다" | "주행 방향을 거슬러 타거나 장난하지 않는다" |
| `SAFE-STRANGER-02` | "'안 돼요, 싫어요'" 인용 | "큰소리로 도움을 요청한다"(원문) |
| `SAFE-QUAKE-02` | "담장·전봇대·유리창" | 행안부 소책자 PDF에서 확인한 뒤 유지, 확인 전에는 삭제 |
| `SAFE-HEAT-01` | "한낮" | 삭제 또는 질병관리청 문구로 교체 |
| `SAFE-CHEM-01`, `SAFE-CHEM-02`, `SAFE-MED-01`, `SAFE-MED-02`, `LIFE-FOOD-01`, `SAFE-KITCHEN-01`, `SAFE-BURN-02` | 원문에 없는 문구("음료수 병", "식초·환기", "다른 사람 약", "미지근한 물·우유", "이상한 냄새", "터질 수") | 표의 "원문과 다른 점"에 적은 원문 구절로 교체하거나 삭제 |

### 3-2. 기관·출처 표기

| factId | 지금 | 바꿀 값 |
|---|---|---|
| `SAFE-TRAFFIC-01` | 행정안전부 국민재난안전포털 교통안전 수칙 | 행정안전부 국민안전24 + 도로교통공단 보도자료(2021-03-05) |
| `SAFE-TRAFFIC-02` | 도로교통공단 어린이·보행자 교통안전 수칙 | 행정안전부 국민안전24 보행자 안전 + 도로교통공단 보도자료. 코드 접두 `KOROA`는 도로교통공단 약칭 `KoROAD`의 오기로 보임 |
| `SAFE-MED-01` | 질병관리청 국가건강정보포털 | 식품의약품안전처 의약품안전나라 `약물복용 안전수칙` |
| `LIFE-FOOD-01` | 질병관리청 | 식품의약품안전처 소비기한 Q&A |
| `SAFE-CHEM-02` | 질병관리청 국가건강정보포털 | 한국소비자원 `욕실세정제, 락스와 함께 쓰면 위험` |
| `SAFE-KITCHEN-01` | 행정안전부 가정 내 주방 안전수칙 | 식품의약품안전처 식품안전나라 `전자레인지 전용 식품용기, 바로 알고 사용해요!` |
| `SAFE-COLD-02` | 질병관리청 국가건강정보포털 동상 응급처치 | 행정안전부 국민안전24 한파 행동요령(또는 질병관리청 `겨울철 동상 및 동창 예방요령`) |
| `SAFE-STRANGER-01/02` | 경찰청·행정안전부 / 경찰청, 코드 접두 `MOIS` | 경찰청 안전Dream(safe182.go.kr). 코드 접두를 `MOIS`로 쓴 것은 안전Dream이 경찰청 소관이므로 어긋남 |
| `LIFE-STORE-01/02`, `SAFE-KITCHEN-02` | 기관 아님 / 문서 못 찾음 | 근거 문서를 확정하기 전까지 "공식 근거 없음"으로 표시. 발표에서는 공식 근거 47건으로 말하는 쪽이 안전하다 |
| 40건 공통 | `standardCode` | 발표·문서에서 "내부 근거 ID"로 부르고 "공식 성취기준 코드"로 쓰지 않는다. 가능하면 원문 URL·열람일을 `sourceUrl` 칸으로 추가 |

### 3-3. 태그·위험 표시·기타

- `art_manifest.json`의 `scene_fruit_alt`와 카탈로그의 `counter` 불일치를 맞춘다. `counter`는 어떤 사실도 쓰지 않는다.
- 내용과 무관한 허용 태그 `chair`(7건), `pencil`·`tangerine`(`SAFE-KITCHEN-02`)을 의미 있는 태그로 바꾸거나 뺀다. `LIFE-WASH-02`는 마스코트만 허용이다.
- `LIFE-FOOD-01/02`의 `riskFlag`를 Y로 볼지 결정한다. `experiments/pipeline-benchmark/prompts.mjs`의 `buildReferenceAuditSystemPrompt` 기준으로 `riskFlag=Y`일 때만 "위험 행동을 올바른 행동으로 안내함" 검사(`RISKY_ANSWER_FLIP`)가 걸린다.
- `RESULTS.md` 25줄의 "`art_manifest.json` 35종 … 100% 정합" 문구는 아이콘 33종이 `SceneAssetSeeder`로 따로 등록된다는 설명을 덧붙이거나 지금 시드 기준으로 다시 쓴다.
- 코드 주석 `FactSourceLoader.java`, `FactSourceSeedRunner.java`의 "25건"은 이번에 다시 확인하지 않았다(이전 감사 권고 유지).

### 3-4. Hold-out 24사실 판정

Hold-out(`facts_split.json`의 HOLDOUT) 24사실: ○ 6, △ 17, ✕ 0, 미확인 1.

| 판정 | factId |
|---|---|
| ○ (6) | `SAFE-QUAKE-01`, `SAFE-BLEED-02`, `SAFE-ELEV-01`, `SAFE-FLOOD-01`, `SAFE-COLD-01`, `SAFE-STRANGER-01` |
| △ — 수치·절차가 원문과 다름(4) | `SAFE-BURN-01`(15분/20분), `SAFE-COLD-02`(38~42도), `SAFE-WATER-02`(튜브·페트병), `SAFE-QUAKE-02`(담장·전봇대) |
| △ — 기관 표기가 다름(5) | `SAFE-TRAFFIC-01`, `SAFE-TRAFFIC-02`, `SAFE-MED-01`, `SAFE-CHEM-02`, `SAFE-KITCHEN-01` |
| △ — 원문에 없는 표현이 일부 있음(8) | `SAFE-BURN-02`, `SAFE-MED-02`, `SAFE-CHEM-01`, `SAFE-BLEED-01`, `SAFE-ELEV-02`, `SAFE-FLOOD-02`, `SAFE-WATER-01`, `SAFE-STRANGER-02` |
| 미확인 (1) | `SAFE-KITCHEN-02` |

## 4. 감사 방법, 한계, 이전 감사본 대비, 출처

### 4-1. 방법

- 시드 JSON 50건을 파이썬(`-I`)으로 읽어 건별 `sourceOrg`, `factText`, `safeActionHint`, `dangerActionHint`, `riskFlag`, `allowedImageTags`를 대조했다.
- 수학 10건: `sources/` 발췌 3개에서 코드와 본문·해설 문장을 찾아 대조했다(이전 감사와 같은 방법, 같은 결과).
- 생활·안전 40건: `curl`(브라우저 형태 User-Agent)로 원문 HTML을 받아 텍스트로 바꾼 뒤 해당 구절을 직접 읽었다. 국민안전24 행동요령 페이지는 서버가 본문을 HTML에 넣어 주어 읽을 수 있었다. 검색 결과 요약만 보고 판정한 건은 없다. 검색 요약에만 나온 내용은 "열어 본 원문에 없음"으로 적었다.
- 판정 기준: ○ = 시드 문장의 모든 주장이 열어 본 원문에 있고 기관도 맞음(의미가 같은 어휘 차이, 어린이용 "어른에게 알린다" 같은 덧붙임은 메모만). △ = 시드에 원문에서 못 찾은 주장·수치·절차가 있거나, 내용은 맞지만 기관이 다름. ✕ = 원문과 다른 주장. 미확인 = 공식 원문을 찾지 못함.
- 태그: `safetyTagCatalog.js`의 `kind: 'art'|'icon'` 항목을 파이썬으로 세고, 시드 허용 태그·`art_manifest.json`의 `items`·`public/art/*.webp`·`SceneTags.java`와 집합 비교했다.

### 4-2. 한계

- 열지 못한 페이지: 질병관리청 국가건강정보포털 `cntnts_sn=6227`(기도폐쇄), `5354`(동상), `5501`(화상 구판), `5509`, `6226`, `5805`, `18`, `3469`는 같은 크기(145,973바이트)의 본문 없는 기본 화면만 돌아왔다(`curl`과 `WebFetch` 모두). 질병관리청 갤러리 `어린이 중독사고 예방을 위한 안전수칙`(`list_no=146037`)은 404였다. `safe182.go.kr/mob/safe/safeInfoMiss.do`도 404였다. 이 페이지들에 기대는 판정(`SAFE-CHOKE-01`, `SAFE-COLD-02`, `SAFE-CHEM-01`의 해당 구절)은 대체 문서로 판정했고 그렇게 적었다.
- 열지 못한 것: 행정안전부 `지진 국민행동요령(소책자).pdf`(13.6MB), 도로교통공단의 보행자·어린이 교통안전 수칙 전용 페이지(검색으로 찾지 못함), 한국가스안전공사 자료, 질병관리청의 손씻기 "언제 씻나" 그림.
- `WebFetch`는 국민안전24와 포털 페이지의 본문을 읽지 못해(메뉴만 돌려줌) 쓰지 않았다.
- 이전 감사 때의 시드 사본이 없어 "무엇이 바뀌었는지"는 문장 단위로 비교하지 못했다. 파일 수정 시각(2026-12-10 04:09)과 이전 감사 기록(아이콘 태그가 허용 목록에 없었음)을 비교해 태그 목록이 바뀐 것만 확인했다.
- 수학은 이번에도 PDF를 직접 열지 않고 `sources/` 발췌에 의존했다(발췌↔PDF 대조는 `docs/review/source_verification_2026-11-07.md`).
- 원문 페이지는 계속 개정된다(예: 질병관리청 `화상`은 2026-06-04 업데이트). 열람일 2026-12-10 기준이다.
- 그림 이미지가 설명과 맞는지는 눈으로 보지 않았다.

### 4-3. 이전 감사본(2026-12-09) 대비 바뀐 점 (전 → 후)

| 항목 | 전 | 후 |
|---|---|---|
| 생활·안전 40건 원문 대조 | 0/40(원문이 저장소에 없음) | 37/40 판정(○ 13, △ 24), 미확인 3 |
| 전체 판정 | 수학만: ○ 6, △ 3, ✕ 1 | ○ 19, △ 27, ✕ 1, 미확인 3 |
| 수학 10건 | ○ 6, △ 3, ✕ 1 | 같음(`CURR-2SU01-10`만 ✕) |
| 기관 표기 의심 5건 | 확인 못 함 | `KOROA`는 오기(도로교통공단은 KoROAD)이고 실제 출처가 안전24·도로교통공단 혼합. 질병관리청 표기 3건(`SAFE-MED-01`, `LIFE-FOOD-01`, `SAFE-CHEM-02`)·행안부 표기 1건(`SAFE-KITCHEN-01`)은 실제 출처가 다른 기관. `MOIS-MISSING-01/02`는 실제 출처가 경찰청 안전Dream |
| 안전 아이콘 33종이 허용 태그에 없음 | 50건 어디에도 없음 | 40건 허용 태그에 33종 모두 있음. `art_manifest.json`에는 없고 서버 `SceneAssetSeeder`가 등록(`SceneTags` 33종 = 카탈로그 아이콘 33종) |
| 50건이 쓰는 태그 | 34종 | 67종(카탈로그 68개 중 `counter`만 미사용) |
| 마스코트만 허용된 사실 | 8건 | 1건(`LIFE-WASH-02`) |
| 안전·생활 허용 태그 중 마스코트 | 73/129(57%) | 73/167(44%) |
| 카탈로그 태그 수 | 68(35 + 33) | 같음(실제로 세어 확인) |
| `art_manifest.json`↔카탈로그 불일치 2종 | `scene_fruit_alt`, `counter` | 같음 |
| 시드 파일 수정 시각 | 감사 당시 12-09 | 12-10 04:09(이전 감사 이후 변경) |
| 수치 확인 대상 | "15분", "30초", "38~42도"는 확인할 대상 | 15분: 질병관리청 보도자료와 일치, 포털은 20분. 30초: 일치. 38~42도: 원문에 없음 |

### 4-4. 출처 전체 목록 (모두 2026-12-10 열람)

행정안전부 국민안전24(구 국민재난안전포털), 같은 형식 `https://safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?menuSn=4&category=`
- `earthQuake`, `fires`, `electircGasAccident`, `elevatorSafetyAccident`, `heavyRain`, `inundation`, `typhoon`, `strongWind`, `summerWaterPlay`, `coldWave`, `heatWave`, `trafficAccident`, `pedestrianSafety`, `firstAid`, `prvtMissPersons`

행정안전부 그 밖의 자료
- 안전 배움터 물놀이 https://www.mois.go.kr/chd/sub/a06/summer/screen.do
- 정책브리핑 `유괴 예방 어린이 안전수칙`(2026-02-24) https://www.korea.kr/news/policyNewsView.do?newsId=148959884

질병관리청
- 국가건강정보포털 `화상` https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6584
- 같은 형식 `cntnts_sn=` 값: `3768`(코피), `3848`(기후변화에 의한 폭염), `5481`(가정 내 아동안전), `2050`(겨울철 동상 및 동창 예방요령), `5239`(식중독), `6545`(손씻기)
- 정책브리핑 `설 연휴 가정 내 손상 주의 하세요!`(2026-02-13) https://www.korea.kr/news/policyNewsView.do?newsId=148959537
- 정책브리핑 `감염병 예방의 시작은 올바른 손씻기`(2025-04-30) https://www.korea.kr/news/policyNewsView.do?newsId=148942638, `“손을 비비삼” …`(2022-10-14) https://www.korea.kr/news/policyNewsView.do?newsId=148906974
- 보건복지부 게시 질병관리본부 보도자료 `콜록콜록, 올바른 기침예절…`(2015-07-08) https://mohw.go.kr/board.es?act=view&bid=0027&cg_code=&list_no=324117&mid=a10503010300&tag=
- 심폐소생술 가이드라인 보도자료(2026-01-29, 일부만 읽음) https://www.kdca.go.kr/bbs/kdca/42/304937/download.do

식품의약품안전처
- 식중독 예방 6대 요령 https://www.mfds.go.kr/brd/m_827/view.do?seq=3609
- 식품안전나라 전자레인지 전용 식품용기 https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?menu_no=2694&bbs_no=bbs231&ntctxt_no=1082132
- 의약품안전나라 약물복용 안전수칙 https://nedrug.mfds.go.kr/cntnts/127
- 소비기한 표시제 Q&A(정책브리핑, 2023-01-30) https://www.korea.kr/news/healthView.do?newsId=148911057

경찰청·도로교통공단·기타
- 경찰청 안전Dream 실종아동·유괴예방 https://www.safe182.go.kr/cont/homeLogContents.do?contentsNm=182_abduct_main
- 도로교통공단 보도자료(작성 2021-03-05) https://www.koroad.or.kr/main/board/6/7568/board_view.do
- 한국소비자원 `욕실세정제, 락스와 함께 쓰면 위험` https://www.kca.go.kr/webzine/board/view?menuId=MENU00307&linkId=36&div=kca_1904
- 소방청 정책뉴스 `기도폐쇄·코피·지혈 등 상황별 응급처치` https://www.korea.kr/news/policyNewsView.do?newsId=148900570
- E-Gen 기본응급처치 기도폐쇄 https://www.e-gen.or.kr/egen/first_aid_basics.do?contentsno=19, 열/냉에 의한 손상-화상 https://www.e-gen.or.kr/egen/heat_iced_damage.do?contentsno=37

저장소 내부 자료
- `server/src/main/resources/seed/seed_facts.json`, `server/src/main/resources/seed/art_manifest.json`, `src/ui/picture/safetyTagCatalog.js`, `server/src/main/java/kr/neulbom/api/item/SceneTags.java`, `server/src/main/java/kr/neulbom/api/item/seed/SceneAssetSeeder.java`, `sources/*.md` 3개, `experiments/pipeline-benchmark/facts_split.json`, `experiments/pipeline-benchmark/RESULTS.md`, `experiments/pipeline-benchmark/prompts.mjs`
