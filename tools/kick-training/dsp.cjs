const fs=require('fs');const SR=44100,H=.002;const rd=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3)))};
const lin=(p,lo,hi)=>{ // zero-phase band: forward + backward one-pole pairs
 const run=(x)=>{const kh=1-Math.exp(-2*Math.PI*lo/SR),kt=1-Math.exp(-2*Math.PI*hi/SR);let h=0,a=0,c=0;const y=new Float32Array(x.length);for(let i=0;i<x.length;i++){h+=(x[i]-h)*kh;a+=(x[i]-h-a)*kt;c+=(a-c)*kt;y[i]=c}return y};return run(run(p).reverse()).reverse()};
const env=(y,w)=>{const n=Math.floor(y.length/SR/H),C=new Float64Array(y.length+1);for(let i=0;i<y.length;i++)C[i+1]=C[i]+y[i]*y[i];return Float32Array.from({length:n},(_,k)=>{const c=k*H*SR|0,a=Math.max(0,c-(w*SR/2|0)),b=Math.min(y.length,c+(w*SR/2|0));return Math.sqrt((C[b]-C[a])/Math.max(1,b-a))})};

module.exports={rd,lin,env,SR,H};
