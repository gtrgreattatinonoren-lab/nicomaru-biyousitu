# finds BPM, first-beat phase, drift and section changes. Tempo range: beat.py [low high]
import numpy as np, sys
x=np.fromfile("s.raw",np.float32); sr=22050; H=256; N=1024
fr=np.lib.stride_tricks.sliding_window_view(x,N)[::H]*np.hanning(N); S=np.abs(np.fft.rfft(fr,axis=1)); L=np.log1p(50*S)
f=np.fft.rfftfreq(N,1/sr); fl=np.maximum(np.diff(L,axis=0),0); on=fl.sum(1); on=np.maximum(on-np.convolve(on,np.ones(43)/43,'same'),0); fps=sr/H; T=len(on)/fps
b=[]
lo_,hi_=(float(sys.argv[1]),float(sys.argv[2])) if len(sys.argv)>2 else (0,0)
if not hi_:   # coarse tempo from autocorrelation
    o_=on-on.mean(); ac=np.fft.irfft(np.abs(np.fft.rfft(o_,2*len(o_)))**2)[:len(o_)]
    c_=np.arange(80,190,.25); sc=[sum(np.interp(60/q*fps*k,np.arange(len(ac)),ac) for k in(1,2,4,8)) for q in c_]
    top=[]
    for q in np.argsort(sc)[::-1]:
        if all(abs(c_[q]-t)>3 for t in top): top.append(c_[q])
        if len(top)==4: break
    print("tempo candidates",top); lo_,hi_=top[0]-1,top[0]+1
TR=np.arange(lo_,hi_,.01)
for bpm in TR:
    p=60/bpm
    for ph in np.arange(0,p,.01):
        i=((ph+np.arange(int((T-1)/p))*p)*fps).astype(int); b.append((on[i].mean(),bpm,ph))
s,bpm,ph=max(b); p=60/bpm; print("bpm",bpm,"phase",ph,"score",s/on.mean())
for a in range(0,int(T)-29,30):   # drift check
    r=max((on[((ph+d+np.arange(int((a-0)/p)+1,int((a+30)/p)-1)*p)*fps).astype(int).clip(0,len(on)-1)].mean(),d) for d in np.arange(-.17,.17,.01)); print(a,"offset",round(r[1],2),round(r[0]/on.mean(),2))
nb=int((T-ph)/p); lo=fl[:,f<120].sum(1); mid=fl[:,(f>1500)].sum(1)
B=(( ph+np.arange(nb)*p)*fps).astype(int)
g=lambda v:np.array([v[max(0,i-2):i+3].max() for i in B])
k,sn=g(lo),g(mid)
for m in(4,8): print("mod",m,"kick",[round(k[j::m].mean(),1) for j in range(m)],"snare",[round(sn[j::m].mean(),1) for j in range(m)])
bands=np.geomspace(60,10000,25); F=np.stack([L[:,(f>=bands[i])&(f<bands[i+1])].mean(1) if ((f>=bands[i])&(f<bands[i+1])).any() else L[:,0]*0 for i in range(24)],1)
C=np.zeros((len(L),12)); 
for j in range(5,400): C[:,int(round(12*np.log2(f[j]/440)))%12]+=S[:,j]
C/=C.sum(1,keepdims=True)+1e-6
X=np.array([np.r_[F[int((ph+i*4*p)*fps):int((ph+(i+1)*4*p)*fps)].mean(0),8*C[int((ph+i*4*p)*fps):int((ph+(i+1)*4*p)*fps)].mean(0)] for i in range(nb//4)])
Z=(X-X.mean(0))/(X.std(0)+1e-6); Q=Z@Z.T/np.outer(np.linalg.norm(Z,axis=1),np.linalg.norm(Z,axis=1))
w=8; nov=np.zeros(len(Z))
for i in range(2,len(Z)-2):
    q=min(w,i,len(Z)-i); nov[i]=Q[i-q:i,i-q:i].mean()+Q[i:i+q,i:i+q].mean()-2*Q[i-q:i,i:i+q].mean()
pk=[i for i in range(2,len(Z)-2) if nov[i]==nov[max(0,i-4):i+5].max() and nov[i]>.25]
print("sections",[(i,round(ph+i*4*p,2),round(nov[i],2)) for i in pk])
a=[0]+pk+[len(Z)]; M=np.array([Z[a[i]:a[i+1]].mean(0) for i in range(len(a)-1)]); M/=np.linalg.norm(M,axis=1,keepdims=True); np.set_printoptions(linewidth=220,precision=1,suppress=True); print(M@M.T)
