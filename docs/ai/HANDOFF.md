# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-23 malam / evening · versi / version v0.4.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.4.0 dirilis 23 Desember 2026 atas izin Pemilik ("Ya, Langsung Rilis"). Server menjalankan versi lama sampai
  Pemilik menjalankan `update.sh v0.4.0`. Migrasi `0006` membuat skripnya meminta `YA` lalu akun admin MariaDB.
  _v0.4.0 is out with the owner's leave; the server runs the older version until the owner runs update.sh v0.4.0, which
  asks for YA and the MariaDB admin because of migration 0006._
- Isi v0.4.0: Slide PowerPoint, Sisipkan Angka di teks, tampilan HP yang rapi, peta 514 kabupaten/kota (BIG, Juni 2026),
  Verifikasi Dua Langkah (wajib untuk Admin), Kesehatan Sistem, dan Samakan Tinggi. Pilihan kecil yang diambil tanpa
  bertanya ada di `DECISIONS.md`, bagian "Dipilih Sementara untuk v0.4.0".
  _In v0.4.0: slides, figures in text, phone view, regency map, two-step verification, system health and Match Heights;
  the small choices made without asking are recorded as provisional._
- `npm run check` dan `npm run test:integration` lolos. Slide dibuka di PowerPoint dan setiap slidenya dilihat sebagai
  gambar; PDF dengan susunan warna hijau dibuka per halaman.
  _Both checks pass; slides were opened in PowerPoint and viewed slide by slide; the green PDF was viewed page by page._

## Sedang Dikerjakan / In Progress

- Tidak ada. Pembaruan server ke v0.4.0 dijalankan Pemilik.
  _Nothing; the owner updates the server._

## Langkah Berikutnya / Next Steps

1. Sesudah pembaruan, setiap Admin langsung diminta memasang verifikasi dua langkah. Siapkan aplikasi autentikator di
   ponsel, lalu simpan 10 kode cadangannya di tempat aman.
   _After the update every administrator must set up two-step verification; keep the ten backup codes safe._
2. Buka **Kesehatan Sistem** dan pastikan kelima barisnya OK. Bila backup bertanda PERLU, jalankan
   `bash ops/dashboard.sh backup`.
   _Open System Health and make sure all five rows read OK._
3. Jalankan skrip DBeaver dari chat rilis v0.4.0 untuk memeriksa nama kabupaten/kota di data server terhadap daftar BIG
   sebelum membuat peta kabupaten/kota dari data itu.
   _Run the DBeaver script from the release chat to check the server's regency names against BIG's list._
4. Data yang dipulihkan dari Tempat Sampah tidak lagi diperbarui terjadwal, karena `next_refresh_at` tetap kosong
   (`apps/api/src/routes/trash.ts`). Kesehatan Sistem menandainya terlambat. Perlu diperbaiki di rilis berikutnya.
   _A dataset restored from the trash keeps next_refresh_at empty and is never refreshed again; System Health shows it
   as late; fix it next._
5. Bila Pemilik ingin tombol atau teks pekat kembali ke biru lama (`#17569A`), pilih "Biru Tua", bukan "Biru".
   _The old blue is the Biru Tua swatch._

## Menunggu Pemilik / Waiting for the Owner

- Memperbarui server ke v0.4.0, lalu memasang verifikasi dua langkah untuk setiap Admin.
  _Update the server, then set up two-step verification for every administrator._
- Jawaban atas pertanyaan terbuka v0.4.0 di `DECISIONS.md`: batas ukuran database, versi tampilan dan API yang berbeda,
  kata "ATTENTION", pengingat yang ditutup, nama aplikasi autentikator, logo di setiap slide, peringkat panjang di slide,
  kalimat "ada di berkas Excel", perkiraan waktu di catatan pembicara, nama "Peta Wilayah", dan tautan BIG.
  _Answers to the open v0.4.0 questions in DECISIONS.md._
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
- Peta kabupaten/kota butuh sekitar 0,4 detik untuk setiap perbesaran di laptop, dan gambar peta di slide bisa lebih
  besar.
  _The regency map takes about 0.4 s per zoom step on a laptop, and map pictures on slides could be larger._
- Di tampilan bahasa Inggris, waktu perangkat di **Profil Saya** tertulis "GMT+7", bukan "WIB".
  _In English, the device times in My Profile read GMT+7 instead of WIB._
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
- Slide di Google Slides dan Keynote; slide hanya dibuka di PowerPoint untuk Windows.
  _Slides in Google Slides and Keynote; they were only opened in PowerPoint for Windows._
- Nama kabupaten/kota di data server; skrip DBeaver-nya ada di Langkah Berikutnya nomor 3.
  _The regency names in the server's data; see step 3._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
