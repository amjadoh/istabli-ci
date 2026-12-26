"""إسطبلي (T-141، D-23 وD-13): مقاسات الخط والزوايا المبعثرة ← مقاسات src/tokens.css. من جذر المستودع:
python3 design/theme/scale.py  يعرض، ومعه --write يكتب. ما يلمس الموقع قبل الدخول ولا أيام الحجز (.svc-days مقاسها محسوب باختبار) ولا رسم الحلقة."""
import glob, os, re, sys
SKIP = {"landing.css", "landing-wide.css", "site-mobile.css", "wide.css", "tour.css", "qa-banner.css", "construction-banner.css", "user-preview.css", "tokens.css", "design.css", "look-sarj.css", "sijill.css"}
KEEP = re.compile(r"\.svc-days|\.hf-ring text|\.startup-")
FONT = [(12.9, "xs"), (14.9, "sm"), (17.9, "md"), (22.9, "lg"), (28.9, "xl"), (40, "num")]
RADIUS = [(7.9, None), (11.9, "sm"), (16.9, "md"), (24.9, "lg"), (40, "xl")]
pick = lambda table, n: next((name for top, name in table if n <= top), None)
RULE = re.compile(r"([^{}]*)\{([^{}]*)\}")
def rule(m):
    if KEEP.search(m.group(1)): return m.group(0)
    body = re.sub(r"(font-size\s*:\s*)([\d.]+)px", lambda v: v.group(1) + f"var(--fs-{pick(FONT, float(v.group(2)))})" if pick(FONT, float(v.group(2))) else v.group(0), m.group(2))
    body = re.sub(r"(border-radius\s*:\s*)([\d.]+)px(?=\s*[;}]|\s*$)", lambda v: v.group(1) + f"var(--r-{pick(RADIUS, float(v.group(2)))})" if pick(RADIUS, float(v.group(2))) else v.group(0), body)
    return m.group(1) + "{" + body + "}"
total = 0
for path in sorted(glob.glob("src/*.css")):
    if os.path.basename(path) in SKIP: continue
    src = open(path, encoding="utf-8").read(); res = RULE.sub(rule, src); n = res.count("var(--fs-") + res.count("var(--r-"); total += n
    left = sorted(set(re.findall(r"font-size\s*:\s*[\d.]+px", res)))
    print(path, "تحوّل", n, "وباقي", left)
    if "--write" in sys.argv and res != src: open(path, "w", encoding="utf-8").write(res)
print("المجموع", total)
