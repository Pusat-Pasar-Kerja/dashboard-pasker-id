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
- **Penyimpanan browser bisa melempar galat di dalam iframe website lain.** Selalu lewat `lib/storage.ts`.
  _Browser storage can throw inside a third-party iframe; always go through lib/storage.ts._
- **Teks berukuran px tidak ikut membesar** saat Ukuran Teks diubah, dan titik ganti susunan dalam px tidak tahu teksnya
  membesar. Pakai rem, dan bagi lebarnya dengan ukuran teks seperti di `board/Canvas.tsx`.
  _Text in px ignores the reader's text size, and so do breakpoints in px; use rem and divide the width by the text size._
- **Tombol di dalam `Popover` ikut lebar pembungkusnya.** Beri `rootClass` bila harus mengisi barisnya.
  _A button inside Popover is as wide as its wrapper; use rootClass to let it fill the row._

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

## Data dan API / Data and API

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

## Server

- **`nohup node` tetap mati bersama terminalnya,** karena Node mengatur ulang SIGHUP saat mulai. Jalankan di sesi sendiri:
  `setsid nohup node ...`.
  _nohup does not protect Node, which resets SIGHUP at start; give it a session of its own._
- **Alamat tanpa garis miring di akhir harus langsung ke https.** Pengalihan bawaan Apache tidak tahu pengunjung datang
  lewat https, karena https berakhir di firewall.
  _An address without its final slash must go straight to https; Apache's own redirect does not know about the firewall._

## Komputer Pengembang / Developer's Computer

- **Git Bash mengubah `VITE_BASE_PATH=/dashboard/` menjadi alamat Windows.** Awali perintahnya dengan `MSYS_NO_PATHCONV=1`.
  _Git Bash rewrites the base path; prefix the command with MSYS_NO_PATHCONV=1._
- **Tes jangan ikut terbangun ke `dist`,** karena Vitest menjalankannya dua kali. `tsconfig.build.json` mengecualikannya.
  _Tests must not be built into dist, or Vitest runs them twice._
- **jsdom memberi semua kotak lebar 0,** jadi kanvas dashboard kosong di tes. Pakai `onALaptop()` dari `test/sized.ts`.
  _jsdom gives every box the width 0; use onALaptop() from test/sized.ts._
