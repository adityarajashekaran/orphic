const fs=require('fs'),G=require('./gold.json'),snl=require('./snl.cjs');const out={};
for(const n in G){const h=snl(n).hits;const near=(t,d)=>h.filter(x=>Math.abs(x.t-t)<d);const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]};
const K=G[n].T.map(t=>({t,...h.reduce((b,x)=>Math.abs(x.t-t)<Math.abs(b.t-t)?x:b,h[0])}));const L=med(K.map(k=>k.low));
const sn=h.filter(x=>x.noise>.1&&x.fresh>1.5&&x.hold>.11);const tapped=require('./taps.cjs')(n,h);out[n]={snares:tapped?tapped.snares:sn.map(x=>x.t)};
 // claps left untapped: not a beat in this song, but no reason to forget claps in others
 if(tapped)out[n].skip=sn.map(x=>x.t).filter(t=>!tapped.snares.some(q=>Math.abs(q-t)<.06));
const sus=G[n].T.filter((t,i)=>{const k=K[i];return k.low<.45*L||(i&&t-G[n].T[i-1]<.12)||sn.some(s=>Math.abs(s.t-t)<.03&&k.low<.7*L)});
const un=h.filter(x=>x.low>.6*L&&!G[n].T.some(t=>Math.abs(t-x.t)<.06));
console.log(n.padEnd(12),'kicks',G[n].T.length,'snares',sn.length,'| suspicious kicks:',sus.map(t=>t.toFixed(2)).join(' ')||'-','| loud low hits NOT labelled:',n==='limit'?un.length:un.map(x=>x.t.toFixed(2)).join(' ')||'-')}
fs.writeFileSync(__dirname+'/snares.json',JSON.stringify(out));
