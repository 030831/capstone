"""
개수 자동 확인 실험에서 여러 스크립트가 함께 쓰는 것: 폴더 위치, 표본 1 항목표, 표본 2 종류표, GPU 확인, 기록.

PC(Windows)에서는 이 파일이 count_check/scripts/ 안에 있고, 작업 폴더(WORK)는 그 한 단계 위(count_check/)다.
맥북에서 채점만 할 때는 폴더 위치를 쓰지 않으므로 상관없다.
"""
import csv
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get("COUNT_CHECK_DIR", HERE.parent))     # PC: ...\experiments\count_check
CLAUDE = WORK.parent.parent                                      # PC: ...\capstone\claude
ART_V5 = CLAUDE / "worksheets" / "art" / "v5"                    # 기존 그림(읽기만 함)

SET1_DIR = WORK / "set1"            # 기존 그림 복사본: set1/raw/A3-1.png, set1/cut/A3-1.png(흰 바탕에 합성)
SET2_DIR = WORK / "set2"            # 새 그림: set2/images/*.png, set2/gen_log.csv
PRED_DIR = WORK / "preds"           # 예측: preds/<방법>/<표본>/<변형>/<그림>.json, preds/*.csv
LOG_DIR = WORK / "logs"

# ------------------------------------------------------------------ 물건 이름
# en: 검출 모델에 넣는 이름, plural: VLM 질문에 쓰는 복수형, ko: 한국어
OBJECTS = {
    "tangerine": dict(en="tangerine", plural="tangerines", ko="귤"),
    "pencil": dict(en="pencil", plural="pencils", ko="연필"),
    "juice": dict(en="juice box", plural="juice boxes", ko="주스 팩"),
    "cupnoodle": dict(en="cup noodle", plural="cup noodle cups", ko="컵라면"),
    "doughnut": dict(en="doughnut", plural="doughnuts", ko="도넛"),
    "egg": dict(en="egg", plural="eggs", ko="달걀"),
    "riceball": dict(en="rice ball", plural="rice balls", ko="삼각김밥"),
    "ball": dict(en="ball", plural="balls", ko="고무공"),
    "chair": dict(en="chair", plural="chairs", ko="의자"),
}

# ------------------------------------------------------------------ 표본 1: 기존 그림(worksheets/art/v5)
# 항목: (물건, 지시한 개수, 설명). 지시한 개수는 log.csv의 프롬프트에서 직접 읽어 옮겼다(README 표 참고).
SET1_ITEMS = {
    "A1": ("tangerine", 1, "귤 1개"),
    "A2": ("tangerine", 2, "투명 봉지 귤 2개"),
    "A3": ("tangerine", 5, "투명 봉지 귤 5개"),
    "A4": ("tangerine", 5, "빨간 소쿠리 귤 5개"),
    "B1": ("tangerine", 3, "봉지 귤 3개(A2-2를 편집)"),
    "B2": ("tangerine", 4, "봉지 귤 4개(A2-2를 편집)"),
    "B3": ("tangerine", 5, "봉지 귤 5개(A2-2를 편집)"),
    "N0": ("pencil", 1, "연필 1자루"),
    "N1": ("pencil", 3, "고무줄로 묶은 연필 3자루"),
    "N2": ("pencil", 4, "연필 4자루 다발(N1을 편집)"),
    "N3": ("pencil", 5, "연필 5자루 다발(N1을 편집)"),
    "P1": ("doughnut", 1, "도넛 1개(위에서)"),
    "R1": ("juice", 1, "빨대 주스 팩 1개"),
    "R2": ("juice", 4, "띠로 묶은 주스 팩 4개"),
    "R3": ("juice", 3, "주스 팩 3개 묶음(R2를 편집)"),
    "R4": ("riceball", 1, "삼각김밥 1개"),
    "R5": ("cupnoodle", 1, "컵라면 1개"),
    "R6": ("cupnoodle", 3, "비닐로 싼 컵라면 3개"),
    "R6b": ("cupnoodle", 3, "띠로 묶은 컵라면 3개(R2를 편집)"),
    "R7": ("ball", 1, "고무공 1개"),
    "M1": ("egg", 6, "달걀판 달걀 6개"),
    "M2": ("chair", 1, "나무 의자 1개"),
}
# 정답: 이전 세션에서 사람이 그림을 열어 보고 센 값(log.csv의 '보고센개수' 열, gen_art_v5.py의 REVIEW와 같음).
SET1_TRUTH = {
    "A1-1": 1, "A1-2": 1, "A1-3": 1, "A1-4": 1,
    "A2-1": 2, "A2-2": 2, "A2-3": 2, "A2-4": 2,
    "A3-1": 6, "A3-2": 6, "A3-3": 5, "A3-4": 5,
    "A4-1": 5, "A4-2": 6, "A4-3": 6, "A4-4": 6,
    "B1-1": 3, "B1-2": 3, "B1-3": 4, "B1-4": 4,
    "B2-1": 4, "B2-2": 5, "B2-3": 5, "B2-4": 5,
    "B3-1": 5, "B3-2": 5, "B3-3": 5, "B3-4": 5,
    "N0-1": 1, "N0-2": 1, "N0-3": 1, "N0-4": 1,
    "N1-1": 3, "N1-2": 3, "N1-3": 3, "N1-4": 3,
    "N2-1": 4, "N2-2": 4, "N2-3": 4, "N2-4": 4,
    "N3-1": 5, "N3-2": 5, "N3-3": 5, "N3-4": 5,
    "P1-1": 1, "P1-2": 1, "P1-3": 1, "P1-4": 1,
    "R1-1": 1, "R1-2": 1, "R1-3": 1, "R1-4": 1,
    "R2-1": 4, "R2-2": 4, "R2-3": 4, "R2-4": 4,
    "R3-1": 3, "R3-2": 3, "R3-3": 3, "R3-4": 3,
    "R4-1": 1, "R4-2": 1, "R4-3": 1, "R4-4": 1,
    "R5-1": 1, "R5-2": 1, "R5-3": 1, "R5-4": 1,
    "R6-1": 4, "R6-2": 3, "R6-3": 4, "R6-4": 3,
    "R6b-1": 3, "R6b-2": 3, "R6b-3": 3, "R6b-4": 3,
    "R7-1": 1, "R7-2": 1, "R7-3": 1, "R7-4": 1,
    "M1-1": 6, "M1-2": 6, "M1-3": 6, "M1-4": 6,
    "M2-1": 1, "M2-2": 1, "M2-3": 1, "M2-4": 1,
}
# A4-3은 기록에 "6개 이상, 가려진 귤"로 적혀 있어 6으로 둔다(README 한계 참고).


def set1_images():
    """표본 1 그림 목록: [(그림ID, 항목, 변형raw/cut, 경로)]. 복사본이 있는 것만."""
    out = []
    for img_id in SET1_TRUTH:
        item = img_id.rsplit("-", 1)[0]
        for variant in ("raw", "cut"):
            p = SET1_DIR / variant / f"{img_id}.png"
            if p.exists():
                out.append((img_id, item, variant, p))
    return out


# ------------------------------------------------------------------ 표본 2: 새로 생성
SET2_COUNTS = list(range(2, 10))     # 2~9개
# 시드 고정 목록(모든 종류·개수에 같은 5개를 쓴다). 앞의 3개만 쓰면 '시드 3개' 축소판이 된다.
SET2_SEEDS = [810001, 820002, 830003, 840004, 850005]
SET2_KINDS = {
    # 종류: (물건, 한국어 설명)
    "bag": ("tangerine", "투명 봉지에 든 귤"),
    "pencil": ("pencil", "고무줄로 묶은 연필 다발"),
    "juice": ("juice", "띠로 묶은 주스 팩"),
    "cupnoodle": ("cupnoodle", "띠로 묶은 컵라면"),
    "donut": ("doughnut", "접시 위 도넛"),
    "loose": ("tangerine", "탁자 위에 따로 떨어져 놓인 귤(용기 없음)"),
    "eggrow": ("egg", "한 줄로 늘어선 달걀(용기 없음)"),
    "basket": ("tangerine", "바구니에 담긴 귤"),
}


def set2_name(kind, n, seed):
    return f"{kind}_n{n}_s{seed}.png"


def set2_images():
    """표본 2 그림 목록: [(그림ID=파일이름, 종류, 변형'raw', 경로)]"""
    d = SET2_DIR / "images"
    return [(p.name, p.name.split("_n")[0], "raw", p) for p in sorted(d.glob("*.png"))]


def obj_of(set_name, item_or_kind):
    return SET1_ITEMS[item_or_kind][0] if set_name == "set1" else SET2_KINDS[item_or_kind][0]


# ------------------------------------------------------------------ 기록·GPU
def logger(name):
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    path = LOG_DIR / f"{name}.log"

    def say(msg):
        line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}"
        print(line, flush=True)
        with open(path, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    return say


def smi_total():
    """GPU 전체 사용량(MiB). Windows(WDDM)에서는 프로세스별 메모리가 N/A로 나오므로 전체 값만 믿을 수 있다."""
    out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,memory.total", "--format=csv,noheader,nounits"],
                         capture_output=True, text=True).stdout.strip()
    used, total = [int(x) for x in out.split(",")]
    return used, total


def smi_apps():
    out = subprocess.run(["nvidia-smi", "--query-compute-apps=pid,process_name,used_memory", "--format=csv,noheader"],
                         capture_output=True, text=True).stdout.strip()
    return [l for l in out.splitlines() if l.strip()]


def wait_gpu_free(say, tag, limit_mib=4096, tries=3, wait_s=600):
    """내 프로세스가 GPU를 쓰지 않는 시점에 부른다. 남이 4GB 넘게 쓰고 있으면 10분씩 최대 3번 기다리고, 그래도면 끝낸다."""
    for k in range(tries + 1):
        used, total = smi_total()
        say(f"nvidia-smi [{tag}] 사용 {used}/{total} MiB, compute 프로세스 {len(smi_apps())}개")
        if used <= limit_mib:
            return True
        if k < tries:
            say(f"다른 프로세스가 GPU를 {used} MiB 쓰는 중 → {wait_s // 60}분 기다림 ({k + 1}/{tries})")
            time.sleep(wait_s)
    say("GPU가 계속 사용 중이라 이 단계를 시작하지 않고 끝냅니다.")
    sys.exit(3)


class SmiSampler:
    """별도 스레드에서 1초마다 nvidia-smi 전체 사용량을 재서 최댓값을 남긴다."""

    def __init__(self, interval=1.0):
        import threading
        self.interval, self.max, self.base = interval, 0, smi_total()[0]
        self._stop = threading.Event()
        self._t = threading.Thread(target=self._run, daemon=True)

    def _run(self):
        while not self._stop.is_set():
            try:
                self.max = max(self.max, smi_total()[0])
            except Exception:
                pass
            self._stop.wait(self.interval)

    def __enter__(self):
        self._t.start()
        return self

    def __exit__(self, *a):
        self._stop.set()
        self._t.join(timeout=5)


def save_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")


def update_stats(method, stats):
    """방법별 GPU 메모리·시간 기록(preds/method_stats.json)에 덧붙인다."""
    p = PRED_DIR / "method_stats.json"
    d = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    d.setdefault(method, {}).update(stats)
    save_json(p, d)


NUMWORDS = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve".split())}


def parse_count(text):
    """VLM 답에서 개수를 뽑는다. 숫자가 먼저, 없으면 영어 수 단어. 못 뽑으면 None."""
    m = re.search(r"\d+", text)
    if m:
        return int(m.group())
    for w in re.findall(r"[a-z]+", text.lower()):
        if w in NUMWORDS:
            return NUMWORDS[w]
    return None


PRED_FIELDS = ["set", "image", "group", "variant", "method", "setting", "count"]


def write_preds(path, rows):
    """긴 형식 예측 CSV: 그림 하나 × 방법 × 설정(임계값) 한 줄."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=PRED_FIELDS)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in PRED_FIELDS})
