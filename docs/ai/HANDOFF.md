# Serah Terima / Handoff

_Diperbarui / Updated: 2026-12-20 · v0.1.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- Database `dashboard` sudah terpasang di server (33 tabel). Aplikasinya selesai, lolos tes, dan dirilis sebagai v0.1.0 di
  GitHub, tetapi belum dipasang di server dan belum memakai data asli.
  _The database is installed; the application is finished, tested and released on GitHub, but not installed on the server
  and without real data._
- Pemasangan, cadangan, pemulihan, pembaruan, dan kembali ke versi lama lolos di Linux kosong lewat alur kerja `Server`.
  _Installing, backing up, restoring, updating and going back all pass on an empty Linux machine._

## Mencoba di Komputer / Trying It Locally

`npm install`, `npm run db:init`, `npm run db:seed`, lalu `npm run dev`. Buka `http://127.0.0.1:5183/dashboard/`. Akun
contohnya ada di `.local-db/akun-contoh.txt`, yang tidak ikut ke git.
_The four commands above, then the address; the sample accounts are in a file that git ignores._

## Langkah Berikutnya / Next Steps

1. **Pemilik mencoba aplikasinya** dengan data contoh dan menanggapi keputusan di `DECISIONS.md`.
   _The owner tries it with sample data and responds to the decisions._
2. **Pasang di server** mengikuti `docs/deploy/vps-deploy.md`, setelah letak aplikasinya pasti.
   _Install it, once it is certain where the application will run._
3. **Hubungkan data pertama**, dimulai dari lowongan, karena bukan data tentang orang. Data pencari kerja menunggu penilaian
   dampak pelindungan data.
   _Connect vacancies first; data about job seekers waits for a data protection impact assessment._
4. **Susun ulang tiga dashboard Tableau** dengan data asli, lalu bandingkan angkanya sebelum menggantinya di situs.
   _Rebuild the three Tableau dashboards with real data and compare the figures before replacing them._

## Menunggu Pemilik / Waiting for the Owner

- Letak aplikasi: di server yang sama dengan database, atau terpisah.
  _Whether the application runs on the same server as the database._
- Susunan kolom data sumber. Skrip pembacanya sudah diberikan; isi barisnya tidak diperlukan.
  _The column structure of the source data; the script was handed over, no rows are needed._
- Batas 10 orang per kelompok, pembulatan ke kelipatan 5 di halaman publik, pembaruan bulanan untuk data pencari kerja, dan
  pejabat yang menyetujui penayangan.
  _The limit of ten people per group, rounding to fives on public pages, the monthly update and who approves publishing._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` sudah dipakai di server. Perubahan tabel lewat migrasi.
  _This script is in use; table changes are migrations._
- Dokumen rancangan awal milik Pemilik dan folder `internal/` ada di komputer Pemilik saja, di luar git.
  _The owner's first blueprint and internal/ stay on the owner's computer, outside git._

## Belum Diperiksa / Not Checked

- Kecepatan di server dan dengan data asli.
  _Speed on the server and with real data._
- Firewall di depan situs: apakah alamat pengunjung diteruskan (Langkah 8 panduan server), dan apakah isi permintaan seperti
  rumus dan SQL ditahan (bagian 9).
  _Whether the firewall passes the visitor's address on (step 8 of the server guide) and whether it blocks formulas and SQL
  in requests (section 9)._
- Naskah PP Nomor 33 Tahun 2026 belum dicocokkan dengan JDIH.
  _The text of that regulation has not been compared with the official source._
