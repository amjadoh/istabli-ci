# ختم الشمع (اختيار أمجد) بألوان مختلفة. نفس الختم والخيل المكبوس، ويتغير لون الشمع ولون الكبس.
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import lux
from lux import wax, arcs, HORSE
W=os.path.dirname(__file__)
# (المعرّف، الاسم، تدرج الشمع [فاتح، وسط، داكن]، ظل الكبس، إضاءة الكبس، لون الكتابة على الحافة)
WAXES=[
 # درجات الذهبي (المعتمد)
 ("g-classic","الذهبي الكلاسيكي",("#F3D990","#C99A3E","#8A6424"),"#6A4A15","#FFF0C4","#4A3410"),
 ("g-champagne","ذهبي الشمبانيا",("#F8EBCB","#DCC28C","#9E8150"),"#7A6038","#FFF8E6","#5A4526"),
 ("g-antique","الذهبي العتيق",("#E4BC70","#A97A31","#5E3F12"),"#3E2908","#F5D79C","#F8E3B8"),
 ("g-rose","الذهبي الوردي",("#F3D2BE","#C99073","#7E4B35"),"#5E3423","#FFE8DA","#4E2C1E"),
 ("g-bright","الذهبي الساطع",("#FFE58A","#E0AA2D","#8C5E0A"),"#6B4605","#FFF4C2","#4A3204"),
 # درجات الرمادي
 ("s-silver","الفضي",("#F4F5F6","#BFC4C9","#70767C"),"#545A60","#FFFFFF","#3A3F44"),
 ("s-platinum","البلاتيني",("#E8EEF3","#AAB6C1","#5E6A75"),"#46515C","#F7FBFF","#2F3943"),
 ("s-stone","الرمادي الحجري",("#DDD7CD","#A69E92","#5E574F"),"#433D36","#F2EEE7","#3A342D"),
 ("s-graphite","الفحمي",("#8C9095","#4F5357","#1E2023"),"#0E0F11","#B5B9BE","#E7E9EC"),
]
def defs():
    radial="".join(f'<radialGradient id="{i}" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="{a}"/><stop offset=".55" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></radialGradient>' for i,_,(a,b,c),*_ in WAXES)
    # تدرج خطي من ألوان الشمع نفسها: للخط والنجمة تحت الاسم
    linear="".join(f'<linearGradient id="{i}-line" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c}"/><stop offset=".4" stop-color="{a}"/><stop offset=".6" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>' for i,_,(a,b,c),*_ in WAXES)
    return radial+linear
def seal(i,mid,shadow,light,text):
    emb=lambda dx,dy,fill: f'<g transform="translate({76+dx} {70+dy}) scale(0.42)" fill="{fill}">{HORSE}</g>'
    return (f'<path fill="url(#{i})" d="{wax(128,128,114)}"/><circle cx="128" cy="128" r="88" fill="none" stroke="{shadow}" stroke-width="5" opacity=".55"/>'
            f'<circle cx="128" cy="128" r="88" fill="none" stroke="{light}" stroke-width="1.2" opacity=".5" transform="translate(-1 -1)"/>'
            +emb(1.6,1.6,shadow)+emb(-1,-1,light)+emb(0,0,mid)
            +arcs(i,'إسطبلي','ISTABLI',128,128,94,106,22,11,text))
O=[]
for i,name,(a,b,c),shadow,light,text in WAXES:
    m=seal(i,b,shadow,light,text)
    grey=i.startswith("s-")
    light=("#F4F3F1","#1F2124",f"url(#{i}-line)") if grey else ("#F6F0E6","#2A1A10",f"url(#{i}-line)")
    dark=("#111214","#ECEDEE",f"url(#{i}-line)") if grey else ("#140D08","#F2E6D2",f"url(#{i}-line)")
    O.append(dict(key=i,name=name,horse=True,by=("درجات الرمادي" if grey else "درجات الذهبي"),
                  idea=(f"ختم الشمع بلون {name}، والخط والنجمة تحت الاسم بنفس لون الشمع." ),
                  mark=m,lockup=lux.lock_with_mark(m,372,32),light=light,dark=dark,
                  accent_css=f"linear-gradient(135deg,{c},{a} 40%,{b} 60%,{c})",accent_name=f"شمع {name}"))
json.dump({"defs":defs(),"items":O},open(os.path.join(W,"wax.json"),"w"),ensure_ascii=False)
print(len(O))
