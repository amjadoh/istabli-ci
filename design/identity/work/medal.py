# خمسة تحسينات من Claude على «الوسام» (اختيار أمجد): خيل مرسوم من جديد، واسم «إسطبلي» داخل أيقونة التطبيق.
import math, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import lux
from lux import star8, rays, scallop, guilloche, beads, stars_ring, rule, P
ARAB=json.load(open(os.path.join(os.path.dirname(__file__),'..','horse-arabian','horse.json')))['horse']
W=os.path.dirname(__file__)
INK,ACC,PAP="var(--ink)","var(--accent)","var(--paper)"

_c=[0]
def H(cx,cy,r,ink=INK,paper=PAP):
    """الخيل العربي داخل قرص (يقصه الإطار الدائري)."""
    _c[0]+=1; i=_c[0]; size=r*1.62; x=cx-size*0.5-r*0.02; y=cy-size*0.5+r*0.12
    body=ARAB.replace("var(--ink)",ink).replace("var(--paper)",paper)
    return (f'<defs><clipPath id="hd{i}"><circle cx="{cx}" cy="{cy}" r="{r-1}"/></clipPath></defs>'
            f'<g clip-path="url(#hd{i})"><g transform="translate({x:.1f} {y:.1f}) scale({size/256:.4f})">{body}</g></g>')
def ribbons(fill=ACC,y=176,long=False):
    d=78 if long else 0
    return (f'<path fill="{fill}" d="M94 {y} L70 {y+76+d} L92 {y+62+d} L104 {y+78+d} L120 {y+10}Z M162 {y} L186 {y+76+d} L164 {y+62+d} L152 {y+78+d} L136 {y+10}Z" opacity=".9"/>')
def laurel(cx,cy,R,fill=ACC):
    out=[]
    for side in (-1,1):
        for k in range(11):
            a=math.radians(100+k*14) if side<0 else math.radians(80-k*14)
            x,y=cx+R*math.cos(a),cy+R*math.sin(a)
            rot=math.degrees(a)+(90 if side<0 else -90)+side*28
            out.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="9" ry="3.6" transform="rotate({rot:.1f} {x:.1f} {y:.1f})" fill="{fill}"/>')
    return "".join(out)
def name_center(cy=140,size=44,fill=INK,en=True,enfill=None):
    s=f'<text x="128" y="{cy}" font-family="Amiri" font-weight="700" font-size="{size}" fill="{fill}" text-anchor="middle" direction="rtl">إسطبلي</text>'
    if en: s+=f'<text x="128" y="{cy+34}" font-family="Cinzel" font-weight="700" font-size="10" letter-spacing="5" fill="{enfill or fill}" text-anchor="middle" direction="ltr">ISTABLI</text>'
    return s
def lockup(mark):
    return lux.lock_with_mark(mark,372,32)

O=[]
def add(key,name,idea,lock_mark,icon,light,dark):
    O.append(dict(key=key,name=name,base="٧",horse=True,idea=idea,mark=icon,lockup=lockup(lock_mark),light=light,dark=dark,by="Claude"))

# ١ الوسام المنقوش: نفس الوسام بخيل مرسوم من جديد بخطوط نقش داخلية.
def m1(center): return (ribbons()+f'<path fill="{ACC}" d="{rays(128,112,108,96,40)}"/><circle cx="128" cy="112" r="92" fill="{PAP}"/>'
    +guilloche(R=90,r=70,width=0.45,color=ACC,cx=128,cy=112)+f'<circle cx="128" cy="112" r="66" fill="{PAP}" stroke="{ACC}" stroke-width="2"/>'+center)
add("m1","الوسام المنقوش","الوسام نفسه بخيل عربي حقيقي: ظل متتبَّع من صورة خيل عربي، بتقعّر الوجه والخطم الصغير. في الأيقونة يحل الاسم محل الخيل.",
    m1(H(128,112,66)),m1(name_center(118,38)+f'<path fill="{ACC}" d="{star8(128,72,7)}"/>'),
    ("#F4F0E8","#16213A","url(#foil)"),("#0D1426","#F2EEE6","url(#foil)"))

# ٢ الوسام الذهبي: قرص كحلي داكن وخيل بالذهب.
NAVY="#111A2E"
def m2(center): return (ribbons()+f'<path fill="{ACC}" d="{rays(128,112,108,96,40)}"/><circle cx="128" cy="112" r="92" fill="{NAVY}"/>'
    +guilloche(R=90,r=70,width=0.45,color=ACC,cx=128,cy=112)+f'<circle cx="128" cy="112" r="66" fill="{NAVY}" stroke="{ACC}" stroke-width="2"/>'+center)
add("m2","الوسام الذهبي","قلب الوسام داكن والخيل كله بالذهب، كالقطع المعدنية المسكوكة. أفخم على الخلفيات الفاتحة والداكنة.",
    m2(H(128,112,66,ACC,NAVY)),m2(name_center(118,38,ACC)+f'<path fill="{ACC}" d="{star8(128,72,7)}"/>'),
    ("#F3EFE6","#121A2E","url(#foil)"),("#0B1120","#F1ECE2","url(#foil)"))

# ٣ وسام الغار: إكليل غار ذهبي حول نقش الغيلوش.
def m3(center): return (ribbons(y=184)+f'<circle cx="128" cy="112" r="104" fill="{PAP}"/>'+laurel(128,112,98)
    +guilloche(R=84,r=66,width=0.45,color=ACC,cx=128,cy=112)+f'<circle cx="128" cy="112" r="62" fill="{PAP}" stroke="{ACC}" stroke-width="2"/>'
    +f'<path fill="{ACC}" d="{star8(128,10,9)}"/>'+center)
add("m3","وسام الغار","إكليل غار ذهبي يحيط بالخيل كأوسمة الفروسية والسباقات، ونجمة في الأعلى.",
    m3(H(128,112,62)),m3(name_center(116,36)),
    ("#F5F1E9","#2A1A10","url(#foil)"),("#140D08","#F0E3D0","url(#foil)"))

# ٤ الوردة: وردة جوائز بطبقتين من البتلات وشرائط طويلة.
def m4(center): return (ribbons(long=True)+f'<path fill="{ACC}" d="{scallop(128,112,110,28,9)}"/><path fill="{INK}" opacity=".18" d="{scallop(128,112,98,22,7)}"/>'
    +f'<path fill="{ACC}" d="{scallop(128,112,92,22,7)}"/><circle cx="128" cy="112" r="78" fill="{PAP}"/>'
    +guilloche(R=78,r=62,width=0.4,color=ACC,cx=128,cy=112)+f'<circle cx="128" cy="112" r="60" fill="{PAP}" stroke="{ACC}" stroke-width="1.6"/>'+center)
add("m4","وردة الجائزة","وردة الجوائز التي تُعلّق على الخيل الفائزة: طبقتان من البتلات الذهبية وشريطان طويلان.",
    m4(H(128,112,60)),m4(name_center(114,34)),
    ("#F6F0EC","#3A0F1C","url(#foil)"),("#1C0910","#F6E7E2","url(#foil)"))

# ٥ الوسام الملكي: أشعة، وتاج من ثلاث نجوم، وحزام خرز، وشريط باسم ISTABLI.
banner=lambda: (f'<path fill="{INK}" d="M34 168 L58 160 L58 192 L34 200 L44 184Z M222 168 L198 160 L198 192 L222 200 L212 184Z"/>'
                f'<path fill="{ACC}" d="M54 158 C100 172 156 172 202 158 L202 190 C156 204 100 204 54 190Z"/>'
                f'<text x="128" y="189" font-family="Cinzel" font-weight="700" font-size="15" letter-spacing="6" fill="{INK}" text-anchor="middle" direction="ltr">ISTABLI</text>')
def m5(center): return (f'<path fill="{ACC}" d="{rays(128,108,106,94,48)}"/><circle cx="128" cy="108" r="90" fill="{PAP}"/>'
    +beads(128,108,82,48,1.8)+f'<circle cx="128" cy="108" r="74" fill="none" stroke="{ACC}" stroke-width="2"/>'
    +"".join(f'<path fill="{ACC}" d="{star8(128+dx,22+dy,s)}"/>' for dx,dy,s in ((-22,6,5),(0,0,8),(22,6,5)))+center+banner())
add("m5","الوسام الملكي","أشعة وتاج من ثلاث نجوم وحزام خرز، وشريط عريض يحمل الاسم الإنجليزي أسفل الوسام.",
    m5(H(128,108,74)),m5(name_center(116,38,en=False)),
    ("#F4F1EA","#0F1D33","url(#foil)"),("#0A1424","#F2EEE6","url(#foil)"))

json.dump(O,open(os.path.join(W,"medal-claude.json"),"w"),ensure_ascii=False)
print(len(O))
