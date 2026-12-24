# إسطبلي (الجولة ٢٨): صور خيل الإسطبل للموقع من النسخ المنظفة وحدها (dl/horse-photos-clean: بلا بيانات وصفية، وبلا النص المضاف على إحداها).
# لا تُستعمل الأصول أبدًا (فيها نص إعلان برقم هاتف واسم إسطبل قديم). كل صورة تُقص بلا أشخاص ولا مبانٍ ولا سيارات،
# وتُدرَّج بدفء خفيف (بلا رمادي)، وتُصدَّر WebP بعرض واحد أو عرضين لـ srcset إلى public/horses. التشغيل:
#   python scripts/make-horse-photos.py [مجلد المصدر]     (الافتراضي ../dl/horse-photos-clean من جذر المستودع)
import os, sys
from PIL import Image, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "..", "dl", "horse-photos-clean")
OUT = os.path.join(ROOT, "public", "horses")
# الاسم الجديد ← (الملف المنظف، القص (يسار، أعلى، يمين، أسفل) بالبكسل، العروض المصدَّرة).
PHOTOS = {
    # رأس الفرس الأبيض الذي رُسم منه الشعار، بنسبة ٤:٥ لإطار الحذوة في التعريف.
    "grey-head": ("grey-head-logo-source.jpg", (470, 0, 1295, 1031), [400, 800]),
    # الفرس الأحمر يخبّ في الميدان، للدعوة الختامية (الإطار الأوسع).
    "bay-trot": ("bay-trot-2.jpg", (40, 110, 1440, 1066), [720, 1280]),
    # معرض «من إسطبلنا»: الفرس الأبيض عند السياج، رأسه ورقبته وصدره وحدها (بلا يد السائس يسارًا ورأسه ويده خلف ظهر الفرس)،
    "grey-standing": ("grey-standing.jpg", (150, 40, 598, 600), [448]),
    # ورأس الفرس الأحمر وعرفه في الخبب، بلا المبنى والسيارة،
    "bay-mane": ("bay-trot-1.jpg", (360, 140, 790, 640), [430]),
    # ورأس الفرس الأبيض ورقبته عند السياج، بلا السائس خلفه،
    "grey-profile": ("grey-fence-handler.jpg", (470, 110, 950, 750), [480]),
    # والفرس الأحمر واقفًا، بلا يد السائس في الطرف.
    "bay-standing": ("bay-standing-cropped.jpg", (95, 0, 1025, 455), [480, 930]),
}

def warm(image):
    """تدريج دافئ خفيف: يقل الأزرق قليلًا ويزيد الأحمر قليلًا، فتميل السماء الباهتة إلى العاجي بلا تغيير لون الخيل."""
    r, g, b = image.split()
    r = r.point(lambda v: min(255, round(v * 1.03 + 2)))
    b = b.point(lambda v: round(v * 0.93))
    return ImageEnhance.Color(Image.merge("RGB", (r, g, b))).enhance(0.96)

def main():
    os.makedirs(OUT, exist_ok=True)
    sizes = {}
    for name, (file, box, widths) in PHOTOS.items():
        image = warm(Image.open(os.path.join(SOURCE, file)).convert("RGB").crop(box))
        for width in widths:
            assert width <= image.width, (name, width, image.width)
            height = round(image.height * width / image.width)
            out = os.path.join(OUT, f"{name}-{width}.webp")
            image.resize((width, height), Image.LANCZOS).save(out, "WEBP", quality=78, method=6)
            sizes[f"{name}-{width}"] = [width, height, os.path.getsize(out)]
            print(f"{out}: {width}x{height} {os.path.getsize(out) // 1024}KB")
    return sizes

if __name__ == "__main__":
    main()
