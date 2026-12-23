import numpy as np, subprocess, sys, os; sys.path.insert(0,os.getcwd())
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from multiprocessing import Pool
from lyr import L
from shots import SHOTS, END, BPM, PH           # (start, clip, in_sec, speed, z0, z1, px, py, opts)
W,H,F=1920,1080,24; BAR=4*60/BPM
snap=lambda t:PH+round((t-PH)/(BAR/4))*(BAR/4)
S=[(round((snap(s[0]) if s[0] else 0)*F),)+tuple(s[1:]) for s in SHOTS]; NF=round(END*F)
font=ImageFont.truetype("f.ttf",58)
def lyric(txt):
    w=int(font.getlength(txt)); im=Image.new("L",(W,170)); ImageDraw.Draw(im).text(((W-w)//2,50),txt,font=font,fill=255)
    g=im.filter(ImageFilter.GaussianBlur(9)); a=np.asarray(im,np.float32)/255; b=np.asarray(g,np.float32)/255
    return a,np.clip(b*2.2,0,1),(W-w)//2,w
LY=[]
xx=np.arange(W,dtype=np.float32)
grain=[np.random.default_rng(i).normal(0,2.2,(H//2,W//2)).astype(np.float32).repeat(2,0).repeat(2,1)[...,None] for i in range(6)]
v=np.linspace(-1,1,H)[:,None]**2*.5+np.linspace(-1,1,W)[None]**2*.5; VIG=(1-.30*np.clip(v-.25,0,1))[...,None].astype(np.float32)
bot=np.clip((np.arange(H)-780)/300,0,1)[:,None,None].astype(np.float32)
CUT=__import__("json").load(open("cuts.json"))
def shot(ref,n,sp):   # "m1.2" -> frames of that shot; sp None = stretch to fill
    m,i=ref.split("."); a,b=CUT[m][int(i)-1:int(i)+1]; a+=1; b-=1; L_=b-a
    if sp is None: sp=min(1.0,(L_-1)/n)
    return m,a/24,sp,min(L_,int(n*sp)+2)
def load(clip,a,b):
    p=f"dl/{clip}.mp4"; a=max(0,a)
    r=subprocess.run(["ffmpeg","-v","error","-ss",f"{a:.4f}","-i",p,"-t",f"{b-a:.4f}","-an","-f","rawvideo","-pix_fmt","rgb24","-"],capture_output=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,768,1344,3)
def job(i):
    f0=S[i][0]; f1=S[i+1][0] if i+1<len(S) else NF
    _,clip,ins,sp,z0,z1,px,py,o=S[i]; n=f1-f0; out=f"seg/{i:03d}.mkv"
    enc=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(F),"-i","-","-c:v","libx264","-preset","veryfast","-crf","12","-pix_fmt","yuv420p",out],stdin=subprocess.PIPE)
    if clip!="black":
        m,a0,sp,cnt=shot(clip,n,sp); a0+=ins; fr=load(m,a0,a0+cnt/24)
        if o.get("rev"): fr=fr[::-1]
    prev=None
    for k in range(n):
        t=(f0+k)/F; u=k/max(1,n-1)
        if clip=="black": im=np.zeros((H,W,3),np.float32)
        else:
            j=min(int(k*abs(sp)+1e-6),len(fr)-1); z=z0+(z1-z0)*u
            if o.get("pulse"): z*=1+.012*np.exp(-(((t-PH)%BAR))*7)
            cw,ch=1344/z,756/z; cx=672+px*(1344-cw)/2; cy=384+py*(768-ch)/2
            im=np.asarray(Image.fromarray(fr[j]).resize((W,H),Image.BICUBIC,box=(cx-cw/2,cy-ch/2,cx+cw/2,cy+ch/2)),np.float32)
        if "sat" in o: g=im.mean(-1,keepdims=True); im=g+(im-g)*o["sat"]
        if "gain" in o: im=im*np.array(o["gain"],np.float32)
        if o.get("rev"):  # tape rewind: line jitter
            for y in (int((t*700)%H),int((t*1130+400)%H)):
                y2=min(H,y+46); im[y:y2]=np.roll(im[y:y2],40,1)*.75+50
        fl=o.get("flash",0)
        if fl: im+= (255-im)*fl*np.exp(-k/F*6)
        if o.get("fi"): im*=min(1,k/F/o["fi"])
        if o.get("fo"): im*=np.clip((n-1-k)/F/o["fo"],0,1)
        if o.get("wo"): im+=(255-im)*np.clip(1-(n-1-k)/F/o["wo"],0,1)**2
        im*=VIG
        for li,(a,b,txt) in enumerate(L):
            if t<a-.2: break
            nx=L[li+1][0] if li+1<len(L) else 1e9; e=min(b+1.1,nx-.05)
            if a-.12<=t<e:
                A,G,x0,w=lyric_c(txt); q=np.clip((t-a+.12)/(b-a)*(1.0),0,1)
                m=np.clip((x0-30+q*(w+90)-xx)/60,0,1)*np.clip((e-t)/.35,0,1)
                y=840; im*=1-.45*bot*float(np.clip((t-a+.12)/.4,0,1)*np.clip((e-t)/.35,0,1))
                gl=(G*m*.55)[...,None]; al=(A*m)[...,None]
                im[y:y+170]=im[y:y+170]*(1-gl*.6)+gl*np.array([38,62,130],np.float32)
                im[y:y+170]=im[y:y+170]*(1-al)+al*np.array([246,248,255],np.float32)
        im=im+grain[(f0+k)%6]
        enc.stdin.write(im.clip(0,255).astype(np.uint8).tobytes())
    enc.stdin.close(); enc.wait(); return i,n
C={}
def lyric_c(t):
    if t not in C: C[t]=lyric(t)
    return C[t]
if __name__=="__main__":
    os.makedirs("seg",exist_ok=True); ids=[int(x) for x in sys.argv[1:]] or range(len(S))
    with Pool(4) as p:
        for r in p.imap_unordered(job,ids,chunksize=1): print(r,end=" ",flush=True)
