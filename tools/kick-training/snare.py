import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import net;from net import *
torch.set_num_threads(1)
G=json.load(open(S+'gold.json'));Q=json.load(open(S+'snares.json'));SN={};MS={}
FIX=json.load(open(S+'fixes.json')) if os.path.exists(S+'fixes.json') else {}
KICKS=[n for n,f in FIX.items() if f.get('kicksOnly')] # songs whose snares aren't labelled well enough to learn from
for n in Q:
    s=[];m=[0.0]+Q[n].get('skip',[])
    for t in Q[n]['snares']:
        if 'skip' not in Q[n] and (s and t-s[-1]<.14 or n in KICKS):m.append(t) # doubtful, unless tapped by hand
        else:s.append(t)
    SN[n]=s;MS[n]=m
for n,f in FIX.items():
    g=f.get('unscoredSnares')
    if g and n in MS:MS[n]+=[i*g['every']+g['from'] for i in range(g['count'])]
QUIET=[n for n in Q if not Q[n]['snares'] and not G[n]['T']]
EARLY,LATE=5,16;HOP=88/44100
PRE=[(-40,-20),(-20,-7),(-7,-3),(-3,0)];SETS={'early':(EARLY,PRE+[(0,2),(2,5)]),'late':(LATE,PRE+[(0,3),(3,6),(6,11),(11,16)])}
def levels(B):
    tot=np.sqrt(np.convolve(B.sum(1),np.ones(10)/10)[:len(B)]);k=.5**(.002/30);L=np.empty(len(B));l=0
    for i,v in enumerate(tot):l=max(v,l*k);L[i]=l
    return L
def nominate(B,L,isT,rise=1.5,floor=.04):
    e=np.sqrt(np.convolve(B[:,4:7].sum(1),np.ones(3)/3)[:len(B)]);out=[];i=45
    pad=np.array([e[max(0,j-30):max(1,j-4)].max() for j in range(len(e))])
    while i<len(B)-LATE-1:
        if e[i]>rise*pad[i] and e[i]>floor*L[i] and e[i]>.002:
            out.append(i);i+=40 if isT(i*HOP) else LATE+4
        else:i+=1
    return out
near=lambda A,t,lo,hi:any(t>x-lo and t<x+hi for x in A)
def clips():
    for d in('Dmash/','Vmash/','Wmash/'):
        for f in sorted(glob.glob(S+d+'*.bin')):
            a,b,g=os.path.basename(f)[:-4].split('_')
            if a.startswith('syn') or a in KICKS or b in KICKS:continue
            # N: nothing in it is a drum (guitar clips, songs with their drums taken out)
            yield a,b,'N' if d=='Dmash/' and (g=='nodrums' or b.startswith('gtr') or b in QUIET) else d[0],np.fromfile(f,np.float32).reshape(-1,8)
    for f in sorted(glob.glob(S+'Smash/*.bin')):
        i=int(os.path.basename(f)[:-4]);SN['syn%d'%(i%16)]=json.load(open(f[:-4]+'.json'));MS['syn%d'%(i%16)]=[]
        yield 'syn%d'%(i%16),'x','S',np.fromfile(f,np.float32).reshape(-1,8)
def build(rise,floor):
    out={k:[] for k in SETS};y=[];A=[];BB=[];kind=[];tt=[];miss={}
    for a,b,d,B in clips():
        L=levels(B);T=SN.get(a,[]) if a!='-' else [];M=MS.get(a,[]) if a!='-' else [];X=[] if a==b or b in '-x' else SN.get(b,[])+MS.get(b,[])
        c=nominate(B,L,lambda t:near(T,t,.025,.045),rise,floor);C=np.vstack([np.zeros((1,8)),np.cumsum(B.astype(np.float64),0)])
        if a==b:miss[a]=[t for t in T if not any(i*HOP>t-.025 and i*HOP<t+.045 for i in c)]
        for i in c:
            t=i*HOP;lab=1 if near(T,t,.025,.045) else -1 if near(T,t,.045,.10) or near(M,t,.04,.10) or near(X,t,.05,.10) or t>29.7 else 0
            if lab<0:continue
            for k,(D,bins) in SETS.items():
                ml=L[i+D];out[k].append(np.concatenate([.5*np.log(np.maximum((C[i+hi+1]-C[i+lo+1])/(hi-lo),1e-10)+(ml*.003)**2)-np.log(ml+1e-4) for lo,hi in bins]))
            y.append(lab);A.append(a);BB.append(b);kind.append(d);tt.append(t)
    return {k:np.array(v,np.float32) for k,v in out.items()},np.array(y,np.float32),np.array(A),np.array(BB),np.array(kind),np.array(tt),miss
def W(y,a,b):
    w=np.zeros(len(y),np.float32)
    for s in set(zip(a,b)):
        for c in(0,1):
            m=(a==s[0])&(b==s[1])&(y==c)
            if m.sum():w[m]=(1/np.sqrt(m.sum()*max(m.sum(),6))**.7)*(2 if s[0]==s[1] else 1)
    return w/w.mean()
def fitnet(X,y,a,b,seed=0):
    mu,sd=X.mean(0),X.std(0)+.05;n=train((X-mu)/sd,y,W(y,a,b),12,seed,1e-2,450);w=n[0].weight.detach().numpy()/sd;bb=n[0].bias.detach().numpy()-w@mu
    return w,bb,n[2].weight.detach().numpy()[0],float(n[2].bias.detach()[0])
run=lambda N,X:np.tanh(X@N[0].T+N[1])@N[2]+N[3]
if __name__=='__main__':
    for r,f in((1.3,.03),):
        X,y,a,b,k,t,miss=build(r,f);m=a==b;print('gate',r,f,'real: snares',int(y[m].sum()),'others',int((y[m]==0).sum()),'never nominated',{s:np.round(v,2).tolist()[:5] for s,v in miss.items() if v},'| all rows',len(y))
        if r==1.3:np.savez(S+'sn.npz',y=y,a=a,b=b,k=k,t=t,**X)
