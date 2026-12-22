# trained networks -> js/kick-model.js (or the path given as argument)
import json,re,sys,os
S=os.path.dirname(os.path.abspath(__file__))+'/';OUT=sys.argv[1] if len(sys.argv)>1 else S+'../../js/kick-model.js'
k=json.load(open(S+'models/kickA_none_0.json'));m=json.load(open(S+'models/snareC_none_0.json'))
f=lambda a:json.dumps([round(x,3) for x in a],separators=(',',':'))
net=lambda o,p:f"{{\n{p}  at: {o['at']}, bins: {json.dumps(o['bins'],separators=(',',':'))},\n{p}  c: {round(o["c"],3)}, v: {f(o['v'])},\n{p}  b: {f(o['b'])},\n{p}  w: [\n"+''.join(f"{p}    {f(r)},\n" for r in o['w'])+f"{p}  ],\n{p}}}"
s=open(S+'../../js/kick-model.js').read()
i=re.search(r"\n    early: \{",s).start();j=s.index("    // same shape, for snares and claps")
s=s[:i]+"\n    early: "+net(k['early'],'    ')+",\n    late: "+net(k['late'],'    ')+",\n"+s[j:]
j=s.index("    // same shape");s=s[:j]+"    // same shape, for snares and claps\n    snare: {\n      early: "+net(m['early'],'      ')+",\n      late: "+net(m['late'],'      ')+",\n    },\n  };\n})();\n"
open(OUT,'w').write(s)
