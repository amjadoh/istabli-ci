# معالجات إبداعية لرسمة الخيل: نقش بخطوط متوازية كأوراق النقد، أو نقش غيلوش داخل الخيل، أو تنقيط.
import math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from horse2 import HEAD, EYE, EYEC, MANE, LINES
from brush import stroke
W=os.path.dirname(__file__)
INK,PAP,ACC="var(--ink)","var(--paper)","var(--accent)"
_n=[0]
def clip_def(uid):
    shapes=f'<path d="{HEAD}"/>'+"".join(f'<path d="{stroke(s,w,p)}"/>' for s,w,p in MANE)
    return f'<clipPath id="hc{uid}">{shapes}</clipPath>'
def eye(fill_bg,ink):
    return (f'<path fill="{fill_bg}" d="{EYE}"/><circle cx="{EYEC[0]}" cy="{EYEC[1]}" r="3.6" fill="{ink}"/>'
            f'<circle cx="{EYEC[0]+1.6}" cy="{EYEC[1]-1.4}" r="1.2" fill="{fill_bg}"/>')
def engraved(ink=INK,paper=PAP,gap=3.2):
    """خطوط متموجة متوازية داخل الخيل، أكثف في الظل (تحت الفك وأمام العنق)."""
    _n[0]+=1; u=_n[0]; lines=[]
    y=14.0
    while y<260:
        pts=[]
        for x in range(30,262,4):
            yy=y+5*math.sin(x/34+y/50)+3*math.sin(x/11+y/23)*0.25
            pts.append(f"{x} {yy:.1f}")
        w=0.9+1.5*max(0,min(1,(y-90)/150))
        lines.append(f'<path fill="none" stroke="{ink}" stroke-width="{w:.2f}" d="M{" L".join(pts)}"/>')
        y+=gap
    shade=f'<path fill="{ink}" opacity=".9" d="M152 156 C142 164 128 170 114 170 C104 171 96 174 90 178 C100 182 124 182 146 172 C156 168 162 176 166 186 C176 210 180 236 180 256 L186 256 C182 222 176 194 166 176 C160 166 156 160 152 156 Z"/>'
    edge=f'<path fill="none" stroke="{ink}" stroke-width="1.6" d="{HEAD}"/>'
    return (f'<defs>{clip_def(u)}</defs><g clip-path="url(#hc{u})">{"".join(lines)}{shade}</g>{edge}'
            +"".join(f'<path fill="{ink}" d="{stroke(s,w,p)}"/>' for s,w,p in MANE)+eye(paper,ink)
            +f'<path fill="{ink}" d="{stroke(LINES[2][0],3,"lens")}"/>')
def guilloche_fill(ink=INK,paper=PAP,acc=ACC):
    """الخيل مملوء بنقش الغيلوش نفسه الذي في الوسام."""
    _n[0]+=1; u=_n[0]; out=[]
    cx,cy=150,140
    for k in range(26):
        ph=2*math.pi*k/26; pts=[]
        for i in range(400):
            t=2*math.pi*i/400
            r=20+k*5.6+7*math.sin(9*t+ph)
            pts.append(f"{cx+r*math.cos(t):.1f} {cy+r*math.sin(t):.1f}")
        out.append(f'<path fill="none" stroke="{acc}" stroke-width="1.05" d="M{" L".join(pts)}Z"/>')
    return (f'<defs>{clip_def(u)}</defs><path fill="{ink}" d="{HEAD}"/>'+"".join(f'<path fill="{ink}" d="{stroke(s,w,p)}"/>' for s,w,p in MANE)
            +f'<g clip-path="url(#hc{u})">{"".join(out)}</g>'+eye(paper,ink)
            +f'<path fill="none" stroke="{acc}" stroke-width="1.4" d="{HEAD}"/>')
def stipple(ink=INK,paper=PAP):
    """تنقيط بأحجام متدرجة (هاف تون) داخل الخيل."""
    _n[0]+=1; u=_n[0]; dots=[]
    step=5.2
    for j in range(0,52):
        for i in range(0,52):
            x=20+i*step+(j%2)*step/2; y=10+j*step
            dark=0.35+0.65*max(0,min(1,(x-60)/200+(y-60)/320))
            dots.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{1.0+1.7*dark:.2f}"/>')
    return (f'<defs>{clip_def(u)}</defs><g clip-path="url(#hc{u})" fill="{ink}">{"".join(dots)}</g>'
            +"".join(f'<path fill="{ink}" d="{stroke(s,w,p)}"/>' for s,w,p in MANE)+eye(paper,ink))
if __name__=="__main__":
    for name,fn in (("e-engraved",engraved),("e-guilloche",guilloche_fill),("e-stipple",stipple)):
        body=fn().replace(INK,"#16213A").replace(PAP,"#F4F0E8").replace(ACC,"#C9A45C")
        open(os.path.join(W,name+".svg"),"w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{body}</svg>\n')
