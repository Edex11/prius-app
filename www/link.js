/* Talks to the car. Read only: every request is a "show me" request (modes 01 and 21) or an adapter setting; the gear is only listened for. Nothing here can change the car. */
var Link = (function () {
  'use strict';
  var TANK = 45, L = { s: {}, state: 'off', name: '', msg: '', log: [], on: function () {}, demo: false };
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function note(a, b) { L.log.push(new Date().toTimeString().slice(0, 8) + '  ' + a + '  ' + String(b).replace(/[\r\n]+/g, ' ').trim()); if (L.log.length > 400) L.log.shift(); }
  function state(k, msg) { L.state = k; L.msg = msg || ''; L.on('state'); }

  /* ---------- the adapter: one question at a time, the answer ends with ">" ---------- */
  function Elm(io) {
    var me = this; me.io = io; me.head = null; me.buf = ''; me.wait = null; me.q = Promise.resolve();
    io.onData = function (t) { me.buf += t; if (me.ear) me.ear(); if (me.wait && me.buf.indexOf('>') >= 0) { var w = me.wait, r = me.buf; me.wait = null; me.buf = ''; clearTimeout(w.tm); w.ok(r); } };
  }
  Elm.prototype.ask = function (cmd, ms) {
    var me = this, p = me.q.then(function () {
      return new Promise(function (ok) {
        me.buf = ''; var w = { ok: function (r) { note(cmd, r); ok(r); } };
        w.tm = setTimeout(function () { if (me.wait === w) { me.wait = null; note(cmd, 'no answer'); ok(''); } }, ms || 2500);
        me.wait = w; me.io.write(cmd + '\r').catch(function (e) { if (me.wait === w) { me.wait = null; clearTimeout(w.tm); note(cmd, 'not sent: ' + (e && e.message || e)); ok(''); } });
      });
    }); me.q = p.catch(function () {}); return p;
  };
  // listen without asking: the car says some things by itself. Any key ends the listening, so a space is sent as soon as one good message is in
  Elm.prototype.hear = function (pick, ms) {
    var me = this, p = me.q.then(function () {
      return new Promise(function (ok) {
        var v = null, over = false, t1; me.buf = ''; function end() { clearTimeout(t1); clearTimeout(w.tm); if (me.wait === w) me.wait = null; me.ear = null; note('listen', me.buf.slice(0, 60) || 'nothing'); ok(v); }
        function quit() { if (over) return; over = true; clearTimeout(t1); me.io.write(' ').catch(function () {}); w.tm = setTimeout(function () { me.io.write('ATI\r').catch(function () {}); w.tm = setTimeout(end, 1000); }, 900); }
        var w = { ok: function (r) { if (!me.buf) me.buf = r; end(); } }; me.wait = w; me.ear = function () { if (v == null && (v = pick(me.buf)) != null) quit(); }; t1 = setTimeout(quit, ms); me.io.write('ATMA\r').catch(end);
      });
    }); me.q = p.catch(function () {}); return p;
  };
  // the shift lever, from the message 127 that this Prius sends all the time: 8 bytes, the last is a check sum, so a wrong message can never show a gear
  function lever(t) {
    var m = String(t).toUpperCase().split(/[\r\n]+/).slice(0, -1); for (var i = 0; i < m.length; i++) { var l = m[i].replace(/[\s>]+/g, ''); if (!/^[0-9A-F]{16}$/.test(l)) continue; var b = l.match(/../g).map(function (x) { return parseInt(x, 16); }), n = 8 + 0x01 + 0x27; for (var j = 0; j < 7; j++) n += b[j]; if ((n & 255) === b[7] && b[5] >> 4 < 5) return b[5] >> 4; }
    return null;
  }
  L.lever = lever;
  // bytes after the echo of the request, or null
  function bytes(raw, cmd) {
    var up = String(raw || '').toUpperCase(), hex = '', i, j; if (!up || /NO DATA|ERROR|UNABLE|STOPPED|BUS INIT|BUFFER|\?/.test(up)) return null;
    var ls = up.replace(/>/g, '').split(/[\r\n]+/).map(function (l) { return l.replace(/\s+/g, ''); }).filter(function (l) { return l && l.indexOf('SEARCHING') !== 0 && l !== cmd; });
    ls.forEach(function (l) { if (/^[0-9A-F]{3}$/.test(l) && ls.length > 1) return; var m = l.match(/^[0-9A-F]:([0-9A-F]*)$/); if (m) hex += m[1]; else if (/^[0-9A-F]+$/.test(l)) hex += l; });
    var pre = ((parseInt(cmd.slice(0, 2), 16) + 64).toString(16) + cmd.slice(2)).toUpperCase();
    for (i = 0; i <= hex.length - pre.length; i += 2) if (hex.substr(i, pre.length) === pre) { var d = hex.slice(i + pre.length), b = []; for (j = 0; j + 1 < d.length; j += 2) b.push(parseInt(d.substr(j, 2), 16)); return b; }
    return null;
  }
  L.bytes = bytes;
  function w16(b, i) { return b[i] * 256 + b[i + 1]; }
  function within(v, a, b) { return v >= a && v <= b ? v : null; }

  /* ---------- Gen 3 Prius: which computer, which question, how to read it, how often (every n rounds, starting at k) ---------- */
  function TMP(b) { return within(b[0] - 40, -30, 180); }
  var READ = [
    ['speed', '7E0', '010D', 1, 0, function (b) { return b[0]; }],
    ['rpm', '7E0', '010C', 1, 0, function (b) { return w16(b, 0) / 4; }],
    ['maf', '7E0', '0110', 1, 0, function (b) { return w16(b, 0) / 100; }],
    ['amps', '7E2', '2198', 1, 0, function (b) { return within(w16(b, 0) / 100 - 327.68, -250, 250); }],
    ['soc', '7E2', '015B', 4, 0, function (b) { return b[0] * 20 / 51; }],
    ['coolant', '7E0', '0105', 8, 2, function (b) { return b[0] - 40; }],
    ['blocks', '7E2', '2181', 10, 1, function (b) { var a = []; for (var i = 0; i < 28; i += 2) a.push(w16(b, i) * 79.99 / 65535); return a.every(function (v) { return v > 3 && v < 25; }) ? a : null; }],
    ['temps', '7E2', '2187', 10, 3, function (b) { var t = [0, 2, 4, 6].map(function (i) { return w16(b, i) * 255.9 / 65535 - 50; }); return t.every(function (x) { return x > -30 && x < 95; }) ? t : null; }],
    ['fan', '7E2', '218E', 10, 6, function (b) { return within(b[0] / 2, 0, 100); }],
    ['tg', '7E2', '2161', 30, 11, TMP], ['tm', '7E2', '2162', 30, 14, TMP], ['ti', '7E2', '2170', 30, 17, TMP],
    ['ohm', '7E2', '2195', 60, 9, function (b) { var a = b.slice(0, 14); return a.length === 14 && a.every(function (x) { return x > 0 && x < 250; }) ? a : null; }],
    ['fuel', '7C0', '2129', 40, 5, function (b) { return b[0] >= 1 ? within(b[0] / 2, 0, TANK + 5) : null; }]
  ];
  var fails = {}, round = 0, elm = null, io = null, run = 0, lastGood = 0, tp = {};
  function good(k, v) { fails[k] = 0; L.s[k] = v; lastGood = Date.now(); }
  async function head(h) { if (elm.head !== h) { await elm.ask('ATSH' + h); elm.head = h; } }
  async function one(r) {
    var k = r[0]; if ((fails[k] || 0) >= 5 && round % 40 !== 0) return; await head(r[1]);
    var b = bytes(await elm.ask(r[2], 2500), r[2]), v = null; if (b && b.length) try { v = r[5](b); } catch (e) {}
    if (v == null || (typeof v === 'number' && !isFinite(v))) { fails[k] = (fails[k] || 0) + 1; if (fails[k] >= 3) L.s[k] = null; } else good(k, v);
  }
  // tire sensors answer on their own address; this car uses 2A or A7
  async function tires() {
    if (Date.now() < (tp.next || 0)) return; var list = tp.ext ? [tp.ext] : ['2A', 'A7'], ok = false;
    for (var i = 0; i < list.length && !ok; i++) {
      await elm.ask('ATCRA758'); await elm.ask('ATCEA' + list[i]); await elm.ask('ATSH750');
      var b = bytes(await elm.ask('2105', 3000), '2105'), t = null; if (b && b.length >= 8 && tp.temp !== false) { t = bytes(await elm.ask('2106', 2000), '2106'); if (!t) tp.temp = false; }
      await elm.ask('ATCEA'); await elm.ask('ATAR'); elm.head = null;
      if (b && b.length >= 8) { var k = [1, 3, 5, 7].map(function (n) { return b[n] * 1.373; }); if (k.every(function (v) { return v > 40 && v < 450; })) { ok = true; tp.ext = list[i]; good('tires', k); if (t && t.length >= 8) { var c = [1, 3, 5, 7].map(function (n) { return t[n] - 40; }); L.s.tireT = c.every(function (v) { return v > -30 && v < 100; }) ? c : null; } } }
    }
    tp.miss = ok ? 0 : (tp.miss || 0) + 1; if (tp.miss > 1) { L.s.tires = null; tp.ext = null; } tp.next = Date.now() + (ok ? 15000 : tp.miss > 1 ? 300000 : 8000);
  }
  var gs = { at: 0, miss: 0 };
  async function gear() {
    var n = Date.now(), E = elm; if (gs.off || n - gs.at < (gs.miss > 6 ? 300000 : gs.miss > 2 ? 30000 : (L.s.speed || 0) < 3 ? 350 : 2000)) return; var v = null;
    if (!/OK/.test(await E.ask('ATCRA127'))) { gs.off = true; note('gear', 'this adapter cannot listen'); } else { if (/OK/.test(await E.ask('ATCAF0'))) v = await E.hear(lever, 400); for (var i = 0; i < 3 && !/OK/.test(await E.ask('ATCAF1')); i++); }
    for (i = 0; i < 3 && !/OK/.test(await E.ask('ATAR')); i++); gs.at = Date.now(); if (v == null) { if (++gs.miss > 1) L.s.gear = null; } else { gs.miss = 0; L.s.gear = 'PRNDB'.charAt(v); }
  }
  async function loop(id) {
    while (run === id) {
      for (var i = 0; i < READ.length && run === id; i++) if (round % READ[i][3] === READ[i][4]) { await one(READ[i]); if (i === 3) L.on('data'); }
      if (run !== id) return;
      if (round % 8 === 6) { var m = String(await elm.ask('ATRV')).match(/(\d+(\.\d+)?)\s*V/i); if (m) L.s.v12 = +m[1]; }
      if (round > 1 && run === id) await gear();
      if (round > 6 && round % 5 === 4 && run === id) await tires();
      L.on('data'); round++;
      var quiet = Date.now() - lastGood; if (quiet > 30000) { stop('The car stopped answering, so the trip was saved.'); return; }
      await sleep(quiet > 4000 ? 700 : 25);
    }
  }
  // only one attempt may run. A newer one (or a stop) raises sess, and the older one gives up quietly at its next step
  var sess = 0, STALE = 'replaced by a newer attempt', SILENT = 'silent';
  function check(my) { if (my !== sess) throw new Error(STALE); }
  async function begin(newIo, demo) {
    var my = ++sess; run++; io = newIo; var E = elm = new Elm(io); L.demo = !!demo; L.name = io.name; L.s = {}; fails = {}; round = 0; tp = { next: Date.now() + 3000 }; gs = { at: 0, miss: 0 };
    state('wait', 'Waking the adapter'); var hi = await E.ask('ATZ', 4000); check(my); if (!demo) { await sleep(600); check(my); }
    for (var k = 0; k < 2 && !hi; k++) { hi = await E.ask('ATI', 2500); check(my); }           // some adapters miss the first word
    if (!hi) { drop(); throw new Error(SILENT); }
    var c = ['ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATAT1', 'ATSP6', 'ATCAF1', 'ATAR']; for (var i = 0; i < c.length; i++) { await E.ask(c[i]); check(my); }
    state('wait', 'Looking for the car'); await head('7E0'); check(my); var ok = null; for (i = 0; i < 2 && !ok; i++) { ok = bytes(await E.ask('0100', 6000), '0100'); check(my); }
    if (!ok) { drop(); throw new Error('The adapter works but the car is not answering. Turn the car to READY, then tap Connect.'); }
    lastGood = Date.now(); var id = ++run; state('live'); L.on('start'); loop(id).catch(function (e) { note('stopped', e && e.message || e); if (run === id) stop('The connection stopped. Tap Connect to try again.'); });
  }
  function drop() { run++; if (io) { try { io.close(); } catch (e) {} } io = elm = null; }
  function stop(msg) { var was = L.state === 'live'; sess++; losing = 0; going = null; drop(); hush(); if (was) L.on('end'); state('off', msg || ''); }

  /* ---------- Bluetooth: [service, listen, write] ---------- */
  function id(u) { return typeof u === 'number' ? '0000' + ('000' + u.toString(16)).slice(-4) + '-0000-1000-8000-00805f9b34fb' : u; }
  var CH = [[0x18f0, 0x2af0, 0x2af1], ['e7810a71-73ae-499d-8c15-faa9aef0c3f2', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'], [0xfff0, 0xfff1, 0xfff2], [0xffe0, 0xffe1, 0xffe1]];
  var last = null;
  function soon(p, ms, why) { return Promise.race([p, sleep(ms).then(function () { throw new Error(why); })]); }
  async function ble(again) {
    var d = again && last; if (!d) { state('wait', 'Choose your adapter (IOS-Vlink)'); d = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: CH.map(function (c) { return id(c[0]); }) }); }
    last = d; var nm = d.name || 'the adapter', why = nm + ' is not answering. Turn the car to READY and close other OBD apps.', gatt; state('wait', 'Connecting to ' + nm);
    try { gatt = await soon(d.gatt.connect(), 12000, why); } catch (e) { try { d.gatt.disconnect(); } catch (x) {} await sleep(800); gatt = await soon(d.gatt.connect(), 12000, why); }
    var rx, tx; for (var i = 0; i < CH.length && !tx; i++) try { var sv = await gatt.getPrimaryService(id(CH[i][0])), a = await sv.getCharacteristic(id(CH[i][1])), b = CH[i][1] === CH[i][2] ? a : await sv.getCharacteristic(id(CH[i][2])); rx = a; tx = b; note('channel', id(CH[i][0])); } catch (e) {}
    if (!tx) { try { gatt.disconnect(); } catch (e) {} last = null; throw new Error(nm + ' is not an OBD adapter this app knows. Pick the one named IOS-Vlink.'); }
    await rx.startNotifications(); var dec = new TextDecoder(), enc = new TextEncoder(), t = { name: nm, shut: false };
    function got(e) { if (t.onData) t.onData(dec.decode(e.target.value)); }
    function gone() { d.removeEventListener('gattserverdisconnected', gone); if (!t.shut) lost(); }
    rx.addEventListener('characteristicvaluechanged', got); d.addEventListener('gattserverdisconnected', gone);
    t.write = async function (s) { var u = enc.encode(s); for (var i = 0; i < u.length; i += 20) { var p = u.slice(i, i + 20); if (tx.properties.writeWithoutResponse && tx.writeValueWithoutResponse) await tx.writeValueWithoutResponse(p); else await tx.writeValue(p); } };
    t.close = function () { t.shut = true; rx.removeEventListener('characteristicvaluechanged', got); setTimeout(function () { try { d.gatt.disconnect(); } catch (e) {} }, 100); };
    return t;
  }
  /* ---------- inside the Android app: the app holds the link, whatever kind it is ---------- */
  var PF = window.PF || null, nat = null, KEY = 'flowAdapter', mine = null, tryNo = 0, auto = 0;
  L.native = !!PF; try { mine = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  L.adapter = function () { return mine; };
  L.fromApp = function (k, d) {
    var n = nat; if (!n) return;
    if (k === 'data') { if (n.io.onData) n.io.onData(d); } else if (k === 'open' && n.ok) { n.ok(n.io); n.ok = null; }
    else if (k === 'fail' && n.no) { nat = null; n.no(new Error(d)); } else if (k === 'closed') { nat = null; if (n.no && n.ok) n.no(new Error('The adapter closed the connection. Try again.')); else if (!n.io.shut) lost(); }
  };
  function viaApp(a) {
    state('wait', 'Connecting to ' + a.name); note('adapter', a.name + ', ' + (a.id.slice(0, 3) === 'le:' ? 'direct (LE)' : a.id.slice(0, 3) === 'ip:' ? 'Wi-Fi' : 'classic'));
    var t = { name: a.name, shut: false, write: function (s) { PF.write(s); return Promise.resolve(); }, close: function () { t.shut = true; if (nat && nat.io === t) { nat = null; PF.close(); } } };
    return soon(new Promise(function (ok, no) { nat = { io: t, ok: ok, no: no }; PF.open(a.id); }), 40000, a.name + ' is not answering. Turn the car to READY, then try again.').catch(function (e) { t.close(); throw e; });
  }
  // an attempt that is still opening holds the Bluetooth radio: let go of it before another one starts
  var losing = 0, going = null; function hush() { if (nat) nat.io.close(); }
  function reach(again) { return PF ? viaApp(mine) : ble(again); }

  // the link dropped while driving: come back by itself, keeping the trip
  async function lost() {
    if (L.state !== 'live') return; var me = losing = Date.now(); run++; sess++; io = elm = null; note('link', 'lost');
    for (var i = 1; i <= 3; i++) { state('wait', 'Signal lost, reconnecting (' + i + ' of 3)'); await sleep(1500 * i); if (losing !== me) return; try { L.back = true; await begin(await reach(true)); losing = 0; return; } catch (e) { if (losing !== me) return; note('reconnect', e.message); } }
    losing = 0; L.on('end'); state('off', 'The adapter went out of reach, so the trip was saved.');
  }

  /* ---------- a pretend Prius that answers the same questions, for the demo ---------- */
  function fake() {
    var m = { t: 0, v: 0, soc: 58, a: 0, rpm: 0, maf: 0, eng: false, fuel: 31.5, cool: 42, at: Date.now(), h: '' }, plan = [[0, 8], [32, 12], [46, 12], [18, 7], [0, 5], [62, 16], [92, 24], [84, 12], [40, 9], [55, 10], [0, 6]], pi = 0, pl = 8, d = 0;
    function hx(n, w) { return ('0000' + Math.max(0, Math.round(n)).toString(16).toUpperCase()).slice(-(w || 2)); }
    function step() {
      var now = Date.now(), dt = Math.min(1, (now - m.at) / 1000); m.at = now; m.t += dt; if ((pl -= dt) < 0) { pi = (pi + 1) % plan.length; pl = plan[pi][1]; }
      var goal = plan[pi][0], acc = Math.max(-2.1, Math.min(1.7, (goal - m.v) * .16)); if (!goal && m.v < 1.5) { m.v = 0; acc = 0; } m.v = Math.max(0, m.v + acc * 3.6 * dt);
      var ms = m.v / 3.6, need = (1450 * acc * ms + 190 * ms + .42 * ms * ms * ms) / 1000 + .5; d = need;                          // kW at the wheels
      if (!m.eng && (need > 17 || m.v > 68 || m.soc < 47)) m.eng = true; if (m.eng && need < 7 && m.v < 58 && m.soc > 52) m.eng = false;
      var e = m.eng ? Math.max(7, need > 26 ? need * .72 : need + (m.soc < 60 ? 5.5 : 1.2)) : 0, bat = Math.max(-24, Math.min(26, need - e)); if (m.eng && need < 0) { e = 1.5; bat = Math.max(-24, need); }
      m.a += (bat * 1000 / 208 - m.a) * Math.min(1, dt * 3); m.soc = Math.max(41, Math.min(79, m.soc - bat * dt / 3600 / 1.3 * 100 * 1.6)); m.rpm += ((m.eng ? 1050 + e * 62 : 0) - m.rpm) * Math.min(1, dt * 4); if (m.rpm < 30) m.rpm = 0;
      m.maf = m.eng && m.rpm > 400 ? e / 3.05 * 14.7 * 745 / 3600 : 0; m.fuel -= m.maf * 3600 / (14.7 * 745) * dt / 3600; m.cool += ((m.eng ? 88 : 60) - m.cool) * dt / 90;
    }
    function ans(c) {
      step(); if (c.indexOf('ATSH') === 0) { m.h = c.slice(4); return 'OK'; } if (c === 'ATRV') return (13.9 + Math.sin(m.t / 9) * .15).toFixed(1) + 'V'; if (c.indexOf('AT') === 0) return 'OK';
      var q = m.h + c, sag = m.a * .0045, i, o;
      if (q === '7E00100') return '4100BE3FA813'; if (q === '7E0010D') return '410D' + hx(m.v); if (q === '7E0010C') return '410C' + hx(m.rpm * 4, 4); if (q === '7E00110') return '4110' + hx(m.maf * 100, 4); if (q === '7E00105') return '4105' + hx(m.cool + 40);
      if (q === '7E22198') return '6198' + hx((m.a + 327.68) * 100, 4) + '00'; if (q === '7E2015B') return '415B' + hx(m.soc * 51 / 20); if (q === '7E2218E') return '618E' + hx(64); if (q === '7C02129') return '6129' + hx(m.fuel * 2) + '00';
      if (q === '7E22181') { for (o = '6181', i = 0; i < 14; i++) o += hx((14.98 - sag + Math.sin(i * 2.3) * .02 - (i === 8 ? .11 + Math.abs(m.a) * .003 : 0)) * 65535 / 79.99, 4); var f = '01E\r', p = o.match(/.{1,12}/g); for (i = 0; i < p.length; i++) f += i.toString(16).toUpperCase() + ':' + p[i] + '\r'; return f; }
      if (q === '7E22187') return '6187' + [31, 38.6, 40.2, 39.1].map(function (t) { return hx((t + 50) * 65535 / 255.9, 4); }).join(''); if (q === '7E22195') return '6195' + [21, 22, 21, 22, 21, 23, 22, 22, 27, 22, 21, 22, 21, 22].map(function (x) { return hx(x); }).join('');
      if (q === '7E22161') return '6161' + hx(92 + m.maf * .5); if (q === '7E22162') return '6162' + hx(98 + Math.abs(m.a) * .12); if (q === '7E22170') return '6170' + hx(84 + Math.abs(m.a) * .06);
      if (q === '7502105') return '6105' + [0, 176, 0, 174, 0, 171, 0, 173].map(function (x) { return hx(x); }).join(''); if (q === '7502106') return '6106' + [0, 74, 0, 74, 0, 72, 0, 72].map(function (x) { return hx(x); }).join('');
      return 'NO DATA';
    }
    var mon = 0; function lev() { step(); var g = m.v < .5 && m.t > 2.6 && m.t < 5 ? 1 : m.v < .5 && m.t >= 5 && m.t < 6.4 ? 2 : m.v < .5 && m.t < 7 || !plan[pi][0] && m.v < .5 && pl > 1.5 ? 0 : m.v > 30 && m.v > plan[pi][0] + 14 ? 4 : 3, b = [0, 16, 0, 0, 0, g * 16, Math.floor(m.t * 20) & 255], n = 48; b.forEach(function (x) { n += x; }); return b.concat(n & 255).map(function (x) { return hx(x); }).join(''); }
    var t = { name: 'Demo drive', write: async function (s) { if (mon) { clearInterval(mon); mon = 0; setTimeout(function () { if (t.onData) t.onData('STOPPED\r\r>'); }, 14); return; } if (s.trim() === 'ATMA') { mon = setInterval(function () { if (t.onData) t.onData(lev() + '\r'); }, 25); return; } var r = ans(s.trim()); setTimeout(function () { if (t.onData) t.onData(r + '\r\r>'); }, 14); }, close: function () { clearInterval(mon); } }; return t;
  }

  L.can = function () { return !!PF || !!(navigator.bluetooth && navigator.bluetooth.requestDevice); };
  L.connect = function () {
    if (L.state === 'live' && !L.demo) return Promise.resolve(); if (going) return going; if (L.state === 'live') stop();      // already trying: do not start a second one
    var p = attempt(); going = p; p.then(function () { if (going === p) going = null; }); return p;
  };
  async function attempt() {
    if (!L.can()) { state('off', 'nobt'); return; } if (PF && !mine) { L.on('pick'); return; }
    tryNo++; clearTimeout(auto); losing = 0; var my = ++sess, me = tryNo, nm = mine && mine.name || 'The adapter', other = (PF && PF.ios ? ' Close the other Prius app and other OBD apps,' : ' Close the Prius app on your iPhone,') + ' unplug the adapter for 10 seconds, then try again.';
    for (var n = 0; n < 2; n++) try {
      L.back = false; var got = await reach(!!last); if (my !== sess) { got.close(); return; } var run1 = begin(got); my = sess; await run1; if (PF) try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (x) {} return;
    } catch (e) {
      var m = String(e && e.message || e); if (m === STALE || my !== sess || me !== tryNo) return; note('connect', m === SILENT ? 'the adapter opened but said nothing' : m);
      if (PF && !n && (m === SILENT || /refused/i.test(m))) { state('wait', 'No answer, trying once more'); await sleep(2500); if (my !== sess) return; continue; }      // a fresh start often wakes it
      if (e && e.name === 'NotFoundError') m = ''; else if (m === SILENT && PF && mine.id.slice(0, 3) === 'le:' && !/v-?link/i.test(mine.name)) m = nm + ' does not talk over Direct. Open Bluetooth settings, pair ' + mine.name + ' (PIN 1234 or 0000), then tap Change adapter and pick the one marked Paired.'; else if (m === SILENT) m = nm + ' is connected but stays silent. Another phone may be using it.' + other + (PF ? ' If it stays silent, tap Change adapter and pick the other Vlink name.' : ''); else if (/refused/i.test(m)) m = m + other; else if (!m || /^-?\d+$/.test(m)) m = 'Bluetooth could not open. Check that it is on and allowed for this app, then try again.';
      state('off', m); return;
    }
  }
  L.startDemo = async function () { if (L.state !== 'off') stop(); L.back = false; await begin(fake(), true); };
  L.use = function (a) { if (L.state !== 'off') stop(); mine = a; return L.connect(); };
  // the car screen starts with the car: look for the remembered adapter a few times without being asked
  L.auto = function () { if (!PF || L.state !== 'off' || L.quit || !saved()) return; var n = 0, me; (async function go() { if (L.state !== 'off' || L.quit) return; await L.connect(); me = tryNo; if (L.state === 'off' && ++n < 5) auto = setTimeout(function () { if (me === tryNo) go(); }, 9000); })(); };
  function saved() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
  L.stop = function () { last = null; L.quit = true; clearTimeout(auto); stop(''); };
  return L;
})();
