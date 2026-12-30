/* Awan karier.
   Satu awan mega mendung digambar dari rumus yang sama dengan motif kain di jemuran.js (tumpukan kapsul dan dua ekor),
   lalu garis tepi tiap lapisnya dijadikan path SVG, jadi tidak ada file gambar.
   Tujuh lapis untuk tujuh peran kerja: peran pertama di tengah, peran sekarang di paling luar.
   Tiap lapis tertaut ke barisnya di daftar peran lewat atribut data-lapis (0 sampai 6). */
(function () {
  'use strict';
  var wadah = document.getElementById('awan'), kerja = document.querySelector('.kerja');
  if (!wadah || !kerja || !window.Map || !wadah.closest) return;
  var svg = wadah.querySelector('svg'), isi = document.getElementById('isiAwan'), cerita = document.getElementById('ceritaAwan');
  var tenang = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Bentuk ---------- */
  // gumpal: x kiri, x kanan, y, jari-jari kiri, jari-jari kanan. ekor: x pangkal, x ujung, y, jari-jari pangkal, lengkung.
  var GUMPAL = [[-17, 22, -74, 17, 13], [-62, 41, -46, 14, 18], [-36, 94, -17, 18, 14], [-110, 24, 7, 14, 19], [0, 134, 19, 19, 12]];
  var EKOR = [[-60, -330, 22, 15, -14], [60, 350, 31, 15, 16]];
  var TEBAL = 12.5, G = 2, KOTAK = [-342, -171, 702, 261]; // tebal satu lapis, jarak kisi, bingkai gambar (x, y, lebar, tinggi)

  function kapsul(px, py, x0, x1, y, r0, r1) {
    var h = x1 - x0, qx = Math.abs(py - y), qy = px - x0, b = (r0 - r1) / h, a = Math.sqrt(1 - b * b), k = a * qy - b * qx;
    return k < 0 ? Math.sqrt(qx * qx + qy * qy) - r0 : k > a * h ? Math.sqrt(qx * qx + (qy - h) * (qy - h)) - r1 : a * qx + b * qy - r0;
  }
  function ekor(px, py, a, b, y, r, l) { // meruncing: makin ke ujung, lapisnya makin rapat
    var t = Math.max(0, Math.min(1, (px - a) / (b - a))), d; py -= l * t * t;
    d = b > a ? kapsul(px, py, a, b, y, r, 2.2) : kapsul(px, py, b, a, y, 2.2, r);
    return d / (1 - 0.985 * t * t);
  }
  function jarak(x, y) { // jarak ke badan awan, negatif di dalamnya
    var u = x + 3 * Math.sin(y * 0.045 + 1.3), v = y + 2.5 * Math.sin(x * 0.031 + 0.4), d = 1e9, i, g, s; // goyangan tangan
    for (i = 0; i < GUMPAL.length; i++) { g = GUMPAL[i]; d = Math.min(d, kapsul(u, v, g[0], g[1], g[2], g[3], g[4])); }
    for (i = 0; i < EKOR.length; i++) { g = EKOR[i]; d = Math.min(d, ekor(u, v, g[0], g[1], g[2], g[3], g[4])); }
    s = Math.max(0, Math.min(1, (v - 26) / 55)); return d * (1 + 0.9 * s * s * (3 - 2 * s)); // sisi bawah awan lebih datar
  }

  /* ---------- Garis tepi lapis ----------
     Marching squares: tiap kotak kisi yang dilewati garis F = T menyumbang satu atau dua ruas,
     lalu ruas-ruas itu disambung jadi lingkar tertutup. Tepi kotak diberi nomor supaya dua kotak bertetangga bertemu. */
  var POLA = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [0, 2], [0, 1, 2, 3], [1, 2], [1, 3], [0, 1], [3, 0], []];
  function garis(F, nx, ny, T) {
    var sambung = new Map(), sudah = new Set(), lingkar = [], i, j, q, n, e, p, k;
    function tepi(a, b) { var s = sambung.get(a); if (s) s.push(b); else sambung.set(a, [b]); }
    function letak(k) { // titik potong di tepi k: nomor genap tepi mendatar, ganjil tepi tegak
      var q = k >> 1, a = F[q], t = (T - a) / (F[q + (k & 1 ? nx : 1)] - a);
      return k & 1 ? [q % nx, ((q / nx) | 0) + t] : [q % nx + t, (q / nx) | 0];
    }
    for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
      q = j * nx + i; n = (F[q] < T) | (F[q + 1] < T) << 1 | (F[q + nx + 1] < T) << 2 | (F[q + nx] < T) << 3;
      if (!n || n === 15) continue;
      e = [q * 2, (q + 1) * 2 + 1, (q + nx) * 2, q * 2 + 1]; p = POLA[n]; // tepi atas, kanan, bawah, kiri
      for (k = 0; k < p.length; k += 2) { tepi(e[p[k]], e[p[k + 1]]); tepi(e[p[k + 1]], e[p[k]]); }
    }
    sambung.forEach(function (_, awal) {
      if (sudah.has(awal)) return;
      var titik = [], lalu = -1, kini = awal, s, lanjut;
      do { sudah.add(kini); titik.push(letak(kini)); s = sambung.get(kini); lanjut = s[0] !== lalu ? s[0] : s[1]; lalu = kini; kini = lanjut; } while (kini !== undefined && !sudah.has(kini));
      lingkar.push(titik);
    });
    return lingkar;
  }

  var NS = 'http://www.w3.org/2000/svg', lapis = [];
  function bangun() {
    var nx = Math.ceil(KOTAK[2] / G) + 1, ny = Math.ceil(KOTAK[3] / G) + 1, F = new Float32Array(nx * ny), i, j, n = 6;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) F[j * nx + i] = jarak(KOTAK[0] + i * G, KOTAK[1] + j * G);
    (function lukis() { // satu lapis tiap giliran, dari yang terluar supaya lapis dalam menimpanya
      var p = document.createElementNS(NS, 'path'), d = '';
      garis(F, nx, ny, n * TEBAL).forEach(function (t) {
        d += 'M' + t.map(function (q) { return (KOTAK[0] + q[0] * G).toFixed(1) + ' ' + (KOTAK[1] + q[1] * G).toFixed(1); }).join('L') + 'Z';
      });
      p.setAttribute('d', d); p.setAttribute('pathLength', 1); p.setAttribute('class', 'lapis'); p.dataset.n = n;
      p.style.setProperty('--w', 'var(--a' + (n + 1) + ')'); p.style.setProperty('--n', n);
      svg.appendChild(p); lapis[n] = p;
      if (n--) setTimeout(lukis, 0); else selesai();
    })();
  }
  function selesai() {
    lapis.forEach(function (p, n) { p.classList.toggle('pilih', kini.indexOf(n) >= 0); });
    if (tenang) return wadah.classList.add('tampil');
    // begitu terlihat: garisnya digambar dulu seperti malam dari canting, baru warnanya masuk lapis demi lapis
    new IntersectionObserver(function (x, o) { if (x[0].isIntersecting) { wadah.classList.add('tampil'); o.disconnect(); } }, { threshold: 0.35 }).observe(svg);
  }

  /* ---------- Tautan ke daftar peran ---------- */
  var peran = [].slice.call(kerja.querySelectorAll('[data-lapis]')), teks = [], kini = [], kunci = null;
  function nomor(e) { return +e.dataset.lapis; }
  function milik(d) { return d.hasAttribute('data-lapis') ? [d] : [].slice.call(d.querySelectorAll('[data-lapis]')); } // peran di satu tempat kerja
  [].forEach.call(kerja.querySelectorAll('details'), function (d) {
    var s = d.querySelector('summary'), tempat = s.querySelector('b').textContent, p = milik(d);
    p.forEach(function (e) {
      var n = nomor(e), ket = e.querySelector('.ket');
      teks[n] = '<b>' + (e === d ? s.querySelector('span') : e.querySelector('b')).innerHTML + '</b> ' + (ket ? '(' + ket.innerHTML + ') ' : '') + tempat + ', ' + e.querySelector('time').innerHTML;
      e.style.setProperty('--w', 'var(--a' + (n + 1) + ')');
    });
    d.ringkas = p.length > 1 ? '<b>' + tempat + '</b> ' + s.querySelector('time').innerHTML : '';
    s.style.setProperty('--pita', 'linear-gradient(' + p.map(function (e, i) { return 'var(--a' + (nomor(e) + 1) + ') 0 ' + ((i + 1) / p.length * 100).toFixed(2) + '%'; }).join(', ') + ')');
  });
  function sorot(daftar, ringkas) { // daftar: nomor lapis yang disorot; kosong berarti kembali ke keadaan biasa
    if (daftar.join() === kunci) return;
    kini = daftar; kunci = daftar.join();
    wadah.classList.toggle('memilih', !!daftar.length); kerja.classList.toggle('memilih', !!daftar.length);
    lapis.forEach(function (p, n) { p.classList.toggle('pilih', daftar.indexOf(n) >= 0); });
    peran.forEach(function (e) { e.classList.toggle('sorot', daftar.indexOf(nomor(e)) >= 0); });
    isi.innerHTML = ringkas || teks[daftar.length ? daftar[0] : 6];
  }
  function dariDaftar(e) {
    var t = e.target.closest('[data-lapis]'), d = e.target.closest('details');
    if (!d) return;
    if (t && t !== d) sorot([nomor(t)]); else sorot(milik(d).map(nomor), d.ringkas);
  }
  // di layar sentuh pointerleave datang begitu jari diangkat, jadi sorotannya dibiarkan sampai ada ketukan lain
  function lepas(e) { if (e.pointerType === 'mouse') sorot([]); }
  kerja.addEventListener('pointerover', dariDaftar); kerja.addEventListener('focusin', dariDaftar);
  kerja.addEventListener('pointerleave', lepas); kerja.addEventListener('focusout', function () { sorot([]); });
  svg.addEventListener('pointerover', function (e) { var n = e.target.dataset.n; sorot(n != null ? [+n] : []); }); // di luar badan awan: kembali ke keadaan biasa
  svg.addEventListener('pointerleave', lepas);
  svg.addEventListener('click', function (e) { // diklik: baris perannya dibuka
    var n = e.target.dataset.n, t;
    if (n == null) return;
    t = peran.filter(function (x) { return x.dataset.lapis === n; })[0]; if (!t) return;
    t.closest('details').open = true;
  });

  svg.setAttribute('viewBox', KOTAK.join(' ')); wadah.hidden = false; if (cerita) cerita.hidden = false;
  kerja.classList.add('berlapis'); sorot([]);
  (window.requestIdleCallback || setTimeout)(bangun, { timeout: 1500 }); // dihitung saat senggang supaya tidak mengganggu jemuran
})();
