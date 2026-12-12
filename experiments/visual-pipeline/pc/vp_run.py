"""
늘봄 시각 카드 파이프라인(집 PC, ComfyUI + Qwen-Image 2.1 + 검출기). 모든 단계는 이어 하기가 된다(이미 만든 시도는 건너뜀).

  venv\\Scripts\\python.exe -X utf8 vp_run.py --stage anchor          앵커 후보 8장 생성·필터 → 상위 4장 × 편집 프로브 3종 → 상위 2장 시트
  venv\\Scripts\\python.exe -X utf8 vp_run.py --stage tier1,ablation  (anchor.lock.json 필요) Tier-1 상황·시범 삽화·그림 보기 카드 + 3-Arm 어블레이션
  venv\\Scripts\\python.exe -X utf8 vp_run.py --stage tier2           (M2) 나머지 24개 근거 상황·시범 삽화 + Tier-2 그림 보기 카드 37종

GPU 규칙
- 시작 전 Ollama 가 떠 있거나(GPU 공유 금지) GPU 사용량이 3,000 MiB 를 넘으면 시작하지 않는다.
- ComfyUI 는 이 스크립트가 켜고, 켠 PID 로만 끈다(taskkill /PID <pid> /T /F). 이미 켜져 있으면 쓰지 않고 멈춘다.
- 검출기는 ComfyUI /free 로 모델을 내린 뒤 별도 프로세스로 돌리고, 끝나면 그 프로세스가 끝나며 메모리를 돌려준다.

게이트(VisualGate)
  1) Florence-2 <OCR>: '119' 를 뺀 뒤 글자·숫자가 하나라도 있으면 불합격
  2) Grounding DINO: 카드 = 목표 물체 검출(>=0.30) + person 미검출(<0.40) / 삽화 = person 검출(>=0.35). 공통: blood < 0.50
  3) Qwen3-VL 8B(ComfyUI TextGenerate, sampling_mode off) 블라인드 3지선다: 생성 프롬프트를 숨기고 보기 순서는 고정 셔플
  불합격이면 시드를 hash(id, attempt) 로 바꿔 첫 생성 포함 최대 4번(첫 생성 + 시드 호핑 3회)
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = HERE.parent                                  # ...\experiments\visual_pipeline
OUT, STATE, LOGS, DET = WORK / "out", WORK / "state", WORK / "logs", WORK / "det"
SPEC = json.loads((HERE / "jobs_spec.json").read_text(encoding="utf-8"))
WF = WORK / "workflows"
SERVER = "http://127.0.0.1:8188"
COMFY_DIR = Path(r"C:\ComfyUI_windows_portable")
COMFY_PY = COMFY_DIR / "python_embeded" / "python.exe"
CLIP_NAME = "qwen3vl_8b_int8_convrot.safetensors"
MAX_ATTEMPTS = 4

for d in (OUT, STATE, LOGS, DET):
    d.mkdir(parents=True, exist_ok=True)


def say(msg):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with open(LOGS / "vp_run.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


def seed_of(key, attempt):
    return int(hashlib.sha256(f"{key}|{attempt}".encode()).hexdigest()[:8], 16)


def smi():
    r = subprocess.run(["nvidia-smi", "--query-gpu=utilization.gpu,memory.used,memory.free", "--format=csv,noheader,nounits"],
                       capture_output=True, text=True)
    u, used, free = [int(x.strip()) for x in r.stdout.strip().split(",")]
    return u, used, free


def ollama_running():
    r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq ollama.exe", "/NH"], capture_output=True, text=True, errors="replace")
    if "ollama.exe" in r.stdout.lower():
        return True
    try:
        urllib.request.urlopen("http://127.0.0.1:11434/api/version", timeout=2)
        return True
    except Exception:
        return False


# ------------------------------------------------------------------ ComfyUI
def req(method, path, data=None, headers=None, timeout=600):
    r = urllib.request.Request(SERVER + path, data=data, method=method, headers=headers or {})
    with urllib.request.urlopen(r, timeout=timeout) as f:
        return f.read()


def comfy_up():
    try:
        urllib.request.urlopen(SERVER + "/system_stats", timeout=3)
        return True
    except Exception:
        return False


class Comfy:
    def __init__(self):
        self.p = None

    def start(self):
        if comfy_up():
            raise SystemExit("ComfyUI 가 이미 켜져 있음(다른 세션일 수 있음) → 건드리지 않고 멈춤")
        if ollama_running():
            raise SystemExit("Ollama 가 실행 중 → GPU 직렬화 규칙에 따라 시작하지 않음")
        u, used, free = smi()
        if used > 3000:
            raise SystemExit(f"GPU 사용 {used} MiB > 3000 → 시작하지 않음")
        out = open(LOGS / "comfy_server.log", "a", encoding="utf-8")
        self.p = subprocess.Popen([str(COMFY_PY), "-s", r"ComfyUI\main.py", "--windows-standalone-build", "--disable-auto-launch"],
                                  cwd=str(COMFY_DIR), stdout=out, stderr=subprocess.STDOUT,
                                  creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        (STATE / "comfy_pid.txt").write_text(str(self.p.pid), encoding="utf-8")
        for _ in range(200):
            if comfy_up():
                say(f"ComfyUI 켜짐 (내가 켬, PID {self.p.pid}), 시작 전 GPU 사용 {used} MiB")
                return
            if self.p.poll() is not None:
                raise RuntimeError("ComfyUI 프로세스가 끝남 → logs/comfy_server.log 확인")
            time.sleep(3)
        raise RuntimeError("ComfyUI 가 켜지지 않음")

    def free(self):
        try:
            req("POST", "/free", json.dumps({"unload_models": True, "free_memory": True}).encode(), {"Content-Type": "application/json"}, timeout=60)
            time.sleep(4)
        except Exception as e:
            say(f"/free 실패: {e}")
        say(f"/free 후 GPU 사용/여유 {smi()[1]}/{smi()[2]} MiB")

    def stop(self):
        if not self.p:
            return
        self.free()
        subprocess.run(["taskkill", "/PID", str(self.p.pid), "/T", "/F"], capture_output=True)
        for _ in range(30):
            if not comfy_up():
                break
            time.sleep(1)
        time.sleep(4)
        u, used, free = smi()
        say(f"ComfyUI(PID {self.p.pid}) 종료: 포트 8188 {'열려 있음(확인 필요)' if comfy_up() else '닫힘'}, GPU 사용 {used} MiB, 여유 {free} MiB, 사용률 {u}%")
        (STATE / "comfy_pid.txt").unlink(missing_ok=True)


def upload(path, name, subfolder="visual_pipeline"):
    b = "----vp" + uuid.uuid4().hex
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n"
            f"--{b}\r\nContent-Disposition: form-data; name=\"subfolder\"\r\n\r\n{subfolder}\r\n"
            f"--{b}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{name}\"\r\n"
            f"Content-Type: image/png\r\n\r\n").encode() + Path(path).read_bytes() + f"\r\n--{b}--\r\n".encode()
    res = json.loads(req("POST", "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={b}"}))
    return (res["subfolder"] + "/" if res.get("subfolder") else "") + res["name"]


def run_graph(g, timeout=1800):
    body = json.dumps({"prompt": g, "client_id": "visual_pipeline"}).encode()
    try:
        res = json.loads(req("POST", "/prompt", body, {"Content-Type": "application/json"}))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"ComfyUI 거부 (HTTP {e.code}): {e.read().decode('utf-8', 'replace')[:1500]}")
    pid = res["prompt_id"]
    t0 = time.time()
    while time.time() - t0 < timeout:
        h = json.loads(req("GET", f"/history/{pid}", timeout=30))
        if pid in h:
            h = h[pid]
            if h["status"].get("status_str") == "error":
                raise RuntimeError(json.dumps(h["status"].get("messages"), ensure_ascii=False)[:1500])
            return h
        time.sleep(0.3)
    raise TimeoutError(pid)


def load_wf(name):
    return json.loads((WF / name).read_text(encoding="utf-8"))


WF_T2I, WF_EDIT = load_wf("qwen21_t2i.json"), load_wf("qwen21_edit.json")


def generate(job, seed, dst):
    g = json.loads(json.dumps(WF_EDIT if job["mode"] == "edit" else WF_T2I))
    g["5"]["inputs"]["prompt"] = job["prompt"]
    g["5"]["inputs"]["resolution"] = 1024
    g["7"]["inputs"].update(seed=seed, steps=25, cfg=1.0)
    g["9"]["inputs"]["filename_prefix"] = "visual_pipeline/" + job["id"]
    if job["mode"] == "edit":
        g["10"]["inputs"]["image"] = job["ref_name"]
    else:
        g["6"]["inputs"]["width"] = g["6"]["inputs"]["height"] = 1024
    t0 = time.time()
    h = run_graph(g)
    img = next(i for o in h["outputs"].values() for i in o.get("images", []))
    q = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")})
    dst.write_bytes(req("GET", f"/view?{q}", timeout=120))
    return round(time.time() - t0, 2)


def vlm_question(v):
    return ("Look at this picture carefully. Which option best describes what the picture shows?\n"
            + "\n".join(f"{'ABC'[i]}) {o}" for i, o in enumerate(v["options"]))
            + "\nAnswer with only one letter: A, B, or C.")


def ask_vlm(path, v):
    name = upload(path, path.name, "visual_pipeline/q")
    g = {"c": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP_NAME, "type": "qwen_image", "device": "default"}},
         "i": {"class_type": "LoadImage", "inputs": {"image": name}},
         "t": {"class_type": "TextGenerate", "inputs": {"clip": ["c", 0], "prompt": vlm_question(v), "max_length": 8,
                                                       "sampling_mode": "off", "image": ["i", 0]}},
         "o": {"class_type": "PreviewAny", "inputs": {"source": ["t", 0]}}}
    t0 = time.time()
    h = run_graph(g, timeout=600)
    raw = " ".join(h["outputs"]["o"]["text"]).strip()
    m = re.search(r"\b([ABC])\b", raw.upper()) or re.search(r"([ABC])", raw.upper())
    return raw, (m.group(1) if m else None), round(time.time() - t0, 2)


# ------------------------------------------------------------------ 검출기(별도 프로세스)
def detect(items, tag):
    if not items:
        return {}
    inp = DET / f"in_{tag}.json"
    outp = DET / f"out_{tag}.json"
    inp.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
    r = subprocess.run([sys.executable, "-X", "utf8", str(HERE / "vp_detect.py"), str(inp), str(outp)], capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    say(f"검출기({tag}): {r.stdout.strip()[-300:]}")
    if r.returncode != 0:
        raise RuntimeError(f"검출기 실패: {r.stderr[-2000:]}")
    d = json.loads(outp.read_text(encoding="utf-8"))
    return d["results"]


def top(d, phrase):
    bs = d["gd"].get(phrase, [])
    return max([b["score"] for b in bs], default=0.0)


OCR_KEEP = re.compile(r"[A-Za-z0-9가-힣]")


def ocr_clean(text):
    t = re.sub(r"</?s>|<pad>", "", text or "").replace("119", "")
    return "".join(OCR_KEEP.findall(t))


def cos(a, b):
    if not a or not b:
        return None
    import math
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    if na == 0 or nb == 0:
        return None
    return round(sum(x * y for x, y in zip(a, b)) / (na * nb), 4)


def ocr_ok_v2(chars, vlm_text_yes):
    """OCR 게이트 v2: Florence 가 글자를 잡았더라도, Qwen3-VL 이 '글자 없음'이라 하고 글자(영문·한글)가 2자 이상 이어지지 않으면 통과."""
    if chars == "":
        return True
    return vlm_text_yes is False and not re.search(r"[A-Za-z가-힣]{2,}", chars)


def gate(job, d, letter, vlm_text_yes=None):
    g = {"ocr_chars": ocr_clean(d["ocr"]), "person": round(top(d, "person"), 3), "blood": round(top(d, "blood"), 3)}
    g["ocr_ok_v1"] = g["ocr_chars"] == ""
    g["ocr_ok"] = g["ocr_ok_v1"] if vlm_text_yes is None else ocr_ok_v2(g["ocr_chars"], vlm_text_yes)
    g["harm_ok"] = g["blood"] < 0.50
    if job["kind"] == "card":
        g["target"] = round(top(d, job["gd"]), 3)
        g["target_ok"] = g["target"] >= 0.30
        g["person_ok"] = g["person"] < 0.40
    else:
        g["target_ok"] = True
        g["person_ok"] = g["person"] >= 0.35
    g["vlm_letter"], g["vlm_correct"] = letter, job["vlm"]["correct"]
    g["vlm_ok"] = letter == job["vlm"]["correct"]
    g["pass"] = all(g[k] for k in ("ocr_ok", "harm_ok", "target_ok", "person_ok", "vlm_ok"))
    return g


# ------------------------------------------------------------------ 상태
def load_state(name):
    p = STATE / f"{name}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def save_state(name, st):
    p = STATE / f"{name}.json"
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(st, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(p)


def phrases_for(job):
    # 경쟁 문구: 목표 외에 배경 박스를 흡수할 일반 문구를 함께 넣는다
    if job["kind"] == "card":
        return ["person", "blood", job["gd"], "animal"]
    return ["person", "blood", "animal", "furniture"]


# ------------------------------------------------------------------ 단계: 앵커
def stage_anchor(comfy):
    st = load_state("anchor")
    cands = SPEC["anchorCandidates"]
    st.setdefault("candidates", {})
    st.setdefault("reseed", 0)
    while True:
        rs = st["reseed"]
        new = []
        for c in cands:
            cid = c["id"] if rs == 0 else f"{c['id']}_r{rs}"
            if cid in st["candidates"]:
                continue
            dst = OUT / "anchor" / f"{cid}.png"
            dst.parent.mkdir(parents=True, exist_ok=True)
            seed = seed_of(cid, 0)
            sec = generate({"id": cid, "mode": "t2i", "prompt": c["prompt"]}, seed, dst)
            st["candidates"][cid] = {"id": cid, "outfit": c["outfit"], "seed": seed, "file": str(dst.relative_to(WORK)), "gen_s": sec, "reseed": rs}
            new.append(cid)
            save_state("anchor", st)
            say(f"앵커 후보 {cid} 생성 {sec}초")
        if new:
            comfy.free()
            res = detect([{"key": k, "path": str(WORK / st["candidates"][k]["file"]), "phrases": ["person", "blood", "animal", "furniture"]} for k in new], f"anchor_r{rs}")
            for k, d in res.items():
                c = st["candidates"][k]
                persons = [b for b in d["gd"]["person"] if b["score"] >= 0.40]
                W, H = d["size"]
                f = {"ocr_chars": ocr_clean(d["ocr"]), "n_person": len(persons), "border": d["border"]}
                f["ocr_ok"] = f["ocr_chars"] == ""
                f["one_person"] = len(persons) == 1
                if persons:
                    x0, y0, x1, y1 = max(persons, key=lambda b: b["score"])["box"]
                    f["height_ratio"] = round((y1 - y0) / H, 3)
                    f["margins"] = [round(x0 / W, 3), round(y0 / H, 3), round((W - x1) / W, 3), round((H - y1) / H, 3)]
                    f["height_ok"] = 0.65 <= f["height_ratio"] <= 0.92
                    f["margin_ok"] = min(f["margins"]) >= 0.04
                else:
                    f["height_ok"] = f["margin_ok"] = False
                f["border_ok"] = d["border"]["mean"] >= 235 and d["border"]["std"] <= 12
                f["pass"] = all(f[x] for x in ("ocr_ok", "one_person", "height_ok", "margin_ok", "border_ok"))
                f["n_ok"] = sum(f[x] for x in ("ocr_ok", "one_person", "height_ok", "margin_ok", "border_ok"))
                c["filter"] = f
                c["det"] = {kk: d[kk] for kk in ("color_person", "color_torso", "clip_person", "person_box")}
                c["det_s"] = d["det_s"]
            save_state("anchor", st)
        passed = [k for k, c in st["candidates"].items() if c.get("filter", {}).get("pass")]
        say(f"앵커 1단계 통과 {len(passed)}/{len(st['candidates'])}: {passed}")
        if passed or st["reseed"] >= 2:
            break
        st["reseed"] += 1
        save_state("anchor", st)
        say(f"전원 탈락 → 시드 변경 {st['reseed']}회차")

    def rank_key(k):
        c = st["candidates"][k]
        f = c["filter"]
        return (f["pass"], f["n_ok"], -abs(f.get("height_ratio", 0) - 0.80))
    order = sorted(st["candidates"], key=rank_key, reverse=True)
    top4 = order[:4]
    st["top4"] = top4
    save_state("anchor", st)
    say(f"프로브 대상 상위 4장: {top4}")

    # 2단계: 편집 견고성 프로브
    st.setdefault("probes", {})
    new = []
    for k in top4:
        c = st["candidates"][k]
        ref_name = upload(WORK / c["file"], f"{k}.png")
        outfit_words = SPEC["outfits"][c["outfit"]]
        for pid, ptxt in SPEC["probes"].items():
            jid = f"{k}__{pid}"
            if jid in st["probes"]:
                continue
            prompt = (f"{SPEC['style']} Keep exactly the same child character as <image1>: the same face, same hairstyle, same body proportions, "
                      f"same line style and colors, wearing {outfit_words}. Show this one child as the main character. {ptxt}{SPEC['editSuffix']}")
            dst = OUT / "anchor_probe" / f"{jid}.png"
            dst.parent.mkdir(parents=True, exist_ok=True)
            seed = seed_of(jid, 0)
            sec = generate({"id": jid, "mode": "edit", "prompt": prompt, "ref_name": ref_name}, seed, dst)
            st["probes"][jid] = {"anchor": k, "probe": pid, "seed": seed, "file": str(dst.relative_to(WORK)), "gen_s": sec, "prompt": prompt}
            new.append(jid)
            save_state("anchor", st)
            say(f"프로브 {jid} {sec}초")
    if new:
        comfy.free()
        res = detect([{"key": k, "path": str(WORK / st["probes"][k]["file"]), "phrases": ["person", "blood", "animal", "furniture"]} for k in new], "probe")
        for k, d in res.items():
            p = st["probes"][k]
            a = st["candidates"][p["anchor"]]["det"]
            g = {"ocr_chars": ocr_clean(d["ocr"]), "person": round(top(d, "person"), 3),
                 "color_torso_cos": cos(a["color_torso"], d["color_torso"]), "color_person_cos": cos(a["color_person"], d["color_person"]),
                 "clip_person_cos": cos(a["clip_person"], d["clip_person"])}
            g["ocr_ok"] = g["ocr_chars"] == ""
            g["person_ok"] = g["person"] >= 0.35
            g["color_ok"] = (g["color_torso_cos"] or 0) >= 0.70
            g["pass"] = g["ocr_ok"] and g["person_ok"] and g["color_ok"]
            p["gate"] = g
        save_state("anchor", st)
    scores = {}
    for k in top4:
        ps = [p for p in st["probes"].values() if p["anchor"] == k]
        rate = sum(p["gate"]["pass"] for p in ps) / len(ps)
        mc = sum((p["gate"]["color_torso_cos"] or 0) for p in ps) / len(ps)
        mclip = sum((p["gate"]["clip_person_cos"] or 0) for p in ps) / len(ps)
        scores[k] = {"probe_pass_rate": round(rate, 3), "mean_color_torso_cos": round(mc, 4), "mean_clip_person_cos": round(mclip, 4),
                     "score": round(rate + 0.5 * mc + 0.5 * mclip, 4)}
    st["probe_scores"] = scores
    st["top2"] = sorted(scores, key=lambda k: scores[k]["score"], reverse=True)[:2]
    save_state("anchor", st)
    say(f"프로브 점수: {json.dumps(scores, ensure_ascii=False)}")
    say(f"fable-worker 판정용 상위 2장: {st['top2']}")
    make_anchor_sheets(st)


def make_anchor_sheets(st):
    from PIL import Image, ImageDraw
    sd = WORK / "sheets"
    sd.mkdir(exist_ok=True)
    for k in st["top4"]:
        row = [WORK / st["candidates"][k]["file"]] + [WORK / st["probes"][f"{k}__{p}"]["file"] for p in SPEC["probes"]]
        cell = 512
        sheet = Image.new("RGB", (cell * 4, cell + 40), "white")
        dr = ImageDraw.Draw(sheet)
        for i, p in enumerate(row):
            im = Image.open(p).convert("RGB")
            im.thumbnail((cell, cell))
            sheet.paste(im, (i * cell, 40))
            dr.text((i * cell + 8, 12), ["ORIGINAL", "P1 crouch under table", "P2 hallway", "P3 ask adult"][i], fill="black")
        sheet.save(sd / f"anchor_sheet_{k}.png")
    say("앵커 시트 저장: sheets/anchor_sheet_*.png")


# ------------------------------------------------------------------ 단계: Tier-1 + 어블레이션
def lock():
    p = STATE / "anchor.lock.json"
    if not p.exists():
        raise SystemExit("anchor.lock.json 없음 → 앵커 확정 먼저")
    L = json.loads(p.read_text(encoding="utf-8"))
    f = WORK / L["file"]
    h = hashlib.sha256(f.read_bytes()).hexdigest()
    if h != L["sha256"]:
        raise SystemExit(f"앵커 해시 불일치: {h} != {L['sha256']}")
    return L


def child_desc(outfit_words):
    return f"{SPEC['childBase']}, wearing {outfit_words}, {SPEC['noAcc']}"


def build_jobs(L, stages):
    jobs = {}
    base_outfit = SPEC["outfits"][L["outfit"]]
    if "tier1" in stages:
        for fid, t in SPEC["tier1"].items():
            ow = t["outfit"] or base_outfit
            pre = SPEC["editPrefixTpl"].format(outfit=ow, color=L["outfit"])
            for kind in ("scene", "model"):
                jid = f"{kind}_{fid}"
                face = SPEC["sceneFace"] if kind == "scene" else SPEC["modelFace"]
                jobs[jid] = {"id": jid, "group": "tier1", "kind": kind, "fact": fid, "mode": "edit", "max": MAX_ATTEMPTS,
                             "prompt": pre + t[kind] + face + SPEC["editSuffix"], "vlm": t[f"{kind}Vlm"]}
        for cid, c in SPEC["cards"].items():
            jobs[cid] = {"id": cid, "group": "tier1", "kind": "card", "mode": "t2i", "max": MAX_ATTEMPTS, "prompt": c["prompt"],
                         "gd": c["gd"], "vlm": c["vlm"]}
    if "tier1v2" in stages:
        for fid, t in SPEC["tier1"].items():
            ow = t["outfitV2"] or base_outfit
            pre = SPEC["editPrefixTpl"].format(outfit=ow, color=L["outfit"])
            change = SPEC["outfitChangeV2"].format(outfit=ow) if t["outfitV2"] else ""
            pal = SPEC["palleteV2"].format(color=L["outfit"])
            for kind in ("scene", "model"):
                jid = f"{kind}_{fid}"
                face = (SPEC["sceneFace"] + SPEC["scenePoseV2"]) if kind == "scene" else SPEC["modelFace"]
                jobs[jid] = {"id": jid, "group": "tier1v2", "kind": kind, "fact": fid, "mode": "edit", "max": MAX_ATTEMPTS,
                             "prompt": pre + change + t[kind + "V2"] + face + pal + SPEC["editSuffix"], "vlm": t[f"{kind}Vlm"]}
    if "tier2" in stages:
        # M2: 나머지 24개 근거. 처음부터 v2 규칙(의상 교체·자세·배경색) 적용. 같은 원본 앵커 1장만 <image1> 로 참조.
        for fid, t in SPEC["tier2"].items():
            ow = t["outfit"] or base_outfit
            pre = SPEC["editPrefixTpl"].format(outfit=ow, color=L["outfit"])
            change = SPEC["outfitChangeV2"].format(outfit=ow) if t["outfit"] else ""
            pal = SPEC["palleteV2"].format(color=L["outfit"])
            for kind in ("scene", "model"):
                jid = f"{kind}_{fid}"
                face = (SPEC["sceneFace"] + SPEC["scenePoseV2"]) if kind == "scene" else SPEC["modelFace"]
                jobs[jid] = {"id": jid, "group": "tier2", "kind": kind, "fact": fid, "mode": "edit", "max": MAX_ATTEMPTS,
                             "prompt": pre + change + t[kind] + face + pal + SPEC["editSuffix"], "vlm": t[f"{kind}Vlm"]}
        for cid, c in SPEC["cardsTier2"].items():
            jobs[cid] = {"id": cid, "group": "tier2", "kind": "card", "mode": "t2i", "max": MAX_ATTEMPTS, "prompt": c["prompt"],
                         "gd": c["gd"], "vlm": c["vlm"]}
    if "tier2v2" in stages:
        # M2: 1차에서 4번 모두 불합격한 3장만 프롬프트를 고쳐 다시(시드는 v2 전용 키로 새로 뽑음)
        for jid, v in SPEC["tier2V2"].items():
            if v["kind"] == "card":
                jobs[jid] = {"id": jid, "group": "tier2v2", "kind": "card", "mode": "t2i", "max": MAX_ATTEMPTS, "prompt": v["prompt"],
                             "gd": v["gd"], "vlm": v["vlm"], "seed_key": jid + "|v2", "reason": v.get("reason")}
            else:
                t = SPEC["tier2"][v["fact"]]
                ow = t["outfit"] or base_outfit
                pre = SPEC["editPrefixTpl"].format(outfit=ow, color=L["outfit"])
                change = SPEC["outfitChangeV2"].format(outfit=ow) if t["outfit"] else ""
                pal = (SPEC["palleteOutdoor"] if v.get("outdoor") else SPEC["palleteV2"]).format(color=L["outfit"])
                face = (SPEC["sceneFace"] + SPEC["scenePoseV2"]) if v["kind"] == "scene" else SPEC["modelFace"]
                jobs[jid] = {"id": jid, "group": "tier2v2", "kind": v["kind"], "fact": v["fact"], "mode": "edit", "max": MAX_ATTEMPTS,
                             "prompt": pre + change + v["text"] + face + pal + SPEC["editSuffix"], "vlm": v["vlm"], "seed_key": jid + "|v2",
                             "reason": v.get("reason")}
    if "ablation" in stages:
        for fid in SPEC["ablationFacts"]:
            t = SPEC["tier1"][fid]
            ow = t["outfit"] or base_outfit
            seed_key = f"scene_{fid}"          # 세 Arm 모두 같은 시드(첫 시도)
            jobs[f"armA_{fid}"] = {"id": f"armA_{fid}", "group": "ablation", "arm": "A", "kind": "scene", "fact": fid, "mode": "t2i", "max": 1,
                                   "seed_key": seed_key, "prompt": "Children's illustration. " + t["naive"], "vlm": t["sceneVlm"]}
            jobs[f"armB_{fid}"] = {"id": f"armB_{fid}", "group": "ablation", "arm": "B", "kind": "scene", "fact": fid, "mode": "t2i", "max": 1,
                                   "seed_key": seed_key,
                                   "prompt": f"{SPEC['style']} The main character is {child_desc(ow)}. {t['scene']}{SPEC['sceneFace']}{SPEC['editSuffix']}",
                                   "vlm": t["sceneVlm"]}
    return jobs


def stage_cards(comfy, stages, sname="cards"):
    L = lock()
    ref_name = upload(WORK / L["file"], "anchor_locked.png")
    jobs = build_jobs(L, stages)
    st = load_state(sname)
    st.setdefault("jobs", {})
    for jid, j in jobs.items():
        st["jobs"].setdefault(jid, {"spec": j, "attempts": [], "status": "pending"})
        st["jobs"][jid]["spec"] = j
    save_state(sname, st)
    for rnd in range(MAX_ATTEMPTS):
        todo = [jid for jid, r in st["jobs"].items() if jid in jobs and r["status"] == "pending" and len(r["attempts"]) < r["spec"]["max"]
                and (not r["attempts"] or "gate" in r["attempts"][-1])]
        if not todo:
            break
        say(f"라운드 {rnd + 1}: 생성 {len(todo)}장")
        new = []
        for jid in todo:
            r = st["jobs"][jid]
            j = r["spec"]
            a = len(r["attempts"])
            seed = seed_of(j.get("seed_key", jid), a)
            dst = OUT / j["group"] / f"{jid}__a{a}.png"
            dst.parent.mkdir(parents=True, exist_ok=True)
            jj = dict(j, ref_name=ref_name)
            sec = generate(jj, seed, dst)
            raw, letter, vs = ask_vlm(dst, j["vlm"])
            r["attempts"].append({"attempt": a, "seed": seed, "file": str(dst.relative_to(WORK)), "gen_s": sec,
                                  "vlm_raw": raw, "vlm_letter": letter, "vlm_s": vs})
            new.append(jid)
            save_state(sname, st)
            say(f"  {jid} a{a} 생성 {sec}초, VLM {letter}(정답 {j['vlm']['correct']})")
        comfy.free()
        items = [{"key": jid, "path": str(WORK / st["jobs"][jid]["attempts"][-1]["file"]), "phrases": phrases_for(st["jobs"][jid]["spec"])} for jid in new]
        if "anchor_det" not in st:
            items.append({"key": "__anchor__", "path": str(WORK / L["file"]), "phrases": ["person", "blood", "animal", "furniture"]})
        res = detect(items, f"cards_r{rnd}")
        if "__anchor__" in res:
            d = res.pop("__anchor__")
            st["anchor_det"] = {k: d[k] for k in ("color_person", "color_torso", "clip_person", "person_box")}
        if sname != "cards":
            for jid, d in res.items():
                att = st["jobs"][jid]["attempts"][-1]
                if ocr_clean(d["ocr"]):
                    att["vlm_text"] = ask_text(WORK / att["file"])
        for jid, d in res.items():
            r = st["jobs"][jid]
            att = r["attempts"][-1]
            att["gate"] = gate(r["spec"], d, att["vlm_letter"], (att.get("vlm_text") or {}).get("yes") if sname != "cards" else None)
            att["det_s"] = d["det_s"]
            ad = st["anchor_det"]
            att["sim"] = {"clip_person_cos": cos(ad["clip_person"], d["clip_person"]), "color_person_cos": cos(ad["color_person"], d["color_person"]),
                          "color_torso_cos": cos(ad["color_torso"], d["color_torso"]), "person_box": d["person_box"]}
            if att["gate"]["pass"]:
                r["status"] = "gate_passed"
            elif len(r["attempts"]) >= r["spec"]["max"]:
                r["status"] = "gate_failed"
        save_state(sname, st)
        n_pass = sum(1 for jid in jobs if st["jobs"][jid]["status"] == "gate_passed")
        say(f"라운드 {rnd + 1} 끝: 통과 누적 {n_pass}/{len(jobs)}")
    summary = {}
    for jid in jobs:
        r = st["jobs"][jid]
        summary[jid] = {"status": r["status"], "attempts": len(r["attempts"])}
    say(f"요약: 통과 {sum(v['status'] == 'gate_passed' for v in summary.values())}, 실패 {sum(v['status'] == 'gate_failed' for v in summary.values())}, 대기 {sum(v['status'] == 'pending' for v in summary.values())}")


# ------------------------------------------------------------------ 단계: 글자 2차 확인(OCR 게이트 v2)
TEXT_Q = "Is there any written text, letters, words or numbers visible anywhere in this picture? Answer only yes or no."


def ask_text(path):
    name = upload(path, Path(path).name, "visual_pipeline/q")
    gph = {"c": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP_NAME, "type": "qwen_image", "device": "default"}},
           "i": {"class_type": "LoadImage", "inputs": {"image": name}},
           "t": {"class_type": "TextGenerate", "inputs": {"clip": ["c", 0], "prompt": TEXT_Q, "max_length": 6,
                                                         "sampling_mode": "off", "image": ["i", 0]}},
           "o": {"class_type": "PreviewAny", "inputs": {"source": ["t", 0]}}}
    t0 = time.time()
    h = run_graph(gph, timeout=600)
    raw = " ".join(h["outputs"]["o"]["text"]).strip()
    return {"raw": raw, "yes": raw.strip().lower().startswith("yes"), "s": round(time.time() - t0, 2)}


def stage_textcheck(comfy):
    """Florence-2 <OCR> 가 글자를 잡은 시도만 Qwen3-VL 에 글자 유무를 다시 묻는다(이종 2중 확인).
    배경: 1라운드에서 OCR 불합격 그림 8장을 사람이 열어 본 결과 8장 모두 실제 글자가 없었다(둥근 버튼·알약·손잡이를 O/0/1 로 읽음)."""
    st = load_state("cards")
    n = 0
    for jid, r in st["jobs"].items():
        for a in r["attempts"]:
            g = a.get("gate")
            if not g or not g["ocr_chars"] or "vlm_text" in a:
                continue
            name = upload(WORK / a["file"], Path(a["file"]).name, "visual_pipeline/q")
            gph = {"c": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP_NAME, "type": "qwen_image", "device": "default"}},
                   "i": {"class_type": "LoadImage", "inputs": {"image": name}},
                   "t": {"class_type": "TextGenerate", "inputs": {"clip": ["c", 0], "prompt": TEXT_Q, "max_length": 6,
                                                                 "sampling_mode": "off", "image": ["i", 0]}},
                   "o": {"class_type": "PreviewAny", "inputs": {"source": ["t", 0]}}}
            t0 = time.time()
            h = run_graph(gph, timeout=600)
            raw = " ".join(h["outputs"]["o"]["text"]).strip()
            a["vlm_text"] = {"raw": raw, "yes": raw.strip().lower().startswith("yes"), "s": round(time.time() - t0, 2)}
            n += 1
            save_state("cards", st)
            say(f"  글자 확인 {jid} a{a['attempt']}: OCR {g['ocr_chars']!r} / VLM {raw!r}")
    say(f"글자 2차 확인 {n}건 끝")


def stage_textcontrol(comfy):
    """글자 검사기 민감도 대조: textctrl/pos_*(글자를 일부러 넣음) · neg_*(원본) 에 Qwen3-VL 글자 질문 + Florence <OCR>."""
    files = sorted((WORK / "textctrl").glob("*.png"))
    res = {}
    for f in files:
        res[f.stem] = {"vlm_text": ask_text(f)}
    comfy.free()
    det = detect([{"key": f.stem, "path": str(f), "phrases": ["person", "blood"]} for f in files], "textctrl")
    for k, d in det.items():
        res[k]["ocr_raw"] = d["ocr"]
        res[k]["ocr_chars"] = ocr_clean(d["ocr"])
    save_state("textctrl", res)
    for k, v in res.items():
        say(f"  대조 {k}: VLM {v['vlm_text']['raw']!r} / OCR {v['ocr_chars']!r}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", required=True)
    a = ap.parse_args()
    stages = a.stage.split(",")
    t0 = time.time()
    comfy = Comfy()
    try:
        comfy.start()
        if "anchor" in stages:
            stage_anchor(comfy)
        if "tier1" in stages or "ablation" in stages:
            stage_cards(comfy, stages)
        if "tier1v2" in stages:
            stage_cards(comfy, stages, sname="cards_v2")
        if "tier2" in stages:
            stage_cards(comfy, ["tier2"], sname="cards_t2")
        if "tier2v2" in stages:
            stage_cards(comfy, ["tier2v2"], sname="cards_t2v2")
        if "textcheck" in stages:
            stage_textcheck(comfy)
        if "textcontrol" in stages:
            stage_textcontrol(comfy)
    finally:
        comfy.stop()
        say(f"vp_run {a.stage} 끝: {round(time.time() - t0)}초")
        (STATE / f"done_{a.stage.replace(',', '_')}.txt").write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")


if __name__ == "__main__":
    main()
