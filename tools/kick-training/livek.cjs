// shipped engine under live-like changes: kicks caught and false hits. SONGS=a,b picks the songs
const R=require('path').join(__dirname,'../..');const fs=require('fs');const{play}=require((process.env.H||R)+'/tools/band-harness.cjs'),{rd}=require('./dsp.cjs');
const songs=(process.env.SONGS||Object.keys(require('./songs.json'))[0]).split(',');const G=require('./gold.json');
const res=(p,a,b)=>{const n=Math.floor(p.length*b/a),o=new Float32Array(n);for(let i=0;i<n;i++){const x=i*a/b,j=x|0,f=x-j;const y0=p[j-1]||0,y1=p[j]||0,y2=p[j+1]||0,y3=p[j+2]||0;o[i]=y1+.5*f*(y2-y0+f*(2*y0-5*y1+4*y2-y3+f*(3*(y1-y2)+y3-y0)))}return o};
const shelf=(p,sr,hz,db)=>{const g=Math.pow(10,db/20),a=1-Math.exp(-2*Math.PI*hz/sr);let l=0;return p.map(v=>{l+=a*(v-l);return l+(v-l)*g})};
const loudFirst=(p,sr,db)=>{const g=Math.pow(10,db/20),n=8*sr,o=new Float32Array(p.length);for(let i=0;i<p.length;i++)o[i]=p[i];const s=20*sr;for(let i=0;i<n;i++)o[i+sr*10|0]=p[(s+i)%p.length];for(let i=19.6*sr|0;i<p.length;i++)o[i]=p[i]*g;return o};
const V={'as tested':[p=>p,{sr:44100,fps:60}],'48 kHz':[p=>res(p,44100,48000),{sr:48000,fps:60}],'48 kHz 120 fps live timing':[p=>res(p,44100,48000),{sr:48000,fps:120,jitter:.5,chunk:.01}],
'volume -10 dB':[p=>p.map(v=>v*.316),{}],'volume -20 dB':[p=>p.map(v=>v*.1),{}],'volume -30 dB':[p=>p.map(v=>v*.0316),{}],
'darker 3 dB':[p=>shelf(p,44100,1200,-3),{}],'darker 6 dB':[p=>shelf(p,44100,1200,-6),{}],'brighter 3 dB':[p=>shelf(p,44100,1200,3),{}],'more bass 4 dB':[p=>shelf(p,44100,150,-4).map(v=>v*1.4),{}],'less bass 4 dB':[p=>shelf(p,44100,150,4).map(v=>v*.7),{}],
'after a chorus 4 dB louder':[p=>loudFirst(p,44100,-4),{}],'after a chorus 8 dB louder':[p=>loudFirst(p,44100,-8),{}],'after a chorus 12 dB louder':[p=>loudFirst(p,44100,-12),{}]};
for(const n of songs){const src=rd(__dirname+'/previews/'+n+'.pcm'),T=G[n].T;
for(const v in V){const sn=[],kk=[];play(V[v][0](src),{sr:44100,fps:60,...V[v][1]},(t,b)=>{if(b.lowTransient)sn.push([t,b.lowTransient])});const TT=v.startsWith('after')?T.filter(t=>t>19.7):T;const hit=TT.filter(t=>sn.some(x=>x[0]>t-.06&&x[0]<t+.11));console.log(n.padEnd(11),v.padEnd(30),`kicks ${hit.length}/${TT.length}  false ${sn.filter(x=>!T.some(t=>x[0]>t-.06&&x[0]<t+.11)&&(!v.startsWith('after')||x[0]>19.7)).length}`,'missed',TT.filter(t=>!hit.includes(t)).slice(0,9).map(t=>t.toFixed(2)).join(' '))}}
