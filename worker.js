/* Penghitung kunjungan, jalan di Cloudflare Workers.
   Semua file di public/ dilayani langsung oleh Cloudflare. Worker ini hanya terpanggil untuk alamat yang bukan file, yaitu /api/tamu:
     POST /api/tamu  menambah satu kunjungan untuk hari ini, lalu membalas hitungannya
     GET  /api/tamu  membalas hitungannya saja
   Balasan: { total: 492, baru: true, minggu: [{ hari: '2026-12-24', jumlah: 0 }, ... tujuh hari, yang terakhir hari ini] }
   Yang disimpan di D1 hanya angka per hari. Tidak ada alamat IP, cookie, atau data pengunjung lain.
   Supaya satu orang tidak terhitung berkali-kali, halaman (public/main.js) hanya mengirim POST sekali sehari per perangkat. */

const BUAT = 'CREATE TABLE IF NOT EXISTS kunjungan (hari TEXT PRIMARY KEY, jumlah INTEGER NOT NULL) WITHOUT ROWID';
const NAIK = 'INSERT INTO kunjungan (hari, jumlah) VALUES (?1, 1) ON CONFLICT (hari) DO UPDATE SET jumlah = jumlah + 1';
const BACA = "SELECT hari, jumlah FROM kunjungan WHERE hari >= ?1 OR hari = 'total'"; // baris 'total' disimpan sendiri supaya tidak perlu menjumlah semua hari
const ROBOT = /bot[\/;)]|\+https?:|crawl|spider|headless|lighthouse|pagespeed|prerender/i; // perayap yang ikut menjalankan JavaScript

function hariCirebon(mundur) { // tanggal di Cirebon (WIB = UTC+7), sekian hari yang lalu
  return new Date(Date.now() + 7 * 36e5 - mundur * 864e5).toISOString().slice(0, 10);
}

async function hitung(db, tambah) {
  const minggu = [6, 5, 4, 3, 2, 1, 0].map(hariCirebon), baca = db.prepare(BACA).bind(minggu[0]);
  // batch dijalankan D1 sebagai satu transaksi, jadi dua kunjungan yang datang bersamaan tidak saling menimpa
  const hasil = await db.batch(tambah ? [db.prepare(NAIK).bind(minggu[6]), db.prepare(NAIK).bind('total'), baca] : [baca]);
  const jumlah = {};
  for (const b of hasil[hasil.length - 1].results) jumlah[b.hari] = b.jumlah;
  return { total: jumlah.total || 0, baru: tambah, minggu: minggu.map((hari) => ({ hari, jumlah: jumlah[hari] || 0 })) };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/tamu') return env.ASSETS.fetch(request); // alamat lain yang bukan file: 404 biasa
    if (request.method !== 'GET' && request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
    // dihitung hanya kalau dikirim oleh halaman situs ini sendiri, dan bukan oleh robot
    const ua = request.headers.get('User-Agent');
    const tambah = request.method === 'POST' && request.headers.get('Origin') === url.origin && !!ua && !ROBOT.test(ua);
    const tutup = { 'Cache-Control': 'no-store' };
    try {
      let data;
      try { data = await hitung(env.DB, tambah); } catch (e) {
        if (!/no such table/i.test(e.message)) throw e;
        await env.DB.prepare(BUAT).run(); // kunjungan pertama setelah deploy: tabelnya belum ada
        data = await hitung(env.DB, tambah);
      }
      return Response.json(data, { headers: tutup });
    } catch (e) {
      console.error(e); // terlihat di log Worker; halaman cukup menyembunyikan hitungannya
      return Response.json({ galat: true }, { status: 503, headers: tutup });
    }
  },
};
