Object.assign(TH,{"HV Monitor":"มอนิเตอร์ไฮบริด","HV":"HV","Block voltage (14)":"แรงดันแบตแต่ละก้อน (14)","Intake air":"อากาศเข้าแบต","Fan":"พัดลม","Engine coolant":"น้ำหล่อเย็นเครื่อง",
  "12 V battery":"แบตเตอรี่ 12 V","Weakest block":"ก้อนที่อ่อนที่สุด","Connect to read the 14 battery blocks.":"เชื่อมต่อเพื่ออ่านแบตเตอรี่ทั้ง 14 ก้อน",
  "Reading the 14 battery blocks…":"กำลังอ่านแบตเตอรี่ 14 ก้อน…","Normal 40–80%":"ปกติ 40–80%","Weakest":"อ่อนสุด","Coolant":"น้ำหล่อเย็น","Gen 3":"Gen 3","SOC":"SOC","Batt":"แบต","Inv.":"อินเวอร์เตอร์","MG1":"MG1","MG2":"MG2","READY":"พร้อม","Engine":"เครื่องยนต์","Motor / inverter":"มอเตอร์ / อินเวอร์เตอร์","HV battery":"แบตเตอรี่ไฮบริด","HV MONITOR":"มอนิเตอร์ไฮบริด","Gen3":"Gen3","PRIUS":"PRIUS"});
/* ---------------- Clean version: Home and More pages. Readings and connection come from the shared code above. ---------------- */
Object.assign(TH,{"Home":"หน้าหลัก","More":"เพิ่มเติม","Charging":"กำลังชาร์จ","Using":"กำลังใช้","Not connected":"ยังไม่ได้เชื่อมต่อ","Try the demo":"ลองเดโม",
  "Turn the car to READY first.":"เปิดรถให้ขึ้น READY ก่อน","Charge":"ชาร์จ","Power":"กำลัง","Wheels":"ล้อ","Gauge":"เกจ","Bar":"แถบ","Graph":"กราฟ","Press and hold a small dial to change it: gauge, bar or graph":"กดค้างที่เกจเล็กเพื่อเปลี่ยน: เกจ แถบ หรือกราฟ","Small dials":"เกจเล็ก","Economy now":"ประหยัดตอนนี้","Running on electricity":"วิ่งด้วยไฟฟ้า","Braking charges the battery":"เบรกกำลังชาร์จแบตเตอรี่",
  "Engine and battery together":"เครื่องยนต์และแบตเตอรี่ช่วยกัน","Engine drives and charges":"เครื่องยนต์ขับและชาร์จ","Running on the engine":"วิ่งด้วยเครื่องยนต์","Engine charges the battery":"เครื่องยนต์กำลังชาร์จแบตเตอรี่",
  "Engine idling":"เครื่องยนต์เดินเบา","Ready to drive":"พร้อมขับ","Battery charge":"ระดับแบตเตอรี่","Fuel range":"ระยะทางที่เหลือ","Trip average":"เฉลี่ยทริปนี้","Engine":"เครื่องยนต์","Coolant":"น้ำหล่อเย็น",
  "12 V battery":"แบตเตอรี่ 12 V","Tires":"ลมยาง","Off":"ดับ","Economy":"ประหยัด","Hard braking":"เบรกแรง","Road":"ถนน","Bumps":"หลุม / เนิน","Smooth":"เรียบ","A bit rough":"ขรุขระเล็กน้อย","Rough":"ขรุขระ","12 V":"12 V","G-force":"แรง G","G-force is on. Keep the phone fixed in its holder":"เปิดแรง G แล้ว วางโทรศัพท์ในที่ยึดให้แน่น","No motion sensor here: showing braking and speeding up only":"ไม่มีเซ็นเซอร์การเคลื่อนไหว: แสดงเฉพาะการเบรกและเร่ง","Motion sensor not allowed: showing braking and speeding up only":"ไม่ได้อนุญาตเซ็นเซอร์: แสดงเฉพาะการเบรกและเร่ง","Switch between the dial and the Prius":"สลับหน้าปัดกับ Prius","Only when I tap":"เฉพาะเมื่อแตะ","By itself every 5 minutes":"สลับเองทุก 5 นาที","By itself every 10 minutes":"สลับเองทุก 10 นาที","Demo":"เดโม","Coolant hot":"น้ำหล่อเย็นร้อน","12 V battery low":"แบตเตอรี่ 12 V อ่อน","Fuel low":"น้ำมันเหลือน้อย","Dim the screen at night":"หรี่หน้าจอตอนกลางคืน","Home":"หน้าหลัก","Fuel cost":"ค่าน้ำมัน","Fuel":"น้ำมัน","Trip summary":"สรุปทริป","Live readings":"ค่าสด","Check codes":"ตรวจรหัสปัญหา","My cards":"การ์ดของฉัน","Settings":"ตั้งค่า","Screen":"หน้าจอ",
  "Every sensor, with the last minute as a graph":"ทุกเซ็นเซอร์ พร้อมกราฟนาทีล่าสุด","Engine, hybrid system and brakes":"เครื่องยนต์ ระบบไฮบริด และเบรก","Gauges and graphs you arrange yourself":"เกจและกราฟที่จัดเองได้","Units, connection and backup":"หน่วย การเชื่อมต่อ และสำรองข้อมูล"});
const HM_MODE={EV:['Running on electricity','elec'],REGEN:['Braking charges the battery','regen'],'HYBRID ASSIST':['Engine and battery together','elec'],'ENGINE + CHARGE':['Engine drives and charges','regen'],
  ENGINE:['Running on the engine','fuel'],CHARGING:['Engine charges the battery','regen'],'ENGINE IDLE':['Engine idling','fuel'],READY:['Ready to drive','mut']};
const HM_PAGE={live:'Live readings',codes:'Check codes',energy:'My cards',set:'Settings',battery:'Battery',trip:'Trip',more:'More'};
function hmVal(id,num,unit){const e=$(id),k=num+'|'+(unit||'');if(e.__k===k)return;e.__k=k;e.textContent=num;if(unit){const u=document.createElement('small');u.textContent=unit;e.appendChild(u)}}
/* ---- the big gauge: an analog dial (metal rim, scale, real needle) with a digital centre ----
   270 degrees = speed, the 76 degrees at the bottom = battery power (left charging, right using) with its own small needle.
   The needles move on a spring, sweep once on connect, and a light runs along the lit arc while driving (not in Lite / battery saver). */
const HR={sw:0,raf:0,at:0,ph:0,n:{v:{x:0,s:0,t:0},p:{x:0,s:0,t:0},a:{x:0,s:0,t:0}},key:'',face:null};
const mix=(a,b,f)=>{const n=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=n(a),y=n(b);return'rgb('+x.map((v,i)=>Math.round(v+(y[i]-v)*f)).join()+')'};
const ramp=(c,f)=>{f=Math.max(0,Math.min(1,f));const n=c.length-1,k=Math.min(n-1,Math.floor(f*n));return mix(c[k],c[k+1],f*n-k)};
const rad=d=>d*Math.PI/180,DA=135,DS=270,PM=90,PS=36,dMax=()=>US()?120:180;
function dialFace(W,S,r){          // everything that doesn't move, drawn once
  const lt=isLight(),c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');g.scale(r,r);const C=W/2,disc=(R,f)=>{g.fillStyle=f;g.beginPath();g.arc(C,C,R,0,7);g.fill()};
  const ring=(R,lw,s)=>{g.strokeStyle=s;g.lineWidth=lw;g.beginPath();g.arc(C,C,R,0,7);g.stroke()};
  // brushed metal rim
  let m;if(g.createConicGradient){m=g.createConicGradient(rad(-120),C,C);(lt?['#f8fafb','#9aa7ae','#e6ecef','#87959d','#f3f6f7','#a3b0b6','#dfe6e9','#8d9aa1','#f8fafb']:['#dfe7eb','#39454c','#8a989f','#1d262b','#6f7d85','#232d33','#9ba9b0','#2b363c','#dfe7eb']).forEach((k,i,a)=>m.addColorStop(i/(a.length-1),k))}
  else{m=g.createLinearGradient(0,0,W,W);m.addColorStop(0,lt?'#f8fafb':'#dfe7eb');m.addColorStop(.5,lt?'#8d9aa1':'#2b363c');m.addColorStop(1,lt?'#dfe6e9':'#8a989f')}
  disc(C*.985,m);disc(C*.952,lt?'#c6d0d5':'#020405');
  const f=g.createRadialGradient(C,C*.82,W*.05,C,C,C*.95);(lt?[[0,'#ffffff'],[.75,'#eef3f5'],[1,'#d5dee2']]:[[0,'#1a252c'],[.7,'#0b1216'],[1,'#040709']]).forEach(([o,k])=>f.addColorStop(o,k));disc(C*.94,f);
  // scale
  const tx=rgb('var(--tx)'),mu=rgb('var(--mut)'),hot=rgb('var(--bad)'),max=dMax();g.lineCap='butt';
  for(let v=0;v<=max;v+=2){const maj=v%20===0,mid=v%10===0;const a=rad(DA+DS*v/max),x=Math.cos(a),y=Math.sin(a),r0=W*.424,r1=r0-W*(maj?.044:mid?.03:.014);
    g.globalAlpha=maj?1:mid?.8:.45;g.strokeStyle=v>=max*.78&&(maj||mid)?hot:maj?tx:mu;g.lineWidth=W*(maj?.0095:mid?.005:.0028);g.beginPath();g.moveTo(C+x*r0,C+y*r0);g.lineTo(C+x*r1,C+y*r1);g.stroke();
    if(maj){g.globalAlpha=1;g.fillStyle=tx;g.font='600 '+W*.05+'px Barlow,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(v,C+x*W*.336,C+y*W*.336+W*.003)}}
  // power scale at the bottom: 30 kW each way
  for(let k=-30;k<=30;k+=5){const a=rad(PM-PS*k/30),x=Math.cos(a),y=Math.sin(a),maj=k%15===0,r0=W*.424,r1=r0-W*(maj?.03:.016);g.globalAlpha=maj?1:.6;g.strokeStyle=k===0?tx:rgb(k<0?'var(--regen)':'var(--elec)');g.lineWidth=W*(maj?.007:.004);
    g.beginPath();g.moveTo(C+x*r0,C+y*r0);g.lineTo(C+x*r1,C+y*r1);g.stroke()}
  // tracks for the lit arcs
  g.globalAlpha=1;g.strokeStyle=rgb('var(--seg)');g.lineWidth=W*.012;g.beginPath();g.arc(C,C,W*.443,rad(DA),rad(DA+DS));g.stroke();g.beginPath();g.arc(C,C,W*.443,rad(PM-PS),rad(PM+PS));g.stroke();
  return c}
function dialHub(g,W){const C=W/2,lt=isLight(),R=W*.262,ring=(r,lw,st)=>{g.strokeStyle=st;g.lineWidth=lw;g.beginPath();g.arc(C,C,r,0,7);g.stroke()},cone=(a,L)=>{if(!g.createConicGradient)return L[1];const m=g.createConicGradient(rad(a),C,C);L.forEach((k,i)=>m.addColorStop(i/(L.length-1),k));return m};
  g.save();g.shadowColor=lt?'rgba(30,50,60,.35)':'rgba(0,0,0,.9)';g.shadowBlur=W*.05;g.shadowOffsetY=W*.012;g.fillStyle=lt?'#fff':'#0a1115';g.beginPath();g.arc(C,C,R,0,7);g.fill();g.restore();
  // spun metal face, darker behind the number
  g.fillStyle=cone(-100,lt?['#ffffff','#dfe7eb','#f8fafb','#d3dde2','#ffffff','#dbe4e8','#f6f9fa','#d5dfe3','#ffffff']:['#3b4a52','#182127','#2f3c43','#141c21','#38464e','#19232a','#303d44','#131b20','#3b4a52']);g.beginPath();g.arc(C,C,R*.93,0,7);g.fill();
  const f=g.createRadialGradient(C,C,R*.1,C,C,R*.93);f.addColorStop(0,lt?'rgba(255,255,255,.95)':'rgba(6,11,14,.9)');f.addColorStop(.6,lt?'rgba(255,255,255,.6)':'rgba(6,11,14,.62)');f.addColorStop(1,lt?'rgba(255,255,255,0)':'rgba(6,11,14,.08)');g.fillStyle=f;g.beginPath();g.arc(C,C,R*.93,0,7);g.fill();
  for(let r=.3;r<.92;r+=.085)ring(R*r,W*.0012,lt?'rgba(40,60,70,.07)':'rgba(210,228,236,.06)');
  // border: bright metal with a groove, and the light inside it
  ring(R*.965,W*.0215,cone(-120,lt?['#ffffff','#94a3ab','#eef3f5','#8898a0','#ffffff','#a3b0b6','#e9eff1','#8c9ba3','#ffffff']:['#eef4f6','#4b5960','#a9b7be','#2a353b','#8d9ba2','#303c43','#bccad0','#3c484f','#eef4f6']));
  ring(R*1.008,W*.003,lt?'rgba(40,60,70,.35)':'#05090b');ring(R*.922,W*.003,lt?'rgba(40,60,70,.3)':'#05090b');
  if(HR.was&&HR.mc){const c=rgb('var('+HR.mc+')');if(!liteOn()){g.globalAlpha=.1;ring(R*.86,W*.036,c);g.globalAlpha=.16;ring(R*.882,W*.02,c)}g.globalAlpha=.95;ring(R*.9,W*.0072,c);g.globalAlpha=1}}
function ringDraw(now){HR.raf=0;const c=$('hmRing'),W=c.clientWidth;if(!W||cur!=='home')return;now=now||performance.now();const lite=liteOn(),live=HR.was,V=HR.n.v,P=HR.n.p;
  const run=live&&!lite&&(s.speed||0)>1;let dt=Math.min(.05,(now-HR.at)/1000||.016),more=false;
  let sweep=null;if(HR.sw&&!lite){const q=(now-HR.sw)/1900;if(q<1){sweep=(1-Math.cos(2*Math.PI*q))/2;more=true}else HR.sw=0}
  for(const o of[V,P,HR.n.a]){const t=sweep==null?o.t:o!==P?sweep:Math.sin((now-HR.sw)/1900*2*Math.PI)*.95;
    if(lite){o.x=t;o.s=0}else if(sweep!=null){o.x=t;o.s=0}else{for(let k=0;k<2;k++){o.s+=((t-o.x)*70-o.s*12.5)*dt/2;o.x+=o.s*dt/2}if(Math.abs(t-o.x)>.0008||Math.abs(o.s)>.002)more=true;else{o.x=t;o.s=0}}}
  // when only the running light moves, 30 pictures a second are enough
  if(!more&&run&&now-HR.at<30){HR.raf=requestAnimationFrame(ringDraw);return}
  HR.at=now;if(run)HR.ph=(HR.ph+dt*(.25+Math.min(1,V.x)*.7))%1.35;
  const r=Math.min(2,devicePixelRatio||1),S=Math.round(W*r),key=[S,isLight(),US(),document.fonts?document.fonts.status:''].join();
  if(c.width!==S)c.width=c.height=S;if(HR.key!==key){HR.face=dialFace(W,S,r);HR.key=key}
  const g=c.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,S,S);g.globalAlpha=live?1:.6;g.drawImage(HR.face,0,0);g.globalAlpha=1;g.setTransform(r,0,0,r,0,0);const C=W/2,R=W*.443;
  if(live){
    // lit arc behind the needle: cyan, blue, violet, pink
    const cols=isLight()?['#5b6f79','#1d2f38','#1d2f38','#1d2f38']:['#7f949e','#dfe9ed','#ffffff','#ffffff'],x=Math.max(0,Math.min(1,V.x)),seg=(a0,a1,col,lw,al)=>{g.globalAlpha=al;g.strokeStyle=col;g.lineWidth=lw;g.beginPath();g.arc(C,C,R,rad(a0),rad(a1));g.stroke()};g.lineCap='butt';
    const n=Math.ceil(x*70);if(!lite)for(const[m,al]of[[.066,.03],[.055,.035],[.044,.045],[.034,.06],[.024,.09]])for(let i=0;i<n;i++)seg(DA+DS*x*i/n,DA+DS*x*(i+1)/n,ramp(cols,x*(i+.5)/n),W*m,al);
    for(let i=0;i<n;i++)seg(DA+DS*x*i/n,DA+DS*x*(i+1)/n+(i<n-1?.4:0),ramp(cols,x*(i+.5)/n),W*.013,1);
    if(run&&x>.03&&HR.ph<1.15)for(let i=0;i<10;i++){const q=(HR.ph-i*.012)*x;if(q>0&&q<x)seg(DA+DS*q-1.6,DA+DS*q+1.6,isLight()?'#ffffff':'#ffffff',W*.013,.75*(1-i/10))}
    // power arc
    const p=Math.max(-1,Math.min(1,P.x)),pc=rgb(p<0?'var(--regen)':'var(--elec)'),a1=PM-PS*p;if(Math.abs(p)>.005){const lo=Math.min(PM,a1),hi=Math.max(PM,a1);if(!lite)for(const[m,al]of[[.05,.05],[.036,.08],[.024,.12]])seg(lo,hi,pc,W*m,al);seg(lo,hi,pc,W*.013,1)}
    // small power needle
    const pa=rad(a1);g.save();g.translate(C,C);g.rotate(pa);g.globalAlpha=1;g.fillStyle=pc;g.beginPath();g.moveTo(W*.434,0);g.lineTo(W*.402,-W*.0095);g.lineTo(W*.402,W*.0095);g.fill();g.restore();
    // main needle: shadow, soft light, body, bright spine
    const a=rad(DA+DS*Math.max(-.015,Math.min(1.02,V.x))),nd=(w0,w1,l0,l1)=>{g.beginPath();g.moveTo(l0,-w0);g.lineTo(l1,-w1);g.lineTo(l1,w1);g.lineTo(l0,w0);g.closePath()};
    g.save();g.translate(C+W*.006,C+W*.012);g.rotate(a);g.globalAlpha=isLight()?.18:.55;g.fillStyle='#000';nd(W*.013,W*.004,W*.2,W*.428);g.fill();g.restore();
    g.save();g.translate(C,C);g.rotate(a);g.globalAlpha=1;if(!lite){g.shadowColor='rgba(255,138,31,.8)';g.shadowBlur=W*.045*r}
    const ng=g.createLinearGradient(0,-W*.012,0,W*.012);ng.addColorStop(0,'#ffc07a');ng.addColorStop(.5,'#ff8a1f');ng.addColorStop(1,'#b45306');g.fillStyle=ng;nd(W*.0125,W*.0035,W*.2,W*.43);g.fill();g.shadowBlur=0;
    g.fillStyle='rgba(255,255,255,.85)';nd(W*.0018,W*.0012,W*.27,W*.424);g.fill();g.restore()}
  {const n=54,A=Math.max(-1,Math.min(1,HR.n.a.x)),r=W*.2895,cs=[rgb('var(--cyan)'),rgb('var(--elec)'),rgb('var(--warn)'),rgb('var(--fuel)'),rgb('var(--bad)')],gn=rgb('var(--regen)'),off=isLight()?'rgba(30,60,75,.16)':'rgba(150,185,200,.17)';g.lineCap='butt';
    for(let i=0;i<n;i++){const f=(i+.5)/n,on=live&&Math.abs(A)*n>i+.3,c=on?(A<0?gn:ramp(cs,f)):off,big=i%9===0,a0=rad(DA+DS*(i+.2)/n),a1=rad(DA+DS*(i+.8)/n);g.globalAlpha=1;
      if(on&&!lite){g.globalAlpha=.16;g.strokeStyle=c;g.lineWidth=W*.036;g.beginPath();g.arc(C,C,r,a0,a1);g.stroke();g.globalAlpha=1}
      g.strokeStyle=c;g.lineWidth=W*(on?.021:big?.019:.013);g.beginPath();g.arc(C,C,r,a0,a1);g.stroke()}}
  dialHub(g,W);
  if(more||run)HR.raf=requestAnimationFrame(ringDraw)}
function ringGo(){if(!HR.raf)HR.raf=requestAnimationFrame(ringDraw)}
new ResizeObserver(ringGo).observe($('hmRing'));
/* the six small metal dials: each shows its reading as a gauge, a ring of bars or a graph. Press and hold one to change it (kept on this device) */
const HT={soc:{c:'--regen',min:6,k:'bar',f:()=>s.soc==null?null:s.soc/100,low:.4},
  range:{c:'--cyan',min:40,k:'water',water:1,f:()=>{const f=fuelNow();return f==null?null:f/45},low:.14,ends:['E','F']},
  econ:{c:'--lime',min:10,k:'graph',f:d=>d.kmpl==null?null:d.kmpl===Infinity?1:d.kmpl/40},
  rpm:{c:'--fuel',min:1500,k:'gauge',f:()=>s.rpm==null?null:s.rpm/5000,hi:.84},
  coolant:{c:'--hot',min:20,k:'bar',f:()=>s.coolant==null?null:(s.coolant-30)/90,hi:.84,heat:1},
  v12:{c:'--warn',min:1.5,k:'graph',f:()=>s.v12==null?null:(s.v12-11)/4,low:.2},
  g:{c:'--needle',min:1,k:'g',own:['g'],f:()=>Math.min(1,Math.hypot(GF.x,GF.y)/.6)},
  pw:{c:'--elec',min:1,k:'ecg',own:['ecg','gauge','bar'],f:()=>Math.abs(HR.n.a.t)}};
const HTK='priusClean.tiles';let htPick={};try{htPick=JSON.parse(localStorage.getItem(HTK)||'{}')||{}}catch(e){}
const htKinds=k=>HT[k].own||(HT[k].water?['water','gauge','bar','graph']:['gauge','bar','graph']),htKind=k=>htKinds(k).includes(htPick[k])?htPick[k]:HT[k].k;
try{if(!localStorage.getItem('priusClean.water')){localStorage.setItem('priusClean.water','1');delete htPick.range;localStorage.setItem(HTK,JSON.stringify(htPick))}}catch(e){}   // the fuel dial starts as the water one
const htX={};let htRaf=0,htAt=0;
const miniFaces={},carHome=()=>document.body.classList.contains('hcar');
function miniFace(S){   // a small metal dial, drawn once per size: rim like the big one, dark face
  const lt=isLight(),key=S+'|'+lt+carHome();if(miniFaces[key])return miniFaces[key];const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),C=S/2,disc=(R,f)=>{g.fillStyle=f;g.beginPath();g.arc(C,C,R,0,7);g.fill()};
  if(carHome()){disc(C*.97,lt?'#dbe4e8':'#1b272e');disc(C*.945,lt?'#f7fafb':'#0a1216');return miniFaces[key]=c}   // flat, with one thin line
  let m;const L=lt?['#f8fafb','#9aa7ae','#e6ecef','#87959d','#f3f6f7','#a3b0b6','#dfe6e9','#8d9aa1','#f8fafb']:['#dfe7eb','#39454c','#8a989f','#1d262b','#6f7d85','#232d33','#9ba9b0','#2b363c','#dfe7eb'];
  if(g.createConicGradient){m=g.createConicGradient(rad(-120),C,C);L.forEach((k,i)=>m.addColorStop(i/8,k))}else{m=g.createLinearGradient(0,0,S,S);m.addColorStop(0,L[0]);m.addColorStop(.5,L[7]);m.addColorStop(1,L[2])}
  disc(C*.985,m);disc(C*.915,lt?'#c6d0d5':'#020405');const f=g.createRadialGradient(C,C*.7,S*.04,C,C,C*.9);f.addColorStop(0,lt?'#ffffff':'#1a252c');f.addColorStop(.7,lt?'#eef3f5':'#0b1216');f.addColorStop(1,lt?'#d5dee2':'#05090b');disc(C*.895,f);
  return miniFaces[key]=c}
function tileDraw(c,moving){const k=c.dataset.k,o=HT[k],kind=htKind(k),W=c.clientWidth;if(!W||(moving&&kind==='graph'))return;
  const r=Math.min(3,devicePixelRatio||1),S=Math.round(W*r);if(c.width!==S||c.height!==S)c.width=c.height=S;
  const g=c.getContext('2d'),lite=liteOn(),C=W/2,R=W*.385,LW=W*.055;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,S,S);g.globalAlpha=1;g.drawImage(miniFace(S),0,0);g.setTransform(r,0,0,r,0,0);
  const col=rgb('var('+o.c+')'),off=rgb('var(--seg)'),bad=rgb('var(--bad)'),X=htX[k],x=X&&X.t!=null?Math.max(0,Math.min(1,X.x)):null,warn=x!=null&&k!=='soc'&&((o.low!=null&&x<o.low)||(o.hi!=null&&x>o.hi)),now=warn?bad:col;
  const a=f=>rad(135+270*f),arc=(f0,f1,cl,lw,al)=>{g.globalAlpha=al;g.strokeStyle=cl;g.lineWidth=lw;g.beginPath();g.arc(C,C,R,a(f0),a(f1));g.stroke()};g.lineCap='butt';
  if(kind==='water'){const r0=W*.445;g.save();g.beginPath();g.arc(C,C,r0,0,7);g.clip();
    if(x!=null){const t=WT.t,A=W*(.01+.016*WT.e),y0=C+r0-2*r0*x,tilt=Math.tan(WT.a),wv=(px,q,sp,ph)=>y0+(px-C)*tilt+A*Math.sin(px/W*q+t*sp+ph)+A*.5*Math.sin(px/W*q*2.3-t*sp*1.4+ph);
      const fill=(q,sp,ph,a0,a1,dy)=>{const gr=g.createLinearGradient(0,y0-A,0,W);gr.addColorStop(0,alpha(now,a0));gr.addColorStop(1,alpha(now,a1));g.fillStyle=gr;g.beginPath();g.moveTo(0,W);for(let px=0;px<=W;px+=3)g.lineTo(px,wv(px,q,sp,ph)+dy);g.lineTo(W,W);g.closePath();g.fill()};
      fill(7,-1.7,1.3,.3,.14,-A*.7);fill(8,2.2,0,.62,.24,0);
      g.strokeStyle=alpha(now,.95);g.lineWidth=W*.016;g.beginPath();for(let px=0;px<=W;px+=3)g[px?'lineTo':'moveTo'](px,wv(px,8,2.2,0));g.stroke();
      }
    const gl=g.createLinearGradient(0,0,0,C);gl.addColorStop(0,'rgba(255,255,255,.16)');gl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gl;g.beginPath();g.ellipse(C,C*.52,W*.33,W*.2,0,0,7);g.fill();g.restore()}
  else if(kind==='ecg'){                                   // power like a heart monitor: up with the accelerator, down (green) while braking charges the battery
    const x0=W*.1,x1=W*.9,y0=W*.75,amp=W*.15,n=EC.b.length,ln='rgba(140,170,185,'+(isLight()?.35:.2)+')';g.save();g.beginPath();g.arc(C,C,W*.435,0,7);g.clip();g.strokeStyle=ln;g.lineWidth=W*.008;
    for(let i=1;i<6;i++){g.beginPath();g.moveTo(x0+(x1-x0)*i/6,W*.52);g.lineTo(x0+(x1-x0)*i/6,W*.88);g.stroke()}g.beginPath();g.moveTo(0,y0);g.lineTo(W,y0);g.stroke();
    if(n>1){const st=(x1-x0)/(EC.n-1),PX=i=>x1-(n-1-i)*st,PY=v=>y0-v*(v>0?amp:amp*.75),up=rgb('var(--tx)'),dn=rgb('var(--regen)');g.lineJoin='round';g.lineCap='round';
      for(let i=1;i<n;i++){const v=EC.b[i],p=EC.b[i-1];g.globalAlpha=.25+.75*i/n;g.strokeStyle=v<-.01||p<-.01?dn:up;g.lineWidth=W*.022;g.beginPath();g.moveTo(PX(i-1),PY(p));g.lineTo(PX(i),PY(v));g.stroke()}
      const v=EC.b[n-1],c=v<-.01?dn:rgb('var(--needle)');g.globalAlpha=.28;g.fillStyle=c;g.beginPath();g.arc(x1,PY(v),W*.05,0,7);g.fill();g.globalAlpha=1;g.beginPath();g.arc(x1,PY(v),W*.024,0,7);g.fill()}g.restore()}
  else if(kind==='g'){                                     // which way you are pushed: up = braking, down = speeding up, left / right = bends. Full scale 0.6 g
    const cy=C*.93,Rg=W*.31,ln='rgba(150,180,195,'+(isLight()?.6:.42)+')';g.strokeStyle=ln;g.lineWidth=W*.011;for(const q of[.5,1]){g.globalAlpha=q===1?.9:.5;g.beginPath();g.arc(C,cy,Rg*q,0,7);g.stroke()}
    g.globalAlpha=.5;g.beginPath();g.moveTo(C-Rg,cy);g.lineTo(C+Rg,cy);g.moveTo(C,cy-Rg);g.lineTo(C,cy+Rg);g.stroke();
    if(X&&HR.was){const k=Math.max(1,Math.hypot(GF.x,GF.y)/.6),P=(x,y,z)=>[C+x/.6/z*Rg,cy+y/.6/z*Rg],nd=rgb('var(--needle)');GF.tr.forEach(([x,y],i)=>{const[a1,b1]=P(x,y,Math.max(1,Math.hypot(x,y)/.6));g.globalAlpha=.32*(i+1)/GF.tr.length;g.fillStyle=nd;g.beginPath();g.arc(a1,b1,W*.03,0,7);g.fill()});
      const[bx,by]=P(GF.x,GF.y,k);g.globalAlpha=.25;g.fillStyle=nd;g.beginPath();g.arc(bx,by,W*.085,0,7);g.fill();g.globalAlpha=1;g.beginPath();g.arc(bx,by,W*.048,0,7);g.fill();g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.arc(bx-W*.013,by-W*.015,W*.013,0,7);g.fill()}}
  else if(kind==='gauge'){arc(0,1,off,LW,1);if(o.hi)arc(o.hi,1,bad,LW,.7);if(o.low&&k!=='soc')arc(0,o.low,bad,LW,.7);
    for(let i=0;i<=8;i++){const q=a(i/8),l=i%4?.035:.06;g.globalAlpha=i%4?.5:.85;g.strokeStyle=rgb('var(--mut)');g.lineWidth=W*(i%4?.011:.017);g.beginPath();g.moveTo(C+Math.cos(q)*W*.345,C+Math.sin(q)*W*.345);g.lineTo(C+Math.cos(q)*W*(.345-l),C+Math.sin(q)*W*(.345-l));g.stroke()}
    if(x!=null){arc(0,x,now,LW,1);
      g.save();g.translate(C,C);g.rotate(a(x));g.globalAlpha=1;g.fillStyle=rgb('var(--tx)');g.beginPath();g.moveTo(W*.42,0);g.lineTo(W*.3,-W*.028);g.lineTo(W*.3,W*.028);g.fill();g.restore()}}
  else if(kind==='bar'){const n=18,heat=[rgb('var(--elec)'),rgb('var(--regen)'),rgb('var(--regen)'),rgb('var(--warn)'),bad];
    for(let i=0;i<n;i++){const f=(i+.5)/n,on=x!=null&&x*n>i+.15,cl=o.heat?ramp(heat,f):mix(off,now,.45+.55*f);arc((i+.12)/n,(i+.88)/n,on?cl:off,LW*1.5,1)}}
  else{g.globalAlpha=1;g.strokeStyle=alpha(col,.35);g.lineWidth=W*.012;g.beginPath();g.arc(C,C,W*.435,0,7);g.stroke();
    const h=ldHist[k]||[],v=h.filter(q=>q!=null);if(v.length>1){g.save();g.beginPath();g.arc(C,C,W*.43,0,7);g.clip();
      let lo=Math.min(...v),hi=Math.max(...v);const need=o.min-(hi-lo);if(need>0){lo-=need/2;hi+=need/2}
      const x0=W*.09,x1=W*.91,T0=W*.64,B=W*.8,f0=h.findIndex(q=>q!=null),st=(x1-x0)/Math.max(1,h.length-1-f0),gr=g.createLinearGradient(0,T0,0,W*.93);gr.addColorStop(0,alpha(col,.5));gr.addColorStop(1,alpha(col,.06));
      let run=[];const flush=()=>{if(run.length>1){g.beginPath();run.forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));g.strokeStyle=col;g.lineWidth=W*.022;g.lineJoin='round';g.stroke();g.lineTo(run[run.length-1][0],W);g.lineTo(run[0][0],W);g.closePath();g.fillStyle=gr;g.fill()}run=[]};
      h.forEach((q,i)=>{if(q==null)flush();else run.push([x0+(i-f0)*st,B-(q-lo)/(hi-lo)*(B-T0)])});flush();g.restore()}}
  g.globalAlpha=1}
/* the fuel in the dial: always moving a little, more with speed, and it leans when the car speeds up or brakes */
const WT={t:0,a:0,s:0,e:0,at:0,raf:0,v:null,va:0,f:0};
/* the last seconds of power, for the heart-monitor dial */
const EC={b:[],n:110,x:0,at:0,rd:matchMedia('(prefers-reduced-motion:reduce)')};
/* G-force from the phone's own motion sensor. The phone may sit upright or sideways in its holder: gravity tells which way is up, and forward is away from the screen.
   Without the sensor (head unit, or not allowed yet) only braking and speeding up are shown, worked out from the car's speed */
const GF={x:0,y:0,tr:[],ok:0,up:null,sx:0,sy:0,v:null,va:0,cy:0,asked:false};
function gMotion(e){const i=e.accelerationIncludingGravity,a=e.acceleration;if(!i||i.x==null)return;const has=a&&a.x!=null,g=has?[i.x-a.x,i.y-a.y,i.z-a.z]:[i.x,i.y,i.z];
  GF.up=GF.up?GF.up.map((v,k)=>v+(g[k]-v)*(has?.12:.02)):g;const L=Math.hypot(...GF.up);if(L<4)return;let u=GF.up.map(v=>v/L);
  const an=((screen.orientation&&screen.orientation.angle!=null?screen.orientation.angle:window.orientation||0)+360)%360,su=an===90?[1,0,0]:an===180?[0,-1,0]:an===270?[-1,0,0]:[0,1,0],dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
  const tilt=dot(u,su);if(Math.abs(tilt)>.2?tilt<0:/iPhone|iPad|Mac/.test(navigator.userAgent)===(u[2]>0))u=u.map(v=>-v);    // iPhones and Android phones report opposite signs
  const flat=Math.abs(u[2])>.9,b=flat?su:[0,0,-1],k=dot(b,u);let f=b.map((v,j)=>v-k*u[j]);const n=Math.hypot(...f);if(n<.2)return;f=f.map(v=>v/n);const r=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];
  const m=has?[a.x,a.y,a.z]:[i.x-GF.up[0],i.y-GF.up[1],i.z-GF.up[2]],si=has?1:(tilt<0?-1:1);GF.sx+=(dot(m,r)*si/9.81-GF.sx)*.14;GF.sy+=(dot(m,f)*si/9.81-GF.sy)*.14;GF.ok=performance.now();
  if(running&&!isDemo&&!mirror)roadStep(dot(m,u)/9.81,Math.hypot(dot(m,r),dot(m,f))/9.81,dot(m,f)*si/9.81,u,GF.ok)}
/* hard braking and speeding up, and how rough the road is. The car's own speed must agree before a hard stop counts, and nothing counts while the phone is being picked up or turned */
const RD={vh:[],b0:0,a0:0,last:-9e9,bump:-9e9,hold:0,ref:null,cb:-9e9,ca:-9e9,t:0};
function roadStep(z,h,fw,u,now){const dt=Math.min(.1,(now-RD.t)/1000);RD.t=now;const v=s.speed;RD.ref=RD.ref?RD.ref.map((q,k)=>q+(u[k]-q)*.01):u;
  if(h>1.2||RD.ref[0]*u[0]+RD.ref[1]*u[1]+RD.ref[2]*u[2]<.97)RD.hold=now+3000;
  if(v!=null&&(!RD.vh.length||now-RD.vh[RD.vh.length-1][0]>250)){RD.vh.push([now,v]);while(RD.vh.length&&now-RD.vh[0][0]>2600)RD.vh.shift()}
  if(now<RD.hold||v==null){RD.b0=RD.a0=0;return}
  const dv=RD.vh.length?v-RD.vh[0][1]:0;RD.b0=GF.sy<-.3||GF.sy>.3&&dv<0?RD.b0+dt:0;RD.a0=Math.abs(GF.sy)>.22&&dv>0?RD.a0+dt:0;
  if(RD.b0>.35&&dv<-6&&now-RD.cb>4000){RD.cb=now;trip.hardBrk=(trip.hardBrk||0)+1}
  if(RD.a0>.5&&dv>6&&now-RD.ca>4000){RD.ca=now;trip.hardAcc=(trip.hardAcc||0)+1}
  if(v>5){trip.rdT=(trip.rdT||0)+dt;trip.rdS=(trip.rdS||0)+z*z*dt;if(Math.abs(z)>.35&&now-RD.bump>1200){RD.bump=now;trip.bumps=(trip.bumps||0)+1}}}
/* one stop is one stop: when the phone and the car both notice it, it counts once */
{const base=integrate;window.integrate=dt=>{const b=trip.hardBrk||0,a=trip.hardAcc||0,t=trip;base(dt);const now=performance.now();if(trip!==t)return;
  if(now-GF.ok<1500&&GF.ok&&!isDemo){if((trip.hardBrk||0)>b){if(now-RD.cb<4000)trip.hardBrk=b;else RD.cb=now}if((trip.hardAcc||0)>a){if(now-RD.ca<4000)trip.hardAcc=a;else RD.ca=now}}
  if(isDemo&&s.speed>5){trip.rdT=(trip.rdT||0)+dt;trip.rdS=(trip.rdS||0)+.0042*dt;if(Math.floor(trip.rdT/17)>(trip.bumps||0))trip.bumps=(trip.bumps||0)+1}}}
const roadWord=t=>{if(!(t.rdT>20))return null;const g=Math.sqrt(t.rdS/t.rdT);return g<.055?'Smooth':g<.11?'A bit rough':'Rough'};
function gOn(){if(!GF.on){GF.on=true;addEventListener('devicemotion',gMotion)}}
function gAsk(tell){const D=window.DeviceMotionEvent;if(!D){if(tell)toast('No motion sensor here: showing braking and speeding up only');return}
  if(D.requestPermission)D.requestPermission().then(r=>{if(r==='granted'){gOn();try{localStorage.setItem('priusClean.motion','1')}catch(e){}if(tell)toast('G-force is on. Keep the phone fixed in its holder')}else if(tell)toast('Motion sensor not allowed: showing braking and speeding up only')}).catch(()=>{});
  else{gOn();if(tell)setTimeout(()=>toast(GF.ok?'G-force is on. Keep the phone fixed in its holder':'No motion sensor here: showing braking and speeding up only'),700)}}
{const D=window.DeviceMotionEvent;if(D&&!D.requestPermission)gOn();else{let y=false;try{y=localStorage.getItem('priusClean.motion')==='1'}catch(e){}if(y)addEventListener('click',()=>gAsk(false),{once:true,capture:true})}}
function gStep(now,dt){const v=s.speed;if(v!=null&&(GF.v==null||now-GF.va>450)){if(GF.v!=null){const c=(v-GF.v)/3.6/((now-GF.va)/1000)/9.81;GF.cy=Math.max(-.9,Math.min(.9,c))}GF.v=v;GF.va=now}
  const sen=now-GF.ok<1500&&GF.ok&&!isDemo,tx=sen?-GF.sx:0,ty=sen?GF.sy:GF.cy,k=Math.min(1,dt*(sen?9:3.2));GF.x+=(tx-GF.x)*k;GF.y+=(ty-GF.y)*k;if(now-(GF.ta||0)>90){GF.ta=now;GF.tr.push([GF.x,GF.y]);if(GF.tr.length>9)GF.tr.shift()}}
function waterStep(now){WT.raf=0;const c=document.querySelector('.ht[data-kind=water] canvas');if(cur!=='home'||document.hidden||!HR.was)return;
  const lite=liteOn();if(now-WT.at<(EC.rd.matches?240:lite?95:31)){WT.raf=requestAnimationFrame(waterStep);return}
  const dt=Math.min(.12,(now-WT.at)/1000);WT.at=now;const v=s.speed||0;
  if(WT.v==null||now-WT.va>450){if(WT.v!=null)WT.f=Math.max(-.3,Math.min(.3,(v-WT.v)/((now-WT.va)/1000)*.028));WT.v=v;WT.va=now}
  for(let k=0;k<3;k++){WT.s+=((WT.f-WT.a)*30-WT.s*2.6)*dt/3;WT.a+=WT.s*dt/3}WT.a=Math.max(-.42,Math.min(.42,WT.a));
  WT.e+=(Math.min(1,.25+v/110+Math.abs(WT.s)*.5)-WT.e)*Math.min(1,dt*2);WT.t+=dt*(1+Math.min(1,v/90)*.8);
  gStep(now,dt);EC.x+=(HR.n.a.t-EC.x)*Math.min(1,dt*7);if(now-EC.at>55){EC.at=now;EC.b.push(EC.x);if(EC.b.length>EC.n)EC.b.shift()}
  if(c&&!EC.rd.matches)tileDraw(c,true);const q=document.querySelector('.ht[data-kind=ecg] canvas'),gc=document.querySelector('.ht[data-kind=g] canvas');if(q)tileDraw(q,true);if(gc)tileDraw(gc,true);
  if(now-(GF.la||0)>300){GF.la=now;hmVal('hmG',Math.hypot(GF.x,GF.y).toFixed(2),'')}
  WT.raf=requestAnimationFrame(waterStep)}
function waterGo(){if(!WT.raf)WT.raf=requestAnimationFrame(waterStep)}
document.addEventListener('visibilitychange',waterGo);
/* the Prius in the middle: battery at the back, engine at the front, and the energy running through the car itself */
/* ---- energy flow ----
   flowKw: how much energy moves on each leg, in kW. b = battery (+ out, - in), measured. e = engine, estimated from the air it breathes. w = wheels = both together.
   Flow: draws glowing streams along the existing SVG paths. More power = more, bigger and faster; everything eases, nothing jumps. */
function flowKw(d,on){
  const w=on?d.flow:{E:0,B:0,W:0},kw=on&&d.kw!=null?d.kw:null,en=on&&s.rpm>400&&s.maf!=null?s.maf*1.1:null,b=w.B?(kw==null?4*w.B:w.B*Math.max(.4,Math.abs(kw))):0,e=w.E?Math.max(.8,en==null?5:en):0;
  const W=!w.W?0:w.W<0?Math.min(-.4,kw??-4):Math.max(.6,e+b);
  return{b,e,w:W,en:w.E?en:null,known:kw!=null,share:e<=0?0:b>0?e/(e+b):1,brake:w.W<0}}
const FL_C={e:['255,171,46','255,226,160'],b:['60,160,255','190,226,255'],r:['50,235,140','190,255,215']},FL_S={};
function flSprite(k){if(FL_S[k])return FL_S[k];const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32),[a,h]=FL_C[k];
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.16,`rgba(${h},1)`);g.addColorStop(.34,`rgba(${a},.75)`);g.addColorStop(.62,`rgba(${a},.2)`);g.addColorStop(1,`rgba(${a},0)`);x.fillStyle=g;x.fillRect(0,0,64,64);return FL_S[k]=c}
const flows=[];let flRaf=0,flAt=0;
function Flow(svg,host,legs,show){   // legs: {b:path,e:path,w:path}, each path runs from its source to where it goes
  const c=document.createElement('canvas');c.className='flc';c.setAttribute('aria-hidden','true');host.append(c);
  const o={svg,host,c,x:c.getContext('2d'),show,L:Object.entries(legs).filter(a=>a[1]).map(([k,p])=>({k,p,v:0,t:0,ph:Math.random()*50})),f:{share:0,brake:false},key:''};flows.push(o);return o}
function flMeasure(o){   // paths to points, only when the size or place changed
  const a=o.svg.getBoundingClientRect(),h=o.host.getBoundingClientRect(),key=[a.left-h.left,a.top-h.top,a.width,a.height].map(Math.round).join();if(o.key===key)return a.width>0;if(!a.width)return false;o.key=key;
  const pad=24,r=Math.min(2,devicePixelRatio||1),m=o.svg.getScreenCTM(),ox=a.left-pad,oy=a.top-pad;o.r=r;o.k=m.a;o.w=a.width+pad*2;o.h=a.height+pad*2;
  o.c.width=Math.round(o.w*r);o.c.height=Math.round(o.h*r);Object.assign(o.c.style,{left:ox-h.left-o.host.clientLeft+'px',top:oy-h.top-o.host.clientTop+'px',width:o.w+'px',height:o.h+'px'});
  for(const l of o.L){const n=l.p.getTotalLength(),N=Math.max(8,Math.ceil(n*m.a/3));l.P=[];for(let i=0;i<=N;i++){const q=l.p.getPointAtLength(n*i/N);l.P.push([q.x*m.a+m.e-ox,q.y*m.d+m.f-oy])}l.n=n*m.a}
  return true}
const flPt=(l,d)=>{const f=Math.max(0,Math.min(l.P.length-1.001,d/l.n*(l.P.length-1))),i=f|0,u=f-i,a=l.P[i],b=l.P[i+1];return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]};
function flDraw(o,dt,lite,calm){
  const x=o.x,z=Math.max(.7,Math.min(1.5,o.big?o.k*1.9:o.k*.95));x.setTransform(o.r,0,0,o.r,0,0);x.clearRect(0,0,o.w,o.h);x.globalCompositeOperation='lighter';x.lineCap=x.lineJoin='round';let busy=false;
  for(const l of o.L){l.v+=(l.t-l.v)*Math.min(1,dt*3.2);if(Math.abs(l.v)<.06&&!l.t){l.v=0;continue}busy=true;
    const a=Math.min(1,Math.sqrt(Math.abs(l.v)/28)),vis=Math.min(1,Math.abs(l.v)/.35),fwd=l.v>=0,f=o.f,main=l.k==='e'?'e':f.brake?'r':l.k==='b'?(fwd?'b':f.share>0?'e':'r'):f.share>.5?'e':'b';
    const gap=(46-20*a)*z,tail=(16+20*a)*z,size=(8+8*a)*z;l.ph+=dt*(calm?26:34+150*a)*z*(fwd?1:-1)/gap;   // counted in packets, so a change of spacing never makes them jump
    // the stream itself: a soft lit ribbon, wider with more power
    x.beginPath();l.P.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.strokeStyle=`rgba(${FL_C[main][0]},${(.16+.16*a)*vis})`;x.lineWidth=(7+7*a)*z;x.stroke();x.strokeStyle=`rgba(${FL_C[main][0]},${(.35+.25*a)*vis})`;x.lineWidth=(2+1.6*a)*z;x.stroke();
    // packets of energy with a tail; on the wheels leg their colours mix in the same share as the two sources
    const i0=Math.floor(-l.ph-tail/gap),i1=Math.ceil((l.n+tail)/gap-l.ph),st=lite?3:7;
    for(let i=i0;i<=i1;i++){const h=(i+l.ph)*gap;if(h<-tail||h>l.n+tail)continue;
      const u=((i*.618034)%1+1)%1,kind=l.k==='w'&&!f.brake?(u<f.share?'e':'b'):main,sp=flSprite(kind);
      for(let j=st-1;j>=0;j--){const q=h-(fwd?1:-1)*tail*j/st;if(q<0||q>l.n)continue;const e=Math.min(1,q/(10*z),(l.n-q)/(10*z)),k=1-j/st,r=size*(.45+.55*k)*(.6+.4*e),p=flPt(l,q);x.globalAlpha=vis*k*k*(.25+.75*e);x.drawImage(sp,p[0]-r,p[1]-r,r*2,r*2)}}
    x.globalAlpha=1}
  return busy}
function flLoop(t){flRaf=0;if(document.hidden)return;const lite=document.documentElement.hasAttribute('data-lite'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,dt=Math.min(.1,(t-flAt)/1000);let busy=false;
  if(t-flAt>=(lite?62:30)){flAt=t;for(const o of flows){if(!o.show()){o.idle=1;continue}
      if(flMeasure(o))busy=flDraw(o,dt,lite,calm)||busy}}else busy=true;
  if(busy)flRaf=requestAnimationFrame(flLoop)}
function flowSet(o,f){o.f=f;for(const l of o.L)l.t=f[l.k];if(!flRaf&&!document.hidden){flAt=performance.now()-31;flRaf=requestAnimationFrame(flLoop)}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!flRaf&&flows.length){flAt=performance.now();flRaf=requestAnimationFrame(flLoop)}});
const flHome=Flow($('hmFlow'),document.querySelector('.hm-side'),{b:document.querySelector('#hmFlow .fs.b .d'),e:document.querySelector('#hmFlow .fs.e .d')},()=>cur==='home'&&!carHome());
const flHero=Flow(document.querySelector('.hvc svg'),document.querySelector('.hvc'),{b:document.querySelector('.hvc .hs.b .d'),e:document.querySelector('.hvc .hs.e .d')},()=>cur==='home'&&carHome());
const flHv=Flow(document.querySelector('.hvx-ln'),$('hvmX'),{b:document.querySelector('.hvx-ln .b'),e:document.querySelector('.hvx-ln .e')},()=>cur==='hv');flHv.big=flHero.big=true;
/* HV Monitor wheels: the picture is squeezed by its box, so the turn is applied to a square inside it */
const whl=[...document.querySelectorAll('.hvx-w')].map(w=>{const q=w.firstElementChild,a=q.animate([{transform:'rotate(0)'},{transform:'rotate(-360deg)'}],{duration:1000,iterations:Infinity});a.pause();return{a,z:w.lastElementChild}});let whV=0,whT=0,whTm=0;
function whGo(){whTm=0;whV+=(whT-whV)*.16;if(Math.abs(whT-whV)<.01)whV=whT;for(const{a,z}of whl){if(whV<.01){if(a.playState==='running')a.pause()}else{a.updatePlaybackRate(whV);if(a.playState!=='running')a.play()}z.style.opacity=Math.max(0,Math.min(.8,(whV-.5)*.9)).toFixed(2)}
  if(whV!==whT&&cur==='hv')whTm=setTimeout(whGo,60)}
function wheels(v){whT=Math.min(matchMedia('(prefers-reduced-motion:reduce)').matches?.35:1.6,Math.max(0,+v||0)/40);if(whT!==whV&&!whTm)whGo()}   // turns per second: 1 at 40 km/h
const kwT=v=>{v=Math.abs(v);return(v<9.95?v.toFixed(1):String(Math.round(v)))+' kW'};
function heroUpd(d,live,m,kw,fw){const v=$('hv');v.dataset.b=fw.B;v.dataset.e=fw.E;v.dataset.w=fw.W?1:0;v.dataset.r=live&&kw<-.15&&fw.W?1:0;
  setTxt('hvSpd',live&&s.speed!=null?fSpd(s.speed):'');setTxt('hvU',US()?'mph':'km/h');setTxt('hvDo',T(m[0]));setTxt('hvPt',T(live&&kw<-.15?'Charging':'Power'));setTxt('hvKw',live&&d.kw!=null?Math.abs(kw).toFixed(1):'–');
  v.style.setProperty('--mc','var(--'+(m[1]==='mut'?(live?'cyan':'elec'):m[1])+')');setTxt('hvSoc',live&&s.soc!=null?Math.round(s.soc)+'%':'');
  const n=live&&s.soc!=null?s.soc/100*14:0;v.querySelectorAll('.cl').forEach((c,i)=>{const o=Math.max(.12,Math.min(1,n-i));if(c.__o!==o){c.__o=o;c.style.opacity=o}});
  const p=Math.max(-1,Math.min(1,kw/30)),b=$('hvBar');b.style.transform='scaleX('+Math.abs(p).toFixed(3)+')';b.className=p<0?'c':'u';$('hvPw').dataset.d=kw<-.15?'c':kw>.15?'u':'';
  const f=$('hmFlow');for(const k of['--ws','--fs']){const q=f.style.getPropertyValue(k);if(v['_'+k]!==q){v['_'+k]=q;v.style.setProperty(k,q)}}}
const htCs=()=>document.querySelectorAll('.ht canvas');
function tilesMove(){htRaf=0;if(cur!=='home')return;let more=false;for(const k in htX){const X=htX[k];if(X.t==null)continue;const df=X.t-X.x;if(liteOn()||Math.abs(df)<.002)X.x=X.t;else{X.x+=df*.12;more=true}}
  htCs().forEach(c=>tileDraw(c,true));if(more)htRaf=requestAnimationFrame(tilesMove)}
const HT_WARN={range:1,coolant:1,v12:1};   // these pulse red when they need attention
function tilesDraw(d,live){for(const k in HT_WARN){const o=HT[k],v=live?o.f(d):null,w=v!=null&&((o.low!=null&&v<o.low)||(o.hi!=null&&v>o.hi)),b=document.querySelector(`.ht canvas[data-k=${k}]`).parentNode;if(b.classList.contains('htw')!==w)b.classList.toggle('htw',w)}if(live)waterGo();let ch=false;for(const k in HT){const v=live?HT[k].f(d):null,X=htX[k]||(htX[k]={x:0,t:null});if(v!==X.t){if(X.t==null)X.x=0;X.t=v==null||isNaN(v)?null:Math.max(0,Math.min(1,v));ch=true}}
  if(Date.now()-htAt>950){htAt=Date.now();htCs().forEach(c=>tileDraw(c))}if(ch&&!htRaf)htRaf=requestAnimationFrame(tilesMove)}
function tileKinds(){document.querySelectorAll('.ht').forEach(b=>b.dataset.kind=htKind(b.querySelector('canvas').dataset.k));htAt=0}
tileKinds();
document.querySelectorAll('.ht').forEach(b=>{let tm=0,x=0,y=0,held=false;const stop=()=>{clearTimeout(tm);tm=0};
  b.addEventListener('pointerdown',e=>{held=false;x=e.clientX;y=e.clientY;stop();tm=setTimeout(()=>{held=true;const k=b.querySelector('canvas').dataset.k,L=htKinds(k),n=L[(L.indexOf(htKind(k))+1)%L.length];htPick[k]=n;try{localStorage.setItem(HTK,JSON.stringify(htPick))}catch(e){}
    tileKinds();if(htX[k])htX[k].x=0;htCs().forEach(c=>tileDraw(c));if(!htRaf)htRaf=requestAnimationFrame(tilesMove);waterGo()},550)});
  b.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)stop()});['pointerup','pointercancel','pointerleave'].forEach(n=>b.addEventListener(n,stop));
  b.addEventListener('click',e=>{if(held){held=false;e.stopImmediatePropagation();e.preventDefault()}},true)});
function homeUpd(d){
  if(cur!=='home')return;const live=running||mirror;document.body.classList.toggle('live',!!live);d=d||derive();
  const m=live?(HM_MODE[d.flow.mode]||HM_MODE.READY):['Not connected','mut'];setTxt('hmMode',T(m[0]));setTxt('hmDo',T(m[0]));setTxt('hmPw',T(live&&d.kw<-.15?'Charging':'Power'));HR.mc='--'+(m[1]==='mut'?(live?'cyan':'elec'):m[1]);for(const e of[$('tab-home'),$('hdCar')])e.style.setProperty('--mc','var(--'+(m[1]==='mut'?(live?'cyan':'elec'):m[1])+')');
  if(live&&!HR.was){HR.sw=performance.now();try{if(!localStorage.getItem('priusClean.hint')){localStorage.setItem('priusClean.hint','1');setTimeout(()=>toast('Hold a small dial to change it'),2600)}}catch(e){}}HR.was=live;
  setTxt('hmSpd',live&&s.speed!=null?fSpd(s.speed):'–');setTxt('hmSpdU',US()?'mph':'km/h');
  const kw=live&&d.kw!=null?d.kw:0;HR.n.p.t=Math.max(-1,Math.min(1,kw/30));
  // how hard the car is being driven (battery + engine power): rises with the accelerator, falls when it is let go; green while braking charges the battery
  {const en=live&&s.rpm>400&&s.maf!=null?s.maf*1.1:0,tr=kw+en;HR.tr=live&&d.kw!=null?Math.max(0,tr):null;HR.n.a.t=!live?0:d.flow.mode==='REGEN'||tr<-.5&&!en?-Math.min(1,Math.sqrt(Math.abs(kw)/30)):(s.speed||0)<1&&tr<4?0:Math.min(1,Math.sqrt(Math.max(0,tr)/75))}
  HR.n.v.t=live&&s.speed!=null?Math.min(1,+fSpd(s.speed)/dMax()):0;ringGo();
  setTxt('hmKw',live&&d.kw!=null?Math.abs(kw).toFixed(1):'–');$('hsi').dataset.d=kw<-.15?'c':kw>.15?'u':'';
  const F=$('hmFlow'),fw=live?d.flow:{E:0,B:0,W:0};F.dataset.b=fw.B;F.dataset.e=fw.E;F.dataset.w=fw.W?1:0;
  $('fpB').style.strokeDasharray=(live&&s.soc!=null?s.soc:0)+' 200';$('fpE').style.strokeDasharray=(live&&s.rpm>400?Math.min(100,s.rpm/50):0)+' 200';
  {const ws=Math.max(.45,Math.min(5,60/Math.max(10,Math.round((s.speed||0)/15)*15))).toFixed(2)+'s',fs=[1.3,.95,.65,.42][Math.min(3,Math.floor(Math.abs(kw)/5))]+'s';   // in steps, so the motion doesn't jump at every reading
    if(F.__w!==ws){F.__w=ws;F.style.setProperty('--ws',ws)}if(F.__f!==fs){F.__f=fs;F.style.setProperty('--fs',fs)}}
  {const f=flowKw(d,live);flowSet(flHome,f);flowSet(flHero,f);const kb=f.b&&f.known?kwT(f.b):'',ke=f.e&&f.en!=null?'≈ '+kwT(f.en):'';setTxt('hmKb',kb);setTxt('hmKe',ke)}
  if(carHome())heroUpd(d,live,m,kw,fw);
  tilesDraw(d,live);
  hmVal('hmSoc',live&&s.soc!=null?Math.round(s.soc):'–',live&&s.soc!=null?'%':'');
  const rg=MET.range.v();hmVal('hmRng',rg==null?'–':Math.round(rg),rg==null?'':V(MET.range.u));
  {const f=fuelNow();setTxt('hmFuel',f==null?T('Fuel range'):T('Fuel')+' · '+(US()?(f*.264172).toFixed(1)+' gal':Math.round(f)+' L'))}
  hmVal('hmPwr',HR.tr==null?'–':HR.n.a.t<0?Math.abs(kw).toFixed(0):HR.tr.toFixed(0),HR.tr==null?'':'kW');if(!live)hmVal('hmG','–','');
  const ec=live?d.kmpl:null,inf=ec===Infinity,es=ec==null?'–':inf?'EV':fEcon(ec);hmVal('hmAvg',es,ec==null||inf?'':econUnit());
  const on=live&&s.rpm!=null&&s.rpm>400;hmVal('hmEng',!live||s.rpm==null?'–':on?Math.round(s.rpm/10)*10:T('Off'),on?'rpm':'');
  const c=live?s.coolant:null;hmVal('hmCool',c==null?'–':Math.round(US()?c*9/5+32:c),c==null?'':US()?'°F':'°C');$('hmCool').className=c!=null&&c>=108?'bad':'';
  hmVal('hmV12',live&&s.v12!=null?s.v12.toFixed(1):'–',live&&s.v12!=null?'V':'');$('hmV12').className=live&&s.v12!=null&&v12Bad(s.v12)?'bad':'';
  const tn=tiresNow(),t=tn&&tn.t;[0,1,2,3].forEach(i=>{const v=t?t[i]:null,e=$('hmT'+i);setTxt('hmT'+i,v==null?'–':fTire(v));e.className=isLow(v)?'bad':''});setTxt('hmTu',TIRE_U());setTxt('hmTv',TIRE_U());
}
{const base=renderLive;window.renderLive=d=>{d=d||derive();base(d);homeUpd(d)}}
{const base=showTab;window.showTab=t=>{
  base(t);const top=['home','hv','battery','trip','more'].includes(t);
  document.querySelectorAll('#tabs button').forEach(b=>{const on=b.dataset.tab===(top?t:'more');b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  $('pgBack').hidden=top;$('pgT').textContent=t==='home'?'':T(HM_PAGE[t]||'');document.querySelector('main').scrollTop=0;
  if(t==='home'){htAt=0;homeUpd()}}}
$('pgBack').onclick=()=>showTab('more');
document.querySelectorAll('[data-go]').forEach(b=>{if(b.closest('.hm,.mo'))b.onclick=()=>showTab(b.dataset.go)});
$('hmGb').onclick=()=>gAsk(true);
$('hmTires').onclick=()=>openTpSheet();
$('hmConn').onclick=()=>$('btnConnect').click();$('hmDemo').onclick=()=>$('setDemo').click();
/* full-screen driving: the same Home page without the bars */
window.driveOpen=on=>{document.body.classList.toggle('driving',!!on);if(on){showTab('home');requestWake()}};
$('btnDrive').onclick=()=>driveOpen(true);
document.querySelector('.hm').addEventListener('click',e=>{if(document.body.classList.contains('driving')){e.stopPropagation();e.preventDefault();driveOpen(false);window.__dvShut=true;setTimeout(()=>window.__dvShut=false,10*60e3)}},true);
try{localStorage.removeItem('priusClean.park')}catch(e){}   // parking is not kept any more
/* Home has two views: the metal dial, and the Prius with the energy flow. Tap the energy flow for the Prius, the big speed for the dial.
   Settings can also let them take turns by themselves every 5 or 10 minutes. And a softer screen after dark. All kept on this device */
{const HK='priusClean.home',MK='priusClean.turn',DK='priusClean.dim',get=(k,d)=>{try{return localStorage.getItem(k)||d}catch(e){return d}},put=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
 let turn=+get(MK,'0'),home=get(HK,'dial'),dim=get(DK,'1'),last=Date.now();if(![0,5,10].includes(turn))turn=0;
 const dimUpd=()=>document.body.classList.toggle('dimmed',dim==='1'&&isNight()&&!isLight());
 const set=()=>{document.body.classList.toggle('hcar',home==='car');HR.key='';htCs().forEach(c=>tileDraw(c));if(cur==='home')homeUpd()};
 const flip=h=>{last=Date.now();if(h===home)return;home=h;put(HK,home);set();const e=h==='car'?$('hv'):document.querySelector('.hm-dial');e.classList.remove('hmin');void e.getBoundingClientRect();e.classList.add('hmin')};
 window.__turnCheck=now=>{if(!turn||!(running||mirror)||cur!=='home'){last=now;return}if(now-last>=turn*60e3)flip(home==='car'?'dial':'car')};setInterval(()=>__turnCheck(Date.now()),1000);
 $('cHome').value=String(turn);$('cHome').onchange=()=>{turn=+$('cHome').value;put(MK,String(turn));last=Date.now()};
 $('cDim').checked=dim==='1';$('cDim').onchange=()=>{dim=$('cDim').checked?'1':'0';put(DK,dim);dimUpd()};
 const tap=(e,h,l)=>{e.setAttribute('role','button');e.setAttribute('tabindex','0');e.setAttribute('aria-label',l);e.removeAttribute('aria-hidden');e.addEventListener('click',()=>flip(h));e.addEventListener('keydown',k=>{if(k.key==='Enter'||k.key===' '){k.preventDefault();flip(h)}})};
 tap($('hmFlow'),'car','Energy flow: show the Prius in the middle');tap(document.querySelector('.hm-side>.hm-car'),'car','Show the Prius in the middle');tap(document.querySelector('.hv-top'),'dial','Speed: show the metal dial');
 $('hvConn').onclick=()=>$('btnConnect').click();$('hvDemo').onclick=()=>$('setDemo').click();set();dimUpd();setInterval(dimUpd,20000)}
/* every warning uses one small blinking icon in one fixed place in the top line, so nothing on the page moves. Several warnings take turns; a tap says what they are */
{const I={belt:'<circle cx="12" cy="5" r="2.6"/><path d="M7 21v-6.500a5 5 0 0 1 10 0V21M8.200 11.800L16.500 20"/>',door:'<path d="M9 3h6l2 5v11q0 2-2 2H9q-2 0-2-2V8zM7 9.500L2.500 13M17 9.500l4.500 3.500M8 9h8"/>',
   tire:'<path d="M6 4C2.500 9 3 15 6.500 19h11C21 15 21.500 9 18 4M6.500 19v1.500M10 19v1.500M14 19v1.500M17.500 19v1.500M12 6.500v6M12 15.500v.2"/>',batt:'<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21.500 10.500v3M11 9v3.500M11 14.800v.2"/>',
   hot:'<path d="M12 3v10.500M12 5.500h3M12 8.500h3"/><circle cx="12" cy="15.500" r="2.200"/><path d="M3 19q2.200-2 4.500 0t4.500 0 4.500 0 4.500 0"/>',v12:'<rect x="3" y="8" width="18" height="11" rx="1.500"/><path d="M6 8V5.500h3V8M15 8V5.500h3V8M6.500 13h3M14.500 13h3M16 11.500v3"/>',fuel:'<path d="M5 20V5q0-1.500 1.500-1.500h6Q14 3.500 14 5v15M3.500 20h12M7.500 7h4v3.500h-4zM14 11h2q1.500 0 1.500 1.500V16a1.700 1.700 0 0 0 3.400 0V9L18 6"/>'};
 const b=$('hmAl');let L=[],n=0,key='';
 const draw=()=>{const a=L.length?L[n%L.length]:null;b.classList.toggle('on',!!a);if(!a){b.innerHTML='';b.setAttribute('aria-label','');b.tabIndex=-1;return}b.tabIndex=0;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+I[a[0]]+'</svg>'+(L.length>1?'<em>'+L.length+'</em>':'');b.setAttribute('aria-label',L.map(x=>x[1]).join('. '))};
 const look=()=>{const l=[];if(running||mirror){const by=bodyAlertsBy(),w=k=>document.querySelector('.ht canvas[data-k='+k+']').parentNode.classList.contains('htw'),t=batMaxT();
     by.belt.forEach(x=>l.push(['belt',x]));by.doors.forEach(x=>l.push(['door',x]));if(w('coolant'))l.push(['hot','Coolant hot']);if(t!=null&&t>=50)l.push(['batt','Hybrid battery hot']);else if(cool.warn&&(s.speed||0)<3)l.push(['batt','Battery cooling weak — clean the battery vent']);
     if(w('v12'))l.push(['v12','12 V battery low']);if(w('range'))l.push(['fuel','Fuel low']);if(by.tpms.length)l.push(['tire',by.tpms.join(', ')])}
   const k=JSON.stringify(l);if(k!==key){key=k;L=l;n=0;draw()}};
 setInterval(look,500);setInterval(()=>{if(L.length>1){n++;draw()}},1800);b.onclick=()=>{if(L.length)toast(L.map(x=>T(x[1])).join(' · '))}}
/* light by day, dark by night (or always one of them); kept on this device only */
$('cLook').value=cleanLook();$('cLook').onchange=()=>{try{localStorage.setItem('priusClean.look',$('cLook').value)}catch(e){}applyLook();buildDash();if(cur==='live')ldBuild()};

/* on phones the tire pressures sit in the top line, next to the Prius */
{const mq=matchMedia('(orientation:portrait) and (max-width:699px),(orientation:landscape) and (max-height:469px)'),t=$('hmTires'),side=t.parentNode,put=()=>{if(mq.matches)$('hmAl').before(t);else side.appendChild(t)};put();mq.addEventListener('change',put)}
/* disconnected (by hand, or the car was turned off): go straight to the summary of the trip. A lost link that is being reconnected stays on Home.
   When the car is connected again, back to Home. */
/* the trip page also shows what the trip cost and a grade */
{const base=renderTrip;window.renderTrip=d=>{base(d);const g=$('tripGrid'),c=MET.tripCost.v();if(c!=null&&g.children[3])g.children[3].insertAdjacentHTML('afterend',`<div class="tile cost"><div class="l">${T('Fuel cost')}</div><div class="v">${MET.tripCost.fmt(c)}<span class="u">${CUR()}</span></div></div>`);
  {const w=roadWord(trip),tl=(l,v,u)=>`<div class="tile road"><div class="l">${T(l)}</div><div class="v">${v}<span class="u">${u}</span></div></div>`;g.insertAdjacentHTML('beforeend',tl('Hard braking',trip.hardBrk||0,'×')+(w?tl('Road',T(w),''):'')+(w?tl('Bumps',trip.bumps||0,'×'):''))}
  const e=ecoScore(trip),n=document.querySelector('#ecoBox .ecoN');if(e&&n){const t=e.total;n.textContent=t>=85?'A':t>=70?'B':t>=55?'C':t>=40?'D':'F';const b=document.querySelector('#ecoBox .ecoT b');if(b)b.textContent+=' · '+t+'/100'}}}
let sumOn=false;const sumH=document.querySelector('#tab-trip h3');
function tripSummary(){sumOn=true;sumH.textContent=T('Trip summary');showTab('trip');renderLive()}
{const off=autoOff;window.autoOff=()=>{const was=running&&!isDemo&&!mirror;off();if(was)tripSummary()};
 const b=$('btnConnect'),tap=b.onclick;b.onclick=e=>{const was=running&&!isDemo&&!mirror;tap.call(b,e);if(was&&!running)tripSummary()};
 const base=window.renderLive;window.renderLive=d=>{if(sumOn&&running){sumOn=false;sumH.textContent=T('This trip');if(cur==='trip')showTab('home')}base(d)}}
showTab('home');
trTree(document.body);document.querySelectorAll('#hmFlow text').forEach(e=>e.textContent=T(e.textContent));
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{HR.key='';ringGo()});

/* ============ HV MONITOR: charge, the X-ray Prius with its energy flow, power, the 14 blocks, temperatures, and the last 10 minutes of each ============ */
HM_PAGE.hv='HV Monitor';
Object.assign(TH,{"Batt":"แบตเตอรี่","Fan":"พัดลมแบต","Inverter":"อินเวอร์เตอร์","MG1 motor":"มอเตอร์ MG1","MG2 motor":"มอเตอร์ MG2","Charging":"ชาร์จ","Using":"ใช้ไฟ","Battery charge":"ระดับแบตเตอรี่","Battery power":"กำลังแบตเตอรี่",
  "Block difference":"ความต่างระหว่างก้อน","Even":"สมดุล","Check when parked":"เช็กตอนจอด","Uneven":"ไม่สมดุล","Last 10 minutes":"10 นาทีล่าสุด","Collecting":"กำลังเก็บข้อมูล","No reading from the car yet.":"ยังไม่มีค่าจากรถ","To the wheels":"ไปที่ล้อ","From braking":"จากการเบรก","Battery blocks":"แบตแต่ละก้อน","Voltage":"แรงดัน","Resistance":"ความต้านทาน","All normal":"ปกติทั้งหมด","Nothing to check":"ไม่มีอะไรต้องเช็ก","Tap for what to do":"แตะดูวิธีแก้","Waiting for readings":"กำลังรอค่าจากรถ","Reading block resistance…":"กำลังอ่านความต้านทาน…"});
{
const X=$('hvmX'),HV=$('hvm'),arc=$('hvmArcP'),arcG=document.querySelector('#hvm .hvm-arc.g'),bars=$('hvmBars'),side=$('hvmSide'),dt=$('hvmDt');
const F=c=>c==null?null:US()?c*9/5+32:c,TU=()=>US()?'°F':'°C',live=()=>!!(running||mirror),mg=i=>s.mgT?s.mgT[i]:null;
const inv=()=>{const a=[mg(0),mg(1)].filter(v=>v!=null);return a.length?Math.max(...a):null};
const spread=()=>s.blocks&&s.blocks.length===14?Math.max(...s.blocks)-Math.min(...s.blocks):null;
/* every reading in one place: value, part of the car, scale, where it turns yellow and red, and what it means (English, Thai) */
const R={
 bat:{n:'Batt',p:'bat',t:1,g:()=>batMaxT(),lo:10,hi:60,w:45,b:52,m:['Hottest of the three battery sensors. Heat ages the battery, so keep the vent beside the rear seat clear.','ค่าสูงสุดจากเซ็นเซอร์แบต 3 จุด ความร้อนทำให้แบตเสื่อมเร็ว อย่าให้มีอะไรบังช่องลมข้างเบาะหลัง']},
 fan:{n:'Fan',p:'bat',u:'%',g:()=>s.fan?s.fan[0]:null,lo:0,hi:100,m:['Cools the hybrid battery. It speeds up by itself when the battery gets warm.','พัดลมระบายความร้อนแบตเตอรี่ หมุนเร็วขึ้นเองเมื่อแบตร้อน']},
 inv:{n:'Inverter',p:'mot',t:1,g:inv,lo:20,hi:115,w:85,b:100,m:['Turns battery power into motor power. It has its own pump and coolant. If it stays yellow, have the inverter pump checked.','แปลงไฟจากแบตไปขับมอเตอร์ มีปั๊มและน้ำหล่อเย็นแยก ถ้าเป็นสีเหลืองนานให้เช็กปั๊มอินเวอร์เตอร์']},
 mg1:{n:'MG1 motor',p:'mot',t:1,g:()=>mg(2),lo:20,hi:160,w:115,b:140,m:['Starts the engine and makes electricity from it.','สตาร์ทเครื่องยนต์และปั่นไฟจากเครื่องยนต์']},
 mg2:{n:'MG2 motor',p:'mot',t:1,g:()=>mg(3),lo:20,hi:160,w:115,b:140,m:['Drives the wheels, and charges the battery when you brake. Long climbs make it hotter.','ขับเคลื่อนล้อ และชาร์จแบตตอนเบรก ขึ้นเขานานๆ จะร้อนขึ้น']},
 cool:{n:'Coolant',p:'eng',t:1,g:()=>s.coolant,lo:20,hi:120,w:100,b:108,m:['Engine coolant. If it turns red, stop somewhere safe and let the engine cool down.','น้ำหล่อเย็นเครื่องยนต์ ถ้าเป็นสีแดงให้จอดในที่ปลอดภัยและรอให้เครื่องเย็น']},
 v12:{n:'12 V',p:'',u:'V',f:1,g:()=>s.v12,lo:11,hi:15.5,lowBad:1,m:['The small battery that powers the computers. In READY it is normally about 14 V.','แบตลูกเล็กที่เลี้ยงคอมพิวเตอร์รถ ตอน READY ปกติประมาณ 14 V']},
 soc:{n:'Battery charge',p:'bat',u:'%',f:1,g:()=>s.soc,m:['The car keeps this between about 40 and 80 percent by itself, to protect the battery.','รถรักษาระดับไว้ราว 40 ถึง 80 เปอร์เซ็นต์เองเพื่อถนอมแบต']},
 kw:{n:'Battery power',p:'bat',u:'kW',f:1,g:()=>s.current==null?null:derive().kw,m:['Above zero the battery helps drive the car. Below zero it is charging.','มากกว่าศูนย์คือแบตช่วยขับรถ ต่ำกว่าศูนย์คือกำลังชาร์จ']},
 dv:{n:'Block difference',p:'bat',u:'V',f:2,g:spread,m:['Strongest block minus weakest block. It grows under hard acceleration, so judge it when parked in READY. Under 0.30 V is good.','ก้อนแรงสุดลบก้อนอ่อนสุด ค่าจะเพิ่มตอนเร่งแรง ควรดูตอนจอดและขึ้น READY ต่ำกว่า 0.30 V ถือว่าดี']}};
const LIST=['bat','fan','inv','mg1','mg2','cool','v12'];
const lvl=(k,v)=>{const r=R[k];return v==null?'':k==='v12'?(v12Bad(v)?'bad':''):k==='dv'?(v<.3?'':v<.6?'warn':'bad'):k==='soc'?(v<40?'warn':''):r.b!=null&&v>=r.b?'bad':r.w!=null&&v>=r.w?'warn':''};
const show=(k,v)=>v==null?'–':(R[k].t?F(v):v).toFixed(R[k].f||0);
side.innerHTML=LIST.map(k=>`<button type="button" class="hvm-row" data-k="${k}" style="--w:${R[k].w?(R[k].w-R[k].lo)/(R[k].hi-R[k].lo)*100:100}%;--d:${R[k].b?(R[k].b-R[k].lo)/(R[k].hi-R[k].lo)*100:100}%"><span>${R[k].n}</span><span class="vv"><b>–</b><small></small></span><u></u></button>`).join('');
const rows={};LIST.forEach(k=>{const e=side.querySelector(`[data-k=${k}]`);rows[k]={e,b:e.querySelector('b'),u:e.querySelector('small')}});
bars.innerHTML=Array.from({length:14},(_,i)=>`<button type="button" class="hvm-b" data-i="${i}" aria-label="Block ${i+1}"><i></i><span>${String(i+1).padStart(2,'0')}</span></button>`).join('');
const B=[...bars.children],put=(e,t)=>{if(e.textContent!==t)e.textContent=t},cls=(e,c)=>{if(e.className!==c)e.className=c};
/* badge picture: chosen by the owner, shrunk and kept on this device only */
{const K='priusClean.badge',im=$('bdg'),mo=document.querySelector('#tab-more .mo'),pic='<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.500" cy="10" r="1.500"/><path d="M4 17l5-4 3 2.500 4-4.500 4 4"/></svg>';
Object.assign(TH,{'Badge picture':'รูปโลโก้','Choose a picture to show beside the name':'เลือกรูปที่จะแสดงข้างชื่อแอป','Remove badge picture':'ลบรูปโลโก้','Show the small car again':'กลับไปใช้รูปรถเล็ก','That picture could not be opened. Try a PNG or JPG.':'เปิดรูปนี้ไม่ได้ ลองใช้ PNG หรือ JPG'});
const mk=(t,d)=>{const b=document.createElement('button');b.type='button';b.innerHTML=pic+'<span><b>'+T(t)+'</b><small>'+T(d)+'</small></span>';mo.append(b);return b},add=mk('Badge picture','Choose a picture to show beside the name'),rm=mk('Remove badge picture','Show the small car again'),f=document.createElement('input');
f.type='file';f.accept='image/*';f.id='bdgFile';f.hidden=true;document.body.append(f);
const set=u=>{im.hidden=rm.hidden=!u;if(u)im.src=u;else im.removeAttribute('src');document.body.classList.toggle('hasbdg',!!u)};
let u0=null;try{u0=localStorage.getItem(K)}catch(e){}set(u0);
add.onclick=()=>f.click();rm.onclick=()=>{try{localStorage.removeItem(K)}catch(e){}set(null)};
f.onchange=()=>{const x=f.files[0];f.value='';if(!x)return;const o=URL.createObjectURL(x),i=new Image(),no=()=>{URL.revokeObjectURL(o);toast(T('That picture could not be opened. Try a PNG or JPG.'))};
i.onerror=no;i.onload=()=>{try{const w=i.naturalWidth||300,h=i.naturalHeight||300,k=Math.min(1,132/h,330/w),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(i,0,0,c.width,c.height);const u=c.toDataURL('image/png');localStorage.setItem(K,u);set(u);URL.revokeObjectURL(o);showTab('home')}catch(e){no()}};i.src=o}}
{const c=document.createElement('b');c.id='hvmClock';$('pgT').after(c)}
let blkAsk=0,pick=-1,open=null,view='v',hist10=[],histAt=0;

/* ---- last 10 minutes of every reading, one point each 5 s, collected on any page ---- */
function keep(){const n=Date.now();if(!live()){if(hist10.length&&n-hist10[hist10.length-1].t>6e5)hist10=[];return}if(n-histAt<5000)return;histAt=n;
  const o={t:n};for(const k in R)o[k]=R[k].g();hist10.push(o);while(hist10.length&&n-hist10[0].t>6e5)hist10.shift()}
function detail(){if(!open)return;const r=R[open],on=live(),v=on?r.g():null,l=lvl(open,v);
  put($('hvmDn'),T(r.n));put($('hvmDvv'),show(open,v));put($('hvmDu'),r.t?TU():r.u);$('hvmDvv').parentNode.className='hvm-dv '+l;put($('hvmDm'),r.m[LANG==='th'?1:0]);{const a=l&&DO[open]&&!(open==='dv'&&Math.abs(s.current||0)>15)?DO[open][LANG==='th'?1:0]:'';put($('hvmDa'),a);$('hvmDa').hidden=!a;$('hvmDa').className='hvm-da '+l}
  const P=hist10.filter(o=>o[open]!=null).map(o=>[o.t,r.t?F(o[open]):o[open]]),A=$('hvmDs').querySelector('.ar'),N=$('hvmDs').querySelector('.ln');
  if(P.length<2){$('hvmDs').querySelectorAll('path').forEach(e=>e.setAttribute('d',''));A.setAttribute('d','');N.setAttribute('d','');put($('hvmDmx'),'');put($('hvmDmn'),'');put($('hvmDw'),T(v==null?'No reading from the car yet.':'Collecting'));return}
  let a=Math.min(...P.map(p=>p[1])),b=Math.max(...P.map(p=>p[1]));const least=open==='dv'?.2:open==='v12'?1:4,pad=Math.max(0,(least-(b-a))/2),mx=b,mn=a;a-=pad;b+=pad;
  const lim=(c,x)=>{x=x==null?null:r.t?F(x):x;$('hvmDs').querySelector(c).setAttribute('d',x!=null&&x>a&&x<b?'M0 '+(112-(x-a)/(b-a)*104).toFixed(1)+'H300':'')};lim('.lw',r.w);lim('.lb',r.b);
  const t0=P[0][0],t1=Math.max(t0+1,P[P.length-1][0]),d=P.map((p,i)=>(i?'L':'M')+((p[0]-t0)/(t1-t0)*300).toFixed(1)+' '+(112-(p[1]-a)/(b-a)*104).toFixed(1)).join('');
  N.setAttribute('d',d);A.setAttribute('d',d+'L300 120L0 120Z');const f=r.f||0;put($('hvmDmx'),mx.toFixed(f));put($('hvmDmn'),mn.toFixed(f)===mx.toFixed(f)?'':mn.toFixed(f));
  const mins=Math.round((t1-t0)/6e4);put($('hvmDw'),mins>=10?T('Last 10 minutes'):LANG==='th'?(mins<1?'ไม่ถึง 1 นาทีล่าสุด':mins+' นาทีล่าสุด'):mins<1?'Last few seconds':mins===1?'Last minute':'Last '+mins+' minutes')}
function openK(k){open=k&&k!==open?k:null;dt.hidden=!open;LIST.forEach(x=>rows[x].e.classList.toggle('on',x===open));
  if(open&&R[open].p)HV.dataset.sel=R[open].p;else delete HV.dataset.sel;if(open){dt.setAttribute('aria-label',T(R[open].n));detail()}}
HV.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='hvmGo'){$('btnConnect').click();return}
  if(b.id==='hvmDx'){openK(null);return}
  if(b.dataset.n){const i=NAV.indexOf(open);openK(NAV[(i+ +b.dataset.n+NAV.length)%NAV.length]);return}
  if(b.dataset.v){view=b.dataset.v;HV.querySelectorAll('.hvm-sg button').forEach(x=>x.setAttribute('aria-pressed',x===b));blocks(live());return}
  if(b.dataset.i!=null){pick=pick===+b.dataset.i?-1:+b.dataset.i;blocks(live());return}
  if(b.dataset.k)openK(b.dataset.k)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open&&cur==='hv')openK(null)});

/* what to do when a reading is yellow or red */
const DO={bat:['Clear the vent beside the rear seat and cool the cabin with the A/C.','เอาของที่บังช่องลมข้างเบาะหลังออก และเปิดแอร์ให้ห้องโดยสารเย็น'],
 inv:['Drive gently and let it cool. If it comes back, have the inverter pump and coolant checked.','ขับเบาๆ ให้เย็นลง ถ้าเป็นอีกให้เช็กปั๊มและน้ำหล่อเย็นอินเวอร์เตอร์'],
 mg1:['Drive gently and let it cool. If it turns red, stop somewhere safe.','ขับเบาๆ ให้เย็นลง ถ้าเป็นสีแดงให้จอดในที่ปลอดภัย'],
 mg2:['Ease off the accelerator and let it cool. If it turns red, stop somewhere safe.','ผ่อนคันเร่งให้เย็นลง ถ้าเป็นสีแดงให้จอดในที่ปลอดภัย'],
 cool:['Ease off. If it turns red, stop somewhere safe. Do not open the coolant cap while it is hot.','ผ่อนคันเร่ง ถ้าเป็นสีแดงให้จอดในที่ปลอดภัย อย่าเปิดฝาหม้อน้ำตอนร้อน'],
 v12:['Have the 12 V battery and its charging checked.','ให้ช่างเช็กแบต 12 V และระบบชาร์จ'],
 dv:['Check again when parked in READY. If it is still uneven, have the battery tested.','เช็กอีกครั้งตอนจอดและขึ้น READY ถ้ายังไม่สมดุลให้ช่างตรวจแบต'],
 soc:['Stay in READY. The engine starts by itself to charge.','เปิด READY ไว้ เครื่องยนต์จะติดเองเพื่อชาร์จ']};
const NAV=[...LIST,'soc','kw','dv'];
/* one answer to "is anything wrong?": the worst reading right now. Block difference only counts at rest, it always grows under load */
function verdict(on){
  const e=$('hvmOk'),got=LIST.filter(k=>R[k].g()!=null),L=[...LIST,...(Math.abs(s.current||0)<=15?['dv']:[])].map(k=>[k,lvl(k,R[k].g())]),x=L.find(a=>a[1]==='bad')||L.find(a=>a[1]==='warn');
  cls(e,'hvm-ok '+(!on||!got.length?'off':x?x[1]:'good'));e.disabled=!(on&&x);if(on&&x)e.dataset.k=x[0];else delete e.dataset.k;
  if(!on){put($('hvmOkT'),'');put($('hvmOkS'),'');return}
  if(!got.length){put($('hvmOkT'),T('Waiting for readings'));put($('hvmOkS'),'');return}
  if(x){const r=R[x[0]],v=r.g();put($('hvmOkT'),T(r.n)+' '+show(x[0],v)+' '+(r.t?TU():r.u));put($('hvmOkS'),T('Tap for what to do'));return}
  put($('hvmOkT'),got.length===LIST.length?T('All normal'):LANG==='th'?`ปกติ ${got.length} จาก ${LIST.length} ค่า`:`${got.length} of ${LIST.length} normal`);
  put($('hvmOkS'),got.length===LIST.length?T('Nothing to check'):LANG==='th'?'ค่าอื่นรถยังไม่ส่งมา':'No answer for the rest')}
/* battery power over the last 10 minutes: blue above the line is used, green below is charged */
function trend(){
  const P=hist10.filter(o=>o.kw!=null),U=$('hvmTu'),C=$('hvmTc'),ok=P.length>2;
  put($('hvmTrL'),ok?(()=>{const m=Math.round((P[P.length-1].t-P[0].t)/6e4);return LANG==='th'?(m<1?'กำลังไฟ':`กำลังไฟ ${m} นาที`):(m<1?'Power':`Power, last ${m} min`)})():T(live()?'Collecting':''));
  if(!ok){U.setAttribute('d','');C.setAttribute('d','');return}
  const t0=P[0].t,w=P[P.length-1].t-t0,mx=Math.max(5,...P.map(o=>Math.abs(o.kw))),f=g=>'M0 40'+P.map(o=>'L'+((o.t-t0)/w*200).toFixed(1)+' '+(40-g(o.kw)/mx*38).toFixed(1)).join('')+'L200 40Z';
  U.setAttribute('d',f(v=>Math.max(0,v)));C.setAttribute('d',f(v=>Math.min(0,v)))}
/* internal resistance of each block: a worn block has a clearly higher bar */
function resist(on){
  const a=on&&s.ir&&s.ir.length===14?s.ir:null,ax=[...$('hvmAx').children],pk=$('hvmPick'),th=LANG==='th';cls($('hvmDl'),'hvm-dl hide');
  if(!a){cls(bars,'hvm-bars wait');B.forEach(b=>cls(b,'hvm-b'));ax.forEach(e=>put(e,''));put(pk,T(on?'Reading block resistance…':'Connect to read the 14 battery blocks.'));return}
  cls(bars,'hvm-bars');const mx=Math.max(...a),av=a.reduce((x,y)=>x+y)/14,ih=a.indexOf(mx),top=Math.max(20,Math.ceil(mx*1.1/10)*10),k=pick>=0?pick:ih,df=Math.round((a[k]/av-1)*100);
  ax.forEach((e,i)=>put(e,String(Math.round(top*(2-i)/2))));bars.style.setProperty('--avg',(av/top*100).toFixed(1));
  B.forEach((b,i)=>{b.style.setProperty('--h',(a[i]/top).toFixed(3));cls(b,'hvm-b'+(a[i]>av*1.25?' lo':'')+(i===pick?' on':''))});
  const h=(pick>=0?(th?'ก้อน ':'Block '):'<span class="w">'+(th?'สูงสุด ':'Highest ')+'</span>')+`<b>${String(k+1).padStart(2,'0')}</b>  <b>${a[k]} mΩ</b><span class="x">, ${Math.abs(df)}% ${df<0?(th?'ต่ำกว่าเฉลี่ย':'below average'):(th?'สูงกว่าเฉลี่ย':'above average')}</span>`;
  if(pk.innerHTML!==h)pk.innerHTML=h}
function blocks(on){
  if(view==='r')return resist(on);
  const a=on&&s.blocks&&s.blocks.length===14?s.blocks:null,ax=[...$('hvmAx').children],pk=$('hvmPick'),th=LANG==='th';
  if(!a){cls(bars,'hvm-bars wait');B.forEach(b=>cls(b,'hvm-b'));ax.forEach(e=>put(e,''));put($('hvmDelta'),'–');put($('hvmVerd'),'');cls($('hvmDl'),'hvm-dl');put(pk,T(on?'Reading the 14 battery blocks…':'Connect to read the 14 battery blocks.'));return}
  cls(bars,'hvm-bars');const mn=Math.min(...a),mx=Math.max(...a),av=a.reduce((x,y)=>x+y)/14,d=Math.round((mx-mn)*100)/100,il=a.indexOf(mn),lo=Math.floor((mn-.15)/.2)*.2,sp=Math.max(.8,Math.ceil((mx+.03-lo)/.2-1e-6)*.2);
  ax.forEach((e,i)=>put(e,(lo+sp*(2-i)/2).toFixed(1)));bars.style.setProperty('--avg',((av-lo)/sp*100).toFixed(1));
  B.forEach((b,i)=>{b.style.setProperty('--h',Math.max(.03,(a[i]-lo)/sp).toFixed(3));cls(b,'hvm-b'+(i===il&&d>=.1?' lo':'')+(i===pick?' on':''))});
  const load=Math.abs(s.current||0)>15;put($('hvmDelta'),d.toFixed(2));put($('hvmVerd'),T(d<.3?'Even':load?'Check when parked':'Uneven'));cls($('hvmDl'),'hvm-dl '+(d<.3?'ok':load?'':d<.6?'mid':'bad'));
  const k=pick>=0?pick:il,df=a[k]-av,no=String(k+1).padStart(2,'0'),h=(pick>=0?(th?'ก้อน ':'Block '):'<span class="w">'+(th?'อ่อนสุด ':'Weakest ')+'</span>')+`<b>${no}</b>  <b>${a[k].toFixed(2)} V</b><span class="x">, ${Math.abs(df).toFixed(2)} V ${df<0?(th?'ต่ำกว่าเฉลี่ย':'below average'):(th?'สูงกว่าเฉลี่ย':'above average')}</span>`;
  if(pk.innerHTML!==h)pk.innerHTML=h}

function hvmUpd(d){
  keep();if(cur!=='hv')return;const on=live();document.body.classList.toggle('live',on);d=d||derive();
  const m=on?(HM_MODE[d.flow.mode]||HM_MODE.READY):['Not connected','mut'],ready=on&&m===HM_MODE.READY;
  HV.style.setProperty('--mc','var(--'+(ready?'regen':m[1])+')');put($('hvmMode'),T(ready?'READY':m[0]));
  const n=new Date();put($('hvmClock'),String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0'));
  const soc=on?s.soc:null,f=soc==null?0:Math.max(0,Math.min(1,soc/100));put($('hvmSoc'),show('soc',soc));arc.style.strokeDasharray=arcG.style.strokeDasharray=(f*100).toFixed(1)+' 1000';
  arc.style.opacity=soc==null?0:1;arcG.style.opacity=soc==null?0:'';cls($('hvmSoc').closest('button'),'hvm-soc '+lvl('soc',soc));
  [...$('hvmCells').children].forEach((c,i)=>c.classList.toggle('on',soc!=null&&soc>=i*20+8));put($('hvmSocSub'),on?T('Normal 40–80%'):'');
  const w=on?d.flow:{E:0,B:0,W:0},kw=on&&d.kw!=null?d.kw:null;X.dataset.b=w.B||0;X.dataset.e=w.E?1:0;X.dataset.w=w.W||0;
  {const f=flowKw(d,on),lab=(e,t,v,c)=>{e.classList.toggle('on',v!=null);e.classList.toggle('c',!!c);if(v!=null){put(e.children[0],t);put(e.children[1],(c?'':'≈ ')+kwT(v))}};flowSet(flHv,f);wheels(on?s.speed:0);
    lab($('hvxE'),T('Engine'),f.en);lab($('hvxW'),f.brake?T('From braking'):T('To the wheels'),f.w&&f.known&&(f.brake||!f.e||f.en!=null)?f.w:null,f.brake)}
  const dir=kw==null?'':kw<-.5?'c':kw>.5?'u':'';put($('hvmKw'),kw==null?'–':kw.toFixed(1));cls($('hvmKw'),dir);put($('hvmV'),on&&s.packV?s.packV.toFixed(1):'–');put($('hvmA'),on&&s.current!=null?s.current.toFixed(1):'–');
  cls($('hvmBar'),kw!=null&&kw<0?'c':'');$('hvmBar').style.transform='scaleX('+Math.sqrt(Math.min(1,Math.abs(kw||0)/30)).toFixed(3)+')';   // marks at 5 and 20 kW, full at 30
  if(on&&Date.now()-blkAsk>5000){blkAsk=Date.now();blockReq=true}
  blocks(on);verdict(on);trend();
  LIST.forEach(k=>{const v=on?R[k].g():null,r=R[k],q=rows[k];put(q.b,show(k,v));put(q.u,r.t?TU():r.u);q.e.classList.toggle('none',v==null);['warn','bad'].forEach(c=>q.e.classList.toggle(c,lvl(k,v)===c));
    if(v!=null)q.e.style.setProperty('--p',Math.max(0,Math.min(100,(v-r.lo)/(r.hi-r.lo)*100)).toFixed(1)+'%')});
  detail()}

/* inverter and motor temperatures, every 10 s while connected (Gen 3 hybrid ECU 7E2: 2170/2171 inverters, 2161/2162 MG1/MG2). The phone in the car shares them with the head unit */
LIVE_KEYS.push('mgT');
const P_T1=b=>{const v=b[0]-40;return v>-30&&v<180?[v]:null};
let mgBusy=false,mgAt=0;
async function readMG(){
  if(!running||mirror||mgBusy||Date.now()-mgAt<10000)return;mgAt=Date.now();
  if(isDemo){const l=Math.min(1,Math.abs(s.current||0)/60),c=Math.min(60,s.coolant??40);s.mgT=[34+l*14,35+l*16,c+4+l*10,c+9+l*14].map(Math.round);return}
  if(!elm)return;mgBusy=true;
  try{const o=[];for(const c of['2170','2171','2161','2162']){await rdArr('t'+c,'7E2',c,P_T1);o.push(s['t'+c]?s['t'+c][0]:null)}
    s.mgT=o.some(v=>v!=null)?o:null}finally{mgBusy=false}
}
window.__readMG=()=>{mgAt=0;return readMG()};
setInterval(readMG,2000);
window.hvmUpd=hvmUpd;
{const base=window.renderLive;window.renderLive=d=>{d=d||derive();base(d);hvmUpd(d)}}
{const base=window.showTab;window.showTab=t=>{base(t);document.documentElement.classList.toggle('hvd',t==='hv');openK(null);if(t==='hv'){blkAsk=0;hvmUpd()}}}
setInterval(()=>{if(cur==='hv'&&!live())hvmUpd()},3000);
trTree(HV);
}
