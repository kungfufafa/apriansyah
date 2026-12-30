(function () {
  var akar = document.documentElement, el = function (id) { return document.getElementById(id); };
  var J = window.Jemuran, baris = [].slice.call(document.querySelectorAll('#proyek li')), manual = null;
  var tenang = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function dua(id, en) { return '<span data-l="id">' + id + '</span><span data-l="en">' + en + '</span>'; }
  function jepit(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function menitCirebon() { var d = new Date(); return ((d.getUTCHours() + 7) % 24) * 60 + d.getUTCMinutes(); } // WIB = UTC+7
  function faseKini() { var j = menitCirebon() / 60; return j >= 5.5 && j < 10 ? 'pagi' : j >= 10 && j < 15 ? 'siang' : j >= 15 && j < 18 ? 'sore' : 'malam'; }
  function perbarui() {
    var m = menitCirebon(), id = akar.lang === 'id', fase = faseKini();
    el('pukul').textContent = String(Math.floor(m / 60)).padStart(2, '0') + (id ? '.' : ':') + String(m % 60).padStart(2, '0');
    var mode = manual || (fase === 'malam' ? 'gelap' : 'terang');
    akar.dataset.mode = mode;
    el('mode').setAttribute('aria-label', mode === 'gelap' ? (id ? 'Ganti ke terang' : 'Switch to light') : (id ? 'Ganti ke gelap' : 'Switch to dark'));
    if (J) J.suasana(mode === 'gelap' ? 'malam' : fase === 'malam' ? 'siang' : fase, mode === 'gelap');
    tulisKabar();
  }
  el('mode').addEventListener('click', function () { manual = akar.dataset.mode === 'gelap' ? 'terang' : 'gelap'; perbarui(); });
  el('bahasa').addEventListener('click', function () {
    akar.lang = akar.lang === 'id' ? 'en' : 'id';
    try { localStorage.setItem('bahasa', akar.lang); } catch (e) {}
    judul(); perbarui(); tulisTamu();
  });
  function judul() { document.title = 'Apriansyah Rizqi Setiawan, IT Developer ' + (akar.lang === 'id' ? 'di' : 'in') + ' Cirebon'; }

  /* ---------- Kabar di bawah jemuran ----------
     Baris pertama cuaca Cirebon saat ini (dari Open-Meteo, tanpa kunci), baris kedua satu celoteh sesuai jam dan keadaan jemuran.
     Kalau cuaca gagal dimuat, yang tampil celotehnya saja dan angin memakai nilai bawaan. */
  var cuaca = null, sesaat = null, tSesaat = 0, baruJatuh = false, jatuh = 0, kuat = 0.62;
  try { jatuh = +localStorage.getItem('jatuh') || 0; } catch (e) {}
  var LANGIT = { 0: ['cerah', 'clear'], 1: ['cerah berawan', 'mostly clear'], 2: ['berawan', 'partly cloudy'], 3: ['mendung', 'overcast'], 45: ['berkabut', 'foggy'], 48: ['berkabut', 'foggy'] };
  var CELOTEH = {
    pagi: ['Baru dijemur pagi ini.', 'Hung out this morning.'],
    siang: ['Lagi terik, sebentar juga kering.', 'It’s hot out, so they’ll dry fast.'],
    sore: ['Sudah sore, sebentar lagi diangkat.', 'It’s late afternoon. They’ll come in soon.'],
    malam: ['Sudah malam, jemurannya lupa diangkat.', 'It’s night and I forgot to take them in.'],
    mendung: ['Mendung begini, keringnya lama.', 'Overcast like this, they’ll take a while to dry.'],
    hujan: ['Tolong angkat jemurannya, nanti basah.', 'Please take the laundry in before it gets wet.'],
    aman: ['Jemurannya sudah aman di dalam.', 'The laundry is safe inside.'],
    dibantu: ['Terima kasih sudah bantu angkat.', 'Thanks for helping take it in.'],
    padahal: ['Padahal di Cirebon tidak hujan.', 'It isn’t actually raining in Cirebon, though.'],
    lepas: ['Jepitannya lepas satu.', 'One peg just popped.'],
    jatuh: ['Yah, jatuh. Harus dicuci lagi.', 'Down it goes. Back in the wash.'],
    pasang: ['Jepitannya sudah dipasang lagi.', 'The peg is back on.']
  };
  var TOMBOL = { // tulisan tombol: pura-pura mendung, atau memang sedang hujan
    cerah: [['Mendung, angkat jemuran', 'Clouds coming, take it in'], ['Hujan, angkat jemuran', 'It’s raining, take it in']],
    basah: [['Sudah reda, jemur lagi', 'It’s cleared up, hang it out'], ['Nekat, jemur lagi', 'Hang it out anyway']]
  };
  function langit(k) { return LANGIT[k] || (k >= 95 ? ['hujan petir', 'stormy'] : (k >= 61 && k <= 67) || (k >= 80 && k <= 82) ? ['hujan', 'raining'] : k >= 51 && k <= 57 ? ['gerimis', 'drizzling'] : null); }
  function keadaan() { // celoteh mengikuti langit Cirebon kalau cuacanya diketahui, selain itu mengikuti jam
    var fase = faseKini(), k = cuaca ? cuaca.kode : -1;
    return cuaca && cuaca.basah ? 'hujan' : fase !== 'malam' && (k === 3 || k === 45 || k === 48) ? 'mendung' : fase;
  }
  function tulisKabar() {
    var k = el('kabar'), diangkat = akar.classList.contains('hujan'), f = '', l;
    var c = diangkat ? CELOTEH[!cuaca ? 'aman' : cuaca.basah ? 'dibantu' : 'padahal'] : sesaat || CELOTEH[keadaan()];
    if (!k || !J) return;
    if (cuaca) {
      l = langit(cuaca.kode);
      f = '<span class="fakta">' + dua('Di Cirebon sekarang ' + cuaca.suhu + '°' + (l ? ', ' + l[0] : '') + (tenang ? '. Anginnya ' : '. Kainnya ikut angin di sana, ') + cuaca.angin + ' km/jam.',
        'It’s ' + cuaca.suhu + '°' + (l ? ' and ' + l[1] : '') + ' in Cirebon.' + (tenang ? ' The wind is at ' : ' The cloth follows the wind there, ') + cuaca.angin + ' km/h.') + '</span>';
    }
    k.innerHTML = f + '<span class="celoteh">' + dua(c[0], c[1]) + '</span>';
  }
  function pakaiCuaca(x) {
    var b = x.hujan >= 0.1 || (x.kode >= 51 && x.kode <= 67) || (x.kode >= 80 && x.kode <= 82) || x.kode >= 95 ? 1 : 0;
    cuaca = x; cuaca.basah = b; kuat = jepit(0.3 + (x.angin + x.tiup) / 60, 0.3, 1.15);
    if (J) J.cuaca(kuat, b ? 0.3 : 0);
    akar.style.setProperty('--angin', kuat.toFixed(2)); // awan karier hanyut secepat angin yang sama
    document.querySelector('#hujan .cerah').innerHTML = dua.apply(null, TOMBOL.cerah[b]);
    document.querySelector('#hujan .basah').innerHTML = dua.apply(null, TOMBOL.basah[b]);
    tulisKabar();
  }
  function muatCuaca() {
    var simpan = null;
    try { simpan = JSON.parse(sessionStorage.getItem('cuaca')); } catch (e) {}
    if (simpan && Date.now() - simpan.t < 6e5) return pakaiCuaca(simpan);
    if (!window.fetch) return;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=-6.73&longitude=108.55&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,precipitation')
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (d) {
        var c = d.current, x = { t: Date.now(), suhu: Math.round(c.temperature_2m), kode: c.weather_code, angin: Math.round(c.wind_speed_10m), tiup: +c.wind_gusts_10m || c.wind_speed_10m, hujan: +c.precipitation || 0 };
        if (isNaN(x.suhu) || isNaN(x.angin)) return;
        try { sessionStorage.setItem('cuaca', JSON.stringify(x)); } catch (e) {}
        pakaiCuaca(x);
      }).catch(function () {});
  }
  if (J) J.dengar(function (apa) { // jepitan lepas, kain jatuh, atau sudah dijemur lagi
    if (apa === 'jatuh') { jatuh++; baruJatuh = true; try { localStorage.setItem('jatuh', jatuh); } catch (e) {} }
    sesaat = apa !== 'pasang' || !baruJatuh ? CELOTEH[apa]
      : jatuh > 1 ? ['Sudah dijemur lagi. Itu kain ke-' + jatuh + ' yang kamu jatuhkan.', 'Hung back up. That’s ' + jatuh + ' you’ve dropped.']
      : ['Sudah dijemur lagi. Pelan-pelan ya.', 'Hung back up. Gently this time.'];
    if (apa === 'pasang') baruJatuh = false;
    clearTimeout(tSesaat); tSesaat = setTimeout(function () { sesaat = null; tulisKabar(); }, apa === 'pasang' ? 6000 : 12000);
    tulisKabar();
  });

  /* ---------- Bandul ----------
     Yang digantung di luar jemuran utama (ikon aplikasi, kertas kontak) berayun sebagai bandul dan kena angin yang sama. */
  var bandul = [], putaran = 0, tLalu = 0;
  function gantungkan(e, g, dasar, berat, peka) { var b = { e: e, g: g, th: 0, w: 0, d: dasar || 0, m: berat || 1, p: peka || 1, f: Math.random() * 6.28 }; bandul.push(b); return b; }
  function dorong(b, v, batas) { var w = b.w + v; if (Math.abs(w) < batas || Math.abs(w) < Math.abs(b.w)) b.w = w; } // hembusan tidak menumpuk melewati batas
  function ayun(kini) {
    var dt = Math.min((kini - tLalu) / 1000, 0.05), t = kini / 1000, hidup = false; tLalu = kini; putaran = 0;
    bandul.forEach(function (b) {
      if (!b.g.tampak) return;
      var tiup = kuat * b.p * 2.6 * (Math.sin(t * 1.3 + b.f) + 0.6 * Math.sin(t * 2.9 + b.f * 2.3));
      b.w += ((tiup - 46 * b.th) / b.m - 1.6 * b.w) * dt; b.th = jepit(b.th + b.w * dt, -0.7, 0.7);
      b.e.style.rotate = (b.th + b.d).toFixed(4) + 'rad'; hidup = true;
    });
    if (hidup) putaran = requestAnimationFrame(ayun);
  }
  function mulaiAyun() { if (!putaran && !tenang) { tLalu = performance.now(); putaran = requestAnimationFrame(ayun); } }
  function grup(wadah) {
    var g = { tampak: false };
    new IntersectionObserver(function (x) { g.tampak = x[0].isIntersecting; if (g.tampak) mulaiAyun(); }).observe(wadah);
    return g;
  }
  var yLalu = window.scrollY;
  addEventListener('scroll', function () { // menggulir halaman ikut meniup semuanya
    var d = window.scrollY - yLalu, v = jepit(d / 90, -1, 1); yLalu = window.scrollY;
    if (tenang || !d) return;
    if (J) J.hembus(v * 0.07);
    bandul.forEach(function (b) { if (b.g.tampak) dorong(b, v * b.p * (0.14 + Math.random() * 0.1), 1.2 * b.p / Math.sqrt(b.m)); });
  }, { passive: true });

  /* ---------- Aplikasi kantor di tali kecil ---------- */
  var kecil = el('kecil');
  if (kecil && J) (function () {
    var ul = kecil.querySelector('ul'), butir = [].slice.call(ul.querySelectorAll('button')), garis = kecil.querySelector('path'), isi = el('isiKecil');
    var g = grup(kecil), n = butir.length, pilihan = -1, disentuh = false;
    akar.style.setProperty('--jepit', 'url(' + J.jepitan() + ')');
    kecil.classList.add('gantung');
    function pilih(i) {
      if (i === pilihan) return;
      if (pilihan >= 0) butir[pilihan].classList.remove('pilih');
      pilihan = i; butir[i].classList.add('pilih'); isi.innerHTML = butir[i].querySelector('.guna').innerHTML;
    }
    butir.forEach(function (t, i) {
      var b = gantungkan(t, g);
      function pegang() { disentuh = true; pilih(i); }
      t.addEventListener('pointerenter', pegang); t.addEventListener('focus', pegang);
      t.addEventListener('click', function () { pegang(); b.w += (b.th > 0 ? -1 : 1) * 2.4; mulaiAyun(); });
      t.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') dorong(b, jepit(e.movementX / 14, -1, 1) * 0.5, 3); });
    });
    function tata() { // bagi ke beberapa tali kalau tidak muat sebaris, lalu taruh tiap ikon tepat di lendutan talinya
      var L = kecil.clientWidth, W = ul.clientWidth, U = butir[0].offsetWidth, kiri = (L - W) / 2, sela = W < 520 ? 14 : 24;
      var muat = Math.max(1, Math.floor((W + sela) / (U + sela))), deret = Math.ceil(n / muat), per = Math.ceil(n / deret);
      var langkah = per > 1 ? Math.min(U + 40, (W - U) / (per - 1)) : 0, lendut = Math.min(16, L / 70), tinggi = U + 46 + lendut, d = '', r;
      butir.forEach(function (t, i) {
        var r = (i / per) | 0, x = (W - (Math.min(per, n - r * per) - 1) * langkah - U) / 2 + (i % per) * langkah, u = (kiri + x + U / 2) / L;
        t.parentNode.style.left = x + 'px'; t.parentNode.style.top = r * tinggi + 4 * lendut * u * (1 - u) + 'px';
      });
      for (r = 0; r < deret; r++) d += 'M-4 ' + (r * tinggi + 12) + 'Q' + L / 2 + ' ' + (r * tinggi + 12 + 2 * lendut) + ' ' + (L + 4) + ' ' + (r * tinggi + 12);
      garis.setAttribute('d', d); ul.style.height = deret * tinggi - 24 + 'px';
    }
    new ResizeObserver(tata).observe(kecil); tata(); pilih(0);
    var kenal = tenang ? 0 : setInterval(function () { // sebelum disentuh, tiap ikon memperkenalkan diri satu kali
      if (disentuh) return clearInterval(kenal);
      if (!g.tampak || document.hidden) return;
      pilih((pilihan + 1) % n); bandul[pilihan].w += 1.1; // bandul berurutan sama dengan butir karena didaftarkan lebih dulu
      if (!pilihan) clearInterval(kenal);
    }, 2600);
  })();

  // tampilan detail proyek
  var detail = el('detail'), artikel = [].slice.call(detail.querySelectorAll('article')), kini = 0;
  function buka(n) {
    kini = (n + artikel.length) % artikel.length;
    artikel.forEach(function (a, i) { a.hidden = i !== kini; });
    var a = artikel[kini], id = akar.lang === 'id';
    detail.setAttribute('aria-label', a.querySelector('h2').textContent);
    [['mundur', 'Proyek sebelumnya', 'Previous project'], ['maju', 'Proyek berikutnya', 'Next project'], ['tutup', 'Tutup', 'Close']].forEach(function (x) { el(x[0]).setAttribute('aria-label', id ? x[1] : x[2]); });
    if (!detail.open) { detail.showModal(); if (J) J.jeda(true); }
    detail.scrollTop = 0; a.querySelector('.layar').scrollLeft = 0;
  }
  baris.forEach(function (li, n) { li.querySelector('button').addEventListener('click', function () { buka(n); }); });
  el('mundur').addEventListener('click', function () { buka(kini - 1); });
  el('maju').addEventListener('click', function () { buka(kini + 1); });
  el('tutup').addEventListener('click', function () { detail.close(); });
  detail.addEventListener('click', function (e) { if (e.target === detail) detail.close(); });
  detail.addEventListener('close', function () { if (J) J.jeda(false); });

  if (J) {
    el('hujan').addEventListener('click', function () {
      var h = akar.classList.toggle('hujan'); this.setAttribute('aria-pressed', h); J.hujan(h); tulisKabar();
    });
    el('jepit').src = J.jepitan();
    gantungkan(el('kertas'), grup(el('kertas')), -0.021, 3.4, 0.4); // kertasnya lebih berat dan lebih kalem daripada ikon
    muatCuaca(); setInterval(muatCuaca, 6e5);
  } else el('jepit').remove();

  el('salin').addEventListener('click', function () {
    var b = this; if (!navigator.clipboard) return;
    navigator.clipboard.writeText('apriansyah@rizqis.com').then(function () { b.classList.add('tersalin'); setTimeout(function () { b.classList.remove('tersalin'); }, 1800); });
  });

  // logo yang gagal dimuat dihapus, supaya tidak tersisa kotak kosong
  document.querySelectorAll('.merek img').forEach(function (g) {
    g.addEventListener('error', function () { g.remove(); });
    if (g.complete && !g.naturalWidth) g.remove();
  });

  /* ---------- Tamu ----------
     Jumlah kunjungan dari /api/tamu (worker.js di Cloudflare), ditambah jemuran kecil: satu kain per hari untuk tujuh hari terakhir.
     Satu perangkat dihitung sekali per hari Cirebon. Kalau API-nya tidak ada atau gagal, barisnya tetap tersembunyi. */
  var HARI = [['Minggu', 'Sunday'], ['Senin', 'Monday'], ['Selasa', 'Tuesday'], ['Rabu', 'Wednesday'], ['Kamis', 'Thursday'], ['Jumat', 'Friday'], ['Sabtu', 'Saturday']];
  var tulisTamu = function () {};
  (function () {
    var wadah = el('tamu'), isi = el('isiTamu'), tali = el('seminggu'), kain = [], data = null, pilihan = -1, sudah = false;
    var hariIni = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10); // tanggal di Cirebon
    if (!wadah || !window.fetch) return;
    try { sudah = localStorage.getItem('tamu') === hariIni; } catch (e) {}
    function angka(n, id) { return n.toLocaleString(id ? 'id-ID' : 'en-US'); }
    function kali(n) { return n === 1 ? ' visit' : ' visits'; }
    function sebut(i) { // [Indonesia, Inggris] untuk hari ke-i, atau untuk totalnya kalau i < 0
      var t = data.total, h = data.minggu[i], nama;
      if (i < 0) return data.baru ? ['Kamu tamu ke-' + angka(t, 1), 'You’re guest no. ' + angka(t)] : [angka(t, 1) + ' kunjungan', angka(t) + kali(t)];
      nama = i === 6 ? ['Hari ini', 'Today'] : HARI[new Date(h.hari + 'T00:00:00Z').getUTCDay()];
      return [nama[0] + ', ' + angka(h.jumlah, 1), nama[1] + ', ' + angka(h.jumlah)];
    }
    tulisTamu = function () {
      if (!data) return;
      var id = akar.lang === 'id', i = pilihan < 0 ? 6 : pilihan, t = sebut(pilihan), s = sebut(i);
      isi.innerHTML = dua(t[0], t[1]);
      tali.setAttribute('aria-label', id ? 'Kunjungan per hari, tujuh hari terakhir' : 'Visits per day, last seven days');
      tali.setAttribute('aria-valuenow', i);
      tali.setAttribute('aria-valuetext', id ? s[0] + ' kunjungan' : s[1] + kali(data.minggu[i].jumlah));
    };
    function pilih(i) {
      if (i === pilihan) return;
      if (pilihan >= 0) kain[pilihan].classList.remove('pilih');
      pilihan = i; if (i >= 0) kain[i].classList.add('pilih');
      tulisTamu();
    }
    function gambar() { // tali melendut dan tujuh kain; hari tanpa kunjungan hanya berupa jepitan
      var svg = tali.querySelector('svg'), g = grup(wadah), maks = Math.max.apply(null, data.minggu.map(function (h) { return h.jumlah; })) || 1;
      svg.innerHTML = '<path d="M0 3Q32 9 64 3"/>';
      data.minggu.forEach(function (h, i) {
        var k = document.createElementNS('http://www.w3.org/2000/svg', 'rect'), u = (i + 1) / 8, isiHari = h.jumlah / maks;
        k.setAttribute('x', i * 8 + 5); k.setAttribute('y', (2.4 + 12 * u * (1 - u)).toFixed(2)); k.setAttribute('width', 6); k.setAttribute('rx', 1);
        k.setAttribute('height', h.jumlah ? (4 + 12 * isiHari).toFixed(1) : 1.6);
        k.setAttribute('class', i === 6 ? 'helai kini' : 'helai'); k.style.setProperty('--i', i);
        svg.appendChild(k); kain.push(k);
        gantungkan(k, g, 0, 0.7 + 0.8 * isiHari, 1); // ikut berayun kena angin yang sama; kain panjang lebih berat
      });
    }
    function dariTitik(e) { var k = tali.getBoundingClientRect(); pilih(jepit(Math.floor((e.clientX - k.left) / k.width * 7), 0, 6)); }
    tali.addEventListener('pointermove', dariTitik); tali.addEventListener('pointerdown', dariTitik);
    tali.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && document.activeElement !== tali) pilih(-1); });
    tali.addEventListener('focus', function () { if (pilihan < 0) pilih(6); });
    tali.addEventListener('blur', function () { pilih(-1); });
    tali.addEventListener('keydown', function (e) { // panah kiri dan kanan berpindah hari
      var i = { ArrowLeft: pilihan - 1, ArrowDown: pilihan - 1, ArrowRight: pilihan + 1, ArrowUp: pilihan + 1, Home: 0, End: 6 }[e.key];
      if (i === undefined) return;
      e.preventDefault(); pilih(jepit(i, 0, 6));
    });
    document.addEventListener('pointerdown', function (e) { if (pilihan >= 0 && !tali.contains(e.target)) pilih(-1); }); // di layar sentuh: ketuk di luar untuk kembali ke total
    function muat() {
      fetch('/api/tamu', { method: sudah ? 'GET' : 'POST' })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function (d) {
          if (typeof d.total !== 'number' || !d.minggu || d.minggu.length !== 7) return;
          if (d.baru) try { localStorage.setItem('tamu', hariIni); } catch (e) {}
          data = d; gambar(); wadah.hidden = false; tulisTamu();
          new IntersectionObserver(function (x, o) { if (x[0].isIntersecting) { tali.classList.add('jemur'); o.disconnect(); } }).observe(wadah);
        }).catch(function () {});
    }
    // dihitung saat halamannya benar-benar dilihat, bukan saat dimuat di tab latar
    if (document.visibilityState === 'visible') muat();
    else document.addEventListener('visibilitychange', function lihat() { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', lihat); muat(); } });
  })();

  judul(); perbarui(); setInterval(perbarui, 15000);
})();
