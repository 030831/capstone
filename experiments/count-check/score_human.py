#!/usr/bin/env python3
"""
그림 320장 사람 2인 블라인드 재채점 일치율 및 4단계 검증·폴백 오류율 집계 스크립트.
파이썬 표준 라이브러리만 사용한다.

사용 예시:
  1) 계산 로직 자체 단위 검증 (샘플 더미 라벨 사용, 실제 발표 표는 PENDING_HUMAN_CHECK 유지):
     python3 experiments/count-check/score_human.py --self-test

  2) 사람 채점 CSV 2개(채점자 1: 320장, 채점자 2: 교차 100장 이상)로 실제 집계:
     python3 experiments/count-check/score_human.py \
       --rater1 human_labels_채점자1.csv \
       --rater2 human_labels_채점자2.csv \
       --out results/human_recheck_report.md
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import random
import sys
import tempfile
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

SHUFFLE_SEED = 20261208
HERE = Path(__file__).resolve().parent
DEFAULT_PREDS = HERE / "results" / "set2_predictions.csv"
DEFAULT_GENLOG = HERE / "results" / "set2_gen_log.csv"
DEFAULT_KEY = HERE.parent.parent.parent / "실험자료" / "count_check" / "key" / "sheet_key.csv"


@dataclass(frozen=True)
class HumanLabel:
    no: str
    count: Optional[int]
    uncertain: bool
    memo: str = ""

    @property
    def category(self) -> str:
        """다중 범주 일치율(Cohen's kappa) 계산용 범주값 ('u' 또는 정수 문자열)."""
        if self.uncertain or self.count is None:
            return "u"
        return str(self.count)

    def matches_instruction(self, instructed: int) -> bool:
        """안전 기준: 애매('u')하거나 지시 개수와 다르면 학생 전달 불가(불량)로 판정한다."""
        return (not self.uncertain) and (self.count is not None) and (self.count == instructed)


def read_csv_rows(path: Path) -> List[Dict[str, str]]:
    with open(path, encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def to_int(val: Optional[str]) -> Optional[int]:
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    try:
        return int(s)
    except ValueError:
        return None


def build_key_from_genlog(genlog_rows: Sequence[Dict[str, str]]) -> Dict[str, str]:
    """make_sheets.py(SHUFFLE_SEED=20261208)와 동일하게 번호(001~320) -> 파일명 매핑을 복원한다."""
    files = sorted(r["file"].strip() for r in genlog_rows)
    random.Random(SHUFFLE_SEED).shuffle(files)
    return {f"{idx + 1:03d}": fn for idx, fn in enumerate(files)}


def load_sheet_key(key_path: Optional[Path], genlog_rows: Sequence[Dict[str, str]]) -> Dict[str, str]:
    if key_path is not None and key_path.exists():
        rows = read_csv_rows(key_path)
        return {r["번호"].strip().zfill(3): r["파일"].strip() for r in rows}
    return build_key_from_genlog(genlog_rows)


def parse_human_csv(csv_path: Path, key_map: Dict[str, str]) -> Dict[str, HumanLabel]:
    """human_labels_<이름>.csv 또는 기존 labels.csv를 읽어 {file_name: HumanLabel}로 변환한다."""
    out: Dict[str, HumanLabel] = {}
    for row in read_csv_rows(csv_path):
        no_raw = (row.get("번호") or "").strip()
        file_col = (row.get("파일") or "").strip()
        no = no_raw.zfill(3) if no_raw else ""

        file_name = file_col or key_map.get(no, "")
        if not file_name:
            continue

        raw_count = (row.get("센개수") or "").strip()
        raw_amb = (row.get("애매여부") or "").strip().upper()
        memo = (row.get("메모") or "").strip()

        is_amb_flag = raw_amb in ("Y", "YES", "TRUE", "1", "애매") or ("애매" in memo)
        is_u_token = raw_count.lower() in ("u", "uncertain", "애매", "?")

        # 아직 채점하지 않은 빈 줄은 건너뛴다.
        if raw_count == "" and not is_amb_flag:
            continue

        parsed_int = None if is_u_token else to_int(raw_count)
        if parsed_int is None and not is_u_token and not is_amb_flag:
            continue

        uncertain = is_u_token or is_amb_flag or (parsed_int is None)
        out[file_name] = HumanLabel(
            no=no or file_name,
            count=parsed_int,
            uncertain=uncertain,
            memo=memo,
        )
    return out


def compute_cohens_kappa(pairs: Sequence[Tuple[str, str]]) -> Dict[str, float]:
    """(채점자1 범주, 채점자2 범주) 쌍 목록에서 단순 일치율(%)과 Cohen's kappa를 계산한다."""
    n = len(pairs)
    if n == 0:
        return {"n": 0, "agree_n": 0, "agree_pct": 0.0, "pe": 0.0, "kappa": 0.0}

    agree_n = sum(1 for a, b in pairs if a == b)
    po = agree_n / n

    c1 = Counter(a for a, _ in pairs)
    c2 = Counter(b for _, b in pairs)
    categories = set(c1.keys()) | set(c2.keys())
    pe = sum((c1[cat] / n) * (c2[cat] / n) for cat in categories)

    if abs(1.0 - pe) < 1e-12:
        kappa = 1.0 if abs(1.0 - po) < 1e-12 else 0.0
    else:
        kappa = (po - pe) / (1.0 - pe)

    return {
        "n": n,
        "agree_n": agree_n,
        "agree_pct": round(100.0 * po, 1),
        "po": po,
        "pe": pe,
        "kappa": round(kappa, 4),
        "kappa_raw": kappa,
    }


def evaluate_inter_rater(
    rater1: Dict[str, HumanLabel],
    rater2: Dict[str, HumanLabel],
    instructed: Dict[str, int],
) -> Dict[str, object]:
    overlap_files = sorted(
        set(rater1.keys()) & set(rater2.keys()),
        key=lambda f: rater1[f].no,
    )
    all_pairs = [(rater1[f].category, rater2[f].category) for f in overlap_files]
    numeric_files = [
        f for f in overlap_files
        if (not rater1[f].uncertain and rater1[f].count is not None)
        and (not rater2[f].uncertain and rater2[f].count is not None)
    ]
    numeric_pairs = [(str(rater1[f].count), str(rater2[f].count)) for f in numeric_files]

    binary_pairs = [
        (
            "PASS" if rater1[f].matches_instruction(instructed[f]) else "DEFECT",
            "PASS" if rater2[f].matches_instruction(instructed[f]) else "DEFECT",
        )
        for f in overlap_files
        if f in instructed
    ]

    disagreed = [
        (rater1[f].no, rater1[f].category, rater2[f].category)
        for f in overlap_files
        if rater1[f].category != rater2[f].category
    ]

    return {
        "overlap_n": len(overlap_files),
        "all_categories": compute_cohens_kappa(all_pairs),
        "numeric_only": compute_cohens_kappa(numeric_pairs),
        "binary_suitability": compute_cohens_kappa(binary_pairs),
        "disagreed": disagreed,
    }


def split_ab_by_kind(files: Iterable[str], kind_map: Dict[str, str]) -> Tuple[List[str], List[str]]:
    """score_set2.py와 동일한 결정론적 A/B 절반 분할 (종류별 SHA-256 정렬 후 짝/홀 분할)."""
    by_kind: Dict[str, List[str]] = defaultdict(list)
    for f in files:
        by_kind[kind_map[f]].append(f)

    half_a: List[str] = []
    half_b: List[str] = []
    for _, group_files in sorted(by_kind.items()):
        ordered = sorted(group_files, key=lambda x: hashlib.sha256(x.encode("utf-8")).hexdigest())
        for idx, fn in enumerate(ordered):
            if idx % 2 == 0:
                half_a.append(fn)
            else:
                half_b.append(fn)
    return half_a, half_b


def select_best_setting_on_a(
    half_a: Sequence[str],
    method_settings: Dict[str, Dict[str, Optional[int]]],
    truth: Dict[str, HumanLabel],
    instructed: Dict[str, int],
) -> str:
    """A절반에서 정확도가 가장 높고(동률 시 정상 오차단율이 낮은) 설정 하나를 고른다."""
    best_key: Optional[Tuple[float, float, str]] = None
    best_setting = ""
    for setting, preds in sorted(method_settings.items()):
        n = len(half_a)
        if n == 0:
            continue
        exact_ok = 0
        right_n = 0
        false_rej = 0
        for f in half_a:
            p = preds.get(f)
            lbl = truth[f]
            s = instructed[f]
            if (not lbl.uncertain) and (lbl.count is not None) and (p == lbl.count):
                exact_ok += 1
            flagged = (p is None) or (p != s)
            if lbl.matches_instruction(s):
                right_n += 1
                if flagged:
                    false_rej += 1
        acc_pct = 100.0 * exact_ok / n
        false_rej_pct = (100.0 * false_rej / right_n) if right_n else 0.0
        cand = (round(acc_pct, 4), -round(false_rej_pct, 4), setting)
        if best_key is None or cand > best_key:
            best_key = cand
            best_setting = setting
    return best_setting


def stage_metrics(
    eval_files: Sequence[str],
    truth: Dict[str, HumanLabel],
    instructed: Dict[str, int],
    pass_predicate,
    apply_code_fallback: bool,
) -> Dict[str, object]:
    """
    단일 검증 단계의 성능 지표를 계산한다.
    - residual_error_pct: 검증기를 통과한 생성 삽화 중 실제 불량(지시 불일치 또는 애매) 비율
    - delivered_error_pct: 최종 학생에게 전달되는 전체 문항 기준 불량률
      * 폴백 미적용 단계에서는 통과분 기준 오류율과 동일하게 비교하고,
      * 코드 배치 폴백(ItemPicture) 적용 단계에서는 불합격·애매 항목이 결정론적 코드 배치(수량 오류 0건)로
        대체되므로 전체 N장 전달 기준 (통과분 잔존 불량 수 / 전체 N장)으로 계산된다.
    """
    n = len(eval_files)
    if n == 0:
        return {}

    defects = [f for f in eval_files if not truth[f].matches_instruction(instructed[f])]
    valids = [f for f in eval_files if truth[f].matches_instruction(instructed[f])]
    passed = [f for f in eval_files if pass_predicate(f)]
    fallback_n = (n - len(passed)) if apply_code_fallback else 0

    caught_defects = sum(1 for f in defects if not pass_predicate(f))
    false_rejects = sum(1 for f in valids if not pass_predicate(f))
    passed_bad = sum(1 for f in passed if not truth[f].matches_instruction(instructed[f]))

    pct = lambda num, den: round(100.0 * num / den, 1) if den > 0 else 0.0

    residual_pct = pct(passed_bad, len(passed)) if len(passed) > 0 else 0.0
    delivered_pct = pct(passed_bad, n) if apply_code_fallback else residual_pct

    return {
        "n": n,
        "defect_n": len(defects),
        "valid_n": len(valids),
        "passed_n": len(passed),
        "pass_rate_pct": pct(len(passed), n),
        "fallback_n": fallback_n,
        "fallback_rate_pct": pct(fallback_n, n),
        "recall_pct": pct(caught_defects, len(defects)),
        "false_reject_pct": pct(false_rejects, len(valids)),
        "passed_bad_n": passed_bad,
        "residual_error_pct": residual_pct,
        "delivered_error_pct": delivered_pct,
    }


def evaluate_four_stages(
    truth: Dict[str, HumanLabel],
    instructed: Dict[str, int],
    kind_map: Dict[str, str],
    preds_by_method: Dict[str, Dict[str, Dict[str, Optional[int]]]],
    vlm_method: str = "vlm-qwen3vl8b",
    detector_method: str = "gdino-base",
) -> Dict[str, object]:
    common_files = sorted(f for f in truth if f in instructed and f in kind_map)
    half_a, half_b = split_ab_by_kind(common_files, kind_map)

    vlm_setting = select_best_setting_on_a(half_a, preds_by_method[vlm_method], truth, instructed)
    det_setting = select_best_setting_on_a(half_a, preds_by_method[detector_method], truth, instructed)

    vlm_preds = preds_by_method[vlm_method][vlm_setting]
    det_preds = preds_by_method[detector_method][det_setting]

    pass_none = lambda f: True
    pass_vlm = lambda f: vlm_preds.get(f) is not None and vlm_preds.get(f) == instructed[f]
    pass_both = lambda f: (
        vlm_preds.get(f) is not None
        and det_preds.get(f) is not None
        and vlm_preds.get(f) == instructed[f]
        and det_preds.get(f) == instructed[f]
    )

    stages = [
        (
            "① 검증 없음 (생성 모델 단독)",
            stage_metrics(half_b, truth, instructed, pass_none, apply_code_fallback=False),
        ),
        (
            f"② VLM 단독 (`{vlm_method}@{vlm_setting}`)",
            stage_metrics(half_b, truth, instructed, pass_vlm, apply_code_fallback=False),
        ),
        (
            f"③ VLM + Grounding DINO (`{det_setting}`)",
            stage_metrics(half_b, truth, instructed, pass_both, apply_code_fallback=False),
        ),
        (
            "④ VLM + Grounding DINO + 애매·불합격 코드 배치 폴백",
            stage_metrics(half_b, truth, instructed, pass_both, apply_code_fallback=True),
        ),
    ]

    return {
        "total_labeled": len(common_files),
        "uncertain_n": sum(1 for f in common_files if truth[f].uncertain),
        "half_a_n": len(half_a),
        "half_b_n": len(half_b),
        "vlm_setting": vlm_setting,
        "detector_setting": det_setting,
        "stages": stages,
    }


def load_predictions(preds_path: Path) -> Dict[str, Dict[str, Dict[str, Optional[int]]]]:
    by_method: Dict[str, Dict[str, Dict[str, Optional[int]]]] = defaultdict(lambda: defaultdict(dict))
    for r in read_csv_rows(preds_path):
        if r.get("variant") and r["variant"] != "raw":
            continue
        by_method[r["method"]][r["setting"]][r["image"]] = to_int(r.get("count"))
    return by_method


def format_markdown_report(
    agreement: Optional[Dict[str, object]],
    pipeline_all: Dict[str, object],
    pipeline_sure: Optional[Dict[str, object]],
    rater1_name: str,
    rater2_name: Optional[str],
) -> str:
    lines: List[str] = []
    lines.append("# 그림 320장 사람 재채점 일치율 및 단계별 오류율 보고서")
    lines.append("")
    lines.append(
        f"- 채점자 1 기준 표본: **{pipeline_all['total_labeled']}장** "
        f"(애매 `u` 판정 **{pipeline_all['uncertain_n']}장** 포함)"
    )
    lines.append(
        f"- 평가 분할: A절반 **{pipeline_all['half_a_n']}장**(임계값 선택) → "
        f"B절반 **{pipeline_all['half_b_n']}장**(성능 측정)"
    )
    lines.append("")

    lines.append("## 1. 사람 간 채점 일치율 (Inter-Rater Agreement)")
    lines.append("")
    if agreement is None:
        lines.append("> 채점자 2 CSV가 입력되지 않아 사람 간 일치율은 `PENDING_HUMAN_CHECK` 상태입니다.")
    else:
        ov_n = int(agreement["overlap_n"])
        if ov_n < 100:
            lines.append(f"> ⚠️ 주의: 현재 교차 채점 장수({ov_n}장)가 권장 기준(100장 이상)보다 적습니다.")
            lines.append("")
        all_c = agreement["all_categories"]
        num_c = agreement["numeric_only"]
        bin_c = agreement["binary_suitability"]
        lines.append(f"- 채점자 조합: `{rater1_name}` × `{rater2_name}` (교차 **{ov_n}장**)")
        lines.append("")
        lines.append("| 비교 기준 | 교차 장수 | 일치 장수 | 단순 일치율 (%) | Cohen's kappa (κ) |")
        lines.append("|---|---:|---:|---:|---:|")
        lines.append(
            f"| 전체 범주 (숫자 + 애매 `u`) | {all_c['n']} | {all_c['agree_n']} | "
            f"**{all_c['agree_pct']}%** | **{all_c['kappa']:.4f}** |"
        )
        lines.append(
            f"| 확정 숫자 표본 (양쪽 모두 숫자) | {num_c['n']} | {num_c['agree_n']} | "
            f"{num_c['agree_pct']}% | {num_c['kappa']:.4f} |"
        )
        lines.append(
            f"| 지시 개수 적합/불량 이진 판정 | {bin_c['n']} | {bin_c['agree_n']} | "
            f"{bin_c['agree_pct']}% | {bin_c['kappa']:.4f} |"
        )
        disagreed = agreement["disagreed"]
        if disagreed:
            preview = ", ".join(f"#{no}({a}≠{b})" for no, a, b in disagreed[:15])
            more = f" 외 {len(disagreed) - 15}건" if len(disagreed) > 15 else ""
            lines.append("")
            lines.append(f"- 불일치 항목 ({len(disagreed)}건): {preview}{more}")
    lines.append("")

    lines.append("## 2. 검증·복구 단계별 최종 오류율 (B절반 기준)")
    lines.append("")
    lines.append(
        "| 단계 | 통과 삽화 비율 | 코드 배치 폴백 비율 | 불량 포착률 (Recall) | "
        "정상 오차단율 | 통과 삽화 중 오류율 | 최종 학생 전달 오류율 |"
    )
    lines.append("|---|---:|---:|---:|---:|---:|---:|")
    for stage_name, m in pipeline_all["stages"]:
        lines.append(
            f"| {stage_name} | {m['pass_rate_pct']}% ({m['passed_n']}/{m['n']}) | "
            f"{m['fallback_rate_pct']}% ({m['fallback_n']}/{m['n']}) | {m['recall_pct']}% | "
            f"{m['false_reject_pct']}% | {m['residual_error_pct']}% | **{m['delivered_error_pct']}%** |"
        )

    if pipeline_sure is not None and pipeline_sure["half_b_n"] > 0:
        lines.append("")
        lines.append(f"### 참고: 애매(`u`) 제외 확정 표본만 평가 (B절반 {pipeline_sure['half_b_n']}장)")
        lines.append("")
        lines.append("| 단계 | 통과 삽화 중 오류율 | 최종 학생 전달 오류율 | 불량 포착률 (Recall) | 정상 오차단율 |")
        lines.append("|---|---:|---:|---:|---:|")
        for stage_name, m in pipeline_sure["stages"]:
            lines.append(
                f"| {stage_name} | {m['residual_error_pct']}% | **{m['delivered_error_pct']}%** | "
                f"{m['recall_pct']}% | {m['false_reject_pct']}% |"
            )

    lines.append("")
    return "\n".join(lines)


def format_pending_table() -> str:
    return "\n".join(
        [
            "### 실제 발표 표 상태 (사람 2인 재채점 완료 전까지 임의 숫자 기재 금지)",
            "",
            "| 항목 | 현재 공식 상태 |",
            "|---|---|",
            "| 사람 2인 채점 일치율 (%) 및 Cohen's κ | `PENDING_HUMAN_CHECK` |",
            "| ① 검증 없음 최종 오류율 | `PENDING_HUMAN_CHECK` |",
            "| ② VLM 단독 통과 후 오류율 | `PENDING_HUMAN_CHECK` |",
            "| ③ VLM + Grounding DINO 통과 후 오류율 | `PENDING_HUMAN_CHECK` |",
            "| ④ 애매·불합격 코드 배치 폴백 적용 시 최종 전달 오류율 | `PENDING_HUMAN_CHECK` |",
        ]
    )


def run_self_test() -> int:
    """샘플 더미 데이터로 일치율(Cohen's kappa) 및 4단계 오류율·폴백 계산 로직을 단위 검증한다."""
    # 1) Cohen's kappa 수계산 검증:
    # 100개 항목 중 R1=(A:60, B:40), R2=(A:50, B:50), 실제 일치=(A=45, B=35 -> po=0.80)
    # 우연 일치 pe = 0.6*0.5 + 0.4*0.5 = 0.30 + 0.20 = 0.50
    # kappa = (0.80 - 0.50) / (1.0 - 0.50) = 0.60
    pairs_100 = ([("5", "5")] * 45) + ([("5", "u")] * 15) + ([("u", "5")] * 5) + ([("u", "u")] * 35)
    res_k = compute_cohens_kappa(pairs_100)
    assert res_k["n"] == 100, f"expected n=100, got {res_k['n']}"
    assert res_k["agree_pct"] == 80.0, f"expected 80.0%, got {res_k['agree_pct']}"
    assert abs(res_k["pe"] - 0.50) < 1e-9, f"expected pe=0.50, got {res_k['pe']}"
    assert abs(res_k["kappa_raw"] - 0.60) < 1e-9, f"expected kappa=0.60, got {res_k['kappa_raw']}"

    # 완전 일치(kappa=1.0) 경계 조건 검증
    perfect = compute_cohens_kappa([("4", "4")] * 20)
    assert perfect["agree_pct"] == 100.0 and perfect["kappa"] == 1.0

    # 2) CSV 파서 + 2인 일치율 + 4단계 파이프라인 계산 엔드투엔드 더미 검증
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        key_csv = tmp / "sheet_key.csv"
        gen_csv = tmp / "gen_log.csv"
        preds_csv = tmp / "preds.csv"
        r1_csv = tmp / "human_labels_더미1.csv"
        r2_csv = tmp / "human_labels_더미2.csv"

        # 120장 더미 구성 (종류 2개 x 60장 -> A절반 60장, B절반 60장; 교차 채점 100장)
        key_rows = []
        gen_rows = []
        pred_rows = []
        r1_rows = []
        r2_rows = []

        for idx in range(1, 121):
            no = f"{idx:03d}"
            kind = "bag" if idx <= 60 else "pencil"
            fn = f"{kind}_n5_s{idx:06d}.png"
            key_rows.append({"번호": no, "시트": "sheet_01.jpg", "칸": "1", "파일": fn})
            gen_rows.append({"file": fn, "kind": kind, "n_instructed": "5"})

            # 매 3번째는 실제 불량(6개 또는 애매 'u')으로 구성 -> 기본 불량률 약 33.3%
            if idx % 15 == 0:
                r1_val, r1_amb = "u", "Y"
            elif idx % 3 == 0:
                r1_val, r1_amb = "6", "N"
            else:
                r1_val, r1_amb = "5", "N"

            r1_rows.append(
                {"번호": no, "센개수": r1_val, "애매여부": r1_amb, "채점자": "더미1", "시각": "", "메모": ""}
            )

            # 채점자 2는 앞 100장 교차 채점 (95장 일치, 5장 불일치)
            if idx <= 100:
                r2_val = ("6" if r1_val == "5" else "5") if idx % 20 == 0 else r1_val
                r2_amb = "Y" if r2_val == "u" else "N"
                r2_rows.append(
                    {"번호": no, "센개수": r2_val, "애매여부": r2_amb, "채점자": "더미2", "시각": "", "메모": ""}
                )
            else:
                r2_rows.append(
                    {"번호": no, "센개수": "", "애매여부": "", "채점자": "", "시각": "", "메모": ""}
                )

            # VLM 예측: 불량 중 대부분을 6으로 잡지만 idx % 9 == 0 인 불량은 5로 놓침
            if r1_val == "5":
                vlm_c = "5" if idx % 19 != 0 else "4"
            else:
                vlm_c = "5" if idx % 9 == 0 else "6"

            # Grounding DINO 예측: VLM이 놓친 idx % 9 == 0 중 절반을 6으로 잡아냄 (idx % 18 == 0 만 둘 다 놓침)
            if r1_val == "5":
                det_c = "5" if idx % 11 != 0 else "4"
            else:
                det_c = "5" if idx % 18 == 0 else "6"

            pred_rows.append(
                {
                    "set": "set2",
                    "image": fn,
                    "group": kind,
                    "variant": "raw",
                    "method": "vlm-qwen3vl8b",
                    "setting": "q1",
                    "count": vlm_c,
                }
            )
            pred_rows.append(
                {
                    "set": "set2",
                    "image": fn,
                    "group": kind,
                    "variant": "raw",
                    "method": "gdino-base",
                    "setting": "b0.4_t0.2",
                    "count": det_c,
                }
            )

        def write_dict_csv(path: Path, rows: List[Dict[str, str]]) -> None:
            with open(path, "w", encoding="utf-8-sig", newline="") as fh:
                writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
                writer.writeheader()
                writer.writerows(rows)

        write_dict_csv(key_csv, key_rows)
        write_dict_csv(gen_csv, gen_rows)
        write_dict_csv(preds_csv, pred_rows)
        write_dict_csv(r1_csv, r1_rows)
        write_dict_csv(r2_csv, r2_rows)

        genlog = read_csv_rows(gen_csv)
        key_map = load_sheet_key(key_csv, genlog)
        instructed = {r["file"]: int(r["n_instructed"]) for r in genlog}
        kind_map = {r["file"]: r["kind"] for r in genlog}

        r1_labels = parse_human_csv(r1_csv, key_map)
        r2_labels = parse_human_csv(r2_csv, key_map)
        assert len(r1_labels) == 120, f"expected 120 rater1 labels, got {len(r1_labels)}"
        assert len(r2_labels) == 100, f"expected 100 rater2 labels, got {len(r2_labels)}"

        ag = evaluate_inter_rater(r1_labels, r2_labels, instructed)
        assert ag["overlap_n"] == 100
        assert ag["all_categories"]["agree_pct"] == 95.0

        preds_map = load_predictions(preds_csv)
        pipe = evaluate_four_stages(r1_labels, instructed, kind_map, preds_map)
        st = dict(pipe["stages"])

        s1 = pipe["stages"][0][1]
        s2 = pipe["stages"][1][1]
        s3 = pipe["stages"][2][1]
        s4 = pipe["stages"][3][1]

        # 불량률 단조 감소 및 코드 배치 폴백 전량 복구 불변식 검증
        assert s1["delivered_error_pct"] > s2["delivered_error_pct"] >= s3["delivered_error_pct"]
        assert s4["delivered_error_pct"] <= s3["delivered_error_pct"]
        assert s4["passed_n"] + s4["fallback_n"] == s4["n"]
        assert s4["delivered_error_pct"] == round(100.0 * s3["passed_bad_n"] / s4["n"], 1)

        md = format_markdown_report(ag, pipe, None, "더미1", "더미2")
        assert "Cohen's kappa" in md and "애매·불합격 코드 배치 폴백" in md
        assert st is not None

    # 3) 실제 저장소 set2_gen_log.csv와 결정론적 시트 번호 복원 정합성 검증
    if DEFAULT_GENLOG.exists():
        real_gen = read_csv_rows(DEFAULT_GENLOG)
        reconstructed = build_key_from_genlog(real_gen)
        assert len(reconstructed) == 320, f"expected 320 images in genlog, got {len(reconstructed)}"
        if DEFAULT_KEY.exists():
            disk_key = load_sheet_key(DEFAULT_KEY, real_gen)
            assert reconstructed == disk_key, "sheet_key.csv와 결정론적 복원 순서가 일치하지 않습니다."

    print("[SELF-TEST PASSED] 더미 단위 검증 3개 항목(Cohen's kappa, CSV·교차일치율, 4단계 폴백 오류율) 모두 통과")
    print("※ 주의: 위 단위 검증은 더미 라벨로 수식만 검증한 것이며, 실제 발표 표 숫자는 아래처럼 PENDING_HUMAN_CHECK를 유지합니다.\n")
    print(format_pending_table())
    return 0


def main(argv: Optional[Sequence[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="그림 320장 사람 2인 재채점 일치율 및 단계별 오류율 집계기")
    ap.add_argument("--rater1", type=Path, help="채점자 1 CSV 경로 (320장)")
    ap.add_argument("--rater2", type=Path, help="채점자 2 CSV 경로 (교차 100장 이상)")
    ap.add_argument("--preds", type=Path, default=DEFAULT_PREDS, help="set2_predictions.csv 경로")
    ap.add_argument("--genlog", type=Path, default=DEFAULT_GENLOG, help="set2_gen_log.csv 경로")
    ap.add_argument("--key", type=Path, default=DEFAULT_KEY, help="sheet_key.csv 경로 (없으면 genlog에서 자동 복원)")
    ap.add_argument("--vlm", default="vlm-qwen3vl8b", help="1차 VLM 방법 이름")
    ap.add_argument("--detector", default="gdino-base", help="2차 검출기 방법 이름")
    ap.add_argument("--out", type=Path, help="마크다운 보고서를 저장할 파일 경로")
    ap.add_argument("--self-test", action="store_true", help="샘플 더미 라벨로 계산 로직 단위 검증 실행")
    ap.add_argument("--pending-table", action="store_true", help="PENDING_HUMAN_CHECK 상태 표 출력")
    args = ap.parse_args(argv)

    if args.self_test:
        return run_self_test()

    if args.pending_table or args.rater1 is None:
        if args.rater1 is None and not args.pending_table:
            print("안내: --rater1 CSV가 지정되지 않아 현재 공식 상태(PENDING_HUMAN_CHECK) 표를 출력합니다.\n", file=sys.stderr)
        print(format_pending_table())
        return 0

    if not args.rater1.exists():
        print(f"오류: 채점자 1 CSV 파일을 찾을 수 없습니다: {args.rater1}", file=sys.stderr)
        return 1
    if args.rater2 is not None and not args.rater2.exists():
        print(f"오류: 채점자 2 CSV 파일을 찾을 수 없습니다: {args.rater2}", file=sys.stderr)
        return 1

    genlog_rows = read_csv_rows(args.genlog)
    key_map = load_sheet_key(args.key, genlog_rows)
    instructed = {r["file"].strip(): int(r["n_instructed"]) for r in genlog_rows}
    kind_map = {r["file"].strip(): r["kind"].strip() for r in genlog_rows}
    preds_by_method = load_predictions(args.preds)

    rater1_labels = parse_human_csv(args.rater1, key_map)
    if not rater1_labels:
        print("오류: 채점자 1 CSV에 유효한 채점 행이 없습니다.", file=sys.stderr)
        return 1

    agreement = None
    rater2_name = None
    if args.rater2 is not None:
        rater2_labels = parse_human_csv(args.rater2, key_map)
        rater2_name = args.rater2.stem
        agreement = evaluate_inter_rater(rater1_labels, rater2_labels, instructed)

    pipeline_all = evaluate_four_stages(
        rater1_labels,
        instructed,
        kind_map,
        preds_by_method,
        vlm_method=args.vlm,
        detector_method=args.detector,
    )

    sure_labels = {f: lbl for f, lbl in rater1_labels.items() if not lbl.uncertain and lbl.count is not None}
    pipeline_sure = (
        evaluate_four_stages(
            sure_labels,
            instructed,
            kind_map,
            preds_by_method,
            vlm_method=args.vlm,
            detector_method=args.detector,
        )
        if sure_labels
        else None
    )

    report_md = format_markdown_report(
        agreement=agreement,
        pipeline_all=pipeline_all,
        pipeline_sure=pipeline_sure,
        rater1_name=args.rater1.stem,
        rater2_name=rater2_name,
    )
    print(report_md)

    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(report_md, encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
