"""
공정 3-Arm ComfyUI 어블레이션 집계(맥북, GPU 없음).
  python3 experiments/visual-pipeline/analyze_ablation.py <cards_state.json> [independent_judge.json]

Arm A  Naive T2I                  : 기본 상황 설명만(workflow_t2i)
Arm B  Detailed Text-Locked T2I   : 앵커 외형·의상·화풍을 글로 상세 고정(workflow_t2i) — 공정 베이스라인
Arm C  <image1> Anchor-Locked Edit: 원본 앵커 참조 편집(qwen21_edit) 첫 시도 (= Tier-1 상황 삽화 첫 시도와 같은 생성)
Arm C+Gate                        : Arm C + VisualGate 시드 호핑(최대 4회) 후 최종본
세 Arm 의 첫 시도는 같은 시드(hash(scene_<factId>, 0))와 같은 상황 문장을 쓴다(Arm A 는 짧은 상황 문장).
출력: results/ablation_rows.csv, results/ablation_summary.json
"""
import csv
import json
import math
import statistics
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
RES = HERE / "results"


def wilson(k, n, z=1.96):
    if n == 0:
        return (None, None)
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (round(max(0, c - h), 3), round(min(1, c + h), 3))


def ocr_v2(a):
    """OCR v2: Florence 가 글자를 잡고(1) Qwen3-VL 도 글자가 있다고 하거나(2) 영문·한글이 2자 이상 이어질 때만 '오염'."""
    import re
    ch = a["gate"]["ocr_chars"]
    if not ch:
        return False
    vt = (a.get("vlm_text") or {}).get("yes")
    return bool(vt) or bool(re.search(r"[A-Za-z가-힣]{2,}", ch))


def pass_v2(a):
    g = a["gate"]
    return (not ocr_v2(a)) and all(g[k] for k in ("harm_ok", "target_ok", "person_ok", "vlm_ok"))


def secs(a):
    return (a.get("gen_s") or 0) + (a.get("vlm_s") or 0) + (a.get("det_s") or 0)


def main():
    st = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    judge = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")) if len(sys.argv) > 2 else {}
    jobs = st["jobs"]
    facts = sorted({j["spec"]["fact"] for j in jobs.values() if j["spec"].get("arm")})
    rows = []
    for fid in facts:
        sc = jobs[f"scene_{fid}"]
        v2_idx = next((i for i, a in enumerate(sc["attempts"]) if pass_v2(a)), len(sc["attempts"]) - 1)
        arms = {"A": [jobs[f"armA_{fid}"]["attempts"][0]], "B": [jobs[f"armB_{fid}"]["attempts"][0]],
                "C": [sc["attempts"][0]], "C+Gate(v1)": sc["attempts"], "C+Gate(v2)": sc["attempts"][:v2_idx + 1]}
        for arm, atts in arms.items():
            final = atts[-1]
            g = final["gate"]
            passed = g["pass"] if arm != "C+Gate(v2)" else pass_v2(final)
            rows.append({
                "fact": fid, "arm": arm, "attempts": len(atts), "final_attempt": final["attempt"], "file": final["file"],
                "clip_person_cos": final["sim"]["clip_person_cos"], "color_person_cos": final["sim"]["color_person_cos"],
                "color_torso_cos": final["sim"]["color_torso_cos"], "person_detected": final["sim"]["person_box"] is not None,
                "ocr_chars": g["ocr_chars"], "ocr_contaminated": g["ocr_chars"] != "", "ocr_contaminated_v2": ocr_v2(final),
                "gate_pass_v2": pass_v2(final),
                "vlm_letter": g["vlm_letter"], "vlm_correct_letter": g["vlm_correct"], "vlm_ok": g["vlm_ok"],
                "gate_pass": passed, "gpu_s_total": round(sum(secs(a) for a in atts), 2), "gen_s_total": round(sum(a["gen_s"] for a in atts), 2),
                "judge_ok": judge.get(f"{arm}|{fid}"),
            })
    RES.mkdir(exist_ok=True)
    with open(RES / "ablation_rows.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    summ = {}
    for arm in ("A", "B", "C", "C+Gate(v1)", "C+Gate(v2)"):
        rs = [r for r in rows if r["arm"] == arm]
        n = len(rs)
        clip = [r["clip_person_cos"] for r in rs if r["clip_person_cos"] is not None]
        col = [r["color_person_cos"] for r in rs if r["color_person_cos"] is not None]
        k_ocr = sum(r["ocr_contaminated"] for r in rs)
        k_vlm = sum(r["vlm_ok"] for r in rs)
        k_pass = sum(r["gate_pass"] for r in rs)
        k_ocr2 = sum(r["ocr_contaminated_v2"] for r in rs)
        k_pass2 = sum(r["gate_pass_v2"] for r in rs)
        js = [r["judge_ok"] for r in rs if r["judge_ok"] is not None]
        gpu = sum(r["gpu_s_total"] for r in rs)
        summ[arm] = {
            "n": n,
            "person_detected": sum(r["person_detected"] for r in rs),
            "clip_person_cos_mean": round(statistics.mean(clip), 4) if clip else None,
            "clip_person_cos_sd": round(statistics.pstdev(clip), 4) if clip else None,
            "color_person_cos_mean": round(statistics.mean(col), 4) if col else None,
            "color_person_cos_sd": round(statistics.pstdev(col), 4) if col else None,
            "ocr_contaminated": k_ocr, "ocr_rate": round(k_ocr / n, 3), "ocr_wilson95": wilson(k_ocr, n),
            "ocr_v2_contaminated": k_ocr2, "ocr_v2_rate": round(k_ocr2 / n, 3), "ocr_v2_wilson95": wilson(k_ocr2, n),
            "gate_pass_v2": k_pass2, "gate_v2_rate": round(k_pass2 / n, 3), "gate_v2_wilson95": wilson(k_pass2, n),
            "gpu_s_per_approved_v2": round(gpu / k_pass2, 1) if k_pass2 else None,
            "vlm_correct": k_vlm, "vlm_acc": round(k_vlm / n, 3), "vlm_wilson95": wilson(k_vlm, n),
            "judge_correct": sum(js) if js else None, "judge_n": len(js),
            "gate_pass": k_pass, "gate_rate": round(k_pass / n, 3), "gate_wilson95": wilson(k_pass, n),
            "attempts_mean": round(statistics.mean(r["attempts"] for r in rs), 2),
            "gpu_s_total": round(gpu, 1),
            "gpu_s_per_approved": round(gpu / k_pass, 1) if k_pass else None,
        }
    (RES / "ablation_summary.json").write_text(json.dumps(summ, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summ, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
