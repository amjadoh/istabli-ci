#!/usr/bin/env python3
# إسطبلي (الجولة ٢٨): يولّد صور هوية «إسطبلي / Stably» المعتمدة (١ ديسمبر) بالمقاسات المستعملة فعلًا، من مصادرها في
# design/identity/stably (نُسخت من dl/هوية-Stably: الشعار الفاتح والداكن، والعلامة بلا كتابة، وأيقونات التطبيق الكريمية).
# يُشغَّل يدوياً عند تغيير الهوية فقط (يحتاج مكتبتي Pillow وnumpy):  python3 scripts/make-identity-assets.py
#   - public/brand: الشعار الكامل (logo-light/dark.webp) للمواضع الكبيرة، والعلامة بلا كتابة (mark-light/dark.webp) لما دون ٦٤ بكسل
#     ولدوائر العلامة الصغيرة، وصورة معاينة الرابط (stably-og.jpg).
#   - public/icons: أيقونات التطبيق والموقع كما اعتُمدت (الكريمية في الوضعين).
#   - android-native: أيقونات المشغّل (المتكيفة والقديمة والدائرية) وشاشة الفتح (كريمي بالعلامة الفاتحة، وقهوة بالداكنة ليلًا).
#   - android (الغلاف القديم): أيقوناته، وعلامة شاشة كلمة العرض (الداكنة لأن الشاشة بلون القهوة).
#   - إسطبلي (الجولة ٣٠): أيقونة تبويب المتصفح (favicon) من العلامة وحدها بلا كتابة: public/favicon.ico (١٦ و٣٢ و٤٨)
#     وpublic/icons/favicon-16|32|48.png. لتوليدها وحدها دون لمس بقية الصور المعتمدة:  python3 scripts/make-identity-assets.py favicon
from pathlib import Path
import shutil
import sys
from PIL import Image, ImageDraw, ImageFilter

sys.stdout.reconfigure(encoding="utf-8")

root = Path(__file__).resolve().parent.parent
src = root / "design/identity/stably"
brand = root / "public/brand"
icons = root / "public/icons"
native = root / "android-native/app/src/main/res"
legacy = root / "android/app/src/main/res"
densities = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def rgb(path):
    return Image.open(path).convert("RGB")


def hexcolor(pixel):
    return "#%02X%02X%02X" % pixel[:3]


# إسطبلي (الجولة ٣٠): أيقونة التبويب. كانت icon-32/64 (الشعار كله مصغّرًا) فتظهر لطخة لا تُقرأ.
# الآن العلامة الداكنة (الحصان الفاتح داخل الحذوة على لون القهوة) مقصوصة بإحكام حول الحذوة لتملأ المربع، لأن الحصان الفاتح
# على القهوة أوضح بكثير في ١٦ بكسل من الحصان الفاتح على الكريمي، ويُقرأ في شريط تبويبات فاتح وداكن.
# لكل مقاس صورته: تصغير على مرحلتين، ثم تباين أعلى بعيدًا عن لون الخلفية (فيبقى لون القهوة كما هو تمامًا)، ثم حدّة خفيفة،
# وزوايا مستديرة شفافة. لا ذهبي: الألوان من العلامة المعتمدة نفسها.
FAVICON_SIZES = (16, 32, 48)


def favicon_image(size):
    import numpy as np
    mark = rgb(src / "mark-dark-1024.webp")
    px = np.asarray(mark, dtype=np.int32)
    bg = px[4, 4]
    # حدود الحذوة والحصان (كل ما يبتعد عن الخلفية)، ثم مربع حولها بهامش ٨ بكسل من ١٠٢٤.
    ys, xs = np.where(np.abs(px - bg).max(axis=2) > 40)
    side = max(xs.max() - xs.min(), ys.max() - ys.min()) + 16
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    box = tuple(round(v) for v in (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2))
    crop = mark.crop(box).resize((size * 4, size * 4), Image.LANCZOS)
    # تباين حول لون الخلفية: الخلفية ثابتة، والحصان والحذوة أفتح (١٫٤ أضعاف بعدهما عنها).
    arr = np.asarray(crop, dtype=np.float64)
    arr = np.clip(bg + (arr - bg) * 1.4, 0, 255).round().astype(np.uint8)
    small = Image.fromarray(arr, "RGB").resize((size, size), Image.LANCZOS)
    small = small.filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=0))
    # التصغير والحدّة يدفعان الخلفية تحت لون القهوة قليلًا (أسود تقريبًا)؛ لا شيء أغمق من لون الخلفية المعتمد.
    small = Image.fromarray(np.maximum(np.asarray(small), bg.astype(np.uint8)), "RGB")
    # زوايا مستديرة (نصف قطر ١٨٪) بقناع مرسوم بأربعة أضعاف المقاس ثم مصغّر، فتكون الحواف ناعمة.
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=round(size * 4 * 0.18), fill=255)
    out = small.convert("RGBA")
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def make_favicons():
    icons.mkdir(parents=True, exist_ok=True)
    images = [favicon_image(size) for size in FAVICON_SIZES]
    for size, image in zip(FAVICON_SIZES, images):
        image.save(icons / f"favicon-{size}.png", optimize=True)
    # ملف ico واحد فيه المقاسات الثلاثة بصورها المضبوطة (لا يصغّرها Pillow من صورة واحدة).
    images[-1].save(root / "public/favicon.ico", format="ICO", sizes=[(s, s) for s in FAVICON_SIZES], append_images=images[:-1])
    print("✓ أيقونة التبويب: public/favicon.ico و public/icons/favicon-16|32|48.png")


# إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار المعتمد الكامل وابغاه واضح وبجودة عالية»): الشعار الكامل للموقع
# (الحصان في الحذوة و«إسطبلي» و«STABLY») من الأصل المعتمد بأعلى دقة (١٢٥٤ بكسل، design/identity/stably/logo-*-1254.webp،
# منسوخ من dl/هوية-Stably). مقصوص حول الرسم بهامش صغير حتى يظهر بأكبر حجم في مكانه، وبخلفية شفافة فلا يظهر مربعه،
# وبارتفاع ٧٢٠ بكسل يكفي لعرضه حتى ٢٤٠ بكسل بكثافة شاشة ٣.  لتوليده وحده:  python3 scripts/make-identity-assets.py site-logo
# إسطبلي (الجولة ٣٠، طلب أمجد «في الويب الشعار مقصوص وفي التطبيق ماعدلت الشعار»): صار هو الشعار في كل موضع بالتطبيق والموقع،
# وحُذفت «علامة الموقع» (site-mark-*.webp: الحصان والحذوة مقصوصين تحتهما بخط) لأن أمجد رآها شعارًا مقصوصًا.
SITE_LOGO_HEIGHT = 720


def site_logo_image(theme):
    import numpy as np
    logo = rgb(src / f"logo-{theme}-1254.webp")
    px = np.asarray(logo, dtype=np.int32)
    bg = np.median(px[:12, :12].reshape(-1, 3), axis=0)
    ys, xs = np.where(np.abs(px - bg).max(axis=2) > 30)
    m = 14
    box = (max(0, xs.min() - m), max(0, ys.min() - m), min(logo.width, xs.max() + m), min(logo.height, ys.max() + m))
    crop = logo.crop(box)
    width = round(crop.width * SITE_LOGO_HEIGHT / crop.height)
    small = crop.resize((width, SITE_LOGO_HEIGHT), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=0.7, percent=45, threshold=0))
    p = np.asarray(small, dtype=np.float64)
    alpha = np.clip((np.abs(p - bg).max(axis=2) - 8) / (40 - 8), 0, 1)
    safe = np.where(alpha > 0, alpha, 1)[..., None]
    color = np.clip(bg + (p - bg) / safe, 0, 255)
    return Image.fromarray(np.dstack([color, alpha * 255]).round().astype(np.uint8), "RGBA")


def make_site_logos():
    brand.mkdir(parents=True, exist_ok=True)
    for theme in ("light", "dark"):
        site_logo_image(theme).save(brand / f"site-logo-{theme}.webp", "WEBP", quality=90, alpha_quality=100, method=6)
    print("✓ الشعار الكامل: public/brand/site-logo-light|dark.webp")


if sys.argv[1:] == ["favicon"]:
    make_favicons()
    sys.exit(0)
if sys.argv[1:] == ["site-logo"]:
    make_site_logos()
    sys.exit(0)


# ١) public/brand
brand.mkdir(parents=True, exist_ok=True)
# الشعار الكامل يوضع على خلفية الصفحة نفسها (شاشة الفتح، اختيار الإسطبل)، فتُزاح ألوانه حتى تطابق خلفيته لون الصفحة
# في brand.json تمامًا ولا يظهر مربعه. الكريمي صار أفتح (#FAF6F1، قرار أمجد ١ ديسمبر)، فالإزاحة في الفاتح أكبر من قبل،
# ولذلك تُوزن بقرب البكسل من لون الخلفية: الخلفية والدرجات الفاتحة تُزاح كلها، والحصان والكتابة الداكنة تبقى كما هي تقريبًا.
PAPER = {"light": (0xFA, 0xF6, 0xF1), "dark": (0x1E, 0x14, 0x0D)}


def on_paper(image, theme):
    w, h = image.size
    corners = [image.getpixel(p) for p in ((4, 4), (w - 5, 4), (4, h - 5), (w - 5, h - 5))]
    bg = tuple(sorted(c[i] for c in corners)[len(corners) // 2] for i in range(3))
    delta = tuple(t - b for t, b in zip(PAPER[theme], bg))
    shifted = Image.merge("RGB", [band.point(lambda v, d=d: max(0, min(255, v + d))) for band, d in zip(image.split(), delta)])
    # وزن الإزاحة: ١ عند لون الخلفية، ويقل إلى ٠ كلما ابتعدت إضاءة البكسل عنها (بعد ٩٦ درجة).
    base = sum(bg) / 3
    weight = image.convert("L").point(lambda v: max(0, min(255, round(255 * (1 - abs(v - base) / 96)))))
    return Image.composite(shifted, image, weight)


def transparent_background(image):
    """إسطبلي (الجولة ٢٨، مراجعة اللقطات): خلفية الشعار الداكن شفافة بدل لون ثابت. كانت مزاحة إلى لون القهوة، لكن
    حبيبات الضغط (±٤ درجات) تبقى مربعًا يُرى حول الشعار على شاشة الفتح. هنا «لون إلى شفافية»: البكسل القريب من لون
    الخلفية (فرق ≤ ٦) شفاف كله، والشفافية تتدرج حتى فرق ٤٨، ويُعاد حساب اللون حتى يطابق الأصل تمامًا فوق لون الخلفية."""
    import numpy as np
    w, h = image.size
    corners = [image.getpixel(p) for p in ((4, 4), (w - 5, 4), (4, h - 5), (w - 5, h - 5))]
    bg = np.array([sorted(c[i] for c in corners)[len(corners) // 2] for i in range(3)], dtype=np.float64)
    px = np.asarray(image, dtype=np.float64)
    alpha = np.clip((np.abs(px - bg).max(axis=2) - 6) / (48 - 6), 0, 1)
    safe = np.where(alpha > 0, alpha, 1)[..., None]
    color = np.clip(bg + (px - bg) / safe, 0, 255)
    out = np.dstack([color, alpha * 255]).round().astype(np.uint8)
    return Image.fromarray(out, "RGBA")


for theme in ("light", "dark"):
    logo = rgb(src / f"logo-{theme}-1024.webp")
    # الفاتح على ورقه مزاحًا كما اعتُمد (البكسل أدق مع الحصان الفاتح)، والداكن بخلفية شفافة (أعلاه).
    logo = on_paper(logo, theme) if theme == "light" else transparent_background(logo)
    logo.resize((512, 512), Image.LANCZOS).save(brand / f"logo-{theme}.webp", "WEBP", quality=84, alpha_quality=100, method=6)
    rgb(src / f"mark-{theme}-1024.webp").resize((256, 256), Image.LANCZOS).save(brand / f"mark-{theme}.webp", "WEBP", quality=84, method=6)
# معاينة الرابط (واتساب وغيره): JPEG مربع بالشعار الفاتح، لأن بعض المنصات لا تقرأ webp.
rgb(src / "logo-light-1024.webp").resize((600, 600), Image.LANCZOS).save(brand / "stably-og.jpg", "JPEG", quality=84, optimize=True, progressive=True)

# ٢) public/icons: كما اعتُمدت بالبكسل.
icons.mkdir(parents=True, exist_ok=True)
for name in ("icon-512.png", "icon-192.png", "icon-180.png", "icon-64.png", "icon-32.png", "icon-maskable-512.png"):
    shutil.copyfile(src / "icons" / name, icons / name)

icon = Image.open(src / "icons/icon-512.png").convert("RGBA")
maskable = Image.open(src / "icons/icon-maskable-512.png").convert("RGBA")
adaptive = Image.open(src / "icons/android-adaptive-1024.png").convert("RGBA")
icon_background = adaptive.getpixel((0, 0))


def launcher(res, round_icon=True):
    for name, scale in densities.items():
        folder = res / f"mipmap-{name}"
        folder.mkdir(parents=True, exist_ok=True)
        size = round(48 * scale)
        icon.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher.png")
        if round_icon:
            # الأيقونة الدائرية: الصورة الكاملة الحواف داخل دائرة.
            big = maskable.resize((size * 4, size * 4), Image.LANCZOS)
            mask = Image.new("L", big.size, 0)
            ImageDraw.Draw(mask).ellipse((0, 0, big.size[0] - 1, big.size[1] - 1), fill=255)
            big.putalpha(mask)
            big.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher_round.png")
        # الأيقونة المتكيفة: لوحة ١٠٨ يظهر منها الوسط؛ صورة أندرويد المعتمدة فيها الشعار داخل منطقة القص سلفًا، فتُرسم كاملة.
        canvas = round(108 * scale)
        adaptive.resize((canvas, canvas), Image.LANCZOS).save(folder / "ic_launcher_foreground.png")


# ٣) android-native
launcher(native)
(native / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">%s</color>\n</resources>\n' % hexcolor(icon_background),
    encoding="utf-8",
)
# شاشة الفتح (Android 12+): العلامة بلا كتابة على لون خلفيتها نفسه، داخل دائرة القص (ثلثا اللوحة).
for theme, folder in (("light", "drawable-nodpi"), ("dark", "drawable-night-nodpi")):
    mark = rgb(src / f"mark-{theme}-1024.webp")
    canvas = Image.new("RGBA", (960, 960), (0, 0, 0, 0))
    inner = 520
    canvas.paste(mark.resize((inner, inner), Image.LANCZOS), ((960 - inner) // 2, (960 - inner) // 2))
    (native / folder).mkdir(parents=True, exist_ok=True)
    canvas.save(native / folder / "splash_mark.png", optimize=True)
    print(theme, "splash", hexcolor(mark.getpixel((4, 4))))

# ٤) الغلاف القديم android/
launcher(legacy, round_icon=False)
(legacy / "values/colors.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="icon_background">%s</color>\n</resources>\n' % hexcolor(icon_background),
    encoding="utf-8",
)
rgb(src / "mark-dark-1024.webp").resize((256, 256), Image.LANCZOS).save(root / "android/app/src/demo/assets/mark.png", optimize=True)
make_favicons()
make_site_logos()
print("✓ صور هوية Stably: public/brand و public/icons وأندرويد")
