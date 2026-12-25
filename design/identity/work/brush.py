# رسم بضربات فرشاة: كل ضربة خط وسطي (منحنيات بيزيه) بسماكة تتغير على طولها، كقلم القصب.
import math, json, os
W=os.path.dirname(__file__)

def cubic(p0,p1,p2,p3,t):
    u=1-t
    x=u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0]
    y=u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]
    return (x,y)

def sample(segs,n=18):
    pts=[]
    for i,(p0,p1,p2,p3) in enumerate(segs):
        for k in range(n+1):
            if i>0 and k==0: continue
            pts.append(cubic(p0,p1,p2,p3,k/n))
    return pts

PROFILES={
 "lens": lambda t: math.sin(math.pi*t)**0.7,                       # رفيع – سميك – رفيع
 "tear": lambda t: min(1,t*9)**0.6*(1-t)**0.75,                    # يبدأ ممتلئاً وينتهي بشعرة
 "rise": lambda t: t**0.75*min(1,(1-t)*9)**0.6,                    # عكسها
 "even": lambda t: min(1,t*7,(1-t)*7)**0.5,                        # ثابت بطرفين مدببين
}

def stroke(segs,width,profile="lens",n=10):
    pts=sample(segs,n); m=len(pts); left=[]; right=[]
    # أطوال تراكمية لتوزيع السماكة على طول الضربة الفعلي
    d=[0]
    for i in range(1,m): d.append(d[-1]+math.dist(pts[i-1],pts[i]))
    total=d[-1] or 1
    for i,(x,y) in enumerate(pts):
        a=pts[max(i-1,0)]; b=pts[min(i+1,m-1)]
        dx,dy=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dy) or 1
        nx,ny=-dy/L,dx/L
        w=width*PROFILES[profile](d[i]/total)/2
        left.append((x+nx*w,y+ny*w)); right.append((x-nx*w,y-ny*w))
    ring=left+right[::-1]
    # مسار ناعم: النقاط نقاط تحكم، ومنتصفاتها نقاط مرور
    mid=lambda a,b: ((a[0]+b[0])/2,(a[1]+b[1])/2)
    k=len(ring); s=mid(ring[-1],ring[0])
    out=[f"M{s[0]:.1f} {s[1]:.1f}"]
    for i in range(k):
        c=ring[i]; e=mid(ring[i],ring[(i+1)%k])
        out.append(f"Q{c[0]:.1f} {c[1]:.1f} {e[0]:.1f} {e[1]:.1f}")
    return "".join(out)+"Z"

def S(*nums):
    """سلسلة منحنيات: نقطة بداية ثم ثلاثيات (تحكم١، تحكم٢، نهاية)."""
    p=[(nums[i],nums[i+1]) for i in range(0,len(nums),2)]
    return [(p[i],p[i+1],p[i+2],p[i+3]) for i in range(0,len(p)-1,3)]

def emblem(k=1.0):
    """رأس خيل عربي يتجه يساراً بضربات فرشاة، وعُرف منساب. k: وزن الخط (١ للشعار، أكبر للأيقونة الصغيرة)."""
    parts=[]
    add=lambda segs,w,prof="lens": parts.append(stroke(segs,w*k,prof))
    # خط الوجه: من الجبهة عبر التقعّر العربي إلى أعلى المنخر
    add(S(132,55, 120,62, 110,72, 105,87, 101,103, 96,117, 84,128, 73,137, 60,142, 50,151),9,"lens")
    # الخطم: التفافة الأنف والشفة السفلى
    add(S(51,149, 42,157, 40,170, 46,179, 52,186, 62,186, 71,180),7.5,"lens")
    # المنخر
    add(S(51,161, 57,157, 64,162, 60,171),6,"tear")
    # الفم
    add(S(48,178, 55,177, 62,175, 68,170),3.6,"rise")
    # الذقن والفك حتى الخد
    add(S(70,181, 81,176, 91,166, 101,158, 111,151, 123,148, 136,147),8,"lens")
    # الخد المستدير
    add(S(151,92, 170,108, 168,140, 134,148),10,"lens")
    # مقدمة العنق من الزور نزولاً
    add(S(153,126, 166,156, 171,198, 158,244),12,"tear")
    # الأذنان
    add(S(137,57, 132,43, 136,30, 146,16),11,"tear")
    add(S(146,16, 152,29, 152,44, 147,57),6.5,"rise")
    add(S(157,58, 159,46, 164,36, 172,26),9,"tear")
    # العين: جفن علوي مقوّس وحدقة لوزية
    add(S(102,87, 109,74, 127,72, 137,83),5,"lens")
    add(S(108,91, 114,84, 125,83, 132,89),9.5,"lens")
    # الناصية بين الأذنين
    add(S(143,52, 131,60, 123,70, 122,86),6.5,"tear")
    # العُرف: خصل تتموج مع الريح من قمة العنق
    add(S(159,60, 186,48, 214,58, 230,84, 240,100, 240,118, 252,128),12,"tear")
    add(S(168,72, 198,70, 222,90, 230,120, 235,140, 236,156, 250,170),14,"tear")
    add(S(176,90, 204,96, 220,120, 224,152, 227,176, 232,194, 246,210),14,"tear")
    add(S(181,110, 204,124, 214,150, 216,182, 218,208, 224,228, 238,244),14,"tear")
    add(S(184,132, 200,150, 206,176, 206,206, 206,228, 210,244, 220,256),12,"tear")
    add(S(160,57, 180,40, 206,38, 226,50, 238,57, 246,68, 250,80),7,"tear")
    return parts

# ظل رأس الخيل (شكل مصمت نظيف يصلح للأختام والأحجام الصغيرة). الهيكل نفسه الذي بُنيت عليه ضربات الفرشاة.
SILHOUETTE=("M132 52 C122 60 113 67 108 74 C101 86 97 98 91 109 C85 120 74 129 66 138 C58 145 50 151 46.5 157 "
     "C42 163 41 171 44 177 C46.5 183 54 187.5 62 185 C68 183 74 179 79 175.5 C86 169 92 161 99 155 "
     "C108 148 118 147 130 147 C143 147 155 139 157 123 C167 150 171 200 163 256 L214 256 "
     "C214 190 210 120 190 86 C182 73 171 63 159 57 C161 47 163 37 164 28 C157 32 152 40 150 49 L148 49 "
     "C148 39 146 30 143 22 C136 29 132 40 132 52 Z")

def mane(k=1.0):
    """خصل العُرف وحدها (تُركّب على الظل المصمت)."""
    out=[]
    add=lambda segs,w,prof="tear": out.append(stroke(segs,w*k,prof))
    add(S(159,60, 186,48, 214,58, 230,84, 240,100, 240,118, 252,128),13)
    add(S(168,72, 198,70, 222,90, 230,120, 235,140, 236,156, 250,170),15)
    add(S(176,90, 204,96, 220,120, 224,152, 227,176, 232,194, 246,210),15)
    add(S(181,110, 204,124, 214,150, 216,182, 218,208, 224,228, 238,244),15)
    add(S(184,132, 200,150, 206,176, 206,206, 206,228, 210,244, 220,256),13)
    add(S(160,57, 180,40, 206,38, 226,50, 238,57, 246,68, 250,80),7)
    return out

def brand_horse():
    """خيل الماركة: ظل مصمت للرأس والعنق مع عُرف بضربات الفرشاة. لونان: --logo-ink و --logo-eye للعين."""
    eye='<ellipse cx="118" cy="88" rx="7.5" ry="4.6" transform="rotate(-38 118 88)" fill="var(--logo-eye)"/>'
    return f'<path fill="var(--logo-ink)" d="{SILHOUETTE}"/>'+"".join(f'<path fill="var(--logo-ink)" d="{d}"/>' for d in mane())+eye

def ring(k=1.0, cx=128, cy=128, r=116, start=-52, sweep=318, width=9):
    """حلقة ختم بضربة فرشاة واحدة، مفتوحة من جهة العُرف."""
    segs=[]; parts=6; step=math.radians(sweep/parts); h=4/3*math.tan(step/4)
    pt=lambda a: (cx+r*math.cos(a), cy+r*math.sin(a))
    for i in range(parts):
        a0=math.radians(start)+i*step; a1=a0+step
        p0=pt(a0); p3=pt(a1)
        p1=(p0[0]-h*r*math.sin(a0), p0[1]+h*r*math.cos(a0)); p2=(p3[0]+h*r*math.sin(a1), p3[1]-h*r*math.cos(a1))
        segs.append((p0,p1,p2,p3))
    return stroke(segs,width*k,"lens",n=8)

INK,ACC="var(--logo-ink)","var(--logo-frame)"
paths=lambda ds,fill: f'<g fill="{fill}">'+"".join(f'<path d="{d}"/>' for d in ds)+"</g>"

def compositions(k):
    """أربعة تكوينات من الرسمة نفسها. k وزن الخط."""
    horse=paths(emblem(k),INK)
    side=f'<g transform="translate(108 52) scale(0.58)">{paths(emblem(k*1.2),INK)}</g>'
    return {
      # الأصيل: الرأس والعُرف المنساب.
      "asil": horse,
      # لقاء: خيلان متقابلان وعُرفاهما للخارج.
      "meeting": side+f'<g transform="translate(256 0) scale(-1 1)">{side}</g>'+f'<path fill="{ACC}" d="M128 214l8 11-8 11-8-11z"/>',
      # سلالة: فرس ومهرها تحت ذقنها.
      "lineage": f'<g transform="translate(46 -4) scale(0.82)">{paths(emblem(k*1.1),INK)}</g><g transform="translate(14 136) scale(0.44)">{paths(emblem(k*1.7),ACC)}</g>',
      # ختم: الرأس داخل حلقة مرسومة بضربة واحدة، والعُرف يخرج منها.
      "seal": f'<path fill="{ACC}" d="{ring(k)}"/><g transform="translate(34 30) scale(0.76)">{paths(emblem(k*1.15),INK)}</g>',
    }

if __name__=="__main__":
    data={"regular":compositions(1.0),"bold":compositions(1.5)}
    json.dump(data,open(os.path.join(W,"..","marks-v3.json"),"w"),ensure_ascii=False)
    json.dump({"horse":brand_horse()},open(os.path.join(W,"..","brand-horse.json"),"w"),ensure_ascii=False)
    open(os.path.join(W,"brand-horse.svg"),"w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{brand_horse().replace("var(--logo-ink)","#2A1F18").replace("var(--logo-eye)","#FAF6EF")}</svg>\n')
    for weight,items in data.items():
        for name,body in items.items():
            body=body.replace(INK,"#2A1F18").replace(ACC,"#A35C1C")
            open(os.path.join(W,f"v3-{name}-{weight}.svg"),"w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{body}</svg>\n')
    print({w:{n:len(b) for n,b in it.items()} for w,it in data.items()})
