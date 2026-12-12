"""
검수 시트(맥북, PIL).
  python3 experiments/visual-pipeline/make_sheets.py <cards_state.json> <raw_png 폴더> <시트 출력 폴더>

1) tier1_review_*.png : 근거별 [상황 삽화 | 정답 시범 삽화 | 그림 보기 카드 3장(1수준만)] — 최종 채택본, 실패는 마지막 시도에 FAIL 표시
2) blind_sheet_*.png + blind_key.json + blind_questions.json : 어블레이션 45장(A·B·C 첫 시도)을 Arm 을 숨기고 섞은 번호판
   (독립 판정자는 blind_questions.json 의 번호별 3지선다만 보고 고른다. Arm 정답 키는 blind_key.json 에만 있다)
"""
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent


def font(size):
    for p in ("/System/Library/Fonts/AppleSDGothicNeo.ttc", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


def final_att(r):
    atts = [a for a in r["attempts"] if "gate" in a]
    passed = [a for a in atts if a["gate"]["pass"]]
    return (passed[-1] if passed else atts[-1]), bool(passed)


def tile(raw, a, ok, label, cell):
    im = Image.open(raw / a["file"].replace("out/", "", 1).replace("out\\", "", 1).replace("\\", "/")).convert("RGB")
    im.thumbnail((cell, cell))
    t = Image.new("RGB", (cell, cell + 44), "white")
    t.paste(im, ((cell - im.width) // 2, 44))
    d = ImageDraw.Draw(t)
    d.text((6, 4), label, fill="black", font=font(18))
    d.text((6, 24), f"a{a['attempt']} " + ("PASS" if ok else "FAIL " + ",".join(k[:-3] for k in ("ocr_ok", "person_ok", "target_ok", "vlm_ok", "harm_ok") if not a["gate"].get(k, True))),
           fill=(0, 110, 0) if ok else (180, 0, 0), font=font(16))
    return t


def main():
    st = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    raw, out = Path(sys.argv[2]), Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    jobs = st["jobs"]
    vmap = json.loads((ROOT / "src/ui/picture/fact_visual_map.json").read_text(encoding="utf-8"))
    facts = sorted({j["spec"]["fact"] for j in jobs.values() if j["spec"]["group"] == "tier1" and j["spec"]["kind"] != "card"})
    cell = 300
    rows = []
    for fid in facts:
        tiles = []
        for kind in ("scene", "model"):
            a, ok = final_att(jobs[f"{kind}_{fid}"])
            tiles.append(tile(raw, a, ok, f"{fid} {kind}", cell))
        e = vmap["facts"][fid]
        for o in e.get("optionCards", []):
            if o["cardId"] in jobs:
                a, ok = final_att(jobs[o["cardId"]])
                tiles.append(tile(raw, a, ok, ("O " if o["correct"] else "X ") + o["label"], cell))
        rows.append(tiles)
    per = 4
    for s in range(0, len(rows), per):
        chunk = rows[s:s + per]
        sheet = Image.new("RGB", (cell * 5, (cell + 44) * len(chunk)), (235, 235, 235))
        for i, tiles in enumerate(chunk):
            for j, t in enumerate(tiles):
                sheet.paste(t, (j * cell, i * (cell + 44)))
        sheet.save(out / f"tier1_review_{s // per + 1}.png")

    # 블라인드 어블레이션 번호판
    items = []
    for fid in sorted({j["spec"]["fact"] for j in jobs.values() if j["spec"].get("arm")}):
        for arm, jid in (("A", f"armA_{fid}"), ("B", f"armB_{fid}"), ("C", f"scene_{fid}")):
            a = jobs[jid]["attempts"][0]
            items.append({"arm": arm, "fact": fid, "file": a["file"], "vlm": jobs[jid]["spec"]["vlm"]})
    items.sort(key=lambda x: hashlib.sha256(f"blind|{x['arm']}|{x['fact']}".encode()).hexdigest())
    key, qs = {}, {}
    for n, it in enumerate(items, 1):
        key[str(n)] = {"arm": it["arm"], "fact": it["fact"], "correct": it["vlm"]["correct"]}
        qs[str(n)] = {"A": it["vlm"]["options"][0], "B": it["vlm"]["options"][1], "C": it["vlm"]["options"][2]}
    bc = 340
    for s in range(0, len(items), 15):
        chunk = items[s:s + 15]
        sheet = Image.new("RGB", (bc * 5, (bc + 30) * 3), "white")
        d = ImageDraw.Draw(sheet)
        for i, it in enumerate(chunk):
            im = Image.open(raw / it["file"].replace("out/", "", 1).replace("out\\", "", 1).replace("\\", "/")).convert("RGB")
            im.thumbnail((bc - 6, bc - 6))
            x, y = (i % 5) * bc, (i // 5) * (bc + 30)
            sheet.paste(im, (x + 3, y + 30))
            d.text((x + 6, y + 4), f"#{s + i + 1}", fill="black", font=font(22))
        sheet.save(out / f"blind_sheet_{s // 15 + 1}.png")
    (out / "blind_key.json").write_text(json.dumps(key, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "blind_questions.json").write_text(json.dumps(qs, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"tier1 시트 {len(range(0, len(rows), per))}장, 블라인드 시트 {len(range(0, len(items), 15))}장")


if __name__ == "__main__":
    main()
