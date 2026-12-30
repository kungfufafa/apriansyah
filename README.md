# Apriansyah Rizqi Setiawan

Website profil dan portofolio dalam bahasa Indonesia dan Inggris. Jemuran batik Mega Mendung di halaman utama merespons sentuhan, tarikan, dan cuaca di Cirebon.

## Menjalankan situs di komputer

Dengan Node.js dan npm terpasang, jalankan perintah berikut dari direktori proyek.

```sh
npx wrangler@4.177.0 dev
```

Buka [localhost:8787](http://localhost:8787) atau alamat yang ditampilkan Wrangler. Penghitung kunjungan memakai database D1 lokal di `.wrangler/`, sehingga uji coba tidak mengubah jumlah kunjungan di situs publik.

## Menayangkan situs

Situs tayang di [apriansyah.rizqis.com](https://apriansyah.rizqis.com) lewat Cloudflare Workers. Setelah mengubah isi situs, jalankan perintah berikut untuk memperbaruinya.

```sh
npx wrangler@4.177.0 deploy
```

Jika Wrangler meminta login, jalankan `npx wrangler@4.177.0 login` lebih dulu.

## Struktur proyek

- [public/](public/) berisi HTML, CSS, JavaScript, foto, dan gambar portofolio. Situs ini tidak memerlukan proses build.
- [worker.js](worker.js) menangani `GET /api/tamu` untuk membaca statistik dan `POST /api/tamu` untuk mencatat kunjungan. Data harian mengikuti waktu Cirebon (WIB).
- [wrangler.jsonc](wrangler.jsonc) mengatur Cloudflare Workers, aset statis, dan koneksi D1.
