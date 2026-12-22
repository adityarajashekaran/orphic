// Tap-along page. Audio stays in the scratch folder; only tap times are saved to the project.
const http=require('http'),fs=require('fs'),path=require('path');const S=path.join(__dirname,'..'),R=require('path').join(__dirname,'../../..');
const {play}=require(R+'/tools/band-harness.cjs'),{rd}=require(S+'/dsp.cjs'),lab=require(S+'/lab.cjs');const TAPS=R+'/tools/kick-taps.json';
const SONGS=Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(S+'/songs.json','utf8'))).filter(([n])=>fs.existsSync(`${S}/demucs/in/${n}.wav`)&&fs.existsSync(`${S}/demucs/${n}.drums.pcm`)));
const read=()=>{try{return JSON.parse(fs.readFileSync(TAPS,'utf8'))}catch{return{}}};
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const send=(t,b)=>{r.writeHead(200,{'content-type':t,'cache-control':'no-store'});r.end(b)};
 const n=u.searchParams.get('song');
 if(u.pathname==='/')return send('text/html; charset=utf-8',fs.readFileSync(__dirname+'/index.html'));
 if(u.pathname==='/songs')return send('application/json',JSON.stringify({songs:SONGS,taps:read()}));
 if(n&&!SONGS[n]){r.writeHead(404);return r.end()}
 if(u.pathname==='/audio')return send('audio/wav',fs.readFileSync(u.searchParams.get('part')==='drums'?`${S}/demucs/out/htdemucs/${n}/drums.wav`:`${S}/demucs/in/${n}.wav`));
 if(u.pathname==='/marks'){const seen=[];let ka=1,sa=1,pt=0;play(rd(`${S}/previews/${n}.pcm`),{sr:44100,fps:60},(t,b)=>{const dt=t-pt;pt=t;ka+=dt;sa+=dt;const k=b.lowTransient,s=b.snareTransient||0,v=Math.max(sa>.075?k:0,ka>.075?s:0);if(k)ka=0;if(s)sa=0;if(v)seen.push([+t.toFixed(3),+v.toFixed(2)])});return send('application/json',JSON.stringify({orphic:seen,hits:lab(n).all.map(x=>+x.t.toFixed(3))}))}
 if(u.pathname==='/save'&&q.method==='POST'){if(!/^(localhost|127\.0\.0\.1)(:|$)/.test(q.headers.host||'')||!/json/.test(q.headers['content-type']||'')){r.writeHead(403);return r.end()}
  let b='';q.on('data',d=>{b+=d;if(b.length>1e5)q.destroy()});return q.on('end',()=>{try{const d=JSON.parse(b),big=Array.isArray(d)?d:d.big,small=Array.isArray(d)?null:d.small,ok=x=>Array.isArray(x)&&x.every(Number.isFinite);if(!SONGS[n]||!ok(big)||(small&&!ok(small)))throw 0;const a=read();a[n]=big;if(small)(a.small=a.small||{})[n]=small;fs.writeFileSync(TAPS,JSON.stringify(a,null,1)+'\n');send('application/json','{"ok":true}')}catch{r.writeHead(400);r.end()}})}
 if(u.pathname==='/done'&&q.method==='POST'){if(!/^(localhost|127\.0\.0\.1)(:|$)/.test(q.headers.host||'')||!/json/.test(q.headers['content-type']||'')||!SONGS[n]){r.writeHead(403);return r.end()}const a=read();(a.done=a.done||{})[n]=u.searchParams.get('on')==='1';fs.writeFileSync(TAPS,JSON.stringify(a,null,1)+'\n');return send('application/json','{"ok":true}')}
 r.writeHead(404);r.end()}).listen(+process.env.PORT||4173,'127.0.0.1',()=>console.log('ready'));
