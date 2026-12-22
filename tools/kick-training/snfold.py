import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from snare import *
import os
HID=int(os.environ.get('HID','12'));SY=float(os.environ.get('SY','1'));TAG=os.environ.get('TAG','')
def fitnet(X,y,a,b,seed=0):
    mu,sd=X.mean(0),X.std(0)+.05;w=W(y,a,b)*np.where(b=='x',SY,1);n=train((X-mu)/sd,y,(w/w.mean()).astype(np.float32),HID,seed,3e-3,450);w=n[0].weight.detach().numpy()/sd;bb=n[0].bias.detach().numpy()-w@mu
    return w,bb,n[2].weight.detach().numpy()[0],float(n[2].bias.detach()[0])
z=np.load(S+'sn.npz');h,seed=sys.argv[1],int(sys.argv[2]);y,a,b=z['y'],z['a'],z['b'];g=np.random.default_rng(1);syn=z['k']=='S';tr=(a!=h)&(b!=h)&~(syn&(y==0)&(g.random(len(y))>.4));N={k:fitnet(z[k][tr],y[tr],a[tr],b[tr],seed) for k in SETS}
json.dump({k:{'at':SETS[k][0],'bins':[list(q) for q in SETS[k][1]],'w':np.round(N[k][0],3).tolist(),'b':np.round(N[k][1],3).tolist(),'v':np.round(N[k][2],3).tolist(),'c':round(N[k][3],3)} for k in SETS},open(S+f'models/snare{TAG}_{h}_{seed}.json','w'))
np.savez(S+f'models/snare{TAG}_{h}_{seed}.npz',**{k:run(N[k],z[k]) for k in SETS})
