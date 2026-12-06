"""Make mobile display copies from the registered PNG masters."""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

masters = Path(__file__).resolve().parents[1] / "assets/card-prints"
destination = Path(sys.argv[1])


def prepare(card_id):
    target = destination / card_id
    target.mkdir(parents=True, exist_ok=True)
    for side in ("front", "back"):
        with Image.open(masters / card_id / (side + ".png")) as image:
            if image.size != (1000, 1400):
                raise ValueError(f"{card_id} {side} 的原稿尺寸错误")
            image = image.convert("RGB")
            image.save(target / (side + ".webp"), quality=88 if side == "front" else 92, method=4)
            if side == "front":
                image.thumbnail((240, 336), Image.Resampling.LANCZOS)
                image.save(target / "thumb.webp", quality=84, method=4)


with ThreadPoolExecutor(max_workers=5) as pool:
    list(pool.map(prepare, filter(bool, sys.stdin.read().splitlines())))
