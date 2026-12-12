"""
시각 카드 전수 검수 갤러리(브라우저용 HTML 1장).
  python3 experiments/visual-pipeline/make_inspection_sheet.py <M1_work 폴더>

만드는 것: experiments/visual-pipeline/visual_inspection_sheet.html
  1) 40개 근거별 [상황 삽화 | 그림 보기 카드(1수준) 또는 정답 어구(2수준) | 정답 시범 삽화] + 게이트 판정
  2) 잠근 앵커와 편집 시험(프로브) 12장
  3) 3-Arm 어블레이션 비교(같은 장면 15개 × 글 없이 생성 / 글로 외형 고정 / 앵커 참조 편집)
앱 그림은 public/art/cards/*.webp 를 상대 경로로 가리킨다(복사하지 않음).
앵커 후보·프로브·어블레이션 원본 PNG 는 저장소 밖(M1_work)에 있으므로 작은 webp 썸네일을 sheets/inspect/ 에 만든다.
"""
import html
import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
M1 = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent.parent / "logs/thursday-marathon/M1_work"
RAW = M1 / "raw_png"
THUMB = HERE / "sheets" / "inspect"
THUMB.mkdir(parents=True, exist_ok=True)

fmap = json.loads((ROOT / "src/ui/picture/fact_visual_map.json").read_text(encoding="utf-8"))
man = json.loads((ROOT / "src/ui/picture/visual_cards_manifest.json").read_text(encoding="utf-8"))
lock = json.loads((HERE / "anchor.lock.json").read_text(encoding="utf-8"))
anchor_st = json.loads((HERE / "results/state/anchor.json").read_text(encoding="utf-8"))
seed = {f["factId"]: f for f in json.loads((ROOT / "server/src/main/resources/seed/seed_facts.json").read_text(encoding="utf-8"))}
judge = json.loads((HERE / "results/independent_judge_scored.json").read_text(encoding="utf-8"))
E = html.escape


def thumb(src, name, size=320):
    dst = THUMB / f"{name}.webp"
    if not dst.exists():
        im = Image.open(src).convert("RGB")
        im.thumbnail((size, size))
        im.save(dst, "WEBP", quality=80)
    return f"sheets/inspect/{dst.name}"


def gate_line(c):
    if not c:
        return '<div class="g bad">기록 없음</div>'
    if c["status"] != "gate_passed":
        lg = c.get("lastGate") or {}
        why = [k for k, lab in (("ocr_ok", "글자"), ("person_ok", "사람"), ("target_ok", "물체"), ("vlm_ok", "의미"), ("harm_ok", "유해")) if lg.get(k) is False]
        return f'<div class="g bad">안전 SVG로 대체 · {c["attempts"]}회 실패({", ".join(why) or "?"})</div>'
    g = c["gateScores"]
    bits = [f'시도 {c["attempts"]}회', f'의미 {g["vlmAnswer"]}={g["vlmCorrect"]}']
    if g.get("target") is not None:
        bits.append(f'물체 {g["target"]:.2f}')
    if c["kind"] != "card":
        bits.append(f'사람 {g["person"]:.2f}')
        if g.get("clipPersonCosToAnchor") is not None:
            bits.append(f'앵커 유사 {g["clipPersonCosToAnchor"]:.2f}')
    if g.get("ocrChars"):
        bits.append(f'OCR "{E(g["ocrChars"])}"→2차 확인 글자 없음')
    rev = f'<div class="g rev">다시 그림: {E(c["revisionReason"])}</div>' if c.get("revisionReason") else ""
    return f'<div class="g ok">{" · ".join(bits)}</div>{rev}'


def img_cell(cid, label, big=False):
    c = man["cards"].get(cid)
    cls = "cell big" if big else "cell"
    if c and c["status"] == "gate_passed":
        pic = f'<img loading="lazy" src="../../public{c["image"]}" alt="{E(label)}">'
    else:
        pic = '<div class="fb">그림 없음<br>(안전 SVG 대체)</div>'
    return f'<figure class="{cls}">{pic}<figcaption><b>{E(label)}</b>{gate_line(c)}</figcaption></figure>'


# ---------------------------------------------------------------- 1) 40개 근거
rows = []
for fid in sorted(fmap["facts"], key=lambda k: (fmap["facts"][k]["tier"], k)):
    e = fmap["facts"][fid]
    s = seed[fid]
    mid = ""
    if e["picturableLevel"] == 1:
        mid = "".join(img_cell(o["cardId"], ("✔ " if o["correct"] else "") + o["label"]) for o in e["optionCards"])
        q = e["questionShort"]
    else:
        mid = (f'<div class="l2"><div class="l2h">2수준(짧은 글 + 음성)</div><div class="l2p">정답 어구: “{E(e["correctShortPhrase"])}”</div>'
               f'<div class="l2r">그림 보기로 만들지 않은 이유: {E(e["level2Reason"])}</div></div>')
        q = s["safeActionHint"]
    rows.append(f'''<section class="fact" id="{fid}">
<h3><span class="tag t{e["tier"]}">Tier-{e["tier"]}</span><span class="tag l{e["picturableLevel"]}">{e["picturableLevel"]}수준</span>{fid} — {E(q)}</h3>
<p class="src">근거: {E(s["factText"])} <i>({E(s["sourceOrg"])})</i></p>
<div class="row">{img_cell(e["sceneCardId"], "상황 삽화(행동 전)", True)}<div class="mid">{mid}</div>{img_cell(e["modelingCardId"], "정답 시범 삽화(정답 후에만)", True)}</div>
</section>''')

# ---------------------------------------------------------------- 2) 앵커·프로브
probe_label = {"p1_pose": "탁자 아래 웅크리기", "p2_scene": "복도에 서 있기", "p3_interact": "어른에게 도움 요청"}
anchor_rows = []
locked = lock["file"].split("/")[-1].replace(".png", "")
for k in anchor_st["top4"]:
    c = anchor_st["candidates"][k]
    sc = anchor_st["probe_scores"][k]
    cells = [f'<figure class="cell"><img src="{thumb(RAW / "anchor" / f"{k}.png", k)}" alt="{k}"><figcaption><b>원본 {k}</b>'
             f'<div class="g">시험 통과 {sc["probe_pass_rate"]:.2f} · 점수 {sc["score"]:.3f}</div></figcaption></figure>']
    for pid, lab in probe_label.items():
        p = anchor_st["probes"][f"{k}__{pid}"]
        g = p["gate"]
        cells.append(f'<figure class="cell"><img src="{thumb(RAW / "anchor_probe" / f"{k}__{pid}.png", f"{k}__{pid}")}" alt="{lab}">'
                     f'<figcaption><b>{lab}</b><div class="g {"ok" if g["pass"] else "bad"}">{"통과" if g["pass"] else "불합격"} · 옷색 {g["color_torso_cos"]:.2f} · 인물 {g["clip_person_cos"]:.2f}</div></figcaption></figure>')
    anchor_rows.append(f'<div class="arow{" locked" if k == locked else ""}"><div class="alab">{"🔒 잠근 앵커" if k == locked else "후보"}</div><div class="row">{"".join(cells)}</div></div>')

# ---------------------------------------------------------------- 3) 3-Arm 어블레이션
import csv
abl = {}
with open(HERE / "results/ablation_rows.csv", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        if r["arm"] in ("A", "B", "C"):
            abl.setdefault(r["fact"], {})[r["arm"]] = r
arm_name = {"A": "A 글 없이 생성", "B": "B 글로 외형 고정", "C": "C 앵커 참조 편집"}
abl_rows = []
for fid in sorted(abl):
    cells = []
    for arm in "ABC":
        r = abl[fid][arm]
        sub = {"A": "ablation", "B": "ablation", "C": "tier1"}[arm]
        fn = r["file"].replace("\\", "/").split("/")[-1]
        j = judge.get(f"{arm}|{fid}")
        jtxt = "독립 판정: 상황 맞음" if j is True else ("독립 판정: 상황 틀림" if j is False else "")
        cells.append(f'<figure class="cell"><img src="{thumb(RAW / sub / fn, f"abl_{arm}_{fid}")}" alt="{arm_name[arm]}">'
                     f'<figcaption><b>{arm_name[arm]}</b><div class="g">앵커 유사 {(format(float(r["clip_person_cos"]), ".2f") if r["clip_person_cos"] else "인물 미검출")} · {jtxt}</div></figcaption></figure>')
    abl_rows.append(f'<div class="arow"><div class="alab">{fid}</div><div class="row">{"".join(cells)}</div></div>')

# ---------------------------------------------------------------- 요약
cnt = man["counts"]
facts = fmap["facts"]
need = set()
for e in facts.values():
    need |= {e["sceneCardId"], e["modelingCardId"]} | {o["cardId"] for o in e.get("optionCards", [])}
passed = [c for c in need if man["cards"].get(c, {}).get("status") == "gate_passed"]
fb = [c for c in need if man["cards"].get(c, {}).get("status") == "fallback_svg"]
missing = [c for c in need if c not in man["cards"]]
n1 = sum(1 for e in facts.values() if e["picturableLevel"] == 1)

doc = f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>늘봄 시각 카드 전수 검수 갤러리</title>
<style>
body{{font-family:-apple-system,"Apple SD Gothic Neo",sans-serif;margin:0;background:#f4f5f7;color:#1f2329}}
header{{background:#fff;padding:20px 28px;border-bottom:1px solid #e3e5e8;position:sticky;top:0;z-index:2}}
h1{{margin:0 0 6px;font-size:22px}} h2{{margin:36px 28px 12px;font-size:19px}} .sum{{font-size:14px;line-height:1.7}}
nav a{{margin-right:14px;font-size:14px}}
.fact,.arow{{background:#fff;margin:12px 28px;padding:14px 16px;border-radius:10px;border:1px solid #e3e5e8}}
.arow.locked{{border:2px solid #3182f6}} .alab{{font-weight:700;margin-bottom:8px}}
h3{{margin:0 0 4px;font-size:16px}} .src{{margin:0 0 10px;font-size:12.5px;color:#5b6270}}
.tag{{display:inline-block;font-size:11px;padding:2px 7px;border-radius:9px;margin-right:6px;background:#eef0f3}}
.tag.t2{{background:#e7f0ff}} .tag.l1{{background:#e6f6ee}} .tag.l2{{background:#fff3e0}}
.row{{display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap}} .mid{{display:flex;gap:10px;flex:1;min-width:300px}}
.cell{{margin:0;width:170px}} .cell.big{{width:260px}} .cell img{{width:100%;border-radius:8px;border:1px solid #e3e5e8;display:block}}
figcaption{{font-size:12px;margin-top:4px}} .g{{color:#5b6270;margin-top:2px}} .g.ok{{color:#1b7f4a}} .g.bad{{color:#b3261e;font-weight:600}} .g.rev{{color:#8a5a00}}
.fb{{aspect-ratio:1;display:flex;align-items:center;justify-content:center;text-align:center;background:#fafafa;border:2px dashed #c9ccd1;border-radius:8px;color:#5b6270;font-size:13px}}
.l2{{background:#fffaf2;border:1px solid #f1dfc0;border-radius:8px;padding:12px;flex:1}} .l2h{{font-weight:700;margin-bottom:6px}} .l2p{{font-size:15px;margin-bottom:6px}} .l2r{{font-size:12.5px;color:#5b6270}}
</style></head><body>
<header><h1>늘봄 생활·안전 시각 카드 전수 검수 갤러리</h1>
<div class="sum">40개 근거(그림 보기 1수준 {n1}개 / 짧은 글+음성 2수준 {40 - n1}개)에 필요한 그림 {len(need)}장 중 <b>자동 검수 통과 {len(passed)}장</b>, 안전 SVG 대체 {len(fb)}장, 기록 없음 {len(missing)}장.
모든 상황·시범 삽화는 잠근 원본 앵커 1장(sha256 {lock["sha256"][:12]}…)만 참조해 편집했다. Tier-2는 자동 검수 통과분도 Claude가 한 장씩 열어 보고 내용이 틀린 12장과 4회 불합격 3장을 프롬프트를 고쳐 다시 그렸다(갈색 글씨 “다시 그림”). 팀원(사람) 확인은 아직 하지 않았다.</div>
<nav><a href="#facts">1. 40개 근거</a><a href="#anchor">2. 앵커·편집 시험</a><a href="#ablation">3. 3-Arm 비교</a></nav></header>
<h2 id="facts">1. 40개 근거별 [상황 삽화 | 그림 보기 카드 | 정답 시범 삽화]</h2>
<p style="margin:0 28px;font-size:13px;color:#5b6270">✔ 표시가 정답 카드(서버가 슬롯 고정). 상황 삽화는 정답 행동을 미리 보여 주지 않아야 하고, 시범 삽화는 학생이 정답을 맞힌 뒤에만 내려간다.</p>
{"".join(rows)}
<h2 id="anchor">2. 잠근 앵커와 편집 시험 12장(상위 후보 4장 × 편집 3종)</h2>
{"".join(anchor_rows)}
<h2 id="ablation">3. 3-Arm 어블레이션(같은 장면 15개, 각 방식의 첫 생성)</h2>
<p style="margin:0 28px;font-size:13px;color:#5b6270">앵커 유사 = 인물 영역 CLIP 코사인(1에 가까울수록 앵커와 같은 인물). 독립 판정 = 방식을 숨긴 번호판으로 AI 판정자(fable-worker)가 상황을 맞혔는지.</p>
{"".join(abl_rows)}
</body></html>
'''
(HERE / "visual_inspection_sheet.html").write_text(doc, encoding="utf-8")
print(json.dumps({"need": len(need), "passed": len(passed), "fallback": len(fb), "missing": len(missing), "thumbs": len(list(THUMB.glob("*.webp")))}, ensure_ascii=False))
