"""
ComfyUI를 쓰는 단계를 한 번에 돌린다: ComfyUI 켜기 → (1) 표본 1에 VLM 질문 → (2) 표본 2 생성 → (3) 표본 2에 VLM 질문 → 끄기.
모든 단계는 이어 하기가 된다(이미 만든 그림, 이미 물은 그림은 건너뜀).

  venv\\Scripts\\python.exe scripts\\comfy_stage.py --steps vlm1,gen,vlm2 [--seeds 5] [--limit N]
  --limit N : 생성을 N장만(시험용)
기록: logs/comfy_stage.log, GPU 최대 사용량·시간은 preds/method_stats.json
"""
import argparse
import statistics
import sys
import time

from common import SmiSampler, logger, smi_total, update_stats
import comfy_util as C
import generate
import run_vlm

say = logger("comfy_stage")


def summary(times):
    if not times:
        return {}
    return dict(n=len(times), mean_s=round(statistics.mean(times), 2), median_s=round(statistics.median(times), 2),
                max_s=round(max(times), 2))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", default="vlm1,gen,vlm2")
    ap.add_argument("--seeds", type=int, default=5)
    ap.add_argument("--limit", type=int, default=None)
    a = ap.parse_args()
    steps = a.steps.split(",")
    t_all = time.time()
    base = smi_total()[0]
    with C.comfy_session(say) as mine:
        say(f"ComfyUI 사용 시작 (내가 켬={mine}), 시작 시 GPU 사용 {base} MiB")
        if "vlm1" in steps:
            with SmiSampler() as s:
                n, times = run_vlm.run(say, "set1")
            say(f"표본 1 VLM: 새로 {n}장, GPU 최대 {s.max} MiB(전체), 시간 {summary(times)}")
            if times:
                update_stats("vlm-qwen3vl8b", dict(set1_time=summary(times), set1_gpu_total_max_mib=s.max, gpu_before_mib=base))
        if "gen" in steps:
            with SmiSampler() as s:
                n, times = generate.run(say, n_seeds=a.seeds, limit=a.limit)
            say(f"표본 2 생성: 새로 {n}장, GPU 최대 {s.max} MiB(전체), 시간 {summary(times)}")
            if times:
                update_stats("generation-qwen-image-2.1", dict(time=summary(times), gpu_total_max_mib=s.max, gpu_before_mib=base))
        if "vlm2" in steps:
            with SmiSampler() as s:
                n, times = run_vlm.run(say, "set2")
            say(f"표본 2 VLM: 새로 {n}장, GPU 최대 {s.max} MiB(전체), 시간 {summary(times)}")
            if times:
                update_stats("vlm-qwen3vl8b", dict(set2_time=summary(times), set2_gpu_total_max_mib=s.max))
    say(f"comfy_stage 끝: {round(time.time() - t_all)}초")


if __name__ == "__main__":
    main()
