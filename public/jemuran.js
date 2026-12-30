/* Jemuran batik.
   1. Motif mega mendung tiap kain digambar shader, jadi tidak ada file gambar.
   2. Tiap kain adalah jaring titik yang disimulasikan (Verlet), jadi bisa ditarik dan kena angin.
   3. Empat lapis kanvas: tali di belakang, kain di tengah, jepitan di depan, lalu hujan yang menjulur sampai puncak halaman.
   4. Ditarik terlalu keras, jepitannya lepas dan kainnya jatuh, lalu dipasang lagi sendiri. */
(function () {
  'use strict';
  var wadah = document.getElementById('jemuran');
  var kBelakang = wadah.querySelector('.tali'), kKain = wadah.querySelector('.kain'), kDepan = wadah.querySelector('.depan'), kHujan = wadah.querySelector('.rintik');
  var gl = kKain.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) { document.documentElement.classList.add('tanpa-jemuran'); return; }

  // w, h: ukuran kain. warna: latar, inti, enam lapis awan dari dalam ke luar, warna pinggiran, warna garis pinggiran.
  var KAIN = [
    { w: 200, h: 300, skala: 1.00, benih: 1, warna: ['#b3301f', '#101a44', '#172452', '#28407f', '#4a66ab', '#8a9fd0', '#cdd6ec', '#fbf1e2', '#14204a', '#f3dcc0'] },
    { w: 310, h: 222, skala: 0.92, benih: 4, warna: ['#f1e8d8', '#0e2a5c', '#143a78', '#23579f', '#4c82c2', '#86afdb', '#bcd4ea', '#fbf7ee', '#143a78', '#f1e8d8'] },
    { w: 184, h: 318, skala: 1.05, benih: 7, warna: ['#e9d3ac', '#3a1d10', '#54290f', '#7c4318', '#a86a2c', '#cc9a58', '#e3c290', '#fbf0da', '#4a2411', '#e9d3ac'] },
    { w: 290, h: 206, skala: 0.90, benih: 2, warna: ['#17181c', '#0c4a48', '#0f5f5b', '#1f827a', '#4fa89b', '#8fcbbd', '#c9e6da', '#f6f4e8', '#17181c', '#d8b26a'] },
    { w: 208, h: 288, skala: 1.00, benih: 9, warna: ['#dd9a2b', '#4d0f1d', '#6b1526', '#94243a', '#bb4a57', '#d9868a', '#eebfba', '#fdf0e0', '#5a1120', '#eebc62'] }
  ];
  var CELAH = 26, NX = 13, NY = 19, N = NX * NY;
  var AMBANG = 96; // jarak tarikan melewati jangkauan kain yang membuat jepitannya lepas
  var tenang = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var angin = 0.62, rintik = 0, kabar = function () {}; // angin dan rintik diisi dari cuaca Cirebon

  /* ---------- Motif ---------- */
  var VS_MOTIF = '#version 300 es\nin vec2 a;out vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  var FS_MOTIF = `#version 300 es
  precision highp float;
  in vec2 u; out vec4 o;
  uniform vec2 besar; uniform float skala, benih; uniform vec3 c[10];

  float acak(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float derau(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(acak(i), acak(i+vec2(1,0)), f.x), mix(acak(i+vec2(0,1)), acak(i+vec2(1,1)), f.x), f.y); }
  float lapis(vec2 p){ return derau(p)*.5 + derau(p*2.1+7.)*.3 + derau(p*4.3+3.)*.2; }

  float kapsul(vec2 p, float x0, float x1, float y, float r0, float r1){
    p -= vec2(x0, y); float h = x1 - x0; p = vec2(abs(p.y), p.x);
    float b = (r0 - r1) / h, a = sqrt(1. - b*b), k = dot(p, vec2(-b, a));
    if (k < 0.) return length(p) - r0;
    if (k > a*h) return length(p - vec2(0., h)) - r1;
    return dot(p, vec2(a, b)) - r0; }
  float ekor(vec2 p, float a, float b, float y, float r, float l){
    float t = clamp((p.x - a) / (b - a), 0., 1.); p.y -= l*t*t;
    float d = b > a ? kapsul(p, a, b, y, r, 1.) : kapsul(p, b, a, y, 1., r);
    return d / (1. - .95*t*t); }
  float datar(float d, float y){ return d * (1. + .9 * smoothstep(0., 46., y)); }
  float bA(vec2 p){
    float d = kapsul(p, -14., 18., -62., 14., 11.);
    d = min(d, kapsul(p, -52., 34., -38., 12., 15.)); d = min(d, kapsul(p, -30., 78., -14., 15., 12.));
    d = min(d, kapsul(p, -92., 20., 6., 12., 16.)); d = min(d, kapsul(p, 0., 112., 16., 16., 10.));
    d = min(d, ekor(p, -50., -226., 18., 13., -10.));
    return datar(min(d, ekor(p, 50., 248., 26., 13., 12.)), p.y - 22.); }
  float bB(vec2 p){
    float d = kapsul(p, -4., 30., -40., 12., 14.);
    d = min(d, kapsul(p, -50., 24., -18., 11., 15.)); d = min(d, kapsul(p, -10., 78., 2., 16., 11.));
    d = min(d, ekor(p, 20., 214., 14., 13., -12.));
    return datar(min(d, ekor(p, 0., -172., 8., 14., 10.)), p.y - 12.); }

  void main(){
    vec2 s = u * besar, p = s / skala + benih * vec2(173., 91.);
    p += (vec2(derau(s*.05), derau(s*.05+9.)) - .5) * 5.;      // goyangan tangan
    float d = 1e4; vec2 sel = vec2(372., 158.);
    float baris = floor(p.y / sel.y);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
      float r = baris + float(j), g = mod(r, 2.) * .5 * sel.x;
      float k = floor((p.x - g) / sel.x) + float(i);
      vec2 id = vec2(k, r); float h = acak(id + benih);
      vec2 q = p - vec2((k + .5) * sel.x + g + (h - .5) * 70., (r + .62) * sel.y + (acak(id + 3.) - .5) * 26.);
      if (acak(id + 11.) > .5) q.x = -q.x;
      float z = .84 + .3 * acak(id + 5.);
      d = min(d, (h > .45 ? bA(q / z) : bB(q / z)) * z);
    }
    d += (derau(s * .55) - .5) * 1.6;                          // rembesan pewarna
    float e = max(fwidth(d) * .8, .35);
    vec3 w = c[0];
    w = mix(c[7], w, smoothstep(-e, e, d - 49.));
    w = mix(c[6], w, smoothstep(-e, e, d - 43.));
    w = mix(c[5], w, smoothstep(-e, e, d - 35.));
    w = mix(c[4], w, smoothstep(-e, e, d - 26.));
    w = mix(c[3], w, smoothstep(-e, e, d - 17.));
    w = mix(c[2], w, smoothstep(-e, e, d - 8.));
    w = mix(c[1], w, smoothstep(-e, e, d));

    // titik isen di latar
    vec2 t = mod(s + vec2(mod(floor(s.y / 13.), 2.) * 6.5, 0.), 13.) - 6.5;
    w = mix(w, c[7], smoothstep(2.1, 1.1, length(t)) * step(56., d) * .55);

    // pinggiran: garis dan titik di sisi, tumpal di bawah
    float sisi = min(min(s.x, besar.x - s.x), s.y), bawah = besar.y - s.y;
    float f = min(sisi, bawah), g = max(fwidth(s.x), .4);
    vec3 pg = c[8];
    float jl = abs(s.x < 34. || besar.x - s.x < 34. ? mod(s.y, 20.) - 10. : mod(s.x, 20.) - 10.);
    pg = mix(pg, c[9], smoothstep(3.4 + g, 3.4 - g, length(vec2(jl, f - 15.))));
    pg = mix(pg, c[9], smoothstep(1.6 + g, 1.6 - g, abs(f - 27.)));
    w = mix(pg, w, smoothstep(33. - g, 33. + g, f));
    if (bawah < 124. && bawah > 33. && sisi > 33.){
      float lebar = (besar.x - 68.) / floor((besar.x - 68.) / 58.);
      float x = abs(mod(s.x - 34., lebar) - lebar * .5) / (lebar * .5);
      float tt = (124. - 33.) * (1. - x) + 33. - bawah;        // positif di dalam segitiga
      vec3 tw = mix(c[8], c[9], smoothstep(4. - g*3., 4. + g*3., tt));
      tw = mix(tw, c[3], smoothstep(12. - g*3., 12. + g*3., tt));
      tw = mix(tw, c[5], smoothstep(32. - g*3., 32. + g*3., tt));
      tw = mix(tw, c[8], smoothstep(50. - g*3., 50. + g*3., tt));
      w = mix(w, tw, smoothstep(-g*2., g*2., tt));
    }

    // serat kain, warna celup yang tidak rata, retak malam
    w *= .95 + .11 * lapis(s * .018 + benih);
    float retak = abs(lapis(s * .022 + 40.) - .5);
    w = mix(w, c[1], smoothstep(.006, .0, retak) * .34 * smoothstep(.45, .7, derau(s * .012 + 21.)));

    w *= 1. + .045 * sin(s.x * 2.6) * sin(s.y * 2.6) + (acak(floor(s * 1.4)) - .5) * .05;
    o = vec4(w, 1.);
  }`;

  /* ---------- Kain ---------- */
  var VS_KAIN = `#version 300 es
  in vec3 pos; in vec3 nor; in vec2 uv; uniform vec2 layar; uniform vec2 geser; out vec3 n; out vec2 t; out float z;
  void main(){ float s = 1100. / (1100. - pos.z); vec2 m = layar * vec2(.5, .4);
    vec2 p = (pos.xy + geser - m) * s + m; n = nor; t = uv; z = pos.z;
    gl_Position = vec4(p.x / layar.x * 2. - 1., 1. - p.y / layar.y * 2., -pos.z / 600., 1.); }`;
  var FS_KAIN = `#version 300 es
  precision highp float; in vec3 n; in vec2 t; in float z; out vec4 o;
  uniform sampler2D motif; uniform vec3 cahaya, rona; uniform float bayang;
  void main(){
    if (bayang > 0.) { o = vec4(0., 0., 0., bayang); return; }
    vec3 m = normalize(n); if (m.z < 0.) m = -m;
    vec3 w = texture(motif, t).rgb; w = w * w;
    float a = dot(m, cahaya), dalam = smoothstep(-26., 22., z);
    float s = .20 + 1.02 * pow(max(a, 0.), 1.25) + .10 * m.z + .14 * dalam;
    vec3 h = w * s * rona + w * vec3(.10, .07, .04) * max(-a + .5, 0.);
    h += pow(max(a, 0.), 14.) * .035;
    vec2 k = min(t, 1. - t); h *= mix(.72, 1., smoothstep(0., .012, k.x)) * mix(.72, 1., smoothstep(0., .008, k.y));
    o = vec4(sqrt(h), 1.); }`;

  function program(vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    var l = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; l[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm); }
    return { p: p, u: l, a: function (nm) { return gl.getAttribLocation(p, nm); } };
  }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }

  var pMotif = program(VS_MOTIF, FS_MOTIF), pKain = program(VS_KAIN, FS_KAIN);
  var segi = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, segi);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  function lukis(k) { // motif satu kain ke tekstur
    var lebar = Math.min(1024, k.w * 3), tinggi = Math.round(lebar * k.h / k.w), tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(lebar, tinggi))) + 1, gl.RGBA8, lebar, tinggi);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, lebar, tinggi); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(pMotif.p); gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, segi);
    var a = pMotif.a('a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(pMotif.u.besar, k.w * 3, k.h * 3);
    gl.uniform1f(pMotif.u.skala, k.skala); gl.uniform1f(pMotif.u.benih, k.benih);
    gl.uniform3fv(pMotif.u.c, [].concat.apply([], k.warna.map(rgb)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    k.tex = tex;
  }

  // jaring yang sama untuk semua kain
  var idx = [], UV = new Float32Array(N * 2), ka = [], kb = [], jenis = [];
  for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) {
    var q = j * NX + i; UV[q * 2] = i / (NX - 1); UV[q * 2 + 1] = j / (NY - 1);
    if (i < NX - 1 && j < NY - 1) idx.push(q, q + 1, q + NX, q + 1, q + NX + 1, q + NX);
    if (i < NX - 1) { ka.push(q); kb.push(q + 1); jenis.push(0); }
    if (j < NY - 1) { ka.push(q); kb.push(q + NX); jenis.push(1); }
    if (i < NX - 1 && j < NY - 1) { ka.push(q, q + 1); kb.push(q + NX + 1, q + NX); jenis.push(2, 2); }
    if (i < NX - 2) { ka.push(q); kb.push(q + 2); jenis.push(3); }
  }
  var ibo = gl.createBuffer(); gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  var ubo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ubo); gl.bufferData(gl.ARRAY_BUFFER, UV, gl.STATIC_DRAW);

  KAIN.forEach(function (k, n) {
    k.n = n; lukis(k);
    k.p = new Float32Array(N * 3); k.l = new Float32Array(N * 3); k.data = new Float32Array(N * 6);
    k.jepit = k.w > 250 ? [0, 4, 8, 12] : [0, 6, 12];
    k.bobot = new Float32Array(N);
    // per jepitan: kait 1 = terpasang; naik 2 = diam, di bawah 0 = menunggu, 0 sampai 1 = sedang dipasang lagi
    k.kait = new Uint8Array(k.jepit.length); k.naik = new Float32Array(k.jepit.length); k.asal = new Float32Array(k.jepit.length * 3);
    k.tahan = new Float32Array(k.jepit.length); k.regang = 0; k.pulih = 0; k.jeda = 0; k.hilang = false; k.nKetuk = 0; k.tKetuk = 0;
    k.vao = gl.createVertexArray(); gl.bindVertexArray(k.vao);
    k.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, k.vbo); gl.bufferData(gl.ARRAY_BUFFER, k.data.byteLength, gl.DYNAMIC_DRAW);
    var a = pKain.a('pos'), b = pKain.a('nor'), c = pKain.a('uv');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(b); gl.vertexAttribPointer(b, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, ubo); gl.enableVertexAttribArray(c); gl.vertexAttribPointer(c, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bindVertexArray(null);
    k.lari = 0; k.vlari = 0;
  });

  /* ---------- Tata letak ---------- */
  var L = 0, T = 0, dpr = 1, S = 1, isi = 0, pan = 0, panTuju = 0, siap = false;
  function taliY(x) { var t = Math.max(0, Math.min(1, (x + 40) / (L + 80))); return 30 + 4 * t * (1 - t) * 30 * S * Math.min(1, L / 1100); }
  function ukur() {
    var r = wadah.getBoundingClientRect(); if (!r.width) return;
    var lamaS = S, lamaL = L;
    L = r.width; T = r.height; dpr = Math.min(devicePixelRatio || 1, 2);
    S = Math.max(0.8, Math.min(1.1, L / 1440));
    [kBelakang, kKain, kDepan].forEach(function (c) { c.width = Math.round(L * dpr); c.height = Math.round(T * dpr); });
    isi = KAIN.reduce(function (s, k) { return s + k.w * S; }, 0) + CELAH * S * (KAIN.length - 1);
    var x = isi > L - 40 ? 28 : (L - isi) / 2;
    KAIN.forEach(function (k) { k.x = x; x += (k.w + CELAH) * S; });
    if (!siap || lamaS !== S || lamaL !== L) {
      KAIN.forEach(gantung);
      for (var n = 0; n < 80; n++) KAIN.forEach(function (k) { langkah(k, n / 60, 0.6); });
      if (!siap && !tenang) KAIN.forEach(function (k) { pindah(k, -(k.x + k.w * S + 80)); k.lari = -(k.x + k.w * S + 80); });
      siap = true; mulai = performance.now();
    }
    batasPan(); minta();
  }
  function batasPan() { var m = Math.min(0, L - isi - 56); panTuju = isi > L - 40 ? Math.max(m, Math.min(0, panTuju)) : 0; }
  function pindah(k, dx) { for (var i = 0; i < N * 3; i += 3) { k.p[i] += dx; k.l[i] += dx; } }
  function gantung(k) {
    k.dx = k.w * S / (NX - 1); k.dy = k.h * S / (NY - 1);
    var r = [k.dx, k.dy, Math.hypot(k.dx, k.dy), k.dx * 2];
    k.rest = new Float32Array(ka.length); for (var c = 0; c < ka.length; c++) k.rest[c] = r[jenis[c]];
    k.bobot.fill(1); k.jepit.forEach(function (i) { k.bobot[i] = 0; });
    k.kait.fill(1); k.naik.fill(2); k.tahan.fill(0); k.hilang = false;
    taruh(k, 0);
  }
  function taruh(k, turun) { // bentuk diam kain, bisa digeser turun sampai di bawah layar
    for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) {
      var q = (j * NX + i) * 3, x = k.x + k.lari + pan + i * k.dx * 0.955;
      k.p[q] = x; k.p[q + 1] = taliY(x) + j * k.dy + turun; k.p[q + 2] = Math.sin(i * 1.35 + k.benih) * 7 * S + Math.sin(i * 0.6 + j * 0.2) * 3;
    }
    k.l.set(k.p);
  }
  function copot(k, s) { // satu jepitan lepas dan terlempar
    var i = k.jepit[s], q = i * 3;
    k.kait[s] = 0; k.tahan.fill(0); k.naik[s] = 2; k.bobot[i] = 1; k.pulih = waktu + 2.6; k.jeda = waktu + 0.2; // jepitan berikutnya menyusul, tidak serentak
    lepasan.push({ x: k.p[q], y: k.p[q + 1], vx: (Math.random() - 0.5) * 260, vy: -300 - Math.random() * 160, a: 0, va: (Math.random() - 0.5) * 18 });
    kabar(k.kait.some(Boolean) ? 'lepas' : 'jatuh', k.n); minta();
  }
  function urus(k) { // kain yang jepitannya lepas dibiarkan sebentar, lalu dipasang lagi
    var s, n = k.jepit.length, lepas = 0, tunggu = 0, p = k.p;
    for (s = 0; s < n; s++) if (!k.kait[s]) { lepas++; if (k.naik[s] > 1) tunggu++; }
    if (!tunggu) return;
    if ((tekan && tekan.k === k) || hujan) { k.pulih = Math.max(k.pulih, waktu + 1.2); return; }
    if (lepas === n && !k.hilang && Math.min(p[1], p[(NX - 1) * 3 + 1], p[(N - NX) * 3 + 1], p[(N - 1) * 3 + 1]) > T + 30) k.hilang = true; // sudah jatuh keluar layar
    if (waktu < k.pulih) return;
    if (k.hilang) { taruh(k, T + 60); k.hilang = false; }
    for (s = 0; s < n; s++) if (!k.kait[s] && k.naik[s] > 1) k.naik[s] = -(s * 0.09 + 0.01);
  }

  /* ---------- Simulasi ---------- */
  var tekan = null, arah = { x: -1e4, y: -1e4, dx: 0, dy: 0 }, mulai = 0;
  function langkah(k, t, angin) {
    var p = k.p, l = k.l, b = k.bobot, i, q, h = 1 / 3600;
    var g = angin * (0.45 + 0.55 * Math.pow(Math.sin(t * 0.41 + k.x * 0.0012) * 0.5 + 0.5, 2));
    for (i = 0; i < N; i++) {
      if (!b[i]) continue; q = i * 3; var x = p[q], y = p[q + 1], z = p[q + 2], j = (i / NX) | 0;
      var fz = (Math.sin(t * 1.9 + x * 0.016 + j * 0.23) * 0.6 + Math.sin(t * 3.1 - x * 0.027 + j * 0.11) * 0.4) * 520 * g;
      var fx = Math.sin(t * 1.1 + x * 0.004) * 170 * g + 60 * g;
      p[q] = x + (x - l[q]) * 0.985 + fx * h; p[q + 1] = y + (y - l[q + 1]) * 0.985 + 1500 * h; p[q + 2] = z + (z - l[q + 2]) * 0.975 + fz * h;
      l[q] = x; l[q + 1] = y; l[q + 2] = z;
    }
    k.jepit.forEach(function (i, s) {
      var q = i * 3, n = k.naik[s], x, y, z = 0, a, e;
      if (!k.kait[s] && n > 1) return;                       // lepas, titiknya ikut jatuh
      x = k.x + k.lari + pan + i * k.dx * 0.955; y = taliY(x) - 2;
      if (!k.kait[s]) {                                      // dipasang lagi: sudutnya diangkat ke tali
        a = s * 3;
        if (n < 0) { n += 1 / 60; if (n < 0) { k.naik[s] = n; return; } n = 0; b[i] = 0; k.asal[a] = p[q]; k.asal[a + 1] = p[q + 1]; k.asal[a + 2] = p[q + 2]; }
        n = k.naik[s] = Math.min(1, n + 1 / 34); e = 1 - Math.pow(1 - n, 3);
        x = k.asal[a] + (x - k.asal[a]) * e; y = k.asal[a + 1] + (y - k.asal[a + 1]) * e; z = k.asal[a + 2] * (1 - e);
        if (n === 1) { k.kait[s] = 1; k.naik[s] = 2; if (k.kait.every(Boolean)) kabar('pasang', k.n); }
      }
      p[q] = l[q] = x; p[q + 1] = l[q + 1] = y; p[q + 2] = l[q + 2] = z;
    });
    var pegang = tekan && tekan.k === k ? tekan.i : -1;
    for (var it = 0; it < 7; it++) {
      if (pegang >= 0) { q = pegang * 3; p[q] += (tekan.x - p[q]) * 0.5; p[q + 1] += (tekan.y - p[q + 1]) * 0.5; p[q + 2] += (34 - p[q + 2]) * 0.2; }
      for (var c = 0; c < ka.length; c++) {
        var A = ka[c], B = kb[c], wa = b[A], wb = b[B], w = wa + wb; if (!w) continue;
        var a3 = A * 3, b3 = B * 3, dx = p[b3] - p[a3], dy = p[b3 + 1] - p[a3 + 1], dz = p[b3 + 2] - p[a3 + 2];
        var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, jn = jenis[c];
        var f = (d - k.rest[c]) / d / w * (jn < 2 ? 1 : jn === 2 ? 0.35 : 0.22);
        dx *= f; dy *= f; dz *= f;
        p[a3] += dx * wa; p[a3 + 1] += dy * wa; p[a3 + 2] += dz * wa; p[b3] -= dx * wb; p[b3 + 1] -= dy * wb; p[b3 + 2] -= dz * wb;
      }
    }
    k.regang = 0;
    if (pegang >= 0 && !tenang && t >= k.jeda) k.jepit.forEach(function (i, s) { // tangan menarik melewati jangkauan kain: jepitannya lepas
      if (!k.kait[s]) return;
      var lebih = Math.hypot(tekan.x - p[i * 3], tekan.y - p[i * 3 + 1]) - Math.hypot((pegang % NX - i) * k.dx, ((pegang / NX) | 0) * k.dy);
      if (lebih > k.regang) k.regang = lebih;
      k.tahan[s] = lebih > AMBANG * S ? k.tahan[s] + 1 : 0;
      if (k.tahan[s] > 1) copot(k, s);
    });
  }
  function susun(k) { // posisi dan arah permukaan tiap titik
    var p = k.p, o = k.data;
    for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) {
      var a = j * NX + i, l = (i ? a - 1 : a) * 3, r = (i < NX - 1 ? a + 1 : a) * 3, u = (j ? a - NX : a) * 3, d = (j < NY - 1 ? a + NX : a) * 3;
      var x1 = p[r] - p[l], y1 = p[r + 1] - p[l + 1], z1 = p[r + 2] - p[l + 2], x2 = p[d] - p[u], y2 = p[d + 1] - p[u + 1], z2 = p[d + 2] - p[u + 2], s = a * 6, q = a * 3;
      o[s] = p[q]; o[s + 1] = p[q + 1]; o[s + 2] = p[q + 2];
      o[s + 3] = y1 * z2 - z1 * y2; o[s + 4] = z1 * x2 - x1 * z2; o[s + 5] = x1 * y2 - y1 * x2;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, k.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o);
  }

  /* ---------- Jepitan, tali, hujan ---------- */
  function jepitan(c, x, y, s, miring) {
    c.save(); c.translate(x, y); c.rotate(miring || 0); c.scale(s, s);
    var g = c.createLinearGradient(-5, 0, 5, 0);
    g.addColorStop(0, '#e6c393'); g.addColorStop(0.42, '#d5a972'); g.addColorStop(0.5, '#8d6233'); g.addColorStop(0.58, '#d9b07b'); g.addColorStop(1, '#b98650');
    c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 3 * dpr * s; c.shadowOffsetY = 1.5 * dpr * s;
    c.fillStyle = g; c.beginPath();
    c.moveTo(-3.4, -11); c.lineTo(3.4, -11); c.quadraticCurveTo(4.6, -11, 4.8, -9); c.lineTo(5, 14); c.quadraticCurveTo(5, 17, 3, 17.5); c.lineTo(-3, 17.5); c.quadraticCurveTo(-5, 17, -5, 14); c.lineTo(-4.8, -9); c.quadraticCurveTo(-4.6, -11, -3.4, -11); c.fill();
    c.shadowColor = 'transparent';
    c.fillStyle = 'rgba(70,42,16,.5)'; c.fillRect(-0.5, -11, 1, 28);
    c.fillStyle = '#9ea3a8'; c.fillRect(-5.6, 1, 11.2, 1.5); c.fillStyle = '#d9dcdf'; c.fillRect(-5.6, 3, 11.2, 1.2); c.fillStyle = '#7f858b'; c.fillRect(-5.6, 4.6, 11.2, 1.2);
    c.restore();
  }
  var tetes = [], lepasan = [], deras = 0, hujan = false;
  /* Hujan punya kanvas sendiri yang menjulur dari dasar jemuran sampai puncak halaman, supaya rintiknya turun dari atas kepala halaman
     dan tidak baru muncul di bawah tulisan pembuka. Tingginya diukur tiap bingkai, karena tulisan di atasnya bisa berganti tinggi (bahasa, fon, lebar layar).
     Banyak tetes dan lajunya mengikuti tinggi itu, jadi kerapatan dan kecepatannya tetap seperti saat hujan hanya setinggi jemuran. */
  function tirai(dt) {
    var atas = Math.max(0, Math.round(wadah.getBoundingClientRect().top + scrollY)), H = atas + T;
    var w = Math.round(L * dpr), h = Math.round(H * dpr), c = kHujan.getContext('2d');
    if (kHujan.width !== w || kHujan.height !== h) { kHujan.style.height = H + 'px'; kHujan.width = w; kHujan.height = h; }
    var laju = T / H, banyak = Math.min(480, Math.round(150 / laju)), miring = 40 / laju, tepi = 0.05 * laju;
    while (tetes.length < banyak) tetes.push({ x: Math.random(), y: Math.random(), v: 0.8 + Math.random() * 0.6, p: 10 + Math.random() * 16 });
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, L, H);
    c.strokeStyle = gelap ? 'rgba(190,205,235,.5)' : 'rgba(70,90,120,.42)'; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath();
    for (var i = 0; i < banyak; i++) {
      var t = tetes[i];
      if (!tenang) { t.y += t.v * dt * 1.7 * laju; if (t.y > 1 + tepi) { t.y = -tepi; t.x = Math.random(); } }
      if (i / banyak > deras) continue;
      var X = t.x * (L + miring + 20) - t.y * miring, Y = t.y * H; c.moveTo(X, Y); c.lineTo(X - t.p * 0.13, Y + t.p);
    }
    c.stroke();
  }

  var CAHAYA = {
    pagi: [[-0.72, -0.22, 0.62], [1.05, 1.0, 0.93]], siang: [[-0.5, -0.45, 0.72], [1.04, 1.03, 1.0]],
    sore: [[0.74, -0.16, 0.62], [1.12, 0.98, 0.84]], malam: [[0.52, -0.42, 0.72], [0.86, 0.88, 0.95]]
  };
  var fase = 'siang', gelap = false;

  /* ---------- Gambar ---------- */
  var lalu = 0, sisa = 0, waktu = 0, tampak = true, antre = 0;
  function gambar(now) {
    antre = 0; if (!siap) return;
    var dt = Math.min((now - lalu) / 1000, 0.05); lalu = now; sisa += dt;
    var ulang = 0;
    while (sisa >= 1 / 60 && ulang < 3) {
      sisa -= 1 / 60; waktu += 1 / 60; ulang++;
      pan += (panTuju - pan) * 0.09;
      KAIN.forEach(function (k) {
        // masuk satu per satu dari kiri; saat hujan ditarik keluar lagi
        var giliran = hujan ? k.n : KAIN.length - 1 - k.n, boleh = now - mulai > giliran * 110;
        var tuju = hujan ? -(k.x + pan + k.w * S + 80) : 0;
        if (tenang) k.lari = tuju; else if (boleh) { // percepatan dan kecepatan dibatasi supaya kain tidak terlempar ke atas tali
          k.vlari += Math.max(-0.8, Math.min(0.8, (tuju - k.lari) * 0.006 - k.vlari * 0.13));
          k.vlari = Math.max(-21, Math.min(21, k.vlari)); k.lari += k.vlari;
        }
        urus(k);
        k.jauh = k.hilang || (hujan && k.lari < tuju + 30);
        if (!k.jauh) langkah(k, waktu, tenang ? 0 : angin);
      });
    }
    if (sisa > 0.1) sisa = 0;
    deras += ((hujan ? 1 : rintik) - deras) * Math.min(1, dt * 2.4);

    var c = kBelakang.getContext('2d'), x;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, L, T);
    c.lineWidth = 2; c.strokeStyle = gelap ? '#6d6d74' : '#a9a59c'; c.beginPath();
    for (x = -20; x <= L + 20; x += 12) c.lineTo(x, taliY(x)); c.stroke();

    gl.viewport(0, 0, kKain.width, kKain.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pKain.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(pKain.u.layar, L, T); gl.uniform1i(pKain.u.motif, 0);
    var ch = CAHAYA[fase], pj = Math.hypot.apply(null, ch[0]);
    gl.uniform3f(pKain.u.cahaya, ch[0][0] / pj, ch[0][1] / pj, ch[0][2] / pj); gl.uniform3fv(pKain.u.rona, ch[1]);
    var arahB = -Math.sign(ch[0][0]);
    KAIN.forEach(function (k) {
      if (k.jauh) return; susun(k); gl.bindVertexArray(k.vao);
      gl.disable(gl.DEPTH_TEST); gl.uniform1f(pKain.u.bayang, gelap ? 0.02 : 0.0072);
      for (var r = 0; r < 30; r++) { // bayangan lembut: siluet yang sama digeser sedikit-sedikit
        var u = r * 2.39996, m = Math.pow((r + 0.5) / 30, 0.8) * 26 * S;
        gl.uniform2f(pKain.u.geser, arahB * 10 * S + Math.cos(u) * m, 18 * S + Math.sin(u) * m);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }
      gl.enable(gl.DEPTH_TEST); gl.uniform1f(pKain.u.bayang, 0); gl.uniform2f(pKain.u.geser, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, k.tex); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    });

    c = kDepan.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, L, T);
    KAIN.forEach(function (k) {
      if (k.jauh) return;
      k.jepit.forEach(function (i, s) { if (k.kait[s]) jepitan(c, k.p[i * 3], k.p[i * 3 + 1] + 1, 0.92 * S + 0.08, k.vlari * 0.012); });
    });
    for (var n = lepasan.length - 1; n >= 0; n--) { // jepitan yang terlempar
      var o = lepasan[n]; o.vy += 1700 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      if (o.y > T + 40) lepasan.splice(n, 1); else jepitan(c, o.x, o.y, 0.92 * S + 0.08, o.a);
    }
    if (hujan || rintik || deras > 0.01) tirai(dt);
    else if (kHujan.width) { kHujan.width = kHujan.height = 0; kHujan.style.height = ''; } // reda: kanvas hujannya dikosongkan dan kembali setinggi jemuran
    if (tampak) minta();
  }
  function minta() { if (!antre) antre = requestAnimationFrame(gambar); }

  /* ---------- Sentuhan ---------- */
  var ketuk = null;
  function kena(x, y) {
    var hasil = null, jarak = 1e9;
    KAIN.forEach(function (k) {
      if (k.jauh) return;
      for (var i = NX; i < N; i++) { var d = Math.hypot(k.p[i * 3] - x, k.p[i * 3 + 1] - y); if (d < jarak && d < 22 * S) { jarak = d; hasil = { k: k, i: i }; } }
    });
    return hasil;
  }
  function titik(e) { var r = kDepan.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function tiup(k) { // diketuk: kain mengembang sebentar
    for (var i = NX; i < N; i++) k.l[i * 3 + 2] -= ((i / NX) | 0) / NY * (7 + 3 * Math.sin((i % NX) * 0.9));
    minta();
  }
  function sentak(k, x) { // diketuk cepat berkali-kali: jepitan terdekat ikut lepas
    var kini = performance.now(), pilih = -1, dekat = 1e9;
    k.nKetuk = kini - k.tKetuk < 700 ? k.nKetuk + 1 : 1; k.tKetuk = kini;
    if (k.nKetuk < 3) return;
    k.jepit.forEach(function (i, s) { var d = Math.abs(k.p[i * 3] - x); if (k.kait[s] && d < dekat) { dekat = d; pilih = s; } });
    if (pilih >= 0) copot(k, pilih);
  }

  kDepan.addEventListener('pointermove', function (e) {
    var t = titik(e), dx = t.x - arah.x, dy = t.y - arah.y; arah.x = t.x; arah.y = t.y;
    if (tekan) {
      ketuk.jauh += Math.abs(dx) + Math.abs(dy); ketuk.v = dx;
      if (tekan.k) { tekan.x = t.x; tekan.y = Math.max(20, t.y); }
      else { panTuju += dx; batasPan(); }
      return;
    }
    if (e.pointerType === 'touch') return;
    var h = kena(t.x, t.y); kDepan.style.cursor = h ? 'grab' : '';
    if (h && Math.abs(dx) < 80) { // kibasan kecil saat kursor lewat
      for (var i = NX; i < N; i++) { var q = i * 3, d = Math.hypot(h.k.p[q] - t.x, h.k.p[q + 1] - t.y); if (d < 60 * S) { var f = (1 - d / (60 * S)) * 0.05; h.k.l[q] -= dx * f; h.k.l[q + 1] -= dy * f * 0.5; h.k.l[q + 2] += Math.min(20, Math.hypot(dx, dy)) * f; } }
    }
  });
  kDepan.addEventListener('pointerdown', function (e) {
    var t = titik(e), h = kena(t.x, t.y); arah.x = t.x; arah.y = t.y;
    ketuk = { k: h && h.k, jauh: 0, v: 0 };
    tekan = h && !(e.pointerType === 'touch' && isi > L - 40) ? { k: h.k, i: h.i, x: t.x, y: t.y } : {}; if (tekan.k) kDepan.style.cursor = 'grabbing';
    try { kDepan.setPointerCapture(e.pointerId); } catch (x) {}
  });
  function lepas(e) {
    if (!tekan) return; if (!tekan.k) { panTuju += ketuk.v * 9; batasPan(); }
    tekan = null; kDepan.style.cursor = '';
    if (e.type === 'pointerup' && ketuk.k && ketuk.jauh < 8 && !tenang) { tiup(ketuk.k); sentak(ketuk.k, arah.x); }
  }
  kDepan.addEventListener('pointerup', lepas); kDepan.addEventListener('pointercancel', lepas);

  wadah.addEventListener('wheel', function (e) { // geser dua jari ke samping
    if (isi <= L - 40 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); panTuju -= e.deltaX; batasPan();
  }, { passive: false });

  // Yang diamati kanvas hujan: saat reda setinggi jemuran, saat hujan sampai puncak halaman, jadi rintik di kepala halaman tetap bergerak walau jemurannya belum terlihat.
  // Kabar yang dipakai yang paling akhir, sebab beberapa kabar bisa datang sekaligus (kanvasnya berganti tinggi tepat saat hujan mulai).
  new IntersectionObserver(function (x) { tampak = x[x.length - 1].isIntersecting; if (tampak) { lalu = performance.now(); minta(); } }).observe(kHujan);
  new ResizeObserver(ukur).observe(wadah);

  window.Jemuran = {
    jeda: function (v) { tampak = !v; if (!v) { lalu = performance.now(); minta(); } },
    hujan: function (v) { // kain yang sempat jatuh ikut dijemur lagi begitu reda
      hujan = v; mulai = performance.now();
      if (!v) KAIN.forEach(function (k) { if (k.hilang || !k.kait.every(Boolean)) gantung(k); });
      minta();
    },
    suasana: function (f, g) { fase = f; gelap = g; minta(); },
    cuaca: function (a, r) { angin = a; rintik = r; minta(); },   // kekuatan angin, dan rintik saat di Cirebon memang hujan
    hembus: function (v) { // angin sesaat dari luar, misalnya saat halaman digulir
      if (tenang || !tampak) return;
      KAIN.forEach(function (k) {
        if (k.jauh) return;
        for (var i = NX; i < N; i++) k.l[i * 3 + 2] -= v * ((i / NX) | 0) / NY * (3 + Math.sin(i * 1.7 + k.benih));
      });
    },
    dengar: function (f) { kabar = f; },                          // 'lepas', 'jatuh', 'pasang' beserta nomor kainnya
    jepitan: function () { // gambar jepitan yang sama untuk kertas kontak
      var c = document.createElement('canvas'); c.width = 48; c.height = 96; var x = c.getContext('2d'), d = dpr; dpr = 1; jepitan(x, 24, 40, 2.8); dpr = d; return c.toDataURL();
    },
    uji: function () { return { kain: KAIN.map(function (k) { return { lari: Math.round(k.lari), jauh: !!k.jauh, bawah: Math.round(k.p[(N - 1) * 3 + 1]), kait: [].slice.call(k.kait), regang: +k.regang.toFixed(2), x: Math.round(k.x + pan), w: Math.round(k.w * S), h: Math.round(k.h * S) }; }), pan: Math.round(pan), kembang: KAIN.map(function (k) { return Math.round(k.p[(N - 7) * 3 + 2]); }), angin: angin, rintik: rintik }; }
  };
  ukur();
})();
