import subprocess,sys,numpy as np
from multiprocessing import Pool
def c(m):
    r=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f"dl/{m}.mp4","-vf","scale=96:54,format=gray","-f","rawvideo","-"],capture_output=True).stdout,np.uint8).reshape(-1,54,96).astype(int)
    d=abs(np.diff(r,axis=0)).mean((1,2)); return m,len(r),[(i+1,round((i+1)/24,2),round(d[i])) for i in np.where(d>14)[0]]
import json,os
J=json.load(open("cuts.json")) if os.path.exists("cuts.json") else {}
for m,n,cs in Pool(4).map(c,sys.argv[1:]):
    J[m]=[0]+[int(x[0]) for x in cs]+[n]; print(m,J[m],"shots:",len(J[m])-1,"(expected 5; fix cuts.json by hand if it differs)")
json.dump(J,open("cuts.json","w"))
