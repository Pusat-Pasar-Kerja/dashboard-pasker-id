# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-23 sore / afternoon · versi / version v0.2.2 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.2.2 dirilis: backup tidak lagi menyalin view, jadi akun aplikasi tidak butuh `SHOW VIEW`, dan view yang rusak tidak
  menghentikan backup maupun pembaruan. Rilis ini juga membawa isi v0.2.1: spanduk berfoto seperti Tableau dan perbaikan
  dialog unggah gambar.
  _v0.2.2 is out: backups skip views, so the app account needs no SHOW VIEW and a broken view stops nothing; it also
  carries v0.2.1's photo banners and the upload fix._
- Server masih v0.2.0. `./update.sh v0.2.1` berhenti di backup sebelum mengubah apa pun, karena skrip view untuk v0.2.0
  tidak memberi `SHOW VIEW` ke `dashboard_app@localhost`. Backup malam ikut gagal sampai hak itu diberikan.
  _The server still runs v0.2.0: the v0.2.1 update stopped at its backup, before changing anything, because the app
  account lacks SHOW VIEW on the new views; nightly backups fail too until it is given._
- Empat gambar spanduk dan teks footer ada di `internal/spanduk-dashboard/`, di luar git. Keempat dashboard besar dan
  ke-18 dashboard kecil sudah tayang; spanduk dan footer baru terlihat publik setelah versi barunya ditayangkan lagi.
  _Banners and footer text sit outside git; every dashboard is public, and banners and footer show once published again._

## Sedang Dikerjakan / In Progress

- Pemilik: jalankan `internal/22_hak_backup_view.sql` dengan akun root database (semua baris OK), lalu
  `./update.sh v0.2.2`. Pembaruan ini masih dicadangkan oleh kode v0.2.0, jadi hak itu tetap dibutuhkan sekali.
  Sesudahnya pasang spanduk dan footer di empat dashboard besar, **Simpan**, tayangkan lagi, lalu ganti 18 kotak Tableau
  dengan kode dari `kode-embed.html`.
  _The owner runs the SHOW VIEW script as database root, then update.sh v0.2.2, which the old code still backs up; then
  banners and footers, save, publish again, and swap the 18 boxes._

## Sudah Dicoba dan Gagal / Tried and Failed

- Mengenali view rusak lewat `table_comment` tidak bekerja di MariaDB 10.4, karena nilainya tetap 'VIEW'. Yang bekerja:
  view tanpa baris di `information_schema.columns`.
  _Spotting broken views by table_comment fails on 10.4; a view with no rows in information_schema.columns works._
- Foto pabrik dari luar negeri untuk spanduk Kebutuhan ditolak; penggantinya gedung Jakarta dengan Wisma 46.
  _A foreign factory photo was rejected for the Kebutuhan banner; Jakarta towers replaced it._

## Langkah Berikutnya / Next Steps

1. Setelah Pemilik memasang, pastikan `bash ops/dashboard.sh status` menyebut backup `pre-deploy` hari itu. Lalu buka
   halaman publik keempat dashboard di laptop dan HP: spanduk, footer di paling bawah, dan tombol Infografis SIPK.
   _Once installed, check that status names that day's pre-deploy backup, then the four public pages on laptop and phone._
2. Catat hasil pemeriksaan halaman Informasi Pasar Kerja: kotak utuh tanpa batang gulir, dua kotak sebaris sama tinggi.
   _Record the check of the labour market page._
3. Data karangan untuk uji lokal memakai ID lowongan hijau berupa angka; samakan bentuknya dengan ID di server.
   _Make the sample green vacancy IDs look like the real ones._

## Menunggu Pemilik / Waiting for the Owner

- Kabari tim data: sel Pengangguran di Excel Sakernas (7,28) sama dengan angka Februari 2025, dan 61.898 pencari kerja
  punya kelompok umur yang tidak cocok dengan umurnya.
  _Tell the data team about the stale unemployment cell and the age groups that do not match ages._
- Keputusan sesi 22 Desember malam di `DECISIONS.md` ("Dipilih atas Permintaan Pemilik") masih sementara.
  _The evening's decisions are provisional until the owner responds._
- Memori tabel sementara MariaDB 256 MB lewat `SET GLOBAL` hilang bila MariaDB dinyalakan ulang; tulis di berkas
  pengaturannya saat situs sepi. Pastikan DBeaver tersambung lewat SSH Tunnel.
  _Make the temporary table memory permanent; check that DBeaver uses an SSH tunnel._
- Sisa celah penyamaran untuk data orang tanpa Angka Tepat, batas 10 orang, pembulatan kelipatan 5, pembaruan bulanan data
  pencari kerja, dan pejabat yang menyetujui penayangan.
  _Remaining masking gaps, the group limit, rounding, the monthly update, and who approves publishing._

## Batas yang Diketahui / Known Limits

- Backup tidak memuat view. Bila database hilang, view dibuat lagi dengan skripnya di `internal/` sesudah tabel tim data
  dimuat ulang.
  _Backups hold no views; after a loss, their scripts make them again once the data team's tables are reloaded._
- Di HP, kartu angka setinggi versi laptop, dan peta panas Keahlian serta tabel lebar digeser ke samping di kartunya.
  _On phones key figure cards keep their laptop height; the skills heatmap and wide tables scroll sideways._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0005`); perubahan tabel berikutnya mulai `0006`.
  _The first script and released migrations; the next table change is 0006._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- Backup v0.2.2 di server sungguhan; yang sudah: MariaDB 10.4 lokal dan alur kerja `Server` di GitHub.
  _v0.2.2 backups on the real server; tried on a local MariaDB 10.4 and in the Server workflow._
- Spanduk dan footer di server, Safari, dan perangkat sungguhan; halaman Informasi Pasar Kerja dengan kotak barunya.
  _Banners and footer on the server, Safari and real devices; the labour market page with its new boxes._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
