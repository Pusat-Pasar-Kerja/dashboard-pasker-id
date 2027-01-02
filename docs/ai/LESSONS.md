# Pelajaran / Lessons

Jebakan teknis yang ditemukan di proyek ini, beserta solusinya.
_Technical traps found in this project, and their fixes._

## Tampilan / Interface

- **`i18n` dari `useTranslation()` adalah objek baru setiap kali bahasa berganti.** Bila dipakai sebagai syarat efek,
  efeknya berputar terus. Pakai `useI18n()` dari `i18n/use-locale.ts`.
  _The i18n object of useTranslation() is new after every language change and makes effects loop; use useI18n()._
- **Keterangan tombol yang tidak terlihat tetap melebarkan halaman.** Keterangan (`::after`) di bawah tombol paling kanan
  membuat halaman lebih lebar dari iframe-nya. Yang terakhir dirapatkan ke kanan.
  _An invisible tooltip still widens the page; align the last one to the right._
- **Warna teks di tema gelap diatur di token `--text-color-*`.** Tailwind 4 membacanya lebih dulu daripada `--color-*`
  untuk kelas `text-*`, jadi tidak perlu mengganti kelasnya satu per satu.
  _Dark text colours belong in the --text-color-* tokens, which Tailwind 4 reads first._
- **`sr-only` yang diberi `px-4 py-2` tetap memakan tempat.** Beri awalan `focus:` pada jaraknya.
  _Padding gives an sr-only element a box again; prefix it with focus:._
- **`fieldset` butuh `min-w-0`,** kalau tidak isinya yang panjang melebarkan halaman di HP.
  _A fieldset needs min-w-0, or long content widens the page on phones._
- **`getBoundingClientRect()` mengembalikan ukuran yang tampak, termasuk `transform: scale()` di atasnya.** Embed Muat
  Semua menggambar seluruh halaman lebih kecil, jadi kartu yang mengukur tingginya dengan cara itu melapor terlalu pendek
  dan menciut menimpa kartu di bawahnya (terlihat sesudah mengurutkan tabel). Ukur dengan `layoutHeight()` di
  `board/measure.ts` atau `offsetHeight`. `ResizeObserver` juga tidak berbunyi saat skala berubah.
  _getBoundingClientRect() returns the drawn size, scaling included; a fitted embed made cards report too little and
  shrink over the next one; measure with layoutHeight() or offsetHeight; ResizeObserver does not fire on a scale change._
- **Kartu yang tingginya tetap tidak menahan isi di dalamnya.** Halaman terakhir tabel yang lebih pendek tetap membuat
  tombol halaman naik walau kartunya tidak memendek. Area barisnya sendiri harus menahan tinggi terbesarnya (`HeldRows`
  di `board/RowsItem.tsx`).
  _A card that keeps its height does not hold what is inside; the rows themselves must keep their tallest, or the pager
  rises on a shorter last page._
- **Penyimpanan browser bisa melempar galat di dalam iframe website lain.** Selalu lewat `lib/storage.ts`.
  _Browser storage can throw inside a third-party iframe; always go through lib/storage.ts._
- **Editor halaman sering membuang baris `<script>` dari kode embed.** Di website yang sama, iframe bisa mengatur
  tingginya sendiri lewat `window.frameElement` (`lib/own-frame.ts`). Elemen itu milik dokumen lain, jadi periksa
  `localName`, bukan `instanceof HTMLIFrameElement`. Di website lain nilainya `null`, dan `embed.js` tetap dibutuhkan.
  _Page editors often strip the script line; on the same origin the frame sizes itself through window.frameElement,
  checked by localName because the element belongs to the other document; other sites still need embed.js._
- **Teks berukuran px tidak ikut membesar** saat Ukuran Teks diubah, dan titik ganti susunan dalam px tidak tahu teksnya
  membesar. Pakai rem, dan bagi lebarnya dengan ukuran teks seperti di `board/Canvas.tsx`.
  _Text in px ignores the reader's text size, and so do breakpoints in px; use rem and divide the width by the text size._
- **Tombol di dalam `Popover` ikut lebar pembungkusnya.** Beri `rootClass` bila harus mengisi barisnya.
  _A button inside Popover is as wide as its wrapper; use rootClass to let it fill the row._
- **Menggeser halaman saat menu terbuka memindahkan kursor ke salah satu pilihannya.** Klik dua kali pada tombolnya lalu
  menjalankan pilihan itu. `Popover` membuka ke atas bila ruang di bawahnya kurang, jadi kursor tetap di tombolnya.
  _Scrolling the page under an open menu puts the pointer on one of its choices, and a double click runs it; the popover
  opens upwards instead, so the pointer stays on the button._
- **Di HP, `window.innerHeight` ikut membesar selama ada yang menjulur ke samping.** Browser mengecilkan halamannya
  dulu, jadi panel yang belum digeser membuat layar 812 piksel terbaca 1126. Ukur dengan `clientHeight` dan
  `clientWidth` milik `document.documentElement`, yang tetap. Jendela laptop yang disempitkan tidak menunjukkannya;
  pakai emulasi HP.
  _On phones window.innerHeight grows while something sticks out at the side, as the browser shrinks the page first; an
  812 px screen read 1126. Measure with document.documentElement.clientHeight and clientWidth, and test with phone
  emulation, as a narrow laptop window does not show it._
- **Halaman publik tidak mengenal nama data.** `content/bundle.ts` mengganti nama setiap data dengan label sumbernya, jadi
  judul yang memakai nama data berbunyi "Baris Rinci Data contoh, bukan angka resmi". Halaman publik memakai judul umum.
  _The public bundle swaps each dataset's name for its source label; public titles use a general wording._
- **Tema bawaan aplikasi adalah terang, bukan mengikuti perangkat,** jadi meniru `prefers-color-scheme` tidak mengubah
  apa pun. Untuk memeriksa tema gelap, isi `dp.a11y` di penyimpanan browser, lalu kosongkan lagi.
  _The default theme is light, not the device's, so emulating prefers-color-scheme changes nothing; set dp.a11y in
  storage to check the dark theme, then clear it._
- **Salinan jendela yang sedang menghilang tidak boleh mengisi kolom berkas.** `leaveCopy` di `components/ui/exit.ts`
  menyalin isi kolom ke salinannya; browser menolak nama berkas yang ditulis ke kolom berkas, sehingga penyusun gagal
  ditampilkan setelah **Unggah dan Pakai**. Kolom berkas dilewati.
  _A closing copy must not fill a file field: browsers refuse a file name written into it, which broke the editor after
  an upload; file fields are skipped._
- **Mengganti `--color-brand-*` di satu elemen tidak mengganti `--text-color-brand-*`.** Token teks dihitung di `:root`
  dari `var(--color-brand-*)`, jadi turunannya tetap biru. `board/board-look.ts` mengisi keduanya di elemen dashboard.
  _Overriding --color-brand-* on an element leaves --text-color-brand-* blue, because :root resolved them; board-look.ts
  sets both on the dashboard's element._
- **Yang tidak terlihat tetap bisa melebarkan kotak bergulir.** Bulatan pengubah ukuran di kanvas penyusun menonjol 6
  piksel di luar kotaknya walaupun tersembunyi, sehingga ruang tepi 4 piksel membuat kanvas bergeser 2 piksel ke samping.
  Ruang tepinya kini 8 piksel.
  _Hidden resize handles stand 6 px out and scrolled the editor canvas sideways; its padding is now 8 px._
- **`Intl` menulis zona Jakarta "WIB" dalam bahasa Indonesia, tetapi "GMT+7" dalam bahasa Inggris.**
  `formatDateTime()` di `lib/format.ts` mengganti bagian zonanya dengan "WIB" untuk kedua bahasa.
  _Intl names the Jakarta zone WIB in Indonesian but GMT+7 in English; formatDateTime() writes WIB for both._
- **`transform: scale()` tidak mengecilkan ruang tata letak.** Kotak gulir di sekelilingnya tetap bisa digulir sejauh
  tinggi aslinya, jadi embed Muat Semua menampilkan batang gulir walau isinya sudah muat. Bungkus isi yang diperkecil
  dengan kotak setinggi hasil skalanya dan `overflow: hidden` (`pages/FitBox.tsx`).
  _A transform keeps the full layout size, so the scroll box around a fitted embed scrolled into empty space; wrap the
  scaled content in a box as tall as the scaled height with overflow hidden._
- **Kata yang menjadi isi data jangan mengikuti bahasa layar.** Templat rumus menulis kata pilihan seperti "Aktif" ke
  dalam rumus, jadi kata itu menjadi nilai data dan pilihan filter di kedua bahasa. Ambil kata itu dengan
  `i18n.getFixedT('id')`, bukan `t()`.
  _Words that become data values must not follow the screen language; take them with i18n.getFixedT('id')._
- **Di mode Atur penyusun dashboard, kontrol di dalam kartu tidak bisa diklik.** Untuk mencoba tanda (i), filter, atau
  tabel seperti anggota, buka **Lihat Hasil**.
  _In the editor's Arrange mode controls inside cards ignore clicks; use View Result to try them as a member._
- **Folder `public/panduan` bentrok dengan rute `/panduan`.** Isinya menjadi folder `dist/panduan` yang bernama sama
  dengan rute itu, sehingga server web bisa melayani folder itu, bukan halaman Panduan. Gambar Panduan disimpan di
  `src/guide/pictures` dan diambil lewat `import.meta.glob`, sehingga namanya ikut berganti setiap gambarnya berubah.
  _A public/panduan folder clashes with the /panduan route; guide pictures live in src/guide/pictures and come through
  import.meta.glob with hashed names._
- **Bagian yang baru muncul setelah masuk tidak bisa dituju tautan `#bagian` sejak awal.** `useHashScroll(ready)`
  menunggu sampai bagian itu ada.
  _A part that appears only after signing in is not there when the page opens; useHashScroll(ready) waits for it._

## Grafik / Charts

- **ECharts 6, `outerBoundsMode: 'same'`** menambah ruang setengah lebar nama terakhir di kanan. Pakai `outerBounds`
  dengan tepi kanan sendiri.
  _It adds room on the right for half the last label; use outerBounds with its own edge._
- **`label.offset` diabaikan bila ada `labelLayout`.** Geser lewat `labelLayout.dy`.
  _label.offset is ignored next to labelLayout; use labelLayout.dy._
- **Heatmap butuh `visualMap`** walaupun disembunyikan.
  _A heatmap needs a visualMap, even a hidden one._
- **`hideOverlap` tidak menjaga nama di tepi,** jadi nama periode terakhir bisa terpotong. Jarak nama periode dipilih sendiri
  di `periodNames()`.
  _hideOverlap does not protect names at the edge; periodNames() chooses their distance._
- **Warna kunci yang sudah sangat gelap (Arang, terang) atau sangat terang (Kuning Emas, gelap) membuat dua kelas peta
  terakhir hampir sama.** `rampColors()` mendorong ujungnya sampai 1,5:1 dari warna kuncinya, dan Arang tumbuh dari
  kelabu batu. `map-colors.test.ts` menjaga jarak setiap kelas.
  _A key colour near the far end leaves the last map classes alike; rampColors() pushes the end to 1.5:1 and Arang grows
  from slate._
- **`forTheme()` menukar warna yang dikenal dengan langkah temanya.** Kuning emas gelap `#eab308` menjadi `#a16207` di
  tema terang, jadi tes untuk kode warna buatan sendiri memakai warna di luar daftar.
  _forTheme() swaps a known colour for its step in the theme, so tests of typed codes use colours outside the list._
- **Bentuk singkat angka bisa lebih lebar dari bentuk lengkapnya** ("172,8 rb" lawan "172.800"), dan bisa berbunyi
  "0 jt" untuk 0,45 juta. `fittingFigure()` mengukur keduanya dan tidak pernah memilih bentuk yang terbaca nol.
  _A short figure can be wider than the full one and can read "0 jt" for 0.45 million; fittingFigure() measures both and
  never picks one that reads zero._
- **Batang geser mengambil tempat dari kotaknya.** Grafik yang lebih lebar dari kartunya digambar setinggi kartu, jadi
  batang geser di bawah menutupi nama sumbu. `besideScrollBar()` mengurangi tebal batang geser, yang nol di HP karena
  batangnya melayang.
  _A scroll bar takes room from its box and covered the axis names; besideScrollBar() subtracts its thickness, which is
  zero on phones._
- **Format angka grafik PowerPoint mengikuti pengaturan Windows.** Kode `#,##0` ditulis "5,382" di Windows berbahasa
  Inggris. Label slide ditulis sebagai teks per titik (`<c:dLbl>`), dan sumbunya memakai titik sebagai tanda tetap
  (`[>=1000]#"."##0`).
  _PowerPoint chart number formats follow Windows settings; slide labels are written as text per point and the axis uses
  a literal dot._
- **`setOption` menggambar ulang seluruh peta.** Untuk 514 kabupaten/kota itu 0,4 sampai 1 detik setiap perbesaran.
  `dispatchAction({ type: 'geoRoam', componentType: 'series', seriesId })` hanya menggeser dan mengubah ukurannya
  (`charts/map-roam.ts`). `roam` tidak bisa diganti tanpa gambar ulang, jadi peta memakai `roam: false` dan halaman
  menggesernya sendiri lewat kejadian zrender. Aksi ini tidak bergerak halus: `setOption` dengan `zoom` baru menggeser
  peta selama `animationDurationUpdate`, sedangkan `geoRoam` langsung pindah.
  _setOption redraws the whole map, 0.4 to 1 s per zoom step for 514 regencies; a geoRoam action with componentType
  'series' only moves and scales it; roam cannot change without a redraw, so the map keeps roam off and the page drags
  it through zrender events. The action does not glide: setOption with a new zoom animates the move, geoRoam jumps._
- **Gerak halus peta SVG dibuat dengan menggeser kotaknya, bukan `<svg>`-nya.** Animasi pada `<svg>` membuat browser
  menggambar ulang setiap bingkai, dengan jeda sampai 150 ms. Yang mulus (`zoomDrawn` di `charts/map-roam.ts`): gambar
  baru langsung dibuat dengan `geoRoam` dan `{ flush: true }`, lalu `div` milik zrender diberi `will-change: transform`
  dan transform awal yang menaruh gambar baru di tempat gambar lama, kemudian transform itu dibawa ke nol per bingkai.
  Setiap bingkai paling banyak memajukan gerakan 34 ms, karena bingkai pertama gambar baru bisa tertahan 0,1 sampai
  0,35 detik dan tanpa batas itu peta melompat. `overflow: visible` hanya saat memperbesar, ketika gambar baru lebih
  kecil dari kotaknya; bingkai luar peta tetap memotongnya. `will-change` dibiarkan, supaya akhir gerakan tidak
  menggambar ulang peta. Ukur waktu bingkai di tab yang terlihat: tab tersembunyi menjalankan `requestAnimationFrame`
  jauh lebih jarang.
  _Glide an SVG map by moving its box, not the svg, which repaints every frame. Draw the new view at once with geoRoam
  and flush, give zrender's div will-change and a start transform that puts it where the old view stood, and ease that
  to none frame by frame; let a frame move the glide 34 ms at most, as the new picture's first frame can hold 0.1 to
  0.35 s; overflow visible only when zooming in; keep will-change so the end does not repaint; time frames in a visible
  tab._
- **ECharts menyalin opsi, termasuk `decal`.** Satu objek arsiran untuk 414 wilayah menjadi 414 salinan, dan semuanya
  dibuat ulang setiap kali peta digeser atau diperbesar. `echarts.zrUtil.setAsPrimitive()` membuat salinannya tetap
  satu objek (`shareStripes`).
  _ECharts clones the option, decals included: one hatch object for 414 regions became 414 copies, rebuilt at every
  move; setAsPrimitive() keeps it one object._
- **Periksa slide dengan PowerPoint sungguhan,** bukan hanya tes: ekspor setiap slide ke PNG lalu lihat. Angka tabel yang
  terpotong ("161....") dan label yang menempel ke ujung batang hanya terlihat di gambar.
  _Check slides in PowerPoint itself by exporting each to PNG; cut table figures and labels touching bar ends only show
  in the pictures._
- **Di XML catatan pembicara, `<a:t>` terakhir adalah nomor slide.** Tes yang membaca catatan dari berkas `.pptx` harus
  mengambil teks catatan sebelum kolom nomor slide itu.
  _In a notes slide's XML the last a:t is the slide number; tests read the notes before it._

## Data dan API / Data and API

- **View bisa menulis teks dengan susunan huruf lain.** View yang dibuat sesudah
  `SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci` menulis kata miliknya sendiri, misalnya `CASE ... 'Aktif'`, dengan
  susunan huruf itu. MariaDB lalu menolak membandingkannya dengan nilai dari koneksi `utf8mb4_general_ci` ("Illegal mix
  of collations ... COERCIBLE"). Kolom tabel biasa tidak kena, karena kolom menang atas nilai. Beri nilainya `COLLATE`
  milik kolom (dari `information_schema.columns.collation_name`), bukan kolomnya, supaya indeks tetap terpakai. Tesnya
  memakai view `uji_lowongan_status` di `global-setup.ts`.
  _A view made under another collation writes its own words in it, and MariaDB refuses to compare two coercible texts
  of different collations; real columns win and are fine. Give the value the column's collation, not the column, so
  indexes stay in use._
- **Angka tepat butuh batas kelompok 0, bukan 1.** Dengan batas 1, kelompok yang jumlahnya tidak diketahui dan
  tetangganya tetap tersembunyi. Sakelar Angka Tepat melewati penyamaran sama sekali.
  _Exact figures need a group minimum of 0, not 1, or groups of unknown size and their neighbours stay hidden; the switch
  skips masking altogether._
- **Menyembunyikan satu angka tidak cukup.** Totalnya dikurangi yang terlihat menghasilkan yang disembunyikan, dan selisih
  dua saringan bisa berisi satu orang. Aturannya ada di `engine/people.ts`; jangan menghitung data orang di luar itu.
  _Hiding one figure is not enough: the total gives it back, and two filters can differ by one person. The rules live in
  engine/people.ts; never count people anywhere else._
- **Percobaan masuk dicatat dulu, baru dihitung.** Bila dihitung dulu, sepuluh permintaan bersamaan sama-sama melihat nol
  kegagalan.
  _Record a sign-in attempt before counting; otherwise ten simultaneous ones all see zero failures._
- **`X-Forwarded-For` dibaca dari belakang.** Yang di depan bisa ditulis siapa saja. Jumlah perantaranya ada di `PROXY_HOPS`.
  _X-Forwarded-For is read from the end; anyone can write the front. PROXY_HOPS says how many proxies there are._
- **Nama tidak unik.** Dua data atau dua dashboard boleh bernama sama, jadi selalu bandingkan `id`. Dialog hapus pernah
  menolak data yang tidak dipakai karena namanya sama dengan data lain.
  _Names are not unique; always compare ids._
- **Draf yang dibawa pindah harus terikat pada versinya.** Setelah simpan pertama, isi penyusun dibawa ke alamat baru. Tanpa
  nomor versi, draf yang tertinggal bisa menimpa simpanan yang lebih baru.
  _Work handed from one address to the next carries its version, or a leftover could replace something newer._
- **Promise yang bisa gagal sebelum ada yang menunggunya butuh `.catch` sendiri.** Tanpa itu Node berhenti karena unhandled
  rejection. Hanya muncul di Linux, karena formulir datang dalam potongan yang berbeda. Uji unggahan dengan aliran yang
  datang sepotong-sepotong.
  _A promise that may fail before anyone awaits it needs its own .catch at once; test uploads with a stream that arrives in
  pieces._

- **Excel kantor bukan tabel murni.** Ada judul, judul kolom dua baris, "(1) (2) (3)", sel gabungan, baris JUMLAH, dan tanda
  tangan. Tabel pivot menulis nama kelompok sekali saja dan menamai jumlahnya "Aceh Total". Aturannya ada di
  `data/headings.ts` dan `data/report.ts`. Uji dengan berkas seperti itu, bukan hanya CSV yang rapi.
  _Office workbooks are not plain tables: titles, headings on two lines, merged cells, totals and signatures; a pivot table
  names a group once and calls its total "Aceh Total". The rules live in data/headings.ts and data/report.ts; test with such
  files, not only with tidy CSVs._
- **ID lowongan Karirhub di server bukan angka, sedangkan data karangan memakai angka.** Panduan pemasangan mengatur ID
  Lowongan sebagai Angka Bulat, jadi di server semua isinya tidak terbaca dan salinan datanya ditahan. Uji lokal tidak
  menangkapnya. Jenis Isi kolom ID dari sumber luar mengikuti yang ditebak aplikasi, dan data karangan meniru bentuk ID
  aslinya (23 Desember 2026).
  _Karirhub vacancy IDs on the server are not numbers while the sample data used numbers, so typing them as whole numbers
  held the copy on the server only; an ID column keeps the type the app guessed, and sample IDs copy the real form._
- **Yang dikosongkan saat dihapus tidak kembali saat dipulihkan.** Menghapus data dulu mengosongkan `next_refresh_at`,
  sehingga data yang dipulihkan tidak pernah diperbarui lagi. Sejak v0.4.1 jadwalnya tidak dikosongkan, karena
  penjadwal dan Kesehatan Sistem sudah melewati data di Tempat Sampah, dan `resumeSchedule()` di `data/jobs.ts`
  memindahkan jam yang sudah lewat ke putaran berikutnya.
  _What a delete clears does not come back on restore: deleting a dataset emptied next_refresh_at, so a restored one
  never refreshed again. Since v0.4.1 the schedule stays, as the scheduler and System Health skip the trash, and
  resumeSchedule() moves a missed time to the next round._
- **Kunci baru di bundle versi membuat versi lama tampak berubah.** `showsTheSame` membandingkan bundle versi terakhir
  dengan bundle sekarang. Versi yang disimpan sebelum 0.6.0 tidak punya `description_public` dan `formula_text`,
  sehingga tanpa penyamaan semua dashboard akan bertanda "Ada Perubahan Baru" sesudah pembaruan. Samakan dulu kunci yang
  hilang (`comparable()` di `content/bundle.ts`), dan uji dengan bundle tanpa kunci baru (`test/same-version.test.ts`).
  _New keys in a version bundle make old versions look changed; normalize missing keys before comparing and test with an
  old bundle._
- **Perubahan di data tidak menaikkan nomor versi dashboard.** Keterangan kolom ikut snapshot versi, tetapi versi
  barunya baru dibuat saat diajukan atau ditayangkan (`settleVersion`). Dialog tayang perlu `changed_since_version`;
  tanpa itu ia menyebut dashboard sudah tayang dan tidak menawarkan pengajuan.
  _A change in the data does not raise a dashboard's version number; the publish dialog needs changed_since_version, or
  it offers nothing to submit._
- **Berkas unduhan menyimpan grafik, dashboard, dan cerita data sebagai objek berkunci, bukan daftar.** Kuncinya nama
  berkas (`fileKeyOf`), jadi ambil dengan `Object.keys(...)`, bukan `[0]`.
  _Content files keep worksheets, dashboards and stories as records keyed by file key, not arrays._
- **Pengajuan baris rinci dibaca dari `status` dan `can_download`,** bukan `status_code`.
  _Row requests are read from status and can_download, not status_code._
- **`process.loadEnvFile` tidak menimpa variabel yang sudah ada.** API kedua untuk database lain cukup diberi `DB_NAME`
  dan port lewat lingkungan prosesnya; `.env` tidak perlu diubah.
  _loadEnvFile never overrides what the environment already holds; a second API for another database only needs its
  own environment values._
- **Kolom hitungan kosong bisa menjadi nama untuk kolom sumber.** Tautan iklan berbeda di setiap baris, jadi tidak ikut
  disalin. Data lowongan punya kolom hitungan berumus `''` dengan kunci yang sama supaya kolomnya bisa dipilih di tabel,
  sedangkan isinya dibaca dari sumber. Saat v0.6.0 menampilkan kolom hitungan di tabel langsung, kolomnya menjadi dobel.
  Jaga satu kolom per kunci (`onlyNames` di `data/live-rows.ts` dan `liveRows` di `data/detail-rows.ts`), dan pakai data
  karangan yang susunannya sama dengan di server. Sesudah server diperbarui, buka juga halaman yang sudah tayang.
  _An empty calculated column may only name a source column left out of the copy, such as the ad link; keep one column
  per key in live tables, test with data shaped like the server's, and open a live page after each update._

## Server

- **`nohup node` tetap mati bersama terminalnya,** karena Node mengatur ulang SIGHUP saat mulai. Jalankan di sesi sendiri:
  `setsid nohup node ...`.
  _nohup does not protect Node, which resets SIGHUP at start; give it a session of its own._
- **Alamat tanpa garis miring di akhir harus langsung ke https.** Pengalihan bawaan Apache tidak tahu pengunjung datang
  lewat https, karena https berakhir di firewall.
  _An address without its final slash must go straight to https; Apache's own redirect does not know about the firewall._

- **Pembaruan dari rilis lama menjalankan `cmd_deploy` milik rilis lama.** Shell yang sedang berjalan memegang skrip
  lama; hanya perintah yang dipanggil lewat `step` (misalnya `__build` dan `smoke`) yang membaca kode baru. Langkah
  baru yang harus terjadi pada pembaruan pertama ditaruh di jalur itu, seperti kunci kata sandi koneksi di `__build`.
  _An update from an older release runs that release's cmd_deploy: only commands called through step read the new
  code, so a step the first update needs goes there, as the connection key does in __build._

- **Migrasi yang menunggu membuat `deploy` bertanya, dan GitHub tidak punya terminal.** `deploy` hanya menerapkan migrasi
  setelah YA dan akun admin MariaDB diketik di terminal. Alur kerja `Server` menjawabnya lewat `script`, seperti saat
  pemulihan. Hasil alur kerja dibaca lewat API publik GitHub; lognya butuh hak admin repo, jadi bacalah di halaman
  GitHub sambil masuk.
  _Waiting migrations make deploy ask for YA and the MariaDB admin at a terminal, which GitHub lacks: the Server workflow
  answers through script, as the restore does. Workflow results come from GitHub's public API; their logs need admin
  rights, so read them on GitHub while signed in._
- **Mesin uji GitHub memakai port 443 di 127.0.0.2 untuk proxy keluarnya sendiri** (terlihat sejak 23 Desember 2026).
  `Listen 443` bawaan Apache memakai semua alamat, jadi Apache tidak bisa menyala dan alur kerja `Server` berhenti sebelum
  uji apa pun berjalan. Di alur kerja itu Apache kini hanya mendengar di 127.0.0.1, alamat `dashboard.test`. Catatan galat
  di halaman alur kerjanya menyebut program yang memegang port itu.
  _GitHub's runners keep port 443 on 127.0.0.2 for their own outbound proxy (seen since 23 December 2026): Apache's
  default Listen 443 takes every address, so it could not start and the Server workflow stopped before any test ran;
  there Apache now listens on 127.0.0.1 only, where dashboard.test points. The run's error note names who holds the port._

- **Pembaruan pertama dari v0.1.1 mencadangkan seluruh database, termasuk tabel `sumber_*` sebesar 7,5 GB.** Cadangan
  lama itu butuh 10 sampai 30 menit tanpa keluaran baru, jadi terlihat macet. Sejak v0.2.0 kedua tabel terbesar tidak ikut
  dicadangkan (`BACKUP_SKIP_TABLES`). Jangan tekan Ctrl+C; bila terlanjur, jalankan pembaruannya lagi.
  _The first update from v0.1.1 backs up the whole database, 7.5 GB of source tables included, and looks stuck for 10 to
  30 minutes; since v0.2.0 the two largest tables are skipped. Do not press Ctrl+C; if pressed, run the update again._
- **DBeaver memutus skrip view yang berjalan puluhan menit** ("getDataSource() is null"). Skrip panjang, seperti view
  pencari kerja yang butuh 25 sampai 40 menit, dijalankan lewat MobaXterm dengan klien `mysql` di server, memakai path
  lengkapnya bila `mysql` tidak ada di PATH.
  _DBeaver drops view scripts that run for tens of minutes; run long ones in MobaXterm with the server's mysql client,
  by its full path when it is not on PATH._
- **mysqldump butuh `SHOW VIEW` untuk setiap view dan berhenti pada view yang rusak.** Skrip view untuk v0.2.0 tidak
  memberi hak itu ke akun aplikasi, jadi `./update.sh v0.2.1` berhenti di backup ("SHOW VIEW command denied", galat
  1142), dan backup malam ikut gagal. View yang tabel asalnya hilang menghentikannya dengan galat 1356. Sejak v0.2.2
  backup melewati semua view. Pembaruan ke v0.2.2 masih dicadangkan oleh kode lama, jadi hak itu dibutuhkan sekali lagi.
  Akun aplikasi di server adalah `dashboard_app@localhost`, bukan `@127.0.0.1` seperti di contoh.
  _mysqldump needs SHOW VIEW for every view and stops on a broken one: the v0.2.0 view scripts did not give the app
  account that privilege, so the v0.2.1 update stopped at its backup (1142) and the nightly backup failed too; a view
  whose table is gone stops it with 1356. Since v0.2.2 backups skip every view, but the update to v0.2.2 is still backed
  up by the old code. The server's app account is dashboard_app@localhost, not @127.0.0.1 as in the sample._
- **Di MariaDB 10.4, `table_comment` view yang rusak tetap 'VIEW'.** Yang menandainya: view itu tidak punya baris di
  `information_schema.columns`, disertai peringatan 1356.
  _In MariaDB 10.4 a broken view's table_comment still says VIEW; it shows as a view with no rows in
  information_schema.columns, with warning 1356._
- **XAMPP tidak menyala sendiri sesudah server menyala ulang.** Pada 30 Desember 2026 Apache dan MariaDB mati sampai
  dinyalakan dengan tangan, sedangkan aplikasi dashboard menyala sendiri lewat cron. Dari luar terlihat sebagai galat
  502, yang berarti Apache di server tidak menjawab. Periksa dengan `/opt/lampp/lampp status`, lalu jalankan
  `startmysql` dan `startapache`.
  _XAMPP does not start after a restart: Apache and MariaDB stayed off until started by hand, while cron started the
  dashboard application. Outside it shows as a 502, meaning Apache on the server does not answer; check lampp status,
  then run startmysql and startapache._
- **"Cek akun database di api.env" dari `update.sh` juga muncul saat MariaDB mati.** Galat 2002 berarti tidak ada yang
  menjawab, bukan akun yang salah. Pembaruannya berhenti di backup sebelum mengubah apa pun, jadi nyalakan MariaDB, lalu
  jalankan lagi.
  _update.sh asks to check the database account also when MariaDB is off: error 2002 means nothing answers, not a wrong
  account. The update stops at its backup with nothing changed; start MariaDB and run it again._

## Komputer Pengembang / Developer's Computer

- **Git Bash mengubah `VITE_BASE_PATH=/dashboard/` menjadi alamat Windows.** Awali perintahnya dengan `MSYS_NO_PATHCONV=1`.
  _Git Bash rewrites the base path; prefix the command with MSYS_NO_PATHCONV=1._
- **Tes jangan ikut terbangun ke `dist`,** karena Vitest menjalankannya dua kali. `tsconfig.build.json` mengecualikannya.
  _Tests must not be built into dist, or Vitest runs them twice._
- **jsdom memberi semua kotak lebar 0,** jadi kanvas dashboard kosong di tes. Pakai `onALaptop()` dari `test/sized.ts`.
  _jsdom gives every box the width 0; use onALaptop() from test/sized.ts._
- **jsdom memangkas teks setiap anak saat menghitung nama tombol.** Spasi antara awalan `sr-only` dan namanya harus menjadi
  simpul teks sendiri di dalam tombol.
  _jsdom trims each child's text in an accessible name; the space after an sr-only prefix must be a text node of its
  own._
- **jsdom tidak menyembunyikan isi `inert`.** Panel pengaturan dan kartu yang sama di kanvas sama-sama terbaca di tes,
  jadi cari di dalam panelnya.
  _jsdom does not hide inert content; scope queries to the settings panel._
- **jsdom mengembalikan `overflowY` kosong, bukan `visible`.** Kode yang mencari wadah bergulir harus mencocokkan nilai
  yang memang memotong isinya (`auto`, `scroll`, `hidden`, `clip`), bukan "selain `visible`".
  _jsdom returns an empty overflowY; look for the values that clip, not for "anything but visible"._
- **Dua bagian tes web yang berjalan bersamaan dengan server pengembangan bisa gagal di penantian pertama sebuah
  berkas,** karena halamannya belum termuat dalam 8 detik. Jalankan berkas itu sendirian sebelum menyimpulkan ada cacat.
  _Two halves of the web tests side by side with the dev servers can time out on a file's first wait (8 s); run that
  file alone before calling it a defect._
- **Tes web dijalankan dari `apps/web`.** Dari akar repo, Vitest tidak memakai lingkungan jsdom milik web dan setiap
  tes komponen gagal dengan "HTMLElement is not defined".
  _Run web tests from apps/web; from the repo root they miss jsdom and fail with "HTMLElement is not defined"._
- **Pemeriksaan tipe web memakai `apps/web/tsconfig.json`;** tidak ada `tsconfig.app.json`.
  _The web type check uses apps/web/tsconfig.json; there is no tsconfig.app.json._
- **`format:check` juga memeriksa berkas lokal yang tidak masuk git,** misalnya pengaturan pratinjau di komputer
  pengembang. Bila ia gagal pada berkas seperti itu, rapikan berkasnya dengan Prettier.
  _format:check also reads local files git ignores, such as preview settings; format such a file when it fails there._
- **Jalankan `npm run db:migrate` sesudah menambah migrasi.** Database di komputer tidak ikut berubah sendiri, dan API
  gagal karena tabelnya belum ada.
  _Run db:migrate after adding a migration; the local database does not change by itself._
- **Verifikasi dua langkah di komputer butuh kunci server** (`CONNECTION_PASSWORD_KEY`) buatan sendiri yang hanya hidup
  di proses API. Tanpa kunci itu layar menyebut "Server belum siap untuk verifikasi dua langkah". Sesudah mencoba,
  jalankan `npm run db:seed` supaya akun contoh kembali tanpa verifikasi.
  _Trying two-step verification locally needs a made-up server key that lives only in the API process; afterwards
  db:seed turns it off for the sample accounts._
- **Ukur kontras di tab yang terlihat, atau matikan transisi dulu.** Di tab browser yang tersembunyi, perubahan warna
  bertahap tidak selesai, sehingga pengukuran sesudah ganti tema bisa gagal palsu (12 kali di tema gelap pada 375
  piksel, 22 Desember 2026).
  _Measure contrast in a visible tab or with transitions off: in a hidden tab colour transitions never finish, and
  checks after a theme switch fail falsely._
- **Nyalakan ulang `npm run dev` sesudah `npm run version:set`.** Web dan API membaca nomor versi dari `package.json`
  hanya saat dinyalakan, jadi kaki halaman dan `/api/v1/health` di komputer pengembang tetap menyebut versi lama. Build
  untuk server selalu memakai nomor yang baru.
  _Restart npm run dev after version:set: web and API read the version only at start, so locally the footer and health
  check keep the old number; server builds always use the new one._
- **Tangkapan layar panel browser terpotong pada skala 1,25.** Panel browser aplikasi memotret 1024 x 517 piksel CSS
  saja, jadi tampilan 1536 x 776 terpotong. Untuk melihat seluruhnya, perkecil `document.documentElement` sementara
  dengan `transform: scale(1024 / innerWidth)` dan titik asal `0 0`, lalu muat ulang halamannya.
  _The app browser pane captures only 1024 x 517 CSS px at a 1.25 scale; shrink the root element for a moment to see all
  of 1536 x 776, then reload._
- **Edge tanpa layar lewat DevTools Protocol untuk halaman sesudah masuk.** Kata sandi akun contoh tidak boleh tampil
  di layar atau log, jadi skrip Node membacanya sendiri dan mengetiknya dengan `Input.insertText`. Node 24 sudah punya
  `WebSocket`. Pakai profil sementara dan hapus sesudahnya. Bahasa layar mengikuti profil akun, jadi pencocok teks
  perlu dua bahasa. Tangkapan satu halaman penuh dengan `captureBeyondViewport` bisa kosong; tinggikan layarnya dulu.
  _A headless Edge over the DevTools protocol checks signed-in pages without showing the password on screen or in a
  log; screens follow the account language; full-page captures may come out blank, so make the window as tall as the
  page first._
- **Jalankan `npm run db:migrate` di komputer pengembang sesudah menambah migrasi.** API lokal gagal membaca kolom
  baru (misalnya `share_links.fit_code`) sampai migrasinya terpasang di database lokal.
  _Run npm run db:migrate locally after adding a migration; the local API fails on the new column until then._
- **`pathlib.write_text()` di Windows menulis akhir baris CRLF.** Skrip penyunting kode memakai `write_bytes()`, atau
  jalankan Prettier sesudahnya; periksa dengan menghitung `\r` lewat Python, karena `grep` di dalam perulangan Git Bash
  bisa salah hitung.
  _pathlib.write_text() writes CRLF on Windows; write bytes or run Prettier, and count carriage returns with Python._
- **Smart App Control Windows memblokir Firefox dan WebKit dari Playwright** di komputer pengembang. Itu kebijakan
  keamanan Windows, bukan bug, dan tidak dilemahkan. Periksa Safari dan Firefox di perangkat sungguhan, dan hapus
  browser unduhannya sesudah dicoba.
  _Windows Smart App Control blocks Playwright's Firefox and WebKit; it stays on; check on real devices and delete the
  downloads._
- **Panel browser yang tersembunyi menghentikan `requestAnimationFrame`.** Embed tidak melaporkan tingginya, dan
  tangkapan layarnya terpotong atau salah skala. Tampilkan panelnya dulu sebelum memeriksa.
  _A hidden browser pane pauses requestAnimationFrame: embeds report no height and screenshots come out cropped; show
  the pane first._
- **jsdom tidak punya `ResizeObserver`.** `onALaptop()` menyediakannya untuk satu berkas tes; komponen yang diuji
  sendiri, seperti `FitBox`, perlu stub sendiri (`pages/fit-box.test.tsx`).
  _jsdom has no ResizeObserver; onALaptop() stubs it, or stub it in the test itself._
- **Gambar Panduan (`scripts/make-guide-pictures.mjs`) dibuat dari aplikasi lokal berisi data contoh,** tidak pernah
  dari server. Skripnya memakai Edge atau Chrome yang terpasang lewat protokol DevTools, tanpa paket tambahan, dan
  menghapus profil browsernya sendiri. Untuk tidak mengubah data contoh yang dipakai sehari-hari, jalankan API kedua
  dengan database sementara, lalu hapus database itu sesudahnya.
  _Guide pictures come from the local app with the sample data, never from the server, through the installed Edge or
  Chrome without extra packages; a second API on a temporary database keeps the everyday sample untouched._
- **Gambar yang ditulis ke `src` selama pemotretan membuat server pengembangan memuat ulang halaman yang terbuka,** jadi
  adegan yang sedang dipotret gagal acak (misalnya `document.body` kosong). Skripnya menulis ke folder sementara, lalu
  memindahkan semua gambar sekaligus setelah browser ditutup.
  _Pictures written into src during a run make the dev server reload open pages and break scenes at random; the script
  stages them in a temporary folder and moves them in after the browser closes._
- **Profil Edge tanpa layar kadang belum bisa dihapus tepat setelah browsernya ditutup** (`EPERM`), karena proses
  pembantunya masih memegang berkas. Skrip gambar mencoba lagi, lalu hanya memberi peringatan, supaya gambar hasil
  pemotretan tetap dipindahkan.
  _A headless Edge profile sometimes cannot be removed right after the browser closes (EPERM) while helper processes
  hold it; the picture script retries, then only warns, so the pictures of the run are still moved in._
- **Kotak penanda gambar Panduan harus utuh di layar.** `reveal()` menggulir wadah yang benar (panel kiri penyusun
  bergulir sendiri), dan `mark()` menolak kotak yang terpotong, supaya gambar yang salah tidak lolos diam-diam.
  _Marks must sit wholly on screen; reveal() scrolls the right container and mark() refuses cut boxes._
- **Menu yang tertutup tetap ada di halaman.** Cari tombol dengan `checkVisibility()` dan lewati isi `inert` atau
  `aria-hidden`, supaya yang ditandai memang yang terlihat.
  _Closed menus stay in the page; pick controls with checkVisibility() and skip inert or aria-hidden content._
- **Kanvas penyusun memberi setiap isian nama "Jenis: judul",** misalnya "Grafik: Total Lowongan", dan isinya `inert`;
  klik isiannya, bukan tombol di dalamnya.
  _Editor canvas items are named "Kind: title" and their insides are inert; click the item._
- **Layar pengelolaan memakai judul utama di kedua bahasa.** Daftar **Tayangan Publik** dan kepala penyusun menampilkan
  judul berbahasa Indonesia juga di layar Inggris, jadi tombol seperti "Set Up the Link of ..." dicari dengan judul itu.
  _Management screens show the main Indonesian title in both languages; find their buttons by that title._
- **Kolom tanggal bawaan browser di Edge tanpa layar mengikuti format tanggal pendek Windows,** jadi tampil
  "dd-----yyyy" di gambar. `Emulation.setLocaleOverride` tidak mengubahnya.
  _Native date inputs in headless Edge follow the Windows short date format; setLocaleOverride does not change it._
- **Jangan memakai `String.replace` untuk mengganti kode dengan teks yang memuat `$`.** Pola seperti `` $` `` dan `$'`
  menyisipkan teks sebelum dan sesudah yang dicari, sehingga berkas rusak. Pakai `split` lalu `join`.
  _Never String.replace code with text holding $; patterns such as `` $` `` and `$'` insert the surrounding text; use
  split and join._
- **Sesudah folder proyek dipindah atau diganti namanya, tautkan ulang paketnya.** Tautan `node_modules/@dashboard/*`
  menyimpan alamat lengkap yang lama. Jalankan `npm install --offline`, lalu pastikan `package-lock.json` tidak ikut
  berubah. Database lokal tetap menyala, karena `db:start` memberi tahu MariaDB folder datanya; `my.ini` masih menyimpan
  alamat lama.
  _After moving or renaming the project folder, relink the packages with npm install --offline and make sure
  package-lock.json stays as it was: the links in node_modules/@dashboard keep the old full path. The local database
  still starts, as db:start tells MariaDB its data folder; my.ini keeps the old one._
- **Folder `.git` tidak bisa dipindah selama ada aplikasi yang membuka repo-nya** ("Access is denied"), walaupun tidak
  ada berkas yang terbuka. Tutup aplikasinya dulu, lalu pindahkan dengan `[IO.Directory]::Move`, yang memindahkan
  semuanya atau tidak mengubah apa pun. Jangan memakai `Move-Item`: bila satu berkas saja masih dipakai, isinya terbelah
  dua. `move` di Command Prompt tidak menemukan `.git`, karena foldernya tersembunyi.
  _.git cannot be moved while an application has the repo open, even with no file open. Close it, then use
  [IO.Directory]::Move, which moves everything or nothing. Never Move-Item: with one file in use it splits the folder in
  two. The Command Prompt's move does not find .git, as the folder is hidden._
