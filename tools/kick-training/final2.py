import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import net;from net import *
torch.set_num_threads(1)
PRE=[(-40,-20),(-20,-7),(-7,-3),(-3,0)];SETS={'early':(5,PRE+[(0,2),(2,5)]),'late':(12,PRE+[(0,3),(3,6),(6,8),(8,12)])}
DRUMLESS=[n for n,v in json.load(open(S+'gold.json')).items() if not v['T']]
def load2(D,bins):
    X=[];y=[];a=[];b=[]
    for f in sorted(glob.glob(S+os.environ.get('V','')+'mash/*.json')):
        d,k,g=os.path.basename(f)[:-5].split('_')
        if g=='nodrums' or k.startswith('gtr') or k in DRUMLESS:continue # guitar clips are for the snare networks: kicks got no better with them
        B=np.fromfile(f[:-5]+'.bin',np.float32).reshape(-1,8);C=np.vstack([np.zeros((1,8)),np.cumsum(np.vstack([np.zeros((60,8)),B]).astype(np.float64),0)])
        for h,lab,m5,m12,pk,lk in json.load(open(f)):
            if lab<0:continue
            ml=m5 if D==5 else m12;i=int(h)+59
            if i+D+1>=len(C):continue
            X.append(np.concatenate([.5*np.log(np.maximum((C[i+hi+1]-C[i+lo+1])/(hi-lo),1e-10)+(ml*.003)**2)-np.log(ml+1e-4) for lo,hi in bins]));y.append(lab);a.append(d);b.append(k)
    return np.array(X,np.float32),np.array(y,np.float32),np.array(a),np.array(b)
def W(y,a,b):
    w=np.zeros(len(y),np.float32)
    for s in set(zip(a,b)):
        for c in(0,1):
            m=(a==s[0])&(b==s[1])&(y==c)
            if m.sum():w[m]=(1/np.sqrt(m.sum()*max(m.sum(),6))**.7)*(2 if s[0]==s[1] else float(os.environ.get('SW','.35')) if s[0].startswith('syn') else 1)
    return w/w.mean()
def export(tr,X,y,a,b,seed):
    mu,sd=X[tr].mean(0),X[tr].std(0)+.05;n=train((X[tr]-mu)/sd,y[tr],W(y[tr],a[tr],b[tr]),12,seed,1e-2,500)
    w1=n[0].weight.detach().numpy()/sd;b1=n[0].bias.detach().numpy()-w1@mu;return dict(w=np.round(w1,3).tolist(),b=np.round(b1,3).tolist(),v=np.round(n[2].weight.detach().numpy()[0],3).tolist(),c=round(float(n[2].bias[0]),3))
if __name__=='__main__':
    hold=sys.argv[1];seed=int(sys.argv[2]) if len(sys.argv)>2 else 0;out={}
    for k,(D,bins) in SETS.items():
        X,y,a,b=load2(D,bins);tr=(a!=hold)&(b!=hold);out[k]={'at':D,'bins':[list(q) for q in bins],**export(tr,X,y,a,b,seed)}
        if hold=='none' :print(k,X.shape,'pos',int(y.sum()))
    json.dump(out,open(S+os.environ.get('V','')+f'models/sw{os.environ["SW"]}_{hold}_{seed}.json','w'))
