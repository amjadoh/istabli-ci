# خمسة مقترحات ماركة من Claude. كل مقترح: رمز/ختم 256×256، وشعار كامل 640×320، بمتغيرات الألوان --ink و--accent و--paper.
import math, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from brush import emblem
W=os.path.dirname(__file__)
INK,ACC,PAP="var(--ink)","var(--accent)","var(--paper)"
HORSE="".join(f'<path d="{d}"/>' for d in emblem(1.2))

def horseshoe(x,y,s=1.0,rot=0,fill=ACC):
    """حدوة صغيرة مفتوحة للأعلى، مع ثقوب المسامير."""
    return (f'<g transform="translate({x} {y}) rotate({rot}) scale({s})">'
            f'<path fill="{fill}" fill-rule="evenodd" d="M-10 -8 C-12 6 -6 14 0 14 C6 14 12 6 10 -8 L6 -8 C7 3 4 9 0 9 C-4 9 -7 3 -6 -8 Z"/>'
            f'<circle cx="-8" cy="1" r="1" fill="{PAP}"/><circle cx="8" cy="1" r="1" fill="{PAP}"/></g>')

def arc_text(i,ar,en,r1=106,r2=124,c=128,ar_size=34,en_size=17,font="Aref Ruqaa"):
    return (f'<defs><path id="ta{i}" d="M{c-r1} {c}A{r1} {r1} 0 0 1 {c+r1} {c}"/><path id="tb{i}" d="M{c-r2} {c}A{r2} {r2} 0 0 0 {c+r2} {c}"/></defs>'
            f'<text font-family="{font}" font-weight="700" font-size="{ar_size}" fill="{INK}" text-anchor="middle" direction="rtl"><textPath href="#ta{i}" startOffset="50%">{ar}</textPath></text>'
            f'<text direction="ltr" font-family="Cinzel" font-weight="700" font-size="{en_size}" letter-spacing="7" fill="{INK}" text-anchor="middle" direction="ltr"><textPath href="#tb{i}" startOffset="50%">{en}</textPath></text>')

# ── ١ الوسم: علامة كَيّ بدوية أصلية. ألف قائمة داخل حدوة، ونقطتان كمسامير. تُكوى على الجلد وتُختم.
def wasm(fill=INK,acc=ACC):
    return (f'<path fill="{fill}" d="M118 40 h20 v128 h-20z"/>'
            f'<path fill="{fill}" fill-rule="evenodd" d="M64 104 C58 168 86 214 128 214 C170 214 198 168 192 104 L170 104 C174 150 156 192 128 192 C100 192 82 150 86 104 Z"/>'
            f'<path fill="{acc}" d="M128 226 l10 10 -10 10 -10 -10z"/>'
            +"".join(f'<circle cx="{x}" cy="{y}" r="3.2" fill="{PAP}"/>' for x,y in ((76,126),(80,154),(92,180),(180,126),(176,154),(164,180))))
m1=f'<circle cx="128" cy="128" r="124" fill="{PAP}"/>'+f'<g transform="translate(26 12) scale(0.8)">{wasm()}</g>'
l1=(f'<rect x="20" y="40" width="600" height="240" rx="36" fill="{PAP}"/><rect x="34" y="54" width="572" height="212" rx="26" fill="none" stroke="{INK}" stroke-width="2" stroke-dasharray="7 6"/>'
    f'<g transform="translate(424 64) scale(0.74)">{wasm()}</g>'
    f'<text x="400" y="168" font-family="Reem Kufi" font-weight="700" font-size="76" fill="{INK}" text-anchor="start" direction="rtl">إسطبلي</text>'
    f'<text x="400" y="214" direction="ltr" font-family="Cinzel" font-weight="700" font-size="24" letter-spacing="9" fill="{ACC}" text-anchor="end">ISTABLI</text>')

# ── ٢ نقاط الحوافر: الاسم بلا نقاط، ونقاطه حدوات تمشي كأثر خيل.
l2=(f'<text x="320" y="190" font-family="Reem Kufi" font-weight="700" font-size="150" fill="{INK}" text-anchor="middle" direction="rtl">إسطٮلى</text>'
    +horseshoe(346,224,1.25,-6)+horseshoe(150,226,1.25,6)+horseshoe(190,226,1.25,-6)
    +f'<text x="320" y="300" direction="ltr" font-family="Marcellus" font-size="28" letter-spacing="14" fill="{INK}" text-anchor="middle">ISTABLI</text>')
m2=(f'<rect x="8" y="8" width="240" height="240" rx="56" fill="{PAP}"/>'
    f'<text x="140" y="190" font-family="Reem Kufi" font-weight="700" font-size="220" fill="{INK}" text-anchor="middle" direction="rtl">ٮ</text>'
    +horseshoe(128,216,2.0,0))

# ── ٣ حرف بلغتين: خط واحد يُقرأ «إ» بالعربي و«I» بالإنجليزي. يمين الخط «سطبلي» ويساره STABLI.
def stroke_IA(x,y,h=150,w=20,fill=INK,acc=ACC):
    s=w*0.9
    return (f'<path fill="{fill}" d="M{x-w/2-s} {y} h{w+2*s} v8 h-{s} v{h-16} h{s} v8 h-{w+2*s} v-8 h{s} v-{h-16} h-{s} z"/>'
            f'<text x="{x}" y="{y+h+h*0.42}" font-family="Aref Ruqaa" font-weight="700" font-size="{h*0.5}" fill="{acc}" text-anchor="middle" direction="rtl">ء</text>')
l3=(f'<text x="300" y="194" font-family="Aref Ruqaa" font-weight="700" font-size="100" fill="{INK}" text-anchor="end" direction="ltr">سطبلي</text>'
    +stroke_IA(320,108,92,16)
    +f'<text x="340" y="194" direction="ltr" font-family="Cinzel" font-weight="600" font-size="64" letter-spacing="2" fill="{INK}">STABLI</text>')
m3=(f'<circle cx="128" cy="128" r="122" fill="{PAP}"/><circle cx="128" cy="128" r="118" fill="none" stroke="{INK}" stroke-width="4"/><circle cx="128" cy="128" r="84" fill="none" stroke="{ACC}" stroke-width="1.5"/>'
    +arc_text(3,"إسطبلي","ISTABLI",98,108,128,30,15)+stroke_IA(128,66,96,16))

# ── ٤ الشهادة: ختم «غيلوش» كأوراق النقد وشهادات الأصالة، وفي قلبه الخيل.
def guilloche(c=128,R=118,r=84,n=9,lines=14,width=0.7,color=INK):
    out=[]
    for k in range(lines):
        ph=2*math.pi*k/lines/n; pts=[]
        for i in range(721):
            t=2*math.pi*i/720
            rad=(R+r)/2+(R-r)/2*math.sin(n*t+ph*n)*math.cos(3*t+ph)
            pts.append(f"{c+rad*math.cos(t):.1f} {c+rad*math.sin(t):.1f}")
        out.append(f'<path fill="none" stroke="{color}" stroke-width="{width}" d="M{" L".join(pts)}Z"/>')
    return "".join(out)
m4=(f'<circle cx="128" cy="128" r="124" fill="{PAP}"/>'+guilloche(width=0.6)+f'<circle cx="128" cy="128" r="82" fill="{PAP}" stroke="{ACC}" stroke-width="2"/>'
    f'<g transform="translate(66 62) scale(0.5)" fill="{INK}">{HORSE}</g>')
l4=(f'<g transform="translate(372 32)">{m4}</g>'
    f'<text x="352" y="146" font-family="Amiri" font-weight="700" font-size="84" fill="{INK}" text-anchor="end" direction="ltr">إسطبلي</text>'
    f'<rect x="96" y="176" width="256" height="1.5" fill="{ACC}"/>'
    f'<text x="352" y="224" direction="ltr" font-family="Cinzel" font-weight="600" font-size="26" letter-spacing="10" fill="{INK}" text-anchor="end">ISTABLI</text>')

# ── ٥ العِنان: كشيدة الاسم العربي تمتد عِناناً، والاسم الإنجليزي يمشي عليها.
from brush import stroke, S as BS
REIN=stroke(BS(176,196, 150,222, 96,226, 66,206, 44,190, 40,164, 58,150),15,"tear")
l5=(f'<text x="600" y="150" font-family="Amiri" font-weight="700" font-size="92" fill="{INK}" text-anchor="start" direction="rtl">إسطـــــــــبلي</text>'
    f'<text x="404" y="132" direction="ltr" font-family="Cormorant Garamond" font-weight="600" font-size="26" letter-spacing="8" fill="{ACC}" text-anchor="middle">ISTABLI</text>')
m5=(f'<rect x="8" y="8" width="240" height="240" rx="56" fill="{PAP}"/>'
    f'<text x="168" y="188" font-family="Aref Ruqaa" font-weight="700" font-size="190" fill="{INK}" text-anchor="middle" direction="rtl">إ</text>'
    f'<path fill="{ACC}" d="{REIN}"/>'+horseshoe(70,134,1.5,-25))

MINE=[
 dict(key="c1",name="الوسم",horse=False,idea="علامة كَيّ بدوية أصلية (وَسم) كالتي تُعلَّم بها الخيل: ألف قائمة داخل حدوة. تُكوى على الجلد وتُطبع ختماً.",mark=m1,lockup=l1,
      light=("#EFE4D2","#2A1A10","url(#foil-copper)"),dark=("#120C08","#EFE2CC","url(#foil-copper)")),
 dict(key="c2",name="نقاط الحوافر",horse=True,idea="الاسم مكتوب بلا نقاط، ونقاطه حدوات تمشي تحته كأثر خيل مرّ على الحروف.",mark=m2,lockup=l2,
      light=("#F3EFE6","#0F1D33","url(#foil)"),dark=("#0A1424","#F2EEE6","url(#foil)")),
 dict(key="c3",name="حرف بلغتين",horse=False,idea="خط واحد في المنتصف يُقرأ «إ» لمن يقرأ بالعربي و«I» لمن يقرأ بالإنجليزي: يمينه «سطبلي» ويساره STABLI.",mark=m3,lockup=l3,
      light=("#F5F1EA","#111111","url(#foil)"),dark=("#0B0B0B","#F1EBE0","url(#foil)")),
 dict(key="c4",name="الشهادة",horse=True,idea="ختم بنقوش «غيلوش» دقيقة كأوراق النقد وشهادات الأصالة، وفي قلبه الخيل العربي. فخامة وثقة.",mark=m4,lockup=l4,
      light=("#F1F0EC","#16303D","url(#foil)"),dark=("#0B1A22","#ECF0F1","url(#foil)")),
 dict(key="c5",name="العِنان",horse=True,idea="كشيدة الاسم العربي تمتد كالعِنان، والاسم الإنجليزي يمشي فوقها. اللغتان على خط واحد.",mark=m5,lockup=l5,
      light=("#F7EFEA","#3A0F1C","url(#foil-rose)"),dark=("#1C0910","#F6E7E2","url(#foil-rose)")),
]
for m in MINE: m["by"]="Claude"
json.dump(MINE,open(os.path.join(W,"mine.json"),"w"),ensure_ascii=False)
print("ok", sum(len(m["mark"])+len(m["lockup"]) for m in MINE))
