# Memori Proyek / Project Memory

Kondisi proyek saat ini. Pekerjaan yang tertunda ada di [`HANDOFF.md`](HANDOFF.md), keputusan di
[`DECISIONS.md`](DECISIONS.md), jebakan di [`LESSONS.md`](LESSONS.md), dan aturan kerja di
[`../../AGENTS.md`](../../AGENTS.md).
_The project's state now; open work, decisions, traps and rules have their own files._

_Terakhir diperbarui / Last updated: 2026-12-28 (v0.5.0 dirilis / released)._

## Status

- **Versi / Version:** v0.5.0 dirilis 28 Desember 2026: penyusun mengatur yang dibaca pengunjung tabel Baris Data
  (batas baris, kolom, pencarian), urutan bawaan, dan tautan ke iklan asli; kode embed bisa Muat Semua; kartu tabel
  setinggi isinya tanpa celah bekas tabel yang tidak tayang; tombol Galeri di bilah atas. Isi v0.4.3 sampai v0.4.0
  ikut di dalamnya. Server menjalankan versi lama sampai Pemilik menjalankan `update.sh v0.5.0`, yang meminta YA dan
  akun admin MariaDB untuk migrasi `0007` (dan `0006` bila belum). Sepuluh data, empat dashboard besar, dan 18
  dashboard kecil untuk halaman Informasi Pasar Kerja sudah tayang /
  v0.5.0 lets editors set what visitors of a public table read, a default order and a link to the ad; embeds may fit
  everything; table cards fit their rows with no gaps; a Galeri button in the top bar. It carries v0.4.3 to v0.4.0. The
  server runs the older version until the owner runs update.sh v0.5.0, which asks for YA and the MariaDB admin for
  migration 0007 (and 0006 if missing).
- **Berikutnya / Next:** belum ada versi yang disetujui sesudah v0.5.0. Usulan yang masih menunggu ada di
  `HANDOFF.md` / no version is approved after v0.5.0; open proposals are in HANDOFF.md.
- **Database:** `dashboard`, 33 tabel dari `01_tabel.sql`, ditambah migrasi; tiga tabel `sumber_*` dari tim data dimuat
  Pemilik (7,5 GB) / 33 tables plus migrations; the owner loaded three sumber_ tables from the data team (7.5 GB).
- **Migrasi / Migrations:** `0001` sampai `0005` (v0.2.0), `0006` (v0.4.0, verifikasi dua langkah), dan `0007`
  (v0.5.0, Muat Semua per tautan); nomor berikutnya `0008` / 0001 to 0005, 0006 for two-step verification and 0007 for
  the per-link fit choice; the next is 0008.

## Peta Proyek / Project Map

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
| Muat Semua di embed / fitting an embed | `apps/web/src/pages/FitBox.tsx`, `lib/fit.ts`, migrasi / migration `0007` |
| Peta provinsi / province map | `apps/web/src/charts/{RegionMap.tsx,region-map.ts,geo.ts}`, `public/geo/`, `scripts/make-neighbour-map.mjs` |
| Unduh dan impor berkas / file transfer | `apps/api/src/content/transfer.ts`, `apps/web/src/transfer/`, `packages/shared/src/content-file.ts` |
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
- Iframe melaporkan tingginya lewat `postMessage`; `apps/web/public/embed.js` di halaman pemasang yang mengaturnya.
  _The frame reports its height; embed.js on the host page applies it._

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

- Repo ini publik. Alamat server, nama database sumber, dan `internal/` tetap di luar.
  _The repo is public; server addresses, source names and internal/ stay out._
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
