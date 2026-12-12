"""
ComfyUI 켜기·끄기, 그림 올리기, 그래프 실행, VLM 질문.
gen_art_v5.py(comfy_session, t2i)와 verify_images.py(upload, ask_many)의 방식을 그대로 옮겼다.

규칙
- ComfyUI가 이미 켜져 있으면(다른 세션일 수 있음) 재시작하지 않고, 대기열이 빌 때까지 기다린 뒤 그대로 쓰고, 끝나도 끄지 않는다.
- 내가 켠 경우에만, 켠 PID로만 끈다(taskkill /PID <pid> /T). 이름으로 프로세스를 끄지 않는다.
"""
import json
import subprocess
import time
import urllib.parse
import urllib.request
import uuid
from contextlib import contextmanager
from pathlib import Path

from common import LOG_DIR, smi_total, wait_gpu_free

SERVER = "http://127.0.0.1:8188"
COMFY_DIR = Path(r"C:\ComfyUI_windows_portable")
COMFY_PY = COMFY_DIR / "python_embeded" / "python.exe"
CLIP_NAME = "qwen3vl_8b_int8_convrot.safetensors"


def req(method, path, data=None, headers=None, timeout=600):
    r = urllib.request.Request(SERVER + path, data=data, method=method, headers=headers or {})
    with urllib.request.urlopen(r, timeout=timeout) as f:
        return f.read()


def get_json(path):
    return json.loads(req("GET", path, timeout=30))


def comfy_up():
    try:
        urllib.request.urlopen(SERVER + "/system_stats", timeout=3)
        return True
    except Exception:
        return False


def queue_empty():
    q = get_json("/queue")
    return not q.get("queue_running") and not q.get("queue_pending")


@contextmanager
def comfy_session(say):
    """with comfy_session(say) as mine: ...   mine=True면 내가 켠 것(끝나면 내가 끈다)."""
    if comfy_up():
        say("ComfyUI가 이미 켜져 있음 → 다른 세션 것일 수 있으므로 재시작하지 않고, 대기열이 비면 그대로 씀. 끝나도 끄지 않음.")
        while not queue_empty():
            say("대기열이 비어 있지 않음 → 60초 기다림")
            time.sleep(60)
        yield False
        return
    wait_gpu_free(say, "ComfyUI 켜기 전")
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    out = open(LOG_DIR / "comfy_server.log", "a", encoding="utf-8")
    p = subprocess.Popen([str(COMFY_PY), "-s", r"ComfyUI\main.py", "--windows-standalone-build", "--disable-auto-launch"],
                         cwd=str(COMFY_DIR), stdout=out, stderr=subprocess.STDOUT,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    (LOG_DIR / "comfy_pid.txt").write_text(str(p.pid), encoding="utf-8")
    try:
        for _ in range(200):
            if comfy_up():
                say(f"ComfyUI 켜짐 (내가 켬, PID {p.pid})")
                break
            if p.poll() is not None:
                raise RuntimeError("ComfyUI 프로세스가 끝났습니다. logs/comfy_server.log 확인")
            time.sleep(3)
        else:
            raise RuntimeError("ComfyUI가 켜지지 않았습니다")
        yield True
    finally:
        subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True)
        for _ in range(30):
            if not comfy_up():
                break
            time.sleep(1)
        say(f"ComfyUI(PID {p.pid}) 종료: 포트 8188 {'열려 있음(확인 필요)' if comfy_up() else '닫힘'}")
        time.sleep(4)
        say(f"nvidia-smi 종료 후: 사용/전체 {smi_total()} MiB")


def upload(path, name=None, subfolder="count_check"):
    """그림을 ComfyUI input/<subfolder>/ 에 올린다. 돌려주는 값은 LoadImage에 넣을 이름."""
    b = "----cc" + uuid.uuid4().hex
    name = name or Path(path).name
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n"
            f"--{b}\r\nContent-Disposition: form-data; name=\"subfolder\"\r\n\r\n{subfolder}\r\n"
            f"--{b}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{name}\"\r\n"
            f"Content-Type: image/png\r\n\r\n").encode() + Path(path).read_bytes() + f"\r\n--{b}--\r\n".encode()
    res = json.loads(req("POST", "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={b}"}))
    return (res["subfolder"] + "/" if res.get("subfolder") else "") + res["name"]


def run_graph(g, timeout=1800):
    """그래프를 대기열에 넣고 끝날 때까지 기다린다. history 항목을 돌려준다."""
    body = json.dumps({"prompt": g, "client_id": "count_check"}).encode()
    try:
        res = json.loads(req("POST", "/prompt", body, {"Content-Type": "application/json"}))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"ComfyUI가 작업을 거부함 (HTTP {e.code}): {e.read().decode('utf-8', 'replace')[:1500]}")
    if res.get("node_errors"):
        raise RuntimeError(f"노드 오류: {json.dumps(res['node_errors'], ensure_ascii=False)[:1500]}")
    pid = res["prompt_id"]
    t0 = time.time()
    while time.time() - t0 < timeout:
        h = get_json(f"/history/{pid}")
        if pid in h:
            h = h[pid]
            if h["status"].get("status_str") == "error":
                raise RuntimeError(json.dumps(h["status"].get("messages"), ensure_ascii=False)[:1500])
            return h
        time.sleep(0.3)
    raise TimeoutError(f"{timeout}초 안에 끝나지 않음: {pid}")


def download(img):
    q = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")})
    return req("GET", f"/view?{q}", timeout=120)


def t2i_graph(base, prompt, seed, prefix, size=1024, steps=25, cfg=1.0):
    """gen_art_v5.py의 t2i()와 같은 설정: 해상도 1024, 스텝 25, cfg 1, euler/simple(워크플로 파일에 들어 있음)."""
    g = json.loads(json.dumps(base))
    g["5"]["inputs"]["prompt"] = prompt
    g["5"]["inputs"]["resolution"] = size
    g["6"]["inputs"]["width"] = g["6"]["inputs"]["height"] = size
    g["7"]["inputs"].update(seed=seed, steps=steps, cfg=cfg)
    g["9"]["inputs"]["filename_prefix"] = prefix
    return g


def ask(image_name, question, max_len=16):
    """verify_images.py의 ask_many와 같은 방식: TextGenerate 노드, sampling_mode 'off'(같은 그림이면 같은 답)."""
    g = {"c": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP_NAME, "type": "qwen_image", "device": "default"}},
         "i": {"class_type": "LoadImage", "inputs": {"image": image_name}},
         "t": {"class_type": "TextGenerate", "inputs": {"clip": ["c", 0], "prompt": question, "max_length": max_len,
                                                       "sampling_mode": "off", "image": ["i", 0]}},
         "o": {"class_type": "PreviewAny", "inputs": {"source": ["t", 0]}}}
    h = run_graph(g, timeout=600)
    return " ".join(h["outputs"]["o"]["text"]).strip()
