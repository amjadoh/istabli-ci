"""يحوّل ألوان واجهة الأثيل (أخضر داكن وذهبي) إلى لوحة إسطبلي الفحمية (رمادي فحمي وفضي).
يُشغَّل مرة واحدة على ملفات الأنماط المنقولة:  python3 design/theme/graphite.py src/*.css src/theme.ts
- الأخضر الداكن والرمادي المخضرّ (خلفيات وإطارات) ← رمادي فحمي محايد بنفس الإضاءة.
- الذهبي (لون العلامة في الأثيل) ← فضي/فحمي بنفس الإضاءة.
- ألوان المعنى (الأخضر للموجب، الأحمر للسالب، الكهرماني للتنبيه، الأزرق) تبقى كما هي.
"""
import colorsys, re, sys

GRAPHITE_HUE = 215 / 360
SEMANTIC = re.compile(r"warning|incomplete|amber|coral|negative|positive|danger|error|teal|blue|value-|--ok|\\bgreen\\b|\\bred\\b")

def convert(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    deg = h * 360
    green = 90 <= deg <= 200 and (s < 0.30 or l < 0.30)
    gold = 39 <= deg <= 55 and s > 0.20
    if not (green or gold):
        return None
    sat = 0.05 if l < 0.5 else 0.06
    return tuple(round(x * 255) for x in colorsys.hls_to_rgb(GRAPHITE_HUE, l, min(s, sat)))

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

def recolor(text):
    # يعالج كل قاعدة أو تعريف متغير وحده، ويتجاوز ما يحمل معنى (موجب/سالب/تنبيه).
    parts = re.split(r"([{};])", text)
    selector = ""
    out = []
    for part in parts:
        if part == "{":
            out.append(part); continue
        if part in ("}", ";"):
            out.append(part); continue
        nxt = len(out) + 1 < len(parts) and parts[len(out) + 1] == "{"
        if nxt:
            selector = re.sub(r"/\*.*?\*/", "", part, flags=re.S)
            out.append(part); continue
        if SEMANTIC.search(selector) or SEMANTIC.search(part.split(":")[0]):
            out.append(part); continue
        out.append(RGBA.sub(rgba_sub, HEX.sub(hex_sub, part)))
    return "".join(out)

for path in sys.argv[1:]:
    src = open(path, encoding="utf-8").read()
    res = recolor(src)
    if res != src:
        open(path, "w", encoding="utf-8").write(res)
        print("✓", path)
