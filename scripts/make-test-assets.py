"""Generate placeholder images and test notes for test-vault/ (local only)."""
import colorsys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent / "test-vault"
img_dir = root / "images"
img_dir.mkdir(parents=True, exist_ok=True)

# name, width, height
specs = [
    ("land-01", 1200, 800), ("land-02", 1200, 800), ("land-03", 1600, 900),
    ("port-01", 800, 1200), ("port-02", 800, 1200), ("port-03", 900, 1200),
    ("sq-01", 1000, 1000), ("sq-02", 1000, 1000),
    ("pano-01", 2400, 600), ("pano-02", 2000, 500),
    ("tall-01", 600, 1400), ("wide-01", 1400, 700),
]

try:
    font_big = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 72)
    font_sm = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 36)
except OSError:
    font_big = font_sm = ImageFont.load_default()

for i, (name, w, h) in enumerate(specs):
    hue = (i * 0.083) % 1.0
    top = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(hue, 0.55, 0.95))
    bot = tuple(int(c * 255) for c in colorsys.hsv_to_rgb((hue + 0.08) % 1.0, 0.75, 0.55))
    im = Image.new("RGB", (w, h))
    px = im.load()
    for y in range(h):
        t = y / (h - 1)
        row = tuple(int(top[k] * (1 - t) + bot[k] * t) for k in range(3))
        for x in range(w):
            px[x, y] = row
    d = ImageDraw.Draw(im)
    # Focal marker (circle) off-centre at 30%,20% so cropping is visible.
    r = min(w, h) // 10
    cx, cy = int(w * 0.30), int(h * 0.20)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline="white", width=max(6, r // 8))
    # Border and diagonals show crop edges.
    d.rectangle([0, 0, w - 1, h - 1], outline="white", width=10)
    d.line([0, 0, w, h], fill=(255, 255, 255, 90), width=4)
    d.line([0, h, w, 0], fill=(255, 255, 255, 90), width=4)
    d.text((w // 2, h // 2 - 30), name, fill="white", font=font_big, anchor="mm")
    d.text((w // 2, h // 2 + 40), f"{w}x{h}  ({w / h:.2f})", fill="white", font=font_sm, anchor="mm")
    im.save(img_dir / f"{name}.jpg", quality=82)

print(f"wrote {len(specs)} images to {img_dir}")
