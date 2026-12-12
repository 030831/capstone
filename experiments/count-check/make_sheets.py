"""
가린 대조 시트 만들기: 표본 2의 그림을 무작위 순서로 섞어 001번부터 번호를 붙이고, 한 장에 3×3(9장)씩 넣는다.
시트에는 번호만 적는다. 지시한 개수·종류·자동 방법의 예측은 시트와 파일 이름 어디에도 넣지 않는다.

  venv\\Scripts\\python.exe scripts\\make_sheets.py [--out blind]

결과(--out 아래)
  sheets/sheet_01.jpg ...      시트(1800×1800 JPEG)
  key/sheet_key.csv            번호 ↔ 원래 파일 이름 (정답을 다 센 뒤에 연다)
  labels_template.csv          정답을 적을 빈 표: 번호, 센개수, 메모
"""
import argparse
import csv
import random

from PIL import Image, ImageDraw, ImageFont

from common import WORK, set2_images

SHUFFLE_SEED = 20261208
CELL, GRID = 600, 3


def font(size):
    for p in (r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\arial.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            pass
    return ImageFont.load_default()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(WORK / "blind"))
    a = ap.parse_args()
    from pathlib import Path
    out = Path(a.out)
    (out / "sheets").mkdir(parents=True, exist_ok=True)
    (out / "key").mkdir(parents=True, exist_ok=True)
    files = [p for _, _, _, p in set2_images()]
    random.Random(SHUFFLE_SEED).shuffle(files)
    f = font(44)
    key = []
    per = GRID * GRID
    for s in range(0, len(files), per):
        sheet_no = s // per + 1
        sheet = Image.new("RGB", (CELL * GRID, CELL * GRID), (255, 255, 255))
        d = ImageDraw.Draw(sheet)
        for k, p in enumerate(files[s:s + per]):
            no = s + k + 1
            x, y = (k % GRID) * CELL, (k // GRID) * CELL
            im = Image.open(p).convert("RGB")
            im.thumbnail((CELL - 8, CELL - 8), Image.LANCZOS)
            sheet.paste(im, (x + (CELL - im.width) // 2, y + (CELL - im.height) // 2))
            d.rectangle([x, y, x + CELL - 1, y + CELL - 1], outline=(150, 150, 150), width=2)
            label = f"{no:03d}"
            tw = d.textlength(label, font=f)
            d.rectangle([x + 2, y + 2, x + 14 + tw, y + 56], fill=(255, 255, 255), outline=(0, 0, 0), width=2)
            d.text((x + 8, y + 6), label, fill=(0, 0, 0), font=f)
            key.append(dict(번호=label, 시트=f"sheet_{sheet_no:02d}.jpg", 칸=k + 1, 파일=p.name))
        sheet.save(out / "sheets" / f"sheet_{sheet_no:02d}.jpg", quality=90)
    with open(out / "key" / "sheet_key.csv", "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["번호", "시트", "칸", "파일"])
        w.writeheader()
        w.writerows(key)
    with open(out / "labels_template.csv", "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["번호", "센개수", "메모"])
        for r in key:
            w.writerow([r["번호"], "", ""])
    print(f"시트 {(len(files) + per - 1) // per}장, 그림 {len(files)}장 → {out}")


if __name__ == "__main__":
    main()
