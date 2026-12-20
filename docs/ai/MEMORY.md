# Memori Proyek / Project Memory

Kondisi proyek saat ini. Pekerjaan yang tertunda ada di [`HANDOFF.md`](HANDOFF.md), keputusan di
[`DECISIONS.md`](DECISIONS.md), jebakan di [`LESSONS.md`](LESSONS.md), dan aturan kerja di
[`../../AGENTS.md`](../../AGENTS.md).
_The project's state now; open work, decisions, traps and rules have their own files._

_Terakhir diperbarui / Last updated: 2026-12-20 (v0.1.1)._

## Status

- **Versi / Version:** v0.1.1 dirilis di GitHub, belum dipasang di server / released on GitHub, not installed yet.
- **Database:** `dashboard`, 33 tabel, sudah terpasang di server; akun aplikasinya belum dibuat / installed on the server,
  the application account is not created yet.
- **Migrasi / Migrations:** belum ada / none yet.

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
  pilihan yang terlalu sempit dijawab seperti kosong.
  _Data about people always passes engine/people.ts: small groups are left out, visitors see fives, and a choice that is
  too narrow is answered like an empty one._

## Menjalankan dan Memeriksa / Running and Checking

- Langkahnya ada di `README.md`. Port: web 5183, API 8790, database 3316. Testboard memakai port lain, jadi keduanya bisa
  berjalan bersama.
  _See README.md; the ports do not clash with Testboard._
- Setelah `npm run db:seed`, nyalakan ulang API, karena salinan data lama masih ada di memorinya.
  _Restart the API after seeding; it still holds the old copies in memory._
- `node scripts/test-htaccess.mjs` mencoba `.htaccess` dengan Apache sungguhan dari XAMPP.
  _Tries .htaccess with a real Apache from XAMPP._

## Perlu Diperhatikan / Watch Items

- Repo ini publik. Alamat server, nama database sumber, dan `internal/` tetap di luar.
  _The repo is public; server addresses, source names and internal/ stay out._
- Kecepatan baru diukur dengan 2,4 juta baris karangan di komputer pengembang, belum di server.
  _Speed was measured with 2.4 million made-up rows on a developer's computer, not on the server._
