# Keputusan / Decisions

Diambil 19 Desember 2026 saat membangun tahap pertama. Yang belum disetujui Pemilik ada di `HANDOFF.md`.
_Taken on 19 December 2026 while building the first stage. What the owner has not approved yet is in HANDOFF.md._

## Data dan Privasi / Data and Privacy

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Grafik dihitung dari salinan data di server, bukan dari database sumber setiap kali halaman dibuka. _Charts come from a snapshot, not the live database._ | Satu grafik langsung dari tabel jutaan baris butuh 4 sampai lebih dari 30 detik; satu halaman dari salinan 0,1 sampai 0,35 detik. _Seconds instead of half a minute._ |
| Data baru yang barisnya berkurang 10% atau lebih ditahan sampai disetujui. _A much smaller snapshot waits for approval._ | Data yang terkirim sebagian tidak sempat tampil ke publik. _Half a delivery never reaches the public._ |
| Kelompok kecil disamarkan, juga di pilihan saringan; kolom pribadi tidak pernah disimpan. _Small groups are masked, personal columns never stored._ | Angka kecil bisa menunjuk satu orang (UU PDP). _A small figure can point at one person._ |
| Baris rinci hanya dengan izin, keperluan tertulis, dan masa berlaku; tidak pernah di halaman publik. _Detail rows need permission and a purpose._ | Pimpinan tetap bisa melihatnya, dan selalu tercatat siapa membuka apa. _Leaders can look; access is recorded._ |
| Hanya data berstatus TERBUKA yang boleh tayang; data baru selalu mulai TERBATAS. _Only open datasets may be public._ | Lupa mengatur tidak berakibat bocor. _Forgetting a setting leaks nothing._ |
| Sumber baru berupa MariaDB, CSV, dan Excel. _MariaDB, CSV and Excel first._ | Itu yang dipakai sekarang; lainnya menyusul bila ada kebutuhannya. _That is what is in use today._ |

## Penayangan / Publishing

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Penyunting mengajukan satu versi; Admin menyetujui, menolak dengan catatan, atau mematikan kapan saja. _Editors request, admins decide._ | Sesuai keputusan Pemilik, dan perubahan berikutnya tidak tampil sebelum disetujui lagi. _Later changes wait for a new approval._ |
| Setiap Simpan membuat versi utuh. _Every save is a complete version._ | Versi lama bisa dikembalikan dan halaman publik tidak berubah diam-diam. _Old versions can return; public pages never change silently._ |
| Penggunaan dihitung per hari dan per situs, tanpa data pengunjung. _Usage per day and site, nothing about visitors._ | Cukup untuk menilai manfaat dan tidak mengumpulkan data pribadi. _Enough to judge use without personal data._ |

## Iframe

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Susunan mengikuti lebar wadah (12, 8, atau 4 kolom) dan tingginya dikirim ke halaman pemasang lewat `embed.js`. _Layout follows the container; the frame reports its height._ | Tidak ada ruang kosong atau gulungan ganda di situs mana pun. _No blank space and no double scrollbars._ |
| Setiap tautan punya daftar situs yang boleh memasangnya. _Each link lists the sites that may embed it._ | Dashboard tidak bisa dipasang di situs yang tidak dikenal. _Unknown sites cannot show it._ |

## Penyusun / Editors

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Grafik dibuat dengan memilih dari panel, bukan menyeret kolom. _Choosing from a panel instead of dragging fields._ | Lebih mudah dipelajari, dan bisa dipakai dengan papan ketik maupun layar sentuh. _Easier to learn; works with keyboard and touch._ |
| Susunan tablet dan HP mengikuti susunan laptop. _Tablet and phone layouts follow the laptop layout._ | Penyunting cukup menyusun satu kali. _One layout to maintain._ |
| Peta memakai kotak sama besar untuk 38 provinsi. _A tile map of the 38 provinces._ | DKI Jakarta terbaca semudah Papua, dan tidak ada soal izin pakai peta. _Small provinces stay readable; no map licence needed._ |
| Paling banyak delapan warna, sisanya "Lainnya"; warna mengikuti nama, bukan urutan. _Eight colours at most; colour follows the name._ | Tetap terbaca oleh orang buta warna, dan warna tidak berpindah saat disaring. _Readable with colour blindness; colours never jump._ |
| PNG, PDF, Excel, dan CSV dibuat di browser. _Files are made in the browser._ | Server tidak terbebani dan isinya sama dengan yang sedang dilihat. _No load on the server; files match the screen._ |

## Teknologi / Technology

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Susunan kode dan cara pasang sama dengan Testboard (React, Hono, MariaDB). _Same code and hosting as Testboard._ | Permintaan Pemilik, dan tim cukup mempelajari satu pola. _The owner's request; one pattern to learn._ |
| Grafik memakai Apache ECharts. _Charts use Apache ECharts._ | Gratis, lengkap, dan hanya diunduh saat ada grafik. _Free, complete, loaded only when needed._ |
| Halaman publik disajikan server aplikasi. _Public pages are served by the app server._ | Pratinjau tautan memuat judul yang benar dan daftar situs iframe berlaku per dashboard. _Correct link previews and per-dashboard embed rules._ |
| API di port 8790, hanya dari dalam server. _The API listens on loopback port 8790._ | Berdampingan dengan Testboard dan tidak bisa dijangkau langsung dari internet. _Runs beside Testboard, unreachable from outside._ |
