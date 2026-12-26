#!/usr/bin/env python3
"""صور رأس الصفحة في شكل «سرج» (T-141): تُقص وتُدفّأ وتذوب أطرافها هنا، فلا قناع ولا دمج ألوان في المتصفح.
python3 scripts/make-sarj-tops.py  ← يكتب public/look/top-*.webp (شفافة الأطراف، 3 أضعاف 390×240). باسم صورة أو أكثر: يكتبها وحدها."""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/look"; OUT.mkdir(parents=True, exist_ok=True)
W, H, S = 390, 240, 3
# الاسم: الملف، العرض٪، اليسار٪، الأعلى (بكسل)، قلب، اللون، من أين يبدأ الذوبان يمينًا٪ وأين يكتمل٪
# وللصورة التي يلمس رأس خيلها حافتها: كم يُمد من خلفيتها فوقها ويمينها (بكسل من الأصل) قبل الذوبان. الخيل نفسه لا يُلمس.
# اللون: black = خلفيتها سوداء فيصير السواد شفافًا، plain = بألوانها كما هي، warm = تدفئة خفيفة
TOPS = {
  "home":    ("brand/mare.jpg", 108, -30, 32, False, "black", 70, 100),
  "horses":  ("brand/hero.jpg", 97, -16, -12, True, "plain", 34, 78),
  "finance": ("horses/bay-standing-930.webp", 120, -50, 14, True, "warm", 50, 69),
  "stock":   ("horses/grey-head-800.webp", 66, -14, 26, True, "warm", 37, 52),
  "services": ("horses/bay-trot-1280.webp", 84, -4, 60, True, "warm", 40, 66),
  "owner":   ("horses/bay-trot-1280.webp", 106, -33, 26, False, "warm", 52, 72),
  # الدليل: خيل لا يتكرر في رأس صفحة أخرى، ووجهه كامل، وهو نفسه في الجوال والويب (T-155)
  "directory": ("horses/grey-standing-448.webp", 74, -10, 0, False, "warm", 48, 62, 62, 90),
}
def extend(im, up, right):
    """يمد أول الصفوف إلى أعلى وآخر الأعمدة يمينًا."""
    page = Image.new("RGB", (im.width + right, im.height + up))
    page.paste(im.crop((0, 0, im.width, 10)).resize((im.width, up)), (0, 0)); page.paste(im, (0, up))
    page.paste(page.crop((im.width - 8, 0, im.width, page.height)).resize((right, page.height)), (im.width, 0)); return page
def ramp(size, a, b, turn=False):
    """قناع: 255 حتى a٪ من العرض ثم ينزل إلى 0 عند b٪. turn: من أعلى، 0 عند a٪ ويكتمل عند b٪."""
    n = size[1] if turn else size[0]; line = Image.new("L", (n, 1))
    for x in range(n):
        p = min(1, max(0, (100 * x / n - a) / (b - a))); line.putpixel((x, 0), round(255 * (p if turn else 1 - p)))
    return (line.transpose(Image.ROTATE_270) if turn else line).resize(size)
for name, (src, width, left, top, flip, tone, a, b, *more) in TOPS.items():
    if sys.argv[1:] and name not in sys.argv[1:]: continue
    im = Image.open(ROOT / "public" / src).convert("RGB")
    if more: im = extend(im, *more)
    if flip: im = ImageOps.mirror(im)
    w = round(W * S * width / 100); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    page = Image.new("RGB", (W * S, H * S)); at = (round(W * S * left / 100), top * S); page.paste(im, at)
    alpha = Image.new("L", page.size, 0); alpha.paste(255, (at[0], at[1], at[0] + w, at[1] + im.height))
    if tone == "black": alpha = ImageChops.multiply(alpha, page.convert("L").point(lambda v: 0 if v < 14 else min(255, (v - 14) * 6)))
    if tone == "warm": page = ImageChops.multiply(page, Image.new("RGB", page.size, (0xD8, 0xBD, 0xA5)))
    alpha = ImageChops.multiply(alpha, ramp(page.size, a, b))
    if tone != "black": first = max(0, 100 * top / H); alpha = ImageChops.multiply(alpha, ramp(page.size, first, first + 26, turn=True))
    page.putalpha(alpha); f = OUT / f"top-{name}.webp"; page.save(f, "WEBP", quality=74, method=4)
    print(f.name, page.size, f.stat().st_size // 1024, "KB")
