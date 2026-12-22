import json,glob,os,numpy as np,torch,sys
torch.set_num_threads(2)
S=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/'
names=list(json.load(open(S+'songs.json')))
def load(D,bins,extra=True):
    X=[];y=[];a=[];b=[];t=[]
    for f in sorted(glob.glob(S+'mash/*.json')):
        d,k,g=os.path.basename(f)[:-5].split('_');B=np.fromfile(f[:-5]+'.bin',np.float32).reshape(-1,8)
        P=np.vstack([np.zeros((60,8)),B]);C=np.vstack([np.zeros((1,8)),np.cumsum(P.astype(np.float64),0)])
        for h,lab,ml,kl,pk,lk in json.load(open(f)):
            if lab<0:continue
            i=int(h)-1+60  # hop index of trigger
            if i+D+1>=len(C):continue
            v=[]
            for lo,hi in bins:
                e=(C[i+hi+1]-C[i+lo+1])/(hi-lo);v.append(.5*np.log(np.maximum(e,1e-10)+(ml*.003)**2)-np.log(ml+1e-4))
            X.append(np.array(v).ravel());y.append(lab);a.append(d);b.append(k);t.append(h*88/44100)
    return np.array(X,np.float32),np.array(y,np.float32),np.array(a),np.array(b),np.array(t)
def train(X,y,w,hid,seed=0,wd=3e-3,it=400):
    torch.manual_seed(seed);n=X.shape[1]
    net=torch.nn.Sequential(torch.nn.Linear(n,hid),torch.nn.Tanh(),torch.nn.Linear(hid,1)) if hid else torch.nn.Linear(n,1)
    opt=torch.optim.AdamW(net.parameters(),lr=.02,weight_decay=wd*30);Xt,yt,wt=map(torch.tensor,(X,y,w))
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,it)
    for _ in range(it):
        opt.zero_grad();xx=Xt+.12*torch.randn_like(Xt)+.15*torch.randn(len(Xt),1)
        l=(torch.nn.functional.binary_cross_entropy_with_logits(net(xx)[:,0],yt,reduction='none')*wt).mean();l.backward();opt.step();sch.step()
    return net
def weights(y,a,b):
    w=np.zeros(len(y),np.float32)
    for s in set(zip(a,b)):
        for c in(0,1):
            m=(a==s[0])&(b==s[1])&(y==c)
            if m.sum():w[m]=1/np.sqrt(m.sum()*max(m.sum(),6))**.7
    real=(a==b);w[real]*=2
    return w/w.mean()
def loso(X,y,a,b,hid,wd=3e-3,ens=1):
    o=np.full(len(y),np.nan,np.float32)
    for s in names:
        te=(a==s)|(b==s);tr=~te;mu,sd=X[tr].mean(0),X[tr].std(0)+.05;w=weights(y[tr],a[tr],b[tr]);q=te&((a==b)|(a=='-')|(b=='-'));z=0
        for e in range(ens):
            net=train((X[tr]-mu)/sd,y[tr],w,hid,e,wd)
            with torch.no_grad():z=z+net(torch.tensor((X[q]-mu)/sd))[:,0].numpy()/ens
        o[q]=z
    return o
def show(tag,o,y,a,b,per=False):
    m=(a==b);ba=(a=='-');best=min((((o<=t)&m&(y==1)).sum()+((o>t)&m&(y==0)).sum(),abs(t),t) for t in np.linspace(-3,3,61));out=[]
    for t in sorted({0.,round(best[2],1)}):out.append(f"t={t:+.1f} miss {((o<=t)&m&(y==1)).sum()}/{(m&(y==1)).sum()} false {((o>t)&m&(y==0)).sum()}/{(m&(y==0)).sum()} bass-only {((o>t)&ba).sum()}/{ba.sum()}")
    print(tag,' || '.join(out),flush=True)
    if per:print('    '+'  '.join(f"{s}:{((o<=0)&m&(y==1)&(a==s)).sum()}m/{((o>0)&m&(y==0)&(a==s)).sum()}f/{((o>0)&ba&(b==s)).sum()}b" for s in names),flush=True)
B16=[(-40,-20),(-20,-7),(-7,-3),(-3,0),(0,3),(3,6),(6,8)];B24=B16+[(8,12)];B32=B24+[(12,16)]
if __name__=='__main__':
    D=int(sys.argv[1]);bins={8:B16,12:B24,16:B32}[D];X,y,a,b,t=load(D,bins)
    for hid,wd in((0,3e-3),(6,3e-3),(12,3e-3),(12,1e-2),(24,1e-2)):show(f'{D*2}ms hid {hid} wd {wd}',loso(X,y,a,b,hid,wd),y,a,b,True)
