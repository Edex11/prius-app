/* Hybrid System iPhone app: Web Bluetooth for the page, backed by the app's own Bluetooth (CoreBluetooth).
   Gives the page the same navigator.bluetooth calls Chrome and Bluefy offer, so the web app needs no changes to connect. */
(function () {
  if (window.__nb) return;
  var H = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nb;
  if (!H) return;
  var call = function (op, a) { var m = Object.assign({ op: op }, a || {}); return H.postMessage(m); };
  var full = function (u) {
    if (typeof u === 'number') return '0000' + u.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb';
    u = String(u).toLowerCase();
    if (/^[0-9a-f]{4}$/.test(u)) return '0000' + u + '-0000-1000-8000-00805f9b34fb';
    if (/^[0-9a-f]{8}$/.test(u)) return u + '-0000-1000-8000-00805f9b34fb';
    return u;
  };
  var mkErr = function (name, msg) { var e = new Error(msg || name); e.name = name; return e; };
  var wrapErr = function (e) {
    var m = String((e && e.message) || e);
    var mm = m.match(/^(\w+Error):\s*([\s\S]*)$/);
    return mm ? mkErr(mm[1], mm[2]) : mkErr('NetworkError', m);
  };
  var b64 = function (u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  var unb64 = function (s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  var bytesOf = function (v) {
    if (v instanceof Uint8Array) return v;
    if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    return new Uint8Array(v);
  };

  function Ev() { this._l = {}; }
  Ev.prototype.addEventListener = function (t, f) { (this._l[t] = this._l[t] || []).push(f); };
  Ev.prototype.removeEventListener = function (t, f) { var a = this._l[t]; if (a) { var i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } };
  Ev.prototype.dispatchEvent = function (e) {
    var self = this;
    (this._l[e.type] || []).slice().forEach(function (f) { try { f.call(self, e); } catch (x) { console.error(x); } });
    var h = this['on' + e.type]; if (typeof h === 'function') { try { h.call(this, e); } catch (x) { console.error(x); } }
    return true;
  };

  var devs = {};

  function Chr(dev, svc, c) {
    Ev.call(this);
    this.service = svc; this.uuid = c.uuid; this._d = dev; this.value = null;
    this.properties = { broadcast: false, read: !!c.read, write: !!c.write, writeWithoutResponse: !!c.wwr, notify: !!c.notify,
      indicate: !!c.indicate, authenticatedSignedWrites: false, reliableWrite: false, writableAuxiliaries: false };
  }
  Chr.prototype = Object.create(Ev.prototype);
  Chr.prototype._a = function (x) { return Object.assign({ dev: this._d.id, svc: this.service.uuid, chr: this.uuid }, x || {}); };
  Chr.prototype.startNotifications = function () { var self = this; return call('notify', this._a({ on: true })).then(function () { return self; }, function (e) { throw wrapErr(e); }); };
  Chr.prototype.stopNotifications = function () { var self = this; return call('notify', this._a({ on: false })).then(function () { return self; }, function () { return self; }); };
  Chr.prototype._w = function (v, resp) { return call('write', this._a({ data: b64(bytesOf(v)), resp: resp })).then(function () { }, function (e) { throw wrapErr(e); }); };
  Chr.prototype.writeValue = function (v) { return this._w(v, true); };
  Chr.prototype.writeValueWithResponse = function (v) { return this._w(v, true); };
  Chr.prototype.writeValueWithoutResponse = function (v) { return this._w(v, false); };
  Chr.prototype.readValue = function () {
    var self = this;
    return call('read', this._a()).then(function (r) { var u = unb64(r || ''); self.value = new DataView(u.buffer); return self.value; }, function (e) { throw wrapErr(e); });
  };

  function Svc(dev, s) {
    var self = this;
    this.device = dev; this.uuid = s.uuid; this.isPrimary = true;
    this._c = (s.chars || []).map(function (c) { return new Chr(dev, self, c); });
  }
  Svc.prototype.getCharacteristic = function (u) {
    u = full(u); var c = this._c.filter(function (x) { return x.uuid === u; })[0];
    return c ? Promise.resolve(c) : Promise.reject(mkErr('NotFoundError', 'No Characteristics matching UUID ' + u + ' found in Service.'));
  };
  Svc.prototype.getCharacteristics = function (u) {
    if (u == null) return Promise.resolve(this._c.slice());
    u = full(u); var a = this._c.filter(function (x) { return x.uuid === u; });
    return a.length ? Promise.resolve(a) : Promise.reject(mkErr('NotFoundError', 'No Characteristics matching UUID ' + u + ' found in Service.'));
  };

  function Gatt(dev) { this.device = dev; this.connected = false; this._s = []; }
  Gatt.prototype.connect = function () {
    var self = this;
    return call('connect', { dev: this.device.id }).then(function (r) {
      self._s = ((r && r.services) || []).map(function (s) { return new Svc(self.device, s); });
      self.connected = true; return self;
    }, function (e) { throw wrapErr(e); });
  };
  Gatt.prototype.disconnect = function () { var p = call('disconnect', { dev: this.device.id, quiet: !!window.__nbQuiet }); if (p && p.catch) p.catch(function () { }); };
  Gatt.prototype.getPrimaryService = function (u) {
    if (!this.connected) return Promise.reject(mkErr('NetworkError', 'GATT Server is disconnected.'));
    u = full(u); var s = this._s.filter(function (x) { return x.uuid === u; })[0];
    return s ? Promise.resolve(s) : Promise.reject(mkErr('NotFoundError', 'No Services matching UUID ' + u + ' found in Device.'));
  };
  Gatt.prototype.getPrimaryServices = function (u) {
    if (!this.connected) return Promise.reject(mkErr('NetworkError', 'GATT Server is disconnected.'));
    if (u == null) return Promise.resolve(this._s.slice());
    u = full(u); var a = this._s.filter(function (x) { return x.uuid === u; });
    return a.length ? Promise.resolve(a) : Promise.reject(mkErr('NotFoundError', 'No Services matching UUID ' + u + ' found in Device.'));
  };

  function Dev(id, name) { Ev.call(this); this.id = id; this.name = name || null; this.gatt = new Gatt(this); }
  Dev.prototype = Object.create(Ev.prototype);
  Dev.prototype.watchAdvertisements = function () { return Promise.resolve(); };
  Dev.prototype.forget = function () { var p = call('forget', { dev: this.id }); return p && p.catch ? p.catch(function () { }) : Promise.resolve(); };

  var devOf = function (id, name) { var d = devs[id]; if (!d) d = devs[id] = new Dev(id, name); else if (name) d.name = name; return d; };

  window.__nb = {
    data: function (id, svc, chr, b) {
      var d = devs[id]; if (!d) return;
      var s = d.gatt._s.filter(function (x) { return x.uuid === svc; })[0];
      var c = s && s._c.filter(function (x) { return x.uuid === chr; })[0]; if (!c) return;
      var u = unb64(b); c.value = new DataView(u.buffer);
      c.dispatchEvent({ type: 'characteristicvaluechanged', target: c, currentTarget: c });
    },
    gone: function (id) {
      var d = devs[id]; if (!d) return;
      var was = d.gatt.connected; d.gatt.connected = false;
      if (was) d.dispatchEvent({ type: 'gattserverdisconnected', target: d, currentTarget: d });
    }
  };

  var bt = new Ev();
  bt.getAvailability = function () { return call('available').then(function (r) { return !!r; }, function () { return true; }); };
  bt.requestDevice = function () {
    return call('request').then(function (r) {
      if (!r) throw mkErr('NotFoundError', 'User cancelled the requestDevice() chooser.');
      return devOf(r.id, r.name);
    }, function (e) { throw wrapErr(e); });
  };
  bt.getDevices = function () {
    return call('known').then(function (a) { return (a || []).map(function (x) { return devOf(x.id, x.name); }); }, function () { return []; });
  };
  try { Object.defineProperty(Navigator.prototype, 'bluetooth', { get: function () { return bt; }, configurable: true }); }
  catch (e) { try { Object.defineProperty(navigator, 'bluetooth', { value: bt, configurable: true }); } catch (x) { } }

  // live values for the widgets and the background reader
  window.__nbLive = function (o) { var p = call('live', o || {}); if (p && p.catch) p.catch(function () { }); };
  window.__nbNative = true;
})();
