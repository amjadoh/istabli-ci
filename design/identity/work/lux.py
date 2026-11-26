# عشرة مقترحات فاخرة مبنية على اختيارَي أمجد: «حرف بلغتين» (٣) و«الشهادة» (٤)، مع زخارف هندسية إسلامية.
import math, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from brush import emblem
W=os.path.dirname(__file__)
INK,ACC,PAP="var(--ink)","var(--accent)","var(--paper)"
HORSE="".join(f'<path d="{d}"/>' for d in emblem(1.25))
P=lambda pts: "M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in pts)+"Z"

def star8(cx,cy,R,r=None,rot=22.5):
    """نجمة ثمانية (خاتم) بأطراف حادة."""
    r=r or R*0.62; pts=[]
    for i in range(16):
        a=math.radians(rot+i*22.5); rr=R if i%2==0 else r
        pts.append((cx+rr*math.cos(a),cy+rr*math.sin(a)))
    return P(pts)
def khatam(cx,cy,R):
    """نجمة من مربعين متداخلين."""
    sq=lambda rot: P([(cx+R*math.cos(math.radians(rot+45+90*i)),cy+R*math.sin(math.radians(rot+45+90*i))) for i in range(4)])
    return sq(0)+" "+sq(45)
def ring_of(fn,cx,cy,R,n,size,phase=0):
    return "".join(fn(cx+R*math.cos(2*math.pi*i/n+phase),cy+R*math.sin(2*math.pi*i/n+phase),size,i) for i in range(n))
def beads(cx,cy,R,n,r,fill=ACC):
    return ring_of(lambda x,y,s,i: f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{s}" fill="{fill}"/>',cx,cy,R,n,r)
def stars_ring(cx,cy,R,n,s,fill=ACC):
    return ring_of(lambda x,y,s_,i: f'<path fill="{fill}" d="{star8(x,y,s_)}"/>',cx,cy,R,n,s)
def rope(cx,cy,R,n=56,w=6,fill=ACC):
    """حبل مجدول: بيضاويات مائلة على الدائرة."""
    out=[]
    for i in range(n):
        a=2*math.pi*i/n; x,y=cx+R*math.cos(a),cy+R*math.sin(a)
        out.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{w*1.15:.1f}" ry="{w*0.45:.1f}" transform="rotate({math.degrees(a)+60:.1f} {x:.1f} {y:.1f})" fill="{fill}"/>')
    return "".join(out)
def rays(cx,cy,R,r,n=48):
    return P([(cx+(R if i%2==0 else r)*math.cos(math.pi*i/n),cy+(R if i%2==0 else r)*math.sin(math.pi*i/n)) for i in range(2*n)])
def scallop(cx,cy,R,n=24,depth=6):
    pts=[]
    for i in range(720):
        t=2*math.pi*i/720; rr=R-depth*abs(math.sin(n*t/2))
        pts.append((cx+rr*math.cos(t),cy+rr*math.sin(t)))
    return P(pts)
def guilloche(c=128,R=118,r=84,n=9,lines=14,width=0.6,color=INK,cx=None,cy=None):
    cx=cx if cx is not None else c; cy=cy if cy is not None else c; out=[]
    for k in range(lines):
        ph=2*math.pi*k/lines/n; pts=[]
        for i in range(541):
            t=2*math.pi*i/540
            rad=(R+r)/2+(R-r)/2*math.sin(n*t+ph*n)*math.cos(3*t+ph)
            pts.append((cx+rad*math.cos(t),cy+rad*math.sin(t)))
        out.append(f'<path fill="none" stroke="{color}" stroke-width="{width}" d="{P(pts)}"/>')
    return "".join(out)
def wax(cx,cy,R):
    pts=[]
    for i in range(360):
        t=2*math.pi*i/360; rr=R*(1+0.035*math.sin(7*t)+0.025*math.sin(13*t+1)+0.02*math.sin(3*t+2))
        pts.append((cx+rr*math.cos(t),cy+rr*math.sin(t)))
    return P(pts)
def arcs(i,ar,en,cx,cy,r1,r2,ar_size,en_size,fill=INK):
    return (f'<defs><path id="la{i}" d="M{cx-r1} {cy}A{r1} {r1} 0 0 1 {cx+r1} {cy}"/><path id="lb{i}" d="M{cx-r2} {cy}A{r2} {r2} 0 0 0 {cx+r2} {cy}"/></defs>'
            f'<text font-family="Aref Ruqaa" font-weight="700" font-size="{ar_size}" fill="{fill}" text-anchor="middle" direction="rtl"><textPath href="#la{i}" startOffset="50%">{ar}</textPath></text>'
            f'<text font-family="Cinzel" font-weight="700" font-size="{en_size}" letter-spacing="{en_size*0.45:.0f}" fill="{fill}" text-anchor="middle" direction="ltr"><textPath href="#lb{i}" startOffset="50%">{en}</textPath></text>')

# الحرف المشترك: يُقرأ «I» بالإنجليزي و«إ» بالعربي (الهمزة تحته).
def IA(x,y,h,fill=ACC,hamza=ACC):
    w=h*0.16; s=w*0.85; t=h*0.07
    return (f'<path fill="{fill}" d="M{x-w/2-s} {y} h{w+2*s} v{t} h-{s} v{h-2*t} h{s} v{t} h-{w+2*s} v-{t} h{s} v-{h-2*t} h-{s} z"/>'
            f'<text x="{x}" y="{y+h+h*0.42}" font-family="Aref Ruqaa" font-weight="700" font-size="{h*0.5}" fill="{hamza}" text-anchor="middle" direction="rtl">ء</text>')
def wordmark(cx,base,size=1.0,ink=INK,acc=ACC):
    """«سطبلي ▌STABLI»: يمين الحرف يُقرأ إسطبلي، ويساره ISTABLI."""
    ar,en,h=96*size,60*size,90*size
    return (f'<text x="{cx-16*size}" y="{base}" font-family="Aref Ruqaa" font-weight="700" font-size="{ar}" fill="{ink}" text-anchor="end" direction="ltr">سطبلي</text>'
            +IA(cx,base-h,h,acc,acc)
            +f'<text x="{cx+20*size}" y="{base}" font-family="Cinzel" font-weight="600" font-size="{en}" letter-spacing="{2*size}" fill="{ink}" direction="ltr">STABLI</text>')
def rule(cx,y,half,fill=ACC):
    return (f'<rect x="{cx-half}" y="{y-0.8}" width="{half-14}" height="1.6" fill="{fill}"/><rect x="{cx+14}" y="{y-0.8}" width="{half-14}" height="1.6" fill="{fill}"/>'
            f'<path fill="{fill}" d="{star8(cx,y,9)}"/>')
def corners(x0,y0,x1,y1,fill=ACC,s=16):
    out=""
    for x,y in ((x0,y0),(x1,y0),(x0,y1),(x1,y1)):
        out+=f'<path fill="{fill}" d="{star8(x,y,s,s*0.45)}"/>'
    return out
def horse_at(x,y,scale,fill=INK):
    return f'<g transform="translate({x} {y}) scale({scale})" fill="{fill}">{HORSE}</g>'
def lock_with_mark(mark_svg,mx=372,my=32,ar_x=350,font="Amiri"):
    return (f'<g transform="translate({mx} {my})">{mark_svg}</g>'
            f'<text x="{ar_x}" y="150" font-family="{font}" font-weight="700" font-size="84" fill="{INK}" text-anchor="end" direction="ltr">إسطبلي</text>'
            +rule(ar_x-128,190,128)+
            f'<text x="{ar_x-128}" y="236" direction="ltr" font-family="Cinzel" font-weight="600" font-size="26" letter-spacing="10" fill="{INK}" text-anchor="middle">ISTABLI</text>')

O=[]
def add(key,name,base,horse,idea,mark,lockup,light,dark): O.append(dict(key=key,name=name,base=base,horse=horse,idea=idea,mark=mark,lockup=lockup,light=light,dark=dark,by="Claude"))

# ١ الحرف الملكي: الاسم المزدوج تحته فاصل بنجمة ثمانية، وفوقه تاج من نجوم صغيرة.
m=(f'<circle cx="128" cy="128" r="124" fill="{PAP}"/><path fill="none" stroke="{ACC}" stroke-width="2" d="{star8(128,128,112,92)}"/>'
   f'<path fill="none" stroke="{ACC}" stroke-width="1" d="{star8(128,128,104,84)}"/>'+IA(128,62,104))
l=("".join(f'<path fill="{ACC}" d="{star8(320+dx,58,s)}"/>' for dx,s in ((-36,5),(0,9),(36,5)))
   +wordmark(320,190,1.0)+rule(320,262,170)+f'<text x="320" y="300" font-family="Aref Ruqaa" font-weight="700" font-size="22" fill="{INK}" text-anchor="middle" direction="rtl">إسطبلك وخيلك أقرب إليك</text>')
add("l1","الحرف الملكي","٣",False,"الحرف المشترك «إ / I» بالذهب، وفوقه تاج من ثلاث نجوم ثمانية، وتحته فاصل مزخرف وشعار المنصة.",m,l,
    ("#F5F1E8","#141414","url(#foil)"),("#0B0B0B","#F3EDE2","url(#foil)"))

# ٢ علبة العطر: الاسم المزدوج داخل إطار مزدوج بزوايا نجمية.
m=(f'<rect x="10" y="10" width="236" height="236" rx="18" fill="{PAP}"/><rect x="24" y="24" width="208" height="208" fill="none" stroke="{ACC}" stroke-width="3"/>'
   f'<rect x="32" y="32" width="192" height="192" fill="none" stroke="{ACC}" stroke-width="1"/>'+corners(24,24,232,232,ACC,13)+IA(128,58,108))
l=(f'<rect x="28" y="28" width="584" height="264" fill="none" stroke="{ACC}" stroke-width="3"/><rect x="40" y="40" width="560" height="240" fill="none" stroke="{ACC}" stroke-width="1"/>'
   +corners(28,28,612,292,ACC,18)+wordmark(320,196,0.95))
add("l2","علبة العطر","٣",False,"الاسم المزدوج داخل إطار مذهّب بخطين وزوايا نجمية، كعلب العطور والساعات الفاخرة.",m,l,
    ("#F2EEE6","#2A0F1A","url(#foil)"),("#200A13","#F4E9E0","url(#foil)"))

# ٣ ختم الحرف: الحرف المشترك في قلب ختم بحزام نجوم وخرز.
m=(f'<circle cx="128" cy="128" r="124" fill="{PAP}"/><circle cx="128" cy="128" r="120" fill="none" stroke="{ACC}" stroke-width="3"/>'
   +stars_ring(128,128,104,28,4.2)+f'<circle cx="128" cy="128" r="94" fill="none" stroke="{ACC}" stroke-width="1"/>'
   +arcs("3",'إسطبلي','ISTABLI',128,128,72,84,26,12)+IA(128,84,70)+beads(128,128,112,0,0))
l=(f'<g transform="translate(26 32)">{m}</g>'+wordmark(436,180,0.62)+rule(440,226,150))
add("l3","ختم الحرف","٣",False,"ختم دائري بحزام من النجوم الثمانية، والاسمان على قوسيه، والحرف المشترك في قلبه.",m,l,
    ("#F3F0E8","#0F1B2E","url(#foil)"),("#0A1322","#F1EEE7","url(#foil)"))

# ٤ المحراب: الحرف تحت قوس مدبب بخطوط متوازية.
arch=lambda x,y,w,h: f"M{x} {y+h} V{y+h*0.42} C{x} {y+h*0.12} {x+w*0.36} {y+h*0.06} {x+w/2} {y} C{x+w*0.64} {y+h*0.06} {x+w} {y+h*0.12} {x+w} {y+h*0.42} V{y+h}"
m=(f'<rect x="10" y="10" width="236" height="236" rx="56" fill="{PAP}"/>'
   f'<path fill="none" stroke="{ACC}" stroke-width="3" d="{arch(52,30,152,196)}"/><path fill="none" stroke="{ACC}" stroke-width="1" d="{arch(64,46,128,180)}"/>'
   f'<path fill="{ACC}" d="{star8(128,30,9)}"/>'+IA(128,98,96))
l=(f'<path fill="none" stroke="{ACC}" stroke-width="2.5" d="{arch(120,20,400,280)}"/><path fill="none" stroke="{ACC}" stroke-width="1" d="{arch(134,34,372,266)}"/>'
   f'<path fill="{ACC}" d="{star8(320,20,11)}"/>'+wordmark(320,214,0.86))
add("l4","المحراب","٣",False,"الحرف المشترك تحت قوس مدبب من العمارة الإسلامية، بخطين مذهبين ونجمة في الذروة.",m,l,
    ("#F4EFE6","#13302F","url(#foil)"),("#0B1E1D","#EEF1EC","url(#foil)"))

# ٥ الحرف على الغيلوش: يجمع الاختيارين: الحرف المشترك فوق نقش الشهادة.
m=(f'<circle cx="128" cy="128" r="124" fill="{PAP}"/>'+guilloche(width=0.55,color=ACC)+f'<circle cx="128" cy="128" r="80" fill="{PAP}" stroke="{ACC}" stroke-width="2"/>'+IA(128,74,82,ACC,ACC))
l=(f'<g transform="translate(372 32)">{m}</g>'+wordmark(196,190,0.62)+rule(196,232,140))
add("l5","حرف الشهادة","٣ + ٤",False,"يجمع اختياريك: الحرف المشترك بالذهب في قلب نقش «الغيلوش» الذي تُطبع به الشهادات والعملات.",m,l,
    ("#F1F0EC","#16303D","url(#foil)"),("#0B1A22","#ECF0F1","url(#foil)"))

# ٦ الشهادة الملكية: غيلوش، وحزام نجوم، والاسمان على القوس، والخيل بالذهب.
m=(f'<circle cx="128" cy="128" r="124" fill="{PAP}"/>'+guilloche(R=122,r=96,width=0.5,color=ACC)
   +f'<circle cx="128" cy="128" r="94" fill="{PAP}" stroke="{ACC}" stroke-width="2.5"/>'+stars_ring(128,128,86,24,3)
   +f'<circle cx="128" cy="128" r="78" fill="none" stroke="{ACC}" stroke-width="1"/>'+horse_at(78,72,0.4,ACC))
l=lock_with_mark(m)
add("l6","الشهادة الملكية","٤",True,"نقش الغيلوش بحزام من النجوم الثمانية، والخيل العربي بالذهب في القلب. أفخم صيغة للشهادة.",m,l,
    ("#F1F0EC","#0F2833","url(#foil)"),("#081820","#ECF0F1","url(#foil)"))

# ٧ الوسام: أشعة كأوسمة الشرف، وشريطان معلقان.
m=(f'<path fill="{ACC}" d="M92 176 L70 252 L92 238 L104 254 L120 186Z M164 176 L186 252 L164 238 L152 254 L136 186Z" opacity=".85"/>'
   f'<path fill="{ACC}" d="{rays(128,112,108,96,40)}"/><circle cx="128" cy="112" r="92" fill="{PAP}"/>'
   +guilloche(c=128,R=90,r=70,width=0.45,color=ACC,cy=112)+f'<circle cx="128" cy="112" r="66" fill="{PAP}" stroke="{ACC}" stroke-width="2"/>'+horse_at(88,68,0.33,INK))
l=lock_with_mark(m,372,40)
add("l7","الوسام","٤",True,"الشهادة في هيئة وسام شرف: أشعة ذهبية حول نقش الغيلوش، وشريطان معلقان تحته.",m,l,
    ("#F4F0E8","#16213A","url(#foil)"),("#0D1426","#F2EEE6","url(#foil)"))

# ٨ ختم الشمع: ختم شمع أحمر والخيل مكبوس فيه.
emb=lambda dx,dy,fill: f'<g transform="translate({76+dx} {70+dy}) scale(0.42)" fill="{fill}">{HORSE}</g>'
m=(f'<path fill="url(#wax)" d="{wax(128,128,114)}"/><circle cx="128" cy="128" r="88" fill="none" stroke="#5E0F17" stroke-width="5" opacity=".55"/>'
   f'<circle cx="128" cy="128" r="88" fill="none" stroke="#E87A72" stroke-width="1.2" opacity=".5" transform="translate(-1 -1)"/>'
   +emb(1.6,1.6,"#4E0A12")+emb(-1,-1,"#F09A90")+emb(0,0,"#A3242E")
   +arcs("8",'إسطبلي','ISTABLI',128,128,94,106,22,11,"#F6D2C4"))
l=lock_with_mark(m,372,32)
add("l8","ختم الشمع","٤",True,"ختم شمع أحمر كأختام الرسائل الملكية، والخيل مكبوس في الشمع والاسمان على حافته.",m,l,
    ("#F5EFE6","#2A1A14","url(#foil)"),("#140D0A","#F2E6D8","url(#foil)"))

# ٩ النجمة والخيل: الخيل داخل خاتم ثماني مزخرف بالغيلوش، مع الاسم المزدوج.
m=(f'<rect x="10" y="10" width="236" height="236" rx="56" fill="{PAP}"/><path fill="none" stroke="{ACC}" stroke-width="3" d="{khatam(128,128,108)}"/>'
   f'<path fill="none" stroke="{ACC}" stroke-width="1" d="{khatam(128,128,96)}"/>'+guilloche(R=84,r=60,n=8,lines=10,width=0.45,color=ACC)
   +f'<circle cx="128" cy="128" r="58" fill="{PAP}" stroke="{ACC}" stroke-width="1.5"/>'+horse_at(92,88,0.29,INK))
l=(f'<g transform="translate(376 32)">{m}</g>'+wordmark(196,186,0.62)+rule(196,230,140))
add("l9","النجمة والخيل","٣ + ٤",True,"الخيل في قلب نجمة ثمانية (خاتم) منقوشة بالغيلوش، وبجانبه الاسم المزدوج بالحرف المشترك.",m,l,
    ("#F3EFE7","#1C1022","url(#foil-rose)"),("#140B19","#F3EAF2","url(#foil-rose)"))

# ١٠ الحبل المجدول: الخيل داخل حلقة حبل مجدول كحبال الخيل، وحولها الاسمان.
m=(f'<circle cx="128" cy="128" r="124" fill="{PAP}"/>'+rope(128,128,112,64,6.5)+f'<circle cx="128" cy="128" r="100" fill="none" stroke="{ACC}" stroke-width="1"/>'
   +arcs("10",'إسطبلي','ISTABLI',128,128,80,92,24,11)+horse_at(90,86,0.3,INK))
l=lock_with_mark(m)
add("l10","الحبل المجدول","٤",True,"الخيل داخل حلقة من حبل مجدول كحبال الخيل والسروج، والاسمان على قوسين.",m,l,
    ("#F4EEE4","#2B1A10","url(#foil-copper)"),("#140D08","#F0E3D0","url(#foil-copper)"))

json.dump(O,open(os.path.join(W,"lux.json"),"w"),ensure_ascii=False)
print(len(O), sum(len(o["mark"])+len(o["lockup"]) for o in O))
