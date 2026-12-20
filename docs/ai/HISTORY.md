# Riwayat / History

Apa yang diminta, apa yang berubah, dan apa yang disetujui, dari yang paling lama. Rinciannya ada di `CHANGELOG.md`.
_What was asked, what changed and what was approved, oldest first; details are in CHANGELOG.md._

## Persiapan / Preparation - 2026-12-19

- **Permintaan / Request:** alat seperti BI untuk Pusat Pasar Kerja bernama Dashboard Pasker ID, dengan tema, kode, dan
  hosting seperti Testboard; dimulai dari rancangan databasenya. Fiturnya paling sedikit sama dengan dashboard di Tableau
  Public, dan iframe-nya menyesuaikan wadah.
  _A BI-like tool in the look, code and hosting of Testboard, starting with the database; at least the features of the
  present Tableau dashboards, with iframes that fit their container._
- **Perubahan / Change:** rancangan 33 tabel dan empat skrip SQL di `database/`.
  _A design of 33 tables and four SQL scripts._
- **Persetujuan / Approval:** Pemilik memutuskan hal di bagian pertama `DECISIONS.md`, lalu memasang databasenya; hasil
  pemeriksaannya sesuai.
  _The owner decided what the first part of DECISIONS.md lists and installed the database; its check passed._

## v0.1.0 - 2026-12-20

- **Permintaan / Request:** membangun aplikasinya dan menaruhnya di repo, dengan keputusan diambil sendiri lalu dilaporkan
  beserta alasannya.
  _Build the application, put it in the repo, take the decisions and report the reasons._
- **Perubahan / Change:** API, tampilan web, data contoh, skrip server, dan dokumen. Pemasangannya diuji di Linux kosong
  lewat GitHub.
  _API, web app, sample data, server script and documents; the installation is tried on an empty Linux machine on GitHub._
- **Peninjauan / Review:** sebelum dirilis, perlindungan data orang, izin, masuk akun, dan beban server ditinjau ulang.
  Dua puluh celah ditutup, dan hampir semuanya dijaga tes. Alasannya ada di `DECISIONS.md`.
  _Before the release, the protection of people, permissions, sign-in and server load were reviewed; twenty gaps were
  closed, nearly all of them guarded by tests._
- **Persetujuan / Approval:** belum dilihat Pemilik. Keputusannya menunggu tanggapan.
  _Not seen by the owner yet; the decisions wait for a response._
- **Catatan / Notes:** belum dipasang di server dan belum memakai data asli.
  _Not installed on the server, and no real data yet._

## v0.1.1 - 2026-12-20

- **Permintaan / Request:** cukup satu database `dashboard` untuk semuanya, termasuk data sumbernya.
  _One dashboard database for everything, the source data included._
- **Perubahan / Change:** koneksi ke database aplikasi sendiri diterima bila akunnya hanya melihat tabel berawalan
  `sumber_`. Alur kerja `Server` ikut menguji backup dan pemulihan yang memuat view.
  _A connection to the own database is accepted when its account only sees sumber_ tables; the Server workflow also backs
  up and restores a view._
- **Persetujuan / Approval:** Pemilik, 20 Desember 2026.
  _The owner, 20 December 2026._
