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

## v0.2.0 - 2026-12-22

- **Permintaan / Request:** 15 catatan tampilan dari Pemilik dan daftar kerja 32 nomor, ditambah filter silang, tabel
  baris rinci di bawah dashboard yang boleh tampil ke publik kecuali data pencari kerja, peta sungguhan, istilah yang mudah
  dipahami, angka tepat seperti Tableau, tiga dashboard Tableau, dan dashboard green job; semuanya dalam satu rilis.
  _The owner's 15 notes and a list of 32 items, plus cross filtering, a detail-row table under dashboards that may go
  public except for job seekers, a real map, plain terms, exact figures as in Tableau, three Tableau dashboards and a green
  job dashboard, all in one release._
- **Permintaan malam / Evening request:** dashboard yang lebih berwarna dengan logo yang sesuai, pengganti 18 kotak
  Tableau di halaman Informasi Pasar Kerja, tampilan yang baik di tablet dan HP termasuk iframe-nya, empat dashboard yang
  siap diimpor, dan langkah demi langkah untuk MobaXterm dan website. Keputusan diambil sendiri lalu dilaporkan.
  _A more colourful look with the right logos, replacements for the 18 Tableau boxes, good tablet and phone views
  including the iframes, four dashboards ready to import, and step-by-step instructions; decisions taken and reported._
- **Perubahan / Change:** dua tingkat izin baris rinci, pengajuan unduhan, baris langsung dari tabel sumber, Angka Tepat
  tanpa Penyamaran, kata sandi koneksi terenkripsi, unduh dan impor berkas, warna bebas, Gabungkan Nilai, peta 38
  provinsi dengan negara tetangga, filter silang, tabel baris rinci di dashboard, jejak navigasi di setiap halaman, tombol
  Lihat Semua, per waktu otomatis, angka yang ditulis per ukuran, awalan dan akhiran bahasa Inggris, centang NIK asli pada
  pengajuan Admin sendiri, nama baru, istilah baru, dan migrasi `0001` sampai `0005`.
  _Two levels for detail rows, download requests, live rows, exact figures, encrypted connection passwords, file transfer,
  free colours, merging values, the province map with its neighbours, cross filtering, the dashboard table, breadcrumbs on
  every page, See All, the automatic time grain, figures per measure, English affixes, the real-NIK tick on the
  administrator's own request, the new name and terms, and migrations 0001 to 0005._
- **Perubahan malam / Evening change:** spanduk mengikuti susunan warna, logo Kemnaker dan Pasker ID, kartu berwarna
  lembut, susunan warna Ungu, Warna Angka, perbaikan tampilan HP (sepuluh kategori, donat, alat, tab, tabel, grafik yang
  kurang beberapa piksel), tiga celah penyamaran ditutup, dan kunci koneksi dibuat pada pembaruan pertama dari v0.1.1.
  Di luar git: skrip pemasangan untuk sembilan data, empat berkas dashboard, dan 18 dashboard kecil.
  _Banners follow the colour set, the two logos, soft card colours, the Purple set, the figure colour, phone fixes,
  three masking gaps closed, and the key made on the first update from v0.1.1; outside git, a setup script for nine
  datasets, four dashboard files and 18 small dashboards._
- **Persetujuan / Approval:** Pemilik menyetujui daftar kerja dan keputusannya pada 22 Desember 2026 (`DECISIONS.md`), dan
  memasangnya sendiri dengan `update.sh`.
  _The owner approved the list and its decisions on 22 December 2026 and installs it with update.sh._
- **Pemasangan / Installation, 23 Desember 2026:** Pemilik memasang v0.2.0 dengan `update.sh`, menjalankan skrip view di
  server, lalu skrip pemasangan. Keempat dashboard besar tayang setelah angkanya dicocokkan, ke-18 dashboard kecil tayang
  dengan kode embed-nya, dan view lama `sumber_lowongan` dihapus. Selama pemasangan, Struktur Ketenagakerjaan diubah supaya
  menghitung pengangguran dari data, dan Jenis Isi ID Lowongan di dua data hijau dikembalikan ke Teks (`DECISIONS.md`,
  `LESSONS.md`). Kotak di halaman Informasi Pasar Kerja diganti Pemilik sendiri; hasil pemeriksaannya belum dicatat.
  _The owner installed v0.2.0, ran the view scripts and the setup script; the four dashboards went public after their
  figures were checked, the 18 small ones with their embed codes, and the old view was dropped. Unemployment is now computed
  from the data and the green vacancy ID went back to text. The owner swaps the boxes on the labour market page; the
  check is not recorded yet._

## v0.2.1 - 2026-12-23

- **Permintaan / Request:** sebelum mengganti kotak Tableau, Pemilik minta spanduk berfoto seperti di Tableau dan footer
  biru "Monthly SIPK Insight", beserta langkah memasangnya. Foto boleh diambil dari internet, asal cocok sebagai latar.
  _Before swapping the Tableau boxes, the owner asked for photo banners like Tableau's and a blue "Monthly SIPK Insight"
  footer, with steps to install them; online photos were allowed as long as they suit a background._
- **Perubahan / Change:** di layar lebar foto spanduk tampil jelas di kanan dan tetap gelap di bawah tulisan; dialog
  unggah gambar tidak lagi membuat penyusun gagal ditampilkan. Di luar git: empat gambar spanduk 2400 x 900 dari foto
  Pexels berlisensi bebas, dengan logo organisasi lain di foto disamarkan. Footer dipasang lewat penyusun, tanpa kode baru.
  _On wide screens the banner photo shows clearly on the right and stays dark under the words; the picture dialog no
  longer breaks the editor. Outside git: four 2400 x 900 banners from free Pexels photos, other organisations' logos
  blurred. The footer is built in the editor, with no new code._
- **Persetujuan / Approval:** Pemilik memilih spanduk versi B, footer dua baris dengan tombol Lihat Infografis SIPK, dan
  hanya di empat dashboard besar (`DECISIONS.md`). Keempat dashboard itu sudah tayang, jadi versi yang berisi spanduk dan
  footer baru terlihat publik setelah ditayangkan lagi.
  _The owner chose banner B, the two-line footer with its button, and only the four big dashboards; they are already
  public, so the version with banners and footer shows once it is published again._

## v0.2.2 - 2026-12-23

- **Permintaan / Request:** `./update.sh v0.2.1` di server berhenti karena backup ditolak ("SHOW VIEW command denied").
  Pemilik minta pengaman supaya view baru atau view yang rusak tidak lagi menghentikan backup dan pembaruan.
  _The v0.2.1 update stopped because its backup was refused; the owner asked for a safeguard so that new or broken views
  never stop backups and updates again._
- **Perubahan / Change:** backup melewati semua view dan mencatatnya di manifest, sedangkan pemulihan membiarkan view yang
  ada dan menyebutnya. Uji `Server` di GitHub kini memakai view tanpa hak `SHOW VIEW` dan view yang rusak. Di luar git:
  skrip pemberi hak `SHOW VIEW` untuk server yang masih memakai versi lama, diuji di MariaDB 10.4 lokal. Apache di alur
  kerja `Server` kini hanya mendengar di 127.0.0.1, karena mesin uji GitHub memakai port 443 untuk proxy-nya sendiri.
  _Backups skip every view and list them in the manifest; a restore leaves views alone and says so. The Server workflow
  now has a view without SHOW VIEW and a broken one. Outside git: a script granting SHOW VIEW for servers on older
  versions, tried on a local MariaDB 10.4. Apache in the Server workflow listens on 127.0.0.1 only, as GitHub's runners
  now hold port 443 for their own proxy._
- **Persetujuan / Approval:** Pemilik memilih "Backup Tanpa View" dan mengizinkan rilis v0.2.2 (`DECISIONS.md`).
  _The owner chose to leave views out of backups and allowed the v0.2.2 release._

## v0.3.0 - 2026-12-23

- **Permintaan / Request:** tujuh masukan Pemilik setelah memasang spanduk dan footer: tombol tanpa pilihan warna dan
  birunya bertabrakan dengan dashboard; lebih banyak susunan warna dan warna latar halaman; isi dashboard jangan serba
  biru; asal baris sumber dan apakah bisa dihapus; riwayat versi; filter tahun dengan beberapa pilihan.
  _Seven notes from the owner: buttons had no colour choice and their blue clashed; more colour sets and page grounds;
  less blue inside dashboards; where the source lines come from and whether they can go; version history; multi-year
  filters._
- **Perubahan / Change:** 16 susunan warna baru (23 semuanya) dengan spanduknya; isi dashboard mengikuti susunan
  warnanya lewat `board/board-look.ts`; Warna Tombol, warna teks pekat, Warna Kartu dengan semua warna dan kode warna;
  Latar Halaman Otomatis, 12 warna lembut, kode warna, atau Tanpa Latar; baris sumber digabung dan bisa disembunyikan;
  Riwayat Versi bertuliskan namanya; gambar unduhan mengikuti warna layar. Riwayat versi dan filter banyak pilihan sudah
  ada sebelumnya, jadi hanya dijelaskan caranya.
  _16 new colour sets (23 in all) with banners; dashboard insides follow their colour set; button, solid text and card
  colours; page grounds; merged and hideable source lines; a named history button; downloads in the screen's colours.
  Version history and multi-select filters already existed and were explained._
- **Persetujuan / Approval:** Pemilik memilih keempat jawaban yang disarankan, ditambah "Ringkas dan Bisa Disembunyikan"
  untuk baris sumber (`DECISIONS.md`), lalu mengizinkan rilis v0.3.0.
  _The owner chose the four suggested answers, plus hideable source lines, and allowed the v0.3.0 release._

## v0.3.1 - 2026-12-23

- **Permintaan / Request:** setelah `update.sh v0.3.0` berhasil, Pemilik bertanya apakah Letak dan Ukuran memang tidak
  bisa diatur, karena tinggi teks dan tombol di footer berbeda.
  _After v0.3.0 was installed, the owner asked whether place and size can be set, as the footer text and button differ in
  height._
- **Perubahan / Change:** tombol mengisi seluruh tempatnya; Tinggi dengan tombol minus dan plus di Letak dan Ukuran;
  Panduan menyebutnya. Diperbaiki sekalian: kanvas penyusun bergeser 2 piksel ke samping karena bulatan pengubah ukuran
  di kotak paling kanan.
  _Buttons fill their place; a Height stepper; the guide says so. Also fixed: the editor canvas scrolled 2 px sideways
  because of the resize handles in the last column._
- **Persetujuan / Approval:** Pemilik memilih "Isi Seluruh Tempatnya", "Tambah Tinggi", dan "Langsung Rilis v0.3.1"
  (`DECISIONS.md`).
  _The owner chose all three suggested answers._

## v0.4.0 - 2026-12-23

- **Permintaan / Request:** Pemilik memilih ketujuh usulan sesudah v0.3.1 untuk satu rilis yang langsung dikembangkan:
  slide PowerPoint, teks dengan angka otomatis, tampilan HP, peta kabupaten/kota, verifikasi dua langkah, Kesehatan
  Sistem, dan Samakan Tinggi. Ditambah judul "Reset" pada tombol baru di tampilan Inggris, PDF dengan warna baru, dan
  pemeriksaan Safari.
  _The owner chose all seven proposals for one release built without stops, plus three small items._
- **Perubahan / Change:** ketujuh fitur, migrasi `0006` (tiga tabel verifikasi dua langkah), dan perbaikan yang ditemukan
  saat memeriksa: angka heatmap yang menabrak kotak sebelahnya, nama sumbu yang tertutup batang geser, judul pemilih
  angka, tabel slide yang memotong angka, dan pemisah ribuan di slide yang mengikuti pengaturan Windows.
  _The seven features, migration 0006, and fixes found while checking: heatmap figures running into the next box, axis
  names under a scroll bar, the figure picker's lead, slide tables cutting figures, and slide separators that followed
  Windows settings._
- **Persetujuan / Approval:** Pemilik memilih jawaban yang disarankan di dua putaran pertanyaan (`DECISIONS.md`) dan
  mengizinkan rilis langsung. Pilihan kecil yang diambil tanpa bertanya tercatat sebagai sementara.
  _The owner chose the suggested answers in two rounds and allowed the release; small choices made without asking are
  recorded as provisional._
- **Catatan / Notes:** Safari tidak diperiksa, karena WebKit tidak terpasang dan memasangnya butuh unduhan yang belum
  diizinkan.
  _Safari was not checked: WebKit is not installed and installing it needs a download that was not allowed._

## v0.4.1 - 2026-12-24

- **Permintaan / Request:** Pemilik tidak mau verifikasi dua langkah diwajibkan untuk siapa pun, termasuk Admin, dan
  meminta dua usulan yang disimpannya ikut dikerjakan: peta kabupaten/kota yang lebih cepat diperbesar, serta jadwal
  data yang dipulihkan dan tulisan WIB dalam bahasa Inggris.
  _The owner wants two-step verification required for nobody, administrators included, and asked for the two saved
  proposals in the same release._
- **Perubahan / Change:** verifikasi dua langkah menjadi pilihan setiap orang, dengan pengingat yang bisa ditutup untuk
  Admin dan Penyunting; peta diperbesar dan digeser tanpa digambar ulang (sekitar 0,1 detik per langkah, sebelumnya
  0,4 detik atau lebih); data yang dipulihkan kembali diperbarui sesuai jadwalnya; jam dalam bahasa Inggris tertulis
  WIB. Database tidak berubah sejak v0.4.0.
  _Two-step verification is optional, with a reminder that can be closed; the map zooms and moves without a redraw
  (about 0.1 s a step, from 0.4 s or more); a restored dataset refreshes on schedule again; English times read WIB; no
  database change since v0.4.0._
- **Persetujuan / Approval:** Pemilik memilih "Pilihan Setiap Orang", "Sekali, Bisa Ditutup", dan "Ya, Langsung Rilis".
  _The owner chose the suggested answers and allowed the release._
- **Catatan / Notes:** server belum memasang v0.4.0, jadi `update.sh v0.4.1` tetap menjalankan migrasi `0006` dan
  meminta YA serta akun admin MariaDB. Safari dan perangkat sungguhan belum diperiksa.
  _The server never installed v0.4.0, so update.sh v0.4.1 still runs migration 0006 and asks for YA and the MariaDB
  admin; Safari and real devices are not checked._

## v0.4.2 - 2026-12-24

- **Permintaan / Request:** sesudah v0.4.1 peta langsung pindah saat diperbesar. Ditanya apakah gerak halusnya
  dikembalikan sebagai v0.4.2, Pemilik menjawab "Yes, Bring It Back".
  _Since v0.4.1 the maps jumped to a new zoom; asked whether to bring the glide back as v0.4.2, the owner said yes._
- **Perubahan / Change:** +, −, dan Tampilkan Seluruh Indonesia kembali menggeser peta dengan halus sekitar 0,3 detik,
  dengan percepatan yang sama seperti v0.4.0. Peta tidak digambar ulang selama bergerak; browser menggeser gambar yang
  sudah jadi. Kurangi Gerakan tetap membuat peta langsung pindah. Database tidak berubah.
  _The zoom buttons glide the map again for about 0.3 s with v0.4.0's easing, moving the finished picture without a
  redraw; reduced motion still jumps; no database change._
- **Persetujuan / Approval:** Pemilik, 24 Desember 2026 ("Yes, Bring It Back").
  _The owner, 24 December 2026._
- **Catatan / Notes:** saat peta kabupaten/kota diperbesar, peta diam sesaat (0,1 sampai 0,35 detik di laptop uji)
  sebelum bergerak. Gerakannya diukur di Chromium pada 1536, 1920, 768, dan 375 px; Safari, Firefox, dan perangkat
  sungguhan belum diperiksa.
  _Zooming in on the regency map holds 0.1 to 0.35 s before the glide; measured in Chromium at four widths; Safari,
  Firefox and real devices are not checked._

## v0.4.3 - 2026-12-28

- **Permintaan / Request:** tim data melaporkan tabel Daftar Lowongan gagal saat disaring Status Lowongan = Aktif
  ("Illegal mix of collations"). Pemilik juga meminta iFrame di halaman Informasi Pasar Kerja tampil utuh, tanpa gulir.
  _The data team reported the vacancy table failing when filtered on an active status; the owner also asked for the
  frame on the labour-market page to show everything without scrolling._
- **Perubahan / Change:** saringan, pencarian, dan pengecekan sel kosong pada tabel yang membaca view sumber langsung
  memakai susunan huruf kolomnya sendiri. Kode embed Mengikuti Isi di website yang sama mengatur tingginya sendiri walau
  baris skripnya tidak terpasang. Database tidak berubah.
  _Filters, searches and empty-cell checks on live tables use the column's own collation; a same-site auto-height embed
  sizes itself without the script line; no database change._
- **Persetujuan / Approval:** Pemilik, 28 Desember 2026 ("Perbaiki di Aplikasi (Disarankan)", yang menyebut rilis
  v0.4.3, dan "iFrame yang ada sekarang tolong dibuat fit semua").
  _The owner, 28 December 2026._
- **Catatan / Notes:** galatnya ditiru di MariaDB 10.4.32 lokal dengan pesan yang sama persis, lalu dijaga tes
  integrasi. Tinggi iFrame diukur di Chromium pada lebar 343, 900, dan 1.400 piksel. Safari dan halaman yang sudah
  tayang baru bisa diperiksa sesudah server memasang v0.4.3.
  _The error was reproduced word for word on local MariaDB 10.4.32 and is guarded by an integration test; the frame
  height was measured in Chromium at three widths; Safari and the live page wait for the server update._

## v0.5.0 - 2026-12-28

- **Permintaan / Request:** Pemilik ingin tabel Baris Data di halaman publik diatur penyusunnya: batas baris, kolom
  khusus publik, urutan bawaan, sakelar pencarian publik, dan tautan ke iklan asli; juga pilihan Bisa Di-scroll atau Muat
  Semua untuk kode embed. Sesudah melihat ruang kosong besar di halaman publik, Pemilik meminta celahnya ditutup dan
  kartu tabel setinggi isinya. Pemilik juga meminta jalan ke Galeri dari Ruang Kerja, lalu "mau semuanya langsung
  rilis".
  _Editors set what visitors of a public table read; embeds may scroll or fit everything; no gaps, table cards as tall
  as their rows; a way to the gallery from the workspace; release it all at once._
- **Perubahan / Change:** pengaturan baru di panel **Tabel Baris Rinci** (Baris untuk Pengunjung, Kolom untuk
  Pengunjung, Cari di Tabel untuk Publik, Urutan Bawaan, Tautan ke Iklan Asli) yang dijaga API; tautan **Masuk untuk
  Melihat Semua**; pilihan **Muat Semua** per tautan (migrasi `0007`, kolom `share_links.fit_code`); celah bekas tabel
  yang tidak tayang ditutup saat halaman publik disajikan; kartu tabel setinggi isinya dengan tombol halaman yang tidak
  bergeser; tombol **Galeri** di bilah atas dan di menu HP.
  _New table settings enforced by the API, the sign-in link, the per-link fit choice (migration 0007), gaps closed when
  a public page is served, table cards fitting their rows with a pager that stays put, and a Galeri button._
- **Persetujuan / Approval:** Pemilik, 28 Desember 2026: enam butir v0.5.0, "Tutup Celahnya (Disarankan)", "Setinggi
  Isinya (Disarankan)", "Bilah Atas (Disarankan)", dan izin rilis langsung.
  _The owner, 28 December 2026._
- **Catatan / Notes:** pemeriksaan browser di 1536 x 776, 1920 x 1080, 768, dan 375 px, dengan tema terang, gelap, dan
  kontras tinggi, menemukan dua cacat yang lalu diperbaiki dan dijaga tes. Pertama, tombol halaman naik di halaman
  terakhir yang lebih pendek. Kedua, kartu tabel menciut di embed Muat Semua sesudah diurutkan. Halaman sesudah masuk
  diperiksa dengan Edge tanpa layar, lewat skrip yang mengetik kata sandi akun contoh tanpa menampilkannya. Safari
  dan halaman yang sudah tayang menunggu server memasang v0.5.0.
  _The browser check found two defects, now fixed and tested: the pager rose on a shorter last page, and a table card
  shrank in a fitted embed after sorting. Signed-in pages were checked in a headless Edge; Safari and live pages wait
  for the server._

## v0.6.0 - 2026-12-28

- **Permintaan / Request:** Pemilik meminta nomor 6, 11 sampai 16, dan 23 sampai 25 dari daftar kerja 27 nomor untuk
  rilis berikutnya, melewati nomor 7, meminta nomor 18 sampai 22 ditanyakan dengan bahasa awam, dan meminta sisanya
  tetap dicatat. Pemilik juga meminta keterangan untuk filter yang hanya terlihat di penyusun, filter rumus yang disusun
  penyunting sendiri, dan templatnya; bertanya kenapa "Terlalu banyak permintaan" masih muncul padahal sudah ada
  snapshot; lalu meminta semuanya dirilis tanpa menunggu.
  _Items 6, 11 to 16 and 23 to 25 of the to-do list, 7 skipped, 18 to 22 asked in plain words, the rest noted;
  descriptions for filters editors see, formula filters editors build from templates; why "too many requests" still
  shows; release it all without waiting._
- **Perubahan / Change:** keterangan kolom di tanda (i) dengan sakelar **Tampilkan ke Pembaca** (migrasi `0008`, kolom
  `dataset_fields.description_public`); **Buat Filter dengan Rumus** dengan enam templat dan **Lihat Pilihan**; **Contoh
  Rumus**; `HARI_INI()` dan `TANGGAL_ACUAN()`; pilihan **Dihitung per** (`acuan=hari-ini` di alamat); kolom hitungan di
  tabel yang dibaca langsung, dihitung di SQL; jatah tabel terpisah, jawaban yang sudah diketahui tidak memotong jatah,
  dan coba lagi otomatis; tinggi embed dari aplikasi untuk kode yang sudah terpasang; **Peta Wilayah**; perkiraan waktu
  di catatan pembicara; PERLU untuk versi tampilan yang berbeda; Muat Semua tanpa ruang gulir kosong. Di luar git: skrip
  view lowongan dengan kolom bantu berindeks, `pasang.sh --isi-keterangan`, dan `periksa-kabkota.sql`.
  _Column descriptions behind (i) with a readers switch (migration 0008), formula filters from six templates with a
  preview, formula examples, two date functions, the reference choice in the address, calculated columns in live tables
  worked out in SQL, a separate table allowance with free known answers and retries, app heights for installed embed
  codes, Region Map, speaking times in slide notes, a PERLU for differing versions, and no empty scroll in fitted
  embeds; outside git, the vacancy view script with indexed helper columns, the description fill and the regency check._
- **Persetujuan / Approval:** Pemilik, 28 Desember 2026: nomor-nomor di atas, "Kerjakan 13 Juga (Disarankan)", jawaban
  tujuh putaran pertanyaan (`DECISIONS.md`), dan izin unduhan browser uji.
  _The owner, 28 December 2026._
- **Catatan / Notes:** pemeriksaan di Chromium pada 1536 x 776, 1920 x 1080, 768, dan 375 px, dengan tema terang, gelap,
  dan kontras tinggi, menemukan tiga cacat yang lalu diperbaiki dan dijaga tes. Pertama, dialog tayang tidak menawarkan
  versi baru sesudah keterangan kolom berubah. Kedua, kata pilihan templat menjadi Inggris di layar berbahasa Inggris.
  Ketiga, Muat Semua menyisakan ruang gulir kosong di bingkai situs lain. Firefox dan WebKit dari Playwright diunduh ke
  D: tetapi diblokir Smart App Control Windows, lalu dihapus; Safari, Firefox, dan perangkat sungguhan menunggu Pemilik.
  _The Chromium check found three defects, now fixed and tested: no new version offered after a description change,
  template words turning English on English screens, and an empty scroll in fitted frames on other sites. Playwright's
  Firefox and WebKit were blocked by Windows Smart App Control and deleted; Safari, Firefox and real devices wait for
  the owner._

## v0.7.0 - 2026-12-29

- **Permintaan / Request:** sesudah memasang v0.6.0, Pemilik meminta bagian Panduan yang hanya tampil setelah masuk
  untuk tim data, yang kebanyakan menyusun dashboard dengan AI: database yang dipakai dan cara memakainya lagi, berkas
  Markdown yang bisa diunduh dan diberikan ke AI untuk membuat dashboard yang siap diimpor, perbandingan dengan Tableau,
  dan usulan lain yang memudahkan. Pemilik juga meminta gambar langkah demi langkah di seluruh Panduan, karena tulisan
  saja masih membingungkan.
  _A signed-in guide part for the data team, who mostly build dashboards with AI: the databases, a Markdown kit to hand
  to an AI, a Tableau comparison and other helps; plus step-by-step pictures across the whole guide._
- **Perubahan / Change:** bagian **Untuk Tim Data** (`#tim-data`) dengan **Paket untuk AI** (enam berkas `.md`, atau satu
  `.zip`, dibuat di browser), **Templat Awal per Bagian** (unduhan tanpa gambar, `?pictures=0`), **Memperbarui Dashboard
  dengan AI** (**Perbarui dari Berkas**, `POST .../from-file/preview` dan `.../from-file` dengan `base_version`, entri
  riwayat `UPDATE_FROM_FILE`), **Bila Impor Ditolak** (cara membetulkan setiap masalah dan **Salin Pesan Galat**), **Dari
  Tableau ke DashBoard**, **Daftar Periksa Sebelum Tayang**, dan **Database dan Akun** khusus Admin (`GET
  /admin/databases`, tanpa kata sandi). Gambar di langkah-langkah Panduan dalam dua bahasa, dibuat dengan `npm run
  guide:pictures` dari database sementara berisi data karangan, dengan tampilan besar yang bisa digeser. Tanpa migrasi.
  _The data team part with the kit, starter templates, updating from a file (preview and update with a base version,
  logged), import problems with fixes and one copy button, the Tableau comparison, the checklist and an admin-only
  database list without passwords; step pictures in both languages made by a script from a temporary made-up database,
  with an enlarged view; no migration._
- **Persetujuan / Approval:** Pemilik, 29 Desember 2026: "Admin dan Penyunting", "Boleh, Setelah Masuk Saja", "Satu
  Gambar per Langkah", keempat tambahan, "Ikut Bahasa Layar", dan "Langsung Rilis" (`DECISIONS.md`). `AGENTS.md` bagian
  4 dilonggarkan untuk kata AI di bagian yang hanya tampil setelah masuk.
  _The owner, 29 December 2026; AGENTS.md section 4 loosened for the word AI in the signed-in part._
- **Catatan / Notes:** `npm run check` (1.340 tes) dan `npm run test:integration` (149 tes) lolos. Pemeriksaan di Edge
  tanpa layar pada 1536 x 776, 1920 x 1080, 768, dan 375 px, dengan tema terang, gelap, dan kontras tinggi, sebagai
  pengunjung, Penyunting, dan Admin: tanpa geser ke samping, semua gambar termuat, tampilan besar bisa dipakai dengan
  tombol dan papan ketik, dan setiap orang melihat bagian yang benar. Satu cacat lama diperbaiki: tautan judul bagian di
  daftar isi hanya 32 px di layar sentuh, kini 44 px, sedangkan dengan mouse tampilannya tetap. Ada 122 gambar (61 per
  bahasa, bukan 57 seperti perkiraan awal), sekitar 6 MB, dan semuanya dilihat satu per satu. Pemotretan pertama gagal
  acak karena server pengembangan memuat ulang halaman setiap kali gambar baru tertulis (`LESSONS.md`). Kolom tanggal
  di gambar tampil "dd-----yyyy" karena mengikuti format Windows, dan gambar Inggris tetap memuat judul utama serta isi
  data contoh berbahasa Indonesia, seperti aplikasinya.
  _Both checks pass (1,340 and 149 tests). The headless Edge check at four sizes and three themes as visitor, editor and
  admin found no sideways scroll, every picture loading, a viewer usable by buttons and keys, and the right parts for
  each person; one old defect was fixed: the part links in the contents list were 32 px on touch screens, now 44 px,
  unchanged with a mouse. 122 pictures (61 per language, not the 57 first estimated), about 6 MB, each looked at. The
  first run failed at random because the dev server reloaded pages whenever a picture was written (LESSONS.md). Date
  fields in the pictures show "dd-----yyyy" after the Windows format, and English pictures keep the main Indonesian
  titles and sample texts, as the app does._

## v0.7.1 - 2027-01-02

- **Permintaan / Request:** saat daftar rencana disusun, tabel Daftar Lowongan di situs ternyata punya dua kolom Tautan
  Lowongan, dan yang kedua kosong. Pemilik ditanya apakah diperbaiki sekarang sebagai v0.7.1, lalu menjawab "Perbaiki
  sekarang".
  _While the open plans were being listed, the vacancy table on the site turned out to show the Tautan Lowongan column
  twice, the second one empty; asked whether to fix it now as v0.7.1, the owner said yes._
- **Perubahan / Change:** tabel yang dibaca langsung dari sumber menampilkan satu kolom untuk setiap nama. Kolom
  hitungan kosong yang hanya memberi nama pada kolom sumber tidak ikut tampil, sedangkan kolom hitungan yang rumusnya
  berisi menggantikan kolom sumber yang bernama sama. Tanpa migrasi.
  _Live tables show one column of each name: an empty calculated column that only names a source column stays out, and
  one whose formula says something takes the source column's place; no migration._
- **Persetujuan / Approval:** Pemilik, 2 Januari 2027 ("Perbaiki sekarang").
  _The owner, 2 January 2027._
- **Catatan / Notes:** cacatnya dibawa v0.6.0, saat kolom hitungan mulai tampil di tabel langsung, dan lolos karena data
  karangan untuk pemeriksaannya tidak punya kolom seperti itu. Cacatnya ditiru dulu di tes, lalu diperbaiki. `npm run
  check` (1.341 tes) dan `npm run test:integration` (150 tes) lolos. Di browser, tabel karangan yang susunannya sama
  dengan di server menampilkan 16 kolom tanpa kolom dobel pada 1536 x 776, 1920 x 1080, 768, dan 375 px, dan **Lihat
  Iklan** mengarah ke alamat iklannya. Situsnya baru bisa diperiksa sesudah server memasang v0.7.1.
  _v0.6.0 brought the defect when calculated columns reached live tables; the made-up data of that check had no such
  column. Tests reproduced it first; both checks pass (1,341 and 150 tests). A made-up table shaped like the server's
  showed 16 columns, none twice, at four sizes, and the ad link points to its address; the site itself waits for the
  server update._

## v0.8.0 - 2027-01-02

- **Permintaan / Request:** Pemilik mendapat jawaban soal "Grafik khusus di satu kotak". Kebutuhannya: staf daerah,
  misalnya Disnaker Depok, memfilter dashboard, lalu ingin mengunduh yang sudah difilter maupun yang asli. Pemilik juga
  meminta sisa celah penyamaran data orang dibetulkan.
  _The owner learned what the "single-chart box" request meant: local staff filter a dashboard and want to download it
  both as filtered and as it was; they also asked to close the remaining masking gaps._
- **Perubahan / Change:** menu **Unduh** menawarkan **Sesuai Filter** atau **Asli** begitu ada yang difilter, di
  dashboard, menu setiap grafik, cerita data, dan embed. Nama berkas menyebut filternya, Atur Ulang di cerita data
  kembali ke pilihan penyusunnya, dan menu di dekat tepi bawah layar membuka ke atas. Ruang kosong bekas tabel baris
  rinci di PNG dan PDF ditutup. Panduan mendapat satu langkah dan satu gambar baru. Hanya tampilan web yang berubah,
  tanpa migrasi.
  _The download menu offers As Filtered or Original once something is filtered, everywhere; file names carry the
  choices, Reset in a story returns to its author's choices, menus near the bottom open upwards, the detail-row gap in
  PNG and PDF is closed, and the guide has a new step with its picture. Only the web app changed; no migration._
- **Persetujuan / Approval:** empat jawaban Pemilik, 2 Januari 2027: "Sakelar di Atas Menu", "Seperti Pertama Dibuka",
  "Tetap Tidak Ikut" (baris Daftar Lowongan), dan "Biarkan, Angka Tetap Riil" (penyamaran). Yang terakhir membatalkan
  pembetulan celahnya, sesudah akibatnya bagi orang yang masuk dijelaskan dengan contoh.
  _Four answers by the owner: a switch above the menu, original means as first opened, vacancy rows stay out, and the
  masking stays as it is with real figures, which called off the fix once its effect on signed-in people was explained
  with an example._
- **Catatan / Notes:** `npm run check` (1.364 tes) lolos. `npm run test:integration` tidak diulang, karena API dan
  database tidak berubah. Dengan data karangan, 29 berkas (PNG, PDF, slide, Excel, CSV; sesuai filter dan asli) dibuka
  satu per satu, dan angka Excel-nya sama dengan jawaban server untuk pilihan yang sama. Menunya dilihat pada 1536 x
  776, 1920 x 1080, 768, dan 375 px dalam tema terang, gelap, dan kontras tinggi. Sebelum tag dipasang, pemeriksaan
  ulang menemukan daftar filter di kanan layar HP masih membuka ke bawah, dan itu dibetulkan (`LESSONS.md`). Safari,
  Firefox, dan HP sungguhan belum diperiksa, dan slide-nya kali ini dibaca dengan skrip, tidak dibuka di PowerPoint.
  _The check passes (1,364 tests); the integration tests were not run again, as neither the API nor the database
  changed. 29 files made from sample data were opened one by one, and every Excel figure matched the server's answer for
  the same choices. The menu was seen at four sizes in three themes. A last check before the tag found that filter
  lists at the right of a phone still opened downwards, which was fixed (LESSONS.md). Safari, Firefox and real phones
  remain unchecked, and the slides were read by a script this time, not opened in PowerPoint._
