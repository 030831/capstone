"""
표본 1 준비: 기존 그림(worksheets/art/v5)을 실험 폴더로 복사한다. 원본 폴더는 읽기만 한다.

  set1/raw/A3-1.png   원본(흰 배경) 그대로 복사
  set1/cut/A3-1.png   배경 제거본(투명 PNG)을 흰 바탕 위에 합성한 RGB 그림
                      (검출 모델과 VLM은 투명도를 쓰지 않으므로, 활동지처럼 흰 종이 위에 놓인 모습으로 맞춘다)

  venv\\Scripts\\python.exe scripts\\prep_set1.py
"""
import shutil

from PIL import Image

from common import ART_V5, SET1_DIR, SET1_TRUTH, logger

say = logger("prep_set1")


def main():
    (SET1_DIR / "raw").mkdir(parents=True, exist_ok=True)
    (SET1_DIR / "cut").mkdir(parents=True, exist_ok=True)
    n_raw = n_cut = 0
    missing = []
    for img_id in SET1_TRUTH:
        src = sorted((ART_V5 / "raw").glob(f"{img_id}_s*.png"))
        if len(src) != 1:
            missing.append((img_id, len(src)))
            continue
        shutil.copyfile(src[0], SET1_DIR / "raw" / f"{img_id}.png")
        n_raw += 1
        cut = ART_V5 / "cut" / src[0].name
        if cut.exists():
            im = Image.open(cut).convert("RGBA")
            bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
            Image.alpha_composite(bg, im).convert("RGB").save(SET1_DIR / "cut" / f"{img_id}.png")
            n_cut += 1
    say(f"표본 1 복사: 원본 {n_raw}장, 배경 제거본 {n_cut}장, 못 찾음 {missing}")


if __name__ == "__main__":
    main()
