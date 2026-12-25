"""إسطبلي (الجولة ٢٨): يحوّل ما بقي من ألوان الواجهة الرمادية والفضية والفحمية (لوحة graphite.py) إلى لوحة هوية «Stably» الدافئة:
الكريمي (الفاتح) والقهوة (الداكن). يُشغَّل مرة واحدة على ملفات الأنماط:  python3 design/theme/stably.py src/*.css
- كل لون محايد (تشبّع منخفض، بأي صبغة) يُستبدل بلون من سلّم دافئ بالإضاءة نفسها. نقاط السلّم من brand.json:
  #1E140D و#2A1C13 و#36261A (القهوة)، و#7A6656 و#BFA993 (النص الثانوي)، و#DED4CA و#F5EEE6 و#FAF6F1 و#FFFDFA (الكريمي، أفتح بقرار أمجد ١ ديسمبر).
- الأسود والأبيض الخالصان يبقيان (الظلال وخلفيات الصور)، وكذلك ألوان المعنى المشبعة (الأحمر والأخضر والكهرماني).
- ملف theme-dark.generated.css وُلِّد بسكربت لم يعد في المستودع، فيُحوَّل بهذا السكربت نفسه كبقية الملفات.
"""
import colorsys, re, sys

# (الإضاءة، اللون) مرتبة: سلّم دافئ يمر بألوان الهوية المعتمدة نفسها.
RAMP = [
    (0.000, (12, 8, 5)),
    (0.084, (30, 20, 13)),     # #1E140D خلفية القهوة
    (0.120, (42, 28, 19)),     # #2A1C13 بطاقات القهوة
    (0.157, (54, 38, 26)),     # #36261A الصفوف الداخلية في القهوة
    (0.260, (86, 66, 51)),
    (0.408, (122, 102, 86)),   # #7A6656
    (0.663, (191, 169, 147)),  # #BFA993
    (0.831, (222, 212, 202)),  # #DED4CA الخطوط الفاتحة
    (0.932, (245, 238, 230)),  # #F5EEE6 الصفوف الداخلية في الكريمي
    (0.963, (250, 246, 241)),  # #FAF6F1 خلفية الكريمي
    (0.990, (255, 253, 250)),  # #FFFDFA بطاقات الكريمي
    (1.000, (255, 255, 255)),
]


def ramp(l):
    for (l0, c0), (l1, c1) in zip(RAMP, RAMP[1:]):
        if l <= l1:
            t = 0 if l1 == l0 else (l - l0) / (l1 - l0)
            return tuple(round(a + (b - a) * t) for a, b in zip(c0, c1))
    return RAMP[-1][1]


def convert(r, g, b):
    if (r, g, b) in ((0, 0, 0), (255, 255, 255)):
        return None
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    # محايد: تشبّع منخفض، أو فاتح جدًا/داكن جدًا بتشبّع قليل (حيث يبدو رماديًا مهما كانت صبغته).
    if s > 0.20 and not (l > 0.95 and s <= 0.25):
        return None
    return ramp(l)


def hex_sub(m):
    v = m.group(1)
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    rest = v[6:]
    out = convert(int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))
    if not out:
        return m.group(0)
    return "#%02x%02x%02x" % out + rest


def rgba_sub(m):
    out = convert(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    if not out:
        return m.group(0)
    return "rgba(%d,%d,%d,%s)" % (*out, m.group(4))


HEX = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
RGBA = re.compile(r"rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)")

# إسطبلي (الجولة ٣٢، DC-15 وD-03): لون مربعات الاختيار وأشرطة التقدم قاعدة واحدة في src/brand.css (var(--ink))،
# فلا يُعاد توليد accent-color بقيمة ثابتة (كان منها الذهبي #946719 المرفوض في الصف 116)؛ وحلقة التركيز في الداكن
# var(--brand-edge) من brand.json (كانت #2e3622 بتباين ١٫٤:١). brand.css نفسه مستثنى: فيه القاعدة الواحدة.
ACCENT = re.compile(r"\s*accent-color\s*:\s*(?:#[0-9a-fA-F]{3,8}|var\(--gold[^)]*\))\s*;?")
EMPTY_RULE = re.compile(r"^[^{}\n]+\{\s*\}\n", re.M)
FOCUS = re.compile(r"(:focus-visible[^{]*\{[^}]*outline\s*:\s*\d+px\s+solid\s+)#[0-9a-fA-F]{3,8}")


def brand_rules(text):
    text = FOCUS.sub(r"\1var(--brand-edge)", ACCENT.sub("", text))
    text = EMPTY_RULE.sub("", text)
    if re.search("946719", text, re.I):
        raise SystemExit("الذهبي #946719 مرفوض (الصف 116)")
    return text


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    for path in sys.argv[1:]:
        src = open(path, encoding="utf-8").read()
        res = RGBA.sub(rgba_sub, HEX.sub(hex_sub, src))
        if not path.replace("\\", "/").endswith("brand.css"):
            res = brand_rules(res)
        if res != src:
            open(path, "w", encoding="utf-8").write(res)
            print("✓", path)
