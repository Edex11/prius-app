(function () {
  'use strict';
  var doc = document, body = doc.body, S = function () { return Link.s; }, KM = .621371, TANK = 45;
  function $(i) { return doc.getElementById(i); }
  function el(t, c, x) { var e = doc.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, h) { if (e._h !== h) { e._h = h; e.innerHTML = h; } }            // numbers and fixed words only
  function txt(e, h) { h = String(h); if (e.textContent !== h) e.textContent = h; }
  function n0(v) { return v == null ? '–' : String(Math.round(v)); }
  function n1(v) { return v == null ? '–' : (Math.abs(v) < .05 ? 0 : v).toFixed(1).replace('-', '\u2212'); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  /* ---------- saved on this device ---------- */
  var cfg = { theme: 'dark', scene: 'city', paint: 'white', draw: 'auto', dist: 'km', tire: 'psi', temp: 'C', low: 30, sway: 'on', trips: [], mine: null };
  try { var o0 = JSON.parse(localStorage.getItem('flow1') || '{}'); for (var k0 in o0) cfg[k0] = o0[k0]; } catch (e) {}
  function save() { try { localStorage.setItem('flow1', JSON.stringify(cfg)); } catch (e) {} }
  var mi = function () { return cfg.dist === 'mi'; }, U = function () { return mi() ? 'mi' : 'km'; };
  function D(km) { return mi() ? km * KM : km; } function C(c) { return c == null ? null : cfg.temp === 'F' ? c * 1.8 + 32 : c; }
  function P(kpa) { return cfg.tire === 'psi' ? kpa * .145038 : cfg.tire === 'bar' ? kpa / 100 : kpa; } function Pt(kpa) { return P(kpa).toFixed(cfg.tire === 'bar' ? 1 : 0); }
  function eco(kmpl) { return kmpl == null ? '–' : !isFinite(kmpl) || kmpl > 99.9 ? '99.9' : (mi() ? kmpl * 2.35215 : kmpl).toFixed(1); }

  /* ---------- what the readings mean ---------- */
  var MODE = {
    ready: ['Ready', 'Engine off', [.62, .72, .76], '#9fb4bc'], ev: ['EV', 'Engine off', [.2, .92, .58], '#38e694'], regen: ['Recharging', 'Braking fills the battery', [.15, .86, .84], '#2fdcd6'],
    both: ['Hybrid', 'Engine and battery together', [.36, .66, 1], '#5cadff'], engine: ['Engine', 'Engine drives the car', [1, .55, .22], '#ff9c45'], charge: ['Charging', 'Engine fills the battery', [1, .8, .22], '#ffd047'], off: ['', '', [.5, .62, .68], '#8fa5ae']
  };
  function read() {
    var s = S(), d = { v: s.speed, on: Link.state === 'live' && s.speed != null }, volts = s.blocks ? s.blocks.reduce(function (a, b) { return a + b; }, 0) : 207;
    d.volts = s.blocks ? volts : null; d.eng = s.rpm != null && s.rpm > 400; d.kw = s.amps == null ? null : volts * s.amps / 1000;
    d.lph = d.eng ? (s.maf || 0) * 3600 / (14.7 * 745) : s.rpm == null ? null : 0;
    d.ek = d.eng ? Math.min(73, (d.lph || 0) * 3.05) : 0;                         // engine kW, estimated: petrol 8.9 kWh a litre, about a third reaches the shaft
    var mv = (s.speed || 0) > 1, dis = s.amps > 2, chg = s.amps < -2, coast = d.eng && chg && s.maf != null && s.maf < 1.5; d.mv = mv;
    d.mode = !d.on ? 'off' : d.eng && !coast ? (chg ? 'charge' : mv && dis ? 'both' : 'engine') : mv ? (chg ? 'regen' : 'ev') : 'ready';
    d.b = !d.on ? 0 : dis ? 1 : chg ? -1 : 0; d.w = !mv || !d.on ? 0 : d.mode === 'regen' ? -1 : 1; d.e = d.on && d.eng && !coast; return d;
  }

  /* ---------- trip ---------- */
  var T, hist = [], lastT = 0, was = null, before = [], demoLine = [];
  function fresh() { T = { at: Date.now(), t: 0, km: 0, fuel: 0, out: 0, back: 0, ev: 0, max: 0, run: 0, starts: 0, pk: 0, pf: 0, pd: null, m: {}, rib: [] }; hist = []; was = null; lastT = 0; }
  function kmpl(t) { return t.fuel > .001 ? t.km / t.fuel : t.km > .05 ? Infinity : null; }
  // standing still is held apart: a stop under 5 minutes (a red light) joins the drive when the car moves again, anything else is parked time
  function add(o, d, dt) { o.t += dt; if (d.lph) o.fuel += d.lph * dt / 3600; if (d.eng) o.run = (o.run || 0) + dt; var c = LET[d.mode], R = o.rib || (o.rib = []), e = R[R.length - 1]; o.m = o.m || {}; o.m[c] = (o.m[c] || 0) + dt; if (e && e[0] === c) e[1] += dt; else R.push([c, dt]); if (R.length > 900) o.rib = squeeze(R); }
  function parked(t) { var p = t.pd; if (p) { t.pk = (t.pk || 0) + p.t; t.pf = (t.pf || 0) + p.fuel; t.pd = null; } }
  function joined(t) { var p = t.pd; if (!p) return; if (t.t < .5 || p.t >= 300) return parked(t); t.t += p.t; t.fuel += p.fuel; t.run = (t.run || 0) + p.run; Object.keys(p.m).forEach(function (k) { t.m[k] = (t.m[k] || 0) + p.m[k]; }); p.rib.forEach(function (x) { var e = t.rib[t.rib.length - 1]; if (e && e[0] === x[0]) e[1] += x[1]; else t.rib.push(x); }); t.pd = null; }
  var FAIR = 2;                                                             // km: under this the km/L says more about the warm-up than about the drive
  // fuel and distance of every drive by month, kept after old drives leave the list. Each drive keeps the fuel price of its day
  function used(t) { return t.fuel + (t.pf || 0) + (t.pd ? t.pd.fuel : 0); }
  function bank(t) { var d = new Date(t.at), k = d.getFullYear() + '-' + pad(d.getMonth() + 1), m = cfg.mon[k] || (cfg.mon[k] = { km: 0, fuel: 0, cost: 0, un: 0 }), f = used(t), p = t.pr || cfg.price; m.km += t.km; m.fuel += f; if (p) { m.cost += f * p; t.pr = p; } else m.un += f; }
  if (!cfg.mon) { cfg.mon = {}; cfg.trips.forEach(bank); }
  function endTrip() { parked(T); if (!Link.demo && (T.km > 0 || T.pf > 0)) { bank(T); if (cfg.odo != null) cfg.odo += T.km; } if (T.km >= .2 && !Link.demo) { T.rib = squeeze(T.rib); cfg.trips.unshift(T); cfg.trips.length = Math.min(60, cfg.trips.length); } cfg.cur = null; save(); fresh(); }
  fresh(); if (cfg.cur) { if (Date.now() - cfg.cur.seen < 180000) T = cfg.cur; else { T = cfg.cur; endTrip(); } }
  // what powered the car, as short runs: [mode letter, seconds]
  var LET = { ready: 'r', ev: 'e', regen: 'b', both: 'h', engine: 'g', charge: 'c' }, COL = { r: '#4a5a62', e: '#38e694', b: '#2fdcd6', h: '#5cadff', g: '#ff9c45', c: '#ffd047' }, NAME = { e: 'EV', b: 'Braking', h: 'Hybrid', g: 'Engine', c: 'Charging' };
  function squeeze(a) { var tot = 0, o = []; a.forEach(function (x) { tot += x[1]; }); var min = tot / 120; a.forEach(function (x) { var l = o[o.length - 1]; if (l && (l[0] === x[0] || x[1] < min)) l[1] += x[1]; else o.push([x[0], x[1]]); }); return o.map(function (x) { return [x[0], Math.round(x[1])]; }); }
  function ribbon(cv, a, secs) {
    var q = Math.min(devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * q), H = Math.round(cv.clientHeight * q), g = cv.getContext('2d'), tot = 0, x = W; if (!W) return; if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H; g.clearRect(0, 0, W, H); g.fillStyle = lit ? 'rgba(10,30,35,.14)' : 'rgba(255,255,255,.1)'; g.fillRect(0, 0, W, H);
    a.forEach(function (p) { tot += p[1]; }); var k = W / (secs || tot || 1); for (var i = a.length - 1; i >= 0 && x > 0; i--) { var w = a[i][1] * k; g.fillStyle = COL[a[i][0]]; g.fillRect(x - w, 0, w + .6, H); x -= w; }
  }
  function key(m) { var tot = 0; Object.keys(NAME).forEach(function (k) { tot += m[k] || 0; }); return !tot ? '' : Object.keys(NAME).filter(function (k) { return m[k] / tot >= .01; }).map(function (k) { return '<span><i style="background:' + COL[k] + '"></i>' + NAME[k] + ' ' + Math.round(m[k] / tot * 100) + '%</span>'; }).join(''); }
  // where the engine tends to start: the battery power just before it did, middle value of the last dozen times
  function line() { var a = (Link.demo ? demoLine : cfg.line || []).slice().sort(function (x, y) { return x - y; }); return a.length < (Link.demo ? 2 : 3) ? null : a[a.length >> 1]; }
  function learn(d) {
    var s = S(), n = Date.now(); if (was === false && d.eng) { T.starts = (T.starts || 0) + 1; var a = before.filter(function (b) { return n - b[0] < 2500; }).map(function (b) { return b[1]; }), top = a.length ? Math.max.apply(0, a) : 0;
      if (top > 5 && d.v > 8 && d.v < 68 && (s.coolant || 0) > (Link.demo ? 0 : 55) && s.soc > 45) { var l = Link.demo ? demoLine : (cfg.line = cfg.line || []); l.push(Math.round(top * 10) / 10); while (l.length > 12) l.shift(); if (!Link.demo) save(); } }
    if (!d.eng && d.kw != null) { before.push([n, d.kw]); while (n - before[0][0] > 4000) before.shift(); } was = d.eng;
  }
  function count(d) {
    var n = Date.now(), dt = lastT ? Math.min(3, (n - lastT) / 1000) : 0; lastT = n; if (!d.on || !dt) return; if (Flow.more) Flow.more.tick(d); var km = d.v * dt / 3600; T.km += km; T.max = Math.max(T.max, d.v); if (d.mv && !d.e) T.ev += km; learn(d);
    if (d.mv) { joined(T); add(T, d, dt); } else add(T.pd || (T.pd = { t: 0, fuel: 0, run: 0, m: {}, rib: [] }), d, dt);
    if (d.kw != null) { if (d.kw > 0) T.out += d.kw * dt / 3.6; else if (d.mode === 'regen') T.back -= d.kw * dt / 3.6; if (!hist.length || n - hist[hist.length - 1][0] > 1000) { hist.push([n, d.kw]); while (hist.length && n - hist[0][0] > 300000) hist.shift(); } }
    if (!Link.demo && n - (cfg.cur && cfg.cur.seen || 0) > 15000) { cfg.cur = T; T.seen = n; save(); }
  }

  /* ---------- screens ---------- */
  var IC = { flow: 'M13 3L6 13.500h5L10.500 21 18 10.500h-5z', battery: 'M3 8h15v9H3zM21 11v3M7 11v3M10.500 11v3M14 11v3', trip: 'M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7', setup: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' }, page = 'flow';
  [['flow', 'Flow'], ['battery', 'Battery'], ['trip', 'Trip'], ['setup', 'Setup']].forEach(function (p) { var b = el('button'); b.type = 'button'; b.dataset.p = p[0]; b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + IC[p[0]] + '"/></svg>'; b.appendChild(el('span', '', p[1])); b.onclick = function () { go(p[0]); }; $('nav').appendChild(b); });
  function go(p) { page = p; body.dataset.page = p; if (p !== 'flow' && !$('fin').hidden) unfin(); [].forEach.call($('nav').children, function (b) { b.classList.toggle('on', b.dataset.p === p); }); if (p === 'setup') { setup(); if (Flow.more) Flow.more.list(); } show(); kick(); }

  var ARC = 247.4, ARCS = 410;                                                    // lengths of the half power arc and the speed arc
  function arc(e, len, f) { e.style.strokeDasharray = Math.max(.01, f * len).toFixed(1) + ' 2000'; }
  function r(l, b, s) { return '<div class="r"><span>' + l + '</span><b>' + b + '</b>' + (s ? '<em>' + s + '</em>' : '') + '</div>'; }
  // the row of readings: each cell is changed by itself, so the power bar can glide
  function cells(a) { var h = $('strip'); if (!h._c || h._c[0].parentNode !== h) { h.innerHTML = ''; h._h = null; h._c = a.map(function () { var e = el('div', 'r'); h.appendChild(e); return e; }); h._c[1].id = 'pf'; h._c[1].innerHTML = '<span><em></em><em></em></span><div class="mix"><i><b></b></i><i><b></b></i></div><em><em></em><em></em></em>'; } a.forEach(function (x, i) { if (x) put(h._c[i], x.slice(15, -6)); }); }
  // how far the fuel lasts, worked out like the clean Prius app does: 1.5 L kept back, this trip's average after 8 km, 20.5 km/L before that
  function reach(l) {
    if (l == null) return 'Reading'; var k = kmpl(T), km = Math.max(0, l - 1.5) * (k && isFinite(k) && T.km > 8 ? Math.min(35, Math.max(12, k)) : 20.5), t = Math.round(D(km) / 5) * 5 + ' ' + U() + ' left';
    return km < 80 ? '<span class="bad">' + t + '</span>' : km < 160 ? '<span class="warn">' + t + '</span>' : t;
  }
  // where the power comes from (engine and battery), or where the engine's power goes when it also fills the battery
  function split(d) {
    var e = $('pf'), t = e.children, q = t[1].children, k = d.kw || 0, A = 0, B = 0, a = '', b = '', c = '', l = null, z;
    if (!d.on) { a = 'Power'; l = '–'; } else if (d.e && k < -.3) { A = Math.max(0, d.ek + k); B = -k; a = 'Wheels'; b = 'Battery'; c = 'fill'; if (A < .5) { A = 0; a = ''; l = 'Engine fills it'; } } else if (d.e && k > .3) { A = d.ek; B = k; a = 'Engine'; b = 'Battery'; }
    else if (d.e) { A = d.ek; a = 'Engine'; l = 'All engine'; } else if (k < -.3) { B = -k; b = 'Into battery'; c = 'fill'; l = d.mv ? 'Slowing down' : 'Charging'; } else if (k > .3) { B = k; b = 'Battery'; l = 'All battery'; } else { a = 'Power'; l = 'Resting'; }
    z = A + B; var p = z > .05 ? Math.round(A / z * 100) : 0, w = z > .05 ? 100 - p : 0; if (A && B) { p = Math.max(4, Math.min(96, p)); w = 100 - p; }
    var n = function (v, o) { return (v < 9.95 ? v.toFixed(1) : Math.round(v)) + (o < 55 ? '' : ' kW'); };
    e.className = 'r ' + c + (A && B ? ' two' : A || B ? '' : ' none'); txt(t[0].children[0], a); txt(t[0].children[1], b); q[0].style.width = p + '%'; q[1].style.width = w + '%'; txt(q[0].firstChild, p > 24 ? n(A, p) : ''); txt(q[1].firstChild, w > 24 ? n(B, w) : ''); txt(t[2].children[0], l || p + '%'); txt(t[2].children[1], l ? '' : w + '%'); e.setAttribute('aria-label', [a, b, l || p + '% ' + w + '%'].join(' '));
  }
  function sm(x) { return '<small>' + x + '</small>'; }
  function hm(s) { var m = Math.floor(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + pad(m % 60); }
  // tire pressures: the car's own, or the four numbers typed in by hand (kPa, front left, front right, rear left, rear right)
  var WH = ['Front left', 'Front right', 'Rear left', 'Rear right'];
  function tp() { return cfg.mine ? cfg.mine.p : S().tires; } function tt4() { return cfg.mine ? null : S().tireT; }
  function day(t) { var d = new Date(t); return d.getDate() + ' ' + 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]; }
  function lowTire() { var t = tp(); return t ? t.map(function (v) { return v * .145038 < cfg.low; }) : []; }
  var tintNow = '', ribAt = 0, part = '', partAt = 0, lastV = 0, endTint = [.2, .92, .58];
  // the last minute of power: engine as an amber area, battery as a line above (giving) or below (filling) the middle
  var mins = [], hiAt = 0, tab = false;
  function graph(d, live) {
    if (!live) { mins = []; hiAt = 0; } var n = Date.now(), c = $('his'); if (live && d.on && n - hiAt > 480) { hiAt = n; mins.push([n, d.kw || 0, d.ek || 0]); while (mins.length && n - mins[0][0] > 61000) mins.shift(); }
    var on = tab && page === 'flow' && !part && mins.length > 2; $('hisB').hidden = !on; if (!on) return; var q = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q), g = c.getContext('2d'); if (!w) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } g.clearRect(0, 0, w, h);
    var top = 12; mins.forEach(function (p) { top = Math.max(top, Math.abs(p[1]), p[2]); }); var m = h * .62, X = function (p) { return w - (n - p[0]) / 60000 * w; }, Y = function (v) { return v > 0 ? m - v / top * (m - 3 * q) : m - v / top * (h - m - 2 * q); };
    g.beginPath(); g.moveTo(X(mins[0]), m); mins.forEach(function (p) { g.lineTo(X(p), Y(p[2])); }); g.lineTo(X(mins[mins.length - 1]), m); g.fillStyle = 'rgba(255,156,69,.45)'; g.fill(); g.fillStyle = lit ? 'rgba(10,30,35,.4)' : 'rgba(255,255,255,.28)'; g.fillRect(0, m, w, Math.max(1, q * .5));
    g.lineWidth = 2 * q; g.lineJoin = g.lineCap = 'round'; for (var i = 1; i < mins.length; i++) { g.strokeStyle = mins[i][1] < -.4 ? (lit ? '#087a47' : '#38e694') : lit ? '#1660b8' : '#5cadff'; g.beginPath(); g.moveTo(X(mins[i - 1]), Y(mins[i - 1][1])); g.lineTo(X(mins[i]), Y(mins[i][1])); g.stroke(); }
  }
  var gNow = 0;
  // the lever moved: the marker slides to the new letter and the gear shows large for a moment
  var GN = { P: 'Park', R: 'Reverse', N: 'Neutral', D: 'Drive', B: 'Engine braking' }, shT;
  function shift(g) { g = g || ''; if (g === gNow) return; var old = gNow; gNow = g; var e = $('gear'); if (g) { e.className = 'g' + g; e.style.setProperty('--i', 'PRNDB'.indexOf(g)); }
    if (g && old && page === 'flow') { var b = $('shift'); b.className = 'g' + g; txt(b.firstChild, g); txt(b.lastChild, GN[g]); void b.offsetWidth; b.classList.add('go2'); clearTimeout(shT); shT = setTimeout(function () { b.className = ''; }, 1700); } e.hidden = !g; $('ends').classList.toggle('geared', !!g); e.setAttribute('aria-label', 'Gear ' + g); [].forEach.call(e.querySelectorAll('i'), function (i) { i.className = i.textContent === g ? 'on' : ''; }); }
  // the look: dark, light, or by the clock, and the place behind the car
  var lit = null, LC = { '#9fb4bc': '#52646b', '#38e694': '#087a47', '#2fdcd6': '#08787a', '#5cadff': '#1660b8', '#ff9c45': '#b04e00', '#ffd047': '#806000', '#8fa5ae': '#52646b' };
  function look() { View.paint(cfg.paint); var h = new Date().getHours(), l = cfg.theme === 'light' || cfg.theme === 'auto' && h >= 6 && h < 18; View.scene(cfg.scene, l ? 1 : 0); body.dataset.scene = cfg.scene; if (l === lit) return; lit = l; tintNow = ''; body.classList.toggle('light', l); doc.querySelector('meta[name=theme-color]').content = l ? '#eef2f3' : '#04080a'; ribAt = 0; }
  function show() {
    look(); var s = S(), d = read(), m = MODE[d.mode], live = Link.state === 'live', mc = lit ? LC[m[3]] : m[3]; $('app').classList.toggle('idle', Link.state === 'off' && !live);  $('app').classList.toggle('wait', Link.state === 'wait'); if (tintNow !== mc) doc.documentElement.style.setProperty('--c', tintNow = mc);
    graph(d, live); shift(d.on ? s.gear : null); View.set('rev', s.gear === 'R');
    $('mode').classList.toggle('ev', d.mode === 'ev' && !part);
    var end = !$('fin').hidden; View.tint(end ? endTint : m[2]); View.set('on', d.on || end); View.set('b', d.b); View.set('e', d.e ? 1 : 0); View.set('w', d.w); View.set('soc', s.soc || 0); View.set('v', d.on ? d.v : 0); View.set('kw', d.kw || 0); View.set('rpm', s.rpm || 0); View.set('fan', d.on ? s.fan || 0 : 0); View.set('brake', d.on && d.v < lastV - .4 && !d.e); if (d.on) lastV = d.v;
    var low = lowTire(), i = low.indexOf(true); $('tyre').hidden = i < 0; $('app').classList.toggle('lowt', i >= 0); if (i >= 0) txt($('tyre'), WH[i] + ' tire ' + Pt(tp()[i]) + ' ' + cfg.tire);
    if (page === 'flow') {
      txt($('spd').firstChild, d.on ? n0(D(d.v)) : '–'); txt($('spd').lastChild, mi() ? 'mph' : 'km/h'); txt($('mode').firstChild, m[0] || (live ? 'Reading the car' : Link.state === 'wait' ? 'Connecting' : '')); var ln = line(), warm = d.mode === 'ev' && ln && d.kw > ln * .82; txt($('mode').lastChild, warm ? 'Ease off to keep the engine off' : m[1]); $('lim').style.opacity = ln ? 1 : 0; if (ln) $('lim').style.transform = 'rotate(' + (Math.sqrt(Math.min(1, ln / 40)) * 135).toFixed(1) + 'deg)';
      txt($('kw').lastChild, 'kW'); txt($('kw').firstChild, d.kw == null ? '–' : Math.abs(d.kw).toFixed(1)); txt($('dir'), d.kw == null ? 'Battery power' : d.b > 0 ? 'out of the battery' : d.b < 0 ? 'into the battery' : 'battery resting');
      if (part) detail(s, d); else {
      var s1 = s.amps == null ? '–' : (s.amps > 0 ? '+' : '') + n0(s.amps).replace('-', '\u2212');
      cells([r('Hybrid battery', (d.volts ? n0(d.volts) : '–') + sm('V') + s1 + sm('A'), s.temps ? 'Pack ' + n0(C(Math.max(s.temps[1], s.temps[2], s.temps[3]))) + '°' : 'Pack –'), null,
        r('Fuel' + (s.fuel == null ? '' : ' ' + n0(Math.min(100, s.fuel / TANK * 100)) + '%'), (s.fuel == null ? '–' : n1(s.fuel)) + sm('L'), reach(s.fuel)), r('Coolant', n0(C(s.coolant)) + sm('°' + cfg.temp), s.coolant == null ? 'Reading' : s.coolant > 104 ? '<span class="bad">Too hot</span>' : s.coolant < 60 ? 'Warming up' : 'Normal'),
        r('This trip', D(T.km).toFixed(1) + sm(U()), T.km < FAIR && !Link.demo ? hm(T.t) : eco(kmpl(T)) + (mi() ? ' mpg' : ' km/L')), r('From braking', '<span class="dn">' + n0(T.back) + '</span>' + sm('Wh'), '<span class="up">' + n0(T.out) + ' Wh</span> used')]); split(d);
      }
      if (Date.now() - ribAt > 1500 || !T.rib || T.rib.length < 2 && !T.pd) { ribAt = Date.now(); ribbon($('rib'), (T.rib || []).concat(T.pd ? T.pd.rib : []), 600); }
      $('tBat').children[0].textContent = s.soc == null ? '' : Math.round(s.soc) + '%'; $('tBat').children[1].textContent = '';
      $('tEng').style.opacity = d.e && !port ? 1 : 0; $('tEng').children[0].textContent = d.e && !port ? '≈ ' + n0(d.ek) + ' kW' : ''; $('tEng').children[1].textContent = d.e && !port ? n0(s.rpm) + ' rpm' : ''; var eb = doc.querySelector('#parts [data-k=engine]'); if (eb) put(eb, 'Engine' + (port && d.e ? sm('≈ ' + n0(d.ek) + ' kW') : ''));      // upright, the engine's power is shown on its own button
      [].forEach.call(doc.querySelectorAll('.tag.w'), function (e, i) { var q = tp(), h = tt4(); put(e, q ? Pt(q[i]) + sm(cfg.tire) + (h && !port ? sm(' ' + n0(C(h[i])) + '°') : '') : ''); e.classList.toggle('low', !!low[i]); });
    }
    if (page === 'battery') battery(s, d); if (page === 'trip') trip(d);
  }
  /* ---------- one part, close up: the same places on the screen, filled with that part's own readings ---------- */
  var PART = { engine: 'Engine', motor: 'Motor', battery: 'Battery', tires: 'Tires' };
  Object.keys(PART).forEach(function (k) { var b = el('button', '', PART[k]); b.type = 'button'; b.dataset.k = k; b.onclick = function () { zoom(part === k ? '' : k); }; $('parts').appendChild(b); });
  function zoom(k) { part = k; partAt = Date.now(); View.look(k); $('app').className = $('app').className.replace(/ ?\b(zoom|engine|motor|battery|tires)\b/g, ''); if (k) { $('app').classList.add('zoom'); $('app').classList.add(k); } [].forEach.call($('parts').children, function (b) { b.classList.toggle('on', b.dataset.k === k); }); show(); kick(); }
  View.onTap(function (k) { if (Link.state !== 'live') return; zoom(k === part ? '' : k); });
  function detail(s, d) {
    var deg = '°' + cfg.temp, t = s.temps, h = t && Math.max(t[1], t[2], t[3]), big = '–', un = '', sub = '', ce;
    if (part === 'engine') { big = d.eng ? '≈ ' + n0(d.ek) : '0'; un = 'kW'; sub = d.eng ? 'Making power now' : 'Off, using no fuel'; ce = r('Turning at', n0(s.rpm) + sm('rpm')) + r('Fuel right now', d.lph == null ? '–' : d.lph.toFixed(1) + sm('L/h')) + r('Coolant', n0(C(s.coolant)) + sm(deg)) + r('Air in', s.maf == null ? '–' : n0(s.maf) + sm('g/s')) + r('Started', (T.starts || 0) + sm((T.starts || 0) === 1 ? 'time' : 'times'), 'this trip') + r('Running', T.t > 5 ? Math.round((T.run || 0) / T.t * 100) + sm('%') : '–', 'of this trip'); }
    if (part === 'motor') { big = d.kw == null ? '–' : Math.abs(d.kw).toFixed(1); un = 'kW'; sub = d.b > 0 ? 'from the battery' : d.b < 0 ? 'back to the battery' : 'battery resting'; ce = r('Doing', d.w < 0 ? 'Braking' : !d.mv ? 'Waiting' : 'Driving') + r('Motor', n0(C(s.tm)) + sm(deg)) + r('Generator', n0(C(s.tg)) + sm(deg)) + r('Inverter', n0(C(s.ti)) + sm(deg)) + r('Used', n0(T.out) + sm('Wh'), 'this trip') + r('From braking', n0(T.back) + sm('Wh'), 'this trip'); }
    if (part === 'battery') { var a = s.blocks, g = a ? Math.max.apply(0, a) - Math.min.apply(0, a) : null; big = s.soc == null ? '–' : s.soc.toFixed(0); un = '%'; sub = d.b > 0 ? 'Giving power' : d.b < 0 ? 'Charging' : 'Resting'; ce = r('Voltage', d.volts ? n0(d.volts) + sm('V') : '–') + r('Current', n0(s.amps).replace('-', '\u2212') + sm('A')) + r('Warmest', n0(C(h)) + sm(deg)) + r('Fan', n0(s.fan) + sm('%')) + r('Block gap', g == null ? '–' : g.toFixed(2) + sm('V'), g == null ? '' : g < .3 ? 'Even' : 'Check when parked') + r('Weakest', a ? 'Block ' + (a.indexOf(Math.min.apply(0, a)) + 1) : '–'); }
    if (part === 'tires') { var p = tp(), tt = tt4(), mn = p && Math.min.apply(0, p), low = lowTire(); big = p ? Pt(mn) : '–'; un = cfg.tire; sub = cfg.mine ? 'typed in ' + day(cfg.mine.at) : p ? 'lowest of the four' : 'Waiting for the sensors'; ce = WH.map(function (n, i) { return r(n, p ? (low[i] ? '<span class="bad">' : '<span>') + Pt(p[i]) + '</span>' + sm(cfg.tire) : '–', low[i] ? '<span class="bad">Add air</span>' : tt ? n0(C(tt[i])) + '°' : ''); }).join('') + r('Difference', p ? Pt(Math.max.apply(0, p) - mn) + sm(cfg.tire) : '–') + '<button type="button" class="alt tpb" data-tp="1">' + (cfg.mine ? 'Change' : 'Type my own') + '</button>'; }
    txt($('mode').firstChild, PART[part]); txt($('mode').lastChild, ''); txt($('kw').firstChild, big); txt($('kw').lastChild, un); txt($('dir'), sub); put($('strip'), ce);
  }

  /* ---------- the end of a drive ---------- */
  function finish(t) {
    if (!(t.km >= .2)) return; parked(t); var short = t.km < FAIR && !Link.demo, pk = t.pk || 0, e = kmpl(t), old = cfg.trips.slice(Link.demo ? 0 : 1).filter(function (x) { return x.km >= FAIR; }).slice(0, 20), f = 0, k = 0; old.forEach(function (x) { f += x.fuel; k += x.km; }); var av = f > .05 ? k / f : null, u = mi() ? ' mpg' : ' km/L', c = '';
    if (short) c = 'Under ' + D(FAIR).toFixed(mi() ? 1 : 0) + ' ' + U() + ' is too short for a fair' + u; else if (av && e) c = e >= av * 1.03 ? 'Better than your usual ' + eco(av) + u : e <= av * .97 ? 'Your usual is ' + eco(av) + u : 'Right at your usual ' + eco(av) + u;
    $('fT').textContent = Link.demo ? 'Demo drive finished' : 'Drive finished'; $('fB').firstChild.textContent = short ? D(t.km).toFixed(1) : eco(e); $('fB').lastChild.textContent = short ? U() : u.trim(); $('fC').textContent = c || (pk >= 60 ? 'Plus ' + Math.round(pk / 60) + ' min parked with the car on' : ''); $('fC').className = short ? 'mut' : '';
    var b = function (v, un, l) { return '<div><b>' + v + sm(un) + '</b><span>' + l + '</span></div>'; }; $('fL').innerHTML = (short ? '' : b(D(t.km).toFixed(1), U(), 'Distance')) + b(Math.max(1, Math.round(t.t / 60)), 'min', 'Driving') + (short ? b(Math.round(pk / 60), 'min', 'Parked') : '') + b(Math.round(t.ev / t.km * 100), '%', 'Engine off') + b(n0(t.back), 'Wh', 'From braking'); $('fK').innerHTML = key(t.m || {});
    var bigm = Object.keys(NAME).sort(function (x, y) { return ((t.m || {})[y] || 0) - ((t.m || {})[x] || 0); })[0]; Object.keys(LET).forEach(function (k) { if (LET[k] === bigm) endTint = MODE[k][2]; });
    zoom(''); page !== 'flow' && go('flow'); $('fin').hidden = false; $('app').classList.add('ending'); show(); ribbon($('fR'), t.rib || []); View.reveal(); kick();
  }
  function unfin() { $('fin').hidden = true; $('app').classList.remove('ending'); if (small) size(); show(); kick(); } $('fX').onclick = unfin;
  function li(l, b, u, hot) { return '<div class="li' + (hot ? ' hot' : '') + '"><span>' + l + '</span><b>' + b + (u ? sm(u) : '') + '</b></div>'; }
  var bars = []; for (var i0 = 0; i0 < 14; i0++) { var b0 = el('div', 'bar'); b0.innerHTML = '<u><i></i></u><b>–</b><span>' + (i0 + 1) + '</span>'; $('bars').appendChild(b0); bars.push(b0); }
  function battery(s, d) {
    var a = s.blocks, lo = a && Math.min.apply(0, a), hi = a && Math.max.apply(0, a), gap = a ? hi - lo : null, il = a ? a.indexOf(lo) : -1, base = a ? Math.floor((lo - .25) * 5) / 5 : 0, top = a ? Math.max(base + .8, hi + .05) : 1, busy = Math.abs(s.amps || 0) > 15;
    bars.forEach(function (b, i) { b.querySelector('i').style.transform = 'scaleY(' + (a ? ((a[i] - base) / (top - base)).toFixed(3) : 0) + ')'; txt(b.querySelector('b'), a ? a[i].toFixed(1) : '–'); b.classList.toggle('low', !!a && i === il && gap >= .3); });
    put($('bSay'), !a ? (Link.state === 'live' ? 'Reading the blocks.' : 'Connect to read the blocks.') : 'Weakest is <b>block ' + (il + 1) + '</b>, <b>' + gap.toFixed(2) + ' V</b> under the strongest. ' + (gap < .3 ? 'They are even.' : busy ? 'Check again when parked: hard use spreads them.' : gap < .6 ? 'A little uneven. Watch it.' : 'Uneven. Have the battery tested.'));
    var t = s.temps, mx = t && Math.max(t[1], t[2], t[3]), oh = s.ohm;
    put($('bList'), li('Charge', s.soc == null ? '–' : s.soc.toFixed(1), '%') + li('Voltage', d.volts ? d.volts.toFixed(1) : '–', 'V') + li('Current', s.amps == null ? '–' : n1(s.amps), 'A') + li('Warmest part', n0(C(mx)), '°' + cfg.temp, mx > 50) + li('Air going in', n0(C(t && t[0])), '°' + cfg.temp) + li('Fan', n0(s.fan), '%') +
      li('Highest resistance', oh ? Math.max.apply(0, oh) : '–', oh ? 'mΩ, block ' + (oh.indexOf(Math.max.apply(0, oh)) + 1) : '') + li('12 V battery', s.v12 == null ? '–' : s.v12.toFixed(1), 'V', s.v12 != null && s.v12 < 12.2));
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function trip() {
    put($('tM'), key(T.m || {})); var pk = (T.pk || 0) + (T.pd ? T.pd.t : 0), pf = (T.pf || 0) + (T.pd ? T.pd.fuel : 0);
    var c = function (b, u, l) { return '<div><b>' + b + sm(u) + '</b><span>' + l + '</span></div>'; }, ec = mi() ? 'mpg' : 'km/L';
    put($('tNow'), c(D(T.km).toFixed(1), U(), 'Distance') + c(Math.floor(T.t / 60), 'min', 'Driving' + (pk >= 60 ? ', ' + Math.floor(pk / 60) + ' parked' : '')) + c(T.km < FAIR && !Link.demo ? '–' : eco(kmpl(T)), ec, T.km < FAIR && !Link.demo ? 'After ' + D(FAIR).toFixed(mi() ? 1 : 0) + ' ' + U() : 'Average') + c(T.fuel.toFixed(2), 'L', 'Fuel' + (pf >= .005 ? ', +' + pf.toFixed(2) + ' parked' : '')) + c(T.km > .02 ? Math.round(T.ev / T.km * 100) : 0, '%', 'On battery') + c(n0(T.out), 'Wh', 'Battery used') + c(n0(T.back), 'Wh', 'From braking') + c(n0(D(T.max)), mi() ? 'mph' : 'km/h', 'Fastest'));
    put($('tOld'), cfg.trips.length ? cfg.trips.map(function (t) { var d = new Date(t.at); return '<div class="old"><div><b>' + d.getDate() + ' ' + MON[d.getMonth()] + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</b><span>' + hm(t.t) + '</span></div><div><b>' + D(t.km).toFixed(1) + ' ' + U() + '</b><span>' + (t.km < FAIR ? 'short drive' : eco(kmpl(t)) + ' ' + ec) + '</span></div></div>'; }).join('') : '<p class="mut">Your drives are listed here after the car turns off. Demo drives are not kept.</p>');
    var cv = $('graph'), q = Math.min(devicePixelRatio || 1, 2), W = cv.width = Math.round(cv.clientWidth * q), H = cv.height = Math.round(cv.clientHeight * q), g = cv.getContext('2d'), f = REM * q; if (!W) return;
    var mx = 10; hist.forEach(function (h) { mx = Math.max(mx, Math.abs(h[1])); }); mx = Math.ceil(mx / 10) * 10; var L = f * 2.4, mid = (H - f * 1.6) / 2, y = function (v) { return mid - v / mx * (mid - f * .7); }, now = Date.now(), x = function (t) { return W - (now - t) / 300000 * (W - L); };
    g.font = '500 ' + f + 'px Saira,sans-serif'; g.textBaseline = 'middle'; [mx, 0, -mx].forEach(function (v) { g.fillStyle = lit ? '#46565c' : '#a6b5ba'; g.textAlign = 'left'; g.fillText(v > 0 ? v + '' : v ? '\u2212' + mx : '0', 0, y(v)); g.fillStyle = lit ? 'rgba(10,30,35,.18)' : 'rgba(255,255,255,.14)'; g.fillRect(L, y(v), W, 1); });
    g.fillStyle = lit ? '#46565c' : '#a6b5ba'; g.fillText('Battery kW. Up: used. Down: charged', L, H - f * .55); g.textAlign = 'right'; g.fillText('now', W, H - f * .55);
    if (hist.length > 1) [[1, '#5cadff'], [-1, '#38e694']].forEach(function (k) { g.beginPath(); g.moveTo(x(hist[0][0]), y(0)); hist.forEach(function (h) { g.lineTo(x(h[0]), y(k[0] > 0 ? Math.max(0, h[1]) : Math.min(0, h[1]))); }); g.lineTo(x(hist[hist.length - 1][0]), y(0)); g.fillStyle = k[1]; g.fill(); });
  }
  $('tNew').onclick = function () { var t0 = T; endTrip(); show(); finish(t0); };

  /* ---------- setup and connection ---------- */
  function setup() {
    var h = $('opts'); h.innerHTML = ''; [['Distance', 'dist', [['km', 'km'], ['mi', 'miles']]], ['Tire pressure', 'tire', [['psi', 'psi'], ['bar', 'bar'], ['kPa', 'kPa']]], ['Temperature', 'temp', [['C', '°C'], ['F', '°F']]], ['Low tire warning (psi)', 'low', [[28, '28'], [30, '30'], [32, '32']]]].forEach(function (o) {
      var l = el('div', 'op'), g = el('div', 'sg'); l.appendChild(el('span', '', o[0])); o[2].forEach(function (v) { var b = el('button', cfg[o[1]] === v[0] ? 'on' : '', v[1]); b.type = 'button'; b.onclick = function () { cfg[o[1]] = v[0]; save(); setup(); show(); }; g.appendChild(b); }); l.appendChild(g); h.appendChild(l);
    });
    var q = el('div', 'op'), b1 = el('button', 'alt', cfg.mine ? 'My numbers, ' + day(cfg.mine.at) : 'From the car'); b1.type = 'button'; b1.id = 'tpGo'; b1.onclick = tpOpen; q.appendChild(el('span', '', 'Tire readings')); q.appendChild(b1); h.insertBefore(q, h.children[2]);
    var l = el('div', 'op'), g = el('div', 'sg'); l.appendChild(el('span', '', 'Graphics')); g.className = 'sg five'; [['auto', 'Auto']].concat(TOPL > 2 ? [['best', 'Best']] : []).concat([['full', 'Full'], ['light', 'Light'], ['fast', 'Fastest']]).forEach(function (v) { var b = el('button', cfg.draw === v[0] ? 'on' : '', v[1]); b.type = 'button'; b.onclick = function () { cfg.draw = v[0]; if (v[0] === 'auto') { cfg.lv = null; cfg.top = null; } save(); startLevel(); size(); setup(); }; g.appendChild(b); }); l.appendChild(g); h.insertBefore(l, h.firstChild);
    var sc = el('div', 'op'), sw = el('div'); sw.id = 'places'; [['city', 'City'], ['coast', 'Coast'], ['mountain', 'Mountain'], ['field', 'Fields'], ['studio', 'Studio']].forEach(function (v) { var b = el('button', cfg.scene === v[0] ? 'on' : ''); b.type = 'button'; b.dataset.s = v[0]; b.appendChild(el('u')); b.appendChild(el('span', '', v[1])); b.onclick = function () { cfg.scene = v[0]; save(); setup(); show(); }; sw.appendChild(b); }); sc.appendChild(el('span', '', 'Background')); sc.appendChild(sw); h.insertBefore(sc, h.firstChild);
    if (cfg.theme !== 'dark') { var pr = el('div', 'op'), pw = el('div'); pw.id = 'paints'; [['white', 'White'], ['silver', 'Silver'], ['red', 'Red'], ['blue', 'Blue'], ['black', 'Black']].forEach(function (v) { var b = el('button', cfg.paint === v[0] ? 'on' : ''); b.type = 'button'; b.dataset.c = v[0]; b.setAttribute('aria-label', v[1]); b.appendChild(el('u')); b.onclick = function () { cfg.paint = v[0]; save(); setup(); show(); }; pw.appendChild(b); }); pr.appendChild(el('span', '', 'Car color')); pr.appendChild(pw); h.insertBefore(pr, h.firstChild); }
    var th = el('div', 'op'), tg = el('div', 'sg'); th.appendChild(el('span', '', 'Theme')); [['dark', 'Dark'], ['light', 'Light'], ['auto', 'By time']].forEach(function (v) { var b = el('button', cfg.theme === v[0] ? 'on' : '', v[1]); b.type = 'button'; b.onclick = function () { cfg.theme = v[0]; save(); setup(); show(); }; tg.appendChild(b); }); th.appendChild(tg); h.insertBefore(th, h.firstChild);
    var n = el('p', 'mut'); n.id = 'spNow'; n.textContent = 'Now drawing: ' + ['fastest', 'light', 'full', 'best'][lv] + (fps ? ', about ' + fps + ' pictures a second' : '') + '. The full background needs Best. Pick Fastest if the screen feels slow.'; h.insertBefore(n, h.children[cfg.theme !== 'dark' ? 4 : 3]); linkShow();
  }
  /* ---------- typing in the tire pressures ---------- */
  var tpv = [];
  function tpStep() { return cfg.tire === 'psi' ? 1 : cfg.tire === 'bar' ? .1 : 5; } function tpDec() { return cfg.tire === 'bar' ? 1 : 0; } function toK(v) { return cfg.tire === 'psi' ? v / .145038 : cfg.tire === 'bar' ? v * 100 : v; }
  function tpOpen() {
    var now = tp() || [241, 241, 228, 228], h = $('tpG'); h.innerHTML = ''; tpv = [];
    WH.forEach(function (n, i) {
      var c = el('div', 'tpw'), a = el('button', '', '\u2212'), b = el('button', '', '+'), f = el('input'), r1 = el('div'); c.appendChild(el('label', '', n)).htmlFor = f.id = 'tp' + i; a.type = b.type = 'button'; a.setAttribute('aria-label', n + ' lower'); b.setAttribute('aria-label', n + ' higher');
      f.type = 'text'; f.inputMode = 'decimal'; f.maxLength = 5; f.autocomplete = 'off'; f.value = P(now[i]).toFixed(tpDec()); f.onfocus = function () { f.select(); }; f.oninput = tpCheck; f.onkeydown = function (e) { if (e.key === 'Enter') { if (i < 3) tpv[i + 1].focus(); else f.blur(); } };
      var mv = function (d) { return function () { var v = parseFloat(String(f.value).replace(',', '.')); f.value = Math.max(0, (isFinite(v) ? v : P(228)) + d * tpStep()).toFixed(tpDec()); tpCheck(); }; }; a.onclick = mv(-1); b.onclick = mv(1);
      r1.appendChild(a); r1.appendChild(f); r1.appendChild(b); c.appendChild(r1); h.appendChild(c); tpv.push(f);
    });
    $('tpCar').hidden = !cfg.mine; $('tpS').hidden = false; tpCheck();
  }
  function tpRead() { return tpv.map(function (f) { var v = toK(parseFloat(String(f.value).replace(',', '.'))); return v >= 68 && v <= 450 ? v : null; }); }
  function tpCheck() { var v = tpRead(), bad = v.indexOf(null); tpv.forEach(function (f, i) { f.classList.toggle('no', v[i] == null); }); $('tpOk').disabled = bad >= 0; txt($('tpSay'), bad >= 0 ? WH[bad] + ': type a number from ' + P(68.95).toFixed(tpDec()) + ' to ' + P(448.2).toFixed(tpDec()) + ' ' + cfg.tire + '.' : 'In ' + cfg.tire + ', from your tire gauge. The app shows these until you change them.'); }
  function tpClose() { $('tpS').hidden = true; if (doc.activeElement) doc.activeElement.blur(); scrollTo(0, 0); setup(); size(); setTimeout(size, 400); }
  $('tpOk').onclick = function () { var v = tpRead(); if (v.indexOf(null) >= 0) return; cfg.mine = { p: v, at: Date.now() }; save(); tpClose(); };
  $('tpCar').onclick = function () { cfg.mine = null; save(); tpClose(); }; $('tpX').onclick = tpClose;
  $('strip').addEventListener('click', function (e) { if (e.target.dataset && e.target.dataset.tp) tpOpen(); });
  var NOBT = 'This browser cannot use Bluetooth. On iPhone, open this page in the Bluefy app. On Android or a computer, use Chrome.';
  function linkShow() {
    var st = Link.state, live = st === 'live', msg = Link.msg === 'nobt' ? NOBT : Link.msg; $('link').className = live ? 'live' : st === 'wait' ? 'wait' : ''; txt($('link').lastChild, live ? Link.name : st === 'wait' ? msg : 'Connect');
    txt($('cSay'), live ? (Link.demo ? 'Playing a demo drive with a pretend Prius.' : 'Reading your Prius through ' + Link.name + '.') : msg || 'Plug in the adapter, turn the car to READY, then connect and pick IOS-Vlink.'); txt($('cGo'), live && !Link.demo ? 'Disconnect' : st === 'wait' ? 'Stop trying' : 'Connect'); txt($('cDemo'), live && Link.demo ? 'Stop demo' : 'Demo drive'); $('cDemo').hidden = live && !Link.demo;
    txt($('why'), st === 'off' && msg ? msg : 'See where your Prius gets its energy, live.');
  }
  function con() { if (Link.state === 'wait' || Link.state === 'live' && !Link.demo) Link.stop(); else { go('flow'); Link.quit = false; Link.connect(); } } function dem() { if (Link.state === 'live' && Link.demo) Link.stop(); else { go('flow'); Link.startDemo(); } }
  $('sCon').onclick = $('cGo').onclick = con; $('sDemo').onclick = $('cDemo').onclick = dem; $('link').onclick = function () { if (Link.state === 'off') con(); else go('setup'); }; $('tyre').onclick = function () { go('flow'); };
  $('copy').onclick = function () { if (PF) { var e = $('copySay'); e.style.cssText = 'white-space:pre-wrap;font-size:.98rem;color:#f3f7f7;overflow-wrap:anywhere'; txt(e, [Link.log[0], 'Drawing: level ' + lv + ', ' + fps + ' a second'].concat(Link.log.slice(1).slice(-22)).join('\n')); return; } var t = Link.log.join('\n') || 'Nothing yet', ok = function () { txt($('copySay'), 'Copied. Paste it to Claude.'); }, no = function () { var a = el('textarea'); a.value = t; body.appendChild(a); a.select(); try { doc.execCommand('copy'); ok(); } catch (e) { txt($('copySay'), 'This browser would not copy the log.'); } a.remove(); }; if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, no); else no(); };
  /* the adapter list, only in the Android app: browsers bring their own */
  var found = {}, PF = window.PF;
  function pick() { found = {}; $('pick').hidden = false; drawPick(); scan(); }
  function scan() { txt($('pkSay'), PF.bluetoothOn() ? PF.ios ? 'Searching. Turn the car to READY, then pick IOS-Vlink.' : 'Searching. Turn the car to READY. The iCar Pro is the name with Vlink in it.' : PF.ios ? 'Bluetooth is off. Turn it on in Control Center, then search again.' : 'Bluetooth is off on this screen. Open Bluetooth settings and turn it on.'); PF.look(true); }
  function shut() { $('pick').hidden = true; PF.look(false); }
  function drawPick() {
    var h = $('pkList'), like = function (a) { return /v-?link|obd|elm|vgate|icar|veepeak|scan/i.test(a.name) ? 0 : 1; }, l = Object.keys(found).map(function (k) { return found[k]; }).sort(function (a, b) { return like(a) - like(b) || (b.paired ? 1 : 0) - (a.paired ? 1 : 0) || (a.name < b.name ? -1 : 1); }), top = h.scrollTop; h.innerHTML = '';
    l.forEach(function (a) { var b = el('button', 'ad' + (like(a) ? '' : ' hit')); b.type = 'button'; b.appendChild(el('span', '', a.name)); b.appendChild(el('small', '', a.id.slice(0, 3) === 'le:' ? 'Direct' : a.paired ? 'Paired' : 'Nearby')); b.onclick = function () { shut(); go('flow'); Link.quit = false; Link.use({ id: a.id, name: a.name }); }; h.appendChild(b); }); h.scrollTop = top;
  }
  window.flowOn = function (k, d) {
    if (k === 'found') { found[d.id] = { id: d.id, name: d.name, paired: d.paired || !!(found[d.id] && found[d.id].paired) }; if (!$('pick').hidden) drawPick(); }
    else if (k === 'paired') { d.forEach(function (a) { found[a.id] = a; }); if (!$('pick').hidden) drawPick(); }
    else if (k === 'scanned') { if (PF.bluetoothOn()) txt($('pkSay'), Object.keys(found).some(function (k) { return /v-?link/i.test(found[k].name); }) ? 'Search finished. Pick the name with Vlink in it.' : Object.keys(found).length ? 'No iCar Pro found. It hides while ' + (PF.ios ? 'another phone or app is connected to it: close the other Prius app' : 'a phone is connected to it: close the Prius app on your iPhone or turn its Bluetooth off') + ', then search again.' : PF.ios ? 'Nothing found. Check that the adapter is plugged in and Bluetooth is allowed for Prius Flow, then search again.' : 'Nothing found. Check that the adapter is plugged in and location is on for this screen, then search again.'); }
    else if (k === 'show') { kick(); Link.auto(); } else Link.fromApp(k, d);
  };
  window.flowBack = function () { if (Flow.more && Flow.more.back()) return true; if (!$('pick').hidden) { shut(); return true; } if (!$('fin').hidden) { unfin(); return true; } if (page !== 'flow') { go('flow'); return true; } if (part) { zoom(''); return true; } return false; };
  if (PF) { $('pkX').onclick = shut; $('pkScan').onclick = scan; $('pkSet').onclick = function () { PF.bluetooth(); }; $('pkWifi').onclick = function () { shut(); go('flow'); Link.quit = false; Link.use({ id: 'ip:192.168.0.10:35000', name: 'Wi-Fi adapter' }); }; $('cPick').hidden = false; if (PF.ios) { $('pkWifi').hidden = true; txt($('pkSet'), 'iPhone settings'); } $('cPick').onclick = pick; txt($('copy'), 'Show the car log'); txt($('copySay'), 'If something fails or stays empty, show the log and send Claude a photo of it.'); try { Link.log.push(PF.about()); } catch (e) {} }

  var lock = null; function awake(on) { if (PF) { PF.awake(on); return; } if (on && navigator.wakeLock && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }).catch(function () {}); else if (!on && lock) { lock.release(); lock = null; } }
  var wasDemo = false, shown = 0;
  Link.on = function (k) {
    if (k === 'data') { count(read()); if (Date.now() - shown > [380, 220, 180, 120][lv]) { shown = Date.now(); show(); } kick(); }
    if (k === 'start') { unfin(); View.reveal(); if (Link.demo || wasDemo || !Link.back && T.t < 1) fresh(); wasDemo = Link.demo; lastT = 0; awake(true); }
    if (k === 'end') { var t0 = T; if (Link.demo) fresh(); else endTrip(); finish(t0); awake(false); }
    if (k === 'pick') pick();
    if (k === 'state') { linkShow(); show(); kick(); }
  };
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) { View.again(); setTimeout(View.again, 700); if (Link.state === 'live') awake(true); lastT = lastT ? Date.now() : 0; kick(); } });

  /* ---------- size ---------- */
  var port = false, small = false, REM = 16, cap = 2, seen = -1, lv = 2, GAP = [85, 44, 28, 0], fps = 0, TOPL = window.PF && !PF.ios ? 2 : 3;
  // drawing levels: 3 best, 2 full, 1 light, 0 lightest. Auto starts a car screen on light, then goes by how fast it really draws
  function level(n, keep) { lv = n; cap = n > 1 ? (window.PF && !PF.ios ? 1.25 : 2) : 1; View.level(n); $('app').classList.toggle('calm', n < 2); if (keep && cfg.draw === 'auto') { cfg.lv = n; save(); } }
  var trim = 0;                                                             // a tired tablet first gets fewer dots, then the next lower level
  function startLevel() { trim = 0; View.smooth(cfg.smooth !== 'off'); if (!cfg.g31) { cfg.g31 = 1; if (TOPL > 2) cfg.lv = cfg.top = null; } level(cfg.draw === 'best' ? TOPL : cfg.draw === 'full' ? 2 : cfg.draw === 'light' ? 1 : cfg.draw === 'fast' ? 0 : cfg.lv != null ? cfg.lv : window.PF ? PF.ios ? 3 : 1 : 2); }
  var tired = 0, wn = 0, wt = 0, lastRaw = 0, good = 0, bad = 0;
  function watch(now) {                                                   // the time between screen refreshes tells how hard the unit is working
    var g = now - lastRaw; lastRaw = now; if (g > 700 || g <= 0) return; wn++; wt += g; if (wn < 30) return; var a = wt / wn; wn = wt = 0; fps = Math.round(1000 / Math.max(a, GAP[lv]));
    var slow = GAP[3] ? 40 : 24; if (lv > 2 && a > slow) { if (++tired < 3) return; tired = 0; } else tired = 0;      // one slow moment is no reason to draw less
    if (lv > 2 && a > slow && View.smooth()) { View.smooth(false); return; } if (lv > 2 && a > slow && !trim) { trim = 1; cap = 1.4; size(); return; }
    if (cfg.draw !== 'auto') return; if (a > (lv > 2 ? slow : 36) && lv > 0) { good = 0; if (lv === 1 && !bad) { bad = 1; View.calm(true); return; } bad = 0; cfg.top = lv - 1; level(lv - 1, 1); size(); } else if (a < 21 && lv < TOPL && lv < (cfg.top == null ? TOPL : cfg.top)) { if (++good > 10) { good = 0; level(lv + 1, 1); size(); } } else good = 0;
  }
  function size() {
    if ((!$('tpS').hidden || !$('more').hidden) && doc.activeElement && doc.activeElement.tagName === 'INPUT') return;      // the keyboard is open: keep the layout
    var w = innerWidth, h = innerHeight; port = h > w; body.classList.toggle('night', lv > 2); small = Math.min(w, h) < 400 && Math.max(w, h) < 740; $('app').classList.toggle('sm', small);
    GAP[3] = small ? 28 : 0;                                              // a phone from before 2018: a steady 30 pictures a second keeps it cool
    REM = small ? port ? Math.min(w / 25, h / 45.9) : Math.min(h / 29.3, w / 50.5) : port ? Math.min(w / 25, h / 52) : Math.max(10.5, Math.min(h / 33, w / 62)); doc.documentElement.style.fontSize = REM + 'px'; $('app').classList.toggle('port', port); var hd = doc.querySelector('header'), nv = $('nav'); if (port && nv.parentNode === hd) $('app').appendChild(nv); else if (!port && nv.parentNode !== hd) hd.insertBefore(nv, hd.firstChild); tab = !port && w / h < 1.55; $('app').classList.toggle('tab', tab);
    var idle = $('app').classList.contains('idle'), a = w / h;
    if (port) View.size({ port: 1, max: cap, fit: Math.min(3, 2.62 * a * 1.04), x: 0, y: (.5 - (idle ? small && !$('fin').hidden ? .24 : .4 : (small ? 10.9 : 13) * REM / h)) * 2 });
    else View.size({ hole: idle ? null : small ? [(1.2 + 6.5) * REM / w, (3.6 + .6 + 6.6) * REM / h, 6.6 * REM / w] : [(1.2 + 7.5) * REM / w, (3.6 + 2.6 + 7.6) * REM / h, 7.6 * REM / w], max: cap, fit: Math.min(3.1, (tab ? 2.02 : 1.62) * a), x: idle ? (tab ? .14 : .24) : tab ? .12 : .1, y: tab ? (idle ? -.2 : -.1) : idle ? -.02 : .05 });
    show(); kick();
  }
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 100); });

  /* ---------- movement: one loop, asleep when nothing moves ---------- */
  var busy = false, lf = 0, nd = { p: 0, v: 0 }, still = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches, wasIdle = null, arcs = '';
  function kick() { if (!busy) { busy = true; lf = lastRaw = performance.now(); requestAnimationFrame(frame); } }
  function tagAt(e, x, y) { e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)'; }
  function frame(now) {
    if (doc.hidden) { busy = false; return; } watch(now); if (now - lf < GAP[lv]) { requestAnimationFrame(frame); return; } var gap = now - lf, dt = Math.min(.1, gap / 1000), mv = false; lf = now;
    var id = $('app').classList.contains('idle'); if (id !== wasIdle) { wasIdle = id; size(); }
    if (part && Date.now() - partAt > 20000 && (S().speed || 0) > 5) zoom('');
    if (page === 'flow') {
      mv = View.step(dt, still, gap);
      var d = read(), tp = Math.max(-1, Math.min(1, (d.kw || 0) / 40)), tv = d.on ? Math.min(1, d.v / 180) : 0, k = 1 - Math.exp(-dt * 6); nd.p += (tp - nd.p) * k; nd.v += (tv - nd.v) * k; if (Math.abs(tp - nd.p) + Math.abs(tv - nd.v) > .002) mv = true;
      var pw = $('pw'), aq = nd.p.toFixed(3) + nd.v.toFixed(3); if (aq !== arcs) { arcs = aq; pw.setAttribute('d', nd.p < 0 ? 'M120 15A105 105 0 0 0 45.700 194.300' : 'M120 15A105 105 0 0 1 194.300 194.300'); pw.style.stroke = nd.p < 0 ? 'var(--green)' : 'var(--blue)'; arc(pw, ARC, Math.sqrt(Math.abs(nd.p))); arc($('sp'), ARCS, nd.v); pw.style.opacity = Math.abs(nd.p) < .002 ? 0 : 1; }
      if (!id && seen !== View.view()) { seen = View.view();                        // labels move only when the view does
        var q = View.at([0, .78, 1.53]); tagAt($('tBat'), q[0], q[1] - REM * .3); q = View.at([0, .62, -2.26]); var mid = View.at([0, .62, 0])[0]; tagAt($('tEng'), port ? Math.min(innerWidth - REM * 3.8, q[0]) : q[0] + (q[0] < mid ? -1 : 1) * REM * 4.2, port ? View.at([0, 0, -2.2])[1] + REM * 3.9 : q[1]);
        [].forEach.call(doc.querySelectorAll('.tag.w'), function (e, i) { var h = View.HUB[i], p = View.at([h[0], .326, h[1]]), g = View.at([h[0], 0, h[1]]);
          if (View.near(i)) { var tx = p[0], ty0 = g[1] + REM * 1.5; if (port) { var db = $('dial').getBoundingClientRect(); if (Math.abs(tx - innerWidth / 2) < REM * 8.5) ty0 = Math.min(ty0, db.top - REM * .5); } var pb = port ? null : $('parts').getBoundingClientRect(); if (pb && ty0 > pb.top - REM * 1.2 && ty0 < pb.bottom + REM) tx = Math.max(tx, pb.right + REM * 4.6); tagAt(e, tx, ty0); e.style.setProperty('--s', '0px'); }
          else { var ty = View.at([h[0] * .8, h[1] < 0 ? 1.12 : 1.5, h[1]])[1] - REM * (port ? .2 : 1.5); if (port && part === 'tires') ty = Math.max(ty, $('dir').getBoundingClientRect().bottom + REM * .9); tagAt(e, small && !port && !part ? Math.min(p[0], innerWidth - REM * 15) : p[0], ty); e.style.setProperty('--s', Math.max(0, p[1] - ty - REM).toFixed(0) + 'px'); } });
      }
    }
    if (mv) requestAnimationFrame(frame); else busy = false;
  }
  window.Flow = { read: read, trip: function () { return T; }, cfg: cfg, line: line, low: lowTire, used: used, size: function () { size(); setTimeout(size, 400); }, help: { $: $, el: el, sm: sm, put: put, txt: txt, save: save, pad: pad, day: day, D: D, K: function (v) { return mi() ? v / KM : v; }, U: U, WH: WH, MON: MON } };
  $('app').classList.add('idle'); View.init($('car'), $('mov'), kick); startLevel();
  linkShow(); size(); go('flow'); View.reveal(); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(size);
  if (PF) setTimeout(function () { Link.auto(); }, 600);
})();
