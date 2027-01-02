# DashBoard oleh Pasker ID

Alat untuk menyusun dashboard Pusat Pasar Kerja, Kementerian Ketenagakerjaan. Penyunting menyiapkan data dan menyusun
grafik tanpa menulis kode, lalu Admin menentukan mana yang tampil ke publik. Tampilannya berbahasa Indonesia dan Inggris.

_A tool for building labour market dashboards at Pusat Pasar Kerja, Indonesia's Ministry of Manpower. Editors prepare data
and compose charts without code; administrators decide what the public sees. The interface is in Indonesian and English._

## Yang Bisa Dilakukan

| Bagian            | Isinya                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Galeri publik     | Semua dashboard yang tayang, dengan pencarian, tautan pendek, dan kode QR. Tidak perlu akun                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Dashboard         | Beberapa halaman, filter, klik satu grafik untuk memfilter yang lain, peta Indonesia 38 provinsi atau 514 kabupaten/kota, tabel baris rinci, Lihat Semua untuk daftar lengkap, teks dengan angka yang ikut filter, keterangan kolom di tanda (i), pilihan Dihitung per (Tanggal Data atau Hari Ini), putar menurut waktu, layar penuh, tampilan HP yang rapi, serta unduhan PNG, PDF, slide PowerPoint, Excel, dan CSV, sesuai filter atau aslinya. Spanduk berwarna dengan logo Kemnaker dan Pasker ID, 23 susunan warna yang ikut mewarnai isi dashboard, dan kartu berwarna lembut |
| Kode Embed        | Lebarnya mengikuti tempatnya dan tingginya mengikuti isinya, atau isinya diperkecil sampai muat di bingkai (Muat Semua). Tinggi Minimum dan Tinggi Maksimum dari aplikasi berlaku juga pada kode yang sudah terpasang, dan ada daftar website yang boleh memasang                                                                                                                                                                                                                                                                                                                     |
| Penyusun          | Grafik, dashboard, dan cerita data dengan warna bebas, riwayat versi, tombol Urungkan dan Ulangi, serta unduh, impor, dan perbarui dari berkas antarruang kerja                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Data              | Dari berkas Excel dan CSV, atau dari database MySQL dan MariaDB dengan jadwal pembaruan, lengkap dengan Rapikan Otomatis, Gabungkan Nilai, dan kolom hitungan dengan contoh rumus. Filter dari rumus bisa disusun langsung di dashboard, mulai dari templat                                                                                                                                                                                                                                                                                                                           |
| Penayangan        | Penyunting mengajukan satu versi, lalu Admin menyetujui, mengembalikan, atau mematikannya kapan saja                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Pengelolaan       | Admin mengatur pengguna dan ruang kerja, melihat riwayat aktivitas, dan memantau versi, backup, ruang disk, database, serta pembaruan data di Kesehatan Sistem                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Perlindungan data | Kolom pribadi tidak disimpan, kelompok kecil disamarkan kecuali Admin menyalakan Angka Tepat untuk data itu, baris rinci dibuka dengan dua tingkat izin, dan unduhannya lewat pengajuan yang disetujui Admin. Setiap pengguna boleh memasang verifikasi dua langkah.                                                                                                                                                                                                                                                                                                                  |
| Aksesibilitas     | Ukuran teks, tema gelap, kontras tinggi, pembacaan halaman, dan tabel untuk setiap grafik                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Panduan           | Langkah demi langkah dengan gambar untuk pembaca, penyunting, admin, dan pengelola website. Setelah masuk, tim data mendapat paket berkas untuk menyusun dashboard yang siap diimpor, templat awal, perbandingan dengan Tableau, dan daftar periksa sebelum tayang                                                                                                                                                                                                                                                                                                                    |

## Susunan

```text
apps/web          Tampilan: React, Vite, Tailwind, Apache ECharts
apps/api          API: Hono di Node.js, mysql2, dan mesin hitung grafik
packages/shared   Skema dan aturan yang dipakai keduanya
database/         Skrip pemasangan database, dan migrasi untuk perubahan sesudahnya
ops/              Skrip pemasangan, pembaruan, dan cadangan di server
scripts/          Alat untuk pengembang
```

Di server, Apache menyajikan hasil build dan meneruskan `/dashboard/api/` ke API di `127.0.0.1:8790`. Grafik dihitung dari
salinan data di server, bukan dari database sumber setiap kali halaman dibuka. Baris rinci dari tabel sumber yang besar
dibaca langsung per halaman.

## Mencoba di Komputer

Yang dibutuhkan: Node.js 22.12 atau lebih baru (disarankan 24), Git, dan MariaDB 10.4. Di Windows cukup memasang XAMPP;
di sistem lain, isi `MARIADB_BIN` dengan folder program MariaDB.

```bash
npm install
npm run db:init
npm run db:seed
npm run dev
```

Buka <http://127.0.0.1:5183/dashboard/>. Databasenya berjalan sendiri di port 3316 dan tidak menyentuh database lain. Isinya
data karangan, bukan angka resmi. Akun untuk mencoba ditulis ke `.local-db/akun-contoh.txt`, yang tidak ikut ke Git.

| Perintah                                   | Fungsi                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `npm run dev`                              | Menyalakan database, API, dan tampilan web                                 |
| `npm run db:start`, `db:stop`, `db:status` | Mengatur database di komputer                                              |
| `npm run db:seed`                          | Mengisi ulang data contoh                                                  |
| `npm run db:source`                        | Membuat database sumber karangan untuk mencoba Koneksi Data dan SQL Lab    |
| `npm run guide:pictures`                   | Membuat ulang gambar Panduan dari data contoh, saat `npm run dev` berjalan |
| `npm run db:migrate`                       | Menjalankan migrasi                                                        |
| `npm run check`                            | Format, lint, tipe, tes, dan build                                         |
| `npm run test:integration`                 | Tes API dengan database di port 3316                                       |
| `npm run version:set -- 0.2.0`             | Mengganti nomor versi di semua paket                                       |

Jangan menghubungkan komputer pengembang ke database di server.

## Memasang Dashboard di Website Lain

Kodenya bisa disalin dari tombol **Bagikan**:

```html
<iframe
  data-dashboard-pasker
  data-min="320"
  data-maks="20000"
  src="https://DOMAIN/dashboard/embed/nama-dashboard"
  title="Judul Dashboard"
  loading="lazy"
  allow="fullscreen; clipboard-write"
  style="width:100%;height:640px;border:0"
></iframe>
<script src="https://DOMAIN/dashboard/embed.js" async></script>
```

- Alamat website pemasangnya harus ada di daftar yang diizinkan Admin.
- `data-min` dan `data-maks` membatasi tingginya dalam piksel.
- `?bahasa=id|en` dan `?tema=terang|gelap|otomatis` menetapkan bahasa dan tema.
- Tanpa skrip di baris terakhir, tingginya tetap seperti yang tertulis di kodenya.
- Pilihan **Muat Semua** di **Tayangan Publik**, **Atur**, tab **Kode Embed** memperkecil seluruh isi sampai muat di
  bingkai. Pilihan itu tersimpan di server, jadi kode yang sudah terpasang ikut berubah tanpa disalin ulang.

## Memasang di Server

Langkahnya ada di [panduan server](docs/deploy/vps-deploy.md). Pembaruan sesudahnya cukup `./update.sh`.

## Pemeriksaan Otomatis

| Alur kerja | Yang diperiksa                                                                                                                  | Kapan                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `CI`       | Format, lint, tipe, tes, dan build                                                                                              | Setiap push dan pull request                                     |
| `Server`   | API dengan MariaDB 10.4, lalu pemasangan di Linux kosong: akun admin, cadangan, pemulihan, pembaruan, dan kembali ke versi lama | Saat berkas server, database, atau API berubah, dan setiap rilis |

## Mengubah Kode

- Perubahan tabel selalu lewat berkas baru di `database/migrations/` dengan nama `0001_nama_perubahan.sql`. Migrasi yang
  sudah dirilis tidak diubah lagi.
- Teks tampilan ditulis di `apps/web/src/i18n/locales`, dalam bahasa Indonesia dan Inggris.
- Setiap perubahan disertai tes dengan data karangan. `npm run check` harus lolos.
- Setiap rilis diberi tag `vX.Y.Z`, dan perubahannya dicatat di [CHANGELOG](CHANGELOG.md).

## Dokumen Lain

- [Panduan Admin](docs/PANDUAN-ADMIN.md)
- [Panduan Server](docs/deploy/vps-deploy.md)
- [Rancangan Database](docs/rancangan-database.md)
