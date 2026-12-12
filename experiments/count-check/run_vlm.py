"""
방법 V: VLM에게 묻기. ComfyUI의 TextGenerate 노드로 Qwen3-VL 8B(Qwen-Image 2.1의 텍스트 인코더 파일)에게
"이 그림에 ○○이 몇 개 있습니까? 숫자만 답하십시오"를 영어로 묻고, 답에서 숫자를 뽑는다.
verify_images.py와 같은 방식(sampling_mode 'off' = 같은 그림이면 항상 같은 답).

comfy_stage.py가 ComfyUI를 켠 뒤 run()을 부른다. 이미 물은 그림은 건너뛴다.
원자료: preds/vlm/<표본>/<변형>/<그림>.json (질문, 답 원문, 뽑은 개수, 걸린 시간)
"""
import json
import time

from common import OBJECTS, PRED_DIR, obj_of, parse_count, save_json, set1_images, set2_images
import comfy_util as C

METHOD = "vlm"
QUESTION = "How many {plural} are in this image? Count each one carefully. Answer with only a number."


def run(say, set_name):
    imgs = set1_images() if set_name == "set1" else set2_images()
    times = []
    n_new = 0
    for img_id, group, variant, path in imgs:
        out = PRED_DIR / METHOD / set_name / variant / f"{img_id}.json"
        if out.exists():
            continue
        obj = obj_of(set_name, group)
        q = QUESTION.format(plural=OBJECTS[obj]["plural"])
        t0 = time.time()
        try:
            name = C.upload(path, name=f"{set_name}_{variant}_{img_id}" + ("" if img_id.endswith(".png") else ".png"))
            ans = C.ask(name, q)
        except Exception as e:
            say(f"✗ VLM {set_name}/{variant}/{img_id}: {e}")
            continue
        sec = round(time.time() - t0, 2)
        times.append(sec)
        cnt = parse_count(ans)
        save_json(out, dict(image=img_id, group=group, variant=variant, object=obj, question=q, answer=ans, count=cnt, seconds=sec))
        n_new += 1
        say(f"VLM {set_name}/{variant}/{img_id}: {ans!r} → {cnt} ({sec}초)")
    return n_new, times


def collect(set_name):
    """원자료 JSON을 긴 형식 예측 행으로 모은다."""
    rows = []
    for p in sorted((PRED_DIR / METHOD / set_name).glob("*/*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        rows.append(dict(set=set_name, image=d["image"], group=d["group"], variant=d["variant"], method="vlm-qwen3vl8b",
                         setting="q1", count="" if d["count"] is None else d["count"]))
    return rows
