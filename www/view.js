/* The glowing car. Two layers, so a weak car screen can keep up:
   1. the car itself (WebGL): shell, lines, engine, motor, battery. Drawn once and kept; drawn again only when the view, the colour or a part's state changes.
   2. what moves (plain 2D, #mov): road, wheels, energy, wind, brake lights, pistons when close up. Cheap, drawn every frame. */
var View = (function () {
  'use strict';
  var cv, gl, W = 0, H = 0, dpr = 1, P = {}, B = {}, G = {}, ok = false, M = new Float32Array(16), eye = [0, 0, 0];
  var yaw = 1.0, pitch = .26, yawT = 1.0, pitchT = .26, drag = null, touched = 0, col = [.6, .7, .75], colT = [.6, .7, .75], t = 0, road = 0, spin = 0, port = false;
  var st = { fan: 0, kw: 0, rpm: 0, brake: false, b: 0, e: 0, w: 0, soc: 0, v: 0, on: false };
  function raw(b) { var s = atob(b), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }

  var BODY_V = 'attribute vec3 p,n;attribute float g;uniform mat4 m;uniform vec3 e;varying float f,k,zz;varying vec3 N,Q;void main(){vec3 q=p*.001;zz=q.z;Q=q;N=n;vec3 v=normalize(e-q);f=1.-abs(dot(normalize(n),v));k=g;gl_Position=m*vec4(q,1.);}';
  // ev: gloss, for the best level: the horizon and the passing street lamp mirrored in paint and glass. dk: only darkens what is behind
  var BODY_F = 'precision highp float;uniform vec3 c,e;uniform float a,rv,tl,ev,lz,ls,dk;varying float f,k,zz;varying vec3 N,Q;void main(){if(zz>rv)discard;if(dk>0.){gl_FragColor=vec4(0.,0.,0.,dk);return;}vec3 o=c;float s=.035+.42*f*f*f;if(k>.5&&k<1.5)s*=.55;if(k>1.5&&k<3.5){o=mix(c,vec3(1.),.8);s=.1+.3*f;}if(k>3.5){o=vec3(1.,.22,.2);s=(.14+.4*f)*tl;}s+=.9*exp(-(rv-zz)*(rv-zz)*60.);vec3 q=o*s;if(ev>0.){vec3 v=normalize(e-Q),n=normalize(N);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);float fr=.18+.82*pow(1.-max(dot(n,v),0.),3.);q+=(c*.5+vec3(.5,.55,.62))*exp(-pow((r.y-.06)*7.,2.))*.17*fr*ev;q+=mix(c,vec3(.75,.85,1.),.6)*smoothstep(.55,1.,r.y)*.07*ev;vec3 L=normalize(vec3(ls*4.2,3.4,lz)-Q);float h=max(dot(r,L),0.);q+=vec3(1.,.82,.58)*(pow(h,110.)*.8+pow(h,16.)*.035)*exp(-lz*lz*.03)*ev;}q*=a;gl_FragColor=vec4(q,max(q.r,max(q.g,q.b)));}';
  // each line is a thin ribbon facing the viewer: a bright core with a soft halo. d runs along the line, for moving energy
  // u0 and u1 are the points before and after: neighbouring pieces share one slanted edge, so nothing is drawn twice at a joint
  var LINE_V = 'attribute vec3 p,q,u0,u1;attribute vec2 k;attribute float d;uniform mat4 m;uniform vec2 r;uniform float w;uniform vec3 mv;varying float x,s,z,zz,hh;vec2 sc(vec4 a){return a.xy/a.w*r;}void main(){zz=(k.y<.5?p.z:q.z)+mv.z;hh=k.y<.5?p.y:q.y;vec4 a=m*vec4(p+mv,1.),b=m*vec4(q+mv,1.);bool st=k.y<.5;vec2 A=sc(a),B=sc(b),h=B-A;float L=max(length(h),1e-4);h/=L;vec4 o=st?a:b;vec3 e=st?u0:u1,me=st?p:q;vec2 g=vec2(-h.y,h.x),n=g*k.x;if(e!=me){vec2 E=sc(m*vec4(e+mv,1.)),j=st?A-E:E-B;float l=length(j);if(l>.01){vec2 t=h+j/l;float c=length(t);if(c>1.){t/=c;vec2 y=vec2(-t.y,t.x);n=y*k.x/dot(y,g);}}}o.xy+=n*w/r*o.w;x=k.x;s=d;z=o.w;gl_Position=o;}';
  var LINE_F = 'precision mediump float;uniform vec3 c;uniform float a,mode,t,rv,sw;varying float x,s,z,zz,hh;void main(){if(zz>rv)discard;float y=abs(x),i=exp(-y*y*26.)+.2*exp(-y*y*3.5)*(1.-y);vec3 o=c;if(mode>.5&&mode<1.5||mode>4.5){float f=fract((mode>4.5?-s:s)*1.7-t),q=smoothstep(.3,.93,f)*smoothstep(1.,.94,f),wd=mix(.1,.75,q*q);i=.5*exp(-y*y*50.)+exp(-y*y/(wd*wd)*3.)*q*1.25*(1.-y);o=mix(c,vec3(1.),q*q*q*.42*exp(-y*y*14.));}if(mode>1.5&&mode<2.5)i*=smoothstep(11.5,5.,z);if(mode>2.5&&mode<3.5)i*=exp(-hh*1.9);if(mode>3.5&&mode<4.5)i*=smoothstep(29.,14.,z)*smoothstep(1.,3.5,z);float g=exp(-(zz-sw)*(zz-sw)*9.);i*=1.+1.6*g;o=mix(o,vec3(1.),g*.5);float e=mode>3.5&&mode<4.5?0.:exp(-(rv-zz)*(rv-zz)*40.);o=mix(o,vec3(1.),e);i*=1.+2.*e;vec3 r=o*i*a;gl_FragColor=vec4(r,max(r.r,max(r.g,r.b)));}';
  function prog(v, f) { var p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }); gl.linkProgram(p); var o = { p: p, a: {}, u: {} }, i, n; for (i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { n = gl.getActiveAttrib(p, i).name; o.a[n] = gl.getAttribLocation(p, n); } for (i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { n = gl.getActiveUniform(p, i).name; o.u[n] = gl.getUniformLocation(p, n); } return o; }
  function buf(a, el) { var b = gl.createBuffer(), k = el ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER; gl.bindBuffer(k, b); gl.bufferData(k, a, gl.STATIC_DRAW); return b; }

  /* ---------- shapes ---------- */
  function lines(segs) {                                             // [[ax,ay,az,bx,by,bz,dA,dB], ...] in metres
    var v = new Float32Array(segs.length * 60), ix = new Uint16Array(segs.length * 6), o = 0, at = {}, dir = segs.map(function (s) { var x = s[3] - s[0], y = s[4] - s[1], z = s[5] - s[2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; });
    function key(s, e) { return Math.round(s[e * 3] * 1000) + ',' + Math.round(s[e * 3 + 1] * 1000) + ',' + Math.round(s[e * 3 + 2] * 1000); }
    segs.forEach(function (s, i) { for (var e = 0; e < 2; e++) { var k = key(s, e); (at[k] = at[k] || []).push(i * 2 + e); } });
    // at each joint, the two pieces that run on most smoothly belong together
    function mate(me, all) { var b = -1, bd = .5, i = me >> 1, sg = me & 1 ? 1 : -1; all.forEach(function (t) { if (t === me || t >> 1 === i) return; var g = dir[t >> 1], f = dir[i], c = (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) * sg * (t & 1 ? -1 : 1); if (c > bd) { bd = c; b = t; } }); return b; }
    function next(i, e) { var all = at[key(segs[i], e)], me = i * 2 + e, t = mate(me, all); if (t < 0 || mate(t, all) !== me) return segs[i].slice(e * 3, e * 3 + 3); return segs[t >> 1].slice(t & 1 ? 0 : 3, t & 1 ? 3 : 6); }
    segs.forEach(function (s, i) { var a = next(i, 0), b = next(i, 1); [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(function (k) { v.set([s[0], s[1], s[2], s[3], s[4], s[5], k[0], k[1], k[1] ? s[7] || 0 : s[6] || 0, a[0], a[1], a[2], b[0], b[1], b[2]], o); o += 15; }); ix.set([0, 1, 2, 2, 1, 3].map(function (n) { return n + i * 4; }), i * 6); });
    return { v: buf(v), i: buf(ix, 1), n: ix.length };
  }
  function ring(cx, cy, cz, r, n, ax) { var s = [], i, a, b; for (i = 0; i < n; i++) { a = i / n * 6.2832; b = (i + 1) / n * 6.2832; s.push(ax === 'x' ? [cx, cy + Math.sin(a) * r, cz + Math.cos(a) * r, cx, cy + Math.sin(b) * r, cz + Math.cos(b) * r] : [cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r, cx + Math.cos(b) * r, cy, cz + Math.sin(b) * r]); } return s; }
  function path(pts) { var d = 0, o = []; for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); o.push([a[0], a[1], a[2], b[0], b[1], b[2], d, d + l]); d += l; } return o; }
  function curve(p, n) { var o = [], k = p.length - 1, i; for (i = 0; i <= n * k; i++) { var u = i / n, s = Math.min(k - 1, Math.floor(u)), f = u - s, g = function (q) { return p[Math.max(0, Math.min(k, q))]; }, a = g(s - 1), b = g(s), c = g(s + 1), d = g(s + 2); o.push([0, 1, 2].map(function (x) { return .5 * (2 * b[x] + (c[x] - a[x]) * f + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * f * f + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * f * f * f); })); } return o; }
  // a part = glassy curved surfaces plus the lines a person would draw on them
  function Part() { this.v = []; this.ix = []; this.s = []; }
  Part.prototype = {
    skin: function (rows, nor, loop) {                                // rows of points joined into a surface
      var b = this.v.length / 7, n = rows[0].length, me = this; rows.forEach(function (w, i) { w.forEach(function (q, j) { var m = nor[i][j]; me.v.push(q[0] * 1000, q[1] * 1000, q[2] * 1000, m[0], m[1], m[2], 0); }); });
      for (var i = 0; i < rows.length - 1; i++) for (var j = 0; j < (loop ? n : n - 1); j++) { var a = b + i * n + j, c = b + i * n + (j + 1) % n; this.ix.push(a, c, a + n, c, c + n, a + n); }
    },
    ln: function (p, close) { for (var i = 1; i < p.length; i++) this.s.push(p[i - 1].concat(p[i])); if (close) this.s.push(p[p.length - 1].concat(p[0])); return this; },
    // round tube along points; o.r radius (number or function of 0..1), o.k sides, o.ring draw every n-th ring, o.long lengthwise lines
    tube: function (pts, o) {
      var k = o.k || 14, rows = [], nor = [], n = pts.length, me = this, up = null; pts.forEach(function (p, i) {
        var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
        if (!up) up = Math.abs(d[1]) > .8 ? [0, 0, 1] : [0, 1, 0]; var e = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], m = Math.hypot(e[0], e[1], e[2]) || 1; e = [e[0] / m, e[1] / m, e[2] / m]; up = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]];
        var R = typeof o.r === 'function' ? o.r(i / (n - 1)) : o.r, w = [], q = []; for (var j = 0; j < k; j++) { var c = Math.cos(j / k * 6.2832), z = Math.sin(j / k * 6.2832), v = [e[0] * c + up[0] * z, e[1] * c + up[1] * z, e[2] * c + up[2] * z]; q.push(v); w.push([p[0] + v[0] * R, p[1] + v[1] * R, p[2] + v[2] * R]); } rows.push(w); nor.push(q);
      }); if (o.skin !== 0) this.skin(rows, nor, 1); rows.forEach(function (w, i) { if (i % (o.ring || 1) === 0 || i === n - 1) me.ln(w, 1); }); for (var j = 0; j < (o.long || 0); j++) me.ln(rows.map(function (w) { return w[Math.floor(j * k / o.long)]; })); return this;
    },
    // rounded shape pulled along an axis ('x' or 'y'); cuts: [place, from1, to1, from2, to2, corner]
    loft: function (ax, cuts, o) {
      o = o || {}; var c = o.c || 5, rows = [], nor = [], me = this; cuts.forEach(function (q) { var w = [], m = []; [[q[2] - q[5], q[4] - q[5], 0], [q[1] + q[5], q[4] - q[5], 1], [q[1] + q[5], q[3] + q[5], 2], [q[2] - q[5], q[3] + q[5], 3]].forEach(function (h) { for (var i = 0; i < c; i++) { var a = (h[2] + i / (c - 1)) * 1.5708, u = Math.cos(a), v = Math.sin(a), A = h[0] + u * q[5], B = h[1] + v * q[5]; w.push(ax === 'x' ? [q[0], A, B] : [A, q[0], B]); m.push(ax === 'x' ? [0, u, v] : [u, 0, v]); } }); rows.push(w); nor.push(m); });
      if (o.skin !== 0) this.skin(rows, nor, 1); rows.forEach(function (w, i) { if (!o.at || o.at.indexOf(i) >= 0) me.ln(w, 1); }); if (o.long !== 0) for (var j = 0; j < 4 * c; j++) if (j % c === 0 || j % c === c - 1) me.ln(rows.map(function (w) { return w[j]; })); return this;
    },
    done: function () { return { b: this.ix.length ? { v: buf(new Float32Array(this.v)), i: buf(new Uint16Array(this.ix), 1), n: this.ix.length } : null, l: lines(this.s) }; }
  };
  function circ(x, y, z, r, n, ax) { var o = []; for (var i = 0; i < n; i++) { var a = i / n * 6.2832, c = Math.cos(a) * r, d = Math.sin(a) * r; o.push(ax === 'x' ? [x, y + d, z + c] : ax === 'y' ? [x + c, y, z + d] : [x + c, y + d, z]); } return o; }
  var CX = [.13, .25, .37, .49], CY = .462, CZ = -1.6, THROW = .034, ROD = .125;             // cylinders along the car's width, crank centre
  function engine() {
    var e = new Part(), i;
    e.loft('y', [[.35, .16, .46, -1.67, -1.53, .03], [.375, .11, .51, -1.7, -1.5, .04], [.41, .08, .54, -1.72, -1.48, .04]]);                                     // oil pan
    e.loft('x', [[.07, .42, .7, -1.7, -1.5, .025], [.19, .42, .7, -1.695, -1.505, .025], [.31, .42, .7, -1.695, -1.505, .025], [.43, .42, .7, -1.695, -1.505, .025], [.55, .42, .7, -1.7, -1.5, .025]]);   // block, ribbed between cylinders
    e.loft('x', [[.065, .705, .765, -1.705, -1.495, .012], [.555, .705, .765, -1.705, -1.495, .012]]);                                                         // head
    e.loft('x', [[.075, .77, .81, -1.68, -1.52, .018], [.09, .77, .835, -1.69, -1.51, .032], [.53, .77, .835, -1.69, -1.51, .032], [.545, .77, .81, -1.68, -1.52, .018]]);   // cam cover
    CX.forEach(function (x) {
      e.tube([[x, .55, CZ], [x, .59, CZ], [x, .63, CZ], [x, .7, CZ]], { r: .048, k: 18 });                                                                  // cylinder
      e.tube([[x, .835, CZ], [x, .855, CZ], [x, .857, CZ], [x, .885, CZ]], { r: function (u) { return u < .5 ? .021 : .014; }, k: 10 });                          // spark coil
      e.tube(curve([[x, .735, -1.705], [x, .75, -1.76], [x, .8, -1.8], [x, .845, -1.77]], 4), { r: .021, k: 10, ring: 3, long: 4 });                              // intake runner, at the front
      e.tube(curve([[x, .73, -1.495], [x, .71, -1.44], [.31 + (x - .31) * .55, .62, -1.425], [.31 + (x - .31) * .16, .53, -1.43]], 4), { r: .017, k: 9, ring: 4, long: 3 });   // exhaust, at the back
    });
    e.tube([[.09, .85, -1.755], [.11, .85, -1.755], [.51, .85, -1.755], [.53, .85, -1.755]], { r: function (u) { return u === 0 || u === 1 ? .02 : .036; }, k: 14, long: 7 });    // intake plenum
    e.tube(curve([[.53, .85, -1.755], [.6, .85, -1.74], [.64, .87, -1.66]], 5), { r: .03, k: 12, ring: 1 });                                                    // air hose, ribbed
    e.tube([[.31, .54, -1.43], [.31, .5, -1.43], [.31, .47, -1.43], [.31, .4, -1.43], [.31, .37, -1.43]], { r: function (u) { return u > .2 && u < .8 ? .045 : .024; }, k: 14, long: 7 });   // catalyst
    e.tube([[.2, .44, -1.71], [.2, .44, -1.79]], { r: .033, k: 14, long: 7 });                                                                              // oil filter
    [[CY, -1.6, .056], [.62, -1.665, .036], [.6, -1.545, .026], [.755, -1.6, .046]].forEach(function (p) { e.tube([[.57, p[0], p[1]], [.592, p[0], p[1]]], { r: p[2], k: 22 }); e.ln(circ(.592, p[0], p[1], p[2] * .4, 12, 'x'), 1); for (i = 0; i < 5; i++) { var a = i / 5 * 6.2832; e.ln([[.592, p[0] + Math.sin(a) * p[2] * .4, p[1] + Math.cos(a) * p[2] * .4], [.592, p[0] + Math.sin(a) * p[2], p[1] + Math.cos(a) * p[2]]]); } });   // pulleys
    [.576, .586].forEach(function (x) { e.ln(curve([[x, .404, -1.6], [x, .43, -1.65], [x, .53, -1.692], [x, .62, -1.703], [x, .66, -1.67], [x, .72, -1.632], [x, .802, -1.6], [x, .77, -1.556], [x, .66, -1.52], [x, .59, -1.519], [x, .5, -1.553], [x, .43, -1.555], [x, .404, -1.6]], 4)); });   // belt
    return e.done();
  }
  function crank() {                                                  // moves every frame: crankshaft, rods and pistons, geared like the real thing
    var q = [], add = function (p, c) { for (var i = 1; i < p.length; i++) q.push(p[i - 1].concat(p[i])); if (c) q.push(p[p.length - 1].concat(p[0])); };
    var last = [.07, CY, CZ]; CX.forEach(function (x, i) {
      var a = phase + [0, 3.1416, 3.1416, 0][i], y = CY + Math.cos(a) * THROW, z = CZ + Math.sin(a) * THROW, py = y + Math.sqrt(ROD * ROD - (z - CZ) * (z - CZ));
      add([last, [x - .03, CY, CZ], [x - .022, y, z], [x + .022, y, z], [x + .03, CY, CZ]]); last = [x + .03, CY, CZ]; add(circ(x, y, z, .017, 10, 'x'), 1);
      add([[x - .008, y, z], [x - .006, py, CZ]]); add([[x + .008, y, z], [x + .006, py, CZ]]); [py - .012, py + .018, py + .03].forEach(function (h) { add(circ(x, h, CZ, .044, 16, 'y'), 1); }); [0, 4, 8, 12].forEach(function (k) { var b = k / 16 * 6.2832; add([[x + Math.cos(b) * .044, py - .012, CZ + Math.sin(b) * .044], [x + Math.cos(b) * .044, py + .03, CZ + Math.sin(b) * .044]]); });
    }); add([last, [.57, CY, CZ]]); return q;
  }
  function modules(a, b) {                                            // battery modules a to b of 28: thin ribbed slabs standing side by side, joined by copper bars
    var m = new Part(), i, W = 1 / 28; for (i = a; i < b; i++) { var x = -.5 + i * W, x0 = x + W * .14, x1 = x + W * .86, xm = (x0 + x1) / 2; m.loft('x', [[x0, .475, .645, 1.34, 1.71, .022], [x1, .475, .645, 1.34, 1.71, .022]], { c: 4 });
      [.52, .56, .6].forEach(function (y) { m.ln([[x1, y, 1.375], [x1, y, 1.675]]); }); [1.385, 1.665].forEach(function (z, k) { m.ln(circ(xm, .658, z, .0085, 8, 'y'), 1); if ((i + k) % 2 === 0 && i + 1 < b) m.ln([[xm, .66, z], [xm + W, .66, z]]); }); m.ln([[xm, .645, 1.46], [xm, .652, 1.475], [xm, .652, 1.575], [xm, .645, 1.59]]); }
    return m.done();
  }
  function packCase() {
    var c = new Part(), i; c.loft('y', [[.43, -.52, .52, 1.32, 1.73, .04], [.445, -.535, .535, 1.305, 1.745, .05], [.475, -.535, .535, 1.305, 1.745, .05]]);                          // tray
    [-.515, -.172, .172, .515].forEach(function (x) { c.loft('x', [[x - .012, .45, .69, 1.315, 1.735, .05], [x + .012, .45, .69, 1.315, 1.735, .05]], { long: 0 }); });                       // straps
    [[.69, 1.37], [.69, 1.68]].forEach(function (p) { c.tube([[-.515, p[0], p[1]], [.515, p[0], p[1]]], { r: .007, k: 6 }); });
    var sp = []; for (i = 0; i <= 26; i++) { var a = i / 26 * 6.2832 - 1.2, R = .062 + i / 26 * .03; sp.push([Math.sin(a) * R, Math.cos(a) * R]); } [.575, .64].forEach(function (x) { c.ln(sp.map(function (q) { return [x, .56 + q[0], 1.5 + q[1]]; })); c.ln(circ(x, .56, 1.5, .052, 20, 'x'), 1); }); for (i = 0; i <= 26; i += 3) c.ln([[.575, .56 + sp[i][0], 1.5 + sp[i][1]], [.64, .56 + sp[i][0], 1.5 + sp[i][1]]]);   // fan housing
    c.tube(curve([[.607, .6, 1.42], [.61, .66, 1.36], [.6, .7, 1.27], [.62, .7, 1.14]], 5), { r: .036, k: 12, ring: 1 });                                          // cooling hose
    return c.done();
  }
  function fanBlades() { var q = [], i; for (i = 0; i < 12; i++) { var a = i / 12 * 6.2832 + fanTurn, b = a + .35; [.585, .63].forEach(function (x) { q.push([x, .56 + Math.sin(a) * .02, 1.5 + Math.cos(a) * .02, x, .56 + Math.sin(b) * .05, 1.5 + Math.cos(b) * .05]); }); q.push([.585, .56 + Math.sin(b) * .05, 1.5 + Math.cos(b) * .05, .63, .56 + Math.sin(b) * .05, 1.5 + Math.cos(b) * .05]); } return q; }
  function motors() {                                                 // the generator and the larger drive motor: housing, copper windings, rotor
    var m = new Part(), i; [[-.17, -.05, .135], [-.43, -.24, .165]].forEach(function (g) { var x0 = g[0], x1 = g[1], R = g[2], w; m.tube([[x0 - .012, .5, CZ], [x0, .5, CZ], [(x0 + x1) / 2, .5, CZ], [x1, .5, CZ], [x1 + .012, .5, CZ]], { r: function (u) { return u === 0 || u === 1 ? R * .9 : R; }, k: 30, long: 10 });
      [x0, x1].forEach(function (x, k) { w = []; for (i = 0; i <= 96; i++) { var a = i / 96 * 6.2832, q = R * (.74 + .1 * Math.sin(a * 12)); w.push([x + (k ? 1 : -1) * .016 * Math.cos(a * 12), .5 + Math.sin(a) * q, CZ + Math.cos(a) * q]); } m.ln(w); m.ln(circ(x, .5, CZ, R * .55, 24, 'x'), 1); }); m.tube([[x0 - .03, .5, CZ], [x1 + .03, .5, CZ]], { r: .022, k: 10, long: 5 }); });
    return m.done();
  }
  function small12() { var m = new Part(), i; m.loft('y', [[.4, .565, .735, 1.85, 2.01, .02], [.535, .565, .735, 1.85, 2.01, .02], [.54, .56, .74, 1.845, 2.015, .022], [.565, .56, .74, 1.845, 2.015, .022]]); [.6, .7].forEach(function (x) { m.tube([[x, .565, 1.88], [x, .59, 1.88]], { r: .011, k: 10, long: 5 }); }); for (i = 0; i < 6; i++) m.ln(circ(.583 + i * .0265, .566, 1.96, .008, 8, 'y'), 1); m.ln(curve([[.6, .58, 1.98], [.62, .625, 1.98], [.68, .625, 1.98], [.7, .58, 1.98]], 4)); return m.done(); }
  function drop(o) { if (!o) return; for (var n = 0; n < 8; n++) gl.disableVertexAttribArray(n); [o.b, o.l || o].forEach(function (x) { if (x && x.v) { gl.deleteBuffer(x.v); gl.deleteBuffer(x.i); } }); }
  var fanTurn = 0, litNow = -1, stale = true, weak = false, last = false, slowN = 0, drewAt = 0, ver = 0, drawn = 0, cost = 33;
  var AF = -1.34, AR = 1.36, TX = .76, TR = .326, HUB = [[-TX, AF], [TX, AF], [-TX, AR], [TX, AR]];      // front left, front right, rear left, rear right
  function paths() {
    // paths for the moving layer, in metres
    var cb = [[-.2, .56, 1.32], [-.24, .36, 1.0], [-.24, .27, .3], [-.24, .28, -.7], [-.22, .4, -1.42]], cp = curve(cb, 16), i;
    G.cab = curve(cb, 8); G.shaft = [[.5, .52, -1.6], [.3, .52, -1.6], [.1, .52, -1.6], [-.1, .52, -1.6]];
    G.axL = curve([[-.2, .48, -1.55], [-.4, .36, -1.4], [-TX, TR, AF]], 6); G.axR = curve([[-.2, .44, -1.5], [.2, .34, -1.34], [TX, TR, AF]], 8);
    G.str = [0, 3.14].map(function (o) { return cp.map(function (p, i) { var a = i * .55 + o, f = Math.min(1, i / 6, (cp.length - 1 - i) / 6) * .06; return [p[0] + Math.cos(a) * f, p[1] + Math.sin(a) * f, p[2]]; }); });
    G.air = []; for (i = -4; i <= 4; i++) { var sx = i * .23, dr = Math.pow(Math.abs(i) / 4, 2.2); G.air.push(curve([[sx * .9, .62, -4.4], [sx, .66, -2.9], [sx * 1.05, .9 - dr * .1, -2.0], [sx * 1.06, 1.12 - dr * .1, -1.2], [sx * 1.0, 1.6 - dr * .16, -.15], [sx, 1.62 - dr * .16, .6], [sx, 1.4 - dr * .12, 1.7], [sx * .95, 1.26, 2.35]], 5)); }
    [-1, 1].forEach(function (q) { [.45, .8].forEach(function (y) { G.air.push(curve([[q * .7, y, -4.4], [q * .82, y, -2.7], [q * 1.02, y, -1.5], [q * 1.03, y, 1.4], [q * .95, y, 2.35]], 6)); }); });
  }
  function build() {
    var v = new Int16Array(raw(CAR.v)), n = new Int8Array(raw(CAR.n)), g = new Uint8Array(raw(CAR.g)), ix = new Uint16Array(raw(CAR.t)), l = new Int16Array(raw(CAR.l)), lg = new Uint8Array(raw(CAR.lg)), i, a = new Float32Array(g.length * 7), s = [[], [], []];
    for (i = 0; i < g.length; i++) a.set([v[i * 3], v[i * 3 + 1], v[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2], g[i]], i * 7);
    B.body = { v: buf(a), i: buf(ix, 1), n: ix.length };
    for (i = 0; i < lg.length; i++) s[lg[i] === 2 ? 1 : lg[i] === 4 ? 2 : 0].push(Array.prototype.slice.call(l, i * 6, i * 6 + 6).map(function (x) { return x / 1000; }));
    B.shell = lines(s[0]); B.lamp = lines(s[1]); B.tail = lines(s[2]); G.tail = s[2];
    var ty = [], sp = [], k; HUB.forEach(function (h) { var o = h[0] < 0 ? -.1 : .1; [-.0, o].forEach(function (q) { ty = ty.concat(ring(h[0] + q, TR, h[1], TR, 40, 'x'), ring(h[0] + q, TR, h[1], TR * .72, 32, 'x')); }); });
    B.tire = lines(ty); for (k = 0; k < 10; k++) { var c = k / 10 * 6.2832; sp.push([0, Math.sin(c) * .04, Math.cos(c) * .04, 0, Math.sin(c + .12) * TR * .7, Math.cos(c + .12) * TR * .7]); } G.spoke = sp;
    B.eng = engine(); B.pack = packCase(); B.mot = motors(); B.b12 = small12(); litNow = -1;
    B.cab = lines(path(curve([[-.2, .56, 1.32], [-.24, .36, 1.0], [-.24, .27, .3], [-.24, .28, -.7], [-.22, .4, -1.42]], 10)));
    paths(); B.str = G.str.map(function (o) { return lines(path(o)); }); B.shaft = lines(path(G.shaft)); B.axL = lines(path(G.axL)); B.axR = lines(path(G.axR)); B.beam = beams(); B.postL = post(-1); B.postR = post(1); B.bulb = lines([[-.25, 4.3, 0, .25, 4.3, 0]]);
  }

  /* ---------- the best level: light that spills (bloom) and the car mirrored in a wet road ---------- */
  var best = false, sweep = 40, FX = null, woke = Date.now();
  var QV = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}', QH = 'precision highp float;uniform sampler2D s;uniform vec2 h;uniform float k;varying vec2 v;';
  var DOWN = QH + 'void main(){vec4 o=texture2D(s,v)*4.;o+=texture2D(s,v+h)+texture2D(s,v-h)+texture2D(s,v+vec2(h.x,-h.y))+texture2D(s,v+vec2(-h.x,h.y));gl_FragColor=o*.125*k;}';
  var UP = QH + 'void main(){vec4 o=texture2D(s,v+vec2(-h.x*2.,0.))+texture2D(s,v+vec2(h.x*2.,0.))+texture2D(s,v+vec2(0.,h.y*2.))+texture2D(s,v+vec2(0.,-h.y*2.));o+=2.*(texture2D(s,v+h)+texture2D(s,v-h)+texture2D(s,v+vec2(h.x,-h.y))+texture2D(s,v+vec2(-h.x,h.y)));gl_FragColor=o/12.*k;}';
  var MIX = QH + 'uniform sampler2D b;uniform float tm;void main(){vec2 q=v-.5;float r2=dot(q,q);vec2 o=q*r2*.006;vec3 c=vec3(texture2D(s,v+o).r,texture2D(s,v).g,texture2D(s,v-o).b),g=texture2D(b,v).rgb;c+=g*k*(1.-c*.5);c=c*(1.+c*.12);c=max(mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.22),0.);c*=1.-r2*.6;c=c*1.1;c=c/(1.+max(c-.75,0.)*.55);c=mix(c,c*c*(3.-2.*c),.3);c+=(fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;gl_FragColor=vec4(clamp(c,0.,1.),1.);}';
  function target(w, h, deep) {
    var o = { w: Math.max(2, w | 0), h: Math.max(2, h | 0), t: gl.createTexture(), f: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); if (deep) { o.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, o.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, o.w, o.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.d); }
    o.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return o;
  }
  function fx() {                                                     // the pictures in between, made again when the screen size changes
    if (FX && FX.w === W && FX.h === H) return FX.ok; if (FX) FX.all.forEach(function (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); if (o.d) gl.deleteRenderbuffer(o.d); });
    FX = { w: W, h: H, main: target(W, H, 1), mir: target(W / 2, H / 2), m2: target(W / 4, H / 4), b: [], quad: FX && FX.quad || buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])) }; for (var i = 1; i < 7; i++) FX.b.push(target(W >> i, H >> i)); FX.env = target(W / 2, H / 2); FX.all = [FX.main, FX.mir, FX.m2, FX.env].concat(FX.b);
    if (!P.down) { P.down = prog(QV, DOWN); P.up = prog(QV, UP); P.mix = prog(QV, MIX); P.env = prog(QV, ENV); P.beam = prog(BEAM_V, BEAM_F); } return FX.ok = FX.all.every(function (o) { return o.ok; });
  }
  function pass(p, src, dst, k, add, two) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : H); gl.disable(gl.DEPTH_TEST); if (add) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND);
    gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(p.u.s, 0); if (two) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, two.t); gl.uniform1i(p.u.b, 1); gl.activeTexture(gl.TEXTURE0); } if (p.u.h) gl.uniform2f(p.u.h, .5 / src.w * 1.6, .5 / src.h * 1.6); gl.uniform1f(p.u.k, k); if (p.u.tm) gl.uniform1f(p.u.tm, clock * 60 % 97);
    gl.bindBuffer(gl.ARRAY_BUFFER, FX.quad); gl.enableVertexAttribArray(p.a.p); gl.vertexAttribPointer(p.a.p, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindTexture(gl.TEXTURE_2D, null);
  }
  function mirror(th, dim) {
    var m0 = M, i; M = new Float32Array(m0); for (i = 4; i < 8; i++) M[i] = -M[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, FX.mir.f); gl.viewport(0, 0, FX.mir.w, FX.mir.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    ln(B.shell, col, .5 * dim, th * 3, 3); ln(B.tire, col, .55 * dim, th * 3, 3); ln(B.lamp, mixc(col, WHITE, .75), .7 * dim, th * 3, 3); ln(B.tail, RED, (.8 + brakeNow * 1.6) * dim, th * 3, 3); if (st.on && st.e) ln(B.eng.l, AMBER, .14, th * 2, 3); energy(th * 1.4, .8); M = m0; pass(P.down, FX.mir, FX.m2, 1);
  }
  function glow() { var b = FX.b, i; pass(P.down, FX.main, b[0], 1); for (i = 1; i < b.length; i++) pass(P.down, b[i - 1], b[i], 1); for (i = b.length - 2; i >= 0; i--) pass(P.up, b[i + 1], b[i], i ? .72 : 1, i > 0); pass(P.mix, FX.main, null, .62, false, b[0]); }

  /* ---------- the night around the car (best level): wet road, city, street lamps, headlights. One picture, worked out per pixel at half size ---------- */
  var ENV = `precision highp float;varying vec2 v;uniform sampler2D s,b;uniform vec3 ex,ey,ez,e,col;uniform vec2 of,sc;uniform float rd,lamp,on,brk,dimk,low,tm,side,top;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=mod(i.y,n),c=mod(i.y+1.,n);return mix(mix(h1(vec2(i.x,a)),h1(vec2(i.x+1.,a)),f.x),mix(h1(vec2(i.x,c)),h1(vec2(i.x+1.,c)),f.x),f.y);}
vec3 sky(vec3 d,float soft){
 float h=d.y/max(length(d.xz),.001),az=atan(d.x,-d.z)*10.18592;
 vec3 c=mix(vec3(.013,.022,.036),vec3(.002,.004,.008),smoothstep(0.,.55,h));
 c+=(vec3(.05,.045,.05)+col*.075)*exp(-max(h,0.)*11.);
 float hill=.03+.055*ns(vec2(3.,az*.5),32.)+.018*ns(vec2(9.,az*2.),128.);
 if(soft<.5&&h>hill){vec2 q=vec2(az*5.,h*70.),i=floor(q);float r=h1(i+7.);vec2 f=fract(q)-.5-.3*(vec2(h1(i),h1(i+3.))-.5);c+=step(.955,r)*exp(-dot(f,f)*90.)*(.35+.3*sin(tm*1.5+r*900.))*smoothstep(.06,.3,h);}
 c=mix(c,vec3(.006,.011,.018)+col*.012,smoothstep(hill+.004,hill-.004,h)*(1.-soft*.4));
 float x=az*3.,i=floor(x),r=h1(vec2(mod(i,192.),4.)),t=.012+.085*r*r*r+.02*ns(vec2(1.,az*.5),32.),w=smoothstep(t+.002+soft*.03,t-.002-soft*.02,h);
 vec2 g=vec2(fract(x)*6.,h*210.),k=floor(g);float l=h1(k+vec2(mod(i,192.)*7.,1.)),lit=step(.66,l)*step(.12,fract(g.x))*step(.25,fract(g.y));
 vec3 lc=mix(vec3(1.,.72,.4),vec3(.6,.82,1.),step(.8,h1(vec2(mod(i,192.),9.))));
 c=mix(c,vec3(.005,.009,.014),w*.85*(1.-soft));c+=lc*w*step(0.,h)*lit*(.08+.2*fract(l*17.))*(1.-soft);c+=vec3(1.,.74,.46)*soft*.05*(.35+ns(vec2(2.,az*.5),32.)*.5+ns(vec2(5.,az*2.),128.)*.7)*smoothstep(.13,.0,h);
 return c;}
void main(){
 vec2 n=(v*2.-1.-of)*sc;vec3 d=normalize(ex*n.x+ey*n.y-ez);vec3 c;
 if(d.y>-.004){c=sky(d,0.);}
 else{
  float t=-e.y/d.y;vec3 p=e+d*t;float z=p.z-rd,far=1.-exp(-t*.028);
  float g=ns(vec2(p.x*22.,z*22.),1408.)*.6+ns(vec2(p.x*47.,z*47.),3008.)*.4,near=exp(-t*.09);
  float pd=smoothstep(.36,.66,ns(vec2(p.x*.55+3.,z*.5),32.)*.65+ns(vec2(p.x*1.9,z*2.),128.)*.35);     // where water stands
  vec2 rp=(vec2(ns(vec2(p.x*7.,z*8.+tm*.0),512.),ns(vec2(p.x*7.+40.,z*8.),512.))-.5)*(1.-pd*.8);
  vec3 as=vec3(.017,.019,.022)*(.55+.9*g*near)*(1.-.45*pd);
  // paint
  float dash=smoothstep(.0,.04,abs(mod(z,4.)-2.)-1.05)*0.+step(mod(z,4.),1.7),wr=.65+.35*ns(vec2(p.x*9.,z*9.),576.);
  float ln=(smoothstep(.085,.06,abs(abs(p.x)-1.85))*dash+smoothstep(.09,.065,abs(abs(p.x)-5.55)))*wr;
  // light that falls on the road
  vec3 li=vec3(.05,.055,.065)+col*.03;
  float lz=mod(p.z-lamp+16.,32.)-16.;vec2 lq=vec2((p.x*side-5.),lz);li+=vec3(1.,.74,.45)*1.05*exp(-dot(lq*vec2(.32,.26),lq*vec2(.32,.26)));
  for(int k=0;k<2;k++){float hx=k==0?-.62:.62,fz=-(p.z+2.05);float wd=.28+.3*fz;float q=(p.x-hx)/max(wd,.05);li+=vec3(.95,.98,1.)*on*2.6*step(0.,fz)*exp(-q*q*1.4)*smoothstep(0.,1.6,fz)*exp(-fz*.13);}
  vec2 bq=vec2(p.x*.62,max(p.z-2.2,0.)*.5);li+=vec3(1.,.07,.05)*(.25+1.7*brk)*on*exp(-dot(bq,bq))*step(2.1,p.z);
  vec2 uq=vec2(p.x/1.25,p.z/2.45);li+=col*(.35+.5*on)*exp(-pow(dot(uq,uq),1.6)*.9);
  float sh=exp(-pow(dot(uq*1.1,uq*1.1),3.)*1.2);
  c=as*(1.-.55*sh)*li*5.+ln*li*.32;
  // what the wet road mirrors: the car, then the city and the lamps
  float fr=.05+.95*pow(1.+d.y,5.),wet=mix(.3,1.,pd);
  vec2 uv=v+rp*vec2(.02,.05)*(.4+near);vec3 m=mix(texture2D(b,uv).rgb*1.1,texture2D(s,v+rp*.008).rgb,pd*.75);
  c+=m*wet*dimk;
  vec3 r=normalize(vec3(d.x,-d.y,d.z)+vec3(rp.x,0.,rp.y)*.12);c+=sky(r,1.)*fr*wet*(.55+.75*pd);
  vec3 lp=vec3(5.6*side,4.2,p.z-lz);vec3 to=normalize(lp-p);c+=vec3(1.,.75,.45)*pow(max(dot(r,to),0.),260.)*wet*.34;
  c=mix(c,sky(normalize(vec3(d.x,.001,d.z)),1.)*.55,far);
 }
 c*=smoothstep(low-.16,low+.1,v.y)*.86+.14;c*=1.-smoothstep(.9,1.,v.y)*top;c+=vec3(.0157,.0314,.0392)*smoothstep(.9,1.,v.y)*top;
 gl_FragColor=vec4(c,1.);}`;
  // headlight beams: two soft cones of lit mist
  var BEAM_V = 'attribute vec3 p,n;attribute float g;uniform mat4 m;uniform vec3 e;varying float f,k;varying vec3 q;void main(){q=p;f=abs(dot(normalize(n),normalize(e-p)));k=g;gl_Position=m*vec4(p,1.);}';
  var BEAM_F = 'precision mediump float;uniform float a,t;varying float f,k;varying vec3 q;void main(){float i=pow(f,2.2)*pow(1.-k,2.4)*smoothstep(0.,.04,k)*smoothstep(-.05,.35,q.y);i*=.8+.2*sin(q.z*3.+t*1.3+sin(q.x*4.+t));gl_FragColor=vec4(vec3(.8,.92,1.)*i*a,1.);}';
  function beams() { var v = [], ix = [], N = 20, S = 8, i, j; [-.62, .62].forEach(function (x) { var b = v.length / 7; for (i = 0; i <= S; i++) for (j = 0; j < N; j++) { var u = i / S, a = j / N * 6.2832, R = .07 + u * 1.25, c = Math.cos(a), s = Math.sin(a); v.push(x + (x > 0 ? 1 : -1) * u * .25 + c * R, .72 - u * .35 + s * R * .6, -2.0 - u * 5, c, s * .8, .28, u); } for (i = 0; i < S; i++) for (j = 0; j < N; j++) { var A = b + i * N + j, C = b + i * N + (j + 1) % N; ix.push(A, C, A + N, C, C + N, A + N); } }); return { v: buf(new Float32Array(v)), i: buf(new Uint16Array(ix), 1), n: ix.length }; }
  function mesh(p, m, st7) { gl.bindBuffer(gl.ARRAY_BUFFER, m.v); [['p', 3, 0], ['n', 3, 12], ['g', 1, 24]].forEach(function (q) { var i = p.a[q[0]]; if (i == null) return; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, q[1], gl.FLOAT, false, 28, q[2]); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
  // one street lamp: post, arm and head
  function post(s) { return lines(path(curve([[0, 0, 0], [0, 2.2, 0], [0, 3.8, 0], [-s * .35, 4.25, 0], [-s * 1.15, 4.35, 0]], 5))); }
  function lampZ() { return ((road % 32) + 48) % 32 - 16; }                                      // where the nearest street lamp is along the car, metres
  function night() {
    var p = P.env, z = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], l = Math.hypot(z[2], z[0]), x = [z[2] / l, 0, -z[0] / l], y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]], T = FX.env;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.w, T.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(p.p); var u = p.u, on = st.on ? 1 : .35;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, FX.mir.t); gl.uniform1i(u.s, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, FX.m2.t); gl.uniform1i(u.b, 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform3fv(u.ex, x); gl.uniform3fv(u.ey, y); gl.uniform3fv(u.ez, z); gl.uniform3fv(u.e, eye); gl.uniform3fv(u.col, col); gl.uniform2f(u.of, off[0], off[1]); gl.uniform2f(u.sc, W / H / fit, 1 / fit);
    gl.uniform1f(u.rd, road % 64); gl.uniform1f(u.lamp, lampZ()); gl.uniform1f(u.on, lightsUp * on); gl.uniform1f(u.brk, brakeNow); gl.uniform1f(u.dimk, port ? .62 : .95); gl.uniform1f(u.low, port ? (st.off ? .1 : .4) : .16); gl.uniform1f(u.top, 0); gl.uniform1f(u.tm, clock % 628); gl.uniform1f(u.side, eye[0] > 0 ? -1 : 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, FX.quad); gl.enableVertexAttribArray(p.a.p); gl.vertexAttribPointer(p.a.p, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
  }
  var clock = 0, lightsUp = 0, brakeNow = 0;
  // energy as light: comets along the cable and axles, drawn in 3D so they glow and show in the wet road
  function energy(th, k) {
    if (!st.on) return; var bc = st.b > 0 ? BLUE : GREEN, kf = Math.min(1, Math.abs(st.kw) / 22), wc = st.w < 0 ? GREEN : st.e ? AMBER : BLUE, T = t * 1.15;
    if (st.b) { var m = st.b > 0 ? 1 : 5; ln(B.cab, bc, (.85 + kf * .6) * k, th * (4.5 + kf * 3), m, T); B.str.forEach(function (o, i) { ln(o, mixc(bc, WHITE, .15), (.35 + kf * .45) * k, th * 2.4, m, T * (1.3 + i * .2) + i * .5); }); }
    if (st.e) ln(B.shaft, AMBER, 1.1 * k, th * 5, 1, T * 1.4); if (st.w) { var q = st.w > 0 ? 1 : 5; ln(B.axL, wc, 1.0 * k, th * 4.2, q, T); ln(B.axR, wc, 1.0 * k, th * 4.2, q, T); }
  }
  function wheels(th, a) {                                              // spokes turn, and smear when fast
    var n = st.v > 45 ? 3 : 1, k, q; for (k = 0; k < n; k++) { q = []; HUB.forEach(function (h) { var x = h[0] + (h[0] < 0 ? -.1 : .1); for (var i = 0; i < 10; i++) { var c = i / 10 * 6.2832 + spin + k * .11, s = Math.sin, o = Math.cos; q.push([x, TR + s(c) * .04, h[1] + o(c) * .04, x, TR + s(c + .12) * TR * .7, h[1] + o(c + .12) * TR * .7]); } }); var b = lines(q); [[gl.GREATER, .16], [gl.LEQUAL, .8]].forEach(function (z) { gl.depthFunc(z[0]); ln(b, col, z[1] * a / Math.sqrt(n) / (1 + k * .5), th * 2.1); }); drop(b); }
  }
  function posts(th) { var L = lampZ(), s = eye[0] > 0 ? -1 : 1, k; for (k = -2; k <= 2; k++) { var z = L + k * 32; if (z < -40 || z > 34) continue; ln(s < 0 ? B.postL : B.postR, [.5, .56, .62], .3, th * 2.2, 4, 0, [s * 6.7, 0, z], 1); ln(B.bulb, [1, .8, .52], 2.4, th * 8, 4, 0, [s * 5.6, 0, z], 1); } }

  /* ---------- drawing ---------- */
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3]; return o; }
  var off = [0, 0], fit = 1, cam = { d: 7.4, x: 0, y: .66, z: 0 }, HOME = { d: 7.4, x: 0, y: .66, z: 0, yaw: 1, pitch: .26 }, goal = HOME, place = '', rv = 9, sway = 0, phase = 0, tap = null, down = null;
  var PLACES = { engine: { d: 1.95, x: .3, y: .6, z: -1.6, yaw: .72, pitch: .36 }, motor: { d: 2.2, x: -.22, y: .5, z: -1.5, yaw: -.8, pitch: .42 }, battery: { d: 2.45, x: .06, y: .56, z: 1.52, yaw: 2.35, pitch: .52 }, tires: { d: 7.6, x: 0, y: .3, z: 0, yaw: 1.5708, pitch: 1.33 } };
  function camera() {
    var d = cam.d, c = [cam.x, cam.y, cam.z], cp = Math.cos(pitch), z = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], x = [z[2], 0, -z[0]], l = Math.hypot(x[0], x[2]), y; x = [x[0] / l, 0, x[2] / l]; y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]];
    eye = [c[0] + z[0] * d, c[1] + z[1] * d, c[2] + z[2] * d]; var e = eye, dt = function (a) { return -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); };
    var v = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, dt(x), dt(y), dt(z), 1], f = fit, n = 1, r = 30;
    M = mul([f * H / W, 0, 0, 0, 0, f, 0, 0, -off[0], -off[1], -(r + n) / (r - n), -1, 0, 0, -2 * r * n / (r - n), 0], v);
  }
  function at(p) { var w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w * .5 + .5) * W / dpr, (.5 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w * .5) * H / dpr]; }
  function ln(b, c, a, w, mode, tm, mv, full) {
    var p = P.line, s = 60; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.m, false, M); gl.uniform2f(p.u.r, W / 2, H / 2); gl.uniform1f(p.u.w, w * dpr); gl.uniform3fv(p.u.c, c); gl.uniform1f(p.u.a, a); gl.uniform1f(p.u.mode, mode || 0); gl.uniform1f(p.u.t, tm || 0); gl.uniform3fv(p.u.mv, mv || [0, 0, 0]); gl.uniform1f(p.u.rv, full ? 99 : rv); gl.uniform1f(p.u.sw, sweep);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.v); [['p', 3, 0], ['q', 3, 12], ['k', 2, 24], ['d', 1, 32], ['u0', 3, 36], ['u1', 3, 48]].forEach(function (q) { var i = p.a[q[0]]; if (i == null) return; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, q[1], gl.FLOAT, false, s, q[2]); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
  }
  function shell(c, a, m, dk, ev) { m = m || B.body; var p = P.body; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.m, false, M); gl.uniform3fv(p.u.e, eye); gl.uniform1f(p.u.rv, rv); gl.uniform1f(p.u.tl, place ? .25 : 1); gl.uniform3fv(p.u.c, c); gl.uniform1f(p.u.a, a); gl.uniform1f(p.u.dk, dk || 0); gl.uniform1f(p.u.ev, ev || 0); if (ev) { gl.uniform1f(p.u.lz, lampZ()); gl.uniform1f(p.u.ls, eye[0] > 0 ? -1 : 1); } gl.bindBuffer(gl.ARRAY_BUFFER, m.v); [['p', 3, 0], ['n', 3, 12], ['g', 1, 24]].forEach(function (q) { var i = p.a[q[0]]; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, q[1], gl.FLOAT, false, 28, q[2]); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
  var GREEN = [.22, .9, .58], BLUE = [.36, .68, 1], AMBER = [1, .55, .2], VIO = [.72, .55, 1], WHITE = [1, 1, 1], GREY = [.42, .5, .55], RED = [1, .25, .22];
  function draw() {
    camera(); if (!ok) { photo(); return; } var fine = best && fx(); if (fine) { mirror(Math.max(1.5, H / dpr / 330), st.on ? 1 : .6); gl.bindFramebuffer(gl.FRAMEBUFFER, FX.main.f); } gl.depthMask(true); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    var close, th = Math.max(1.5, H / dpr / (fine ? 330 : 260)), on = st.on, dim = on ? 1 : .6; close = place && place !== 'tires'; if (fine) { night(); pass(P.down, FX.env, FX.main, close ? .3 : 1); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); if (!close) { posts(th); if (st.on) { var pb = P.beam; gl.useProgram(pb.p); gl.uniformMatrix4fv(pb.u.m, false, M); gl.uniform3fv(pb.u.e, eye); gl.uniform1f(pb.u.a, .085 * lightsUp); gl.uniform1f(pb.u.t, clock); mesh(pb, B.beam); } } }
    
    var zb = place === 'battery', ze = place === 'engine', zm = place === 'motor';
    // the shell writes depth only, so lines on the far side can be drawn fainter
    gl.enable(gl.DEPTH_TEST); gl.colorMask(false, false, false, false); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4); shell(col, 1); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); gl.depthMask(false); if (fine && !close) { gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); shell(col, 1, null, .5); gl.blendFunc(gl.ONE, gl.ONE); shell(col, on ? 1 : .7, null, 0, 1); gl.disable(gl.POLYGON_OFFSET_FILL); }
    gl.disable(gl.DEPTH_TEST); shell(col, dim * (close ? .45 : fine ? .6 : 1));
    if (fast) { if (!B.still) { var q = [], n, m; for (n = -9; n <= 9; n++) for (m = -9; m < 9; m += 3) { q.push([n, 0, m, n, 0, m + 3], [m, 0, n, m + 3, 0, n]); } B.still = lines(q); q = []; for (n = -10; n < 10; n += 2.5) q.push([-1.75, .005, n, -1.75, .005, n + 1.1], [1.75, .005, n, 1.75, .005, n + 1.1]); B.lane = lines(q); q = []; HUB.forEach(function (h) { var x = h[0] + (h[0] < 0 ? -.1 : .1); G.spoke.forEach(function (k) { q.push([x, TR + k[1], h[1] + k[2], x, TR + k[4], h[1] + k[5]]); }); }); B.sp = lines(q); } ln(B.still, col, .13, th * 1.5, 2, 0, null, 1); ln(B.lane, mixc(col, WHITE, .6), .7, th * 2.6, 2, 0, null, 1); ln(B.sp, col, .4, th * 1.7); if (ze) { var cr = lines(crank()); ln(cr, st.e ? mixc(AMBER, WHITE, .6) : GREY, st.e ? .9 : .4, th * 2); drop(cr); } if (zb) { cr = lines(fanBlades()); ln(cr, WHITE, .6, th * 1.4); drop(cr); } }
    // inside
    var i, lit = on ? Math.max(0, Math.min(14, Math.round(st.soc / 100 * 14))) * 2 : 0, bc = st.b > 0 ? BLUE : GREEN;
    if (lit !== litNow) { drop(B.full); drop(B.empty); B.full = lit ? modules(0, lit) : null; B.empty = lit < 28 ? modules(lit, 28) : null; litNow = lit; }
    if (B.full) { shell(bc, zb ? .5 : .42, B.full.b); ln(B.full.l, bc, zb ? .5 : .13, th * (zb ? 1.5 : 1.2)); } if (B.empty) { shell(GREY, .16, B.empty.b); ln(B.empty.l, GREY, zb ? .3 : .08, th * 1.2); }
    ln(B.pack.l, on ? mixc(bc, WHITE, .25) : GREY, zb ? .6 : on ? .3 : .22, th * 1.6); shell(on ? bc : GREY, .3, B.pack.b);
    var ec = st.e ? AMBER : GREY; shell(ec, st.e ? .55 : ze ? .3 : .14, B.eng.b); ln(B.eng.l, ec, st.e ? (ze ? .5 : .24) : ze ? .42 : .1, th * (ze ? 1.6 : 1.3));
    var mc = on && (st.w || st.b) ? BLUE : GREY; shell(mc, zm ? .45 : .22, B.mot.b); ln(B.mot.l, mc, zm ? .6 : on ? .17 : .1, th * (zm ? 1.6 : 1.3)); shell(on ? VIO : GREY, .5, B.b12.b); ln(B.b12.l, on ? VIO : GREY, on ? .5 : .28, th * 1.4);
    ln(B.cab, on && st.b ? bc : GREY, on && st.b ? .4 : .22, th * 3); if (fine) energy(th, 1);
    // drawn lines: far side faint, near side bright
    gl.enable(gl.DEPTH_TEST);
    [[gl.GREATER, .17], [gl.LEQUAL, .76]].forEach(function (z) { gl.depthFunc(z[0]); var a = z[1] * dim * (place && place !== 'tires' ? .5 : 1); ln(B.shell, col, a, th * 2.1); ln(B.tire, col, a * .8, th * 2); ln(B.lamp, mixc(col, WHITE, .75), a * .72, th * 2.3); ln(B.tail, RED, a * (.75 + brakeNow * 2.2), th * (2.2 + brakeNow * 1.6)); }); if (fine && (!place || place === 'tires')) wheels(th, dim); gl.depthFunc(gl.LEQUAL); if (fine) glow();
  }

  /* ---------- the moving layer ---------- */
  var mc2, mx, mw = 0, mh = 0, X = {}, SP = {}, calm = false, hole = null;
  function rgba(c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
  function pj(x, y, z) { var w = M[3] * x + M[7] * y + M[11] * z + M[15]; return [((M[0] * x + M[4] * y + M[8] * z + M[12]) / w * .5 + .5) * mw, (.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w * .5) * mh, w]; }
  function poly(p) { var o = [], d = 0; p.forEach(function (q) { var a = pj(q[0], q[1], q[2]), l = o[o.length - 1]; if (a[2] < .25) return; if (l) d += Math.hypot(a[0] - l[0], a[1] - l[1]); o.push([a[0], a[1], d]); }); var h = new Path2D(); o.forEach(function (a, i) { if (i) h.lineTo(a[0], a[1]); else h.moveTo(a[0], a[1]); }); return { p: o, n: d, h: h }; }
  function segs(a) { var h = new Path2D(); a.forEach(function (s) { var p = pj(s[0], s[1], s[2]), q = pj(s[3], s[4], s[5]); if (p[2] < .25 || q[2] < .25) return; h.moveTo(p[0], p[1]); h.lineTo(q[0], q[1]); }); return h; }
  // flat lines on the road, in three strengths by distance
  function floor(a, h) { a.forEach(function (s) { var p = pj(s[0], 0, s[1]), q = pj(s[2], 0, s[3]), w = (p[2] + q[2]) / 2; if (p[2] < .5 || q[2] < .5 || w > 11) return; var k = h[w < 6.5 ? 0 : w < 8.8 ? 1 : 2]; k.moveTo(p[0], p[1]); k.lineTo(q[0], q[1]); }); return h; }
  function three() { return [new Path2D(), new Path2D(), new Path2D()]; }
  function project() {                                                // once for each new view
    var a = [], i, k; if (!best) for (i = -9; i <= 9; i++) for (k = -9; k < 9; k += 1.5) a.push([i, k, i, k + 1.5]); X.gz = floor(a, three());
    ['cab', 'shaft', 'axL', 'axR'].forEach(function (n) { X[n] = poly(G[n]); }); X.str = G.str.map(poly); X.air = G.air.map(poly); X.tail = segs(G.tail || []);
    X.wh = HUB.map(function (h, i) { var x = h[0] + (h[0] < 0 ? -.1 : .1), c = pj(x, TR, h[1]), u = pj(x, TR, h[1] + .1), v = pj(x, TR + .1, h[1]); return { x: c[0], y: c[1], m: [(u[0] - c[0]) * 10, (u[1] - c[1]) * 10, (v[0] - c[0]) * 10, (v[1] - c[1]) * 10], near: h[0] * Math.sin(yaw) > 0, ok: Math.min(c[2], u[2], v[2]) > .3 }; });
  }
  function dot(c) { var k = c.map(function (v) { return Math.round(v * 15); }).join(); if (SP[k]) return SP[k]; var e = document.createElement('canvas'), g, r; e.width = e.height = 48; g = e.getContext('2d'); r = g.createRadialGradient(24, 24, 0, 24, 24, 24); r.addColorStop(0, '#fff'); r.addColorStop(.2, rgba(mixc(c, WHITE, .7), 1)); r.addColorStop(.42, rgba(c, .6)); r.addColorStop(1, rgba(c, 0)); g.fillStyle = r; g.fillRect(0, 0, 48, 48); return SP[k] = e; }
  function stroke(h, c, a, w) { mx.strokeStyle = rgba(c, a); mx.lineWidth = w; mx.stroke(h); }
  function flow(o, c, sz, ph, dir) {                                  // glowing packets with a tail, running along a path
    if (!o || o.n < 4) return; var u = mh / 720 * (place ? 1.5 : 1), gap = 34 * u, s = dot(c), P2 = o.p, j = 0, d, k, i; sz *= u; stroke(o.h, c, .2, sz * 1.5); stroke(o.h, c, .6, sz * .4);
    var f = ((ph * dir) % 1 + 1) % 1; for (d = (f - 1) * gap; d < o.n + gap; d += gap) for (k = 0; k < 3; k++) { var q = d - dir * k * sz * .75; if (q < 0 || q > o.n) continue; for (i = 1; i < P2.length - 1 && P2[i][2] < q; i++); var a = P2[i - 1], b = P2[i], e = (q - a[2]) / (b[2] - a[2] || 1), r = sz * (1 - k * .24); mx.globalAlpha = 1 - k * .33; mx.drawImage(s, a[0] + (b[0] - a[0]) * e - r, a[1] + (b[1] - a[1]) * e - r, r * 2, r * 2); }
    mx.globalAlpha = 1;
  }
  // the lightest level: the car, road and wheels stand still; only dashes of energy run along the cable and axles
  var pic = null, pg = null, tinted = null, tkey = '', box = null, fast = false;
  function photo() {                                                    // no 3D on this screen: a ready-made drawing, in the colour of the moment
    var g = pg, k = col.map(function (x) { return x.toFixed(2); }).join(); if (!g || !pic.width) return; g.clearRect(0, 0, W, H);
    if (k !== tkey) { tinted = tinted || document.createElement('canvas'); tinted.width = pic.width; tinted.height = pic.height; var q = tinted.getContext('2d'); q.drawImage(pic, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = rgba(col, 1); q.fillRect(0, 0, pic.width, pic.height); tkey = k; }
    var n = 1000 * fit * H / (3.1 * 1000); g.globalAlpha = st.on ? 1 : .6; g.drawImage(tinted, W / 2 * (1 + off[0]) - n / 2, H / 2 * (1 - off[1]) - n / 2, n, n); g.globalAlpha = 1;
  }
  function dashes() {
    mx.setTransform(1, 0, 0, 1, 0, 0); if (box) mx.clearRect(box[0], box[1], box[2], box[3]); else mx.clearRect(0, 0, mw, mh); box = null; if (!st.on || st.off || !(st.b || st.e || st.w)) return false;
    var u = Math.max(2, mh / 170), a = [9e9, 9e9, -9e9, -9e9]; mx.globalCompositeOperation = 'source-over'; mx.lineCap = 'round'; mx.lineJoin = 'round';
    var go = function (o, c, dir, w) { if (o.n < 4) return; o.p.forEach(function (q) { a[0] = Math.min(a[0], q[0]); a[1] = Math.min(a[1], q[1]); a[2] = Math.max(a[2], q[0]); a[3] = Math.max(a[3], q[1]); }); mx.setLineDash([]); stroke(o.h, c, .35, u * w * 1.7); mx.setLineDash([u * 3, u * 7]); mx.lineDashOffset = -dir * t * u * 9; stroke(o.h, mixc(c, WHITE, .55), 1, u * w); };
    if (st.b) go(X.cab, st.b > 0 ? BLUE : GREEN, st.b, 1); if (st.w) { var c = st.w < 0 ? GREEN : st.e ? AMBER : BLUE; go(X.axL, c, st.w, .8); go(X.axR, c, st.w, .8); } mx.setLineDash([]); var m = u * 3; box = [a[0] - m, a[1] - m, a[2] - a[0] + 2 * m, a[3] - a[1] + 2 * m]; return true;
  }
  function moving() {
    mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, mw, mh); if (st.off) return; mx.globalCompositeOperation = 'lighter'; mx.lineCap = 'round';
    var u = mh / 720, th = Math.max(1, 1.25 * u), on = st.on, i, k, a = [], g = three(), r = road % 1, lite = mixc(col, WHITE, .6);
    if (rv < 9) { if (rv < 2.4) return; }
    if (!best) { for (i = -9; i <= 9; i++) for (k = -9; k < 9; k += 3) a.push([k, i + r, k + 3, i + r]); floor(a, g); [.3, .17, .07].forEach(function (v, n) { stroke(X.gz[n], col, v, th); stroke(g[n], col, v, th); });
    a = []; r = road % 2.5; for (k = -10; k < 10; k += 2.5) { a.push([-1.75, k + r, -1.75, k + r + 1.1], [1.75, k + r, 1.75, k + r + 1.1]); } g = floor(a, three()); [.95, .5, .2].forEach(function (v, n) { stroke(g[n], lite, v, th * 1.9); });
    if (hole) { var hx = hole[0] * mw, hy = hole[1] * mh, hr = hole[2] * mw; mx.globalCompositeOperation = 'destination-out'; g = mx.createRadialGradient(hx, hy, hr * .8, hx, hy, hr * 1.25); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); mx.fillStyle = g; mx.fillRect(hx - hr * 1.25, hy - hr * 1.25, hr * 2.5, hr * 2.5); mx.globalCompositeOperation = 'lighter'; } }   // keep the road out of the speed dial
    // wheels: the spokes are turned flat, then squeezed into place
    if (!best && (!place || place === 'tires')) { X.wh.forEach(function (w) { if (!w.ok) return; mx.setTransform(w.m[0], w.m[1], w.m[2], w.m[3], w.x, w.y); mx.beginPath(); for (var n = 0; n < 10; n++) { var c = n / 10 * 6.2832 + spin; mx.moveTo(Math.cos(c) * .04, Math.sin(c) * .04); mx.lineTo(Math.cos(c + .12) * TR * .7, Math.sin(c + .12) * TR * .7); } mx.setTransform(1, 0, 0, 1, 0, 0); mx.strokeStyle = rgba(col, w.near ? .8 : .2); mx.lineWidth = th * 1.15; mx.stroke(); }); }
    if (!on) return; var bc = st.b > 0 ? BLUE : GREEN, kf = Math.min(1, Math.abs(st.kw) / 22), dir = st.b > 0 ? 1 : -1, wc = st.w < 0 ? GREEN : st.e ? AMBER : BLUE;
    if (!best) { if (st.b) { if (!calm) X.str.forEach(function (o, i) { mx.setLineDash([9 * u, 13 * u]); mx.lineDashOffset = -dir * t * (52 + i * 9) * u; stroke(o.h, mixc(bc, WHITE, .35), .3 + kf * .4, th * 1.2); }); mx.setLineDash([]); flow(X.cab, bc, 6 + kf * 6, t * 1.5, dir); }
    if (st.e) flow(X.shaft, AMBER, 6, t * 1.6, 1); if (st.w) { flow(X.axL, wc, 5, t * 1.5, st.w); flow(X.axR, wc, 5, t * 1.5, st.w); }
    if (st.brake) stroke(X.tail, RED, .8, th * 2.6); }
    if (st.v > 18 && !place && !calm) { var al = Math.min(.5, (st.v - 18) / 110); X.air.forEach(function (o, i) { if (o.n < 9) return; mx.setLineDash([54 * u, 92 * u]); mx.lineDashOffset = -t * (40 + st.v * 1.5) * u - i * 47; stroke(o.h, lite, al, th * 1.1); }); mx.setLineDash([]); }
    if (place === 'engine') { stroke(segs(crank()), st.e ? mixc(AMBER, WHITE, .6) : GREY, st.e ? .85 : .4, th * 1.3); if (st.e) CX.forEach(function (x, i) { var f = Math.max(0, Math.sin(phase * .5 + [0, 4.712, 1.571, 3.142][i])); f *= f * f; if (f < .05) return; var p = pj(x, .69, CZ), q = 34 * u * f; mx.globalAlpha = f; mx.drawImage(dot(AMBER), p[0] - q, p[1] - q, q * 2, q * 2); mx.globalAlpha = 1; }); }
    if (place === 'battery') stroke(segs(fanBlades()), WHITE, .6, th * 1.1);
  }

  function mixc(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }

  function hit(x, y) { var best = 70, n = ''; [['engine', [.31, .62, -1.6]], ['motor', [-.22, .5, -1.6]], ['battery', [0, .57, 1.53]], ['tires', [HUB[0][0], TR, AF]], ['tires', [HUB[1][0], TR, AF]], ['tires', [HUB[2][0], TR, AR]], ['tires', [HUB[3][0], TR, AR]]].forEach(function (p) { var q = at(p[1]), d = Math.hypot(q[0] - x, q[1] - y); if (d < best) { best = d; n = p[0]; } }); if (tap) tap(n); }
  function turn(a, b) { return b + Math.round((a - b) / 6.2832) * 6.2832; }           // the short way round
  var A = {
    // fly to a part, or '' for the whole car
    look: function (n) { if (!ok) n = ''; place = n || ''; goal = PLACES[n] || HOME; if (port && n === 'tires') goal = { d: 9, x: 0, y: .3, z: 0, yaw: 1.5708, pitch: 1.33 }; yawT = turn(yaw, goal.yaw); pitchT = goal.pitch; touched = 0; }, onTap: function (f) { tap = f; }, reveal: function () { rv = -2.6; woke = Date.now(); if (best) { cam.d = goal.d + 3.2; yaw = goal.yaw + 1.15; pitch = .1; yawT = goal.yaw; pitchT = goal.pitch; touched = 0; lightsUp = 0; } },
    init: function (c, m, moved) {
      cv = c; mc2 = m; mx = m.getContext('2d'); pic = new Image(); pic.onload = function () { stale = true; moved(); }; try { gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: window.PF && !PF.ios ? 'low-power' : 'high-performance' }); if (!gl) throw new Error('no WebGL'); P.body = prog(BODY_V, BODY_F); P.line = prog(LINE_V, LINE_F); build(); ok = true; } catch (e) { if (window.console) console.warn(e.message); ok = false; var c2 = c.cloneNode(false); c.parentNode.replaceChild(c2, c); cv = c2; pg = cv.getContext('2d'); G.cab = 0; paths(); weak = fast = true; pic.src = 'car.webp'; return false; }
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ok = false; }); cv.addEventListener('webglcontextrestored', function () { P.body = prog(BODY_V, BODY_F); P.line = prog(LINE_V, LINE_F); P.down = null; FX = null; B = {}; build(); ok = true; stale = true; moved(); });
      cv.addEventListener('pointerdown', function (e) { woke = Date.now(); moved(); drag = [e.clientX, e.clientY, yawT, pitchT]; down = [e.clientX, e.clientY, Date.now()]; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
      cv.addEventListener('pointermove', function (e) { if (!drag || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) < 8) return; yawT = drag[2] + (e.clientX - drag[0]) * .008; pitchT = Math.max(.04, Math.min(1.35, drag[3] + (e.clientY - drag[1]) * .006)); touched = Date.now(); moved(); });
      ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function (e) { drag = null; if (n === 'pointerup' && down && Date.now() - down[2] < 400 && Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) < 8) hit(e.clientX, e.clientY); down = null; }); });
      return true;
    },
    size: function (o) { if (!mx) return; box = null; dpr = Math.min(window.devicePixelRatio || 1, o.max || 2); W = cv.width = Math.round(cv.clientWidth * dpr); H = cv.height = Math.round(cv.clientHeight * dpr); var q = Math.min(dpr, weak ? 1 : best ? 2 : 1.5); mw = mc2.width = Math.round(cv.clientWidth * q); mh = mc2.height = Math.round(cv.clientHeight * q); off = [o.x || 0, o.y || 0]; fit = o.fit; port = o.port; hole = o.hole; stale = true; },
    level: function (n) { if (!ok) n = 0; best = n > 2; sweep = 40; weak = n < 2; fast = n < 1; calm = n < 2 && calm; box = null; stale = true; }, calm: function (x) { calm = x; }, set: function (k, v) { if (st[k] === v) return; if (k === 'soc' ? Math.round(v / 100 * 14) !== Math.round(st.soc / 100 * 14) : k === 'on' || k === 'b' || k === 'e' || k === 'w') stale = true; st[k] = v; }, weak: function () { return weak; }, stats: function () { return [drawn, Math.round(cost)]; }, view: function () { return ver; }, tint: function (c) { colT = c; }, at: at, HUB: HUB, near: function (i) { return HUB[i][0] * Math.sin(yaw) > 0; },
    // moves everything on by dt seconds; true while something is still moving. gap: real time since the last frame, to spot a slow screen
    step: function (dt, still, gap) {
      if (!W) return false; var mv = false, snap = still || weak, k = Math.min(1, dt * 7), now = Date.now(), turned = false, busy;
      if (rv < 9) { rv = snap ? 9 : rv + dt * (rv < 2.4 ? 2.6 : 20); stale = mv = true; }
      ['d', 'x', 'y', 'z'].forEach(function (q) { var g = goal[q] - cam[q]; if (Math.abs(g) > .002) { cam[q] += g * (snap ? 1 : 1 - Math.exp(-dt * 3.6)); turned = true; } });
      if (touched && now - touched > 12000 && !drag && st.v > 3) { yawT = turn(yaw, goal.yaw); pitchT = goal.pitch; touched = 0; }
      if (Math.abs(yawT - yaw) + Math.abs(pitchT - pitch) > .0008) { var kk = snap ? 1 : touched ? k : Math.min(1, dt * 3.4); yaw += (yawT - yaw) * kk; pitch += (pitchT - pitch) * kk; turned = true; }
      if (Math.abs(colT[0] - col[0]) + Math.abs(colT[1] - col[1]) + Math.abs(colT[2] - col[2]) > .01) { if (!weak) { col = mixc(col, colT, Math.min(1, dt * 3.5)); stale = true; } else if (now - drewAt > 500) { col = colT; stale = true; } mv = true; }
      if (!still) { if (st.v > .5) { var bk = st.rev ? -1 : 1; road += bk * st.v / 3.6 * dt * .35; spin -= bk * Math.min(st.v / 3.6 / TR * .5, 6.5) * dt; mv = true; } if (st.on && (st.b || st.e || st.w)) { t += dt * (1 + Math.min(1.2, Math.abs(st.kw) / 25)); mv = true; } if (st.on && st.fan && place === 'battery') { fanTurn += (1.5 + st.fan / 12) * dt; mv = true; } if (st.e) phase += Math.min(24, st.rpm / 60 * 1.1) * dt; }
      if (best && ok) {                                                 // the night is always alive: rain-wet light, a slow drift of the camera, a slow turn while waiting
        var go = !still && (st.on || now - woke < 120000); if (go) clock += dt; lightsUp += ((rv > 2 ? 1 : 0) - lightsUp) * Math.min(1, dt * 2.5); brakeNow += ((st.brake && st.on ? 1 : 0) - brakeNow) * Math.min(1, dt * 9);
        if (go && !drag && !place && !touched) { if (st.off) yaw = yawT = yawT + dt * .1; else { yaw += Math.cos(clock * .21) * .012 * dt; pitch += Math.sin(clock * .17) * .005 * dt; } turned = true; }
        sweep = 40; if (go) { stale = true; mv = true; }
      }
      if (turned) { stale = true; mv = true; }
      // the car itself: a weak screen waits half a second between redraws, unless the view was moved
      if (stale) { if (weak && !turned && now - drewAt < 500) mv = true; else { stale = false; busy = true; draw(); ver++; drawn++; drewAt = now; project(); mv = true; } }
      if (fast) { var ac = dashes(); return !still && (ac || stale); }
      moving(); return mv;
    }
  };
  return A;
})();
