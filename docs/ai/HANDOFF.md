# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-28 · versi / version v0.4.3 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.4.3 dirilis 28 Desember 2026 atas izin Pemilik ("Perbaiki di Aplikasi (Disarankan)"). Pertama, saringan tabel
  baris rinci yang membaca view sumber langsung tidak lagi gagal dengan "Illegal mix of collations". Kedua, kode embed
  Mengikuti Isi di website yang sama mengatur tingginya sendiri walau baris skripnya dibuang editor halaman; halaman
  Informasi Pasar Kerja ternyata memasang iFrame tanpa baris itu. Database tidak berubah.
  _v0.4.3 is out with the owner's leave: live detail-row filters no longer fail on views with another collation, and a
  same-site auto-height embed sizes itself without the script line, which the labour-market page had lost._
- Server belum dilaporkan memasang v0.4.0 sampai v0.4.2; dari versi mana pun Pemilik cukup menjalankan
  `update.sh v0.4.3`. Selama migrasi `0006` belum terpasang, skripnya meminta `YA` lalu akun admin MariaDB.
  _From any version the owner runs update.sh v0.4.3, which asks for YA and the MariaDB admin while 0006 is missing._
- Untuk v0.4.3, `npm run check` dan `npm run test:integration` lolos. Galatnya ditiru di MariaDB 10.4.32 lokal dengan
  pesan yang sama persis. Tinggi iFrame tanpa baris skrip diukur di Chromium: 603 px pada lebar 900, 942 px pada 343,
  dan tanpa gulir di dalamnya.
  _Both checks pass; the error was reproduced word for word locally, and the frame height was measured in Chromium._

## Sedang Dikerjakan / In Progress

- v0.5.0, sesuai keputusan Pemilik 28 Desember 2026 di `DECISIONS.md`: batas baris publik per tabel (10, 20, 50, 100,
  atau 10.000; bawaan 20) dengan jumlah seluruhnya dan ajakan Masuk di bawah tabel; Kolom Khusus Publik; Urutan Bawaan;
  Cari di Tabel untuk Publik; Tautan ke Iklan Asli; dan pilihan Bisa Di-scroll atau Muat Semua untuk kode embed. Belum
  ada kodenya; disarankan dikerjakan di sesi baru.
  _v0.5.0 per the owner's decisions of 28 December 2026; no code yet, best started in a new session._

## Langkah Berikutnya / Next Steps

1. Sesudah pembaruan, buka **Kesehatan Sistem** dan pastikan kelima barisnya OK. Bila backup bertanda PERLU, jalankan
   `bash ops/dashboard.sh backup`. Lalu buka halaman Informasi Pasar Kerja: kartu "Top 10 Lowongan Kerja Berdasarkan
   Provinsi" harus setinggi isinya, dan tabel Daftar Lowongan harus bisa disaring Status Lowongan = Aktif.
   _After the update, check System Health, the embedded card's height and the vacancy table's active filter._
2. Bangun v0.5.0 (lihat Sedang Dikerjakan). Batas baris dan kolom publik harus dijaga API, bukan hanya layar. Urutan
   Bawaan pada view besar bisa lambat karena `ORDER BY` kolom tanpa indeks; ukur dulu.
   _Build v0.5.0; the API must enforce the row limit and public columns; measure ordering on large views first._
3. Verifikasi dua langkah tidak wajib. Yang memasangnya menyimpan 10 kode cadangannya di tempat aman.
   _Two-step verification is optional; whoever sets it up keeps the ten backup codes safe._
4. Jalankan skrip DBeaver dari chat rilis v0.4.0 untuk memeriksa nama kabupaten/kota di data server terhadap daftar BIG
   sebelum membuat peta kabupaten/kota dari data itu.
   _Run the DBeaver script from the v0.4.0 release chat to check the server's regency names against BIG's list._
5. Bila Pemilik ingin tombol atau teks pekat kembali ke biru lama (`#17569A`), pilih "Biru Tua", bukan "Biru".
   _The old blue is the Biru Tua swatch._

## Menunggu Pemilik / Waiting for the Owner

- Memperbarui server ke v0.4.3.
  _Update the server to v0.4.3._
- Setelah melihat iFrame yang kini setinggi isinya: tetap begitu, atau diganti Muat Semua (diperkecil) setelah v0.5.0.
  _After seeing the frame at its content's height: keep it, or switch to the shrinking choice once v0.5.0 is out._
- Jawaban atas pertanyaan terbuka v0.4.0 di `DECISIONS.md`: batas ukuran database, versi tampilan dan API yang berbeda,
  kata "ATTENTION", nama aplikasi autentikator, logo di setiap slide, peringkat panjang di slide, kalimat "ada di berkas
  Excel", perkiraan waktu di catatan pembicara, nama "Peta Wilayah", dan tautan BIG. Juga dua pilihan kecil v0.4.1 dan
  satu pilihan v0.4.2: peta menunggu sesaat lalu bergerak penuh, bukan melompat.
  _Answers to the open v0.4.0 questions, the two small v0.4.1 choices and the v0.4.2 one in DECISIONS.md._
- Kabari tim data: sel Pengangguran di Excel Sakernas (7,28) sama dengan angka Februari 2025, dan 61.898 pencari kerja
  punya kelompok umur yang tidak cocok dengan umurnya.
  _Tell the data team about the stale unemployment cell and the age groups that do not match ages._
- Keputusan sesi 22 Desember malam di `DECISIONS.md` ("Dipilih atas Permintaan Pemilik") masih sementara.
  _The evening's decisions of 22 December are provisional until the owner responds._
- Memori tabel sementara MariaDB 256 MB lewat `SET GLOBAL` hilang bila MariaDB dinyalakan ulang; tulis di berkas
  pengaturannya saat situs sepi. Pastikan DBeaver tersambung lewat SSH Tunnel.
  _Make the temporary table memory permanent; check that DBeaver uses an SSH tunnel._
- Sisa celah penyamaran untuk data orang tanpa Angka Tepat, batas 10 orang, pembulatan kelipatan 5, pembaruan bulanan data
  pencari kerja, dan pejabat yang menyetujui penayangan.
  _Remaining masking gaps, the group limit, rounding, the monthly update, and who approves publishing._

## Batas yang Diketahui / Known Limits

- Angka di grafik slide ditulis sebagai teks, jadi tidak ikut berubah bila datanya diubah lewat **Edit Data** di
  PowerPoint. Angka di sumbu yang berkoma, persen, atau negatif memakai tanda pemisah pengaturan Windows komputer yang
  membuka slidenya.
  _Slide labels are text and do not follow data edited in PowerPoint; axis figures with decimals, percents or negatives
  use the separators of the Windows that opens the deck._
- Peta kabupaten/kota kini butuh sekitar 0,1 detik untuk setiap perbesaran di laptop uji. Sisanya waktu browser untuk
  menggambar ulang peta, karena peta digambar sebagai SVG. Gambar peta di slide bisa lebih besar.
  _The regency map now takes about 0.1 s per zoom step on the test laptop, mostly the browser repainting the SVG; map
  pictures on slides could be larger._
- Saat peta kabupaten/kota diperbesar, peta diam sesaat (0,1 sampai 0,35 detik di laptop uji) sebelum bergeser, karena
  browser harus menggambar bagian peta yang baru terlihat. Memperkecil dan kembali ke seluruh Indonesia langsung
  bergeser; peta provinsi tidak tertahan.
  _Zooming in on the regency map holds 0.1 to 0.35 s before the glide while the browser draws what comes into view;
  zooming out and going home glide at once, and the province map does not hold._
- Kartu dashboard di tema gelap tetap biru tua seperti website, di atas latar yang mengikuti susunan warna, karena
  kontras grafiknya diuji pada warna kartu itu.
  _In the dark theme cards stay the site's navy, as chart contrast is tested on it._
- Kelabu Elegan dan Arang memakai gradasi peta yang sama (dari kelabu batu).
  _Slate and Charcoal share the same map shades._
- Teks yang butuh lebih banyak baris memanjang sendiri, dan isi di sebelahnya ikut memanjang hanya bila letak dan
  tingginya sama persis. **Samakan Tinggi** menyamakannya dengan satu klik.
  _A text that needs more rows grows alone; Match Heights evens out its row in one click._
- Backup tidak memuat view. Bila database hilang, view dibuat lagi dengan skripnya di `internal/` sesudah tabel tim data
  dimuat ulang.
  _Backups hold no views; their scripts make them again._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0006`); perubahan tabel berikutnya mulai `0007`.
  _The first script and released migrations; the next table change is 0007._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- Safari: WebKit tidak terpasang di komputer pengembang, dan memasangnya butuh unduhan yang belum diizinkan. Perangkat
  sungguhan juga belum.
  _Safari, because WebKit is not installed and installing it needs a download not yet allowed; real devices neither._
- Gerak halus peta di Firefox dan di HP sungguhan; gerakannya baru diukur di Chromium.
  _The map's glide in Firefox and on real phones; it was only measured in Chromium._
- Menggeser peta dengan satu jari di HP sungguhan. Di komputer pengembang baru dicoba dengan sentuhan tiruan di ukuran
  HP: halaman tetap bisa digulir sebelum peta diperbesar, dan peta ikut bergeser sesudahnya.
  _A one-finger drag on a real phone; it was only tried with simulated touch at phone size._
- Slide di Google Slides dan Keynote; slide hanya dibuka di PowerPoint untuk Windows.
  _Slides in Google Slides and Keynote; they were only opened in PowerPoint for Windows._
- Nama kabupaten/kota di data server; skrip DBeaver-nya ada di Langkah Berikutnya nomor 3.
  _The regency names in the server's data; see step 3._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
