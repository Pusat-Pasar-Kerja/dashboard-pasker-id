# Serah Terima / Handoff

Terakhir diperbarui 19 Desember 2026.
_Last updated 19 December 2026._

## Posisi / Where Things Stand

Database `dashboard` sudah terpasang (33 tabel). API dan tampilan web sudah ditulis, lolos tes, dan ada di
`main`, tetapi belum dirilis (belum ada tag) dan belum dipasang di server.
_The database is installed. The API and the web app are written, pass their tests and are on main, but there is no
release tag yet and nothing is installed on the server._

- Lolos: 298 tes web, 51 tes API dengan database, pemeriksaan tipe, lint, dan build.
  _Passing: 298 web tests, 51 API tests with a database, types, lint and build._
- Sudah dilihat di browser: galeri, empat dashboard publik, dan satu cerita data.
  _Seen in a browser: the gallery, four public dashboards and one story._

## Mencoba di Komputer / Trying It Locally

1. `npm install`, lalu `npm run db:init` dan `npm run db:seed` (data contoh, bukan angka resmi).
   _Install, create the test database, fill it with sample data._
2. `npm run dev`, lalu buka `http://127.0.0.1:5183/dashboard/`.
   _Start both servers and open the address._
3. Akun contoh dan sandinya ditulis skrip ke `.local-db/akun-contoh.txt`, yang tidak ikut masuk git.
   _The seed script writes the sample accounts to a file that git ignores._

## Langkah Berikutnya / Next Steps

1. **Betulkan tampilan yang sudah ketahuan** / _Fix what was already found_
   - Grafik garis dengan data enam bulanan hanya menampilkan titik: isi periode kosong menurut jarak tetap
     datanya (`charts/shape.ts`).
     _Lines over half-yearly data show dots only: fill gaps by the regular step of the data._
   - Peta kotak (treemap): kata terpotong di tengah dan nama kelompoknya tidak tampil (`charts/option.ts`).
     _Treemap: words break in the middle and the groups have no names._
   - Peta provinsi: singkatan tujuh huruf melebihi kotaknya (`charts/TileMap.tsx`).
     _Province map: seven-letter short names are wider than their tile._
   - Grafik batang dengan sepuluh kategori terpotong di kanan karena lebar minimum kolom 46 px (`innerSize`).
     _Ten columns are cut off on the right because of the 46 px minimum._
   - Angka di ujung beberapa garis saling menimpa; desimal sumbu persen tidak seragam (5%, 4,0%).
     _End labels of several lines collide; percent axes mix decimals._
   - Baris sumber tertulis dua kali di halaman publik, dan cerita data belum menampilkan sumbernya.
     _The source line repeats itself on public pages; stories do not show their source yet._
   - Kartu saringan contoh setinggi tiga baris (cukup dua) dan satu grafik contoh memakai dua sumbu
     (`apps/api/scripts/demo/`).
     _Sample filter cards are one row too tall; one sample chart uses two axes._
   - Tautan kaki halaman dan bilah alat di HP masih di bawah 44 px.
     _Footer links and the toolbar are below 44 px on phones._
2. **Lihat halaman yang belum pernah dibuka** / _Look at the pages nobody has opened yet:_ tiga penyusun, tampilan
   internal, dialog penayangan, admin, data, SQL Lab, panduan, login, profil, iframe di situs lain, unduhan
   PNG/PDF/Excel/CSV, tema gelap, ukuran 768 px.
   _the three editors, the internal viewer, the publishing dialog, admin, data, SQL Lab, guide, sign-in, profile, an
   iframe on another site, downloads, dark theme, 768 px._
3. **Baca ulang kode yang belum ditinjau** / _Review the unreviewed code:_ halaman admin, akun, data, data contoh,
   `ops/dashboard.sh`, dan `docs/deploy/vps-deploy.md`. Tesnya lolos, tetapi skrip pemasangannya belum pernah dijalankan.
   _admin, account and data pages, sample data, the server script and the deploy guide; the script has never run._
4. **Lengkapi dokumen** / _Complete the documents:_ `AGENTS.md`, `CHANGELOG.md`, `docs/PANDUAN-ADMIN.md`, README, serta status
   dan contoh iframe di `docs/rancangan-database.md` (alamatnya `/dashboard/embed/<slug>`).
5. **Rilis** `v0.1.0`, lalu pasang di server mengikuti `docs/deploy/vps-deploy.md`.
   _Release and install._

## Menunggu Pemilik / Waiting for the Owner

- Persetujuan batas samaran sepuluh orang, jadwal pembaruan bulanan, dan pejabat yang menyetujui penayangan.
  _Approval of the ten-person masking limit, the monthly update and who approves publishing._
- Susunan kolom data sumber (hasil skrip pembaca struktur, tanpa isi barisnya).
  _The column structure of the source data, without any rows._
- Apakah aplikasi berjalan di server yang sama dengan database.
  _Whether the app runs on the same server as the database._
