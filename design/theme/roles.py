"""إسطبلي (T-141): كل لون مكتوب بالرقم في ملفات الشكل ← متغير باسم وظيفته (سطح، حبر، خط، خطر…) من brand.json.
التشغيل من جذر المستودع:  python3 design/theme/roles.py          يعرض وش بيتغير (ما يكتب شي)
                          python3 design/theme/roles.py --write  يكتب
الموقع قبل الدخول والجولة لهم ألوانهم، وbrand.css فيه خلفية صورة الشعار: ما ينلمسون. الظلال والتعريفات (--x:) تبقى."""
import colorsys, glob, json, os, re, sys

SKIP = {"brand.css", "landing.css", "landing-wide.css", "site-mobile.css", "tour.css", "qa-banner.css", "construction-banner.css", "user-preview.css", "wide.css", "tokens.css", "design.css", "look-sarj.css", "sijill.css"}
COLORS = json.load(open("brand.json", encoding="utf-8"))["colors"]
TOKEN = {"surface": "surface", "paper": "paper", "surface-2": "surface2", "ink": "ink", "muted-on-surface-2": "mutedOnSurface2", "line": "line",
         "brand-edge": "edge", "primary-bottom": "primaryBottom", "primary-ink": "accentInk", "status-good": "ok", "status-bad": "danger", "status-warn": "warn", "chart": "chart"}
KNOWN = set(re.findall(r'"--([a-z0-9-]+)"', open("src/brand.ts", encoding="utf-8").read()))
HEX = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
# تعريف واحد: المحدد { ... }، والقيمة بعد «:». التعليقات تُقفز.
PART = re.compile(r"/\*.*?\*/|[{}]|[^{};]+;?|;", re.S)


def rgb(h):
    h = "".join(c * 2 for c in h) if len(h) == 3 else h[:6]
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def family(c):
    h, l, s = colorsys.rgb_to_hls(*(v / 255 for v in c)); h *= 360
    if 85 <= h <= 185 and s > .12: return "good", l
    if 185 < h < 260 and s > .12: return "chart", l
    if (h < 16 or h > 340) and s > .28: return "bad", l
    if 26 <= h <= 48 and s > .48 and .2 < l < .9: return "warn", l
    return "neutral", l


def token(prop, c, dark):
    kind, l = family(c)
    text = prop in ("color", "fill", "stroke", "caret-color", "-webkit-text-fill-color")
    edge = prop.startswith(("border", "outline"))
    if kind != "neutral":
        name = {"good": "status-good", "bad": "status-bad", "warn": "status-warn", "chart": "chart"}[kind]
        soft = {"good": "teal-soft", "bad": "coral-soft", "warn": "amber-soft", "chart": "blue-soft"}[kind]
        return name if text or edge or (l > .4 if dark else l < .7) else soft
    if text: return ("ink" if l > .8 else "muted-on-surface-2" if l > .4 else "primary-ink") if dark else ("ink" if l < .24 else "muted-on-surface-2" if l < .62 else "primary-ink")
    if edge: return ("line" if l < .36 else "brand-edge") if dark else ("line" if l > .7 else "brand-edge")
    if dark: return "paper" if l < .09 else "surface" if l < .15 else "surface-2" if l < .55 else "primary-bottom"
    return "surface" if l > .978 else "paper" if l > .945 else "surface-2" if l > .7 else "primary-bottom"


def run(write):
    total, big = 0, []
    for path in sorted(glob.glob("src/*.css")):
        if os.path.basename(path) in SKIP: continue
        src, out, stack = open(path, encoding="utf-8").read(), [], []
        for m in PART.finditer(src):
            piece = m.group(0)
            if piece == "{": stack.append(out[-1] if out else ""); out.append(piece); continue
            if piece == "}": stack and stack.pop(); out.append(piece); continue
            where = " ".join(stack)
            head = re.match(r"\s*([a-zA-Z-]+)\s*:", piece)
            # تعريف متغير، أو ظل، أو ما هو خارج التطبيق (شاشة الفتح وhtml): يبقى كما هو. ومنه حلقة التركيز العامة:
            # زر شاشة الفتح خارج .app فلا يعرف --brand-edge، وبلا اللون البديل تختفي حلقته.
            if "focus-visible" in where and ".app" not in where: out.append(piece); continue
            if piece.startswith("/*") or not stack or not head or head.group(1).startswith("--") or "shadow" in head.group(1) or "sw-" in where or re.search(r"(^|,)\s*(html\[|:root)", where): out.append(piece); continue
            prop, dark = head.group(1), "theme-dark" in where
            piece = re.sub(r"var\(--([a-z0-9-]+)\s*,\s*#[0-9a-fA-F]{3,8}\s*\)", lambda v: f"var(--{v.group(1)})" if v.group(1) in KNOWN else v.group(0), piece)
            def one(h):
                nonlocal total
                raw = h.group(1)
                if len(raw) == 8 or "var(--" in piece[max(0, h.start() - 24):h.start()] and piece[max(0, h.start() - 24):h.start()].rstrip().endswith(","): return h.group(0)  # شفافية، أو بديل متغير غير معرّف
                name = token(prop, rgb(raw), dark); total += 1
                if name in TOKEN:
                    now = rgb(COLORS["dark" if dark else "light"][TOKEN[name]].lstrip("#")); far = max(abs(a - b) for a, b in zip(now, rgb(raw)))
                    if far > 30: big.append((far, os.path.basename(path), where.strip().replace("\n", " ")[-70:], prop, "#" + raw, name))
                return f"var(--{name})"
            out.append(HEX.sub(one, piece))
        res = "".join(out)
        assert res.count("{") == src.count("{") and res.count("}") == src.count("}"), path
        if res != src:
            print(path, len(HEX.findall(src)), "←", len(HEX.findall(res)))
            if write: open(path, "w", encoding="utf-8").write(res)
    print("تحوّل:", total, "| تغيّر لونه أكثر من 30 درجة:", len(big))
    for row in sorted(big, reverse=True): print(*row, sep=" · ")


run("--write" in sys.argv)
