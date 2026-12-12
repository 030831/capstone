"""
시각 검수 게이트의 검출기 단계(ComfyUI 모델을 /free 로 내린 뒤, count_check 실험 venv 에서 실행).

  venv\\Scripts\\python.exe -X utf8 vp_detect.py <입력.json> <출력.json>

입력: [{"key": ..., "path": ..., "phrases": ["person", "desk", "blood"]}, ...]
출력: {key: {"size": [W,H], "ocr": "...", "gd": {phrase: [{"box":[x0,y0,x1,y1], "score": s}, ...]},
            "border": {"mean": m, "std": s}, "person_box": [...]|null,
            "color_person": [...], "color_torso": [...], "clip_person": [...]|null, "clip_full": [...]|null}}

모델(모두 이미 hf_cache 에 있거나 공개 가중치)
  Florence-2 large (florence-community/Florence-2-large, MIT)          <OCR>
  Grounding DINO base (IDEA-Research/grounding-dino-base, apache-2.0)  문구별 박스(NMS IoU 0.5)
  CLIP ViT-B/32 (openai/clip-vit-base-patch32, MIT)                    인물 크롭 구조 임베딩(캐릭터 일관성 지표)
"""
import json
import os
import sys
import time
from pathlib import Path

CC_DIR = Path(r"C:\Users\kdhc6\Desktop\quest\capstone\claude\experiments\count_check")
os.environ.setdefault("HF_HOME", str(CC_DIR / "hf_cache"))

import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402

DEV = "cuda" if torch.cuda.is_available() else "cpu"
NMS_IOU = 0.5


def nms_boxes(boxes, scores):
    from torchvision.ops import nms
    if len(scores) == 0:
        return []
    boxes, scores = boxes.float().cpu(), scores.float().cpu()
    keep = nms(boxes, scores, NMS_IOU).tolist()
    return [{"box": [round(float(v), 1) for v in boxes[i]], "score": round(float(scores[i]), 4)} for i in keep]


class GDino:
    def __init__(self):
        from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor
        mid = "IDEA-Research/grounding-dino-base"
        self.proc = AutoProcessor.from_pretrained(mid)
        self.model = AutoModelForZeroShotObjectDetection.from_pretrained(mid).to(DEV).eval()

    def __call__(self, img, phrases):
        """여러 문구를 한 프롬프트에 넣어 경쟁시킨다(문구 1개만 넣으면 아무 물체나 그 문구로 높은 점수를 받음).
        박스마다 문구별 점수(그 문구 토큰들의 최댓값) 중 가장 높은 문구를 그 박스의 이름으로 정하고,
        문구별로 그 이름을 받은 박스만 NMS 해서 돌려준다."""
        text = " ".join(p.lower().strip() + "." for p in phrases)
        inputs = self.proc(images=img, text=text, return_tensors="pt").to(DEV)
        with torch.no_grad():
            out = self.model(**inputs)
        ids = inputs["input_ids"][0].tolist()
        tok = self.proc.tokenizer
        dot = tok.convert_tokens_to_ids(".")
        special = set(tok.all_special_ids)
        spans, cur = [], []
        for i, t in enumerate(ids):
            if t == dot or t in special:
                if cur:
                    spans.append(cur)
                    cur = []
            else:
                cur.append(i)
        if cur:
            spans.append(cur)
        spans = spans[:len(phrases)]
        probs = out.logits[0].sigmoid()[:, :len(ids)]
        per = torch.stack([probs[:, sp].max(-1).values for sp in spans], -1)       # (900, 문구 수)
        best, lab = per.max(-1)
        W, H = img.size
        cx, cy, w, h = out.pred_boxes[0].unbind(-1)
        boxes = torch.stack([(cx - w / 2) * W, (cy - h / 2) * H, (cx + w / 2) * W, (cy + h / 2) * H], -1)
        res = {}
        for k, p in enumerate(phrases[:len(spans)]):
            m = (lab == k) & (best >= 0.2)
            res[p] = nms_boxes(boxes[m], best[m])
        return res


class Florence:
    def __init__(self):
        from transformers import AutoProcessor, Florence2ForConditionalGeneration
        mid = "florence-community/Florence-2-large"
        self.dtype = torch.float16 if DEV == "cuda" else torch.float32
        self.proc = AutoProcessor.from_pretrained(mid)
        self.model = Florence2ForConditionalGeneration.from_pretrained(mid, dtype=self.dtype).to(DEV).eval()

    def ocr(self, img):
        task = "<OCR>"
        inputs = self.proc(text=task, images=img, return_tensors="pt").to(DEV, self.dtype)
        with torch.no_grad():
            gen = self.model.generate(**inputs, max_new_tokens=256, num_beams=3, do_sample=False)
        raw = self.proc.batch_decode(gen, skip_special_tokens=False)[0]
        parsed = self.proc.post_process_generation(raw, task=task, image_size=img.size)
        return str(parsed.get(task, "")).strip()


class Clip:
    def __init__(self):
        from transformers import CLIPModel, CLIPProcessor
        mid = "openai/clip-vit-base-patch32"
        self.proc = CLIPProcessor.from_pretrained(mid)
        self.model = CLIPModel.from_pretrained(mid).to(DEV).eval()

    def __call__(self, img):
        inputs = self.proc(images=img, return_tensors="pt").to(DEV)
        with torch.no_grad():
            f = self.model.get_image_features(**inputs)
        if not torch.is_tensor(f):
            f = getattr(f, "image_embeds", None) if getattr(f, "image_embeds", None) is not None else f.pooler_output
        f = f[0].float()
        f = f / f.norm()
        return [round(float(v), 5) for v in f.cpu()]


def color_hist(im_rgb):
    """채도 있는 칸만(흰 배경·검은 윤곽선 제외) H 18 × S 3 히스토그램, 합 1로 정규화."""
    hsv = np.array(im_rgb.convert("HSV")).reshape(-1, 3).astype(np.float32)
    m = (hsv[:, 1] > 50) & (hsv[:, 2] > 50)
    if m.sum() < 50:
        return [0.0] * 54
    h = np.minimum((hsv[m, 0] / 256 * 18).astype(int), 17)
    s = np.minimum(((hsv[m, 1] - 50) / 206 * 3).astype(int), 2)
    hist = np.bincount(h * 3 + s, minlength=54).astype(np.float64)
    hist /= hist.sum()
    return [round(float(v), 5) for v in hist]


def border_stats(im_rgb):
    a = np.array(im_rgb).min(axis=2).astype(np.float32)
    H, W = a.shape
    b = max(4, int(0.02 * min(H, W)))
    strip = np.concatenate([a[:b].ravel(), a[-b:].ravel(), a[:, :b].ravel(), a[:, -b:].ravel()])
    return {"mean": round(float(strip.mean()), 2), "std": round(float(strip.std()), 2)}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    out_path = Path(sys.argv[2])
    t0 = time.time()
    flo, gd, clip = Florence(), GDino(), Clip()
    print(f"모델 불러오기 {round(time.time() - t0, 1)}초, 장치 {DEV}", flush=True)
    res = {}
    for j in jobs:
        t1 = time.time()
        img = Image.open(j["path"]).convert("RGB")
        r = {"size": list(img.size), "ocr": flo.ocr(img), "gd": {}, "border": border_stats(img)}
        r["gd"] = gd(img, j["phrases"])
        persons = sorted(r["gd"].get("person", []), key=lambda b: -b["score"])
        pb = persons[0]["box"] if persons and persons[0]["score"] >= 0.35 else None
        r["person_box"] = pb
        r["clip_full"] = clip(img)
        if pb:
            x0, y0, x1, y1 = [int(round(v)) for v in pb]
            crop = img.crop((max(0, x0), max(0, y0), min(img.width, x1), min(img.height, y1)))
            hh, ww = crop.height, crop.width
            torso = crop.crop((int(0.2 * ww), int(0.28 * hh), int(0.8 * ww), int(0.58 * hh)))
            r["color_person"], r["color_torso"], r["clip_person"] = color_hist(crop), color_hist(torso), clip(crop)
        else:
            r["color_person"] = r["color_torso"] = r["clip_person"] = None
        r["det_s"] = round(time.time() - t1, 3)
        res[j["key"]] = r
    peak = torch.cuda.max_memory_allocated() // (1024 * 1024) if DEV == "cuda" else 0
    out_path.write_text(json.dumps({"results": res, "torch_peak_mib": int(peak), "total_s": round(time.time() - t0, 1)}, ensure_ascii=False), encoding="utf-8")
    print(f"검출 {len(jobs)}장 끝: {round(time.time() - t0, 1)}초, torch 최대 {peak} MiB", flush=True)


if __name__ == "__main__":
    main()
