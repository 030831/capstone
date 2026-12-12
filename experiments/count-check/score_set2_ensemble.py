"""
표본 2 보조 채점 — 두 검증기를 함께 쓸 때(둘 다 '지시와 같다'고 해야 통과)의 지표.
설정은 score_set2.py가 A절반에서 고른 것을 그대로 쓰고, B절반에서만 잰다. 표준 라이브러리만 쓴다.

  python3 score_set2_ensemble.py --preds results/set2_predictions.csv --labels labels.csv --key key/sheet_key.csv \
        --genlog results/set2_gen_log.csv --selected results/set2_all/set2_selected_on_A_report_on_B.csv \
        --pair vlm-qwen3vl8b gdino-base
"""
import argparse, csv, hashlib, random
from collections import defaultdict


def rd(p):
    return list(csv.DictReader(open(p, encoding="utf-8-sig")))


def main():
    ap = argparse.ArgumentParser()
    for k in ("preds", "labels", "key", "genlog", "selected"):
        ap.add_argument("--" + k, required=True)
    ap.add_argument("--pair", nargs=2, required=True)
    a = ap.parse_args()
    key = {r["번호"].strip().zfill(3): r["파일"] for r in rd(a.key)}
    gen = {r["file"]: r for r in rd(a.genlog)}
    truth = {}
    for r in rd(a.labels):
        try:
            truth[key[r["번호"].strip().zfill(3)]] = int(r["센개수"])
        except ValueError:
            pass
    instr = {f: int(gen[f]["n_instructed"]) for f in truth}
    kind = {f: gen[f]["kind"] for f in truth}
    sel = {r["method"]: r["setting_chosen_on_A"] for r in rd(a.selected)}
    pred = defaultdict(dict)
    for r in rd(a.preds):
        if r["variant"] == "raw" and sel.get(r["method"]) == r["setting"]:
            try:
                pred[r["method"]][r["image"]] = int(r["count"])
            except ValueError:
                pred[r["method"]][r["image"]] = None
    by_kind = defaultdict(list)
    for f in truth:
        by_kind[kind[f]].append(f)
    B = []
    for k, fs in by_kind.items():
        for j, f in enumerate(sorted(fs, key=lambda x: hashlib.sha256(x.encode()).hexdigest())):
            if j % 2 == 1:
                B.append(f)

    def passes(f, ms):
        return all(pred[m].get(f) == instr[f] for m in ms)

    def m(imgs, ms):
        wrong = [f for f in imgs if truth[f] != instr[f]]
        right = [f for f in imgs if truth[f] == instr[f]]
        ps = [f for f in imgs if passes(f, ms)]
        bad = [f for f in ps if truth[f] != instr[f]]
        pct = lambda x, y: round(100 * x / y, 1) if y else float("nan")
        return dict(n=len(imgs), base=pct(len(wrong), len(imgs)), recall=pct(sum(not passes(f, ms) for f in wrong), len(wrong)),
                    false_reject=pct(sum(not passes(f, ms) for f in right), len(right)), passed=len(ps),
                    residual=pct(len(bad), len(ps)), gens=round(len(imgs) / len(ps), 2) if ps else float("nan"))

    def ci(imgs, ms, key_, it=2000):
        rnd = random.Random(7)
        vals = []
        for _ in range(it):
            s = [imgs[rnd.randrange(len(imgs))] for _ in imgs]
            v = m(s, ms)[key_]
            if v == v:
                vals.append(v)
        vals.sort()
        return vals[int(0.025 * len(vals))], vals[int(0.975 * len(vals)) - 1]

    print(f"B절반 {len(B)}장")
    print("| 검증 방식 | 검증 없이 오류율 | 잡아낸 비율 | 잘못 버린 비율 | 통과 후 오류율 (95% 구간) | 통과 1장당 생성 수 |")
    print("|---|---|---|---|---|---|")
    for name, ms in ((a.pair[0], [a.pair[0]]), (a.pair[1], [a.pair[1]]), (" + ".join(a.pair) + " 둘 다 통과", a.pair)):
        r = m(B, ms)
        lo, hi = ci(B, ms, "residual")
        print(f"| {name} | {r['base']}% | {r['recall']}% | {r['false_reject']}% | {r['residual']}% ({lo}~{hi}) | {r['gens']} |")


if __name__ == "__main__":
    main()
