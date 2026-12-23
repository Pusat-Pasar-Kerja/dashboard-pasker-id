# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-23 malam / evening · versi / version v0.3.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.3.0 dirilis 23 Desember 2026 atas izin Pemilik; tag `v0.3.0` dipasang setelah CI dan `Server` di GitHub lolos.
  Server masih v0.2.2 sampai Pemilik menjalankan `./update.sh v0.3.0`; database tidak berubah.
  _v0.3.0 was released with the owner's leave, tagged once CI and Server passed; the server stays on v0.2.2 until the
  owner runs update.sh; no database change._
- Menurut Pemilik, server sudah v0.2.2, folder pemasangan dihapus, dan spanduk serta footer sudah dipasang. Belum
  dipastikan lewat `bash ops/dashboard.sh status`.
  _The owner says the server runs v0.2.2 with banners and footers; not confirmed with the status command._
- Isi v0.3.0: 16 susunan warna baru (23 semuanya) dengan spanduknya, isi dashboard mengikuti susunan warnanya
  (`board/board-look.ts`), Warna Tombol, warna teks pekat, Warna Kartu dengan semua warna, Latar Halaman (Otomatis, 12
  warna lembut, kode warna, Tanpa Latar), baris sumber digabung dan bisa disembunyikan, Riwayat Versi bertuliskan
  namanya, dan gambar serta PDF unduhan mengikuti warnanya. `npm run check` dan `npm run test:integration` lolos;
  dilihat di browser pada 1536 x 776, 1920 x 1080, 768, dan 375 px, terang, gelap, dan kontras tinggi.
  _In v0.3.0: new colour sets, dashboard insides in their own colours, button, solid text and card colours, page
  grounds, merged and hideable sources, a named history button, downloads in the same colours. Both checks pass; seen in
  a browser at four sizes and three themes._
- Riwayat versi dan filter banyak pilihan sudah ada sejak dulu; cara memakainya sudah dijelaskan ke Pemilik.
  _Version history and multi-select filters already existed; the owner has been told how to use them._

## Sedang Dikerjakan / In Progress

- Tidak ada. Pemasangan v0.3.0 di server dijalankan Pemilik.
  _Nothing; the owner installs v0.3.0 on the server._

## Sudah Dicoba dan Gagal / Tried and Failed

- Label "Ikuti Susunan Warna" untuk Latar Halaman terpecah tiga baris di panel yang sempit; diganti "Otomatis" dengan
  keterangan di bawahnya.
  _The long ground label broke into three lines; it became "Otomatis" with a hint below._

## Langkah Berikutnya / Next Steps

1. Setelah pemasangan, buka keempat dashboard besar di laptop dan HP: warna tombol dan footer kini mengikuti susunan
   warnanya (menurut berkas pemasangannya: Kebutuhan Ungu, Persediaan Toska, IPK Hijau, Struktur Laut). Bila Pemilik ingin warna lain, pilih teks footer lalu **Warna Latar
   Teks**, dan tombolnya lewat **Warna Tombol**.
   _After installing, look at the four big dashboards; footer and button now follow each colour set, and either can take
   another colour._
2. Pastikan `bash ops/dashboard.sh status` menyebut backup `pre-deploy` hari itu.
   _Check that status names that day's pre-deploy backup._
3. Data karangan untuk uji lokal memakai ID lowongan hijau berupa angka; samakan bentuknya dengan ID di server.
   _Make the sample green vacancy IDs look like the real ones._

## Menunggu Pemilik / Waiting for the Owner

- Menjalankan `./update.sh v0.3.0` di server, lalu memeriksa keempat dashboard besar.
  _Run update.sh v0.3.0 on the server, then look at the four big dashboards._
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

- Kartu dashboard di tema gelap tetap biru tua seperti website, di atas latar yang mengikuti susunan warna, karena
  kontras grafiknya diuji pada warna kartu itu.
  _In the dark theme cards stay the site's navy over a ground in the colour set, as chart contrast is tested on it._
- Kelabu Elegan dan Arang memakai gradasi peta yang sama (dari kelabu batu).
  _Slate and Charcoal share the same map shades._
- Backup tidak memuat view. Bila database hilang, view dibuat lagi dengan skripnya di `internal/` sesudah tabel tim data
  dimuat ulang.
  _Backups hold no views; their scripts make them again._
- Di HP, kartu angka setinggi versi laptop, dan peta panas Keahlian serta tabel lebar digeser ke samping di kartunya.
  _On phones key figure cards keep their laptop height; the skills heatmap and wide tables scroll sideways._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0005`); perubahan tabel berikutnya mulai `0006`.
  _The first script and released migrations; the next table change is 0006._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- PDF unduhan dengan susunan warna baru belum dibuka. Halamannya digambar dengan fungsi yang sama dengan PNG
  (`paintPage`), dan PNG-nya sudah dilihat.
  _The PDF download in the new colours was not opened; its pages come from the same paintPage as the PNG, which was._
- Safari dan perangkat sungguhan.
  _Safari and real devices._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
