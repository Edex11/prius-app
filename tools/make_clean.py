#!/usr/bin/env python3
"""Make the clean version of the app from ios/Web/index.html.

The connection, polling, sync, trips and codes are the same code as the original page: this script only
changes the look (clean/clean.css), adds the Home / More pages, and takes out the 3D car, the map and the
online account (login and sync). Trips, fill-ups and settings are kept on the device.
Every change to the original text is listed below and must match exactly once, or the build stops.
usage: python3 tools/make_clean.py [out file]   (default: dist/clean/index.html)
"""
import base64, os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..'); C = os.path.join(root, 'clean')
rd = lambda p: open(p, encoding='utf-8').read()
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'dist', 'clean', 'index.html')
h = rd(os.path.join(root, 'ios', 'Web', 'index.html'))

def sub(a, b, n=1):
    global h
    assert h.count(a) == n, f'expected {n}x, found {h.count(a)}x: {a[:90]}'
    h = h.replace(a, b)
def cut(start, end, repl=''):   # from start up to (not including) end
    global h
    assert h.count(start) == 1, f'{h.count(start)}x: {start[:90]}'
    i = h.index(start); j = h.index(end, i); h = h[:i] + repl + h[j:]

# --- the 3D car: engine, loader, model and the code that draws it
for mark in ('Copyright 2010-2023 Three.js Authors', 'window.GLTFLoader = GLTFLoader;', 'Leaflet 1.9.4, a JS library for interactive maps', 'MapLibre GL JS'):
    f = [m for m in re.finditer(r'<script>([\s\S]*?)</script>\n?', h) if mark in m.group(1)]
    assert len(f) == 1; h = h[:f[0].start()] + h[f[0].end():]
h, n = re.subn(r'<script type="application/octet-stream" id="priusGlb">[\s\S]*?</script>\n?', '', h); assert n == 1
h, n = re.subn(r'<!-- 3D model: .*?-->\n?', '', h); assert n == 1
cut('function makeCar3d(){', "MET.car3d={l:'Prius'", 'function makeCar3d(){return null}\n')
sub("MET.car3d={l:'Prius',styles:['car3d'],def:2};STY.car3d='3D model';MAKERS.car3d=mkCar3d;", '')
sub("const ensure3d=()=>ensureLib('three').then(ok=>ok&&ensureLib('gltf'));", 'const ensure3d=()=>Promise.resolve(false);')
sub("eco:{n:'Eco',w:[['car3d','car3d',2],", "eco:{n:'Eco',w:[")
sub("drive:{n:'Drive',w:[['map','map',2],", "drive:{n:'Drive',w:[")
sub("return L.filter(w=>MET[w.m]&&", "return L.filter(w=>w.m!=='map'&&MET[w.m]&&")
h = h.replace('cfg.layouts', 'cfg.cleanLayouts'); sub('layouts:{},', 'layouts:{},cleanLayouts:{},')   # own card layouts: the original app's stay untouched
sub('3D model: “Toyota Prius 2012”', 'Prius picture made from “Toyota Prius 2012”')
sub('LCD digits: DSEG font by keshikan, SIL Open Font License.', 'Barlow font by Jeremy Tribby, SIL Open Font License.')

# --- the map: libraries (above), drawing code, card and settings
cut('function makeNav(){', '/* destination search sheet */', 'function makeNav(){return null}\n\n')
sub("MET.map={l:'Map & navigation',styles:['map'],def:2};STY.map='Map';MAKERS.map=mkMap;", '')
sub('<button data-to="setMapV">Map &amp; voice</button>', ''); sub('<div class="card" id="setMapV">', '<div class="card" id="setMapV" hidden>')
i = h.index('Maps © OpenStreetMap'); j = h.index('Barlow font by Jeremy Tribby', i); h = h[:i] + h[j:]

# --- login and sync: never started, nothing is sent; the saved login of the original app is left alone, not read
sub("let AU=(()=>{try{return JSON.parse(localStorage.getItem(AUK)||'null')}catch(e){return null}})();", "let AU=null;")
sub("function sySave(){try{localStorage.setItem(SYK,JSON.stringify(SY))}catch(e){}}sySave();", "function sySave(){}SY.active=false;")
sub('<button data-to="syncCard">Sync</button>', ''); sub('<div class="card" id="syncCard">', '<div class="card" id="syncCard" hidden>')
sub('Your trips, fill-ups and settings stay on your own devices. Sync only goes to your own private database link, which nobody else knows.', 'Your trips, fill-ups and settings stay on this device. Use Backup now and then to keep a copy.')

# --- no parking spot, no GPS tracking, no name
i = h.index('  <div class="card" id="parkCard" hidden>'); j = h.index('  <div class="card">', i); h = h[:i] + h[j:]
h, n = re.subn(r"const pk=t\.park&&t\.park\.lat!=null\?`[^`]*`:'';", "const pk='';", h); assert n == 1
sub("function geoStart(user){if(", "function geoStart(user){return;if(")
# --- no weather, altitude or GPS: the phone's location is never asked for and nothing is fetched from the internet
sub("async function wxUpdate(force){if(", "async function wxUpdate(force){return;if(")
sub("window.__wxReady=true;wxRender();setTimeout(()=>wxUpdate(),2500);setInterval(()=>wxUpdate(),60e3);", "")
sub("function locMayAsk(userAction){", "function locMayAsk(userAction){return false;")
h, n = re.subn(r'\n    <div class="chk"[^>]*><input type="checkbox" id="pWx">.*?</div>', '\n    <input type="checkbox" id="pWx" hidden>', h); assert n == 1
h, n = re.subn(r'\n    <div class="chk"[^>]*><input type="checkbox" id="pGeo">.*?</div>', '\n    <input type="checkbox" id="pGeo" hidden>', h); assert n == 1
i = h.index('<b>Made by</b>'); i = h.rindex('<div class="absec">', 0, i); j = h.index('</div></div>', i) + 12; h = h[:i] + h[j:]

# --- look: one light and one dark theme
sub("function effTheme(){", "function cleanLook(){try{return localStorage.getItem('priusClean.look')||'dark'}catch(e){return'dark'}}\nfunction effTheme(){const k=cleanLook();return k==='dark'||(k==='auto'&&isNight())?'dark':'light'}\nfunction oldTheme(){")
sub("const isIOS=()=>String(effTheme()).startsWith('ios'),isLight=()=>{const t=effTheme();return t==='day'||t==='ioslight'};", "const isIOS=()=>true,isLight=()=>effTheme()==='light';")
sub("if(cfg.autoNight&&document.documentElement.dataset.theme!==effTheme())", "if(document.documentElement.dataset.theme!==effTheme())")
sub("D.ac=cfg.accent;", "D.ac='';")
sub("if(cfg.accent==='custom'&&cfg.acHex)R.style", "if(false)R.style")
sub("D.wall=cfg.wall==='photo'&&!wimg?'aurora':(cfg.wall||'theme');", "D.wall='theme';")
sub("D.font=cfg.font||'system';D.cockpit=cfg.cockpit||'auto';D.touch=cfg.touch||'big';", "D.font='system';D.cockpit='off';D.touch='normal';")
sub("D.corner=cfg.corner||'round';D.space=cfg.space||'normal';", "D.corner='round';D.space='normal';")
h, n = re.subn(r"if\(mt\)mt\.content=[^\n]*", "if(mt)mt.content=isLight()?'#ffffff':'#000000';", h); assert n == 1
sub("const on=mq.matches&&cfg.cockpit!=='off';", "const on=false;")
sub("col=LD.find(r=>r[0]===k)[3];", "col=rgb('var('+(LDCOL[k]||'--elec')+')');el.style.setProperty('--c',col);")
sub('const ldHist={};', "const LDCOL={kw:'--elec',soc:'--regen',current:'--cyan',packV:'--violet',bTemp:'--hot',fan:'--cyan',delta:'--warn',speed:'--elec',rpm:'--fuel',maf:'--fuel',lph:'--fuel',econ:'--regen',coolant:'--hot',v12:'--warn',fuel:'--fuel',range:'--cyan'};\nconst ldHist={};")
sub("if(c.theme||!c.migAmber)document.documentElement.dataset.theme=c.migAmber?c.theme:'amber';",
    "var k=localStorage.getItem('priusClean.look')||'dark',n=new Date(),mm=n.getHours()*60+n.getMinutes();document.documentElement.dataset.theme=k==='dark'||(k==='auto'&&(mm>=1110||mm<360))?'dark':'light';")
sub('data-theme="midnight" data-ac="blue"', 'data-theme="dark" data-cockpit="off"')
sub('<div id="intro"><div class="in-box"><div class="in-wm" id="inWm">Hybrid <span>System</span></div><div class="in-line"></div></div></div>', '<div id="intro"><div class="in-box"><div class="in-wm" id="inWm">Prius Gen 3</div></div></div>')

# --- pages
sub('  <button id="btnConnect" class="pri">', '  <button id="hmAl" type="button"></button>\n  <button id="btnConnect" class="pri">')
h, n = re.subn(r'(<div class="brand" title="[^"]*">)', r'\1<i id="hdCar" role="img" aria-label="Prius"></i>', h); assert n == 1
# the name people see. The backup file keeps its old tag so old backups still open
sub('content="Hybrid">', 'content="Prius Gen 3">'); sub('<title>Hybrid System</title>', '<title>Prius Gen 3</title>')
sub('placeholder="Hybrid System"', 'placeholder="Prius Gen 3"'); sub('<b>Hybrid System</b>', '<b>Prius Gen 3</b>')
sub('open Hybrid System from your home screen', 'open Prius Gen 3 from your home screen')
sub('<span class="wm">', '<span id="hmName">Prius <i>Gen 3</i></span><span class="wm">')
sub('<div class="brand" title', '<button id="pgBack" class="ic" aria-label="Back" hidden><svg class="ico" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><img id="bdg" alt="" hidden><h1 id="pgT"></h1>\n  <div class="brand" title')
sub('<section id="tab-energy" class="tab on">', '@@HOME@@<section id="tab-energy" class="tab">')
i = h.index('  <div class="card" id="nobt">'); j = h.index('  <div class="modebar">', i); nobt = h[i:j]; h = h[:i] + h[j:]
bars = '  <div id="alertBar"></div>\n  <div id="mirrorBar"><span class="dot ok"></span><span id="mirrorTxt"></span></div>\n'; sub(bars, '')
sub('@@HOME@@', rd(C + '/home.html').replace('<div id="hmNotes"></div>', '<div id="hmNotes">\n' + nobt + bars + '</div>') + rd(C + '/hvmon.html'))
i = h.index('<nav id="tabs">'); j = h.index('</nav>', i) + 7; h = h[:i] + rd(C + '/nav.html') + h[j:]
sub("let cur='energy';", "let cur='home';")
sub("$('nobt').style.display='block';showTab('energy');", "$('nobt').style.display='block';showTab('home');", 2)
sub("if(running&&isDemo){showTab('energy');", "if(running&&isDemo){showTab('home');")
sub("closeNavSheet();showTab('energy');navOwnerDev", "closeNavSheet();showTab('map');navOwnerDev")
sub("if(k==='tires')card('tpms');", "if(k==='tires')showTab('home');")
sub("page('battery');else showTab('energy')}", "page('battery');else showTab('home')}")
sub("(s.speed||0)>15&&$('driveView').hidden&&", "(s.speed||0)>15&&!document.body.classList.contains('driving')&&")
sub('<button data-to="setLook">Look</button><button data-to="set3d">3D car</button>', '')
sub('<div class="card" id="setLook">', '<div class="card" id="setLook" hidden>'); sub('<div class="card" id="set3d">', '<div class="card" id="set3d" hidden>')
sub('<h3>Dashboard</h3>\n', '<h3>Screen</h3>\n    <label class="f" for="cLook">Light or dark</label>\n    <select id="cLook"><option value="dark">Always dark</option><option value="auto">Light by day, dark by night</option><option value="light">Always light</option></select>\n    <label class="f" for="cHome">Switch between the dial and the Prius</label>\n    <select id="cHome"><option value="0">Only when I tap</option><option value="5">By itself every 5 minutes</option><option value="10">By itself every 10 minutes</option></select>\n    <div class="chk"><input type="checkbox" id="cDim"><label for="cDim">Dim the screen at night</label></div>\n    <label class="f">Small dials</label>\n    <p class="muted">Press and hold a small dial to change it: gauge, bar or graph</p>\n')
sub('<button data-to="setDash">Dashboard</button>', '<button data-to="setDash">Screen</button>')
sub('>Customize dashboard</button><span class="muted">Or press and hold any card on the dashboard.</span>', '>Arrange my cards</button><span class="muted">Or press and hold a card on the My cards page.</span>')
sub('<label class="f">Head-unit buttons (this device)</label>', '<label class="f" hidden>Head-unit buttons (this device)</label>'); sub('<select id="pTouch">', '<select id="pTouch" hidden>')
sub('<div><label class="f">Wide-screen cockpit (this device)</label>', '<div hidden><label class="f">Wide-screen cockpit (this device)</label>')

# --- styles: the original styles go into a lower layer, so everything in clean.css wins over them
i = h.index('<style>') + 7; j = h.index('</style>', i); css = h[i:j]
k = css.index(':root{--bg:#07080b')   # the map libraries' styles come before this: not needed any more
css = '\n@layer original{\n' + re.sub(r'\s*!important', '', css[k:]) + '\n}\n'
for w in ('500', '600'):
    b = base64.b64encode(open(f'{C}/barlow-latin-{w}-normal.woff2', 'rb').read()).decode()
    css += f'@font-face{{font-family:Barlow;font-weight:{w};font-display:block;src:url(data:font/woff2;base64,{b}) format("woff2")}}\n'
car = base64.b64encode(open(f'{C}/prius-side.webp', 'rb').read()).decode()   # the picture the iPhone widgets use, for head units and iPads
front = base64.b64encode(open(f'{C}/prius-front.webp', 'rb').read()).decode()   # the header
topv = base64.b64encode(open(f'{C}/prius-top.webp', 'rb').read()).decode()   # seen from above, for the tire pressures
css += f'.hm-tg .tv{{background-image:url(data:image/webp;base64,{topv})}}\n'
css += f'#hdCar::after{{background-image:url(data:image/webp;base64,{front})}}\n'
css += f'.hm-car .im,.hm-car .wh{{background-image:url(data:image/webp;base64,{car})}}\n'
for k, cl in (('body', 'body'), ('engine', 'eng'), ('motor', 'mot'), ('battery', 'bat'), ('cable', 'cab')):   # the X-ray Prius on the HV Monitor, one layer per part
    b = base64.b64encode(open(f'{C}/hv-{k}.webp', 'rb').read()).decode()
    css += f'.hvx .ly.{cl}{{background-image:url(data:image/webp;base64,{b})}}\n'
for k, cl in (('wheel', 's'), ('wheel-blur', 'z')):   # its turning wheels
    css += f'.hvx-w .{cl}{{background-image:url(data:image/webp;base64,{base64.b64encode(open(f"{C}/hv-{k}.webp", "rb").read()).decode()})}}\n'
h = h[:i] + css + rd(C + '/clean.css') + h[j:]
j = h.rindex('</body>'); h = h[:j] + '<script>\n' + rd(C + '/clean.js') + '</script>\n' + h[j:]
assert 'Parked here' not in h.split('<script>')[0]
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
open(out, 'w', encoding='utf-8').write(h); print(out, len(h) // 1024, 'KB')
