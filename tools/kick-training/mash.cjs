// mash.cjs drums backing gainDb  -> mash/<drums>_<backing>_<g>.{bin,json}. backing '-' = drums alone, drums '-' = backing's bass alone, same song = the real mix
// V=W: only mixes with drums in them, each with its drums made warmer and quieter, like an acoustic kit (Wmash/, for snares)
const fs=require('fs'),{rd}=require('./dsp.cjs'),G=JSON.parse(fs.readFileSync(__dirname+'/gold.json'));const src=fs.readFileSync(__dirname+'/inst-engine.js','utf8');
const mix=n=>rd(__dirname+'/previews/'+n+'.pcm'),st=(n,k)=>rd(__dirname+'/demucs/'+n+'.'+k+'.pcm');
const guitar=n=>{const {make}=require('../guitar.cjs'),i=+n.slice(3),x=make(i),y=make(i+1000),p=new Float32Array(30*44100);p.set(x);p.set(y,x.length);return p};
const warm=(d,job)=>{let r=7;for(const c of job)r=(r*31+c.charCodeAt(0))%2147483647;for(let i=0;i<5;i++)r=r*16807%2147483647;const R=(a,b)=>a+(b-a)*((r=r*16807%2147483647)/2147483647);
 const a=1-Math.exp(-2*Math.PI*R(700,2200)/44100),keep=R(.12,.55),g=Math.pow(10,R(-8,0)/20);let l=0;return d.map(v=>{l+=a*(v-l);return g*(l+keep*(v-l))})};
const near=(a,t,lo,hi)=>a.some(x=>t>x-lo&&t<x+hi);
for(const job of process.argv.slice(2)){const[a,b,g]=job.split(',');let p,T=[],M=[],X=[];const W=process.env.V==='W';if(W&&(a==='-'||b==='-'||b.startsWith('gtr')||!require('./snares.json')[a]?.snares.length))continue;
 if(b.startsWith('gtr')){const q=guitar(b);if(a==='-')p=q;else{T=G[a].T;M=G[a].M;const k=Math.pow(10,g/20);p=st(a,'drums').map((v,i)=>.75*(v+k*(q[i]||0)))}}else if(g==='nodrums'){const m=mix(b),q=st(b,'drums');p=m.map((v,i)=>v-(q[i]||0));X=G[b].T}else if(a===b){p=mix(a);({T,M}=G[a]);if(W){const d=st(a,'drums'),w=warm(d,job);p=p.map((v,i)=>v+(w[i]||0)-(d[i]||0))}}else if(a==='-'){p=st(b,'bass');X=G[b].T}else{T=G[a].T;M=G[a].M;let d=st(a,'drums');if(W)d=warm(d,job);if(b==='-')p=d;else{const m=mix(b),q=st(b,'drums'),k=Math.pow(10,g/20);X=G[b].T;p=d.map((v,i)=>.75*(v+k*((m[i]||0)-(q[i]||0))))}}
 const isT=t=>near(T,t,.02,.055);
 const window={ORPHIC:{},__log:[],__bands:[],__oracle:isT};new Function('window',src)(window);const B=window.ORPHIC.BandAnalysis();
 const FFT=4096,sr=44100,pad=new Float32Array(FFT+p.length+sr);pad.set(p,FFT);const eng={freqData:new Uint8Array(FFT/2),timeData:null,binHz:sr/FFT};
 for(let e=0;e<p.length;e+=441){eng.timeData=pad.subarray(e,e+FFT);B.update(441/sr,{engine:eng,f:{bassFast:0}})}
 const rows=window.__log.map(([h,ml,kl,pk,lk])=>{const t=h*88/44100;const y=t<.15||t>29.8?-1:isT(t)?1:(near(M,t,.03,.08)||near(T,t,.05,.10)||near(X,t,.05,.10))?-1:0;return[h,y,ml,kl,pk,lk]});
 const nm=`${a}_${b}_${g||0}`;fs.writeFileSync((process.env.V||'')+'mash/'+nm+'.bin',Buffer.from(new Float32Array(window.__bands).buffer));fs.writeFileSync((process.env.V||'')+'mash/'+nm+'.json',JSON.stringify(rows));
 if(a===b){const miss=T.filter(t=>!window.__log.some(r=>{const u=r[0]*88/44100;return u>t-.02&&u<t+.055}));console.log(a,'not considered',miss.length,miss.slice(0,12).map(t=>t.toFixed(2)).join(' '),'| others',rows.filter(r=>r[1]===0).length)}}
