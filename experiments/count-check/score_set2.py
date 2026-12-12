"""
표본 2(새 그림) 채점 — 사람이 센 정답(labels.csv)이 들어온 뒤에 쓴다. 파이썬 표준 라이브러리만 쓴다.

  python3 score_set2.py --preds set2_predictions.csv --labels labels.csv --key key/sheet_key.csv \
                        --genlog gen_log.csv --out results_set2

입력
  --preds   긴 형식 예측 CSV(set, image, group, variant, method, setting, count)
  --labels  정답: 번호, 센개수, 메모 (센개수가 빈 줄은 빼고, 몇 장 뺐는지 출력)
  --key     번호 ↔ 파일 (make_sheets.py가 만든 sheet_key.csv)
  --genlog  생성 기록(file, kind, n_instructed)

방법
  1) 임계값 고르기: 그림을 종류별로 반씩 나눈다(파일 이름의 해시 순서로 번갈아 A/B, 정해진 방식이라 다시 돌려도 같음).
     A절반에서 방법마다 정확도가 가장 높은 설정을 고르고, B절반에서 그 설정의 지표를 보고한다.
  2) 지표(B절반)
     - 정확도: 예측 = 정답 인 비율(전체, 지시 개수별, 종류별)
     - 재현율(잡아낸 비율): 지시와 다른 그림(정답 ≠ 지시) 중 방법이 '다르다'(예측 ≠ 지시)고 한 비율
     - 잘못 버린 비율: 지시와 같은 그림(정답 = 지시) 중 방법이 '다르다'고 한 비율
     - 통과 후 남는 오류율: 방법이 통과시킨 그림(예측 = 지시) 중 실제로는 지시와 다른 그림의 비율
     - 통과 1장당 필요한 생성 수: 전체 장 수 ÷ 통과한 장 수
     - 비교 기준: 검증 없이 쓸 때의 오류율(정답 ≠ 지시 비율)
  3) 참고용: 전체 표본에서 모든 설정의 지표(같은 표본으로 고르면 낙관적이므로 참고만)
결과: --out 아래 set2_selected_on_A_report_on_B.csv, set2_breakdown_B.csv, set2_all_settings_full.csv
"""
import argparse
import csv
import hashlib
from collections import defaultdict
from pathlib import Path


def read_csv(p):
    return list(csv.DictReader(open(p, encoding="utf-8-sig")))


def to_int(x):
    try:
        return int(str(x).strip())
    except ValueError:
        return None


def metrics(imgs, preds, truth, instr):
    n = len(imgs)
    if n == 0:
        return {}
    ok = wrong = caught = right = false_rej = passed = passed_bad = 0
    for i in imgs:
        p, t, s = preds.get(i), truth[i], instr[i]
        ok += p is not None and p == t
        flagged = p is None or p != s
        if t != s:
            wrong += 1
            caught += flagged
        else:
            right += 1
            false_rej += flagged
        if not flagged:
            passed += 1
            passed_bad += t != s
    pct = lambda a, b: round(100 * a / b, 1) if b else ""
    return dict(n=n, acc_pct=pct(ok, n), base_error_pct=pct(wrong, n), wrong_n=wrong, recall_pct=pct(caught, wrong),
                right_n=right, false_reject_pct=pct(false_rej, right), passed=passed,
                residual_error_pct=pct(passed_bad, passed), gens_per_pass=round(n / passed, 2) if passed else "",
                missing_pred=sum(preds.get(i) is None for i in imgs))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preds", required=True)
    ap.add_argument("--labels", required=True)
    ap.add_argument("--key", required=True)
    ap.add_argument("--genlog", required=True)
    ap.add_argument("--out", default="results_set2")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    key = {r["번호"].strip().zfill(3): r["파일"] for r in read_csv(a.key)}
    gen = {r["file"]: r for r in read_csv(a.genlog)}
    truth, skipped = {}, []
    for r in read_csv(a.labels):
        no = r["번호"].strip().zfill(3)
        t = to_int(r.get("센개수", ""))
        if t is None:
            skipped.append(no)
            continue
        truth[key[no]] = t
    print(f"정답 {len(truth)}장, 빈칸이라 뺀 번호 {len(skipped)}개{(': ' + ','.join(skipped[:20])) if skipped else ''}")
    instr = {f: int(gen[f]["n_instructed"]) for f in truth}
    kind = {f: gen[f]["kind"] for f in truth}

    table = defaultdict(dict)       # (method, setting) → {file: count}
    for r in read_csv(a.preds):
        if r["variant"] != "raw":
            continue
        table[(r["method"], r["setting"])][r["image"]] = to_int(r["count"])
    methods = sorted({m for m, _ in table})

    # 종류별로 해시 순서대로 번갈아 A/B
    half = {}
    by_kind = defaultdict(list)
    for f in truth:
        by_kind[kind[f]].append(f)
    for k, fs in by_kind.items():
        for j, f in enumerate(sorted(fs, key=lambda x: hashlib.sha256(x.encode()).hexdigest())):
            half[f] = "A" if j % 2 == 0 else "B"
    A = [f for f in truth if half[f] == "A"]
    B = [f for f in truth if half[f] == "B"]

    sel_rows, bd_rows = [], []
    for m in methods:
        best = None
        for (mm, s), preds in table.items():
            if mm != m:
                continue
            r = metrics(A, preds, truth, instr)
            k = (r["acc_pct"], -(r["false_reject_pct"] or 0))
            if best is None or k > best[0]:
                best = (k, s)
        s = best[1]
        preds = table[(m, s)]
        rA = metrics(A, preds, truth, instr)
        rB = metrics(B, preds, truth, instr)
        sel_rows.append(dict(method=m, setting_chosen_on_A=s, A_acc_pct=rA["acc_pct"], **{f"B_{k}": v for k, v in rB.items()}))
        for by, keyf in (("지시개수", lambda f: instr[f]), ("종류", lambda f: kind[f])):
            g = defaultdict(list)
            for f in B:
                g[keyf(f)].append(f)
            for v, fs in sorted(g.items()):
                bd_rows.append(dict(method=m, setting=s, by=by, value=v, **metrics(fs, preds, truth, instr)))
    write(out / "set2_selected_on_A_report_on_B.csv", sel_rows)
    write(out / "set2_breakdown_B.csv", bd_rows)

    full = []
    allf = list(truth)
    for (m, s), preds in sorted(table.items()):
        full.append(dict(method=m, setting=s, **metrics(allf, preds, truth, instr)))
    write(out / "set2_all_settings_full.csv", full)

    print(f"A절반 {len(A)}장, B절반 {len(B)}장. B절반에서 검증 없이 쓸 때 오류율: {metrics(B, {}, truth, instr)['base_error_pct']}%")
    print("| 방법 | A에서 고른 설정 | B 정확도 | B 재현율 | B 잘못 버림 | B 통과 후 오류율 | 통과 1장당 생성 수 |")
    print("|---|---|---|---|---|---|---|")
    for r in sel_rows:
        print(f"| {r['method']} | `{r['setting_chosen_on_A']}` | {r['B_acc_pct']}% | {r['B_recall_pct']}% | {r['B_false_reject_pct']}% "
              f"| {r['B_residual_error_pct']}% | {r['B_gens_per_pass']} |")


def write(path, rows):
    if not rows:
        return
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
