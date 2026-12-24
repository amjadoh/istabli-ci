# الهوية المعتمدة (2026-11-17): ختم الشمع الفحمي، والأيقونة: الختم على مربع أسود. اسم «إسطبلي» مكبّر على حافة الختم.
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from lux import HORSE, P
import math
W=os.path.dirname(__file__); OUT=os.path.join(W,"..","approved")
TOP,MID,DEEP="#8C9095","#4F5357","#1E2023"      # تدرج الشمع الفحمي
SHADOW,LIGHT,TEXT="#0E0F11","#B5B9BE","#E7E9EC"
ICON_BG="#111214"

WAX_R=122
AR_SIZE,AR_R,EN_SIZE,EN_R=30,98,18,112
def wax(cx,cy,R):
    """حافة الشمع المتموجة (تموج أخف قليلاً كي يتسع الشمع حول الدائرة دون أن يخرج عن المربع)."""
    pts=[]
    for i in range(360):
        t=2*math.pi*i/360; rr=R*(1+0.026*math.sin(7*t)+0.018*math.sin(13*t+1)+0.014*math.sin(3*t+2))
        pts.append((cx+rr*math.cos(t),cy+rr*math.sin(t)))
    return P(pts)
def seal(uid="sg"):
    emb=lambda dx,dy,fill: f'<g transform="translate({76+dx} {70+dy}) scale(0.42)" fill="{fill}">{HORSE}</g>'
    return (f'<defs><radialGradient id="{uid}-wax" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="{TOP}"/><stop offset=".55" stop-color="{MID}"/><stop offset="1" stop-color="{DEEP}"/></radialGradient>'
            f'<path id="{uid}-top" d="M{128-AR_R} 128A{AR_R} {AR_R} 0 0 1 {128+AR_R} 128"/><path id="{uid}-bottom" d="M{128-EN_R} 128A{EN_R} {EN_R} 0 0 0 {128+EN_R} 128"/></defs>'
            f'<path fill="url(#{uid}-wax)" d="{wax(128,128,WAX_R)}"/>'
            f'<circle cx="128" cy="128" r="88" fill="none" stroke="{SHADOW}" stroke-width="5" opacity=".55"/>'
            f'<circle cx="128" cy="128" r="88" fill="none" stroke="{LIGHT}" stroke-width="1.2" opacity=".5" transform="translate(-1 -1)"/>'
            +emb(1.5,1.5,SHADOW)+emb(-1,-1,LIGHT)+emb(0,0,MID)
            +f'<text font-family="Aref Ruqaa" font-weight="700" font-size="{AR_SIZE}" fill="{TEXT}" text-anchor="middle" direction="rtl"><textPath href="#{uid}-top" startOffset="50%">إسطبلي</textPath></text>'
            +f'<text font-family="Cinzel" font-weight="700" font-size="{EN_SIZE}" letter-spacing="{EN_SIZE*0.45:.1f}" fill="{TEXT}" text-anchor="middle" direction="ltr"><textPath href="#{uid}-bottom" startOffset="50%">ISTABLI</textPath></text>')

def icon(uid="ic", radius=56, inset=14, square=True):
    bg=f'<rect width="256" height="256" rx="{radius}" fill="{ICON_BG}"/>' if square else ""
    s=(256-2*inset)/256
    return bg+f'<g transform="translate({inset} {inset}) scale({s:.4f})">{seal(uid)}</g>'

FONTS='<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@700&family=Cinzel:wght@700&display=swap">'
if __name__=="__main__":
    os.makedirs(OUT,exist_ok=True)
    open(os.path.join(OUT,"seal.svg"),"w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{seal()}</svg>\n')
    open(os.path.join(OUT,"icon.svg"),"w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{icon()}</svg>\n')
    json.dump({"seal":seal(),"icon":icon(),"maskable":icon("mk",0,40),"fonts":FONTS},open(os.path.join(OUT,"approved.json"),"w"),ensure_ascii=False)
    print("ok")
