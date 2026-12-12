"""
표본 2 생성: 종류 8개 × 개수 2~9 × 시드 5개 = 320장을 ComfyUI(Qwen-Image 2.1, 새로 그리기 t2i)로 만든다.

화풍 문구(STYLE·OBJ·NOTXT 등)와 워크플로 설정(1024, 스텝 25, cfg 1, euler/simple)은 worksheets/gen_art_v5.py와 같다.
개수는 기존 프롬프트처럼 영어 수 단어로 'exactly five'처럼 적는다.
이미 만든 파일은 건너뛰므로 중간에 끊겨도 다시 실행하면 이어서 만든다.
순서는 시드 → 종류 → 개수 순이라, 중간에 멈춰도 앞쪽 시드는 모든 종류·개수가 고르게 채워진다.

단독 실행: venv가 아니라 comfy_stage.py가 부른다(ComfyUI 켜기·끄기를 거기서 한다).
결과: set2/images/<종류>_n<개수>_s<시드>.png, set2/gen_log.csv
"""
import csv
import json
import time

from common import HERE, OBJECTS, SET2_COUNTS, SET2_DIR, SET2_KINDS, SET2_SEEDS, set2_name
import comfy_util as C

# ------------------------------------------------------------------ gen_art_v5.py에서 그대로 가져온 문구
STYLE = ("Children's math textbook illustration, hand-drawn look with clean thin dark-brown outlines, flat warm pastel colors "
         "with simple soft cel shading, friendly and tidy, no gradients, no photorealism, no text, no letters, no numbers, "
         "no logos, no watermark.")
OBJ = "The subject is shown whole and centered on a plain pure white background, soft small contact shadow, nothing else in the frame."
BAG = "a clear transparent plastic bag tied closed at the top with a small knot"
BASKET = "a low shallow red plastic fruit basket (the kind used in Korean fruit shops), seen diagonally from above"
TANG = "tangerines (small orange mandarins, each with a tiny green leaf)"
ANG = "seen diagonally from slightly above, resting on a table"
NOTXT = "Plain, with no printing, no text, no letters, no numbers, no brand names, no logos anywhere, including on any packaging."

NUMW = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine"}

# 종류별 문장. {w}에 수 단어가 들어간다. ①②③⑧은 기존 A3·N1·R2·A4 문장을 개수만 바꿔 쓴 것이다.
TEMPLATES = {
    "bag": f"{BAG[0].upper() + BAG[1:]}, containing exactly {{w}} {TANG}, all {{w}} fully visible. {OBJ}",
    "pencil": ("A bundle of exactly {w} yellow pencils tied together with one red rubber band, standing upright side by side with the sharpened tips "
               f"pointing up, all {{w}} pencils clearly visible and separate. {NOTXT} {OBJ}"),
    "juice": ("A bundle of exactly {w} small juice carton packs with straws, standing in one row side by side, held together by one plain paper band, "
              f"each carton decorated with one simple fruit picture, all {{w}} clearly visible, {ANG}. {NOTXT} {OBJ}"),
    "cupnoodle": ("A bundle of exactly {w} instant cup noodle cups with closed lids, standing upright side by side in one row, tied together by one plain "
                  f"paper band, plain red and white pattern only, all {{w}} clearly visible, {ANG}. {NOTXT} {OBJ}"),
    "donut": ("One round plain white plate holding exactly {w} ring doughnuts with pink glaze and small colorful sprinkles, "
              f"all {{w}} doughnuts fully visible, {ANG}. {OBJ}"),
    "loose": (f"Exactly {{w}} {TANG} placed separately on a table, apart from each other with clear space between them, not touching, "
              f"no container, no plate, no bag, all {{w}} fully visible, seen diagonally from slightly above. {OBJ}"),
    "eggrow": ("Exactly {w} white eggs lying in one straight horizontal row side by side with small gaps between them, no carton, no container, "
               f"all {{w}} eggs fully visible, {ANG}. {NOTXT} {OBJ}"),
    "basket": f"{BASKET[0].upper() + BASKET[1:]}, holding exactly {{w}} {TANG} neatly placed, all {{w}} fully visible. {OBJ}",
}

LOG_FIELDS = ["file", "kind", "kind_ko", "object_en", "object_ko", "n_instructed", "seed", "prompt", "seconds"]


def prompt_for(kind, n):
    return STYLE + " " + TEMPLATES[kind].format(w=NUMW[n])


def jobs(n_seeds=5):
    out = []
    for seed in SET2_SEEDS[:n_seeds]:
        for kind in SET2_KINDS:
            for n in SET2_COUNTS:
                out.append((kind, n, seed))
    return out


def run(say, n_seeds=5, limit=None, max_sec_per_img=None):
    """ComfyUI가 켜진 상태에서 부른다. 이미 있는 그림은 건너뛴다."""
    img_dir = SET2_DIR / "images"
    img_dir.mkdir(parents=True, exist_ok=True)
    log_path = SET2_DIR / "gen_log.csv"
    logged = set()
    if log_path.exists():
        logged = {r["file"] for r in csv.DictReader(open(log_path, encoding="utf-8-sig"))}
    new = not log_path.exists()
    f = open(log_path, "a", encoding="utf-8-sig" if new else "utf-8", newline="")
    w = csv.DictWriter(f, fieldnames=LOG_FIELDS)
    if new:
        w.writeheader()
    base = json.loads((HERE / "workflow_t2i.json").read_text(encoding="utf-8"))
    done = 0
    times = []
    for kind, n, seed in jobs(n_seeds):
        name = set2_name(kind, n, seed)
        dest = img_dir / name
        obj = SET2_KINDS[kind][0]
        row = dict(file=name, kind=kind, kind_ko=SET2_KINDS[kind][1], object_en=OBJECTS[obj]["en"], object_ko=OBJECTS[obj]["ko"],
                   n_instructed=n, seed=seed, prompt=prompt_for(kind, n), seconds="")
        if dest.exists():
            if name not in logged:      # 그림은 저장됐는데 기록 전에 끊긴 경우
                w.writerow(row)
                f.flush()
            continue
        if limit is not None and done >= limit:
            break
        t0 = time.time()
        try:
            h = C.run_graph(C.t2i_graph(base, row["prompt"], seed, f"count_check/set2/{kind}_n{n}"))
            imgs = [im for o in h["outputs"].values() for im in o.get("images", [])]
            dest.write_bytes(C.download(imgs[0]))
        except Exception as e:
            say(f"✗ {name} 실패: {e}")
            continue
        sec = round(time.time() - t0, 1)
        times.append(sec)
        row["seconds"] = sec
        w.writerow(row)
        f.flush()
        done += 1
        say(f"✓ {name} {sec}초 (이번 실행 {done}장)")
    f.close()
    return done, times
