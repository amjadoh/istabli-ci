# يبني صفحة المقترحات العشرة (design/identity/proposals.html) من mine.json و codex.json.
import json, os
W=os.path.dirname(__file__)
import sys
EXTRA_DEFS=""
items=[]
for f in (sys.argv[1:] or ["lux.json"]):
    data=json.load(open(os.path.join(W,f)))
    if isinstance(data,dict): EXTRA_DEFS+=data.get("defs",""); data=data["items"]
    items+=data
FOIL='''<svg class="defs" aria-hidden="true"><defs>
<linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8A6A2F"/><stop offset=".35" stop-color="#E9CF8E"/><stop offset=".55" stop-color="#B98F45"/><stop offset=".8" stop-color="#F3DEA3"/><stop offset="1" stop-color="#9C7634"/></linearGradient>
<linearGradient id="foil-rose" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8E5A4A"/><stop offset=".4" stop-color="#E8B7A2"/><stop offset=".6" stop-color="#B9806B"/><stop offset=".85" stop-color="#F1CDBB"/><stop offset="1" stop-color="#94604F"/></linearGradient>
<radialGradient id="wax" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#D2434B"/><stop offset=".55" stop-color="#A3242E"/><stop offset="1" stop-color="#6E121B"/></radialGradient>
<linearGradient id="foil-copper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7A3E1E"/><stop offset=".4" stop-color="#E39A62"/><stop offset=".6" stop-color="#A9592C"/><stop offset=".85" stop-color="#F0B488"/><stop offset="1" stop-color="#83431F"/></linearGradient>
</defs></svg>'''
EXTRA=1
SWATCH={"url(#foil)":"linear-gradient(135deg,#8A6A2F,#E9CF8E 35%,#B98F45 55%,#F3DEA3 80%,#9C7634)",
        "url(#foil-rose)":"linear-gradient(135deg,#8E5A4A,#E8B7A2 40%,#B9806B 60%,#F1CDBB 85%,#94604F)",
        "url(#foil-copper)":"linear-gradient(135deg,#7A3E1E,#E39A62 40%,#A9592C 60%,#F0B488 85%,#83431F)"}
FOILNAME={"url(#foil)":"ذهبي لامع","url(#foil-rose)":"ذهبي وردي","url(#foil-copper)":"نحاسي لامع"}
ARN="٠١٢٣٤٥٦٧٨٩"
num=lambda n: "".join(ARN[int(d)] for d in str(n))
vars_=lambda p: f"--paper:{p[0]};--ink:{p[1]};--accent:{p[2]}"
def lock(m,theme):
    p=m[theme]
    return f'<div class="hero" style="background:{p[0]};{vars_(p)}"><span class="tl" style="color:{p[1]}">{"فاتح" if theme=="light" else "داكن"}</span><svg viewBox="0 0 640 320" role="img" aria-label="شعار {m["name"]}">{m["lockup"]}</svg></div>'
def icon(m,size,theme="dark"):
    p=m[theme]
    return f'<span class="appicon" style="width:{size}px;height:{size}px;background:{p[0]};{vars_(p)}"><svg viewBox="0 0 256 256" width="{size}" height="{size}" aria-hidden="true">{m["mark"]}</svg></span>'
def sw(m):
    names=("الورق","الحبر","لون الخط والنجمة")
    row=lambda c: f'<i style="background:{SWATCH.get(c, m.get("accent_css", c) if c.startswith("url(") else c)}"></i>'
    label=lambda c: FOILNAME.get(c, m.get("accent_name", c) if c.startswith("url(") else c)
    return "".join(f'<li><span class="sw">{row(m["light"][k])}{row(m["dark"][k])}</span><span>{names[k]}</span><code>{label(m["light"][k])}</code><code>{label(m["dark"][k])}</code></li>' for k in range(3))
cards="".join(f'''<article class="card" id="o{i}">
  <header class="ch"><span class="num">{num(i)}</span><div><h2>{m["name"]}</h2>
    <p class="meta"><span class="tag">{"بالخيل" if m["horse"] else "بالاسم فقط"}</span><span class="tag">{m["by"]}</span></p><p>{m["idea"]}</p></div></header>
  <div class="heroes">{lock(m,"light")}{lock(m,"dark")}</div>
  <div class="row"><section><h3>الختم وأيقونة التطبيق</h3><div class="icons">{icon(m,132,"light")}{icon(m,132)}{icon(m,64)}{icon(m,40)}</div></section>
  <section><h3>الألوان <span class="hint">فاتح ثم داكن</span></h3><ul class="sws">{sw(m)}</ul></section></div>
</article>''' for i,m in enumerate(items,1))
strip="".join(f'<a class="pick" href="#o{i}">{icon(m,76)}<b>{num(i)} {m["name"]}</b><small>{m["by"]}</small></a>' for i,m in enumerate(items,1))
html=f'''<title>مقترحات هوية إسطبلي</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=Aref+Ruqaa:wght@700&family=Reem+Kufi:wght@700&family=Amiri:wght@400;700&family=El+Messiri:wght@700&family=Lalezar&family=Marhey:wght@700&family=Cinzel:wght@600;700&family=Marcellus&family=Cormorant+Garamond:wght@600&family=Playfair+Display:wght@700&display=swap">
<style>
/* التخطيط: شريط مقارنة للأختام العشرة، ثم لوحة لكل اتجاه: الشعار الكامل بالفاتح والداكن، ثم الختم والأيقونة والألوان. */
:root {{ --page:#F2F1EE; --card:#FFFFFF; --text:#1B1B1D; --muted:#5E5F66; --rule:#DCDBD6; --focus:#2F5BD0;
  --body:"IBM Plex Sans Arabic","Segoe UI",Tahoma,system-ui,sans-serif; --data:ui-monospace,"SF Mono",Menlo,Consolas,monospace }}
@media (prefers-color-scheme: dark) {{ :root:not([data-theme="light"]) {{ --page:#101012; --card:#19191C; --text:#ECECEF; --muted:#A3A4AB; --rule:#2C2C31; --focus:#8FB0FF; color-scheme:dark }} }}
:root[data-theme="dark"] {{ --page:#101012; --card:#19191C; --text:#ECECEF; --muted:#A3A4AB; --rule:#2C2C31; --focus:#8FB0FF; color-scheme:dark }}
* {{ box-sizing:border-box }}
body {{ background:var(--page); color:var(--text); font-family:var(--body); font-size:16px; line-height:1.65; direction:rtl;
  padding-block:28px 48px; padding-left:max(16px, env(safe-area-inset-left, 0px)); padding-right:max(16px, env(safe-area-inset-right, 0px)) }}
.defs {{ position:absolute; width:0; height:0; overflow:hidden }}
.wrap {{ max-width:1000px; margin:0 auto; display:flex; flex-direction:column; gap:28px }}
h1 {{ margin:0; font-size:1.7rem; font-weight:600; line-height:1.4; text-wrap:balance }}
h2 {{ margin:0; font-size:1.35rem; font-weight:600 }}
h3 {{ margin:0 0 12px; font-size:.9rem; font-weight:600; color:var(--muted) }}
p {{ margin:0 }} .intro p {{ color:var(--muted); max-width:64ch; margin-top:6px }}
a:focus-visible {{ outline:2.5px solid var(--focus); outline-offset:3px; border-radius:14px }}
.strip {{ display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:10px }}
.pick {{ display:flex; flex-direction:column; align-items:center; gap:6px; padding:14px 6px; text-decoration:none; color:var(--text); background:var(--card); border:1px solid var(--rule); border-radius:16px; text-align:center; min-width:0 }}
.pick b {{ font-weight:600; font-size:.92rem }} .pick small {{ color:var(--muted); font-size:.78rem }}
.appicon {{ display:inline-grid; place-items:center; border-radius:23%; overflow:hidden; flex:none; box-shadow:0 1px 2px rgb(0 0 0 / .08), 0 6px 18px rgb(0 0 0 / .08) }}
.appicon svg {{ display:block }}
.card {{ background:var(--card); border:1px solid var(--rule); border-radius:22px; padding:22px; display:flex; flex-direction:column; gap:20px; scroll-margin-top:16px }}
.ch {{ display:flex; gap:14px; align-items:flex-start }} .ch p {{ color:var(--muted) }}
.meta {{ display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 6px !important }}
.num {{ flex:none; width:44px; height:44px; border-radius:50%; display:grid; place-items:center; border:1.5px solid var(--rule); font-size:1.25rem; font-weight:600 }}
.tag {{ font-size:.78rem; font-weight:500; color:var(--muted); border:1px solid var(--rule); border-radius:999px; padding:1px 10px }}
.heroes {{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px }}
.hero {{ position:relative; border-radius:18px; border:1px solid var(--rule); padding:26px 10px 10px; min-width:0 }}
.hero svg {{ display:block; width:100%; height:auto }}
.tl {{ position:absolute; top:10px; inset-inline-start:14px; font-size:.76rem; opacity:.6 }}
.row {{ display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); gap:22px }}
.row section {{ min-width:0 }}
.icons {{ display:flex; align-items:flex-end; gap:14px; flex-wrap:wrap }}
.sws {{ list-style:none; margin:0; padding:0; display:grid; gap:8px }}
.sws li {{ display:grid; grid-template-columns:auto minmax(0,1fr) auto auto; gap:10px; align-items:center }}
.sw {{ display:inline-flex; border:1px solid var(--rule); border-radius:10px; overflow:hidden }} .sw i {{ width:30px; height:30px; display:block }}
.hint {{ font-weight:400 }}
code {{ font-family:var(--data); font-size:.76rem; color:var(--muted); direction:ltr }}
.closing {{ color:var(--muted); max-width:66ch; display:grid; gap:8px }}
@media (max-width:760px) {{
  .strip {{ grid-template-columns:repeat(3,minmax(0,1fr)) }}
  .heroes, .row {{ grid-template-columns:minmax(0,1fr) }}
  .card {{ padding:16px }} h1 {{ font-size:1.4rem }}
  .icons .appicon:first-child {{ display:none }}
}}
</style>
{FOIL.replace('</defs>',EXTRA_DEFS+'</defs>')}
<div class="wrap">
  <header class="intro">
    <h1>ختم الشمع الذهبي: درجات الذهبي والرمادي</h1>
    <p>اعتمدت الذهبي. هنا خمس درجات ذهبي، وأربع درجات رمادي. الخط والنجمة تحت الاسم صارت بنفس لون الشمع في كل واحد. اختر الدرجة اللي تعجبك.</p>
  </header>
  <nav class="strip" aria-label="الاتجاهات العشرة">{strip}</nav>
  {cards}
  <div class="closing">
    <p>في المطبوعات يصير هذا ختم شمع حقيقي على الرسائل والشهادات والهدايا، وبنفس الألوان.</p>
  </div>
'''
open(os.path.join(W,"..","proposals.html"),"w").write(html)
print(len(html))
