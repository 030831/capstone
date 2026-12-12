// 이 파일은 scripts/visual-math/build-spec-data.mjs 가 만든다. 손으로 고치지 않는다.
// 원본: src/domain/visual-math/spec/*.json (계획 부속 잠금 스펙의 바이트 동일 복사본)
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

export const SPEC = deepFreeze({
  "standards": [
    {
      "order": 1,
      "code": "[2수학01-02]",
      "type": "E",
      "form": "same",
      "easy": "같은 것, 다른 것 찾기",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": null,
      "text": "제시한 구체물과 같거나 다른 구체물을 찾는다."
    },
    {
      "order": 2,
      "code": "[2수학01-03]",
      "type": "B",
      "form": "compare",
      "easy": "눈으로 보고 많은 쪽, 적은 쪽",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": "[2수01-03]",
      "text": "구체물을 보고 많은 것과 적은 것을 비교한다."
    },
    {
      "order": 3,
      "code": "[2수학01-06]",
      "type": "E",
      "form": "exist",
      "easy": "없다, 하나, 여러 개",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": null,
      "text": "구체물이 있고 없음을 구별하고, 한 개와 여러 개를 구별한다."
    },
    {
      "order": 4,
      "code": "[2수학01-07]",
      "type": "A",
      "form": "count",
      "easy": "다섯까지 세기",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": "[2수01-01]",
      "text": "다섯 개 이하 구체물의 개수를 센다."
    },
    {
      "order": 5,
      "code": "[2수학01-08]",
      "type": "C",
      "form": "match",
      "easy": "놓인 모양이 달라도 같은 수 찾기",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": "[2수01-01]",
      "text": "배열이 다른 구체물의 개수를 세어 비교한다."
    },
    {
      "order": 6,
      "code": "[2수학01-09]",
      "type": "D",
      "form": "split",
      "easy": "다섯까지 가르기",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": "[2수01-04]",
      "text": "다섯 개 이하의 구체물을 양쪽으로 가른다."
    },
    {
      "order": 7,
      "code": "[2수학01-10]",
      "type": "D",
      "form": "join",
      "easy": "다섯까지 모으기",
      "band": "초1~2",
      "numerals": false,
      "generated": true,
      "common": "[2수01-04]",
      "text": "양쪽의 구체물을 하나로 모은다."
    },
    {
      "order": 8,
      "code": "[4수학01-01]",
      "type": "A",
      "form": "count",
      "easy": "열까지 세기",
      "band": "초3~4",
      "numerals": true,
      "generated": true,
      "common": "[2수01-01]",
      "text": "열 개 이하의 구체물 개수를 센다."
    },
    {
      "order": 9,
      "code": "[4수학01-02]",
      "type": "B",
      "form": "compare",
      "easy": "세어서 많은 쪽, 적은 쪽",
      "band": "초3~4",
      "numerals": true,
      "generated": true,
      "common": "[2수01-03]",
      "text": "두 모음의 구체물 개수를 비교하고 많고 적음을 표현한다."
    },
    {
      "order": 10,
      "code": "[4수학01-08]",
      "type": "D",
      "form": "join",
      "easy": "더해서 9까지",
      "band": "초3~4",
      "numerals": true,
      "generated": true,
      "common": "[2수01-05]",
      "text": "합이 9 이하인 더하기를 하고 덧셈식으로 나타낸다."
    },
    {
      "order": 11,
      "code": "[6수학01-04]",
      "type": "D",
      "form": "make10",
      "easy": "더해서 10 만들기",
      "band": "초5~6",
      "numerals": true,
      "generated": true,
      "common": "[2수01-04]",
      "text": "합이 10이 되는 더하기를 하고 덧셈식으로 나타낸다."
    },
    {
      "order": 12,
      "code": "[9수학01-08]",
      "type": "F",
      "form": null,
      "easy": "몇 개씩 몇 묶음 (지금 있는 곱셈 활동지)",
      "band": "중1~3",
      "numerals": true,
      "generated": false,
      "common": "[2수01-10]",
      "text": "실생활에서 활용되는 곱셈의 의미를 안다."
    },
    {
      "order": 13,
      "code": "[9수학01-09]",
      "type": "F",
      "form": null,
      "easy": "곱셈구구 (지금 있는 곱셈 활동지)",
      "band": "중1~3",
      "numerals": true,
      "generated": false,
      "common": "[2수01-11]",
      "text": "곱셈구구의 원리를 알고 1단부터 9단까지 나타낸다."
    },
    {
      "order": 14,
      "code": "[9수학01-10]",
      "type": "F",
      "form": null,
      "easy": "가게에서 모두 몇 개 (지금 있는 곱셈 활동지)",
      "band": "중1~3",
      "numerals": true,
      "generated": false,
      "common": "[2수01-10]",
      "text": "곱셈구구를 활용하여 실생활 문제를 해결한다."
    }
  ],
  "levels": {
    "[2수학01-02]": {
      "1": {
        "optionCount": 2,
        "asks": [
          "same"
        ],
        "distractor": "other_category"
      },
      "2": {
        "optionCount": 3,
        "asks": [
          "same",
          "different"
        ],
        "distractor": "other_category"
      },
      "3": {
        "optionCount": 3,
        "asks": [
          "same",
          "different"
        ],
        "distractor": "same_category"
      }
    },
    "[2수학01-03]": {
      "1": {
        "optionCount": 2,
        "n": [
          1,
          9
        ],
        "minDiff": 4,
        "maxDiff": null,
        "asks": [
          "more"
        ],
        "groupObjs": "same",
        "groupLayouts": [
          "scatter"
        ],
        "layoutsDiffer": false
      },
      "2": {
        "optionCount": 2,
        "n": [
          1,
          9
        ],
        "minDiff": 3,
        "maxDiff": null,
        "asks": [
          "more",
          "fewer"
        ],
        "groupObjs": "same",
        "groupLayouts": [
          "scatter"
        ],
        "layoutsDiffer": false
      },
      "3": {
        "optionCount": 2,
        "n": [
          1,
          9
        ],
        "minDiff": 3,
        "maxDiff": null,
        "asks": [
          "more",
          "fewer"
        ],
        "groupObjs": "different",
        "groupLayouts": [
          "scatter"
        ],
        "layoutsDiffer": false
      }
    },
    "[2수학01-06]": {
      "1": {
        "optionCount": 2,
        "asks": [
          "none",
          "some"
        ],
        "many": null
      },
      "2": {
        "optionCount": 2,
        "asks": [
          "one",
          "many"
        ],
        "many": [
          3,
          5
        ]
      },
      "3": {
        "optionCount": 3,
        "asks": [
          "none",
          "one",
          "many"
        ],
        "many": [
          3,
          5
        ]
      }
    },
    "[2수학01-07]": {
      "1": {
        "optionCount": 2,
        "n": [
          1,
          3
        ],
        "sceneLayout": "row_wide",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ]
      },
      "2": {
        "optionCount": 3,
        "n": [
          1,
          5
        ],
        "sceneLayout": "frame5",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ]
      },
      "3": {
        "optionCount": 3,
        "n": [
          1,
          5
        ],
        "sceneLayout": "scatter",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ]
      }
    },
    "[2수학01-08]": {
      "1": {
        "optionCount": 2,
        "n": [
          1,
          3
        ],
        "refLayout": "row_wide",
        "optionLayouts": [
          "row_narrow"
        ],
        "optionObj": "same",
        "optionRange": [
          1,
          5
        ]
      },
      "2": {
        "optionCount": 3,
        "n": [
          2,
          5
        ],
        "refLayout": "row_wide",
        "optionLayouts": [
          "row_narrow",
          "scatter"
        ],
        "optionObj": "same",
        "optionRange": [
          1,
          5
        ]
      },
      "3": {
        "optionCount": 3,
        "n": [
          3,
          5
        ],
        "refLayout": "row_wide",
        "optionLayouts": [
          "row_narrow",
          "scatter"
        ],
        "optionObj": "different",
        "optionRange": [
          1,
          5
        ]
      }
    },
    "[2수학01-09]": {
      "1": {
        "optionCount": 2,
        "total": [
          2,
          3
        ],
        "sceneLayout": "split",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ]
      },
      "2": {
        "optionCount": 3,
        "total": [
          2,
          5
        ],
        "sceneLayout": "split",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ]
      },
      "3": {
        "optionCount": 3,
        "total": [
          4,
          5
        ],
        "sceneLayout": "split",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ]
      }
    },
    "[2수학01-10]": {
      "1": {
        "optionCount": 2,
        "sum": [
          2,
          3
        ],
        "sceneLayout": "pair",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ],
        "equation": false
      },
      "2": {
        "optionCount": 3,
        "sum": [
          2,
          5
        ],
        "sceneLayout": "pair",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ],
        "equation": false
      },
      "3": {
        "optionCount": 3,
        "sum": [
          4,
          5
        ],
        "sceneLayout": "pair",
        "optionKind": "dots",
        "optionRange": [
          1,
          5
        ],
        "equation": false
      }
    },
    "[4수학01-01]": {
      "1": {
        "optionCount": 3,
        "n": [
          3,
          7
        ],
        "sceneLayout": "frame10",
        "optionKind": "dots",
        "optionRange": [
          1,
          10
        ]
      },
      "2": {
        "optionCount": 3,
        "n": [
          5,
          10
        ],
        "sceneLayout": "frame10",
        "optionKind": "dots",
        "optionRange": [
          1,
          10
        ]
      },
      "3": {
        "optionCount": 3,
        "n": [
          5,
          9
        ],
        "sceneLayout": "scatter",
        "optionKind": "numeral",
        "optionRange": [
          1,
          9
        ]
      }
    },
    "[4수학01-02]": {
      "1": {
        "optionCount": 2,
        "n": [
          3,
          10
        ],
        "minDiff": 3,
        "maxDiff": null,
        "asks": [
          "more",
          "fewer"
        ],
        "groupObjs": "same",
        "groupLayouts": [
          "frame10"
        ],
        "layoutsDiffer": false
      },
      "2": {
        "optionCount": 2,
        "n": [
          3,
          10
        ],
        "minDiff": 2,
        "maxDiff": null,
        "asks": [
          "more",
          "fewer"
        ],
        "groupObjs": "same",
        "groupLayouts": [
          "frame10",
          "scatter"
        ],
        "layoutsDiffer": true
      },
      "3": {
        "optionCount": 2,
        "n": [
          3,
          10
        ],
        "minDiff": 1,
        "maxDiff": 1,
        "asks": [
          "more",
          "fewer"
        ],
        "groupObjs": "different",
        "groupLayouts": [
          "frame10",
          "scatter"
        ],
        "layoutsDiffer": true
      }
    },
    "[4수학01-08]": {
      "1": {
        "optionCount": 3,
        "sum": [
          2,
          5
        ],
        "sceneLayout": "pair",
        "optionKind": "dots",
        "optionRange": [
          1,
          9
        ],
        "equation": false
      },
      "2": {
        "optionCount": 3,
        "sum": [
          5,
          9
        ],
        "sceneLayout": "pair",
        "optionKind": "dots",
        "optionRange": [
          1,
          9
        ],
        "equation": false
      },
      "3": {
        "optionCount": 3,
        "sum": [
          5,
          9
        ],
        "sceneLayout": "pair",
        "optionKind": "numeral",
        "optionRange": [
          1,
          9
        ],
        "equation": true
      }
    },
    "[6수학01-04]": {
      "1": {
        "optionCount": 3,
        "a": [
          5,
          9
        ],
        "sceneLayout": "frame10",
        "optionKind": "dots",
        "optionRange": [
          1,
          9
        ],
        "equation": false
      },
      "2": {
        "optionCount": 3,
        "a": [
          1,
          9
        ],
        "sceneLayout": "frame10",
        "optionKind": "numeral",
        "optionRange": [
          1,
          9
        ],
        "equation": true
      },
      "3": {
        "optionCount": 3,
        "a": [
          1,
          9
        ],
        "sceneLayout": "scatter",
        "optionKind": "numeral",
        "optionRange": [
          1,
          9
        ],
        "equation": true
      }
    }
  },
  "objects": [
    {
      "id": "apple",
      "ko": "사과",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a red apple"
    },
    {
      "id": "tangerine",
      "ko": "귤",
      "category": "과일·채소",
      "unit": "개",
      "art": "tangerine.webp",
      "en": "a tangerine"
    },
    {
      "id": "banana",
      "ko": "바나나",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a single yellow banana"
    },
    {
      "id": "strawberry",
      "ko": "딸기",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a single strawberry"
    },
    {
      "id": "watermelon",
      "ko": "수박",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a whole watermelon"
    },
    {
      "id": "peach",
      "ko": "복숭아",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a peach"
    },
    {
      "id": "lemon",
      "ko": "레몬",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a lemon"
    },
    {
      "id": "carrot",
      "ko": "당근",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a carrot"
    },
    {
      "id": "tomato",
      "ko": "토마토",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a tomato"
    },
    {
      "id": "potato",
      "ko": "감자",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a potato"
    },
    {
      "id": "corn",
      "ko": "옥수수",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "an ear of corn"
    },
    {
      "id": "eggplant",
      "ko": "가지",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "an eggplant"
    },
    {
      "id": "cucumber",
      "ko": "오이",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a cucumber"
    },
    {
      "id": "pumpkin",
      "ko": "호박",
      "category": "과일·채소",
      "unit": "개",
      "art": null,
      "en": "a pumpkin"
    },
    {
      "id": "bread",
      "ko": "빵",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "a bread roll"
    },
    {
      "id": "donut",
      "ko": "도넛",
      "category": "음식",
      "unit": "개",
      "art": "donut.webp",
      "en": "a donut"
    },
    {
      "id": "cookie",
      "ko": "쿠키",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "a round cookie"
    },
    {
      "id": "candy",
      "ko": "사탕",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "a wrapped candy"
    },
    {
      "id": "egg",
      "ko": "달걀",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "an egg"
    },
    {
      "id": "dumpling",
      "ko": "만두",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "a dumpling"
    },
    {
      "id": "cupcake",
      "ko": "컵케이크",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "a cupcake"
    },
    {
      "id": "icecream",
      "ko": "아이스크림",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "an ice cream cone"
    },
    {
      "id": "hamburger",
      "ko": "햄버거",
      "category": "음식",
      "unit": "개",
      "art": null,
      "en": "a hamburger"
    },
    {
      "id": "kimbap",
      "ko": "삼각김밥",
      "category": "음식",
      "unit": "개",
      "art": "kimbap.webp",
      "en": "a triangle rice ball wrapped in seaweed"
    },
    {
      "id": "can",
      "ko": "음료수",
      "category": "음식",
      "unit": "개",
      "art": "juice.webp",
      "en": "a juice can with no label text"
    },
    {
      "id": "cupnoodle",
      "ko": "컵라면",
      "category": "음식",
      "unit": "개",
      "art": "cupnoodle.webp",
      "en": "a cup noodle with no label text"
    },
    {
      "id": "puppy",
      "ko": "강아지",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a puppy"
    },
    {
      "id": "cat",
      "ko": "고양이",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a cat"
    },
    {
      "id": "rabbit",
      "ko": "토끼",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a rabbit"
    },
    {
      "id": "bear",
      "ko": "곰",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a bear"
    },
    {
      "id": "chicken",
      "ko": "닭",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a chicken"
    },
    {
      "id": "duck",
      "ko": "오리",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a duck"
    },
    {
      "id": "pig",
      "ko": "돼지",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a pig"
    },
    {
      "id": "cow",
      "ko": "소",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a cow"
    },
    {
      "id": "fish",
      "ko": "물고기",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a fish"
    },
    {
      "id": "bird",
      "ko": "새",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a small bird"
    },
    {
      "id": "butterfly",
      "ko": "나비",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a butterfly"
    },
    {
      "id": "turtle",
      "ko": "거북이",
      "category": "동물",
      "unit": "마리",
      "art": null,
      "en": "a turtle"
    },
    {
      "id": "car",
      "ko": "자동차",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a car"
    },
    {
      "id": "bus",
      "ko": "버스",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a bus with no text"
    },
    {
      "id": "train",
      "ko": "기차",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a train engine"
    },
    {
      "id": "airplane",
      "ko": "비행기",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "an airplane"
    },
    {
      "id": "boat",
      "ko": "보트",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a small boat"
    },
    {
      "id": "bicycle",
      "ko": "자전거",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a bicycle"
    },
    {
      "id": "truck",
      "ko": "트럭",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a truck with no text"
    },
    {
      "id": "taxi",
      "ko": "택시",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a taxi with no text"
    },
    {
      "id": "helicopter",
      "ko": "헬리콥터",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a helicopter"
    },
    {
      "id": "motorcycle",
      "ko": "오토바이",
      "category": "탈것",
      "unit": "대",
      "art": null,
      "en": "a motorcycle"
    },
    {
      "id": "pencil",
      "ko": "연필",
      "category": "학용품",
      "unit": "자루",
      "art": "pencil.webp",
      "en": "a pencil"
    },
    {
      "id": "colorpencil",
      "ko": "색연필",
      "category": "학용품",
      "unit": "자루",
      "art": null,
      "en": "a colored pencil"
    },
    {
      "id": "crayon",
      "ko": "크레파스",
      "category": "학용품",
      "unit": "개",
      "art": null,
      "en": "a crayon with no label"
    },
    {
      "id": "eraser",
      "ko": "지우개",
      "category": "학용품",
      "unit": "개",
      "art": null,
      "en": "an eraser with no text"
    },
    {
      "id": "ruler",
      "ko": "자",
      "category": "학용품",
      "unit": "개",
      "art": null,
      "en": "a plain ruler with no numbers"
    },
    {
      "id": "notebook",
      "ko": "공책",
      "category": "학용품",
      "unit": "권",
      "art": null,
      "en": "a notebook with a blank cover"
    },
    {
      "id": "book",
      "ko": "책",
      "category": "학용품",
      "unit": "권",
      "art": null,
      "en": "a closed book with a blank cover"
    },
    {
      "id": "schoolbag",
      "ko": "가방",
      "category": "학용품",
      "unit": "개",
      "art": null,
      "en": "a school backpack"
    },
    {
      "id": "pencilcase",
      "ko": "필통",
      "category": "학용품",
      "unit": "개",
      "art": null,
      "en": "a pencil case"
    },
    {
      "id": "gluestick",
      "ko": "딱풀",
      "category": "학용품",
      "unit": "개",
      "art": null,
      "en": "a glue stick with no label"
    },
    {
      "id": "cup",
      "ko": "컵",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a cup"
    },
    {
      "id": "spoon",
      "ko": "숟가락",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a spoon"
    },
    {
      "id": "fork",
      "ko": "포크",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a fork"
    },
    {
      "id": "dish",
      "ko": "접시",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "an empty plate"
    },
    {
      "id": "toothbrush",
      "ko": "칫솔",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a toothbrush"
    },
    {
      "id": "soap",
      "ko": "비누",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a bar of soap"
    },
    {
      "id": "umbrella",
      "ko": "우산",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "an open umbrella"
    },
    {
      "id": "bowl",
      "ko": "그릇",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "an empty bowl"
    },
    {
      "id": "chair",
      "ko": "의자",
      "category": "생활용품",
      "unit": "개",
      "art": "chair.webp",
      "en": "a chair"
    },
    {
      "id": "key",
      "ko": "열쇠",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a key"
    },
    {
      "id": "phone",
      "ko": "전화기",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a telephone with no numbers"
    },
    {
      "id": "comb",
      "ko": "빗",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a comb"
    },
    {
      "id": "pot",
      "ko": "냄비",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a cooking pot"
    },
    {
      "id": "pillow",
      "ko": "베개",
      "category": "생활용품",
      "unit": "개",
      "art": null,
      "en": "a pillow"
    },
    {
      "id": "hat",
      "ko": "모자",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a hat"
    },
    {
      "id": "tshirt",
      "ko": "티셔츠",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a plain t-shirt"
    },
    {
      "id": "pants",
      "ko": "바지",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a pair of trousers drawn as one item"
    },
    {
      "id": "skirt",
      "ko": "치마",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a skirt"
    },
    {
      "id": "scarf",
      "ko": "목도리",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a scarf"
    },
    {
      "id": "button",
      "ko": "단추",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a round button"
    },
    {
      "id": "ribbon",
      "ko": "리본",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a ribbon bow"
    },
    {
      "id": "ring",
      "ko": "반지",
      "category": "옷과 꾸밈",
      "unit": "개",
      "art": null,
      "en": "a ring"
    },
    {
      "id": "ball",
      "ko": "공",
      "category": "장난감",
      "unit": "개",
      "art": "ball.webp",
      "en": "a ball"
    },
    {
      "id": "balloon",
      "ko": "풍선",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a balloon"
    },
    {
      "id": "block",
      "ko": "블록",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a toy block with no letters"
    },
    {
      "id": "doll",
      "ko": "인형",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a teddy bear doll"
    },
    {
      "id": "robot",
      "ko": "로봇",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a toy robot"
    },
    {
      "id": "spinningtop",
      "ko": "팽이",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a spinning top"
    },
    {
      "id": "kite",
      "ko": "연",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a kite"
    },
    {
      "id": "drum",
      "ko": "북",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a toy drum"
    },
    {
      "id": "yoyo",
      "ko": "요요",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a yo-yo"
    },
    {
      "id": "paperboat",
      "ko": "종이배",
      "category": "장난감",
      "unit": "개",
      "art": null,
      "en": "a paper boat"
    },
    {
      "id": "flower",
      "ko": "꽃",
      "category": "자연",
      "unit": "송이",
      "art": null,
      "en": "a flower"
    },
    {
      "id": "tree",
      "ko": "나무",
      "category": "자연",
      "unit": "그루",
      "art": null,
      "en": "a tree"
    },
    {
      "id": "leaf",
      "ko": "나뭇잎",
      "category": "자연",
      "unit": "장",
      "art": null,
      "en": "a leaf"
    },
    {
      "id": "star",
      "ko": "별",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "a star shape"
    },
    {
      "id": "cloud",
      "ko": "구름",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "a cloud"
    },
    {
      "id": "stone",
      "ko": "돌",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "a stone"
    },
    {
      "id": "shell",
      "ko": "조개",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "a seashell"
    },
    {
      "id": "snowman",
      "ko": "눈사람",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "a snowman"
    },
    {
      "id": "mushroom",
      "ko": "버섯",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "a mushroom"
    },
    {
      "id": "acorn",
      "ko": "도토리",
      "category": "자연",
      "unit": "개",
      "art": null,
      "en": "an acorn"
    }
  ],
  "sentences": {
    "count": "{obj}{iga} 몇 {unit}인지 골라요.",
    "match": "수가 같은 것을 골라요.",
    "compare.more": "더 많은 쪽을 골라요.",
    "compare.fewer": "더 적은 쪽을 골라요.",
    "split": "둘로 갈랐어요. 빈 곳에 들어갈 것을 골라요.",
    "join": "모으면 몇 {unit}인지 골라요.",
    "make10": "몇 {unit} 더 있으면 열 {unit}{iga} 되는지 골라요.",
    "same.same": "같은 것을 골라요.",
    "same.different": "다른 것을 골라요.",
    "exist.none": "{obj}{iga} 없는 칸을 골라요.",
    "exist.some": "{obj}{iga} 있는 칸을 골라요.",
    "exist.one": "{obj}{iga} 하나 있는 칸을 골라요.",
    "exist.many": "{obj}{iga} 여러 {unit} 있는 칸을 골라요.",
    "praise": {
      "count": [
        "{obj}{eul} 모두 세었어요.",
        "몇 {unit}인지 찾았어요."
      ],
      "match": [
        "수가 같은 것을 찾았어요.",
        "같은 수를 골랐어요."
      ],
      "compare.more": [
        "더 많은 쪽을 찾았어요.",
        "많은 쪽을 골랐어요."
      ],
      "compare.fewer": [
        "더 적은 쪽을 찾았어요.",
        "적은 쪽을 골랐어요."
      ],
      "split": [
        "빈 곳에 들어갈 것을 찾았어요.",
        "나머지를 찾았어요."
      ],
      "join": [
        "모은 수를 찾았어요.",
        "모두 몇 {unit}인지 찾았어요."
      ],
      "make10": [
        "열이 되는 수를 찾았어요.",
        "몇 {unit} 더 있어야 하는지 찾았어요."
      ],
      "same.same": [
        "같은 것을 찾았어요.",
        "같은 {obj}{eul} 골랐어요."
      ],
      "same.different": [
        "다른 것을 찾았어요.",
        "다른 하나를 골랐어요."
      ],
      "exist.none": [
        "{obj}{iga} 없는 칸을 찾았어요.",
        "빈 칸을 골랐어요."
      ],
      "exist.some": [
        "{obj}{iga} 있는 칸을 찾았어요.",
        "{obj}{eul} 찾았어요."
      ],
      "exist.one": [
        "{obj}{iga} 하나 있는 칸을 찾았어요.",
        "하나 있는 칸을 골랐어요."
      ],
      "exist.many": [
        "{obj}{iga} 여러 {unit} 있는 칸을 찾았어요.",
        "여러 {unit} 있는 칸을 골랐어요."
      ]
    }
  },
  "confusable": [
    [
      "boat",
      "paperboat"
    ],
    [
      "car",
      "taxi"
    ],
    [
      "pencil",
      "colorpencil",
      "crayon"
    ],
    [
      "book",
      "notebook"
    ],
    [
      "cup",
      "cupnoodle"
    ],
    [
      "bowl",
      "dish"
    ]
  ],
  "errorCodes": {
    "COUNT_OFF_BY_ONE": {
      "isNew": false,
      "where": "count, match, split, join, make10 에서 정답과 1 차이",
      "teacher": null
    },
    "COUNT_OFF_BY_TWO": {
      "isNew": false,
      "where": "count, match, split, join, make10 에서 정답과 2 차이",
      "teacher": null
    },
    "COMPARE_OTHER_GROUP": {
      "isNew": true,
      "where": "compare 에서 반대쪽 모음",
      "teacher": "반대쪽 모음을 골랐을 수 있습니다"
    },
    "OBJECT_OTHER_CATEGORY": {
      "isNew": true,
      "where": "same(같은 것 찾기)에서 다른 분류의 사물",
      "teacher": "다른 종류의 사물을 골랐을 수 있습니다"
    },
    "OBJECT_SAME_CATEGORY": {
      "isNew": true,
      "where": "same(같은 것 찾기)에서 같은 분류의 다른 사물",
      "teacher": "비슷한 종류의 다른 사물을 골랐을 수 있습니다"
    },
    "SAME_NOT_DIFFERENT": {
      "isNew": true,
      "where": "same(다른 것 찾기)에서 서로 같은 사물 가운데 하나",
      "teacher": "서로 같은 것 가운데 하나를 골랐을 수 있습니다"
    },
    "QUANTITY_KIND_MIXED": {
      "isNew": true,
      "where": "exist 에서 다른 칸",
      "teacher": "없음, 하나, 여럿을 바꿔 골랐을 수 있습니다"
    }
  }
});

export const SPEC_SHA256 = deepFreeze({
  "reference/sceneLayout.js": "9caa52f8ccd0758d0b86a556d2e7c24e0122cf110299b136b047bb6561cd3d5b",
  "spec/confusable.json": "03115a1724fc48a25e666f3c4f595a946a8501ce1f5da4c956a333f699030e36",
  "spec/error-codes.json": "9b52b4a6b2346530979b06d5732807b1f12a1074063716dc7fce92ffaa7e3db9",
  "spec/levels.json": "2c701aa6e257ed29ea8acffd796895fe7f25effd285689cdb7b05dee794585c9",
  "spec/objects.json": "2406b6d17517ae241f73ff820c2a79a6f05e3e9ced62e8e65ea0903982f2430b",
  "spec/sentences.json": "6451ab8793081d32687cb27f5f3978d8755882027ddefb0dc759dbe6c3992045",
  "spec/standards.json": "e199230362bdcb6bbf91fde11e512630b7dfdcb57e61a921c98b3565da8deb59",
  "tests/acceptance/check-problems.mjs": "0e97e246b6e2a00392a6e5e4df7586d782f42086c7ec6b3b0f75ecadd245863b"
});

export const VERIFIER_VERSION = "check-problems@0e97e246b6e2";
