"""
방법 O·G·F·C: 그림 1장 + 세려는 물건 이름(영어) → 개수.
ComfyUI를 끈 뒤 실험용 가상환경(venv)에서 돌린다. 모델 캐시는 작업 폴더의 hf_cache/에 둔다.

  venv\\Scripts\\python.exe scripts\\run_detectors.py --method owlv2-base --set all
  venv\\Scripts\\python.exe scripts\\run_detectors.py --collect          (모든 원자료 JSON → 예측 CSV)

방법(--method)
  owlv2-base   google/owlv2-base-patch16-ensemble   점수 0.03 이상 박스 저장 → 임계값 0.05~0.60(0.05 간격)별 개수
  owlv2-large  google/owlv2-large-patch14-ensemble  위와 같음
  gdino-base   IDEA-Research/grounding-dino-base    박스 점수 0.05 이상 저장 → 박스 임계값 0.15~0.60 × 글자 임계값 0.20/0.25/0.30별 개수
  florence2-large  florence-community/Florence-2-large  <CAPTION_TO_PHRASE_GROUNDING> 과제의 박스 수(점수 없음, 설정 1개)
  cc           OpenCV 연결 요소: 흰 배경이 아닌 덩어리 수(밝기 기준 3개 × 최소 넓이 기준 여러 개)
검출 방법은 모두 겹친 박스를 NMS(IoU 0.5)로 정리한 뒤 센다.
원자료: preds/<방법>/<표본>/<변형>/<그림>.json (박스 좌표·점수 또는 덩어리 넓이)
"""
import argparse
import json
import os
import statistics
import sys
import time

from common import (OBJECTS, PRED_DIR, WORK, SmiSampler, logger, obj_of, save_json, set1_images, set2_images, smi_total,
                    update_stats, wait_gpu_free, write_preds)

os.environ.setdefault("HF_HOME", str(WORK / "hf_cache"))

MODEL_IDS = {
    "owlv2-base": "google/owlv2-base-patch16-ensemble",
    "owlv2-large": "google/owlv2-large-patch14-ensemble",
    "gdino-base": "IDEA-Research/grounding-dino-base",
    "florence2-large": "florence-community/Florence-2-large",
}
OWL_T = [round(0.05 * k, 2) for k in range(1, 13)]                 # 0.05 ~ 0.60
GD_BOX_T = [round(0.05 * k, 2) for k in range(3, 13)]              # 0.15 ~ 0.60
GD_TEXT_T = [0.2, 0.25, 0.3]
CC_T = [200, 230, 245]                                             # 이 밝기보다 어두운 칸을 '물체'로 본다(RGB 중 가장 작은 값 기준)
CC_AREA = [0.001, 0.0025, 0.005, 0.01, 0.02]                       # 그림 넓이 대비 최소 덩어리 넓이
CC_REL = [0.1, 0.25, 0.5]                                          # 가장 큰 덩어리 대비 최소 넓이
NMS_IOU = 0.5
# 미리 정해 둔 '기본 설정'(결과를 보기 전에 정함): transformers 문서 예시값과 무난한 값
DEFAULT_SETTING = {"owlv2-base": "t0.1", "owlv2-large": "t0.1", "gdino-base": "b0.4_t0.3", "florence2-large": "grounding",
                   "cc": "T230_a0.005", "vlm-qwen3vl8b": "q1"}


def load_rgb(path):
    from PIL import Image
    return Image.open(path).convert("RGB")


# ------------------------------------------------------------------ 모델별 추론 (원자료 dict를 돌려준다)
class Owl:
    def __init__(self, mid, dev):
        import torch
        from transformers import Owlv2ForObjectDetection, Owlv2Processor
        self.torch, self.dev = torch, dev
        self.proc = Owlv2Processor.from_pretrained(mid)
        self.model = Owlv2ForObjectDetection.from_pretrained(mid).to(dev).eval()

    def __call__(self, img, name):
        torch = self.torch
        inputs = self.proc(text=[[name]], images=img, return_tensors="pt").to(self.dev)
        with torch.no_grad():
            out = self.model(**inputs)
        s = max(img.size)        # OWLv2는 그림을 정사각형으로 채워 넣으므로 긴 변 기준으로 되돌린다
        r = self.proc.post_process_grounded_object_detection(outputs=out, threshold=0.03, target_sizes=torch.tensor([[s, s]]))[0]
        return boxes_with_nms(r["boxes"], r["scores"], torch)


class GDino:
    def __init__(self, mid, dev):
        import torch
        from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor
        self.torch, self.dev = torch, dev
        self.proc = AutoProcessor.from_pretrained(mid)
        self.model = AutoModelForZeroShotObjectDetection.from_pretrained(mid).to(dev).eval()

    def __call__(self, img, name):
        torch = self.torch
        text = name.lower().strip() + "."
        inputs = self.proc(images=img, text=text, return_tensors="pt").to(self.dev)
        with torch.no_grad():
            out = self.model(**inputs)
        ids = inputs["input_ids"][0].tolist()
        tok = self.proc.tokenizer
        special = set(tok.all_special_ids) | set(tok.convert_tokens_to_ids(["."]))
        phrase_pos = [i for i, t in enumerate(ids) if t not in special]
        probs = out.logits[0].sigmoid()[:, :len(ids)]                 # (900, 글자 토큰 수)
        score = probs.max(-1).values                                  # 박스 점수 = 모든 글자 토큰 중 최댓값(transformers 후처리와 같음)
        phrase = probs[:, phrase_pos].max(-1).values                  # 물건 이름 토큰의 최댓값(글자 임계값 비교에 씀)
        keep = score >= 0.05
        W, H = img.size
        cx, cy, w, h = out.pred_boxes[0][keep].unbind(-1)
        boxes = torch.stack([(cx - w / 2) * W, (cy - h / 2) * H, (cx + w / 2) * W, (cy + h / 2) * H], -1)
        d = boxes_with_nms(boxes, score[keep], torch)
        ph = phrase[keep].tolist()
        order = d.pop("_order")
        for b, k in zip(d["boxes"], order):
            b["phrase_score"] = round(ph[k], 4)
        d["text"] = text
        return d


class Florence:
    def __init__(self, mid, dev):
        import torch
        from transformers import AutoProcessor, Florence2ForConditionalGeneration
        self.torch, self.dev = torch, dev
        self.dtype = torch.float16 if dev == "cuda" else torch.float32
        self.proc = AutoProcessor.from_pretrained(mid)
        self.model = Florence2ForConditionalGeneration.from_pretrained(mid, dtype=self.dtype).to(dev).eval()

    def __call__(self, img, name):
        task = "<CAPTION_TO_PHRASE_GROUNDING>"
        inputs = self.proc(text=task + name, images=img, return_tensors="pt").to(self.dev, self.dtype)
        with self.torch.no_grad():
            gen = self.model.generate(**inputs, max_new_tokens=1024, num_beams=3, do_sample=False)
        raw = self.proc.batch_decode(gen, skip_special_tokens=False)[0]
        parsed = self.proc.post_process_generation(raw, task=task, image_size=img.size)[task]
        boxes = [dict(box=[round(float(v), 1) for v in b], label=l) for b, l in zip(parsed.get("bboxes", []), parsed.get("labels", []))]
        # 점수가 없으므로 같은 점수(1.0)로 NMS
        import torch
        if boxes:
            t = torch.tensor([b["box"] for b in boxes])
            from torchvision.ops import nms
            kept = set(nms(t, torch.ones(len(boxes)), NMS_IOU).tolist())
            for i, b in enumerate(boxes):
                b["kept"] = i in kept
        return dict(raw_text=raw, task=task, boxes=boxes)


def boxes_with_nms(boxes, scores, torch):
    from torchvision.ops import nms
    boxes, scores = boxes.float().cpu(), scores.float().cpu()
    order = torch.argsort(scores, descending=True)
    boxes, scores = boxes[order], scores[order]
    kept = set(nms(boxes, scores, NMS_IOU).tolist()) if len(scores) else set()
    out = [dict(box=[round(float(v), 1) for v in b], score=round(float(s), 4), kept=i in kept) for i, (b, s) in enumerate(zip(boxes, scores))]
    return dict(boxes=out, _order=order.tolist())


def run_cc(path):
    import cv2
    import numpy as np
    im = np.array(load_rgb(path))
    H, W = im.shape[:2]
    mn = im.min(axis=2)
    res = {}
    for T in CC_T:
        fg = (mn < T).astype(np.uint8)
        fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))      # 끊긴 윤곽선 1~2칸을 잇는다
        n, lab, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
        areas = sorted((int(a) for a in stats[1:, cv2.CC_STAT_AREA]), reverse=True)
        res[str(T)] = [round(a / (H * W), 6) for a in areas if a / (H * W) >= 0.0002]
    return dict(image_size=[W, H], area_fractions=res)


# ------------------------------------------------------------------ 개수 계산(원자료 → 설정별 개수)
def counts_from_raw(method, d):
    if method.startswith("owlv2"):
        sc = [b["score"] for b in d["boxes"] if b["kept"]]
        return {f"t{t}": sum(s > t for s in sc) for t in OWL_T}
    if method == "gdino-base":
        kb = [b for b in d["boxes"] if b["kept"]]
        return {f"b{bt}_t{tt}": sum(b["score"] > bt and b["phrase_score"] > tt for b in kb) for bt in GD_BOX_T for tt in GD_TEXT_T}
    if method == "florence2-large":
        return {"grounding": sum(b.get("kept", True) for b in d["boxes"])}
    if method == "cc":
        out = {}
        for T in CC_T:
            a = d["area_fractions"][str(T)]
            for m in CC_AREA:
                out[f"T{T}_a{m}"] = sum(x >= m for x in a)
            big = a[0] if a else 0
            for r in CC_REL:      # 아주 작은 부스러기는 빼고(0.1% 미만), 가장 큰 덩어리 대비 r 이상인 것
                out[f"T{T}_r{r}"] = sum(x >= r * big and x >= 0.001 for x in a)
        return out
    raise ValueError(method)


def collect():
    """모든 방법의 원자료 JSON을 모아 preds/set1_predictions.csv, preds/set2_predictions.csv(긴 형식)와 set2 넓은 형식을 만든다."""
    import run_vlm
    for set_name in ("set1", "set2"):
        rows = run_vlm.collect(set_name)
        for method in list(MODEL_IDS) + ["cc"]:
            for p in sorted((PRED_DIR / method / set_name).glob("*/*.json")):
                d = json.loads(p.read_text(encoding="utf-8"))
                for setting, c in counts_from_raw(method, d).items():
                    rows.append(dict(set=set_name, image=d["image"], group=d["group"], variant=d["variant"], method=method,
                                     setting=setting, count=c))
        write_preds(PRED_DIR / f"{set_name}_predictions.csv", rows)
        print(f"{set_name}: {len(rows)}줄 → {PRED_DIR / f'{set_name}_predictions.csv'}")
        if set_name == "set2":
            write_wide(rows, PRED_DIR / "set2_predictions_wide.csv")


def write_wide(rows, path):
    import csv
    cols, table = [], {}
    for r in rows:
        c = f"{r['method']}@{r['setting']}"
        if c not in cols:
            cols.append(c)
        table.setdefault(r["image"], {})[c] = r["count"]
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["image"] + cols)
        for img in sorted(table):
            w.writerow([img] + [table[img].get(c, "") for c in cols])


# ------------------------------------------------------------------ 실행
def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--method", choices=list(MODEL_IDS) + ["cc"])
    ap.add_argument("--set", default="all", choices=["set1", "set2", "all"])
    ap.add_argument("--device", default="cuda")
    ap.add_argument("--limit", type=int, default=None, help="시험용: 그림 N장만")
    ap.add_argument("--collect", action="store_true")
    a = ap.parse_args()
    if a.collect:
        collect()
        return
    say = logger(f"detect_{a.method}")
    jobs = []
    for set_name in (["set1", "set2"] if a.set == "all" else [a.set]):
        imgs = set1_images() if set_name == "set1" else set2_images()
        for img_id, group, variant, path in imgs:
            out = PRED_DIR / a.method / set_name / variant / f"{img_id}.json"
            if not out.exists():
                jobs.append((set_name, img_id, group, variant, path, out))
    if a.limit:
        jobs = jobs[:a.limit]
    say(f"{a.method}: 할 그림 {len(jobs)}장 (장치 {a.device})")
    if not jobs:
        return
    if a.method == "cc":
        times = []
        for set_name, img_id, group, variant, path, out in jobs:
            t0 = time.time()
            d = run_cc(path)
            times.append(time.time() - t0)
            obj = obj_of(set_name, group)
            save_json(out, dict(image=img_id, group=group, variant=variant, object=obj, method="cc", seconds=round(times[-1], 3), **d))
        update_stats("cc", dict(device="cpu", n=len(times), mean_s=round(statistics.mean(times), 3), gpu_mib=0))
        say(f"cc 끝: {len(times)}장, 장당 평균 {statistics.mean(times):.3f}초")
        return

    import torch
    if a.device == "cuda":
        wait_gpu_free(say, f"{a.method} 시작 전")
        torch.cuda.reset_peak_memory_stats()
    base = smi_total()[0]
    mid = MODEL_IDS[a.method]
    t_load = time.time()
    cls = Owl if a.method.startswith("owlv2") else GDino if a.method == "gdino-base" else Florence
    with SmiSampler() as s:
        model = cls(mid, a.device)
        t_load = round(time.time() - t_load, 1)
        say(f"모델 불러옴: {mid} ({t_load}초)")
        times = []
        for set_name, img_id, group, variant, path, out in jobs:
            obj = obj_of(set_name, group)
            name = OBJECTS[obj]["en"]
            img = load_rgb(path)
            t0 = time.time()
            try:
                d = model(img, name)
                if a.device == "cuda":
                    torch.cuda.synchronize()
            except Exception as e:
                say(f"✗ {set_name}/{variant}/{img_id}: {type(e).__name__}: {e}")
                continue
            sec = time.time() - t0
            times.append(sec)
            d.pop("_order", None)
            save_json(out, dict(image=img_id, group=group, variant=variant, object=obj, query=name, model=mid,
                                seconds=round(sec, 3), **d))
            c = counts_from_raw(a.method, d)
            say(f"{set_name}/{variant}/{img_id} [{name}] {round(sec, 2)}초 기본설정 개수={c.get(DEFAULT_SETTING[a.method])}")
    st = dict(model_id=mid, device=a.device, load_s=t_load, n_images_this_run=len(times),
              time_per_image_mean_s=round(statistics.mean(times), 3) if times else None,
              time_per_image_median_s=round(statistics.median(times), 3) if times else None,
              smi_total_before_mib=base, smi_total_max_mib=s.max)
    if a.device == "cuda":
        st.update(torch_max_allocated_mib=round(torch.cuda.max_memory_allocated() / 2**20),
                  torch_max_reserved_mib=round(torch.cuda.max_memory_reserved() / 2**20))
    update_stats(a.method, st)
    say(f"{a.method} 끝: {st}")


if __name__ == "__main__":
    main()
