"""
늘봄 생활·안전 시각 카드 사양(단일 출처).

이 파일 하나에서 다음 세 가지를 만든다.
  1) jobs_spec.json            : 집 PC 파이프라인(pc/vp_run.py)이 읽는 생성·검수 작업 목록
  2) fact_visual_map.json      : 40개 생활·안전 근거 → 그림화 수준(1/2), 상황 삽화·정답 시범 삽화·그림 보기 카드 매핑
                                 (src/ui/picture/ 와 server/src/main/resources/visual/ 두 곳에 같은 내용으로 씀)
  3) card_labels.json          : 그림 보기 카드 라벨 어휘(음성 합성 입력)

실행(맥북):  python3 experiments/visual-pipeline/visual_spec.py
seed_facts.json 은 읽기만 한다(factId 존재 확인).
"""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent                      # 3_코드/capstone
SEED = ROOT / "server/src/main/resources/seed/seed_facts.json"
CATALOG_VERSION = "visual-v1-2026-12-10"

# ------------------------------------------------------------------ 고정 화풍 상수
STYLE = ("Warm children's picture-book illustration, clean thin dark-brown outlines, flat soft pastel colors with simple cel shading, "
         "friendly, calm and tidy, bright even lighting, no photorealism. Absolutely no text, no letters, no numbers, no words, "
         "no signs with writing, no logos, no watermark.")

CHILD_BASE = ("a friendly Korean elementary school child about 8 years old with short neat black hair, a calm relaxed neutral face "
              "with a gentle closed-mouth expression")
OUTFITS = {
    "navy": "a plain solid navy blue long-sleeve t-shirt with no pattern, plain dark gray long pants and plain white sneakers",
    "mustard": "a plain solid warm mustard-amber long-sleeve t-shirt with no pattern, plain dark gray long pants and plain white sneakers",
}
NO_ACC = "no hat, no bag, no accessories"


def child_desc(outfit):
    return f"{CHILD_BASE}, wearing {OUTFITS[outfit]}, {NO_ACC}"


def anchor_prompt(outfit):
    return (f"{STYLE} Full-body front view of {child_desc(outfit)}, standing upright facing the viewer with both arms hanging "
            "naturally slightly away from the body. The whole body from head to shoes is visible, centered, on a plain pure white "
            "background, soft small contact shadow, nothing else in the frame.")


# 앵커 후보 8장: 네이비 4 + 머스타드 4 (정오답 색인 빨강·초록 금지)
ANCHOR_CANDIDATES = [(f"anchor_navy_{k}", "navy") for k in range(1, 5)] + [(f"anchor_mustard_{k}", "mustard") for k in range(1, 5)]

# 편집 견고성 프로브 3종(포즈 변형 / 장면 합성 / 상호작용)
PROBES = {
    "p1_pose": "Now the child is crouching under a sturdy wooden table, both hands covering the back of the head, in a simple bright classroom.",
    "p2_scene": "Now the child is standing calmly in a bright, simple school hallway, whole body visible.",
    "p3_interact": "Now the child raises one hand toward a friendly adult teacher to ask for help; the teacher bends down to listen.",
}


# <image1> 원본 앵커 참조 편집 공통 앞부분. {outfit} 자리에 앵커 의상 묘사(색 포함)가 들어간다.
# fable-worker 앵커 판정(2026-12-10) 지적 반영: ① 배경이 안 그려지고 흰 배경 유지 ② 보조 인물(어른)이 주인공 옷을 복제
# ③ 위험 장면에서도 미소 ④ 큰 소품 색이 머스타드 상의와 겹침 → 아래 문장으로 막는다.
EDIT_PREFIX_TPL = (STYLE + " Keep exactly the same child character as <image1>: the same face, same hairstyle, same body proportions, "
                   "same line style and colors, wearing {outfit}. Show this one child as the main character. "
                   "Replace the plain white background of <image1> completely with the fully drawn setting described below; "
                   "the floor, walls and objects of the setting must be clearly visible behind the child. "
                   "Any other person in the picture is clearly a different person with a different hairstyle and different clothing colors "
                   "(light blue, beige or white); only the main child wears the {color} top. "
                   "Large furniture and props use colors that contrast with the child's {color} top (avoid mustard, orange and yellow-brown for big objects). ")
SCENE_FACE = " The child has a calm, serious expression with a small closed straight mouth; the child is not smiling."
MODEL_FACE = " The child has a calm, steady expression; no big smile."
EDIT_SUFFIX = " The whole child is clearly visible. The setting is fully drawn with simple, uncluttered details."


# ------------------------------------------------------------------ Tier-1 16개 근거: 상황 삽화 / 정답 시범 삽화
# outfit: None 이면 앵커 의상 그대로, 문자열이면 장면에 맞게 바꾼 의상(색은 앵커 계열 유지)
# naive: Arm A(Naive T2I) 용 기본 상황 설명
# scene_opts / model_opts: 블라인드 3지선다 [정답, 교란1, 교란2]. 상황 삽화의 교란1은 '정답 행동을 이미 하고 있는 그림'(사전 누설 검사).
TIER1 = {
    "SAFE-QUAKE-01": dict(
        naive="A child in a classroom during an earthquake.",
        scene="The child stands in a bright classroom during an earthquake: the ceiling lamp is swinging and a few books are falling from a shelf. The child looks surprised and alert. A sturdy wooden desk and a large glass window are both visible nearby. The child is standing, not hiding yet.",
        scene_opts=["a child standing in a classroom while things shake and books fall", "a child crouching under a desk protecting their head", "a child calmly reading a book in a quiet library"],
        model="The child is crouching under a sturdy wooden desk, holding one desk leg with one hand and covering the head with the other arm, staying calm, in a classroom.",
        model_opts=["a child taking cover under a desk and protecting their head", "a child standing next to a big glass window", "a child running down the stairs"]),
    "SAFE-FIRE-01": dict(
        naive="A child in a building hallway when there is a fire.",
        scene="The child stands in a building hallway. Gray smoke is coming from under a door at the far end. On one side there is a closed metal elevator door with call buttons, and on the other side an open door to a staircase. The child looks worried and stands still, deciding what to do.",
        scene_opts=["a child in a hallway noticing smoke", "a child staying low with a towel over the mouth going down the stairs", "a child waiting for a bus at a bus stop"],
        model="The child crouches low and covers the nose and mouth with a wet towel while walking down an emergency staircase, with light gray smoke above. The elevator is far behind.",
        model_opts=["a child staying low with a towel over the mouth going down the stairs", "a child pressing the elevator button", "a child hiding inside a closet"]),
    "SAFE-KITCHEN-02": dict(
        naive="A child holding scissors while a friend asks for them.",
        scene="At a classroom craft table, the child holds a pair of closed scissors after cutting paper. A friend sitting across the table reaches out an open hand asking for the scissors. Colored paper pieces are on the table.",
        scene_opts=["a friend asking a child to pass the scissors at a craft table", "a child passing scissors handle-first with the blades held closed", "children playing ball in a schoolyard"],
        model="The child passes the scissors to the friend safely: the child holds the closed blades wrapped in one hand, pointing down, and offers the handle side toward the friend.",
        model_opts=["a child passing scissors handle-first with the blades held closed", "a child running while holding scissors", "a child cutting colored paper alone"]),
    "SAFE-ELEC-01": dict(
        naive="A child with wet hands near an electric outlet.",
        scene="In a hallway next to a bathroom, the child has just washed hands; the hands are dripping with water droplets. Next to the child is a wall power outlet with a lamp plug in it, and a dry towel hanging on a hook nearby.",
        scene_opts=["a child with wet hands standing near a wall power outlet", "a child with dry hands pulling out a plug by holding the plug body", "a child brushing teeth at a sink"],
        model="The child, with completely dry hands, holds the plastic body of the plug firmly and pulls it straight out of the wall outlet. A towel hangs over the child's shoulder.",
        model_opts=["a child with dry hands pulling out a plug by holding the plug body", "a child pulling a plug out by yanking the cord", "a child sticking chopsticks into an outlet"]),
    "SAFE-CHOKE-01": dict(
        naive="A child whose friend is choking on food at the table.",
        scene="At a dining table at lunch, the child's friend has food stuck in the throat: the friend holds both hands to the throat with a worried face. The child sits next to the friend and notices. A bowl of rice and a cup of water are on the table.",
        scene_opts=["a child noticing a friend who is choking at the table", "a child calling for help on the phone while an adult comes", "two children happily sharing snacks"],
        model="The child stands up and calls for help, holding a phone to the ear and waving to a teacher who is hurrying over to the choking friend.",
        model_opts=["a child calling for help on the phone while an adult comes", "a child giving a cup of water to a friend", "a child continuing to eat lunch"]),
    "SAFE-BURN-01": dict(
        naive="A child who burned a hand on a hot drink in the kitchen.",
        scene="In a kitchen, a cup of hot tea has just tipped over on the table, with steam rising. The child holds one hand that has a small red spot on it and looks surprised. A sink with a faucet is in the background.",
        scene_opts=["a child who just touched a spilled hot drink and hurt their hand", "a child cooling a burned hand under cool running water", "a child baking cookies with an adult"],
        model="The child holds the hurt hand under cool running water from the kitchen faucet, calm, while an adult stands beside the child to help.",
        model_opts=["a child cooling a burned hand under cool running water", "a child putting ice directly on a hand", "a child putting toothpaste on a hand"]),
    "SAFE-TRAFFIC-01": dict(
        naive="A child at a crosswalk.",
        scene="The child stands at the edge of the sidewalk in front of a zebra crosswalk. The pedestrian signal shows a plain green walking figure light with no text. A car on the road is approaching and slowing down.",
        scene_opts=["a child waiting at the edge of a crosswalk with a car approaching", "a child crossing a crosswalk with a raised hand while cars wait", "a child riding a bicycle in a park"],
        model="The child raises one hand high and looks to the side while walking across the zebra crosswalk; the cars on both sides have fully stopped behind the line.",
        model_opts=["a child crossing a crosswalk with a raised hand while cars wait", "a child running across the road between moving cars", "a child standing still on the sidewalk"]),
    "SAFE-STRANGER-01": dict(
        naive="A child lost in a supermarket.",
        scene="Inside a big bright supermarket aisle with shelves of colorful plain boxes, the child stands alone and looks around anxiously, separated from the parent. No parent is in sight.",
        scene_opts=["a lost child alone in a supermarket aisle", "a child asking a store worker in an apron for help", "a child shopping happily with a parent"],
        model="The child stays in the same place in the supermarket aisle and asks a friendly store worker wearing a plain green apron for help; the worker kneels down to listen kindly.",
        model_opts=["a child asking a store worker in an apron for help", "a child running out of the store to the road", "a child hiding behind the shelves"]),
    "SAFE-FLOOD-02": dict(
        naive="A child at home during a typhoon.",
        scene="Inside a living room during a typhoon. Through a large window in the background, strong wind bends the trees and heavy rain falls outside. The child stands in the middle of the room, looking toward the window.",
        scene_opts=["a child indoors on a stormy windy day with heavy rain outside", "a child sitting calmly in an inner room far from the windows", "a child playing at the beach on a sunny day"],
        model="The child sits calmly on a cushion in the inner part of the room, far away from the closed windows with curtains drawn, reading a picture book.",
        model_opts=["a child sitting calmly in an inner room far from the windows", "a child opening a window wide in strong wind", "a child walking outside under a shaking signboard"]),
    "SAFE-MED-01": dict(
        naive="A child looking at pills on a table.",
        scene="At a dining table, the child looks at a small pile of unknown pills spilled on the table next to someone else's medicine bag. A glass of water is also on the table. No adult is present yet.",
        scene_opts=["a child looking at unknown pills on a table", "a parent giving the child one medicine with a glass of water", "a child eating fruit at a picnic"],
        model="A parent sits next to the child and hands over one pill from the child's own medicine box; the child takes it with a glass of water.",
        model_opts=["a parent giving the child one medicine with a glass of water", "a child secretly taking a friend's pills alone", "a child swallowing a handful of pills at once"]),
    "SAFE-CHEM-01": dict(
        naive="A child finding a cleaning bottle.",
        scene="In a laundry room, the child finds a plain cleaning detergent bottle with no label standing on the floor next to a juice bottle. The child looks curious. No adult nearby.",
        scene_opts=["a child finding a cleaning bottle on the floor", "an adult putting a cleaning bottle on a high shelf while the child points", "a child watering flowers in a garden"],
        model="The child does not touch the cleaning bottle and points at it while calling an adult; the adult puts the cleaning bottle away on a high shelf.",
        model_opts=["an adult putting a cleaning bottle on a high shelf while the child points", "a child drinking from a cleaning bottle", "a child smelling a bottle up close"]),
    "SAFE-WATER-01": dict(
        outfit="a plain mustard-amber swim shirt and dark gray swim shorts, barefoot",
        naive="A child at a swimming pool.",
        scene="At the edge of a calm outdoor swimming pool, the child stands in swimwear; an orange life vest lies on a bench nearby. A lifeguard chair is in the background. The child is not in the water yet.",
        scene_opts=["a child at a pool edge before swimming, with a life vest on a bench", "a child wearing a life vest doing warm-up stretches by the pool", "a child building a snowman"],
        model="The child wears a bright orange life vest buckled up and does warm-up arm stretches at the pool side while an adult lifeguard watches.",
        model_opts=["a child wearing a life vest doing warm-up stretches by the pool", "a child jumping into deep water without a life vest", "a child sleeping on a beach towel"]),
    "SAFE-GAS-01": dict(
        naive="A child smelling gas in the kitchen.",
        scene="In a kitchen, the child pinches the nose with one hand because of a strange gas smell near the gas stove. A wall light switch and a closed window are visible.",
        scene_opts=["a child smelling something strange in the kitchen near a stove", "a child opening the kitchen window wide to let air in", "a child eating breakfast happily"],
        model="The child opens the kitchen window wide to let fresh air in, keeping hands away from the light switch.",
        model_opts=["a child opening the kitchen window wide to let air in", "a child turning on the light switch", "a child turning on the gas stove"]),
    "SAFE-ELEV-01": dict(
        naive="A child stuck in an elevator.",
        scene="Inside a stopped elevator with closed doors, the child stands alone looking at the button panel with a worried face. The light is on.",
        scene_opts=["a child alone inside a stopped elevator", "a child pressing the emergency bell button in an elevator", "a child walking up the stairs"],
        model="The child presses the emergency call button with a bell symbol on the elevator panel and waits calmly, standing in the middle of the elevator.",
        model_opts=["a child pressing the emergency bell button in an elevator", "a child forcing the elevator doors open with both hands", "a child jumping inside an elevator"]),
    "SAFE-COLD-01": dict(
        outfit="a plain mustard-amber padded winter jacket, plain dark gray long pants and plain white sneakers",
        naive="A child walking on an icy sidewalk in winter.",
        scene="On a snowy icy sidewalk in winter, the child stands at the start of a slippery icy path holding a pair of knitted gloves in one hand, looking down at the ice.",
        scene_opts=["a child about to walk on an icy snowy sidewalk", "a child wearing gloves walking with small careful steps on ice", "a child swimming in a pool"],
        model="The child wears knitted gloves, keeps both hands out of the pockets with arms slightly out for balance, and walks with small careful steps on the icy sidewalk.",
        model_opts=["a child wearing gloves walking with small careful steps on ice", "a child running on ice with hands in pockets", "a child sliding down an icy slope"]),
    "LIFE-WASH-01": dict(
        naive="A child with dirty hands before eating.",
        scene="The child has just come inside from the playground with muddy, dirty hands and stands near a table with snacks on it. A sink with a soap bar is visible in the background.",
        scene_opts=["a child with dirty hands near a snack table", "a child washing hands with soap bubbles under running water", "a child sleeping in bed"],
        model="The child washes hands with lots of soap bubbles under running water at a sink, rubbing the palms together.",
        model_opts=["a child washing hands with soap bubbles under running water", "a child eating snacks with dirty hands", "a child drying hands on their clothes"]),
}
ABLATION_FACTS = [f for f in TIER1 if f != "LIFE-WASH-01"]

# ------------------------------------------------------------------ v2(앱 채택본) 프롬프트 보강 — 1차 생성분 육안 검수(2026-12-10) 결과 반영
# 관찰: ① 상황 삽화 대부분 주인공이 정면 차렷 자세(앵커 자세 복사) ② 배경 가구·벽이 머스타드색으로 물들어 주인공과 구분 약함
#       ③ 물놀이 장면 수영복 지시 무시 ④ 횡단보도 상황에서 이미 차도 위에 서 있음(정답·오답 행동 구분 흐림)
# 어블레이션(3-Arm)은 공정 비교를 위해 v1 문장 그대로 둔다. v2 는 앱에 들어갈 상황·시범 삽화에만 쓴다.
PALETTE_V2 = (" Use a cool, light color palette for the setting: pale blue-gray and white walls, light gray and white furniture, light wood floor;"
              " the only strong warm color in the picture is the child's {color} clothing.")
SCENE_POSE_V2 = (" The child is turned toward the important thing in the situation and looks at it in a natural three-quarter view,"
                 " not standing stiffly and not facing the viewer.")
OUTFIT_CHANGE_V2 = " Change the child's clothes to {outfit}; the child is not wearing the long-sleeve top of <image1>."
V2_TEXT = {
    "SAFE-TRAFFIC-01": dict(scene="The child stands on the sidewalk behind the curb, just before a zebra crosswalk, not on the road yet. The pedestrian signal shows a plain green walking figure light with no text. A car on the road is approaching and slowing down."),
    "LIFE-WASH-01": dict(scene="The child has just come inside from the playground and looks down at both muddy, dirty palms held up in front of the chest. A table with snacks is nearby and a white sink is in the background."),
    "SAFE-MED-01": dict(scene="The child leans toward a dining table and looks at a small pile of unknown pills spilled next to someone else's medicine bag. A glass of water is also on the table. No adult is present yet."),
    "SAFE-CHEM-01": dict(scene="In a laundry room, the child crouches and looks curiously at a plain white cleaning detergent bottle with no label standing on the floor next to a juice bottle, without touching it. No adult nearby."),
    "SAFE-ELEV-01": dict(scene="Inside a stopped elevator with closed doors, the child stands alone and looks up at the button panel on the side wall with a worried face. The light is on."),
    "SAFE-KITCHEN-02": dict(model="The child passes the scissors to the friend safely: the child grips the closed blades inside the fist with the points facing down, and holds out the handle loops toward the friend; the handle loops are clearly next to the friend's open hand."),
    "SAFE-WATER-01": dict(outfit="a plain mustard-amber short-sleeve swim shirt and dark gray swim shorts, barefoot",
                          scene="At the side of a calm outdoor swimming pool with blue water and white tiles, the child stands in swimwear; an orange life vest lies on a white plastic bench nearby. A lifeguard chair is in the background. The child is not in the water yet.",
                          model="At the side of an outdoor swimming pool with blue water and white tiles, the child wears a bright orange life vest buckled up over the swim shirt and does warm-up arm stretches while an adult lifeguard in a white t-shirt watches."),
}
          # 15개 안전 장면

# ------------------------------------------------------------------ Tier-2 24개 근거(M2): 상황 삽화 / 정답 시범 삽화
# 처음부터 v2 규칙(자세·배경색·의상 교체 문장)을 적용한다. 형식은 TIER1 과 같다(scene_opts 교란1 = 정답 행동을 이미 하는 그림 → 사전 누설 검사).
SUMMER = "a plain mustard-amber short-sleeve t-shirt, plain dark gray shorts and plain white sneakers"
WINTER = "a plain mustard-amber padded winter jacket, plain dark gray long pants and plain white sneakers"
TIER2 = {
    "LIFE-FOOD-01": dict(
        scene="At a kitchen table, the child holds an opened plain white lunch container with old leftover food inside that has a few small green mold spots, and sniffs it with a puzzled, unsure face. No adult is present yet.",
        scene_opts=["a child sniffing old food in a container with an unsure face", "a child giving old food to a parent who throws it in the trash", "a child playing soccer in a park"],
        model="The child hands the old food container to a parent and points at it; the parent drops the old food into a kitchen trash bin.",
        model_opts=["a child giving old food to a parent who throws it in the trash", "a child eating moldy old food", "a child putting food into a school backpack"]),
    "LIFE-FOOD-02": dict(
        scene="In a living room on a hot summer day, the child looks down at a plate of Korean seaweed rice rolls and a plain white milk carton with no text that were left on the warm floor in bright sunlight near the window.",
        scene_opts=["a child looking at food and milk left on a warm sunny floor", "a child putting food and milk into a refrigerator", "a child swimming in a pool"],
        model="The child puts a plate of Korean seaweed rice rolls and a plain white milk carton into an open white refrigerator in the kitchen.",
        model_opts=["a child putting food and milk into a refrigerator", "a child leaving food on a sunny windowsill", "a child eating food on the floor"]),
    "LIFE-STORE-01": dict(
        scene="Inside a small bright shop, the child holds a plain snack box just picked from a shelf and looks around. A checkout counter with a cashier is in the background on one side and the glass entrance door is on the other side.",
        scene_opts=["a child in a shop holding a snack just picked from a shelf", "a child waiting in line at a checkout counter", "a child on a playground slide"],
        model="The child stands in a short line at the shop checkout counter behind another customer, holding the snack box and a small coin purse, waiting for a turn calmly.",
        model_opts=["a child waiting in line at a shop checkout counter", "a child walking out of the shop door with an unpaid snack", "a child eating a snack in the shop aisle"]),
    "LIFE-STORE-02": dict(
        scene="At a shop checkout counter, a cashier in a light blue apron holds out a few coins of change in one hand and a small paper shopping bag in the other hand toward the child, who has just paid.",
        scene_opts=["a cashier handing coins and a shopping bag to a child at a counter", "a child putting coins into a purse and holding the shopping bag", "a child at the beach"],
        model="Standing at the shop counter, the child puts the coins of change into a small coin purse and holds the paper shopping bag, looking inside it to check the items.",
        model_opts=["a child putting change into a purse and checking a shopping bag", "a child walking away leaving coins and the bag on the counter", "a child sleeping in bed"]),
    "LIFE-WASH-02": dict(
        scene="In a classroom, the child feels a sneeze coming: the face is scrunched up with eyes half closed and the head tilted back slightly, standing near a friend. A tissue box is on a desk nearby.",
        scene_opts=["a child about to sneeze in a classroom", "a child sneezing into the bent elbow sleeve", "a child painting a picture"],
        model="The child sneezes into the inside of the bent elbow, the upper sleeve covering the mouth and nose, with the head turned away from the friend.",
        model_opts=["a child covering a sneeze with the bent elbow sleeve", "a child sneezing toward a friend's face without covering", "a child eating lunch"]),
    "SAFE-BLEED-01": dict(
        scene="In a school nurse room, the child sits on a chair with a small nosebleed: one small red drop under one nostril. The child holds a tissue and looks surprised.",
        scene_opts=["a child with a small nosebleed sitting on a chair", "a child leaning forward and pinching the nose", "a child running a race"],
        model="The child sits on a chair, leans the head slightly forward and gently pinches the soft part of the nose with the thumb and finger, calm, holding a tissue under the nose.",
        model_opts=["a child leaning forward and pinching the nose", "a child tilting the head far back looking at the ceiling", "a child lying flat on the floor"]),
    "SAFE-BLEED-02": dict(
        scene="On a playground, the child sits on the ground after falling and looks at a small scrape on one knee with a little red mark. The child's pants are rolled up above the knee.",
        scene_opts=["a child who fell and has a scraped knee on a playground", "a child pressing a clean white gauze pad on the knee", "a child eating ice cream"],
        model="Sitting on a bench, the child presses a clean white gauze pad firmly on the scraped knee with one hand, while a teacher walks over to help.",
        model_opts=["a child pressing a clean gauze pad on a scraped knee", "a child putting dirt on a wound", "a child hiding the knee under pants"]),
    "SAFE-BURN-02": dict(
        scene="In a kitchen, the child has just spilled a bowl of hot soup on one sleeve; a little steam rises from the wet sleeve. The child holds that arm out and looks surprised. A sink with a faucet is nearby.",
        scene_opts=["a child who spilled hot soup on their sleeve in a kitchen", "a child cooling the arm under running water with the sleeve still on", "a child flying a kite"],
        model="The child holds the arm, with the wet sleeve still on, under cool running water at the kitchen sink while an adult stands beside the child to help.",
        model_opts=["a child cooling the arm under running water with the sleeve still on", "a child pulling the sleeve hard off the burned skin", "a child putting the arm into a pot of hot water"]),
    "SAFE-CHEM-02": dict(
        scene="In a bathroom, the child looks at two different plain cleaning bottles with no labels, one white and one blue, standing next to an empty bucket, and thinks.",
        scene_opts=["a child looking at two cleaning bottles next to a bucket in a bathroom", "a child opening the window while an adult cleans with one bottle", "a child playing the piano"],
        model="An adult cleans the bathroom floor using only one cleaning bottle while the child opens the bathroom window wide for fresh air; the second bottle stays closed on a high shelf.",
        model_opts=["a child opening the window while an adult cleans with one bottle", "a child pouring two cleaning bottles into one bucket", "a child drinking from a bottle"]),
    "SAFE-CHOKE-02": dict(
        scene="The child sits at a dining table and looks at one big whole uncut Korean rice cake block on a plate, about to eat it.",
        scene_opts=["a child at a table looking at one big whole rice cake", "a child sitting up and eating small pieces of rice cake slowly", "a child brushing teeth"],
        model="The child sits up straight at the table and eats small bite-size pieces of rice cake from a plate one at a time with a fork, chewing slowly.",
        model_opts=["a child sitting up and eating small pieces of rice cake slowly", "a child lying down eating candy", "a child running around with candy in the mouth"]),
    "SAFE-COLD-02": dict(
        outfit=WINTER,
        scene="The child has just come into a warm house from the snow and holds up both cold, stiff, reddish hands, looking at them. A heater and a plastic basin are in the room.",
        scene_opts=["a child just inside from the snow looking at cold red hands", "a child soaking hands in a basin of lukewarm water", "a child at a summer beach"],
        model="The child sits indoors and soaks both hands in a plastic basin of lukewarm water, while an adult beside the child gently checks.",
        model_opts=["a child soaking cold hands in a basin of lukewarm water", "a child holding hands right next to a heater fire", "a child rubbing hands with snow"]),
    "SAFE-ELEC-02": dict(
        scene="In a living room, the child crouches and looks at a power strip on the floor that has too many plugs in it and another power strip plugged into it, with tangled cords.",
        scene_opts=["a child looking at an overloaded power strip with many plugs", "a child unplugging an unused plug from a power strip", "a child feeding a cat"],
        model="The child pulls out one unused plug from the power strip by holding the plastic plug body, so only two plugs remain in the strip; the extra power strip lies unplugged on the side.",
        model_opts=["a child unplugging an unused plug from a power strip", "a child plugging one more power strip into an overloaded one", "a child touching a damaged wire"]),
    "SAFE-ELEV-02": dict(
        scene="In a shopping mall, the child stands at the bottom of a moving escalator, just before stepping on, looking at the moving steps and the black handrail.",
        scene_opts=["a child at the bottom of an escalator about to step on", "a child standing still on an escalator holding the handrail", "a child in a swimming pool"],
        model="The child stands still in the middle of one escalator step, holding the black handrail with one hand, facing forward, while the escalator moves up.",
        model_opts=["a child standing still on an escalator holding the handrail", "a child running up the escalator steps", "a child leaning over the escalator handrail"]),
    "SAFE-FIRE-02": dict(
        scene="In a school hallway, the child notices gray smoke and a small flame coming from a metal trash bin in the corner, and stops, surprised.",
        scene_opts=["a child noticing smoke from a trash bin in a hallway", "a child shouting a warning and pointing others to the exit", "a child reading in a library"],
        model="Far away from the smoke, the child cups one hand beside the mouth and shouts a warning while pointing toward the exit door with the other hand; other children walk toward the exit.",
        model_opts=["a child shouting a warning and pointing others to the exit", "a child going close to the fire to blow it out", "a child quietly hiding under a desk"]),
    "SAFE-FLOOD-01": dict(
        outfit="a plain mustard-amber hooded raincoat, plain dark gray long pants and plain dark rain boots",
        scene="In heavy rain, the child stands on a path next to a swollen muddy stream with fast flowing water, looking at the rising water.",
        scene_opts=["a child in heavy rain next to a flooded stream", "a child walking up to high ground with an adult", "a child building a sandcastle"],
        model="The child walks up a path toward a high safe hill together with an adult, away from the flooding stream far below.",
        model_opts=["a child walking up to high safe ground away from the flood", "a child playing in a flooded stream", "a child walking down into a flooded tunnel"]),
    "SAFE-GAS-02": dict(
        scene="In a kitchen after cooking, a pot sits on a gas stove; the child stands next to the stove and looks at it. A small yellow gas valve handle is on the gas pipe on the wall beside the stove.",
        scene_opts=["a child standing next to a gas stove after cooking", "a child turning the gas valve closed with an adult watching", "a child at the beach"],
        model="After checking that the stove flame is off, the child turns the small yellow gas valve handle on the wall pipe to the closed position while an adult watches.",
        model_opts=["a child turning a gas valve closed with an adult watching", "a child leaving the stove flame on and walking away", "a child putting paper next to the stove"]),
    "SAFE-HEAT-01": dict(
        outfit=SUMMER,
        scene="On a very hot sunny summer day, the child stands on a bright sandy playground under a blazing sun, sweating and wiping the forehead. A big leafy tree with shade is at the side.",
        scene_opts=["a child sweating on a hot sunny playground", "a child resting in tree shade drinking water", "a child making a snowman"],
        model="The child sits on a bench in the cool shade under a big leafy tree and drinks water from a clear plain water bottle.",
        model_opts=["a child resting in tree shade drinking water", "a child running in the blazing sun", "a child sitting alone inside a parked car"]),
    "SAFE-HEAT-02": dict(
        outfit=SUMMER,
        scene="On a hot sunny playground, the child's friend sits on the ground looking dizzy and tired, holding the head. The child stands nearby and notices.",
        scene_opts=["a child noticing a dizzy friend on a hot sunny playground", "a child and a teacher helping a friend rest in the shade", "children having a snowball fight"],
        model="The child has brought a teacher: the dizzy friend now rests in the cool shade under a tree, the teacher fans the friend, and the child stands beside them.",
        model_opts=["a child and a teacher helping a dizzy friend rest in the shade", "a child making a friend keep running in the sun", "a child pouring water into a sleeping friend's mouth"]),
    "SAFE-KITCHEN-01": dict(
        scene="In a kitchen, the child holds a roll of food wrapped in shiny aluminum foil in front of an open microwave oven and looks at it.",
        scene_opts=["a child holding foil-wrapped food in front of a microwave", "a child putting food in a white ceramic bowl into a microwave", "a child at a bus stop"],
        model="The child puts food in a white microwave-safe ceramic bowl with no foil into the open microwave oven; the removed foil lies set aside on the counter.",
        model_opts=["a child putting a white ceramic bowl into a microwave", "a child putting foil-wrapped food into a microwave", "a child putting a metal spoon into a microwave"]),
    "SAFE-MED-02": dict(
        scene="At a dining table, the child holds one small pill in the open palm and looks at the drinks on the table: a plain soda can, a plain white milk carton and a clear glass of water.",
        scene_opts=["a child at a table holding one pill with drinks nearby", "a child swallowing a pill with a glass of water", "a child riding a bicycle"],
        model="The child drinks from a clear glass of plain water to swallow a pill, while a parent sits beside the child.",
        model_opts=["a child taking a pill with a glass of water", "a child taking a pill with a soda can", "a child swallowing a pill with no drink"]),
    "SAFE-QUAKE-02": dict(
        scene="On a street next to a tall brick wall and a utility pole, the child stops walking because the ground shakes; a few small bricks fall from the top of the wall. The child looks surprised.",
        scene_opts=["a child on a street next to a wall when the ground shakes", "a child covering the head with a backpack walking into an open park", "a child sleeping in bed"],
        model="The child holds a school backpack above the head to protect it and walks into a wide open grassy park, far away from walls and poles.",
        model_opts=["a child protecting the head with a backpack moving to an open park", "a child leaning against a brick wall", "a child hiding under a utility pole"]),
    "SAFE-STRANGER-02": dict(
        scene="On a sidewalk in the afternoon, an unknown adult man in a gray jacket stands near the child and holds out a bag of snacks toward the child. The child holds the backpack straps and looks unsure.",
        scene_opts=["an unknown adult offering snacks to a child on a sidewalk", "a child saying no and walking to a busy place with people", "a child playing with a dog"],
        model="The child steps back from the unknown man, holds up one open palm in a clear stop gesture, and walks quickly toward a busy shop entrance where other adults are.",
        model_opts=["a child refusing with a stop hand and walking to a busy place", "a child taking snacks and following a stranger", "a child walking into an empty alley with an adult"]),
    "SAFE-TRAFFIC-02": dict(
        scene="The child stands at the start of a street with a sidewalk on one side and a road with cars on the other side, holding a smartphone in one hand, about to walk.",
        scene_opts=["a child at a street with a sidewalk and a road, holding a phone", "a child walking on the inner sidewalk with the phone put away", "a child in a classroom"],
        model="The child walks on the inner side of the sidewalk, away from the road, with the phone put away in a pocket, looking ahead.",
        model_opts=["a child walking on the sidewalk with the phone put away", "a child walking on the road while looking at a phone", "a child playing behind a parked car"]),
    "SAFE-WATER-02": dict(
        scene="At a lakeside with a wooden dock, the child on the dock sees a person in the water a little away from the shore, splashing and waving one arm for help. An orange swim ring lies on the dock.",
        scene_opts=["a child on a dock seeing a person struggling in the water", "a child throwing a swim ring to a person in the water", "a child having a picnic"],
        model="The child stays on the dock and throws the orange swim ring toward the person in the water, while an adult runs over to help.",
        model_opts=["a child throwing a swim ring from the dock to a person in the water", "a child jumping into the water to swim to the person", "a child walking away from the lake"]),
}

# ------------------------------------------------------------------ Tier-2 프롬프트 v2 (M2 1차 생성에서 4번 모두 게이트 불합격한 3장만, 육안 확인 후 고침)
# scene_LIFE-STORE-01: 4장 모두 이미 계산대 앞에 선 그림 → 블라인드 판독이 '줄 서서 기다림'(정답 행동)으로 읽음 = 사전 누설. 진열대 앞으로 옮김.
# card_small_pieces : 4장 모두 '큰 떡 한 덩이'를 그림(내용 오류). 여러 개의 분리된 작은 조각을 강조.
# card_soda_can     : 흰 캔 몸통에 그린 거품 동그라미를 OCR 이 O/0 으로 읽고, DINO 'can' 0점. 색 있는 캔 + 거품은 캔 위로, 검출 문구 'soda can'.
TIER2_V2 = {
    "scene_LIFE-STORE-01": dict(text="Inside a small bright shop, the child stands in a shop aisle right in front of a shelf of plain colorful snack boxes and holds one snack box just taken from the shelf, looking at it. The checkout counter is far away and small in the distant background; the child is not near the counter."),
    "card_small_pieces": dict(what="six small separate bite-size cubes of white Korean rice cake, cut apart with gaps between them, arranged on a small round plate", gd="rice cake"),
    "card_soda_can": dict(what="plain light blue aluminum soda drink can with a pull tab and no label, with a few fizzy bubbles rising above its open top", gd="soda can"),
}
# 2차(M2 육안 검수): 자동 게이트는 통과했지만 사람 눈으로 보면 내용이 틀린 12장.
# 근본 원인: PALETTE_V2 의 '옅은 회청색 벽·밝은 회색 가구' 지시가 야외 장면까지 실내로 바꿈 → 야외 장면은 PALETTE_OUTDOOR 사용.
PALETTE_OUTDOOR = (" The setting is outdoors, not inside a room: no indoor walls, no furniture, no ceiling."
                   " Use a cool, light outdoor color palette: pale blue sky, soft green grass and trees, light gray pavement;"
                   " the only strong warm color in the picture is the child's {color} clothing.")
TIER2_V2_REVIEW = {
    "scene_SAFE-FLOOD-01": dict(outdoor=True, reason="실내 진흙 바닥으로 그려짐(개울 없음)",
        text="Outdoors in heavy rain, the child stands on a dirt path right next to a swollen muddy stream with fast brown flowing water, looking at the rising water. Rain falls from a gray sky."),
    "model_SAFE-FLOOD-01": dict(outdoor=True, reason="실내 복도를 걷는 그림(언덕 없음)",
        text="Outdoors in light rain, the child walks up a grassy path toward the top of a high hill together with an adult in a light blue raincoat; the flooded brown stream is far below at the bottom of the hill."),
    "scene_SAFE-HEAT-02": dict(outdoor=True, reason="더운 운동장이 아니라 실내 거실",
        text="On a hot sunny sandy playground under a blazing sun, the child's friend in a light blue t-shirt sits on the ground looking dizzy and tired, holding the head with one hand. The child stands nearby and notices the friend."),
    "model_SAFE-HEAT-02": dict(outdoor=True, reason="친구·선생님 없이 주인공만 실내에 서 있음",
        text="In the cool shade under a big leafy tree at a playground, the dizzy friend in a light blue t-shirt sits resting against the tree trunk while a teacher in a white shirt kneels beside the friend and fans the friend with a hand fan; the child stands next to them, looking at the friend with concern."),
    "scene_SAFE-QUAKE-02": dict(outdoor=True, reason="실내 방 안에 벽돌벽이 섞여 그려짐",
        text="Outdoors on a street sidewalk next to a tall red brick wall and a concrete utility pole, the child stops walking because the ground shakes; a few small bricks fall from the top of the wall. The child looks surprised."),
    "model_SAFE-QUAKE-02": dict(outdoor=True, reason="공원이 아니라 실내처럼 그려짐",
        text="Outdoors, the child holds a school backpack above the head to protect it and walks onto a wide open green grassy park field with only blue sky around, far away from buildings, walls and poles."),
    "model_SAFE-TRAFFIC-02": dict(outdoor=True, reason="인도·차도가 보이지 않는 실내풍 배경",
        text="Outdoors on a city street, the child walks on the inner side of a wide sidewalk next to small trees, away from the road where cars drive; the phone is put away in a pocket and the child looks ahead."),
    "scene_SAFE-WATER-02": dict(outdoor=True, reason="실내 벽·창문이 섞인 배경",
        text="Outdoors at a lakeside with a wooden dock, the child stands on the dock and sees a swimmer in the lake water a little away from the dock, splashing with only the head and one waving arm above the water. An orange swim ring lies on the dock."),
    "model_SAFE-WATER-02": dict(outdoor=True, reason="물속 사람 대신 부두 위 사람들에게 튜브를 던짐",
        text="Outdoors at a lakeside, the child stands on a wooden dock and throws an orange swim ring through the air toward a swimmer who is in the lake water a little away from the dock, with only the swimmer's head and arms above the water."),
    "model_SAFE-COLD-02": dict(outdoor=False, reason="어른이 주인공과 같은 머스타드 옷을 입어 쌍둥이처럼 보임",
        text="The child sits indoors and soaks both hands in a plastic basin of lukewarm water, while an adult woman with long hair wearing a light blue sweater sits beside the child and gently checks."),
    "model_SAFE-BURN-02": dict(outdoor=False, reason="물이 소매에 닿는 모습이 보이지 않음",
        text="At the kitchen sink, a stream of cool water from the faucet visibly pours onto the child's sleeve-covered forearm; the child keeps the sleeve on. An adult in a light blue shirt stands beside the child holding the child's elbow gently."),
    "scene_SAFE-HEAT-01": dict(outdoor=True, reason="운동장 배경에 실내 가구가 섞임",
        text="On a very hot sunny summer day, the child stands on a bright sandy playground under a blazing sun, sweating and wiping the forehead. A big leafy tree with cool shade is at the side of the playground."),
}

# ------------------------------------------------------------------ 그림 보기 카드(주인공 없음)
# kind: object | place. gd: Grounding DINO 필수 목표 문구, opts: 블라인드 3지선다 [정답, 인접 교란1, 인접 교란2]
CARDS = {
    # --- Tier-1 근거가 쓰는 28종 (M1)
    "card_sturdy_table": dict(label="튼튼한 탁자", kind="object", what="a sturdy wooden classroom desk with four thick legs and open empty space underneath", gd="desk", opts=["a sturdy wooden desk", "a soft sofa", "a tall bookshelf"]),
    "card_glass_window": dict(label="유리 창문", kind="object", what="a large closed glass window with a simple frame, seen from inside a room", gd="window", opts=["a closed glass window", "a wooden door", "a picture frame on a wall"]),
    "card_elevator_door": dict(label="엘리베이터", kind="place", what="a closed metal elevator door in a building lobby with plain up and down call buttons beside it", gd="elevator door", opts=["a closed elevator door", "a refrigerator", "a staircase"]),
    "card_emergency_stairs": dict(label="비상 계단", kind="place", what="an indoor emergency staircase going down with a sturdy handrail, seen through an open door", gd="stairs", opts=["an indoor staircase going down", "an escalator", "an elevator door"]),
    "card_closet": dict(label="옷장", kind="object", what="a wooden wardrobe closet with its doors slightly open", gd="wardrobe", opts=["a wooden wardrobe closet", "a refrigerator", "a bookshelf"]),
    "card_dry_towel": dict(label="마른 수건", kind="object", what="a neatly folded fluffy dry light-blue hand towel", gd="towel", opts=["a folded dry towel", "a pillow", "a stack of paper"]),
    "card_water_cup": dict(label="물 한 컵", kind="object", what="a clear glass cup filled with plain clean water", gd="glass cup", opts=["a glass of plain water", "a bottle of orange juice", "a cup of hot coffee"]),
    "card_chopsticks": dict(label="젓가락", kind="object", what="a pair of metal chopsticks lying side by side", gd="chopsticks", opts=["a pair of chopsticks", "two pencils", "a spoon"]),
    "card_phone_119": dict(label="119 전화", kind="object", what="a smartphone whose screen shows only a big green phone handset call icon, no letters", gd="phone", opts=["a phone ready to make a call", "a television", "a calculator"]),
    "card_rice_bowl": dict(label="밥그릇", kind="object", what="a bowl full of white steamed rice", gd="bowl", opts=["a bowl of rice", "a bowl of soup", "a plate of cookies"]),
    "card_running_tap": dict(label="흐르는 수돗물", kind="object", what="a kitchen sink faucet with clear cool water running down", gd="faucet", opts=["a faucet with running water", "a shower head", "a watering can"]),
    "card_ice_cubes": dict(label="얼음", kind="object", what="a small pile of clear ice cubes", gd="ice cube", opts=["a pile of ice cubes", "a pile of sugar cubes", "a pile of white stones"]),
    "card_toothpaste": dict(label="치약", kind="object", what="a plain white toothpaste tube with a little paste squeezed out, no label", gd="toothpaste", opts=["a tube of toothpaste", "a tube of paint", "a bottle of glue"]),
    "card_inner_room": dict(label="집 안쪽 방", kind="place", what="a cozy inner room of a home with a sofa and cushions, no windows on the walls", gd="sofa", opts=["a cozy room inside a home", "a beach with waves", "a busy road"]),
    "card_open_window": dict(label="열린 창문", kind="object", what="a window opened wide with curtains blowing gently inward", gd="window", opts=["a window opened wide", "a closed door", "a mirror"]),
    "card_seawall": dict(label="바닷가 방파제", kind="place", what="a concrete seawall breakwater by the sea with big waves crashing", gd="waves", opts=["a seawall with crashing waves", "a calm swimming pool", "a city park"]),
    "card_life_vest": dict(label="구명조끼", kind="object", what="a bright orange life vest with buckles", gd="life vest", opts=["an orange life vest", "an orange raincoat", "a school backpack"]),
    "card_winter_coat": dict(label="겨울 외투", kind="object", what="a thick padded winter coat hanging on a hanger", gd="coat", opts=["a padded winter coat", "a life vest", "a blanket"]),
    "card_umbrella": dict(label="우산", kind="object", what="an open blue umbrella", gd="umbrella", opts=["an open umbrella", "a lamp shade", "a parasol table"]),
    "card_light_switch": dict(label="전등 스위치", kind="object", what="a plain white wall light switch on a wall", gd="light switch", opts=["a wall light switch", "a door handle", "a power outlet"]),
    "card_lighter": dict(label="라이터", kind="object", what="a plain red plastic lighter, unlit, no flame", gd="lighter", opts=["a lighter", "a marker pen", "a USB stick"]),
    "card_elevator_call_button": dict(label="비상호출 버튼", kind="object", what="an elevator control panel with a big yellow emergency call button showing a bell symbol, other buttons blank", gd="button", opts=["an elevator panel with an emergency bell button", "a television remote control", "a doorbell"]),
    "card_elevator_ceiling_hatch": dict(label="천장 뚜껑", kind="place", what="the ceiling of an elevator car with a square metal hatch cover, seen from below", gd="ceiling", opts=["an elevator ceiling hatch", "a skylight window", "an air conditioner"]),
    "card_gloves": dict(label="장갑", kind="object", what="a pair of warm knitted winter gloves", gd="gloves", opts=["a pair of winter gloves", "a pair of socks", "a knitted hat"]),
    "card_high_heels": dict(label="굽 높은 구두", kind="object", what="a pair of shiny high-heeled shoes", gd="high heels", opts=["a pair of high-heeled shoes", "a pair of snow boots", "a pair of sneakers"]),
    "card_roller_skates": dict(label="롤러스케이트", kind="object", what="a pair of roller skates with wheels", gd="roller skates", opts=["a pair of roller skates", "a skateboard", "a pair of boots"]),
    "card_soap": dict(label="비누", kind="object", what="a bar of soap with a few soap bubbles on a soap dish", gd="soap", opts=["a bar of soap", "a piece of cheese", "an eraser"]),
    "card_crayons": dict(label="크레파스", kind="object", what="a few colorful crayons lying side by side", gd="crayons", opts=["some crayons", "some candles", "some chopsticks"]),
    # --- Tier-2(M2) 근거가 쓰는 카드: 사양만 확정, M2에서 생성
    "card_multitap_ok": dict(label="플러그 두 개 멀티탭", kind="object", what="a power strip with only two plugs plugged in and the other sockets empty", gd="power strip", opts=["a power strip with two plugs", "a power strip overloaded with many plugs", "a radio"], tier=2),
    "card_multitap_overload": dict(label="문어발 멀티탭", kind="object", what="a power strip overloaded with many plugs and another power strip plugged into it", gd="power strip", opts=["a power strip overloaded with many plugs", "a power strip with two plugs", "a bunch of cables in a box"], tier=2),
    "card_damaged_cord": dict(label="벗겨진 전선", kind="object", what="an electric cord with torn insulation showing copper wires", gd="cable", opts=["a damaged electric cord", "a garden hose", "a shoelace"], tier=2),
    "card_microwave_bowl": dict(label="전자레인지 전용 그릇", kind="object", what="a white microwave-safe ceramic bowl with a lid", gd="bowl", opts=["a microwave-safe ceramic bowl", "a metal pot", "a roll of foil"], tier=2),
    "card_foil": dict(label="은박지", kind="object", what="a roll of shiny aluminum foil partly unrolled", gd="aluminum foil", opts=["a roll of aluminum foil", "a roll of paper towel", "a sheet of plastic wrap"], tier=2),
    "card_metal_spoon": dict(label="금속 숟가락", kind="object", what="a shiny metal spoon", gd="spoon", opts=["a metal spoon", "a wooden spoon", "a plastic fork"], tier=2),
    "card_small_pieces": dict(label="작게 자른 떡", kind="object", what="small bite-size pieces of Korean rice cake on a small plate", gd="rice cake", opts=["small pieces of rice cake on a plate", "one big whole rice cake", "a handful of candies"], tier=2),
    "card_big_ricecake": dict(label="큰 떡 한 덩이", kind="object", what="one big whole uncut Korean rice cake block on a plate", gd="rice cake", opts=["one big whole rice cake", "small pieces of rice cake on a plate", "a loaf of bread"], tier=2),
    "card_candy_handful": dict(label="사탕 한 줌", kind="object", what="a handful pile of round hard candies", gd="candy", opts=["a pile of hard candies", "a pile of marbles", "a bowl of grapes"], tier=2),
    "card_fridge": dict(label="냉장고", kind="object", what="a white refrigerator with the door slightly open showing food inside", gd="refrigerator", opts=["a refrigerator", "a wardrobe closet", "a washing machine"], tier=2),
    "card_warm_floor": dict(label="따뜻한 방바닥", kind="place", what="a warm heated Korean ondol floor in a sunny room with a cushion", gd="floor", opts=["a warm room floor", "a refrigerator", "a cold freezer"], tier=2),
    "card_sunny_windowsill": dict(label="햇볕 드는 창가", kind="place", what="a windowsill with bright hot sunlight shining in", gd="window", opts=["a sunny windowsill", "a dark cupboard", "a refrigerator"], tier=2),
    "card_checkout_counter": dict(label="계산대", kind="place", what="a shop checkout counter with a cash register and a short empty waiting line marked on the floor", gd="counter", opts=["a shop checkout counter", "a shop entrance door", "a playground"], tier=2),
    "card_store_door": dict(label="가게 출입문", kind="place", what="a glass entrance door of a small shop", gd="door", opts=["a shop entrance door", "a shop checkout counter", "a bus stop"], tier=2),
    "card_playground": dict(label="놀이터", kind="place", what="a small playground with a slide and swings", gd="slide", opts=["a playground", "a shop checkout counter", "a classroom"], tier=2),
    "card_tree_shade": dict(label="나무 그늘", kind="place", what="a cool shady spot under a big leafy tree with a bench", gd="tree", opts=["a shady spot under a big tree", "a hot sunny empty field", "a parked car"], tier=2),
    "card_sunny_playground": dict(label="뙤약볕 운동장", kind="place", what="an empty sports field under a blazing hot sun with no shade", gd="sun", opts=["a hot sunny empty field", "a shady spot under a big tree", "an indoor gym"], tier=2),
    "card_parked_car": dict(label="주차된 자동차", kind="object", what="a parked car with closed windows", gd="car", opts=["a parked car", "a bus", "a bicycle"], tier=2),
    "card_open_park": dict(label="넓은 공원 잔디밭", kind="place", what="a wide open grassy park field with nothing tall nearby", gd="grass", opts=["a wide open grassy park", "a narrow alley next to a wall", "a utility pole by the road"], tier=2),
    "card_wall_fence": dict(label="담장 옆", kind="place", what="a narrow alley next to a tall brick wall", gd="wall", opts=["a narrow alley next to a tall wall", "a wide open grassy park", "a beach"], tier=2),
    "card_utility_pole": dict(label="전봇대", kind="object", what="a tall concrete utility pole with power lines", gd="utility pole", opts=["a utility pole with power lines", "a tree", "a street lamp"], tier=2),
    "card_sidewalk": dict(label="인도", kind="place", what="a sidewalk for pedestrians separated from the road by a curb and small trees", gd="sidewalk", opts=["a sidewalk for walking", "a road for cars", "a parking lot"], tier=2),
    "card_roadway": dict(label="차도", kind="place", what="a road for cars with lane lines and a car driving", gd="road", opts=["a road for cars", "a sidewalk for walking", "a playground"], tier=2),
    "card_soda_can": dict(label="탄산음료", kind="object", what="a plain unlabeled soda can with bubbles", gd="can", opts=["a soda can", "a glass of water", "a battery"], tier=2),
    "card_milk_carton": dict(label="우유", kind="object", what="a plain white milk carton with no text", gd="milk carton", opts=["a milk carton", "a glass of water", "a juice box"], tier=2),
    "card_gauze": dict(label="깨끗한 거즈", kind="object", what="a clean folded white gauze pad", gd="gauze", opts=["a clean gauze pad", "a pile of dirt", "a bag of flour"], tier=2),
    "card_dirt": dict(label="흙", kind="object", what="a small pile of brown dirt soil", gd="dirt", opts=["a pile of dirt", "a clean gauze pad", "a chocolate cake"], tier=2),
    "card_flour": dict(label="밀가루", kind="object", what="an open paper bag of white flour with powder spilled", gd="flour", opts=["a bag of flour", "a clean gauze pad", "a pile of snow"], tier=2),
    "card_high_ground": dict(label="높은 언덕", kind="place", what="a safe high grassy hill above a town", gd="hill", opts=["a high safe hill", "a flooded stream", "an underground tunnel road"], tier=2),
    "card_swollen_stream": dict(label="불어난 개울", kind="place", what="a swollen muddy stream with fast flowing water after heavy rain", gd="river", opts=["a flooded fast stream", "a high safe hill", "a calm swimming pool"], tier=2),
    "card_underpass": dict(label="지하차도", kind="place", what="a road underpass tunnel going under a bridge, with water collecting at the bottom", gd="tunnel", opts=["an underground tunnel road", "a high safe hill", "a bridge"], tier=2),
    "card_swim_ring": dict(label="튜브", kind="object", what="an inflatable swim ring float", gd="swim ring", opts=["an inflatable swim ring", "a rock", "a heavy backpack"], tier=2),
    "card_rock": dict(label="돌멩이", kind="object", what="a gray rock stone", gd="rock", opts=["a rock", "an inflatable swim ring", "a loaf of bread"], tier=2),
    "card_heavy_bag": dict(label="무거운 가방", kind="object", what="a heavy full school backpack", gd="backpack", opts=["a heavy backpack", "an inflatable swim ring", "a pillow"], tier=2),
    "card_lukewarm_basin": dict(label="미지근한 물 대야", kind="object", what="a basin of lukewarm water with gentle light steam", gd="basin", opts=["a basin of lukewarm water", "a heater with fire", "a snowball"], tier=2),
    "card_heater_fire": dict(label="난로 불", kind="object", what="a heater stove with a glowing fire", gd="heater", opts=["a heater with fire", "a basin of lukewarm water", "a lamp"], tier=2),
    "card_snowball": dict(label="눈 뭉치", kind="object", what="a pile of snow and a snowball", gd="snow", opts=["a snowball", "a basin of lukewarm water", "a cotton ball"], tier=2),
}

# ------------------------------------------------------------------ 40개 근거 그림화 매핑
# level 1: 정지된 사물·장소 카드 3장으로 정답·오답이 왜곡 없이 구별됨(첫 번째가 정답 카드, 서버가 슬롯 고정)
# level 2: 행동 양태·대화가 핵심 → 상황 삽화 + 짧은 쉬운 어구 + 보기별 음성 + 정답 시범 삽화
L1 = {
    "SAFE-QUAKE-01": ("지진으로 흔들릴 때 어디로 들어갈까요?", ["card_sturdy_table", "card_glass_window", "card_elevator_door"]),
    "SAFE-FIRE-01": ("불이 났을 때 어디로 나갈까요?", ["card_emergency_stairs", "card_elevator_door", "card_closet"]),
    "SAFE-ELEC-01": ("플러그를 만지기 전에 무엇이 필요할까요?", ["card_dry_towel", "card_water_cup", "card_chopsticks"]),
    "SAFE-CHOKE-01": ("친구 목에 음식이 걸렸어요. 무엇이 필요할까요?", ["card_phone_119", "card_water_cup", "card_rice_bowl"]),
    "SAFE-BURN-01": ("데었을 때 무엇으로 식힐까요?", ["card_running_tap", "card_ice_cubes", "card_toothpaste"]),
    "SAFE-FLOOD-02": ("태풍이 올 때 어디에 있을까요?", ["card_inner_room", "card_open_window", "card_seawall"]),
    "SAFE-WATER-01": ("물놀이 전에 무엇을 입을까요?", ["card_life_vest", "card_winter_coat", "card_umbrella"]),
    "SAFE-GAS-01": ("가스 냄새가 나면 무엇을 할까요?", ["card_open_window", "card_light_switch", "card_lighter"]),
    "SAFE-ELEV-01": ("엘리베이터가 멈췄어요. 무엇을 누를까요?", ["card_elevator_call_button", "card_elevator_door", "card_elevator_ceiling_hatch"]),
    "SAFE-COLD-01": ("빙판길을 걸을 때 무엇을 낄까요?", ["card_gloves", "card_high_heels", "card_roller_skates"]),
    "LIFE-WASH-01": ("손을 씻을 때 무엇을 쓸까요?", ["card_soap", "card_toothpaste", "card_crayons"]),
    "SAFE-KITCHEN-01": ("전자레인지에 무엇을 넣을까요?", ["card_microwave_bowl", "card_foil", "card_metal_spoon"]),
    "SAFE-ELEC-02": ("어떤 멀티탭이 안전할까요?", ["card_multitap_ok", "card_multitap_overload", "card_damaged_cord"]),
    "SAFE-CHOKE-02": ("떡은 어떻게 먹을까요?", ["card_small_pieces", "card_big_ricecake", "card_candy_handful"]),
    "LIFE-FOOD-02": ("김밥과 우유는 어디에 둘까요?", ["card_fridge", "card_warm_floor", "card_sunny_windowsill"]),
    "LIFE-STORE-01": ("물건을 고른 뒤 어디로 갈까요?", ["card_checkout_counter", "card_store_door", "card_playground"]),
    "SAFE-HEAT-01": ("아주 더운 날 어디에서 쉴까요?", ["card_tree_shade", "card_sunny_playground", "card_parked_car"]),
    "SAFE-QUAKE-02": ("밖에서 지진이 나면 어디로 갈까요?", ["card_open_park", "card_wall_fence", "card_utility_pole"]),
    "SAFE-TRAFFIC-02": ("길을 걸을 때 어디로 걸을까요?", ["card_sidewalk", "card_roadway", "card_parked_car"]),
    "SAFE-MED-02": ("약은 무엇과 함께 먹을까요?", ["card_water_cup", "card_soda_can", "card_milk_carton"]),
    "SAFE-BLEED-02": ("피가 날 때 무엇으로 누를까요?", ["card_gauze", "card_dirt", "card_flour"]),
    "SAFE-FLOOD-01": ("비가 많이 와서 물이 불어나면 어디로 갈까요?", ["card_high_ground", "card_swollen_stream", "card_underpass"]),
    "SAFE-WATER-02": ("물에 빠진 사람에게 무엇을 던질까요?", ["card_swim_ring", "card_rock", "card_heavy_bag"]),
    "SAFE-COLD-02": ("꽁꽁 언 손은 무엇으로 녹일까요?", ["card_lukewarm_basin", "card_heater_fire", "card_snowball"]),
}
# 2수준: 그림화 불가 사유(정직한 분기 근거)와 정답 짧은 어구
L2 = {
    "SAFE-KITCHEN-02": ("가위를 건네는 '방향'(손잡이 쪽)이 핵심이라 정지 사물 카드로는 정답·오답이 같은 가위 그림이 됨", "손잡이 쪽을 내밀어요"),
    "SAFE-TRAFFIC-01": ("'멈춰서 좌우 확인 후 손 들고 건너기'는 시간 순서 행동이라 사물 카드로 구별 불가", "차가 멈춘 걸 보고 건너요"),
    "SAFE-STRANGER-01": ("정답이 '직원·경찰에게 말하기'로 사람이 필요하고, 주인공 없는 카드 규격과 충돌", "그 자리에서 직원에게 말해요"),
    "SAFE-MED-01": ("'누구의 약인지·누가 확인했는지'는 그림 사물로 구별 불가(같은 알약 그림)", "어른이 준 약만 먹어요"),
    "SAFE-CHEM-01": ("'만지지 않고 어른에게 맡기기'는 행동 선택이라 같은 약품병 그림으로는 구별 불가", "만지지 않고 어른에게 말해요"),
    "SAFE-FIRE-02": ("'불이야 외치기·알리기'는 말과 순서 행동이 핵심", "불이야 외치고 나가요"),
    "SAFE-GAS-02": ("밸브 '열림/잠금' 상태는 작은 손잡이 각도 차이라 아동이 그림으로 구별하기 어려움", "불을 끄고 밸브를 잠가요"),
    "LIFE-WASH-02": ("정답 중 '옷소매로 가리기'는 신체 동작이라 주인공 없는 카드로 표현 불가", "휴지나 소매로 가려요"),
    "LIFE-FOOD-01": ("'냄새·소비기한'은 시각 사물로 구별 불가(같은 음식 그림)", "이상한 냄새가 나면 먹지 않아요"),
    "LIFE-STORE-02": ("거스름돈·영수증 확인은 글자·숫자 읽기가 필요해 그림 카드에 글자 오염 위험", "거스름돈과 물건을 챙겨요"),
    "SAFE-HEAT-02": ("응급 상황의 순서 행동(옮기기·알리기·119)이 핵심", "시원한 곳에서 쉬고 어른에게 알려요"),
    "SAFE-BURN-02": ("'붙은 옷을 떼지 않기'는 하지 않는 행동이라 사물 카드로 표현 불가", "옷 위로 시원한 물을 부어요"),
    "SAFE-CHEM-02": ("'섞지 않기'는 하지 않는 행동이고 세제병 두 개 그림은 정답·오답이 같아짐", "세제를 섞지 않아요"),
    "SAFE-BLEED-01": ("고개를 '앞으로/뒤로' 숙이는 자세 차이가 핵심인 신체 동작", "고개를 앞으로 숙여요"),
    "SAFE-ELEV-02": ("에스컬레이터 '서기 vs 걷기'는 동작 양태라 정지 그림으로 구별 불가", "손잡이를 잡고 가만히 서요"),
    "SAFE-STRANGER-02": ("'안 돼요 외치며 거절'은 말과 행동이 핵심", "따라가지 않고 크게 거절해요"),
}

BLOCKED_MATH_PROPS_IN_SAFETY = ["table_wood", "chair", "tangerine", "box_long", "box_long3", "box_square", "box_wide",
                                "bag_tangerine_2", "bag_tangerine_3", "bag_tangerine_4", "bag_tangerine_5",
                                "pencil_bundle_3", "pencil_bundle_4", "pencil_bundle_5",
                                "cupnoodle_pack_3", "juice_pack_3", "juice_pack_4", "shelf"]


def card_prompt(c):
    if c["kind"] == "place":
        return (f"{STYLE} A simple picture of {c['what']}, seen clearly from the front, uncluttered. "
                "No people, no hands, no animals, nothing else.")
    return (f"{STYLE} A single {c['what']}, shown whole and centered on a plain light cream background, soft small contact shadow. "
            "No people, no hands, no body parts, nothing else in the frame.")


def stable_shuffle(key, n=3):
    """보기 순서를 결정론적으로 섞는다(위치 편향 방지). 돌려주는 값: 표시 순서(원래 인덱스 목록)."""
    order = list(range(n))
    h = int(hashlib.sha256(key.encode()).hexdigest(), 16)
    for i in range(n - 1, 0, -1):
        j = h % (i + 1)
        h //= (i + 1)
        order[i], order[j] = order[j], order[i]
    return order


def vlm_spec(key, opts):
    order = stable_shuffle(key)
    shown = [opts[i] for i in order]
    return {"options": shown, "correct": "ABC"[order.index(0)], "target": opts[0]}


def build():
    facts = {f["factId"]: f for f in json.loads(SEED.read_text(encoding="utf-8"))}
    life = [k for k in facts if k.startswith(("SAFE-", "LIFE-"))]
    assert len(life) == 40, len(life)
    assert set(L1) | set(L2) == set(life) and not (set(L1) & set(L2)), "40개 근거가 1·2수준에 정확히 한 번씩 들어가야 함"
    for fid in TIER1:
        assert fid in facts, fid
    used = {c for _, cs in L1.values() for c in cs}
    assert used <= set(CARDS), used - set(CARDS)
    tier1_cards = sorted({c for fid, (_, cs) in L1.items() if fid in TIER1 for c in cs})
    for c in tier1_cards:
        assert CARDS[c].get("tier", 1) == 1, c

    # ---- fact_visual_map.json
    out = {"version": CATALOG_VERSION, "description": "생활·안전 40개 공식 근거의 그림화 수준·시각 카드 매핑. 1수준: 첫 번째 optionCards 가 정답 카드(서버 슬롯 고정).",
           "blockedMathPropsInSafety": BLOCKED_MATH_PROPS_IN_SAFETY, "cards": {}, "facts": {}}
    for cid, c in CARDS.items():
        out["cards"][cid] = {"label": c["label"], "kind": c["kind"], "tier": c.get("tier", 1),
                             "image": f"/art/cards/{cid}.webp", "audio": f"/audio/cards/{cid}.m4a"}
    for fid in sorted(life):
        tier = 1 if fid in TIER1 else 2
        e = {"tier": tier, "sceneCardId": f"scene_{fid}", "modelingCardId": f"model_{fid}"}
        if fid in L1:
            q, cs = L1[fid]
            e.update(picturableLevel=1, questionShort=q, optionCards=[{"cardId": cid, "label": CARDS[cid]["label"], "correct": i == 0} for i, cid in enumerate(cs)])
        else:
            reason, phrase = L2[fid]
            e.update(picturableLevel=2, level2Reason=reason, correctShortPhrase=phrase)
        out["facts"][fid] = e
    out["summary"] = {"level1": len(L1), "level2": len(L2), "tier1Facts": len(TIER1), "tier1Cards": len(tier1_cards), "cardsTotal": len(CARDS)}
    text = json.dumps(out, ensure_ascii=False, indent=2) + "\n"
    for p in (ROOT / "src/ui/picture/fact_visual_map.json", ROOT / "server/src/main/resources/visual/fact_visual_map.json"):
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    # ---- card_labels.json (음성 합성 입력)
    (HERE / "card_labels.json").write_text(json.dumps({cid: c["label"] for cid, c in CARDS.items()}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # ---- jobs_spec.json (집 PC 파이프라인 입력)
    spec = {"style": STYLE, "outfits": OUTFITS, "childBase": CHILD_BASE, "noAcc": NO_ACC,
            "anchorCandidates": [{"id": i, "outfit": o, "prompt": anchor_prompt(o)} for i, o in ANCHOR_CANDIDATES],
            "palleteV2": PALETTE_V2, "scenePoseV2": SCENE_POSE_V2, "outfitChangeV2": OUTFIT_CHANGE_V2,
            "probes": PROBES, "editSuffix": EDIT_SUFFIX, "editPrefixTpl": EDIT_PREFIX_TPL, "sceneFace": SCENE_FACE, "modelFace": MODEL_FACE,
            "tier1": {}, "cards": {}, "ablationFacts": ABLATION_FACTS}
    for fid, t in TIER1.items():
        v2 = V2_TEXT.get(fid, {})
        spec["tier1"][fid] = {"outfit": t.get("outfit"), "naive": t["naive"], "scene": t["scene"], "model": t["model"],
                              "outfitV2": v2.get("outfit", t.get("outfit")), "sceneV2": v2.get("scene", t["scene"]), "modelV2": v2.get("model", t["model"]),
                              "sceneVlm": vlm_spec(f"scene_{fid}", t["scene_opts"]), "modelVlm": vlm_spec(f"model_{fid}", t["model_opts"])}
    for cid in tier1_cards:
        c = CARDS[cid]
        spec["cards"][cid] = {"prompt": card_prompt(c), "gd": c["gd"], "kind": c["kind"], "vlm": vlm_spec(cid, c["opts"])}
    spec["cardsTier2"] = {cid: {"prompt": card_prompt(c), "gd": c["gd"], "kind": c["kind"], "vlm": vlm_spec(cid, c["opts"])}
                          for cid, c in CARDS.items() if c.get("tier", 1) == 2}
    # Tier-2(M2) 상황·시범 삽화
    assert set(TIER2) == set(life) - set(TIER1), set(life) - set(TIER1) ^ set(TIER2)
    spec["tier2"] = {fid: {"outfit": t.get("outfit"), "scene": t["scene"], "model": t["model"],
                           "sceneVlm": vlm_spec(f"scene_{fid}", t["scene_opts"]), "modelVlm": vlm_spec(f"model_{fid}", t["model_opts"])}
                     for fid, t in TIER2.items()}
    spec["tier2V2"] = {}
    for jid, o in TIER2_V2.items():
        if jid.startswith("card_"):
            c = dict(CARDS[jid], what=o["what"], gd=o["gd"])
            spec["tier2V2"][jid] = {"kind": "card", "prompt": card_prompt(c), "gd": o["gd"], "vlm": spec["cardsTier2"][jid]["vlm"],
                                    "reason": "게이트 4회 불합격"}
        else:
            kind, fid = jid.split("_", 1)
            spec["tier2V2"][jid] = {"kind": kind, "fact": fid, "text": o["text"], "vlm": spec["tier2"][fid][f"{kind}Vlm"],
                                    "reason": "게이트 4회 불합격"}
    spec["palleteOutdoor"] = PALETTE_OUTDOOR
    for jid, o in TIER2_V2_REVIEW.items():
        kind, fid = jid.split("_", 1)
        assert fid in TIER2, jid
        spec["tier2V2"][jid] = {"kind": kind, "fact": fid, "text": o["text"], "outdoor": o["outdoor"],
                                "vlm": spec["tier2"][fid][f"{kind}Vlm"], "reason": "육안 검수 반려: " + o["reason"]}
    t2_used = {c for fid, (_, cs) in L1.items() if fid in TIER2 for c in cs}
    assert {c for c in t2_used if CARDS[c].get("tier", 1) == 2} == set(spec["cardsTier2"]), "Tier-2 카드 사양과 사용 카드 불일치"
    (HERE / "pc" / "jobs_spec.json").write_text(json.dumps(spec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(out["summary"], ensure_ascii=False))


if __name__ == "__main__":
    build()
