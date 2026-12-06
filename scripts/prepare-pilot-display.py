"""Make mobile display copies from the registered PNG masters."""
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

masters = Path(__file__).resolve().parents[1] / "assets/card-prints"
destination = Path(sys.argv[1])


@lru_cache(maxsize=2)
def silhouette(radius):
    # The v1.4 print uses a 34 px paper corner and a 42 px foil corner at 1000 px.
    # Sample only the curved edge at high resolution. The interior stays opaque.
    side = radius * 8
    corner = Image.new("L", (side, side))
    ImageDraw.Draw(corner).ellipse((0, 0, 2 * side - 1, 2 * side - 1), fill=255)
    corner = corner.resize((radius, radius), Image.Resampling.BOX)
    mask = Image.new("L", (1000, 1400), 255)
    mask.paste(corner, (0, 0))
    mask.paste(corner.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (1000 - radius, 0))
    mask.paste(corner.transpose(Image.Transpose.FLIP_TOP_BOTTOM), (0, 1400 - radius))
    mask.paste(corner.transpose(Image.Transpose.ROTATE_180), (1000 - radius, 1400 - radius))
    return mask


def prepare(entry):
    card_id, rarity = entry.split("\t")
    mask = silhouette(34 if rarity == "N" else 42)
    target = destination / card_id
    target.mkdir(parents=True, exist_ok=True)
    for side in ("front", "back"):
        with Image.open(masters / card_id / (side + ".png")) as image:
            if image.size != (1000, 1400):
                raise ValueError(f"{card_id} {side} 的原稿尺寸错误")
            image = image.convert("RGBA")
            image.putalpha(ImageChops.darker(image.getchannel("A"), mask))
            image.save(target / (side + ".webp"), quality=88 if side == "front" else 92, method=4)
            if side == "front":
                image.thumbnail((240, 336), Image.Resampling.LANCZOS)
                image.save(target / "thumb.webp", quality=84, method=4)


with ThreadPoolExecutor(max_workers=5) as pool:
    list(pool.map(prepare, filter(bool, sys.stdin.read().splitlines())))
