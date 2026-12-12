"""
표본 1(기존 그림, 정답 있음) 채점. 파이썬 표준 라이브러리만 쓴다(맥북에서도 돌아감).

  python3 score_set1.py --preds results/set1_predictions.csv --out results

용어
  정답: 사람이 센 개수(common.SET1_TRUTH)        지시: 프롬프트에 적은 개수(common.SET1_ITEMS)
  방법이 '다르다'고 함: 예측 개수 ≠ 지시 개수 (예측이 없으면 '다르다'로 친다)
  잡아냄: 실제로 지시와 다른 그림(12장)을 '다르다'고 한 것
  잘못 버림: 실제로 지시와 같은 그림을 '다르다'고 한 것
설정(임계값) 고르기: '기본'은 결과를 보기 전에 정한 값(run_detectors.DEFAULT_SETTING),
  '표본1 최고'는 표본 1 원본 88장 정확도가 가장 높은 설정이다. 같은 표본으로 고르고 재므로 실제보다 좋게 나온다(낙관적).

결과
  set1_by_setting.csv   방법 × 설정 × 변형(raw/cut)별 전체 지표
  set1_breakdown.csv    기본·최고 설정의 물건별·정답 개수별 정확도
  set1_raw_vs_cut.csv   배경 제거본이 있는 51장만으로 raw와 cut 비교
  set1_per_image.csv    기본 설정의 그림별 예측(눈으로 확인용)
"""
import argparse
import csv
from collections import defaultdict
from pathlib import Path

from common import SET1_ITEMS, SET1_TRUTH

DEFAULT_SETTING = {"owlv2-base": "t0.1", "owlv2-large": "t0.1", "gdino-base": "b0.4_t0.3", "florence2-large": "grounding",
                   "cc": "T230_a0.005", "vlm-qwen3vl8b": "q1"}
METHOD_ORDER = ["vlm-qwen3vl8b", "owlv2-base", "owlv2-large", "gdino-base", "florence2-large", "cc"]


def info(img_id):
    item = img_id.rsplit("-", 1)[0]
    obj, instr, _ = SET1_ITEMS[item]
    return item, obj, instr, SET1_TRUTH[img_id]


def metrics(preds):
    """preds: {그림ID: 예측 개수 또는 None}"""
    n = len(preds)
    ok = cnt_n = cnt_ok = 0
    wrong_total = caught = right_total = false_rej = single_n = single_ok = 0
    for img_id, p in preds.items():
        item, obj, instr, truth = info(img_id)
        hit = p is not None and p == truth
        ok += hit
        if instr > 1:
            cnt_n += 1
            cnt_ok += hit
        else:
            single_n += 1
            single_ok += hit
        flagged = p is None or p != instr
        if truth != instr:
            wrong_total += 1
            caught += flagged
        else:
            right_total += 1
            false_rej += flagged
    pct = lambda a, b: round(100 * a / b, 1) if b else ""
    return dict(n=n, correct=ok, acc_pct=pct(ok, n), count_items_n=cnt_n, count_items_acc_pct=pct(cnt_ok, cnt_n),
                single_n=single_n, single_acc_pct=pct(single_ok, single_n),
                wrong_n=wrong_total, caught=caught, right_n=right_total, false_reject=false_rej,
                missing_pred=sum(p is None for p in preds.values()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preds", required=True)
    ap.add_argument("--out", default="results")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    table = defaultdict(dict)      # (method, setting, variant) → {img: count}
    for r in csv.DictReader(open(a.preds, encoding="utf-8-sig")):
        table[(r["method"], r["setting"], r["variant"])][r["image"]] = int(r["count"]) if r["count"] != "" else None

    rows = []
    for (m, s, v), preds in table.items():
        rows.append(dict(method=m, setting=s, variant=v, default=int(DEFAULT_SETTING.get(m) == s), **metrics(preds)))
    rows.sort(key=lambda r: (METHOD_ORDER.index(r["method"]) if r["method"] in METHOD_ORDER else 99, r["variant"], -r["correct"]))
    write(out / "set1_by_setting.csv", rows)

    # 방법별 '표본1 최고' 설정(원본 88장 정확도 기준, 같으면 잘못 버림이 적은 쪽)
    best = {}
    for r in rows:
        if r["variant"] != "raw":
            continue
        k = (r["correct"], -r["false_reject"])
        if r["method"] not in best or k > best[r["method"]][0]:
            best[r["method"]] = (k, r["setting"])
    best = {m: s for m, (_, s) in best.items()}

    # 요약(README용)
    print("| 방법 | 설정 | 정확도(88장) | 개수 항목 정확도(56장) | 낱개 정확도(32장) | 틀린 12장 중 잡음 | 맞는 76장 중 잘못 버림 | 예측 없음 |")
    print("|---|---|---|---|---|---|---|---|")
    summary = []
    for m in METHOD_ORDER:
        for tag, s in (("기본", DEFAULT_SETTING.get(m)), ("표본1 최고(낙관적)", best.get(m))):
            if s is None or (m, s, "raw") not in table:
                continue
            if tag != "기본" and s == DEFAULT_SETTING.get(m):
                continue
            r = metrics(table[(m, s, "raw")])
            summary.append(dict(method=m, which=tag, setting=s, **r))
            print(f"| {m} | {tag} `{s}` | {r['acc_pct']}% ({r['correct']}/{r['n']}) | {r['count_items_acc_pct']}% | {r['single_acc_pct']}% "
                  f"| {r['caught']}/{r['wrong_n']} | {r['false_reject']}/{r['right_n']} | {r['missing_pred']} |")
    write(out / "set1_summary.csv", summary)

    # 물건별·정답 개수별
    bd = []
    for m in METHOD_ORDER:
        for tag, s in (("기본", DEFAULT_SETTING.get(m)), ("표본1 최고", best.get(m))):
            preds = table.get((m, s, "raw"))
            if not preds:
                continue
            for key_name, keyf in (("물건", lambda i: info(i)[1]), ("정답개수", lambda i: str(info(i)[3])), ("항목", lambda i: info(i)[0])):
                g = defaultdict(list)
                for img, p in preds.items():
                    g[keyf(img)].append(p is not None and p == info(img)[3])
                for k, v in sorted(g.items()):
                    bd.append(dict(method=m, which=tag, setting=s, by=key_name, value=k, n=len(v), correct=sum(v),
                                   acc_pct=round(100 * sum(v) / len(v), 1)))
    write(out / "set1_breakdown.csv", bd)

    # raw vs cut: 두 변형이 모두 있는 그림만
    rc = []
    for (m, s, v), preds in table.items():
        if v != "cut":
            continue
        raw = table.get((m, s, "raw"), {})
        both = [i for i in preds if i in raw]
        if not both:
            continue
        mr = metrics({i: raw[i] for i in both})
        mc = metrics({i: preds[i] for i in both})
        rc.append(dict(method=m, setting=s, default=int(DEFAULT_SETTING.get(m) == s), best=int(best.get(m) == s), n=len(both),
                       raw_correct=mr["correct"], cut_correct=mc["correct"], raw_caught=mr["caught"], cut_caught=mc["caught"],
                       wrong_n=mr["wrong_n"], raw_false_reject=mr["false_reject"], cut_false_reject=mc["false_reject"], right_n=mr["right_n"]))
    rc.sort(key=lambda r: (METHOD_ORDER.index(r["method"]) if r["method"] in METHOD_ORDER else 99, -r["default"], -r["best"], r["setting"]))
    write(out / "set1_raw_vs_cut.csv", rc)

    # 그림별(기본 설정, raw/cut)
    pi = []
    for img in SET1_TRUTH:
        item, obj, instr, truth = info(img)
        row = dict(image=img, object=obj, instructed=instr, truth=truth)
        for m in METHOD_ORDER:
            for v in ("raw", "cut"):
                p = table.get((m, DEFAULT_SETTING.get(m), v), {}).get(img, "")
                row[f"{m}@{v}"] = "" if p is None else p
        pi.append(row)
    write(out / "set1_per_image.csv", pi)
    print("\n표본1 최고 설정:", best)


def write(path, rows):
    if not rows:
        return
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
