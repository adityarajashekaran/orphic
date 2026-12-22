// false hits where there are no drums: vocals+other+bass only (whole song), and ppc's quiet verse; also bass alone. plus the test suite
const fs=require('fs'),cp=require('child_process'),d=__dirname+'/wm_'+process.argv[2];const{play}=require(d+'/tools/band-harness.cjs'),{rd}=require('./dsp.cjs');const G=require('./gold.json');let k=0,s=0,bk=0,bs=0,vk=0,vs=0;const per=[];
for(const n in G){if(!fs.existsSync('demucs/'+n+'.drums.pcm'))continue;const m=rd('previews/'+n+'.pcm'),q=rd('demucs/'+n+'.drums.pcm');const nd=m.map((v,i)=>v-(q[i]||0));let a=0,b=0;play(nd,{sr:44100},(t,x)=>{if(x.lowTransient>=.4)a++;if(x.snareTransient)b++});k+=a;s+=b;per.push(n+' '+a+'/'+b);
if(fs.existsSync('demucs/'+n+'.bass.pcm'))play(rd('demucs/'+n+'.bass.pcm'),{sr:44100},(t,x)=>{if(x.lowTransient>=.4)bk++;if(x.snareTransient)bs++})}
play(rd('previews/ppc.pcm'),{sr:44100},(t,x)=>{if(t<20.1){if(x.lowTransient)vk++;if(x.snareTransient)vs++}});
let o='';try{o=cp.execFileSync('node',[d+'/tools/test-band-analysis.cjs']).toString()}catch(e){o=e.stdout.toString()}
console.log('####',process.argv[2],'| drums removed: kicks',k,'snares',s,'| bass alone: kicks',bk,'snares',bs,'| ppc quiet verse: kicks',vk,'snares',vs,'\n   per song kick/snare:',per.join(', '),'\n   tests:',(o.match(/^FAIL .*?(?= \{)/gm)||[]).filter((x,i,a)=>a.indexOf(x)===i).join('; ')||(/all passed/.test(o)?'all passed':'DID NOT RUN'));
