# snare networks: python snfold.py <song to leave out|none|half-song> <seeds>, e.g. none 0,1,2
# Several seeds are averaged into one: single runs vary, and one of them missed every lone snare.
# half-<song> leaves out only what comes after its first 15 s.
import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from snare import *
import os
HID=int(os.environ.get('HID','12'));SY=float(os.environ.get('SY','1'));TAG=os.environ.get('TAG','');SKIP=os.environ.get('SKIP','') # kinds of clip to leave out: W warm drums, N songs without drums
def fitnet(X,y,a,b,seed=0):
    mu,sd=X.mean(0),X.std(0)+.05;w=W(y,a,b)*np.where(b=='x',SY,1);n=train((X-mu)/sd,y,(w/w.mean()).astype(np.float32),HID,seed,3e-3,450);w=n[0].weight.detach().numpy()/sd;bb=n[0].bias.detach().numpy()-w@mu
    return w,bb,n[2].weight.detach().numpy()[0],float(n[2].bias.detach()[0])
name,seeds=sys.argv[1],[int(s) for s in sys.argv[2].split(',')];half,h=name.startswith('half-'),name.removeprefix('half-')
z=np.load(S+'sn.npz');y,a,b=z['y'],z['a'],z['b'];g=np.random.default_rng(1);syn=z['k']=='S'
tr=((b!=h)|(z['t']<15) if half else (a!=h)&(b!=h))&~np.isin(z['k'],list(SKIP) or ['-'])&~(syn&(y==0)&(g.random(len(y))>.4));out={};n=len(seeds)
for k in SETS:
    N=[fitnet(z[k][tr],y[tr],a[tr],b[tr],s) for s in seeds];r=lambda v:np.round(v,3).tolist()
    out[k]={'at':SETS[k][0],'bins':[list(q) for q in SETS[k][1]],'w':sum((r(q[0]) for q in N),[]),'b':sum((r(q[1]) for q in N),[]),'v':[round(v/n,4) for q in N for v in r(q[2])],'c':round(sum(round(q[3],3) for q in N)/n,3)}
json.dump(out,open(S+f'models/snare{TAG}_{name}_0.json','w'))
