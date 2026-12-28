# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-28 · versi / version v0.5.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.5.0 dirilis 28 Desember 2026 atas izin Pemilik ("mau semuanya langsung rilis"). Isinya: penyusun mengatur yang
  dibaca pengunjung tabel Baris Data (Baris untuk Pengunjung, bawaan 20; Kolom untuk Pengunjung; Cari di Tabel untuk
  Publik), Urutan Bawaan, Tautan ke Iklan Asli, tautan **Masuk untuk Melihat Semua**, pilihan **Muat Semua** per tautan
  embed (migrasi `0007`), kartu tabel setinggi isinya tanpa celah bekas tabel yang tidak tayang, dan tombol **Galeri** di
  bilah atas halaman kerja.
  _v0.5.0 is out with the owner's leave: visitor settings for public tables, a default order, a link to the ad, the
  sign-in link, the per-link fit choice (migration 0007), table cards fitting their rows with no gaps, and a Galeri
  button._
- Server belum dilaporkan memasang v0.4.0 sampai v0.4.3. Dari versi mana pun Pemilik cukup menjalankan
  `update.sh v0.5.0`; skripnya meminta `YA` lalu akun admin MariaDB untuk migrasi `0007`, dan `0006` bila belum ada.
  _From any version the owner runs update.sh v0.5.0, which asks for YA and the MariaDB admin for 0007, and 0006 if
  missing._
- `npm run check` dan `npm run test:integration` lolos. Pemeriksaan browser di 1536 x 776, 1920 x 1080, 768, dan 375 px
  dengan tema terang, gelap, dan kontras tinggi menemukan dua cacat, keduanya sudah diperbaiki dan dijaga tes: tombol
  halaman naik di halaman terakhir yang lebih pendek, dan kartu tabel menciut di embed Muat Semua sesudah diurutkan.
  _Both checks pass; the browser check found two defects, now fixed and tested._

## Sedang Dikerjakan / In Progress

- Tidak ada. Belum ada versi yang disetujui sesudah v0.5.0.
  _Nothing; no version is approved after v0.5.0._

## Langkah Berikutnya / Next Steps

1. Sesudah pembaruan, buka **Kesehatan Sistem** dan pastikan kelima barisnya OK. Bila backup bertanda PERLU, jalankan
   `bash ops/dashboard.sh backup`. Lalu buka halaman Informasi Pasar Kerja: kartu "Top 10 Lowongan Kerja Berdasarkan
   Provinsi" harus setinggi isinya, dan tabel Daftar Lowongan harus bisa disaring Status Lowongan = Aktif.
   _After the update, check System Health, the embedded card's height and the vacancy table's active filter._
2. Tabel publik yang sudah tayang kini dibatasi 20 baris untuk pengunjung, sesuai keputusan Pemilik. Bila satu tabel
   butuh lebih banyak, penyunting mengubah **Baris untuk Pengunjung** lalu Admin menyetujui versi barunya.
   _Public tables already live now show visitors 20 rows; an editor raises it and an administrator approves the
   version._
3. Verifikasi dua langkah tidak wajib. Yang memasangnya menyimpan 10 kode cadangannya di tempat aman.
   _Two-step verification is optional; whoever sets it up keeps the ten backup codes safe._
4. Jalankan skrip DBeaver dari chat rilis v0.4.0 untuk memeriksa nama kabupaten/kota di data server terhadap daftar BIG
   sebelum membuat peta kabupaten/kota dari data itu.
   _Run the DBeaver script from the v0.4.0 release chat to check the server's regency names against BIG's list._
5. Bila Pemilik ingin tombol atau teks pekat kembali ke biru lama (`#17569A`), pilih "Biru Tua", bukan "Biru".
   _The old blue is the Biru Tua swatch._
6. Tabel Daftar Lowongan di dashboard Kebutuhan Tenaga Kerja dibaca langsung dari view sumber. Di situs, saringan
   Status Lowongan = Aktif memberi 193.818 baris, dan muat pertamanya sekitar 20 detik karena status lowongan dihitung
   di view untuk sekitar 1,3 juta baris (diperiksa 28 Desember 2026, masih v0.4.3); jumlahnya lalu disimpan 10 menit.
   Saran untuk penyuntingnya sesudah v0.5.0 terpasang:
   - **Tautan ke Iklan Asli:** pilih kolom Tautan Lowongan. Bila **Kolom untuk Pengunjung** dipilih, centang juga kolom
     itu di sana. Hanya isi yang diawali `http://` atau `https://` yang menjadi tautan; isi lain tetap teks biasa.
   - **Urutan Bawaan:** biarkan kosong, atau pilih kolom yang punya indeks di tabel sumber dengan arah terbaru atau
     terbesar dulu. Urutan lain membaca seluruh view sekali lagi sesudah jumlah barisnya dihitung.
   - Bila waktu tunggunya mengganggu pengunjung, **Cari di Tabel untuk Publik** bisa dimatikan untuk tabel ini, supaya
     pengunjung tidak memicu pencarian dan urutan baru.
   _The vacancy table reads a source view live and first loads in about 20 s on the site; pick the link column and tick
   it for visitors when visitor columns are chosen, keep the default order empty or newest first on an indexed column,
   and consider switching visitor search off for this table._

## Menunggu Pemilik / Waiting for the Owner

- Memperbarui server ke v0.5.0.
  _Update the server to v0.5.0._
- CSS halaman Informasi Pasar Kerja di situs Pasker ID, `.market-dashboard-embed { min-width: 400px }`, membuat
  dashboard harus digeser ke samping di HP: di layar 375 px kotaknya 400 px di dalam wadah 298 px. Perbaikannya satu
  baris di situs itu, bukan di repo ini, misalnya
  `.market-dashboard-embed:has(> iframe[data-dashboard-pasker]) { min-width: 0; }`. Pemilik memilih "nanti dulu" pada
  28 Desember 2026 dan minta dicatat. Tanyakan dulu letak repo atau template situs itu sebelum mengubah apa pun.
  _The Pasker ID page's CSS makes the dashboard scroll sideways on phones; the fix is one line on that site, not in
  this repo; the owner chose to wait on 28 December 2026 and asked for this note._
- Di halaman yang sama, kartu "Top 10 Lowongan Kerja Berdasarkan Provinsi" setinggi isinya (583 px di laptop),
  sedangkan kartu Tableau di sebelahnya 427 px. Memilih **Muat Semua** saja tidak mengubahnya, karena kode Mengikuti Isi
  di sana membiarkan bingkainya memanjang. Supaya setinggi 427 px, kode di situs itu perlu diberi `data-maks="427"`
  dan tautannya diberi **Muat Semua**; isinya lalu diperkecil sampai sekitar tiga perempat ukuran aslinya di laptop, dan
  lebih kecil lagi di HP. Bisa dikerjakan bersama perbaikan CSS di atas.
  _Muat Semua alone changes nothing there, as the installed auto-height code lets the frame grow; matching the 427 px
  Tableau card needs data-maks="427" in that page's code plus Muat Semua, which shrinks the content to about three
  quarters on laptops and more on phones._
- **Masukan Pemilik 28 Desember 2026, masih catatan; jangan dikembangkan sebelum Pemilik meminta:**
  - _Grafik khusus._ Ada keinginan lama agar satu kotak, misalnya kotak ke-5, hanya berisi grafik yang dibutuhkan,
    seperti tren lowongan atau usia; halamannya belum disebut. Pemilik: "belum fix, nanti aja". Kebutuhannya
    ditanyakan dulu ke yang meminta: untuk siapa, pertanyaan yang mau dijawab, datanya, jenis grafik, yang dihitung
    dan pengelompokannya, saringan, tempat tampil dan ukurannya, siapa yang boleh mengganti grafiknya, seberapa sering
    diperbarui, dan contohnya. Yang sudah bisa tanpa pengembangan: dashboard kecil berisi satu grafik, termasuk yang
    sudah ada seperti Tren Lowongan Kerja dan Pencari Kerja Berdasarkan Kelompok Umur, atau beberapa halaman dengan
    Tombol **Pindah Halaman**. Grafik yang dibuat pembaca sendiri berarti fitur baru.
  - _Rumus status Aktif lowongan._ Angka Aktif tahun 2026 berbeda dari Tableau karena di sini pembandingnya tanggal
    data, sesuai keputusan 22 Desember 2026, sedangkan Tableau memakai tanggal hari ini. Tanggal berakhir yang kosong
    diperlakukan sama di keduanya, yaitu 30 hari sesudah posting. Pada 28 Desember 2026 situs menulis Data per
    3 Desember 2026, jadi lowongan yang berakhir 3 sampai 27 Desember dihitung Aktif di sini dan Tidak Aktif di
    Tableau. Bila data lowongan sudah ditarik lagi sesudah tanggal itu, skrip view-nya perlu dijalankan ulang supaya
    Data per ikut maju. Subjudul grafik Status Lowongan sudah menjelaskan rumusnya, tetapi saringannya belum, dan
    rumusnya ada di view sumber, bukan di aplikasi. Pemilik ingin rumus dan rincian saringan bisa diubah penyunting
    di aplikasi (lihat `DECISIONS.md`). Urutan pengembangan yang diusulkan, dari yang terkecil:
    1. keterangan rumus tampil untuk pembaca, misalnya tanda (i) di saringan dan judul kolom;
    2. fungsi `HARI_INI()` di rumus kolom hitungan;
    3. kolom hitungan yang berlaku juga di tabel yang dibaca langsung;
    4. pembaca memilih pembandingnya sendiri.

    Pembanding bawaan tetap tanggal data; Pemilik memilih "Setuju Tanggal Data" pada 28 Desember 2026 sesudah
    diberi saran. Alasannya, angkanya cocok dengan Data per dan tidak berubah sendiri, sedangkan cara hari ini hanya
    mengurangi lowongan yang berakhir tanpa menambah lowongan baru yang belum ditarik. Selisih keduanya mengecil bila
    data lebih sering diperbarui. Sementara itu, penyunting bisa menaruh kotak teks penjelasan di samping saringan
    Status Lowongan, dengan sakelar **Tampilkan Sumber Data** tetap menyala supaya Data per terlihat.
  _The owner's inputs of 28 December 2026, notes only: a box holding only the chart someone needs (requirements to be
  asked first; one-chart or page-button dashboards work today, trend and age ones included), and the Active formula,
  which differs from Tableau because it compares with the data date (3 December 2026 on the site on 28 December), not
  today; editors are to set such formulas in the app, in the order above; the data date stays the default, as the
  owner chose._
- Pilihan sementara v0.5.0 di `DECISIONS.md`, misalnya pencarian publik yang mati ikut mematikan pengurutan, dan Muat
  Semua paling kecil seperlima.
  _The provisional v0.5.0 choices in DECISIONS.md._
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

- Urutan Bawaan dari yang terlama, terkecil, atau A ke Z pada tabel sumber yang sangat besar dan dibaca langsung tidak
  bisa memakai indeks: sekitar 4 detik untuk 1,4 juta baris di database uji lokal. Hasilnya disimpan 10 menit per 50
  baris. Urutan dari yang terbaru atau terbesar cepat bila kolomnya punya indeks.
  _Ascending default orders on very large live tables cannot use an index (about 4 s on 1.4 million rows locally);
  results are kept 10 minutes; descending orders are fast with an index._
- Jumlah baris dihitung lebih dulu, baru barisnya dibaca. Pada tabel yang saringannya dihitung di view, seperti status
  lowongan di Daftar Lowongan, menghitung jumlahnya saja sudah sekitar 20 detik di situs, dan urutan tanpa indeks
  menambah satu bacaan lagi. Muat pertama bisa jauh lebih cepat bila kolom itu disimpan sebagai kolom biasa yang diberi
  indeks di tabel sumber; itu perubahan skrip view di server, jadi perlu keputusan Pemilik.
  _The count comes first, then the rows; where the filter is worked out in a view, counting alone takes about 20 s on
  the site and an unindexed order adds another reading; a stored, indexed column in the source table would be much
  faster, a change to the view script that the owner decides._
- Ukuran bingkai embed (tinggi, Tinggi Minimum, Tinggi Maksimum) tertulis di kode saat disalin. Dari pengaturan ukuran,
  hanya pilihan Bisa Di-scroll atau Muat Semua yang ikut berubah di kode yang sudah terpasang.
  _Frame sizes are written into the code when it is copied; of the size settings only the scroll or fit choice follows
  installed codes._
- Kartu tabel yang setinggi isinya mengikuti baris kanvas, jadi di bawah tabel bisa tersisa sampai sekitar 43 piksel.
  Di penyusun dashboard, kartu tabel tetap seukuran yang diatur.
  _A fitted table card follows the canvas rows, so up to about 43 px may remain below it; in the editor it keeps its
  set size._
- Muat Semua memperkecil paling jauh sampai seperlima; isi yang masih lebih tinggi digulir di dalam bingkai. Pada bingkai
  yang pendek, tulisannya bisa terlalu kecil untuk dibaca.
  _Fitting stops at one fifth and the rest scrolls; in a short frame the text may get too small to read._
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
- Kelabu Elegan dan Arang memakai gradasi peta yang sama (dari kelabu batu).
  _Slate and Charcoal share the same map shades._
- Teks yang butuh lebih banyak baris memanjang sendiri, dan isi di sebelahnya ikut memanjang hanya bila letak dan
  tingginya sama persis. **Samakan Tinggi** menyamakannya dengan satu klik.
  _A text that needs more rows grows alone; Match Heights evens out its row in one click._
- Backup tidak memuat view. Bila database hilang, view dibuat lagi dengan skripnya di `internal/` sesudah tabel tim data
  dimuat ulang.
  _Backups hold no views; their scripts make them again._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0007`); perubahan tabel berikutnya mulai `0008`.
  _The first script and released migrations; the next table change is 0008._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- Safari belum diperiksa, karena WebKit tidak terpasang di komputer pengembang dan memasangnya butuh unduhan yang belum
  diizinkan. Firefox dan perangkat sungguhan juga belum.
  _Safari, because WebKit is not installed and installing it needs a download not yet allowed; Firefox and real devices
  neither._
- Muat Semua dan **Masuk untuk Melihat Semua** di dalam iFrame di website lain. Keduanya diperiksa sebagai halaman embed
  yang dibuka langsung (1000 x 600 untuk Muat Semua).
  _Muat Semua and the sign-in link inside a frame on another website; both were checked on the embed page opened
  directly._
- Menggeser peta dengan satu jari di HP sungguhan, dan gerak halus peta di Firefox.
  _A one-finger map drag on a real phone, and the map's glide in Firefox._
- Slide di Google Slides dan Keynote; slide hanya dibuka di PowerPoint untuk Windows.
  _Slides in Google Slides and Keynote; they were only opened in PowerPoint for Windows._
- Nama kabupaten/kota di data server; skrip DBeaver-nya ada di Langkah Berikutnya nomor 4.
  _The regency names in the server's data; see step 4._

Database lokal pengembang memuat data karangan "Iklan Lowongan Contoh" dan dashboard "Iklan Lowongan Terbaru (Uji
Tabel)" (`/lihat/uji-tabel-iklan`) untuk pemeriksaan v0.5.0; keduanya tidak ada di server.
_The developer's local database holds a made-up dataset and dashboard for the v0.5.0 check; neither is on the server._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
