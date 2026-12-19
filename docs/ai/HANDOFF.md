# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-19 · versi / version: belum ada kode / no code yet · repositori / repository: masih kosong / still empty._

## Posisi Terakhir / Where It Stands

- Rancangan database selesai: 33 tabel dan empat skrip, lolos 125 uji di MariaDB 10.4. Baca `docs/rancangan-database.md`;
  keputusan Pemilik ada di bagian 13.
  _The database design is finished: 33 tables and four scripts, 125 checks passed. Read docs/rancangan-database.md; the
  owner's decisions are in section 13._
- Database `dashboard` sudah dipasang Pemilik lewat DBeaver pada 19 Desember 2026. Hasil `02_periksa.sql`: empat baris
  `OK`, dan akun `dashboard_app` `BELUM DIBUAT`, sesuai rencana.
  _The owner installed the dashboard database through DBeaver. Script 2 reports four OK rows; the application account
  is not created yet, as planned._
- Daftar data untuk tim database ada di `internal/kebutuhan-data.md`. Folder `internal/` tidak ikut ke repositori.
  _The data request for the database team is in internal/kebutuhan-data.md; that folder stays out of the repository._

## Sedang Dikerjakan / In Progress

- Tidak ada. / _Nothing._

## Sudah Dicoba dan Gagal / Tried and Failed

- Menghitung grafik langsung dari database: 4 sampai lebih dari 30 detik per grafik pada 2,4 juta baris. Pakai cuplikan
  di memori server.
  _Computing charts straight from the database took 4 to over 30 seconds each on 2.4 million rows. Use the in-memory
  snapshot._
- Menyimpan data lowongan dan pencari kerja di database `dashboard`: dibatalkan, karena datanya disiapkan tim database.
  _Keeping vacancy and job-seeker data in dashboard was dropped; the database team prepares it._

## Langkah Berikutnya / Next Steps

1. Tanyakan ke Pemilik yang belum diputuskan: isi versi pertama dan tenggatnya, bahasa, cara masuk dan pemulihan akun,
   serta warna dan tampilan.
   _Ask the owner what is still open: the first version's scope and deadline, languages, sign-in and account recovery,
   colours and look._
2. Siapkan kerangka proyek dengan pola Testboard (bagian 11), alamat dasar `/dashboard`, port selain 8787, database uji
   di laptop, dan data tiruan.
   _Set up the project the Testboard way (section 11), with base path /dashboard, a port other than 8787, a local test
   database and made-up data._
3. Kerjakan berurutan: akun dan peran, sumber data dan cuplikan, worksheet, dashboard, tayang publik dan galeri, iframe,
   lalu tabel rinci, story, dan SQL Lab.
   _Build in order: accounts and roles, data sources and snapshots, worksheets, dashboards, publishing and gallery,
   iframe, then detail tables, stories and SQL Lab._

## Menunggu Pemilik / Waiting for the Owner

- Letak aplikasi: di server yang sama dengan databasenya atau tidak. Ini menentukan isi `03_akun_contoh.sql`.
  _Whether the app runs on the same server as its database; script 3 depends on it._
- Persetujuan batas tabel rinci pencari kerja (bagian 7 dan 13). / _Approval of the job-seeker detail limits._
- Penilaian dampak pelindungan data, sebelum data pencari kerja dimuat.
  _The data protection impact assessment, before any job-seeker data is loaded._

## Jangan Disentuh / Do Not Touch

- `01_tabel.sql`, karena sudah dipasang. Perubahan berikutnya lewat berkas migrasi bernomor.
  _01_tabel.sql is installed; later changes go through numbered migrations._
- Blueprint milik Pemilik. Perbedaannya sudah dicatat di bagian 10. / _The owner's blueprint; differences are in section 10._
- Data pencari kerja yang asli. Pakai data tiruan. / _Real job-seeker data; use made-up data._

## Belum Diperiksa / Not Checked

- Kecepatan di server dan isi data sumber yang asli. / _Speed on the server and the real source data._
- Naskah PP Nomor 33 Tahun 2026 belum dicocokkan dengan JDIH.
  _The text of PP 33/2026 has not been checked against the official JDIH copy._
