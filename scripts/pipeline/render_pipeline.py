"""Render a conceptual GAP3D pipeline animation using exact paper image panels.

The camera and occupancy panels are displayed crops from Fig. 3 of the final
paper. Intermediate feature geometry and time progression are illustrative.
No prediction pixels are synthesized, repainted, or geometrically warped.
All highlighted positions stay fixed. Animation reveals feature support,
spatial connections, and a height-conditioned feature combination; it does
not represent object motion, an inference timer, or particle transport.
Run: python render_pipeline.py --stills | --video
"""
from pathlib import Path
import argparse
import math
import subprocess
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
W, H, FPS, DURATION = 1920, 800, 24, 12
S = 2
INK = (24, 38, 53)
MUTED = (100, 113, 126)
RULE = (222, 229, 234)
COLORS = [(56, 154, 100), (53, 125, 202), (220, 156, 43), (208, 82, 86)]
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONTS = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in FONTS:
        FONTS[key] = ImageFont.truetype(BOLD if bold else FONT, int(size*S))
    return FONTS[key]


def blend(c, a):
    return tuple(round(255*(1-a)+v*a) for v in c)


def smooth(v):
    v = max(0., min(1., float(v)))
    return v*v*(3-2*v)


def amount(t, start, length=.5):
    return smooth((t-start)/length)


def fade_state(t):
    # A soft return to the resting diagram, with no camera/geometry motion.
    return 1 - .82*amount(t, 11.5, .5)


PAPER = Image.open(ROOT/'assets/paper-image-27.png').convert('RGB')
CAMERA_BOXES = [(26, 3, 762, 315), (764, 3, 1498, 315), (1500, 3, 2235, 315)]
CAMERA_IMAGES = [PAPER.crop(b) for b in CAMERA_BOXES]
PREDICTION = PAPER.crop((1500, 423, 2235, 839))


class Canvas:
    def __init__(self):
        self.im = Image.new('RGB', (W*S, H*S), 'white')
        self.d = ImageDraw.Draw(self.im)

    def text(self, xy, text, size=24, color=INK, bold=False, anchor='la'):
        x,y=xy
        self.d.text((x*S,y*S),text,font=font(size,bold),fill=color,anchor=anchor)

    def line(self, pts, color=RULE, width=1):
        self.d.line([(int(x*S),int(y*S)) for x,y in pts],fill=color,width=max(1,int(width*S)),joint='curve')

    def circle(self, xy, radius=4, color=INK, outline=None, width=1):
        x,y=xy
        self.d.ellipse(((x-radius)*S,(y-radius)*S,(x+radius)*S,(y+radius)*S),fill=color,outline=outline,width=int(width*S))

    def rect(self, box, color, outline=None, width=1):
        self.d.rectangle(tuple(int(v*S) for v in box),fill=color,outline=outline,width=int(width*S))

    def poly(self, pts, color, outline=None, width=1):
        p=[(int(x*S),int(y*S)) for x,y in pts]
        self.d.polygon(p,fill=color)
        if outline:self.d.line(p+[p[0]],fill=outline,width=max(1,int(width*S)),joint='curve')

    def picture(self, image, box, opacity=1.):
        x,y,w,h=box
        im=image.resize((int(w*S),int(h*S)),Image.Resampling.LANCZOS)
        if opacity<1: im=Image.blend(Image.new('RGB',im.size,'white'),im,opacity)
        self.im.paste(im,(int(x*S),int(y*S)))

    def arrow(self,x0,x1,y,progress=0):
        self.line([(x0,y),(x1,y)],blend(INK,.22+.45*progress),2)
        self.poly([(x1,y),(x1-9,y-5),(x1-9,y+5)],blend(INK,.22+.45*progress))

    def finish(self):
        return self.im.resize((W,H),Image.Resampling.LANCZOS)


def height(k,u,v):
    # Ordered, bounded illustrative fields. Adjacent surfaces cannot intersect.
    base=[.35,1.25,2.2,3.15][k]
    return base + .16*math.sin(2.2*math.pi*u+.45*k)*math.cos(1.1*math.pi*v) + .16*u*v


def project(u,v,z,cx=535,base=541,sx=137,sy=43,sz=88):
    return (cx+(u-v)*sx, base+(u+v-1)*sy-z*sz)


def mesh(c,k,opacity,select=False):
    color=COLORS[k]
    n=11
    # Cell fills retain a regular horizontal grid and curved vertical support.
    for i in range(n):
        for j in range(n):
            corners=[(i/n,j/n),((i+1)/n,j/n),((i+1)/n,(j+1)/n),(i/n,(j+1)/n)]
            pts=[project(u,v,height(k,u,v)) for u,v in corners]
            c.poly(pts,blend(color,.12*opacity),blend(color,.35*opacity),.65)
    pts=[project(u,v,height(k,u,v)) for u,v in [(0,0),(1,0),(1,1),(0,1),(0,0)]]
    c.line(pts,blend(color,.72*opacity),1.7)
    for i in (2,5,8):
        for j in (2,5,8):
            c.circle(project(i/n,j/n,height(k,i/n,j/n)),2.1,blend(color,opacity))
    p=project(0,1,height(k,0,1))
    c.text((p[0]-13,p[1]-8),f'P{k+1}',18,blend(color,opacity),True,anchor='ra')
    if select:
        p=project(.67,.4,height(k,.67,.4))
        c.circle(p,5.6,blend(color,opacity),outline='white',width=1.5)


def stage_header(c,x,width,title,sub,step,active):
    color=blend(INK,.72+.28*active)
    c.text((x,66),f'0{step}',16,blend(MUTED,.75),True)
    c.text((x,96),title,26,color,True)
    c.text((x,132),sub,17,MUTED)
    # A stationary accent denotes an active processing stage.
    c.line([(x,169),(x+width,169)],blend(COLORS[1],.08+.50*active),2)


def draw_images(c,t,reset):
    active=(.7+.3*amount(t,0,.7))*reset
    for i,im in enumerate(CAMERA_IMAGES):
        opacity=.55+.45*amount(t,.13*i,.35)*reset
        c.picture(im,(40,193+123*i,260,110),opacity)
        # Feature extraction is a local reveal; image coordinates never move.
        x,y=40,193+123*i
        c.line([(x,y+110),(x+260,y+110)],blend(COLORS[1],.55*amount(t,.13*i,.5)*reset),2)
    c.text((170,572),'Three camera views shown',16,MUTED,anchor='ma')
    # A compact array identifies image features, not a sixth pipeline stage.
    for i in range(8):
        v=(math.sin(i*1.4)+1)/2
        c.rect((73+i*23,614,91+i*23,645),blend(COLORS[1],(.14+.32*v)*active))
    c.text((170,657),'Image features',18,INK,anchor='ma')


def draw_planes(c,t,reset):
    # Persistent reference grid. Plane shape is fixed; motion reveals support.
    for u in np.linspace(0,1,9):
        c.line([project(u,0,0),project(u,1,0)],RULE,.8)
    for v in np.linspace(0,1,9):
        c.line([project(0,v,0),project(1,v,0)],RULE,.8)
    c.line([project(0,1,0),project(0,1,3.7)],blend(MUTED,.45),1)
    c.text((380,220),'z',18,MUTED)
    for k in range(4):
        a=.2+.8*amount(t,1.5+k*.65,.5)*reset
        mesh(c,k,a,False)
    # Highlight one fixed xy column after all four supports have appeared.
    q=amount(t,4,.5)*reset
    if q>0:
        pts=[project(.67,.4,height(k,.67,.4)) for k in range(4)]
        c.line(pts,blend(MUTED,.35*q),1)
        for k,(x,y) in enumerate(pts):
            c.rect((x-4,y-4,x+4,y+4),blend(COLORS[k],q),'white',1)
    c.text((535,614),'Ordered heights · regular xy grid',18,INK,anchor='ma')
    c.text((535,643),'Image-conditioned placement',17,MUTED,anchor='ma')


def cproj(u,v,k):
    return (866+(u-v)*95,493+(u+v-1)*29-k*64)


def draw_context(c,t,reset):
    active=.25+.75*amount(t,4.3,.7)*reset
    within=amount(t,4.5,.8)*reset
    across=amount(t,5.4,.7)*reset
    neighbors=((.25,.25),(.25,.75),(.75,.25),(.75,.75))
    for k in range(4):
        col=COLORS[k]
        corners=[cproj(u,v,k) for u,v in [(0,0),(1,0),(1,1),(0,1)]]
        c.poly(corners,blend(col,.08*active),blend(col,.45*active),1)
        for u in np.linspace(0,1,5):
            c.line([cproj(u,0,k),cproj(u,1,k)],blend(col,.4*active),1)
        for v in np.linspace(0,1,5):
            c.line([cproj(0,v,k),cproj(1,v,k)],blend(col,.4*active),1)
        center=cproj(.5,.5,k)
        # Within-plane neighborhoods connect to a stationary queried feature.
        for u,v in neighbors:
            p=cproj(u,v,k)
            c.line([p,center],blend(col,.82*within),2.2)
            c.circle(p,3.5,blend(col,active))
        x,y=center
        c.rect((x-4,y-4,x+4,y+4),blend(col,.3+.7*within),'white',1)
    # The same xy column communicates across planes. Only its emphasis changes.
    pts=[cproj(.5,.5,k) for k in range(4)]
    for k in range(3):
        c.line([pts[k],pts[k+1]],blend(COLORS[k+1],.85*across),2.6)
    for k,(x,y) in enumerate(pts):
        c.rect((x-4.5,y-4.5,x+4.5,y+4.5),blend(COLORS[k],active),'white',1)
    c.text((866,580),'Within + across planes',18,INK,anchor='ma')
    c.text((866,610),'+ 3D position',17,MUTED,anchor='ma')
    c.text((866,657),'Contextualized features',18,INK,anchor='ma')


def weights(z):
    mu=np.array([.16,.37,.62,.84])
    sd=np.array([.08,.11,.115,.09])
    raw=np.exp(-.5*((np.asarray(z)[...,None]-mu)/sd)**2)
    return raw/raw.sum(axis=-1,keepdims=True)


def draw_splatting(c,t,reset):
    active=.2+.8*amount(t,6.1,.7)*reset
    z=np.linspace(0,1,180)
    ws=weights(z)
    xbase,ybase,height_px=1113,527,300
    c.line([(xbase,ybase+10),(xbase,ybase-height_px-10)],blend(MUTED,.6),1)
    c.text((xbase,195),'Height',16,MUTED,anchor='ma')
    for k,mu in enumerate([.16,.37,.62,.84]):
        y=ybase-mu*height_px
        c.circle((xbase,y),5,blend(COLORS[k],active))
        c.text((xbase-11,y-9),f'h{k+1}',17,blend(COLORS[k],active),anchor='ra')
        pts=[(1141+float(w)*116,ybase-float(zi)*height_px) for zi,w in zip(z,ws[:,k])]
        c.line(pts,blend(COLORS[k],active),2.5)
    c.text((1201,554),'Normalized',17,INK,anchor='ma')
    c.text((1201,578),'weights',17,INK,anchor='ma')
    # Show the combination at one fixed query height, then reveal the full column.
    # This is a conceptual feature mixture, not a semantic color prediction.
    n=22
    query_index=11
    query_z=(query_index+.5)/n
    query=amount(t,7.1,.65)*reset
    combine=amount(t,7.7,.6)*reset
    fill=amount(t,8.2,.8)*reset
    for j in range(n):
        z0=(j+.5)/n
        wt=weights(z0)
        color=tuple(np.rint(wt@np.array(COLORS)).astype(int))
        y=527-(j+1)*300/n
        a=.15+.75*(max(combine,fill) if j==query_index else fill)
        c.rect((1320,y,1372,y+300/n-1),blend(color,a),blend(INK,.14),.6)
    yy=ybase-query_z*height_px
    if query>0:
        # Fixed guide and curve intersections identify the same queried height.
        c.line([(1127,yy),(1304,yy)],blend(MUTED,.5*query),1)
        c.text((1100,yy-10),'z',18,blend(COLORS[1],query),True,anchor='ra')
        for k,w in enumerate(weights(query_z)):
            x=1141+float(w)*116
            c.rect((x-3.3,yy-3.3,x+3.3,yy+3.3),blend(COLORS[k],query),'white',.7)
        qy=527-(query_index+1)*300/n
        c.rect((1317,qy-2,1375,qy+300/n+1),None,blend(COLORS[1],combine),1.6)
    c.text((1346,554),'Voxel',17,INK,anchor='ma')
    c.text((1346,578),'features',17,INK,anchor='ma')
    c.arrow(1267,1304,yy,combine)
    c.text((1239,609),'At one horizontal location',15,MUTED,anchor='ma')
    c.text((1239,637),'Height- and spread-dependent',17,MUTED,anchor='ma')
    c.text((1239,663),'feature combination',18,INK,anchor='ma')


def draw_output(c,t,reset):
    a=.3+.7*amount(t,9,.7)*reset
    c.picture(PREDICTION,(1514,253,366,207),a)
    c.text((1697,483),'GAP3D prediction',18,INK,anchor='ma')
    c.text((1697,543),'Voxel fusion + 3D CNN',18,INK,anchor='ma')
    c.text((1697,572),'Dense semantic labels',17,MUTED,anchor='ma')


def frame(t):
    c=Canvas()
    reset=fade_state(t)
    labels=[('Multi-view images','Extract image features',40,270,0),
            ('Adaptive planes','Allocate vertical feature support',373,325,1.5),
            ('Context modeling','Process spatial interactions',741,270,4.5),
            ('Geometry-aware','splatting',1065,365,6),
            ('Semantic occupancy','Reconstruct the 3D scene',1514,366,9)]
    for i,(title,sub,x,width,start) in enumerate(labels):
        if i==3:
            stage_header(c,x,width,title,'',i+1,amount(t,start,.6)*reset)
            c.text((x,129),'splatting',26,INK,True)
        else:stage_header(c,x,width,title,sub,i+1,amount(t,start,.6)*reset)
    draw_images(c,t,reset)
    draw_planes(c,t,reset)
    draw_context(c,t,reset)
    draw_splatting(c,t,reset)
    draw_output(c,t,reset)
    for x0,x1,start in [(315,352,1.2),(692,727,4.1),(992,1047,5.8),(1404,1496,8.6)]:
        c.arrow(x0,x1,377,amount(t,start,.7)*reset)
    # Static framing keeps motion tied to the operation shown in each stage.
    c.line([(40,718),(1880,718)],RULE,1)
    c.text((960,747),'Illustrative processing · input and prediction from the paper',17,MUTED,anchor='ma')
    return c.finish()


def stills():
    for t in (2,5,8,11):
        p=ROOT/f'keyframe-{t:02d}.png'
        frame(t).save(p)
        print(p,flush=True)
    frame(11).save(ROOT/'gap3d-pipeline-poster.png')
    thumb=[]
    for t in (2,5,8,11):
        im=Image.open(ROOT/f'keyframe-{t:02d}.png')
        im.thumbnail((960,400))
        thumb.append(im)
    montage=Image.new('RGB',(1920,800),'white')
    for i,im in enumerate(thumb):montage.paste(im,((i%2)*960,(i//2)*400))
    montage.save(ROOT/'keyframe-montage.png')


def video():
    path=ROOT/'gap3d-pipeline.mp4'
    cmd=['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24',
         '-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264',
         '-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(path)]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for i in range(FPS*DURATION):
            proc.stdin.write(frame(i/FPS).tobytes())
            if i%48==0:print(f'Rendered {i}/{FPS*DURATION} frames',flush=True)
        proc.stdin.close()
        if proc.wait():raise RuntimeError('ffmpeg failed')
    finally:
        if proc.poll() is None:proc.kill()
    print(path,flush=True)
    print(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,codec_name,r_frame_rate:format=duration,size','-of','json',str(path)],text=True))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--stills',action='store_true')
    p.add_argument('--video',action='store_true')
    args=p.parse_args()
    if args.stills or not args.video:stills()
    if args.video:video()
