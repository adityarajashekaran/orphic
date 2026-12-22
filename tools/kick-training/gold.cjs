// final labels: T = kicks, M = not scored. attack times
const lab=require('./lab.cjs'),fs=require('fs');const names=Object.keys(require('./songs.json')),taps=require('./taps.cjs');
// fixes.json (optional, local): corrections to a song's automatic labels
const F=__dirname+'/fixes.json',FIX=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};
const out={};for(const n of names){const r=lab(n),fix=FIX[n]||{};let T=[],M=[];
 if(fix.kicks){T=[...fix.kicks]}
 else{for(const k of r.kicks){if(T.length&&k.t-T.at(-1)<.079)continue;T.push(k.t)}
  // small low drum hits: neither right nor wrong
  for(const x of r.all)if(!T.some(t=>Math.abs(t-x.t)<.06)&&x.size>.3&&x.rattle<.3&&x.fresh>1.4)M.push(x.t)}
 if(fix.unscored)for(let t=fix.unscored.from;t<fix.unscored.to;t+=fix.unscored.every)M.push(t);
 const tapped=taps(n,r.all);if(tapped){M=[...M,...T].filter(t=>!tapped.kicks.some(k=>Math.abs(k-t)<.06));T=tapped.kicks}
 if(fix.kicksUntil)T=T.filter(t=>t<fix.kicksUntil);
 out[n]={T:T.filter(t=>t>.12&&t<29.8),M:[0,.05,.1,...M]}}
fs.writeFileSync(__dirname+'/gold.json',JSON.stringify(out));for(const n of names)console.log(n,'kicks',out[n].T.length,'unscored',out[n].M.length-3);
