"""Checks that the clean version carries the original connection code (adapter, commands, polling, codes) unchanged."""
import re,sys
a=open('ios/Web/index.html',encoding='utf-8').read();b=open(sys.argv[1],encoding='utf-8').read()
def part(h,s,e): i=h.index(s);return h[i:h.index(e,i)]
bad=0
for n,s,e in [('adapter link, commands and polling','/* ---------------- settings','/* ---------------- derived values'),('readings math','function derive(){','/* ---------------- units'),('trouble codes','const DTC={','function applyLook'),('connection sheet','function openConn(){','function scrollLoop')]:
    x,y=part(a,s,e),part(b,s,e)
    y=y.replace('cfg.cleanLayouts','cfg.layouts').replace('layouts:{},cleanLayouts:{},','layouts:{},').replace("showTab('home')","showTab('energy')")
    ok=x==y;bad|=not ok;print('same' if ok else 'DIFFERENT',len(x),n)
sys.exit(bad)
