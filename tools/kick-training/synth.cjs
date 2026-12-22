// randomised synthetic clips -> mash/syn<i>_x_0.*
const fs=require('fs');const src=fs.readFileSync(__dirname+'/inst-engine.js','utf8');const sr=44100,TP=2*Math.PI,SEC=14;
for(let id=+process.argv[2];id<+process.argv[3];id++){let r=id*7919+13;for(let i=0;i<9;i++)r=r*16807%2147483647;const R=(a=0,b=1)=>a+(b-a)*((r=r*16807%2147483647)/2147483647);
const p=new Float32Array(SEC*sr),T=[];const add=(t,d,f)=>{const o=t*sr|0;for(let i=0;i<d*sr&&o+i<p.length;i++)p[o+i]+=f(i/sr)};
const note=(t,d,hz,a,h,at)=>add(t,d,s=>{let v=0;for(let k=1;k<=h;k++)v+=Math.sin(TP*hz*k*s)/k;return a*Math.min(1,s/at)*Math.min(1,(d-s)/.02)*v});
const f0=R(40,62),df=R(60,260),ft=R(.008,.045),click=R()<.5?R(0,.2):0,tail=Math.exp(R(Math.log(.03),Math.log(.5))),A=R(.35,.8);
const kick=(t,a,stop=9)=>{T.push(t);let ph=0;add(t,Math.min(stop,tail*5),s=>{ph+=TP*(f0+df*Math.exp(-s/ft))/sr;return a*Math.sin(ph)*Math.exp(-s/tail)+a*click*Math.sin(TP*2200*s)*Math.exp(-s/.004)})};
const snare=(t,a)=>{const hz=R(150,240);add(t,.25,s=>a*(.5*Math.sin(TP*hz*s)*Math.exp(-s/.05)+.4*(R()*2-1)*Math.exp(-s/.06)))};
const hat=(t,a)=>{let l=0;add(t,.08,s=>{const n=R()*2-1,v=(n-l)*a*Math.exp(-s/.02);l=n;return v})};
const hasK=id%4!==3,step=R(.3,.7),bassKind=id%6; // 0 none
if(hasK)for(let t=1.03;t<SEC-.6;t+=step*(R()<.2?2:1)){kick(t,A*(R()<.25?R(.6,1):1));if(R()<.4){const g=R(.09,.22);if(g<step-.09){const cut=R()<.4;if(cut){const o=(t+g)*sr|0;for(let i=o;i<p.length;i++)p[i]=0}kick(t+g,A*R(.6,1))}}}
const hz=R(38,115),h=1+(R(0,8)|0),ba=R(.12,hasK?.45:.7);
if(bassKind===1||bassKind===2)note(hasK?0:1,SEC-1,hz,ba,h,.01);
if(bassKind===3||bassKind===5)for(let t=1+R(0,.4);t<SEC-1;){const d=R(.12,.7);note(t,d,hz*Math.pow(2,(R(0,12)|0)/12),ba*(hasK?.7:1),h,R(.003,.03));t+=d+R(0,.3)}
if(bassKind===4){const w=R(2,8),b=new Float32Array(p.length);for(let i=sr;i<b.length;i++){const s=i/sr-1;let v=0;for(let k=1;k<=Math.min(h,3);k++)v+=Math.sin(TP*hz*k*s)/k;b[i]=ba*(.5-.5*Math.cos(TP*w*s))*v}for(let i=0;i<p.length;i++)p[i]+=b[i]}
if(R()<.7)for(let t=1.03+step/2;t<SEC-.5;t+=step*2)snare(t,R(.2,.7));if(R()<.6)for(let t=1.2;t<SEC-.3;t+=step/2)hat(t,R(.05,.2));
const g=Math.pow(10,R(-20,0)/20);for(let i=0;i<p.length;i++)p[i]*=g;
const near=(t,lo,hi)=>T.some(x=>t>x-lo&&t<x+hi);const isT=t=>near(t,.012,.045);
const window={ORPHIC:{},__log:[],__bands:[],__oracle:isT};new Function('window',src)(window);const B=window.ORPHIC.BandAnalysis();const FFT=4096,pad=new Float32Array(FFT+p.length+sr);pad.set(p,FFT);const eng={freqData:new Uint8Array(FFT/2),timeData:null,binHz:sr/FFT};
for(let e=0;e<p.length;e+=441){eng.timeData=pad.subarray(e,e+FFT);B.update(441/sr,{engine:eng,f:{bassFast:0}})}
const rows=window.__log.map(([hh,...q])=>{const t=hh*88/44100;return[hh,isT(t)?1:near(t,.045,.07)?-1:0,...q]});fs.writeFileSync((process.env.V||'')+`mash/syn${id}_x_0.bin`,Buffer.from(new Float32Array(window.__bands).buffer));fs.writeFileSync((process.env.V||'')+`mash/syn${id}_x_0.json`,JSON.stringify(rows))}
