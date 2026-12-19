# Keputusan / Decisions

Jangan mengubah keputusan tanpa persetujuan Pemilik; tambahkan yang baru di bagiannya.
_Never reverse a decision without the owner; add new ones to their section._

## Diputuskan Pemilik, 19 Desember 2026 / Decided by the Owner, 19 December 2026

- Satu database bernama `dashboard`; pola kode dan hosting sama dengan Testboard.
  _One database called dashboard; the same code and hosting pattern as Testboard._
- Tim database menyiapkan datanya dan alat ini hanya membaca; Excel dan CSV tetap bisa diunggah.
  _The database team prepares the data, this tool only reads it; Excel and CSV uploads stay possible._
- Akun sendiri dengan tiga peran: Admin, Penyunting, dan Pembaca. Publik tidak perlu masuk.
  _Its own accounts with three roles; the public needs none._
- Penyunting menekan Ajukan Tayang; Admin yang menyalakan dan mematikan.
  _Editors request; admins switch things on and off._
- Halaman depan publik berupa galeri. Iframe harus menyesuaikan wadahnya. Fiturnya paling sedikit sama dengan dashboard
  yang sekarang di Tableau Public.
  _A public gallery, iframes that fit their container, and at least the features of the present Tableau dashboards._
- Pimpinan boleh melihat baris data selama bukan data pribadi.
  _Leaders may see detail rows as long as they are not personal data._

Keputusan di bawah ini diambil saat membangun versi 0.1.0, atas permintaan Pemilik untuk memilih sendiri lalu
melaporkannya. Yang masih menunggu jawaban Pemilik ada di `HANDOFF.md`.
_The decisions below were taken while building 0.1.0, because the owner asked for choices to be made and reported. What
still waits for an answer is in HANDOFF.md._

## Data dan Privasi / Data and Privacy

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Grafik dihitung dari salinan data di server, bukan dari database sumber setiap kali halaman dibuka. _Charts come from a snapshot, not the live database._ | Satu grafik langsung dari tabel jutaan baris butuh 4 sampai lebih dari 30 detik; satu halaman dari salinan 0,1 sampai 0,35 detik. _Seconds instead of half a minute._ |
| Data baru yang barisnya berkurang 10% atau lebih ditahan sampai disetujui. _A much smaller snapshot waits for approval._ | Data yang terkirim sebagian tidak sempat tampil ke publik. _Half a delivery never reaches the public._ |
| Kelompok kecil disamarkan, juga di pilihan saringan; kolom pribadi tidak pernah disimpan. _Small groups are masked, personal columns never stored._ | Angka kecil bisa menunjuk satu orang (UU PDP). _A small figure can point at one person._ |
| Baris rinci hanya dengan izin, keperluan tertulis, dan masa berlaku; tidak pernah di halaman publik. _Detail rows need permission and a purpose._ | Pimpinan tetap bisa melihatnya, dan selalu tercatat siapa membuka apa. _Leaders can look; access is recorded._ |
| Hanya data berstatus TERBUKA yang boleh tayang; data baru selalu mulai TERBATAS. _Only open datasets may be public._ | Lupa mengatur tidak berakibat bocor. _Forgetting a setting leaks nothing._ |
| Sumber baru berupa MariaDB, CSV, dan Excel. _MariaDB, CSV and Excel first._ | Itu yang dipakai sekarang; lainnya menyusul bila ada kebutuhannya. _That is what is in use today._ |
| Nama dan nomor narahubung dihitung sebagai data pribadi. _Contact persons count as personal data._ | Tetap menunjuk satu orang walaupun tertulis di lowongan. _They still point at one person._ |
| Isi kolom yang ditulis dengan huruf besar semua dirapikan, dengan nama provinsi resmi. _Values in capitals are tidied with the official province names._ | Nama wilayah dari beberapa sumber harus satu bentuk di grafik dan saringan. _One spelling on charts and filters, whatever the source writes._ |
| Yang dihapus disimpan 30 hari, berkasnya 7 hari lagi; catatan masuk 90 hari. _Trash for 30 days, files for 7 more, sign-in attempts for 90._ | Cukup untuk membatalkan kekeliruan tanpa menumpuk data. _Long enough to undo a mistake._ |

## Penayangan / Publishing

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Penyunting mengajukan satu versi; Admin menyetujui, menolak dengan catatan, atau mematikan kapan saja. _Editors request, admins decide._ | Sesuai keputusan Pemilik, dan perubahan berikutnya tidak tampil sebelum disetujui lagi. _Later changes wait for a new approval._ |
| Setiap Simpan membuat versi utuh. _Every save is a complete version._ | Versi lama bisa dikembalikan dan halaman publik tidak berubah diam-diam. _Old versions can return; public pages never change silently._ |
| Admin bisa bekerja di semua ruang kerja, tetapi hanya Admin Utama yang mengangkat dan mencabut Admin. _Admins work everywhere; only the main admin appoints admins._ | Satu Admin tidak bisa mengeluarkan Admin lain. _No admin can push out another._ |
| Penggunaan dihitung per hari dan per situs, tanpa data pengunjung. _Usage per day and site, nothing about visitors._ | Cukup untuk menilai manfaat dan tidak mengumpulkan data pribadi. _Enough to judge use without personal data._ |

## Iframe

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Susunan mengikuti lebar wadah (12, 8, atau 4 kolom) dan tingginya dikirim ke halaman pemasang lewat `embed.js`. _Layout follows the container; the frame reports its height._ | Tidak ada ruang kosong atau gulungan ganda di situs mana pun. _No blank space and no double scrollbars._ |
| Setiap tautan punya daftar situs yang boleh memasangnya. _Each link lists the sites that may embed it._ | Dashboard tidak bisa dipasang di situs yang tidak dikenal. _Unknown sites cannot show it._ |
| Bahasa dan tema bisa ditetapkan lewat `?bahasa=` dan `?tema=`. _Language and theme can be set in the address._ | Iframe menyatu dengan halaman pemasangnya. _The frame matches the page around it._ |

## Penyusun / Editors

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Grafik dibuat dengan memilih dari panel, bukan menyeret kolom. _Choosing from a panel instead of dragging fields._ | Lebih mudah dipelajari, dan bisa dipakai dengan papan ketik maupun layar sentuh. _Easier to learn; works with keyboard and touch._ |
| Susunan tablet dan HP mengikuti susunan laptop. _Tablet and phone layouts follow the laptop layout._ | Penyunting cukup menyusun satu kali. _One layout to maintain._ |
| Peta memakai kotak sama besar untuk 38 provinsi. _A tile map of the 38 provinces._ | DKI Jakarta terbaca semudah Papua, dan tidak ada soal izin pakai peta. _Small provinces stay readable; no map licence needed._ |
| Paling banyak delapan warna, sisanya "Lainnya"; warna mengikuti nama, bukan urutan. _Eight colours at most; colour follows the name._ | Tetap terbaca oleh orang buta warna, dan warna tidak berpindah saat disaring. _Readable with colour blindness; colours never jump._ |
| PNG, PDF, Excel, dan CSV dibuat di browser, selalu dengan warna terang. _Files are made in the browser, always in light colours._ | Server tidak terbebani, isinya sama dengan yang dilihat, dan hasil cetaknya terbaca. _No load on the server; files match the screen and print well._ |
| Angka di grafik batang dan garis tidak tampil bila tidak diminta penyunting. _Figures on bars and lines are off until an editor asks._ | Angka yang berdesakan sulit dibaca; nilainya selalu ada di keterangan kursor dan tabel. _Crowded figures are hard to read._ |

## Teknologi / Technology

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Susunan kode dan cara pasang sama dengan Testboard (React, Hono, MariaDB). _Same code and hosting as Testboard._ | Permintaan Pemilik, dan tim cukup mempelajari satu pola. _The owner's request; one pattern to learn._ |
| Grafik memakai Apache ECharts. _Charts use Apache ECharts._ | Gratis, lengkap, dan hanya diunduh saat ada grafik. _Free, complete, loaded only when needed._ |
| Halaman publik disajikan server aplikasi. _Public pages are served by the app server._ | Pratinjau tautan memuat judul yang benar dan daftar situs iframe berlaku per dashboard. _Correct link previews and per-dashboard embed rules._ |
| API di port 8790, hanya dari dalam server. _The API listens on loopback port 8790._ | Berdampingan dengan Testboard dan tidak bisa dijangkau langsung dari internet. _Runs beside Testboard, unreachable from outside._ |
| Pemasangan diuji di Linux kosong lewat GitHub setiap rilis, dengan data karangan. _Every release is installed on an empty Linux machine on GitHub, with made-up data._ | Kekeliruan skrip ketahuan sebelum sampai ke server, dan tanpa biaya karena repo-nya publik. _Faults show before they reach the server; free for a public repo._ |
| Header HSTS tidak dikirim aplikasi. _The application sends no HSTS header._ | Berlaku untuk seluruh domain yang dipakai bersama website lain, jadi diatur di domainnya. _It covers the whole shared domain._ |
| Dokumen rancangan awal dan folder `internal/` tidak masuk repo. _The first blueprint and internal/ stay out of the repo._ | Repo-nya publik, sedangkan isinya menyebut sistem internal. _The repo is public and they describe internal systems._ |
