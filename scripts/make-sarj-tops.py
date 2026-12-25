#!/usr/bin/env python3
"""صور رأس الصفحة في شكل «سرج» (T-141): تُقص وتُدفّأ وتذوب أطرافها هنا، فلا قناع ولا دمج ألوان في المتصفح.
python3 scripts/make-sarj-tops.py  ← يكتب public/look/top-*.webp (شفافة الأطراف، 3 أضعاف 390×240)."""
from pathlib import Path
from PIL import Image, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/look"; OUT.mkdir(parents=True, exist_ok=True)
W, H, S = 390, 240, 3
# الاسم: الملف، العرض٪، اليسار٪، الأعلى (بكسل)، قلب، اللون، من أين يبدأ الذوبان يمينًا٪ وأين يكتمل٪
# اللون: black = خلفيتها سوداء فيصير السواد شفافًا، sepia = خلفية ملوّنة تتحول لبني القهوة، warm = تدفئة خفيفة
TOPS = {
  "home":    ("brand/mare.jpg", 108, -30, 32, False, "black", 70, 100),
  "horses":  ("brand/hero.jpg", 97, -10, -12, True, "sepia", 40, 80),
  "finance": ("horses/bay-standing-930.webp", 120, -16, 14, False, "warm", 46, 86),
  "stock":   ("horses/grey-head-800.webp", 84, -8, -12, False, "warm", 34, 74),
  "owner":   ("horses/bay-trot-1280.webp", 106, -33, 26, False, "warm", 52, 72),
}
def ramp(size, a, b, turn=False):
    """قناع: 255 حتى a٪ من العرض ثم ينزل إلى 0 عند b٪. turn: من أعلى، 0 عند a٪ ويكتمل عند b٪."""
    n = size[1] if turn else size[0]; line = Image.new("L", (n, 1))
    for x in range(n):
        p = min(1, max(0, (100 * x / n - a) / (b - a))); line.putpixel((x, 0), round(255 * (p if turn else 1 - p)))
    return (line.transpose(Image.ROTATE_270) if turn else line).resize(size)
for name, (src, width, left, top, flip, tone, a, b) in TOPS.items():
    im = Image.open(ROOT / "public" / src).convert("RGB")
    if flip: im = ImageOps.mirror(im)
    w = round(W * S * width / 100); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    page = Image.new("RGB", (W * S, H * S)); at = (round(W * S * left / 100), top * S); page.paste(im, at)
    alpha = Image.new("L", page.size, 0); alpha.paste(255, (at[0], at[1], at[0] + w, at[1] + im.height))
    if tone == "black": alpha = ImageChops.multiply(alpha, page.convert("L").point(lambda v: 0 if v < 14 else min(255, (v - 14) * 6)))
    if tone == "sepia": page = Image.blend(page, ImageOps.colorize(page.convert("L"), "#1C110A", "#EAD8C4", mid="#7E5C41"), 0.86)
    if tone == "warm": page = ImageChops.multiply(page, Image.new("RGB", page.size, (0xD8, 0xBD, 0xA5)))
    alpha = ImageChops.multiply(alpha, ramp(page.size, a, b))
    if tone != "black": first = max(0, 100 * top / H); alpha = ImageChops.multiply(alpha, ramp(page.size, first, first + 26, turn=True))
    page.putalpha(alpha); f = OUT / f"top-{name}.webp"; page.save(f, "WEBP", quality=74, method=4)
    print(f.name, page.size, f.stat().st_size // 1024, "KB")
