# معاينة سريعة: كل مقترح (رمز + شعار) بالفاتح والداكن.  python3 preview.py file.json out.html
import json, sys
items=[i for f in sys.argv[1].split(',') for i in json.load(open(f))]
def box(svg,vb,w,pal):
    paper,ink,acc=pal
    return f'<div style="background:{paper};--paper:{paper};--ink:{ink};--accent:{acc};padding:10px;border-radius:12px"><svg viewBox="{vb}" width="{w}">{svg}</svg></div>'
rows="".join(f'<div style="display:flex;gap:10px;align-items:center;margin:10px"><b style="width:110px">{m["name"]}</b>'
  f'{box(m["mark"],"0 0 256 256",150,m["light"])}{box(m["lockup"],"0 0 640 320",380,m["light"])}{box(m["mark"],"0 0 256 256",70,m["dark"])}{box(m["lockup"],"0 0 640 320",280,m["dark"])}</div>' for m in items)
open(sys.argv[2],"w").write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@700&family=Reem+Kufi:wght@700&family=Amiri:wght@700&family=El+Messiri:wght@700&family=Lalezar&family=Marhey:wght@700&family=Cinzel:wght@600;700&family=Marcellus&family=Cormorant+Garamond:wght@600&family=Playfair+Display:wght@700&display=swap"></head><body style="margin:0;background:#ddd;font:14px sans-serif" dir="rtl">'+'''<svg width="0" height="0" style="position:absolute"><defs>
<linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8A6A2F"/><stop offset=".35" stop-color="#E9CF8E"/><stop offset=".55" stop-color="#B98F45"/><stop offset=".8" stop-color="#F3DEA3"/><stop offset="1" stop-color="#9C7634"/></linearGradient>
<linearGradient id="foil-rose" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8E5A4A"/><stop offset=".4" stop-color="#E8B7A2"/><stop offset=".6" stop-color="#B9806B"/><stop offset=".85" stop-color="#F1CDBB"/><stop offset="1" stop-color="#94604F"/></linearGradient>
<radialGradient id="wax" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#D2434B"/><stop offset=".55" stop-color="#A3242E"/><stop offset="1" stop-color="#6E121B"/></radialGradient>
<linearGradient id="foil-copper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7A3E1E"/><stop offset=".4" stop-color="#E39A62"/><stop offset=".6" stop-color="#A9592C"/><stop offset=".85" stop-color="#F0B488"/><stop offset="1" stop-color="#83431F"/></linearGradient>
</defs></svg>'''+rows+'</body></html>')
