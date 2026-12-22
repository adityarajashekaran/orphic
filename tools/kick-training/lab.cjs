// labels from the isolated drums: find every drum attack, then ask whether it carries a kick's body
const {rd,lin,env,SR,H}=require('./dsp.cjs');
module.exports=n=>{const d=rd(__dirname+'/demucs/'+n+'.drums.pcm'),mix=rd(__dirname+'/previews/'+n+'.pcm');
const lo=env(lin(d,35,115),.018),kn=env(lin(d,60,350),.008),hi=env(lin(d,1200,8000),.008),mx=env(mix,.05);
const N=lo.length,q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(p*(s.length-1))]};const loud=q(mx,.95);const kTop=q(kn,.98),hTop=q(hi,.98);
if(q(lo,.99)<loud*.04)return{ref:0,all:[],kicks:[]};
const nov=new Float32Array(N);for(let i=8;i<N-4;i++){const r=(e,top)=>Math.max(0,Math.log((e[i+3]+top*.06)/(Math.max(e[i-2],e[i-4],e[i-6])+top*.06)));nov[i]=r(kn,kTop)+.35*r(hi,hTop)}
const on=[];for(let i=10;i<N-50;i++){if(nov[i]<.45)continue;let ok=true;for(let j=i-18;j<=i+18;j++)if(nov[j]>nov[i]||(nov[j]===nov[i]&&j<i)){ok=false;break}if(ok)on.push(i)}
const all=on.map((i,k)=>{const end=Math.min(i+50,(on[k+1]||1e9)-2,N);let pk=0;for(let j=i;j<end;j++)pk=Math.max(pk,lo[j]);let pre=0;for(let j=i-12;j<i-5;j++)pre=Math.max(pre,lo[j]);let ht=0,c=0;for(let j=i+15;j<Math.min(i+45,end);j++){ht+=hi[j];c++}
return{t:i*H,pk,pre,nov:nov[i],kn:Math.max(...kn.slice(i,i+12)),hi:c?ht/c:0}});
const ref=q(all.map(x=>x.pk),.9);for(const x of all){x.size=x.pk/ref;x.fresh=x.pk/(x.pre+1e-6);x.rattle=x.hi/x.pk}
return{ref,all,kicks:all.filter(x=>x.size>.42&&x.pk>loud*.1&&(x.fresh>1.25||x.nov>1.1)&&x.rattle<.75)}};
if(require.main===module)for(const n of process.argv.slice(2)){const r=module.exports(n);console.log('##',n,'attacks',r.all.length,'kicks',r.kicks.length);if(process.env.V)for(const x of r.all)console.log((r.kicks.includes(x)?'K ':'  ')+x.t.toFixed(2),['size','fresh','nov','rattle'].map(k=>k+' '+Math.min(99,x[k]).toFixed(2)).join(' '))}
