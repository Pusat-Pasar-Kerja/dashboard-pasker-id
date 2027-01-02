# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2027-01-02 · versi / version v0.7.1 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.7.1 dirilis 2 Januari 2027 atas permintaan Pemilik ("Perbaiki sekarang"): kolom **Tautan Lowongan** di tabel
  Daftar Lowongan tidak lagi tampil dua kali. Cacatnya dibawa v0.6.0. Tabel yang dibaca langsung dari sumber kini
  menampilkan satu kolom untuk setiap nama. Tanpa migrasi.
  _v0.7.1 is out: the vacancy table no longer shows the Tautan Lowongan column twice, a defect from v0.6.0; live
  tables show one column of each name; no migration._
- v0.7.0 (29 Desember 2026) menambah bagian Panduan **Untuk Tim Data**, **Perbarui dari Berkas**, dan gambar di
  langkah-langkah Panduan; rinciannya di `HISTORY.md`. Pemilik menerimanya pada 2 Januari 2027 ("0.7.0 sudah oke").
  _v0.7.0 added the data team part of the guide, updating from a file and step pictures; the owner accepted it on 2
  January 2027._
- Server menjalankan v0.7.0 sampai Pemilik menjalankan `update.sh v0.7.1`. Skripnya tidak meminta `YA` karena tidak ada
  migrasi baru.
  _The server runs v0.7.0 until the owner runs update.sh v0.7.1; no migration, so no YA prompt._
- Pada 30 Desember 2026 server menyala ulang mendadak sekitar pukul 01.31 WIB. Apache dan MariaDB dari XAMPP tidak ikut
  menyala, jadi situs Pasker ID dan dashboard mati sampai keduanya dinyalakan dengan tangan pukul 08.32 WIB.
  _On 30 December 2026 the server restarted on its own at about 01:31 WIB; XAMPP's Apache and MariaDB did not start with
  it, so the Pasker ID site and the dashboards were down until both were started by hand at 08:32._
- Sejak 2 Januari 2027 folder proyek di komputer Pemilik dibagi tiga seperti Testboard: repo ini, lalu `Data` dan
  `Arsip` di luar git. Isi `internal/` dan `references/` yang lama ada di keduanya; susunannya di `MEMORY.md`.
  _Since 2 January 2027 the project folder on the owner's computer has three parts, as in Testboard: this repo, then
  Data and Arsip outside git with what internal/ and references/ held; MEMORY.md describes them._
- `npm run check` (1.341 tes) dan `npm run test:integration` (150 tes) lolos. Tabel karangan yang susunannya sama
  dengan di server dilihat di browser pada 1536 x 776, 1920 x 1080, 768, dan 375 px: 16 kolom, tidak ada yang dobel.
  _Both checks pass; a made-up table shaped like the server's showed 16 columns, none twice, at four sizes._

## Sedang Dikerjakan / In Progress

- Memindahkan `.git` ke dalam folder aplikasi di komputer Pemilik. Foldernya masih di luar karena dipegang aplikasi yang
  sedang membuka repo ini, jadi dipindahkan saat aplikasinya tertutup. Sebelum itu, jangan commit dari folder luar.
  _Moving .git into the app folder on the owner's computer: an open application still holds it, so it moves once that is
  closed; until then nothing is committed from the outer folder._
- Belum ada versi yang disetujui sesudah v0.7.1.
  _No version is approved after v0.7.1._

## Sudah Dicoba dan Gagal / Tried and Failed

- **Menulis gambar langsung ke `src` selama pemotretan.** Server pengembangan memuat ulang halaman yang terbuka setiap
  kali gambar baru tertulis, sehingga adegan yang sedang dipotret gagal acak. Kini gambar ditulis ke folder sementara
  dan dipindahkan sekaligus setelah browser ditutup.
  _Writing pictures straight into src during a run made the dev server reload open pages; they now wait in a temporary
  folder until the browser closes._
- **Gambar sendiri untuk Templat langkah 3.** Menu kartu terbuka jauh di bawah tombol **Impor dari Berkas**, jadi
  keduanya tidak muat dalam satu layar; langkah itu memakai gambar Paket langkah 4.
  _A picture of its own for templates step 3: the card menu and the import button never fit one screen; it shares the
  kit's step 4 picture._

## Langkah Berikutnya / Next Steps

Pemilik, 2 Januari 2027: langkah 2 sampai 8 belum dikerjakan dulu, cukup dicatat. Rinciannya ada di folder `Arsip`,
bagian `Panduan dan Langkah Pasang`, di luar git.
_The owner, 2 January 2027: steps 2 to 8 wait and stay as notes; the details are in the Arsip folder, outside git._

1. Perbarui server ke v0.7.1, lalu buka dashboard Kebutuhan Tenaga Kerja di situs: **Tautan Lowongan** di tabel Daftar
   Lowongan harus tampil satu kali.
   _Update the server to v0.7.1, then check on the site that the vacancy table shows the Tautan Lowongan column once._
2. Minta pengelola server mengatur supaya XAMPP (Apache dan MariaDB) menyala sendiri setiap server menyala, dan mencari
   sebab server menyala ulang pada 30 Desember 2026. Sebelum itu selesai, sesudah server menyala ulang jalankan sebagai
   root: `/opt/lampp/lampp startmysql; /opt/lampp/lampp startapache`. Aplikasi dashboard menyala sendiri.
   _Ask the server's manager to start XAMPP with the server and to find out why it restarted; until then, run that
   command as root after a restart. The dashboard application starts by itself._
3. Jalankan skrip view lowongan versi baru di DBeaver dengan akun root (Alt+X), sesudah pembaruan dan setiap kali data
   lowongan baru selesai dimuat. Pertama kali, skripnya mengisi tiga kolom bantu dan memberi indeks, jadi bisa makan
   beberapa menit; setiap baris hasilnya harus OK.
   _Run the new vacancy view script in DBeaver after the update and after every new vacancy load; the first run fills
   and indexes three helper columns and may take minutes._
4. Unggah ulang folder `Data/Skrip/pasang-server` ke server, lalu isi keterangan kolom ketiga view sumber sekali jalan
   (`--periksa --isi-keterangan`, lalu `--isi-keterangan`). Keterangan yang sudah ditulis tidak diubah.
   _Upload the set-up folder again and fill the source views' column descriptions once; written ones stay._
5. Penyunting dashboard Kebutuhan Tenaga Kerja: **Buat Filter dengan Rumus** dengan templat **Status Aktif per Tanggal
   Acuan** pada kolom tanggal berakhir, nyalakan **Tampilkan Pilihan Dihitung per**, nyalakan **Tampilkan ke Pembaca**
   pada kolom yang keterangannya boleh dibaca publik, lalu ajukan; Admin menyetujui.
   _Editors make the status filter from the template, switch on the reference choice and the readers switch where fit,
   then submit; an administrator approves._
6. Kartu "Top 10 Lowongan Kerja Berdasarkan Provinsi" kini bisa disamakan dengan kartu Tableau (427 px) dari aplikasi
   saja: **Tayangan Publik**, **Atur** tautannya, tab **Kode Embed**, isi **Tinggi Maksimum** 427 dan pilih **Muat
   Semua**, lalu **Simpan**. Kode di situs Pasker ID tidak perlu diubah.
   _The Top 10 card can match the 427 px Tableau card from the app alone: maximum height 427 plus Muat Semua; the Pasker
   ID page's code stays._
7. Jalankan skrip pemeriksaan nama kabupaten/kota (di luar git) di DBeaver (Alt+X) sebelum membuat peta kabupaten/kota
   dari data server.
   _Run the regency name check before making a regency map from the server's data._
8. Periksa di perangkat sungguhan: Safari di iPhone atau Mac, Firefox, menggeser peta dengan satu jari di HP, dan Muat
   Semua di iFrame halaman Informasi Pasar Kerja.
   _Check on real devices: Safari, Firefox, a one-finger map drag, and Muat Semua in the labour-market page's frame._

## Menunggu Pemilik / Waiting for the Owner

- Langkah 1 sampai 8 di atas.
  _Steps 1 to 8 above._
- Peringatan otomatis saat situs mati: "Nanti Saja" (30 Desember 2026).
  _An automatic alert when the site is down: "later" (30 December 2026)._
- Usulan kecil untuk versi berikutnya: `update.sh` menyuruh memeriksa akun database juga saat MariaDB mati
  (`LESSONS.md`). Pesannya bisa membedakan keduanya.
  _A small proposal for the next version: update.sh blames the database account also when MariaDB is off; its message
  could tell the two apart._
- Butir daftar kerja 28 Desember 2026 yang tidak dipilih untuk v0.6.0 tetap dicatat, sesuai permintaan Pemilik ("selain
  yang disebutkan tolong tetap di-notes"):
  - **2. CSS embed di HP pada situs Pasker ID.** `.market-dashboard-embed { min-width: 400px }` membuat dashboard harus
    digeser ke samping di HP: di layar 375 px kotaknya 400 px di dalam wadah 298 px. Perbaikannya satu baris di situs
    itu, bukan di repo ini, misalnya `.market-dashboard-embed:has(> iframe[data-dashboard-pasker]) { min-width: 0; }`.
    Pemilik memilih "nanti dulu"; tanyakan dulu letak repo atau template situs itu.
  - **3. Kartu Top 10 Provinsi setinggi kartu Tableau.** Sejak v0.6.0 cukup diatur dari aplikasi (Langkah Berikutnya
    nomor 6). Isinya lalu diperkecil sampai sekitar tiga perempat ukuran aslinya di laptop, dan lebih kecil lagi di HP.
  - **4. Muat data lowongan terbaru.** Data per masih 3 Desember 2026. Sesudah berkas baru dimuat, jalankan ulang skrip
    view lowongan supaya Data per dan status Aktif ikut maju.
  - **5. Memori tabel sementara MariaDB 256 MB dibuat permanen.** Pengaturan lewat `SET GLOBAL` hilang bila MariaDB
    dinyalakan ulang; tulis di berkas pengaturannya saat situs sepi, dan pastikan DBeaver tersambung lewat SSH Tunnel.
  - **7. Kabari tim data** (dilewati Pemilik untuk sekarang): sel Pengangguran di Excel Sakernas (7,28) sama dengan
    angka Februari 2025, dan 61.898 pencari kerja punya kelompok umur yang tidak cocok dengan umurnya.
  - **8. Atur tabel Daftar Lowongan (penyunting).** Isi **Tautan ke Iklan Asli** dengan kolom Tautan Lowongan dan
    centang juga kolom itu bila **Kolom untuk Pengunjung** dipilih; biarkan **Urutan Bawaan** kosong atau urut dari yang
    terbaru pada kolom berindeks; pertimbangkan mematikan **Cari di Tabel untuk Publik** bila muat pertamanya masih
    lama.
  - **9. Kotak teks cara membaca Status Lowongan (penyunting).** Kini bisa diganti dengan keterangan di tanda (i) dan
    pilihan **Dihitung per**; kotak teks tetap boleh dipakai.
  - **10. Baris untuk Pengunjung di tabel lain (penyunting).** Naikkan untuk tabel publik yang butuh lebih dari 20
    baris, lalu Admin menyetujui versinya.
  - **17. Grafik khusus di satu kotak.** Pemilik: "belum fix, nanti aja". Kebutuhannya ditanyakan dulu ke yang meminta:
    untuk siapa, pertanyaan yang mau dijawab, datanya, jenis grafik, yang dihitung dan pengelompokannya, filter, tempat
    tampil dan ukurannya, siapa yang boleh mengganti grafiknya, seberapa sering diperbarui, dan contohnya. Dashboard
    kecil berisi satu grafik, seperti Tren Lowongan Kerja, sudah bisa dibuat tanpa pengembangan.
  - **26. Slide di Google Slides dan Keynote.** Slide baru dibuka di PowerPoint untuk Windows.
  - **27. Superset dan PostgreSQL untuk tim data.** Ditunda Pemilik sejak 22 Desember 2026.
  - **Sisa celah penyamaran (dari nomor 22).** Celah grafik tiga kolom dan "Lainnya" untuk data orang tanpa Angka Tepat
    ditutup sebelum data seperti itu tayang ke publik.
  _The to-do items not picked for v0.6.0 stay noted at the owner's request: the Pasker ID page CSS, the Top 10 card (now
  set from the app), newer vacancy data, permanent MariaDB temp-table memory, telling the data team (skipped for now),
  the editor tasks 8 to 10, the single-chart box, slides in Google Slides and Keynote, Superset, and the remaining
  masking gaps._
- Pilihan sementara v0.6.0 di `DECISIONS.md`, misalnya kata "filter" di teks baru, enam templat rumus, kata templat yang
  selalu berbahasa Indonesia, dan jatah tabel 20 detik per menit. Pilihan sementara v0.4.0 yang tidak ditanyakan (judul
  tombol baru, kartu angka di HP, batas 600 piksel, angka di heatmap) juga masih sementara.
  _The provisional v0.6.0 choices in DECISIONS.md, and the v0.4.0 ones that were not asked._

## Batas yang Diketahui / Known Limits

- Kolom hitungan di tabel yang dibaca langsung dihitung di SQL. Rumus yang menjumlahkan, mengambil kolom dari data lain,
  atau memakai kolom yang nilainya diubah saat dirapikan (selain merapikan spasi) tidak muncul di tabel seperti itu, dan
  tabel dari data tentang orang tidak punya kolom hitungan.
  _Calculated columns in live tables are worked out in SQL; totals, looked-up columns and values changed by clean-up
  other than spacing are left out, and people data shows none._
- Berkas CSV dari tabel yang dibaca langsung hanya memuat kolom sumbernya, tanpa kolom hitungan.
  _A CSV file of a live table holds the source's own columns only, without the calculated ones._
- Muat pertama tabel Daftar Lowongan cepat hanya bila skrip view lowongan versi baru sudah dijalankan, karena kolom
  bantunya yang berindeks. Tanpa itu, jumlah barisnya tetap dihitung di view, sekitar 20 detik di situs.
  _The vacancy table loads fast only once the new view script has run; without it counting stays at about 20 s on the
  site._
- Urutan Bawaan dari yang terlama, terkecil, atau A ke Z pada tabel sumber yang sangat besar dan dibaca langsung tidak
  bisa memakai indeks: sekitar 4 detik untuk 1,4 juta baris di database uji lokal. Hasilnya disimpan 10 menit per 50
  baris.
  _Ascending default orders on very large live tables cannot use an index (about 4 s on 1.4 million rows locally);
  results are kept 10 minutes._
- Dari pengaturan ukuran embed, kini **Tinggi Minimum**, **Tinggi Maksimum**, dan pilihan **Bisa Di-scroll** atau **Muat
  Semua** ikut berubah di kode yang sudah terpasang. Cara mengatur tinggi serta angka **Perbandingan Tetap** dan
  **Tinggi Tetap** tetap tertulis di kode saat disalin. Di website lain, kode tanpa baris skrip tidak bisa mengikuti
  isinya.
  _Minimum, maximum and the scroll or fit choice now follow installed codes; the sizing mode and the ratio or fixed
  numbers stay written into the code; on other websites a code without the script line cannot follow its content._
- Keterangan kolom untuk pembaca publik baru tampil sesudah dashboard-nya diajukan dan disetujui lagi.
  _Descriptions reach public readers only after the dashboard is approved again._
- Kartu tabel yang setinggi isinya mengikuti baris kanvas, jadi di bawah tabel bisa tersisa sampai sekitar 43 piksel. Di
  penyusun dashboard, kartu tabel tetap seukuran yang diatur.
  _A fitted table card follows the canvas rows, so up to about 43 px may remain below it; in the editor it keeps its set
  size._
- Muat Semua memperkecil paling jauh sampai seperlima; isi yang masih lebih tinggi digulir di dalam bingkai sejauh
  isinya. Pada bingkai yang pendek, tulisannya bisa terlalu kecil untuk dibaca.
  _Fitting stops at one fifth and the rest scrolls as far as it reaches; in a short frame the text may get too small to
  read._
- Angka di grafik slide ditulis sebagai teks, jadi tidak ikut berubah bila datanya diubah lewat **Edit Data** di
  PowerPoint. Angka di sumbu yang berkoma, persen, atau negatif memakai tanda pemisah pengaturan Windows komputer yang
  membuka slidenya.
  _Slide labels are text and do not follow data edited in PowerPoint; axis figures with decimals, percents or negatives
  use the separators of the Windows that opens the deck._
- Peta kabupaten/kota butuh sekitar 0,1 detik untuk setiap perbesaran di laptop uji, dan diam sesaat (0,1 sampai 0,35
  detik) sebelum bergeser saat diperbesar, karena browser menggambar bagian peta yang baru terlihat.
  _The regency map takes about 0.1 s per zoom step and holds 0.1 to 0.35 s before gliding in._
- Kartu dashboard di tema gelap tetap biru tua seperti website, di atas latar yang mengikuti susunan warna, karena
  kontras grafiknya diuji pada warna kartu itu.
  _In the dark theme cards stay the site's navy, as chart contrast is tested on it._
- Teks yang butuh lebih banyak baris memanjang sendiri, dan isi di sebelahnya ikut memanjang hanya bila letak dan
  tingginya sama persis. **Samakan Tinggi** menyamakannya dengan satu klik.
  _A text that needs more rows grows alone; Match Heights evens out its row in one click._
- Backup tidak memuat view. Bila database hilang, view dibuat lagi dengan skripnya di `Data/Skrip` sesudah tabel tim
  data dimuat ulang.
  _Backups hold no views; their scripts make them again._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0008`); perubahan tabel berikutnya mulai
  `0009`.
  _The first script and released migrations; the next table change is 0009._
- Isi folder `Data` dan `Arsip`, termasuk rancangan awal Pemilik, tetap di komputer Pemilik, di luar git.
  _What Data and Arsip hold, the owner's first blueprint included, stays on the owner's computer, outside git._

## Belum Diperiksa / Not Checked

- Paket berkas v0.7.0 belum dipakai tim data untuk menyusun dashboard sungguhan; isinya diuji dengan tes dan dibaca
  ulang saja.
  _The v0.7.0 kit has not been used by the data team for a real dashboard yet; it is tested and proofread only._
- Safari, Firefox, dan perangkat sungguhan. Firefox dan WebKit dari Playwright sudah diunduh ke D: tetapi diblokir Smart
  App Control Windows, lalu dihapus. WebKit di Windows pun bukan Safari sungguhan.
  _Safari, Firefox and real devices; Playwright's Firefox and WebKit were blocked by Windows Smart App Control and
  deleted, and WebKit on Windows is not real Safari._
- Muat Semua dan **Masuk untuk Melihat Semua** di iFrame halaman Informasi Pasar Kerja yang sebenarnya. Di Chromium,
  pada halaman karangan di alamat lain (127.0.0.1:4412), bingkai Tinggi Tetap 600 px dengan Muat Semua tampil utuh tanpa
  batang gulir sesudah diperbaiki, dan tautan Masuk untuk Melihat Semua tampil di bawah tabel, tetapi belum dicoba
  sampai masuk.
  _Muat Semua and the sign-in link in the real labour-market page's frame; on a made-up page at another address the
  fitted frame showed whole and the link showed, not yet followed to a sign-in._
- Menggeser peta dengan satu jari di HP sungguhan, dan gerak halus peta di Firefox.
  _A one-finger map drag on a real phone, and the map's glide in Firefox._
- Slide di Google Slides dan Keynote; slide hanya dibuka di PowerPoint untuk Windows.
  _Slides in Google Slides and Keynote; they were only opened in PowerPoint for Windows._
- Nama kabupaten/kota di data server; skrip DBeaver-nya ada di Langkah Berikutnya nomor 7.
  _The regency names in the server's data; see step 7._
- Kecepatan Daftar Lowongan dengan kolom bantu berindeks di server; di komputer pengembang hanya diuji dengan data
  karangan.
  _The vacancy table's speed with the indexed helper columns on the server; locally it was tried on made-up data only._

Database lokal pengembang memuat data karangan "Iklan Lowongan Contoh" dan dashboard "Iklan Lowongan Terbaru (Uji
Tabel)" (`/lihat/uji-tabel-iklan`) untuk pemeriksaan v0.5.0; keduanya tidak ada di server. Database lokal sudah memakai
migrasi `0008`.
_The developer's local database holds a made-up dataset and dashboard for the v0.5.0 check, neither on the server, and
has migration 0008._

Mencoba di komputer, dari folder aplikasi: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands in the app folder and open the address; sample accounts are in a file git
ignores._
