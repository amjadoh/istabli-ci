#!/usr/bin/env python3
# يولّد أيقونات تطبيق أندرويد المستقل (android-native) من أيقونات الهوية في public/icons.
# يُشغَّل يدوياً عند تغيير الهوية فقط (يحتاج مكتبة Pillow):  python3 scripts/android-native-icons.py
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
res = root / "android-native/app/src/main/res"
icon = Image.open(root / "public/icons/icon-512.png").convert("RGBA")
maskable = Image.open(root / "public/icons/icon-maskable-512.png").convert("RGBA")
background = maskable.getpixel((0, 0))
densities = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

for name, scale in densities.items():
    folder = res / f"mipmap-{name}"
    folder.mkdir(parents=True, exist_ok=True)
    size = round(48 * scale)
    icon.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher.png")
    # الأيقونة الدائرية: الصورة الكاملة الحواف داخل دائرة.
    big = maskable.resize((size * 4, size * 4), Image.LANCZOS)
    mask = Image.new("L", big.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, big.size[0] - 1, big.size[1] - 1), fill=255)
    big.putalpha(mask)
    big.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher_round.png")
    # الأيقونة المتكيفة: لوحة ١٠٨ يظهر منها الوسط (٧٢)، والختم في الصورة الأصلية داخل ٨٠٪؛ فتُصغَّر قليلاً لتبقى كاملة.
    canvas = round(108 * scale)
    inner = round(canvas * 0.92)
    layer = Image.new("RGBA", (canvas, canvas), background)
    layer.paste(maskable.resize((inner, inner), Image.LANCZOS), ((canvas - inner) // 2, (canvas - inner) // 2))
    layer.save(folder / "ic_launcher_foreground.png")

(res / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#%02X%02X%02X</color>\n</resources>\n' % background[:3],
    encoding="utf-8",
)
print("✓ أيقونات android-native")
