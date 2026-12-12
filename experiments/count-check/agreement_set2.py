"""
표본 2에서 정답 없이 낼 수 있는 것만 계산한다(정답 대조가 아님).
  - 방법별 '지시 개수와 같다고 본 비율'(= 방법을 통과한 비율). 실제로 맞았는지는 알 수 없다.
  - 두 방법의 예측이 똑같은 비율(방법 사이 일치율)
설정은 결과를 보기 전에 정한 기본 설정만 쓴다.

  python3 agreement_set2.py --preds results/set2_predictions.csv --genlog results/set2_gen_log.csv --out results
결과: set2_agreement_pass_rate.csv, set2_agreement_pairwise.csv
"""
import argparse
import csv
from collections import defaultdict
from itertools import combinations
from pathlib import Path

from score_set1 import DEFAULT_SETTING, METHOD_ORDER


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preds", required=True)
    ap.add_argument("--genlog", required=True)
    ap.add_argument("--out", default="results")
    a = ap.parse_args()
    gen = {r["file"]: r for r in csv.DictReader(open(a.genlog, encoding="utf-8-sig"))}
    pred = defaultdict(dict)
    for r in csv.DictReader(open(a.preds, encoding="utf-8-sig")):
        if DEFAULT_SETTING.get(r["method"]) == r["setting"]:
            pred[r["method"]][r["image"]] = int(r["count"]) if r["count"] != "" else None
    methods = [m for m in METHOD_ORDER if m in pred]
    files = sorted(gen)

    rows = []
    for m in methods:
        for by, keyf in (("전체", lambda f: "전체"), ("종류", lambda f: gen[f]["kind"]), ("지시개수", lambda f: gen[f]["n_instructed"])):
            g = defaultdict(list)
            for f in files:
                g[keyf(f)].append(pred[m].get(f) == int(gen[f]["n_instructed"]))
            for k, v in g.items():
                rows.append(dict(method=m, setting=DEFAULT_SETTING[m], by=by, value=k, n=len(v), pass_n=sum(v),
                                 pass_pct=round(100 * sum(v) / len(v), 1)))
    write(Path(a.out) / "set2_agreement_pass_rate.csv", rows)

    pw = []
    for m1, m2 in combinations(methods, 2):
        same = sum(pred[m1].get(f) is not None and pred[m1].get(f) == pred[m2].get(f) for f in files)
        pw.append(dict(method_a=m1, method_b=m2, n=len(files), same_n=same, same_pct=round(100 * same / len(files), 1)))
    write(Path(a.out) / "set2_agreement_pairwise.csv", pw)

    print("| 방법(기본 설정) | 지시 개수와 같다고 본 비율 |")
    print("|---|---|")
    for r in rows:
        if r["by"] == "전체":
            print(f"| {r['method']} `{r['setting']}` | {r['pass_pct']}% ({r['pass_n']}/{r['n']}) |")
    print()
    kinds = list(dict.fromkeys(gen[f]["kind"] for f in files))
    print("| 종류 | " + " | ".join(methods) + " |")
    print("|---" * (len(methods) + 1) + "|")
    for k in kinds:
        vals = [next(r for r in rows if r["method"] == m and r["by"] == "종류" and r["value"] == k)["pass_pct"] for m in methods]
        print(f"| {k} | " + " | ".join(f"{v}%" for v in vals) + " |")
    print()
    print("| 방법 A | 방법 B | 예측이 같은 비율 |")
    print("|---|---|---|")
    for r in pw:
        print(f"| {r['method_a']} | {r['method_b']} | {r['same_pct']}% |")


def write(path, rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
