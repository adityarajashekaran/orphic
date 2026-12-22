import sys,os;HOLD=sys.argv[1];os.environ['SW']='.8';os.environ['V']='D';sys.argv=['x','skip'];sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from final2 import SETS,load2,W;from net import *
torch.set_num_threads(1)
h=HOLD;TAG=os.environ['TAG'];SY=float(os.environ.get('SY','.15'));LO=float(os.environ.get('LO','1.6'));TL=float(os.environ.get('TL','.5'));HID=16;ENS=2;STEPS=1300;BS=3000
def fit(X,y,a,b,seed):
    # each step sees the hits at a random loudness, tone and noise: none of those say what drum it is
    mu,sd=X.mean(0)-LO/2,X.std(0)+.35;w=W(y,a,b);w=torch.tensor((w/w.mean()).astype(np.float32));torch.manual_seed(seed);n=X.shape[1]
    net=torch.nn.Sequential(torch.nn.Linear(n,HID),torch.nn.Tanh(),torch.nn.Linear(HID,1));opt=torch.optim.AdamW(net.parameters(),lr=.012,weight_decay=.05);sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,STEPS)
    Xt,yt,m,s=(torch.tensor(np.asarray(q,np.float32)) for q in(X,y,mu,sd));nb=n//8;ramp=torch.linspace(-1,1,8)
    for _ in range(STEPS):
        i=torch.randint(len(Xt),(BS,));k=len(i);x=Xt[i]+(.3-(LO+.3)*torch.rand(k,1));tone=TL*torch.randn(k,1)*ramp+.15*torch.randn(k,8);x=x+tone.repeat(1,nb)+.08*torch.randn_like(x)
        l=(torch.nn.functional.binary_cross_entropy_with_logits(net((x-m)/s)[:,0],yt[i],reduction='none')*w[i]).mean();opt.zero_grad();l.backward();opt.step();sch.step()
    w=net[0].weight.detach().numpy()/sd;return w,net[0].bias.detach().numpy()-w@mu,net[2].weight.detach().numpy()[0],float(net[2].bias.detach()[0])
out={}
for k,(D,bins) in SETS.items():
    c=S+f'kset_{k}.npz'
    if not os.path.exists(c):
        X,y,a,b=load2(D,bins);np.savez(c+f'.{os.getpid()}.npz',X=X,y=y,a=a,b=b);os.replace(c+f'.{os.getpid()}.npz',c)
    z=np.load(c);X,y,a,b=(z[q] for q in 'Xyab');tr=(a!=HOLD)&(b!=HOLD);r=[fit(X[tr],y[tr],a[tr],b[tr],s) for s in range(ENS)]
    out[k]={'at':D,'bins':[list(q) for q in bins],'w':np.round(np.vstack([q[0] for q in r]),3).tolist(),'b':np.round(np.concatenate([q[1] for q in r]),3).tolist(),'v':np.round(np.concatenate([q[2] for q in r])/ENS,3).tolist(),'c':round(sum(q[3] for q in r)/ENS,3)}
json.dump(out,open(S+f'models/kick{TAG}_{HOLD}_0.json','w'))
