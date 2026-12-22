// randomised snares and claps over kicks, bass, hats, voices and chords -> Smash/<id>.{bin,json}
const fs=require('fs');const src=fs.readFileSync(__dirname+'/inst-engine.js','utf8');const sr=44100,TP=2*Math.PI,SEC=14;
for(let id=+process.argv[2];id<+process.argv[3];id++){let r=id*6007+29;for(let i=0;i<9;i++)r=r*16807%2147483647;const R=(a=0,b=1)=>a+(b-a)*((r=r*16807%2147483647)/2147483647);
const p=new Float32Array(SEC*sr),T=[];const add=(t,d,f)=>{const o=t*sr|0;for(let i=0;i<d*sr&&o+i<p.length;i++)p[o+i]+=f(i/sr)};
// coloured noise: one-pole high-pass at lo, low-pass at hi
const noise=(lo,hi)=>{let l=0,h=0;const a=1-Math.exp(-TP*hi/sr),b=1-Math.exp(-TP*lo/sr);return()=>{l+=a*((R()*2-1)-l);h+=b*(l-h);return l-h}};
const kA=R(.35,.8),f0=R(42,62),df=R(60,240),ft=R(.01,.04),kt=R(.05,.3),kc=R(0,.25);
const kick=(t,a)=>{let ph=0;add(t,Math.min(.8,kt*5),s=>{ph+=TP*(f0+df*Math.exp(-s/ft))/sr;return a*Math.sin(ph)*Math.exp(-s/kt)+a*kc*Math.sin(TP*2200*s)*Math.exp(-s/.004)})};
const kind=id%4,hz=R(130,300),drop=R(0,80),bodyA=kind===1?0:R(.15,.9),bt=R(.02,.09),nA=R(.3,1),nt=R(.03,.16),lo=kind===1?R(600,1200):R(150,900),hi=R(3500,14000),gate=R()<.25?R(.08,.2):9;
const snare=(t,a)=>{T.push(t);const n=noise(lo,hi);let ph=0;add(t,Math.min(.6,nt*5,gate),s=>{ph+=TP*(hz+drop*Math.exp(-s/.012))/sr;let e=Math.exp(-s/nt);if(kind===1){const c=s<.03?(s%.01)/.01:0;e=s<.03?Math.exp(-c*2.2):Math.exp(-(s-.03)/nt)}return a*(bodyA*Math.sin(ph)*Math.exp(-s/bt)+1.3*nA*n()*e)})};
const hatDull=R()<.5,hatLo=R(5000,8000);const hat=(t,a,d)=>{const n=noise(hatLo,16000);let l=0;add(t,d*4,s=>{let v;if(hatDull){const q=R()*2-1;v=.6*(q-l);l=q}else v=n();return a*v*Math.exp(-s/d)})};const lone=id>=400;
const hasS=!lone&&id%5!==4,step=R(.32,.7),sA=kA*R(.3,1.1);
if(id%7&&!lone)for(let t=1.03;t<SEC-.6;t+=step*(R()<.3?1:2))kick(t,kA*R(.8,1));
if(hasS)for(let t=1.03+step;t<SEC-.6;t+=step*2){snare(t,sA*R(.75,1));if(R()<.15)snare(t+step*.5,sA*R(.5,.9))}
if(id%3||lone)for(let t=1.03;t<SEC-.3;t+=step/2)hat(t+R(-.004,.004),R(.05,.45),R(.008,.06));
const bz=R(40,110),bh=1+(R(0,8)|0),ba=R(.05,.4);if(R()<.6)for(let t=.3;t<SEC-1;){const d=R(.15,.8);const f=bz*Math.pow(2,(R(0,8)|0)/12);add(t,d,s=>{let v=0;for(let k=1;k<=bh;k++)v+=Math.sin(TP*f*k*s)/k;return ba*Math.min(1,s/.01)*Math.min(1,(d-s)/.02)*v});t+=d+R(0,.3)}
// singing with breathy consonants: never a snare
if(R()<.7){const va=R(.05,.3);for(let t=R(.5,1.5);t<SEC-1;){const d=R(.12,.7),f=R(150,480),br=R(700,3500);if(R()<.6){const n=noise(R(2500,5500),R(8000,15000)),cd=R(.04,.13),ca=va*R(.4,1.6);add(t-cd*.7,cd,s=>ca*n()*Math.sin(Math.PI*s/cd))}add(t,d,s=>{let v=0;for(let k=1;k*f<6000&&k<18;k++){const q=(k*f-br)/600;v+=Math.sin(TP*f*k*s+.4*Math.sin(TP*5.5*s)*k*.2)*(1/k+.5*Math.exp(-q*q))}return va*Math.min(1,s/.02)*Math.min(1,(d-s)/.05)*v});t+=d+R(.03,.5)}}
// plucked or stabbed chords: never a snare
if(R()<.6){const ca=R(.04,.22),cd=R(.08,.5),h=3+(R(0,10)|0),roots=[R(150,350),R(200,450)];for(let t=1.03;t<SEC-1;t+=step*(R()<.5?.5:1)){const f=roots[R(0,2)|0];add(t,cd*3,s=>{let v=0;for(const m of [1,1.26,1.5])for(let k=1;k<=h;k++)v+=Math.sin(TP*f*m*k*s)/k;return ca*Math.min(1,s/.003)*Math.exp(-s/cd)*v})}}
const g=Math.pow(10,R(-20,0)/20);for(let i=0;i<p.length;i++)p[i]*=g;
const window={ORPHIC:{},__log:[],__bands:[],__oracle:()=>false};new Function('window',src)(window);const B=window.ORPHIC.BandAnalysis();const FFT=4096,pad=new Float32Array(FFT+p.length+sr);pad.set(p,FFT);const eng={freqData:new Uint8Array(FFT/2),timeData:null,binHz:sr/FFT};
for(let e=0;e<p.length;e+=441){eng.timeData=pad.subarray(e,e+FFT);B.update(441/sr,{engine:eng,f:{bassFast:0}})}
fs.writeFileSync(`Smash/${id}.bin`,Buffer.from(new Float32Array(window.__bands).buffer));fs.writeFileSync(`Smash/${id}.json`,JSON.stringify(T))}
