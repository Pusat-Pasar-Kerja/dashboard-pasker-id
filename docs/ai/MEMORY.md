# Memori Proyek / Project Memory

Kondisi proyek saat ini. Pekerjaan yang tertunda ada di [`HANDOFF.md`](HANDOFF.md), keputusan di
[`DECISIONS.md`](DECISIONS.md), jebakan di [`LESSONS.md`](LESSONS.md), dan aturan kerja di
[`../../AGENTS.md`](../../AGENTS.md).
_The project's state now; open work, decisions, traps and rules have their own files._

_Terakhir diperbarui / Last updated: 2027-01-02 (v0.8.0 dirilis / released)._

## Status

- **Versi / Version:** v0.8.0 dirilis 2 Januari 2027: unduhan bisa sesuai filter atau aslinya, dan ruang kosong bekas
  tabel baris rinci di PNG dan PDF hilang, tanpa migrasi. Server menjalankan v0.7.1 sampai Pemilik menjalankan
  `update.sh v0.8.0` / v0.8.0 lets a download be as filtered or the original and closes the detail-row gap in PNG and
  PDF, no migration; the server runs v0.7.1 until the owner runs update.sh v0.8.0.
- **v0.7.1 (2 Januari 2027):** kolom Tautan Lowongan tidak lagi tampil dua kali di tabel Daftar Lowongan; berjalan di
  server dan sudah diperiksa di situs / the vacancy table shows the Tautan Lowongan column once; on the server and
  checked on the site.
- **v0.7.0 (29 Desember 2026):** bagian Panduan Untuk Tim Data dan gambar di langkah-langkah Panduan, tanpa migrasi;
  berjalan di server dan diterima Pemilik pada 2 Januari 2027 / the data team part of the guide and step pictures, no
  migration; on the server and accepted by the owner on 2 January 2027.
- **v0.6.0 (28 Desember 2026):** keterangan kolom di tanda (i) dengan sakelar Tampilkan ke Pembaca, filter dari rumus
  dengan templat, `HARI_INI()` dan `TANGGAL_ACUAN()`, pilihan Dihitung per, kolom hitungan di tabel yang dibaca
  langsung, jatah tabel terpisah dengan coba lagi otomatis, dan tinggi embed dari aplikasi untuk kode yang sudah
  terpasang; berjalan di server sejak 29 Desember 2026. Sepuluh data, empat dashboard besar, dan 18 dashboard kecil
  untuk halaman Informasi Pasar Kerja sudah tayang / v0.6.0 adds column descriptions behind (i) with a readers switch,
  formula filters from templates, two date functions, the reference choice, calculated columns in live tables, a
  separate table allowance with retries, and app heights for installed embed codes, on the server since 29 December
  2026.
- **Berikutnya / Next:** belum ada versi yang disetujui sesudah v0.8.0. Langkah server dan usulan yang masih menunggu
  ada di `HANDOFF.md` / no version is approved after v0.8.0; server steps and open proposals are in HANDOFF.md.
- **Database:** `dashboard`, 33 tabel dari `01_tabel.sql`, ditambah migrasi; tiga tabel `sumber_*` dari tim data dimuat
  Pemilik (7,5 GB) / 33 tables plus migrations; the owner loaded three sumber_ tables from the data team (7.5 GB).
- **Migrasi / Migrations:** `0001` sampai `0005` (v0.2.0), `0006` (v0.4.0, verifikasi dua langkah), `0007` (v0.5.0, Muat
  Semua per tautan), dan `0008` (v0.6.0, Tampilkan ke Pembaca); nomor berikutnya `0009` / 0001 to 0005, 0006 for
  two-step verification, 0007 for the per-link fit choice and 0008 for the readers switch; the next is 0009.

## Peta Proyek / Project Map

Di komputer Pemilik, folder proyek dibagi tiga seperti Testboard. `Aplikasi DashBoard Pasker ID` adalah repo ini. `Data`
memuat berkas dari tim data, berkas siap impor, berkas dashboard, spanduk, serta skrip SQL dan pemasangan. `Arsip`
memuat rancangan awal, panduan, dan langkah pasang. `Data` dan `Arsip` tidak pernah masuk git. Sampai 2 Januari 2027
isinya ada di `internal/` dan `references/`, nama yang masih disebut catatan lama.
_On the owner's computer the project folder has three parts, as in Testboard: this repo, Data (the data team's files,
files ready to load, dashboard files, banners, SQL and set-up scripts) and Arsip (first designs, guides, set-up steps).
Data and Arsip never enter git; until 2 January 2027 their contents were in internal/ and references/, the names older
notes use._

| Bagian / Part | Lokasi / Location |
|---|---|
| Halaman publik dan iframe / public pages and iframe | `apps/web/src/pages/{GalleryPage,SharePage,EmbedPage}.tsx` |
| Papan dashboard untuk pembaca / the board for readers | `apps/web/src/board/` |
| Grafik / charts | `apps/web/src/charts/` |
| Penyusun / editors | `apps/web/src/editor/{worksheet,dashboard,story}/` |
| Halaman data dan SQL Lab / data pages and SQL Lab | `apps/web/src/data/`, `pages/data/` |
| Administrasi / administration | `apps/web/src/pages/admin/`, `components/admin/` |
| Teks / texts | `apps/web/src/i18n/locales/{id,en}/` |
| Mesin hitung grafik / the engine behind charts | `apps/api/src/engine/` |
| Samaran dan pembulatan data orang / masking and rounding of people | `apps/api/src/engine/people.ts`, tesnya / tests `apps/api/test/people.test.ts` |
| Membaca sumber dan menyimpan salinan / reading sources, keeping copies | `apps/api/src/data/` |
| Simpan, versi, dan penayangan / saving, versions, publishing | `apps/api/src/content/` |
| Halaman yang disajikan Node (judul, daftar situs iframe) / pages served by Node | `apps/api/src/routes/pages.ts` |
| Aturan bersama: skema, tata letak, saringan / shared rules | `packages/shared/src/{schemas,layout,runtime,query}.ts` |
| Skrip server / server script | `ops/dashboard.sh`, `docs/deploy/vps-deploy.md` |
| Data contoh / sample data | `apps/api/scripts/demo/`, `scripts/sample-source.sql` |
| Baris rinci, baris langsung, dan pengajuan unduhan / detail rows, live rows, download requests | `apps/api/src/data/{detail-rows,live-rows,row-requests}.ts`, `routes/row-requests.ts`, `apps/web/src/data/rows/` |
| Tabel baris rinci di dashboard / the dashboard table | `apps/web/src/board/RowsItem.tsx`, `editor/dashboard/RowsSettings.tsx`, aturan pengunjung / visitor rules `packages/shared/src/rows-item.ts`, jalan masuk / the way in `apps/web/src/pages/ShareInsidePage.tsx` |
| Kartu setinggi isinya dan celah yang ditutup / cards fitting their content, closed gaps | `apps/web/src/board/place.ts` (`fitRowsCards`, `heldNeeds`), `board/measure.ts` (`layoutHeight`), `packages/shared/src/layout.ts` (`closeItemRows`), `apps/api/src/content/bundle.ts` (`publicPage`) |
| Unduhan sesuai filter atau asli / downloads as filtered or original | `apps/web/src/board/{choices.ts,DownloadChoice.tsx,files.ts,save-board.ts,save-chart.ts}`, asal Atur Ulang dan Asli / where Reset and Original lead `board/use-board-state.ts` (`original`) |
| Muat Semua di embed / fitting an embed | `apps/web/src/pages/FitBox.tsx`, `lib/fit.ts`, migrasi / migration `0007` |
| Keterangan kolom di tanda (i) / column descriptions behind (i) | `apps/web/src/board/FieldInfo.tsx`, `components/ui/Popover.tsx`, `data/detail/FieldEditor.tsx`, migrasi / migration `0008` |
| Filter dari rumus dan templat / formula filters and templates | `apps/web/src/editor/dashboard/FormulaFilterDialog.tsx`, `data/formula-templates.ts`, `data/detail/FormulaInput.tsx`, API `routes/datasets.ts` (`/formula/values`) dan / and `data/service.ts` (`withDraftField`) |
| Fungsi tanggal dan Dihitung per / date functions and the reference choice | `packages/shared/src/{formula,runtime}.ts`, `apps/web/src/board/FilterItem.tsx`, `board/state-url.ts` (`acuan=hari-ini`), `apps/api/src/data/service.ts` (`daysOf`) |
| Kolom hitungan di tabel langsung / calculated columns in live tables | `apps/api/src/data/live-rows.ts` (`formulaSql`, `formulaColumns`, `formulaFilter`) |
| Jatah tabel dan coba lagi / table allowance and retries | `apps/api/src/routes/public.ts` (`ROWS_WORK_MS`), `lib/budget.ts`, `apps/web/src/services/retry.ts` |
| Versi baru saat data berubah / a new version when the data changes | `apps/api/src/content/bundle.ts` (`showsTheSame`), `routes/content.ts` (`changedSince`), `apps/web/src/publish/{PublishDialog,StatusBadges}.tsx` |
| Tinggi embed dari aplikasi / embed heights from the app | `apps/web/src/lib/own-frame.ts` (`limitsOf`), `pages/EmbedPage.tsx` (`useSendHeight`), `public/embed.js` |
| Peta provinsi / province map | `apps/web/src/charts/{RegionMap.tsx,region-map.ts,geo.ts}`, `public/geo/`, `scripts/make-neighbour-map.mjs` |
| Unduh dan impor berkas / file transfer | `apps/api/src/content/transfer.ts`, `apps/web/src/transfer/`, `packages/shared/src/content-file.ts` |
| Perbarui dari Berkas / updating from a file | `apps/api/src/content/transfer.ts` (`previewUpdate`, `updateFromFile`), `routes/content.ts` (`/from-file`), `apps/web/src/transfer/ImportDialog.tsx`, `transfer/problem-text.ts` |
| Panduan Untuk Tim Data / the data team part | `apps/web/src/guide/{TeamPart.tsx,team.ts,kit.ts,kit-texts.ts}`, `i18n/locales/{id,en}/kit/`, API `routes/admin.ts` (`/databases`) |
| Gambar Panduan / guide pictures | `apps/web/src/guide/{pictures.ts,StepPicture.tsx,pictures/}`, `scripts/make-guide-pictures.mjs` (`npm run guide:pictures`) |
| Gabungkan Nilai / merging values | `apps/web/src/data/detail/{MergeDialog.tsx,merge.ts}`, `packages/shared/src/similar.ts`, `apps/api/src/engine/values.ts` |
| Kata sandi koneksi / connection passwords | `apps/api/src/data/connection-password.ts` |
| Bingkai halaman dan ukuran kontrol / page frame and control sizes | `apps/web/src/layout/frame.ts`, `components/ui/control.ts` |
| Spanduk, logo, dan warna kartu / banner, logos and card colours | `apps/web/src/board/{banner.ts,logos.ts,LogoPlate.tsx,card-look.ts}`, `charts/tint.ts`, `public/brand/` |
| Warna isi dashboard, latar halaman, warna tombol / colours inside a dashboard, page grounds, button fills | `apps/web/src/board/board-look.ts`, `editor/dashboard/{GroundField,CardTintField}.tsx`, susunan warna / colour sets `charts/palette.ts` |
| Tinggi kartu di HP dan tablet / card heights on narrow screens | `apps/web/src/board/place.ts` (`growToFit`, `withRows`), `packages/shared/src/layout.ts` |
| Slide PowerPoint / PowerPoint slides | `apps/web/src/board/{save-slides,slide-chart,slide-plan,slide-xml}.ts` |
| Angka di teks / figures in text | `packages/shared/src/text-figures.ts`, `apps/web/src/board/text-figures.ts`, `editor/dashboard/{TextFigures,TextPanel}.tsx` |
| Peta kabupaten/kota / regency map | `packages/shared/src/regencies.ts`, `apps/web/src/charts/{regency-file,use-regencies}.ts`, `public/geo/indonesia-kabupaten-kota.json`, `scripts/make-regency-map.mjs` |
| Perbesar dan geser peta / map zoom and drag | `apps/web/src/charts/{map-roam.ts,RegionMap.tsx}` |
| Verifikasi dua langkah / two-step verification | `apps/api/src/auth/{totp,two-factor,two-factor-keys}.ts`, `routes/two-factor.ts`, `packages/shared/src/two-factor.ts`, `apps/web/src/components/two-factor/` |
| Kesehatan Sistem / system health | `apps/api/src/system/health.ts`, `routes/system-health.ts`, `packages/shared/src/health.ts`, `apps/web/src/pages/admin/HealthPage.tsx` |
| Tabel dan heatmap di layar sempit / tables and heatmaps on narrow screens | `apps/web/src/charts/{use-too-wide.ts,SortChoice.tsx,option.ts}` |
| Migrasi / migrations | `database/migrations/` |

## Cara Kerjanya / How It Works

- Setiap data dibaca sekali dari sumbernya menjadi salinan di server. Grafik dihitung dari salinan itu di memori; browser
  hanya menerima hasilnya.
  _Each dataset is read once into a copy on the server; charts are computed from it in memory and browsers get results only._
- Setiap Simpan menghasilkan versi utuh (`content_revisions`). Publik membaca `published_version`, dan permintaan angka
  hanya menyebut kunci grafiknya, jadi pengunjung tidak bisa meminta kueri sendiri.
  _Every save is a complete version; the public reads the published one and only names the chart it wants, never a query._
- Saringan, klik, dan halaman dashboard tersimpan di alamat: `?hal=`, `f_...`, `r_...`, `k_...`.
  _Filters, clicks and pages live in the address._
- Iframe melaporkan tingginya lewat `postMessage`, beserta Tinggi Minimum dan Tinggi Maksimum dari aplikasi.
  `apps/web/public/embed.js` di halaman pemasang yang mengaturnya, dan angka dari aplikasi menang atas `data-min` dan
  `data-maks` bila diisi. Di website yang sama, halaman embed mengatur tinggi bingkainya sendiri (`lib/own-frame.ts`).
  _The frame reports its height with the app's minimum and maximum; embed.js applies it, the app's numbers winning over
  the code's when filled in; on the same website the embed sizes its own frame._
- Keterangan kolom ikut versi dashboard, jadi pembaca publik melihat keterangan dari versi yang disetujui. Bila
  keterangan atau sakelar Tampilkan ke Pembaca berubah sesudah versi terbaru, `changed_since_version` memberi tahu
  penyunting, dan versi barunya dibuat saat diajukan.
  _Column descriptions travel with a dashboard's version; when they change after the newest one, changed_since_version
  tells editors, and submitting makes the new version._

- Data tentang orang selalu lewat `engine/people.ts`: kelompok kecil tidak disebut, pengunjung melihat kelipatan 5, dan
  pilihan yang terlalu sempit dijawab seperti kosong. Bila Admin menyalakan Angka Tepat tanpa Penyamaran, penyamaran
  grafik dilewati.
  _Data about people always passes engine/people.ts: small groups are left out, visitors see fives, and a choice that is
  too narrow is answered like an empty one; an administrator's exact-figures switch skips the masking of charts._
- Baris rinci tabel `sumber_*` yang besar dibaca langsung per halaman (`data/live-rows.ts`) dengan perapian yang sama
  dengan salinannya; grafik tetap dihitung dari salinan.
  _Detail rows of the large sumber_ tables are read page by page with the copy's clean-up; charts still use the copy._
- Klik pada grafik ikut tampil di filter atas, dan tabel baris rinci di dashboard mengikuti keduanya.
  _A click on a chart shows in the top filter, and the dashboard's detail-row table follows both._

## Menjalankan dan Memeriksa / Running and Checking

- Langkahnya ada di `README.md`. Port: web 5183, API 8790, database 3316. Testboard memakai port lain, jadi keduanya bisa
  berjalan bersama.
  _See README.md; the ports do not clash with Testboard._
- Setelah `npm run db:seed`, nyalakan ulang API, karena salinan data lama masih ada di memorinya.
  _Restart the API after seeding; it still holds the old copies in memory._
- `node scripts/test-htaccess.mjs` mencoba `.htaccess` dengan Apache sungguhan dari XAMPP.
  _Tries .htaccess with a real Apache from XAMPP._
- `node scripts/make-neighbour-map.mjs <berkas>` membuat ulang `public/geo/negara-tetangga.json` dari
  `ne_50m_admin_0_countries.geojson` Natural Earth (domain publik), yang tidak disimpan di repo.
  _Rebuilds the neighbouring countries from Natural Earth's 1:50M countries, which stay out of the repo._
- `node scripts/make-regency-map.mjs` membuat ulang peta kabupaten/kota dari batas wilayah BIG; cara memakainya tertulis
  di kepala skripnya.
  _Rebuilds the regency map from BIG's borders; its header says how._

## Perlu Diperhatikan / Watch Items

- Repo ini publik. Alamat server, nama database sumber, serta isi folder `Data` dan `Arsip` tetap di luar.
  _The repo is public; server addresses, source names and what Data and Arsip hold stay out._
- XAMPP di server belum menyala sendiri sesudah server menyala ulang, seperti pada 30 Desember 2026; perintahnya ada di
  `HANDOFF.md`.
  _XAMPP on the server does not start by itself after a restart yet, as on 30 December 2026; HANDOFF.md has the
  command._
- Skrip view lowongan sejak v0.6.0 menyimpan status dan tanggal berakhir di kolom bantu berindeks, jadi harus dijalankan
  ulang setiap kali data lowongan baru dimuat.
  _Since v0.6.0 the vacancy view script keeps status and end date in indexed helper columns; run it again after every
  new vacancy load._
- Kecepatan baru diukur dengan 2,4 juta baris karangan di komputer pengembang, belum di server.
  _Speed was measured with 2.4 million made-up rows on a developer's computer, not on the server._
- `CONNECTION_PASSWORD_KEY` di `api.env` server tidak boleh diganti dan tidak ikut cadangan; tanpa kunci itu kata sandi
  koneksi yang tersimpan tidak bisa dibuka lagi, dan akun yang memakai verifikasi dua langkah tidak bisa masuk. Akun itu
  dipulihkan dengan `bash ops/dashboard.sh create-admin --email <email> --reset-two-factor`.
  _The connection key in the server's api.env must never change and is not in backups; without it the stored passwords
  are lost and accounts with two-step verification cannot sign in; the server command resets them._
- Cadangan malam melewati tabel di `BACKUP_SKIP_TABLES` (lowongan dan pencari kerja dari tim data), karena keduanya dimuat
  ulang dari berkas tim data. Sejak v0.2.2 semua view juga dilewati, karena skrip pembuatnya bisa membuatnya lagi.
  _Nightly backups skip the tables in BACKUP_SKIP_TABLES, which are reloaded from the data team's files; since v0.2.2
  they skip every view as well, which its script can make again._
