/* Extras that live in Setup: coach, sounds and alerts, drive scores, battery history, fuel cost, service. Nothing here touches the main screen. */
(function () {
  'use strict';
  var F = window.Flow, cfg = F.cfg, H = F.help, doc = document, $ = H.$, el = H.el, sm = H.sm, put = H.put, txt = H.txt, save = H.save, PF = window.PF;
  var DEF = { snB: 'on', snC: 'on', snV: 'on', vol: 'mid', alert: 'voice', coach: 'off', price: null, odo: null, serv: {}, bat: [], al: [] };
  Object.keys(DEF).forEach(function (k) { if (cfg[k] === undefined) cfg[k] = DEF[k]; });

  /* ---------- sound, voice, vibration ---------- */
  var nat = !!(PF && PF.play), ctx = null, buf = {}, LOUD = { low: .3, mid: .65, high: 1 }, GAIN = { tap: .5, toggle: .5, back: .5, coach: .9, alert: 1, boot: .8 }, bootLeft = true;
  function bytes(n) { var s = atob(SND[n]), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  function wake() {
    if (nat) return; var A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ctx) { ctx = new A(); Object.keys(SND).forEach(function (n) { ctx.decodeAudioData(bytes(n), function (b) { buf[n] = b; if (n === 'boot') boot(); }, function () {}); }); }
    if (ctx.state !== 'running' && ctx.resume) { var p = ctx.resume(); if (p && p.then) p.then(boot, function () {}); }
  }
  function play(n) {
    var v = (LOUD[cfg.vol] || .65) * GAIN[n]; if (nat) { PF.play(n, v); return; } if (!ctx || ctx.state !== 'running' || !buf[n]) return;
    var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; g.gain.value = v; s.connect(g); g.connect(ctx.destination); s.start(); Sound.last = n;
  }
  // once per opening. A browser keeps quiet until the first touch, so there it plays on that touch
  function boot() { if (!bootLeft) return; if (cfg.snB !== 'on') { bootLeft = false; return; } if (nat || ctx && ctx.state === 'running' && buf.boot) { bootLeft = false; play('boot'); } }
  function buzz(k) { if (cfg.snV !== 'on') return; if (PF && PF.buzz) PF.buzz(k); else if (navigator.vibrate) try { navigator.vibrate(k === 'alert' ? [60, 80, 60] : 12); } catch (e) {} }
  function say(t) { if (PF && PF.say) { PF.say(t, LOUD[cfg.vol] || .65); return; } if (!window.speechSynthesis) return; var u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.volume = LOUD[cfg.vol] || .65; speechSynthesis.speak(u); }
  var Sound = window.Sound = { play: play, say: say, last: '' };
  if (nat) { if (PF.load) Object.keys(SND).forEach(function (n) { PF.load(n, SND[n]); }); setTimeout(boot, 350); } else wake();
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button'), first = bootLeft; wake(); if (!b || b.disabled) return; buzz('tap'); if (cfg.snC !== 'on' || first && !nat && cfg.snB === 'on') return;
    play(/^(mX|tpX|pkX|fX)$/.test(b.id) ? 'back' : b.parentNode && b.parentNode.classList.contains('sg') ? 'toggle' : 'tap');
  }, true);

  /* ---------- alerts: each one once a drive, only after it has lasted ---------- */
  var since = {};
  function hold(k, on, secs) { if (!on) { delete since[k]; return false; } var n = Date.now(); if (!since[k]) since[k] = n; return n - since[k] >= secs * 1000; }
  function alarm(k, text, again) {
    var T = F.trip(), n = Date.now(), s = T.said = T.said || {}; if (s[k] && !(again && n - s[k] > again * 60000)) return; s[k] = n; cfg.al.unshift({ at: n, m: text }); cfg.al.length = Math.min(12, cfg.al.length); save();
    if (cfg.alert === 'off') return; play('alert'); buzz('alert'); if (cfg.alert === 'voice') setTimeout(function () { say(text); }, 1100);
  }
  function alerts(s, d) {
    var low = F.low(), i = low.indexOf(true); if (hold('tire', i >= 0, 8)) alarm('tire', H.WH[i] + ' tire is low.');
    if (hold('hot', s.coolant > 104, 5)) alarm('hot', 'The engine is too hot. Stop when it is safe and let it cool.', 5);
    if (hold('fuel', s.fuel != null && s.fuel < 5.4, 30)) alarm('fuel', 'Fuel is low.');
    if (hold('v12', s.v12 != null && s.v12 < 12.2, 60)) alarm('v12', 'The 12 volt battery is weak.');
    if (hold('serv', dueNow().length > 0, 20) && Date.now() - (cfg.servSaid || 0) > 6048e5) { cfg.servSaid = Date.now(); alarm('serv', dueNow()[0] + ' is due.'); }
  }

  /* ---------- EV coach ---------- */
  var near = 0;
  function room(d) { var l = F.line(); return l == null ? null : { line: l, now: Math.max(0, d.kw || 0), left: l - Math.max(0, d.kw || 0) }; }
  function coachTick(d) { if (cfg.coach !== 'on') return; var c = room(d), n = Date.now(); if (c && d.mode === 'ev' && c.now > c.line * .82) { if (n - near > 8000) { near = n; play('coach'); buzz('tap'); } } }

  /* ---------- drive score ---------- */
  // speed is only compared between two fresh readings, so a slow adapter does not look like hard braking
  var pts = [], quiet = 0;
  function moves(d) {
    var n = Date.now(), T = F.trip(), p = pts[pts.length - 1]; if (T.hb == null) { if (T.km > .3) return; T.hb = T.hs = 0; } if (p && n - p[0] > 4000) pts = []; else if (p && p[1] === d.v && n - p[0] < 1200) return; pts.push([n, d.v]); while (pts.length > 2 && n - pts[1][0] >= 900) pts.shift();
    var a = pts[0], dt = (n - a[0]) / 1000; if (dt < .9 || n - quiet < 4000) return; var k = (d.v - a[1]) / dt; if (k < -10) { T.hb++; quiet = n; } else if (k > 8) { T.hs++; quiet = n; }
  }
  function score(t) {
    if (t.hb == null || t.km < 2) return null; var k = 10 / Math.max(8, t.km), c = function (v) { return Math.max(0, Math.min(1, v)); }, b = c(1 - t.hb * k / 5), s = c(1 - t.hs * k / 5), e = c(t.ev / t.km / .5);
    return { b: b, s: s, e: e, n: Math.max(1, Math.round((b * .4 + s * .2 + e * .4) * 10) / 2) };
  }
  function stars(n) { var o = '<span class="st" role="img" aria-label="' + n + ' of 5 stars">'; for (var i = 1; i <= 5; i++) o += '<i style="--f:' + Math.round(Math.max(0, Math.min(1, n - i + 1)) * 100) + '%"></i>'; return o + '</span>'; }

  /* ---------- battery history: one record a week ---------- */
  var lastB = null;
  function weekOf(t) { return Math.floor((t / 864e5 + 3) / 7); }
  function sample(s) {
    var a = s.blocks; if (!a || a === lastB || s.amps == null) return; lastB = a; var rest = Math.abs(s.amps) < 4, hard = s.amps > 35; if (!rest && !hard) return;
    var w = weekOf(Date.now()), L = cfg.bat, r = L[L.length - 1]; if (!r || r.w !== w) { L.push(r = { w: w, at: Date.now(), n: 0, ln: 0, r: zero(), l: zero() }); while (L.length > 156) L.shift(); }
    var m = 0; a.forEach(function (v) { m += v / 14; }); var k = rest ? 'r' : 'l', c = rest ? 'n' : 'ln'; r[c] = Math.min(4000, r[c] + 1); r[k] = r[k].map(function (v, i) { return +(v + (a[i] - m - v) / r[c]).toFixed(5); }); if (s.ohm) r.ohm = Math.max.apply(0, s.ohm);
  }
  function zero() { var a = []; for (var i = 0; i < 14; i++) a.push(0); return a; }
  function health() {
    var L = cfg.bat.filter(function (r) { return r.n >= 20; }), full = L.length && L.every(function (r) { return r.ln >= 20; }), k = full ? 'l' : 'r'; if (!L.length) return null;
    var z = L[L.length - 1], a = z[k], lo = Math.min.apply(0, a), i = a.indexOf(lo), gap = function (r) { return Math.max.apply(0, r[k]) - Math.min.apply(0, r[k]); }, f = L[0], wk = z.w - f.w, drop = f[k][i] - lo;
    return { L: L, k: k, now: a, first: f[k], i: i, gap: gap(z), gaps: L.map(gap), weeks: wk, drop: drop, bad: gap(z) >= .6, mid: gap(z) >= .3, worse: wk >= 4 && drop > .12 && gap(z) >= .2 };
  }

  /* ---------- fuel cost ---------- */
  function mk(t) { var d = new Date(t); return d.getFullYear() + '-' + H.pad(d.getMonth() + 1); }
  function month(k) { var m = (cfg.mon || {})[k] || { km: 0, fuel: 0, cost: 0, un: 0 }, T = F.trip(), o = { km: m.km, fuel: m.fuel, cost: m.cost + m.un * (cfg.price || 0) }; if (!Link.demo && mk(T.at) === k) { var f = F.used(T); o.km += T.km; o.fuel += f; o.cost += f * (cfg.price || 0); } return o; }
  function baht(v) { return v < 99.5 ? v.toFixed(v < 9.95 ? 2 : 1).replace(/\.0$/, '') : Math.round(v).toLocaleString('en-US'); }

  /* ---------- service ---------- */
  var SV = [['oil', 'Engine oil and filter', 10000, 6], ['fan', 'Battery fan filter cleaning', 10000, 12], ['cool', 'Engine coolant', 80000, 60], ['inv', 'Inverter coolant', 80000, 60]];
  function odo() { return cfg.odo == null ? null : cfg.odo + (Link.demo ? 0 : F.trip().km); }
  function serv(x) {
    var c = cfg.serv[x[0]] || {}, o = odo(), km = c.ekm || x[2], mo = c.emo || x[3], r = { c: c, km: km, mo: mo, st: 'none' }; if (c.at == null) return r;
    var d = new Date(c.at), dy = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + mo); d.setDate(Math.min(dy, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); r.by = d.getTime(); r.days = Math.ceil((r.by - Date.now()) / 864e5); r.left = o != null && c.odo != null ? c.odo + km - o : null;
    r.st = r.days <= 0 || r.left != null && r.left <= 0 ? 'due' : r.days <= 14 || r.left != null && r.left <= 500 ? 'soon' : 'ok'; r.f = Math.max(0, Math.min(1, Math.max(1 - r.days * 864e5 / (r.by - c.at), r.left == null ? 0 : 1 - r.left / km))); return r;
  }
  function dueNow() { return SV.filter(function (x) { return serv(x).st === 'due'; }).map(function (x) { return x[1]; }); }

  /* ---------- pages ---------- */
  var open = '', body, timer = 0, undo = {}, editing = '';
  function p(t, c) { return el('p', c || 'mut', t); }
  function sw(name, k, opts, after) { var l = el('div', 'op'), g = el('div', 'sg'); l.appendChild(el('span', '', name)); opts.forEach(function (v) { var b = el('button', cfg[k] === v[0] ? 'on' : '', v[1]); b.type = 'button'; b.setAttribute('aria-pressed', cfg[k] === v[0]); b.onclick = function () { cfg[k] = v[0]; save(); draw(); if (after) after(); }; g.appendChild(b); }); l.appendChild(g); return l; }
  var ONOFF = [['off', 'Off'], ['on', 'On']];
  function num(name, unit, v, step, dec, max, set) {
    var l = el('div', 'op num'), g = el('div', 'nb'), a = el('button', '', '\u2212'), b = el('button', '', '+'), f = el('input'), id = 'n' + name.replace(/\W/g, ''), lb = el('label', '', name); lb.htmlFor = f.id = id; f.type = 'text'; f.inputMode = 'decimal'; f.autocomplete = 'off'; f.maxLength = 8; f.value = v == null ? '' : (+v).toFixed(dec); f.placeholder = '–'; a.type = b.type = 'button'; a.setAttribute('aria-label', name + ' lower'); b.setAttribute('aria-label', name + ' higher');
    var get = function () { var x = parseFloat(f.value.replace(/,/g, '')); return isFinite(x) && x >= 0 && x <= max ? x : null; }, mv = function (d) { return function () { var x = Math.min(max, Math.max(0, (get() || 0) + d * step)); f.value = x.toFixed(dec); set(x); tick(); }; };
    a.onclick = mv(-1); b.onclick = mv(1); f.onfocus = function () { f.select(); }; f.oninput = function () { var x = get(); f.classList.toggle('no', x == null && f.value !== ''); if (x != null) { set(x); tick(); } }; f.onkeydown = function (e) { if (e.key === 'Enter') f.blur(); }; g.appendChild(a); g.appendChild(f); g.appendChild(b); l.appendChild(lb); g.appendChild(el('span', 'un', unit)); l.appendChild(g); return l;
  }
  var R = {};
  R.coach = ['EV coach', function () {
    body.appendChild(el('div', 'big')).id = 'cBig'; var b = body.appendChild(el('div', 'room')); b.id = 'cBar'; b.innerHTML = '<i></i><u></u>'; body.appendChild(p('')).id = 'cSayN'; body.appendChild(sw('Knock before the engine starts', 'coach', ONOFF, function () { if (cfg.coach === 'on') play('coach'); }));
    body.appendChild(p('Two soft knocks tell you to ease off the pedal. The app learns the point from your own drives, so it gets better with use. It works on every screen.'));
  }, function () {
    var d = F.read(), c = room(d), n = Link.demo ? 0 : (cfg.line || []).length, e = $('cBar'), T = F.trip(); if (!c) { put($('cBig'), '<b>' + Math.min(3, n) + sm('of 3') + '</b><span>engine starts learned</span>'); e.hidden = true; txt($('cSayN'), 'Drive with a warm engine. After it starts three times, the coach knows your car.'); return; }
    e.hidden = false; var ev = d.mode === 'ev' || d.mode === 'ready' || d.mode === 'regen', hot = d.mode === 'ev' && c.now > c.line * .82; put($('cBig'), !d.on ? '<b>' + c.line.toFixed(0) + sm('kW') + '</b><span>your engine usually starts here</span>' : d.eng ? '<b>Engine on</b><span>ease off under ' + c.line.toFixed(0) + ' kW to let it stop</span>' : '<b' + (hot ? ' class="warn"' : '') + '>' + Math.max(0, c.left).toFixed(1) + sm('kW') + '</b><span>' + (hot ? 'ease off now' : 'left before the engine starts') + '</span>');
    e.firstChild.style.width = Math.min(100, d.on && ev ? c.now / c.line * 84 : 0) + '%'; e.className = 'room' + (hot ? ' hot' : ''); txt($('cSayN'), d.on && T.km > .05 ? 'This trip: ' + Math.round(T.ev / T.km * 100) + '% of the distance with the engine off, ' + (T.starts || 0) + ' engine start' + (T.starts === 1 ? '' : 's') + '.' : 'The line on the bar is where the engine usually starts.');
  }];
  R.sound = ['Sounds and alerts', function () {
    [['Start-up sound', 'snB', ONOFF, function () { if (cfg.snB === 'on') play('boot'); }], ['Click sounds', 'snC', ONOFF], ['Vibration', 'snV', ONOFF, function () { buzz('alert'); }], ['Volume', 'vol', [['low', 'Low'], ['mid', 'Medium'], ['high', 'High']], function () { play('alert'); }], ['Warnings', 'alert', [['off', 'Off'], ['sound', 'Sound'], ['voice', 'Voice']], function () { if (cfg.alert === 'off') return; play('alert'); if (cfg.alert === 'voice') setTimeout(function () { say('Front left tire is low.'); }, 1100); }]].forEach(function (o) { body.appendChild(sw(o[0], o[1], o[2], o[3])); });
    body.appendChild(p('You are warned once a drive about a low tire, a hot engine, low fuel, a weak 12 V battery or a service that is due.' + (PF && PF.ios ? ' No sound? Check the silent switch on the side of the iPhone.' : '')));
    body.appendChild(el('h2', '', 'Last warnings')); if (!cfg.al.length) body.appendChild(p('None so far.')); cfg.al.forEach(function (a) { var t = new Date(a.at), r = el('div', 'op'); r.appendChild(el('span', '', a.m)); r.appendChild(el('small', 'mut', H.day(a.at) + ', ' + H.pad(t.getHours()) + ':' + H.pad(t.getMinutes()))); body.appendChild(r); });
  }];
  R.score = ['Drive score', function () {
    body.appendChild(el('div', 'big')).id = 'sBig'; body.appendChild(el('div', '')).id = 'sBars'; body.appendChild(p('Stars come from gentle braking (40%), gentle starts (20%) and distance with the engine off (40%). Drives under ' + H.D(2).toFixed(mi() ? 1 : 0) + ' ' + H.U() + ' are not scored.'));
    body.appendChild(el('h2', '', 'Past drives')); var L = cfg.trips.filter(function (t) { return score(t); }).slice(0, 30); if (!L.length) body.appendChild(p('Your next drive gets the first stars.'));
    L.forEach(function (t) { var d = new Date(t.at), r = el('div', 'op'), s = score(t); r.innerHTML = '<span>' + H.day(t.at) + ', ' + H.pad(d.getHours()) + ':' + H.pad(d.getMinutes()) + '<small class="mut"> ' + H.D(t.km).toFixed(1) + ' ' + H.U() + '</small></span>' + stars(s.n); body.appendChild(r); });
  }, function () {
    var T = F.trip(), live = Link.state === 'live', t = live ? T : cfg.trips.filter(function (t) { return score(t); })[0], s = t && score(t), g = function (l, v, n) { return '<div class="op"><span>' + l + '<small class="mut"> ' + n + '</small></span><div class="room sb"><i style="width:' + Math.round(v * 100) + '%"></i></div></div>'; }, c = function (n, a) { return n + ' ' + a + (n === 1 ? '' : 's'); };
    put($('sBig'), s ? '<b>' + s.n.toFixed(1) + '</b>' + stars(s.n) + '<span>' + (live ? 'this drive so far' : 'last drive') + '</span>' : '<b>–</b><span>' + (live ? 'scored after ' + H.D(2).toFixed(mi() ? 1 : 0) + ' ' + H.U() : 'no scored drive yet') + '</span>'); put($('sBars'), s ? g('Gentle braking', s.b, c(t.hb, 'hard stop')) + g('Gentle starts', s.s, c(t.hs, 'hard start')) + g('Engine off', s.e, Math.round(t.ev / t.km * 100) + '% of the distance') : '');
  }];
  R.batt = ['Battery health', function () {
    var h = health(); if (!h) { var w = cfg.bat[cfg.bat.length - 1]; body.appendChild(el('div', 'big')).innerHTML = '<b>' + (w ? Math.round(w.n / 20 * 100) + sm('%') : '–') + '</b><span>' + (w ? 'of the first record' : 'no record yet') + '</span>'; body.appendChild(p('Just drive. The app compares the 14 blocks while the battery rests and while it works, and keeps one record a week.')); return; }
    body.appendChild(el('div', 'big')).innerHTML = '<b' + (h.bad || h.worse ? ' class="warn"' : '') + '>' + (h.bad ? 'Uneven' : h.worse ? 'Changing' : h.mid ? 'Fair' : 'Even') + '</b><span>' + h.gap.toFixed(2) + ' V between the best and the weakest block</span>';
    body.appendChild(p('Block ' + (h.i + 1) + ' is the weakest. ' + (h.weeks < 4 ? 'After a month of records the app can tell if it is getting weaker.' : h.worse ? 'It lost ' + h.drop.toFixed(2) + ' V against the others in ' + h.weeks + ' weeks. ' + (h.bad ? 'Have the battery tested.' : 'Keep watching it.') : 'It has not clearly changed in ' + h.weeks + ' weeks.') + (h.bad && !h.worse ? ' The gap is large: have the battery tested.' : '')));
    body.appendChild(el('h2', '', 'Blocks against the average')); var m = Math.max(.15, Math.max.apply(0, h.now.concat(h.first).map(Math.abs))), g = el('div', 'dv'); g.style.setProperty('--n', 14); h.now.forEach(function (v, i) { var c = el('div', i === h.i && h.mid ? 'low' : ''), q = v / m * 50; c.innerHTML = '<u><i style="' + (q >= 0 ? 'bottom:50%' : 'top:50%') + ';height:' + Math.abs(q).toFixed(1) + '%"></i>' + (h.L.length > 1 ? '<em style="bottom:' + (50 + h.first[i] / m * 50).toFixed(1) + '%"></em>' : '') + '</u><span>' + (i + 1) + '</span>'; g.appendChild(c); }); body.appendChild(g);
    body.appendChild(p('Up is stronger, down is weaker. Full height is ' + m.toFixed(2) + ' V.' + (h.L.length > 1 ? ' The small line shows the first week.' : ''))); body.appendChild(el('h2', '', 'Weeks'));
    h.L.slice().reverse().slice(0, 52).forEach(function (r, j) { var a = r[h.k], x = el('div', 'op'); x.innerHTML = '<span>Week of ' + H.day(r.at) + '<small class="mut"> weakest: block ' + (a.indexOf(Math.min.apply(0, a)) + 1) + '</small></span><b>' + h.gaps[h.gaps.length - 1 - j].toFixed(2) + sm('V') + '</b>'; body.appendChild(x); });
    body.appendChild(p('These records stay on this phone. Deleting the app deletes them.'));
  }];
  R.fuel = ['Fuel cost', function () {
    body.appendChild(num('Price per liter', '฿', cfg.price, .5, 2, 500, function (v) { cfg.price = v || null; save(); })); body.appendChild(el('div', 'tw')).id = 'fNow'; body.appendChild(el('h2', '', 'Months')); body.appendChild(el('div')).id = 'fM'; body.appendChild(p('The fuel is worked out from the air the engine breathes, so the cost is close, not exact. It includes parked time with the engine on. Each drive keeps the price you had that day.'));
  }, function () {
    var P = cfg.price, T = F.trip(), M = cfg.mon || {}, k = mk(Date.now()), a = month(k), last = cfg.trips[0], f = Link.state === 'live' ? F.used(T) : last ? F.used(last) : 0, pr = Link.state === 'live' || !last ? P : last.pr || P, c = function (v, l) { return '<div><b>' + v + '</b><span>' + l + '</span></div>'; }, B = function (v) { return P ? sm('฿') + baht(v) : '–'; };
    put($('fNow'), c(B(f * (pr || 0)), Link.state === 'live' ? 'This trip' : 'Last trip') + c(B(a.cost), 'This month') + c(P && a.km > 2 ? B(a.cost / H.D(a.km)) : '–', 'Per ' + (mi() ? 'mile' : 'km')));
    var ks = Object.keys(M); if (ks.indexOf(k) < 0) ks.push(k); ks.sort().reverse(); put($('fM'), ks.slice(0, 24).map(function (x) { var m = month(x), d = x.split('-'); return '<div class="op"><span>' + H.MON[d[1] - 1] + ' ' + d[0] + '<small class="mut"> ' + Math.round(H.D(m.km)) + ' ' + H.U() + ', ' + m.fuel.toFixed(1) + ' L</small></span><b>' + B(m.cost) + '</b></div>'; }).join(''));
  }];
  R.serv = ['Service', function () {
    body.appendChild(num('Odometer now', H.U(), odo() == null ? null : Math.round(H.D(odo())), 10, 0, 999999, function (v) { cfg.odo = H.K(v) - (Link.demo ? 0 : F.trip().km); save(); })); body.appendChild(p('Copy it from the dashboard once. The app adds the drives it sees, so correct it now and then.'));
    SV.forEach(function (x) { var c = body.appendChild(el('div', 'sv')); c.dataset.k = x[0]; var r = serv(x), h = el('div', 'svh'), t = el('div'); t.appendChild(el('b', '', x[1])); t.appendChild(el('span', 'ss')); h.appendChild(t); var q = el('div', 'rowb'), d = el('button', 'go', undo[x[0]] ? 'Undo' : 'Done today'), e = el('button', 'alt', editing === x[0] ? 'Close' : 'Edit'); d.type = e.type = 'button'; q.appendChild(d); q.appendChild(e); h.appendChild(q); c.appendChild(h); c.appendChild(el('div', 'room')).innerHTML = '<i></i>';
      d.onclick = function () { if (undo[x[0]]) { cfg.serv[x[0]] = undo[x[0]]; delete undo[x[0]]; } else { undo[x[0]] = r.c; cfg.serv[x[0]] = { at: Date.now(), odo: odo() == null ? null : Math.round(odo()), ekm: r.c.ekm, emo: r.c.emo }; } save(); draw(); }; e.onclick = function () { editing = editing === x[0] ? '' : x[0]; draw(); };
      if (editing === x[0]) { var S = function (f) { return function (v) { var o = cfg.serv[x[0]] = cfg.serv[x[0]] || {}; f(o, v); delete undo[x[0]]; save(); }; }, l = el('div', 'op num'), i = el('input'), lb = el('label', '', 'Last done on'), z = new Date(r.c.at || Date.now()); i.type = 'date'; i.id = lb.htmlFor = 'dt'; i.max = iso(new Date()); if (r.c.at) i.value = iso(z); i.onchange = function () { var v = i.value.split('-'); if (v.length === 3 && +v[0] > 1999) { S(function (o) { o.at = new Date(+v[0], v[1] - 1, +v[2], 12).getTime(); })(); tick(); } }; l.appendChild(lb); l.appendChild(i); c.appendChild(l);
        c.appendChild(num('Odometer then', H.U(), r.c.odo == null ? null : Math.round(H.D(r.c.odo)), 100, 0, 999999, S(function (o, v) { o.odo = H.K(v); }))); c.appendChild(num('Every', H.U(), Math.round(H.D(r.km)), 1000, 0, 300000, S(function (o, v) { o.ekm = v ? H.K(v) : null; }))); c.appendChild(num('Or every', 'months', r.mo, 1, 0, 120, S(function (o, v) { o.emo = Math.round(v) || null; }))); } });
    body.appendChild(p('The numbers are common starting points. Your service book or garage knows best: change them with Edit.'));
  }, function () {
    SV.forEach(function (x) { var c = body.querySelector('[data-k=' + x[0] + ']'), r = serv(x), a = []; if (!c) return; if (r.left != null) a.push(r.left > 0 ? Math.round(H.D(r.left)).toLocaleString('en-US') + ' ' + H.U() + ' left' : Math.round(-H.D(r.left)).toLocaleString('en-US') + ' ' + H.U() + ' over'); if (r.by) a.push((r.days > 0 ? 'by ' : 'was due ') + H.day(r.by) + ' ' + new Date(r.by).getFullYear()); txt(c.querySelector('.ss'), r.st === 'none' ? 'Tap Edit to set when it was last done' : (r.st === 'due' ? 'Due now: ' : '') + a.join(', ')); c.className = 'sv ' + r.st; c.querySelector('.room i').style.width = (r.st === 'none' ? 0 : Math.round(r.f * 100)) + '%'; });
  }];
  function iso(d) { return d.getFullYear() + '-' + H.pad(d.getMonth() + 1) + '-' + H.pad(d.getDate()); }
  function mi() { return cfg.dist === 'mi'; }
  function draw() { var y = $('more').scrollTop; body = $('mB'); body.innerHTML = ''; body.className = open; R[open][1](); tick(); $('more').scrollTop = y; }
  function tick() { if (open && R[open][2]) R[open][2](); }
  function show(k) { open = k; undo = {}; editing = ''; txt($('mT'), R[k][0]); $('more').hidden = false; draw(); $('more').scrollTop = 0; clearInterval(timer); timer = setInterval(tick, 500); }
  function close() { open = ''; clearInterval(timer); $('more').hidden = true; if (doc.activeElement) doc.activeElement.blur(); scrollTo(0, 0); list(); F.size(); } $('mX').onclick = close;
  function list() {
    var h = $('mL'); h.innerHTML = ''; var t = cfg.trips.filter(function (t) { return score(t); })[0], b = health(), du = dueNow().length, sn = SV.filter(function (x) { return serv(x).st === 'soon'; }).length, m = month(mk(Date.now()));
    [['coach', F.line() == null ? 'Learning' : 'Knock ' + cfg.coach], ['sound', cfg.alert === 'off' ? 'Warnings off' : cfg.alert === 'voice' ? 'Voice warnings' : 'Sound warnings'], ['score', t ? score(t).n.toFixed(1) + ' stars' : 'No drive yet'], ['batt', !b ? 'No record yet' : b.bad ? 'Uneven' : b.worse ? 'Changing' : b.mid ? 'Fair' : 'Even'], ['fuel', cfg.price ? '฿' + baht(m.cost) + ' this month' : 'Set the price'], ['serv', du ? du + ' due' : sn ? sn + ' soon' : SV.some(function (x) { return serv(x).c.at; }) ? 'Up to date' : 'Not set']].forEach(function (x) {
      var e = el('button', 'mr'); e.type = 'button'; e.appendChild(el('span', '', R[x[0]][0])); e.appendChild(el('small', x[0] === 'serv' && du || x[0] === 'batt' && b && (b.bad || b.worse) ? 'warn' : '', x[1])); e.onclick = function () { show(x[0]); }; h.appendChild(e); });
  }
  F.more = { list: list, back: function () { if (!open) return false; close(); return true; }, open: show, tick: function (d) { var s = Link.s; coachTick(d); if (!d.on) return; moves(d); if (Link.demo) return; alerts(s, d); sample(s); }, score: score, health: health, serv: serv, month: month };
  list();
})();
