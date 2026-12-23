# logo reveal (5.6 s, 24 fps, 1080p) -> of/*.png
# usage: outro.py LOGO.png [slash|claw] [seconds to preview ...]
import numpy as np, sys, os
from PIL import Image, ImageFilter
from multiprocessing import Pool
W,H,FPS,D=1920,1080,24,5.6
LOGO=sys.argv[1]; CLAW=len(sys.argv)>2 and sys.argv[2]=="claw"
rng=np.random.default_rng(7)
def noise(w,h,cells,seed,oct=5):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32); a=1;t=0
    for i in range(oct):
        c=cells*2**i
        o+=a*np.asarray(Image.fromarray(r.random((max(2,c*h//w)+2,c+2)).astype(np.float32)).resize((w,h),Image.BICUBIC)); t+=a;a*=.55
    o/=t; lo,hi=np.percentile(o,[1,99]); return np.clip((o-lo)/(hi-lo),0,1)
def ss(a,b,x): x=np.clip((x-a)/(b-a),0,1); return x*x*(3-2*x)
def blur(a,r,s=4):
    im=[Image.fromarray(a[...,c]).resize((W//s,H//s),Image.BILINEAR) for c in range(3)]
    im=[blur1(i,r/s) for i in im]
    return np.stack([np.asarray(i.resize((W,H),Image.BICUBIC)) for i in im],-1)
def blur1(i,r):  # F-mode gaussian
    a=np.asarray(i); k=int(3*r)+1; x=np.arange(-k,k+1); g=np.exp(-x*x/(2*r*r)); g/=g.sum()
    p=np.pad(a,((k,k),(k,k)),'edge')
    p=np.apply_along_axis(lambda v:np.convolve(v,g,'valid'),0,p); p=np.apply_along_axis(lambda v:np.convolve(v,g,'valid'),1,p)
    return Image.fromarray(p.astype(np.float32))
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
u=(xx-W/2)/W; v=(yy-H/2)/W
fogA=noise(W*2,H,5,1); fogB=noise(W*2,H,8,2)
nz=noise(W,H,14,3)
ang=np.deg2rad(-16); dist=u*-np.sin(ang)+v*np.cos(ang); along=u*np.cos(ang)+v*np.sin(ang)
thr=.62*np.clip((np.minimum(np.abs(dist),np.minimum(np.abs(dist-.085),np.abs(dist+.085))+.03) if CLAW else np.abs(dist))/.24,0,1)+.38*nz
src=Image.open(LOGO).convert("RGBA")
a=np.asarray(src).astype(np.float32); a[...,:3]*=a[...,3:]/255; # premultiply
def logo(z):
    w=1560*z; s=src.width/w; cx,cy=src.width/2,src.height/2
    M=(s,0,cx-s*W/2,0,s,cy-s*H/2)
    return np.stack([np.asarray(Image.fromarray(a[...,c]).transform((W,H),Image.AFFINE,M,Image.BICUBIC)) for c in range(4)],-1).clip(0,255)/255
N=230
P=dict(x=rng.uniform(-.6,.6,N),y=rng.uniform(-.36,.36,N),vx=rng.uniform(-.035,.01,N),vy=rng.uniform(-.03,.012,N),s=rng.uniform(1.2,4.2,N),ph=rng.uniform(0,6.3,N),z=rng.uniform(.4,1.6,N))
def dots(t):
    L=np.zeros((H,W),np.float32); burst=1.5*(1-np.exp(-2.2*t))
    for i in range(N):
        px=P['x'][i]*(.35+.65*burst/1.5)*P['z'][i]**.4+P['vx'][i]*t; py=P['y'][i]*(.35+.65*burst/1.5)+P['vy'][i]*t
        X=W/2+px*W; Y=H/2+py*W; r=P['s'][i]; k=int(r*4)
        x0,y0=int(X)-k,int(Y)-k
        if x0<0 or y0<0 or x0+2*k>=W or y0+2*k>=H: continue
        gy,gx=np.mgrid[y0:y0+2*k+1,x0:x0+2*k+1]
        L[y0:y0+2*k+1,x0:x0+2*k+1]+=np.exp(-((gx-X)**2+(gy-Y)**2)/(r*r*1.3))*(.45+.55*np.sin(t*3+P['ph'][i]))
    return np.clip(L,0,1.5)
BL=np.array([.28,.50,1.0],np.float32); IC=np.array([.80,.90,1.0],np.float32)
def frame(n):
    t=n/FPS
    o1=int(t*46)%W; o2=int(W-t*70)%W
    f=fogA[:,o1:o1+W]*fogB[:,o2:o2+W]
    vig=np.exp(-((u/.42)**2+(v/.24)**2))
    img=np.array([.010,.013,.035],np.float32)+(f*(.10+.42*vig)*ss(.1,1.2,t))[...,None]*np.array([.16,.27,.68],np.float32)
    rays=0
    L=logo(1.0+.10*np.exp(-1.6*t)+.008*t); al=L[...,3]
    p=ss(.35,2.3,t)*1.12
    m=ss(0,.07,p-thr); edge=np.exp(-((p-thr-.02)/.035)**2)*(1 if p<1.1 else 0)*(1-ss(2.1,2.4,t))
    hot=1+1.6*np.exp(-np.clip(p-thr,0,None)*7)*(1-ss(1.8,2.8,t))
    img=img*(1-(al*m)[...,None])+L[...,:3]*(m*hot)[...,None]
    img+=(edge*(al*.9+.10*vig))[...,None]*(BL*1.3+IC*.5)
    # shimmer sweep
    sw=(t-2.75)/1.0
    if 0<sw<1:
        c=-.55+1.1*sw; g=np.exp(-((u+v*.45-c)/.035)**2)
        lum=L[...,:3].max(-1); img+=(g*lum**1.5*.75)[...,None]*IC
    # bloom
    pulse=.38+.9*np.exp(-((t-2.35)/.20)**2)+.07*np.sin(t*2.4)
    img+=blur(np.clip(img-.42,0,2).astype(np.float32),26)*pulse*1.1
    img+=(dots(t))[...,None]*(IC*.55+BL*.5)*ss(.05,.5,t)
    # slash
    s=np.exp(-t*3.2); th=.0035*np.exp(-t*2.5)+.0004
    taper=np.clip(1-(np.abs(along)/.62)**2,0,1)
    for off,k,sh in(((0,1,0),(-.085,.75,.05),(.085,.75,-.05)) if CLAW else ((0,1,0),)):
        d2=dist-off; tp=np.clip(1-(np.abs(along-sh)/(.62*(.85+.15*k)))**2,0,1)
        img+=((np.exp(-(d2/(th*k*tp+1e-4))**2)*1.8+np.exp(-np.abs(d2)/.022)*.45)*tp*s*k)[...,None]*IC
    img+=np.exp(-t*7.5)*np.array([.85,.93,1.1],np.float32)
    img+=.14*np.exp(-((t-2.35)/.09)**2)*IC*vig[...,None]
    img*=1-ss(D-.45,D-.04,t)
    img=1-np.exp(-np.clip(img,0,None)*1.0)*1.0 if False else np.where(img>.8,.8+.2*np.tanh((img-.8)/.2),img)
    img+=(np.random.default_rng(n).random((H,W,1))-.5)/255*1.5
    Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8)).save(f"of/{n:04d}.png",compress_level=1)
if __name__=="__main__":
    os.makedirs("of",exist_ok=True)
    for f in os.listdir("of"): os.remove("of/"+f)
    fr=range(round(D*FPS)) if len(sys.argv)<4 else [round(float(x)*FPS) for x in sys.argv[3:]]
    with Pool(4) as p: p.map(frame,fr,chunksize=2)
