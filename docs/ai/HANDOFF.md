# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-23 sore / afternoon · versi / version v0.2.1 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.2.1 dirilis: di layar lebar foto spanduk tampil jelas di kanan seperti spanduk Tableau, dan dialog unggah gambar
  tidak lagi membuat penyusun gagal ditampilkan. Server menjalankan v0.2.0 sampai Pemilik menjalankan `update.sh`.
  _v0.2.1 is out: banner photos show clearly on the right of wide screens, and the picture dialog no longer breaks the
  editor; the server runs v0.2.0 until the owner runs update.sh._
- Empat gambar spanduk (2400 x 900) dan teks footer Monthly SIPK Insight ada di `internal/spanduk-dashboard/`, di luar
  git. Semuanya sudah dicoba di aplikasi lokal pada 1536, 1920, 768, dan 375 px, terang, gelap, dan kontras tinggi.
  _Four banner pictures and the footer text sit in internal/spanduk-dashboard, outside git, tried locally at four widths
  and three themes._
- Keempat dashboard besar dan ke-18 dashboard kecil sudah tayang; galeri publik menampilkan 4 tayangan. Spanduk dan
  footer baru terlihat publik setelah versi barunya ditayangkan lagi.
  _The four big and 18 small dashboards are public, four of them in the gallery; banners and footer show once the new
  versions are published again._

## Sedang Dikerjakan / In Progress

- Pemilik: `update.sh`, lalu di setiap dashboard besar pasang spanduk dan footer, **Simpan**, dan tayangkan lagi.
  Setelah itu mengganti 18 kotak Tableau di halaman Informasi Pasar Kerja dengan kode dari `kode-embed.html`.
  _The owner updates, adds banners and footers, saves and publishes the four dashboards, then swaps the 18 boxes._

## Sudah Dicoba dan Gagal / Tried and Failed

- Foto pabrik tekstil dari luar negeri untuk Kebutuhan ditolak, dan foto teknisi CNC yang dibalik hanya menampilkan
  telinga dan belakang kepala di bagian yang terang. Penggantinya gedung Jakarta dengan Wisma 46.
  _A foreign factory photo was rejected and a mirrored technician photo showed only an ear; Jakarta towers replaced them._

## Langkah Berikutnya / Next Steps

1. Setelah Pemilik memasang, buka halaman publik keempat dashboard di laptop dan HP: spanduk, footer di paling bawah, dan
   tombol yang membuka daftar Infografis SIPK.
   _Once installed, check the four public pages on laptop and phone._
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
- Memori tabel sementara MariaDB 256 MB lewat `SET GLOBAL` belum dipastikan berlaku dan hilang bila MariaDB dinyalakan
  ulang; tulis di berkas pengaturannya saat situs sepi. Pastikan DBeaver tersambung lewat SSH Tunnel.
  _Confirm the temporary table memory and make it permanent; check that DBeaver uses an SSH tunnel._
- Sisa celah penyamaran untuk data orang tanpa Angka Tepat, batas 10 orang, pembulatan kelipatan 5, pembaruan bulanan data
  pencari kerja, dan pejabat yang menyetujui penayangan.
  _Remaining masking gaps, the group limit, rounding, the monthly update, and who approves publishing._

## Batas yang Diketahui / Known Limits

- Di HP, kartu angka setinggi versi laptop, dan peta panas Keahlian serta tabel lebar digeser ke samping di kartunya.
  _On phones key figure cards keep their laptop height; the skills heatmap and wide tables scroll sideways._
- Footer dipasang lewat penyusun di setiap dashboard; tombolnya setinggi 48 px di tengah baris teks yang lebih tinggi.
  _The footer is built per dashboard in the editor; its 48 px button sits centred beside the taller text box._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0005`); perubahan tabel berikutnya mulai `0006`.
  _The first script and released migrations; the next table change is 0006._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- Spanduk dan footer di server sungguhan, Safari, dan perangkat sungguhan; halaman Informasi Pasar Kerja dengan kotak
  barunya.
  _Banners and footer on the real server, Safari and real devices; the labour market page with its new boxes._
- Firewall di depan situs (Langkah 8 dan bagian 9 panduan server) dan naskah PP Nomor 33 Tahun 2026 di JDIH.
  _The firewall in front of the site and the text of that regulation._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
