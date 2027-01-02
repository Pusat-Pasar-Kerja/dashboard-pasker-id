# AGENTS.md - Dashboard Pasker ID

Aturan kerja untuk siapa pun yang mengubah proyek ini, dengan atau tanpa bantuan AI. Setiap aturan ditulis dalam Bahasa
Indonesia, diikuti terjemahan Inggrisnya.
_Working rules for anyone who changes this project, with or without an AI. Every rule is in Indonesian, then English._

> **Baca dulu sebelum mengubah apa pun / Read first, before changing anything:**
>
> 1. [`docs/ai/HANDOFF.md`](docs/ai/HANDOFF.md): posisi terakhir dan langkah berikutnya / where work stands and what
>    comes next. **Selalu / Always.**
> 2. [`docs/ai/MEMORY.md`](docs/ai/MEMORY.md): kondisi dan peta proyek / the project's state and map.
>
> Dibuka bila menyangkut pekerjaannya / Opened when the job touches them:
> [`DECISIONS.md`](docs/ai/DECISIONS.md) (keputusan dan alasannya / decisions and why),
> [`LESSONS.md`](docs/ai/LESSONS.md) (jebakan teknis / technical traps),
> [`HISTORY.md`](docs/ai/HISTORY.md) (riwayat per rilis / release by release).

---

## 1. Tentang Proyek / About the Project

- **Apa / What:** alat untuk menyusun dashboard, dari data sampai tayang ke publik / a tool for building dashboards, from
  data to public page.
- **Alamat / Address:** `paskerid.kemnaker.go.id/dashboard` · **Repo:**
  Pusat-Pasar-Kerja/dashboard-pasker-id (publik / public).
- **Pemilik / Owner:** Pemilik produk di Pusat Pasar Kerja / the product owner at Pusat Pasar Kerja.
- **Pembaca / Readers:** masyarakat, pimpinan, penyunting, admin, dan pengelola website lain / the public, leaders,
  editors, administrators, and people who run other websites.
- **Bahasa / Languages:** antarmuka Indonesia dan Inggris / interface in Indonesian and English.
- **Hosting:** VPS dengan Apache, Node.js 24, dan MariaDB 10.4, di belakang firewall yang memegang https; polanya sama
  dengan Testboard / a VPS behind a firewall that terminates https, the same pattern as Testboard.
- **Folder:** di komputer Pemilik, repo ini ada di `Aplikasi DashBoard Pasker ID`, di samping `Data` dan `Arsip` yang
  tidak masuk git / on the owner's computer this repo sits beside Data and Arsip, which stay outside git.

## 2. Mulai dengan Bertanya / Start by Asking

- **Jangan melangkahi pendapat Pemilik.** Arah, fitur, tampilan, isi yang dibaca orang, data, akun, biaya, dan
  penghapusan ditanyakan dulu: paling banyak 4 pertanyaan per putaran, masing-masing dengan satu saran. Jawabannya dicatat
  di `docs/ai/DECISIONS.md`.
  _Never override the owner: ask first about direction, features, look, texts, data, accounts, costs and deletions; at
  most four questions per round, one recommendation each; record the answers._
- **Perbaikan kecil yang tidak mengubah makna** boleh langsung dikerjakan, lalu dilaporkan.
  _Small fixes that keep the meaning may be done directly and are reported._

## 3. Mutu / Quality

- **Layak dilihat presiden dan menteri.** Simetris dan diukur di 1536 x 776, 1920 x 1080, 768, dan 375 px; terang, gelap,
  dan kontras tinggi; tanpa geser ke samping; sasaran sentuh paling kecil 44 px; kontras teks paling rendah 4,5:1.
  _Fit for presidents and ministers: measured at those sizes and themes, no sideways scroll, 44 px touch targets, 4.5:1
  contrast._
- **Gerak halus saat muncul dan hilang**, dan diam bila "kurangi gerakan" menyala.
  _Things animate in and out, and stay still with reduced motion._
- **Label memakai kapitalisasi judul** (PUEBI untuk Indonesia, Title Case untuk Inggris) lewat `titleCase()`, dijaga
  `i18n/labels.test.ts`. Kalimat tetap kalimat biasa.
  _Labels use title case, checked by a test; sentences stay sentences._
- **Keadaan kosong, memuat, dan galat** selalu ada, dan menyebut langkah berikutnya.
  _Empty, loading and error states always exist and say what to do next._
- **Grafik:** delapan warna dengan urutan tetap menjadi bawaan, dan pembuat grafik boleh memilih warna lain; warna
  mengikuti nama, satu sumbu, dan selalu punya tabel. "Tidak Ada Data" bukan nol. Sumber dan "Data per" selalu terlihat.
  _Charts: eight colours in a fixed order are the default and the maker may choose others; colour follows the name, one
  axis, always a table; no data is not zero; source and date always visible._
- **Dilonggarkan Pemilik pada 23 Desember 2026 (baris sumber):** baris sumber di bawah dashboard boleh disembunyikan
  dengan sakelar "Tampilkan Sumber Data", yang bawaannya menyala. Unduhan dan "Lihat Semua" tetap memuat sumber dan
  "Data per", dan data dengan sumber serta tanggal yang sama digabung dalam satu baris.
  _Loosened by the owner on 23 December 2026 (source lines): the source lines below a dashboard may be hidden by a switch
  that is on by default; downloads and "Lihat Semua" keep source and date, and data sharing both share one line._

## 4. Teks / Texts

- Kalimat pendek dan faktual, dengan kata yang dipakai penggunanya. Pakai istilah yang lazim di Indonesia dan mudah
  dipahami orang awam; kata teknis atau bahasa Inggris boleh bila memang umum dipakai. Tanpa basa-basi dan emoji hiasan.
  _Short factual sentences in the users' own words: common Indonesian terms that ordinary readers know, technical or
  English words only when they are the common ones; no filler or decorative emoji._
- Yang dibaca orang (website, commit, tag, PR, README, CHANGELOG, dokumen, komentar kode) tidak menyebut AI, dan
  kontributornya hanya manusia. Berkas ini dan `docs/ai/` tidak ditautkan dari README atau website.
  _What people read never mentions AI and contributors are people only; this file and docs/ai are never linked from the
  README or the website._
- **Dilonggarkan Pemilik pada 29 Desember 2026 (kata AI):** bagian Panduan yang hanya tampil setelah masuk boleh menyebut
  AI, karena bagian itu untuk tim data yang menyusun dashboard dengan AI. Halaman publik, README, CHANGELOG, commit, tag,
  PR, dan dokumen lain tetap tidak menyebut AI.
  _Loosened by the owner on 29 December 2026 (the word AI): the guide's signed-in part may mention AI, since it serves a
  data team that builds dashboards with AI; public pages and everything else still never do._

## 5. Kode / Code

- TypeScript ketat tanpa `any`. Skema zod di `packages/shared` dipakai kedua sisi, dan API selalu memeriksa ulang.
  _Strict TypeScript without any; shared zod schemas; the API always checks again._
- Galat berupa kode; layar menampilkan teks dari berkas bahasa. Semua teks antarmuka ada di `i18n/locales/{id,en}`.
  _Errors are codes; screens show locale texts; every interface text lives in the locale files._
- Waktu disimpan dalam UTC dan ditampilkan dalam WIB.
  _Times are stored in UTC and shown in WIB._
- Komentar kode singkat, berbahasa Inggris, dan menjelaskan kenapa.
  _Comments are short, in English, and explain why._
- Setiap perubahan disertai tes dengan data karangan. `npm run check` harus lolos, dan hasilnya dilihat di browser sebelum
  disebut selesai.
  _Every change comes with tests on made-up data; check must pass; look at the result in a browser before calling it done._
- Perubahan tabel lewat berkas baru di `database/migrations/`. `database/01_tabel.sql` dan migrasi yang sudah dirilis tidak
  diubah lagi.
  _Table changes are new migration files; the first script and released migrations never change._

## 6. Keamanan dan Privasi / Security and Privacy

- **Repo ini publik.** Kata sandi, alamat server, nama database sumber, serta isi folder `Data` dan `Arsip` di luar repo
  (dulu `internal/` dan `references/`) tidak pernah masuk ke kode, dokumen, catatan, commit, atau log.
  _This repo is public: no passwords, server addresses, source database names or anything from the Data and Arsip
  folders beside it (internal/ and references/ before), anywhere._
- **Jangan pernah menyambung ke database di server** dari komputer pengembang, dan jangan membuka port database ke internet.
  _Never connect to the server's databases from a developer's computer; never open the database port to the internet._
- **Data pribadi asli tidak pernah dipakai** di kode, tes, contoh, atau catatan.
  _Real personal data never appears in code, tests, samples or notes._
- Aturan berikut dijaga tes; jangan dilonggarkan tanpa persetujuan Pemilik: hanya data `TERBUKA` yang tayang, publik hanya
  melihat versi yang disetujui, kelompok di bawah 10 orang disamarkan, kolom pribadi tidak disimpan di salinan data, dan
  baris rinci hanya lewat izin.
  _These rules are tested and never loosened without the owner: only open data is public, only the approved version is
  shown, groups below ten people are masked, personal columns are never stored in a data copy, detail rows need
  permission._
- **Dilonggarkan Pemilik pada 22 Desember 2026:** tabel baris rinci di dashboard boleh tampil ke publik bila sakelar
  "Tampilkan ke Publik" dinyalakan dan disetujui bersama dashboard-nya. Syaratnya data `TERBUKA`, bukan data orang, dan
  baris rincinya sudah terbuka untuk anggota ruang kerja. Tabelnya tampil per halaman tanpa unduhan, nomor HP dan e-mail
  disamarkan, dan data pencari kerja tidak pernah tampil ke publik.
  _Loosened by the owner on 22 December 2026: a detail-row table on a dashboard may go public when switched on and
  approved with its dashboard, only for open data that is not about people and whose rows members may already read;
  paged, no download, phone numbers and e-mail addresses masked, job seekers never public._
- **Dilonggarkan Pemilik pada 22 Desember 2026 (angka tepat):** grafik dari data orang, misalnya pencari kerja, boleh
  menampilkan angka persis seperti di Tableau, termasuk kelompok berisi 1 sampai 9 orang, di halaman publik maupun untuk
  yang login. Syaratnya Admin menyalakan "Angka Tepat tanpa Penyamaran" di dataset itu. Bawaannya mati, setiap
  perubahannya tercatat, dan siapa pun yang boleh mengubah dataset boleh mematikannya. Nilai terkecil dan terbesar tetap
  tidak tersedia, tabel baris rinci tetap disamarkan, dan baris data pencari kerja tetap tidak pernah tampil ke publik.
  _Loosened by the owner on 22 December 2026 (exact figures): charts from data about people may show exact figures as in
  Tableau, groups of 1 to 9 included, to visitors and members alike, once an administrator switches on "Angka Tepat tanpa
  Penyamaran" for that dataset; off by default, logged, and anyone who may edit the dataset may switch it off; no
  smallest or largest value, detail rows stay masked, job-seeker rows are never public._

## 7. Git dan Rilis / Git and Releases

1. `git pull --ff-only`. Bila gagal, berhenti dan tanyakan Pemilik / if it fails, stop and ask the owner.
2. `npm run check`, dan `npm run test:integration` bila API atau database berubah / when the API or database changes.
3. `npm run version:set -- X.Y.Z`, lalu perbarui / then update `CHANGELOG.md`, `README.md`, `docs/PANDUAN-ADMIN.md`, dan
   `docs/ai/`.
4. Commit dengan pesan apa dan kenapa / say what and why. `git fetch origin --tags`, lalu pastikan / make sure
   `git log HEAD..origin/main` kosong / is empty.
5. `git tag -a vX.Y.Z`, push `main` dan tagnya / and the tag. Tanpa / never `--force`; tag tidak pernah dipindah / tags
   never move.
6. Pastikan `CI` dan `Server` di GitHub lolos, lalu server diperbarui dengan `./update.sh` / both workflows pass, then the
   server runs `./update.sh`.

## 8. Memori Proyek / Project Memory

| Berkas / File          | Isi / Contents                                                         | Diperbarui / Updated                   |
| ---------------------- | ---------------------------------------------------------------------- | -------------------------------------- |
| `docs/ai/HANDOFF.md`   | Posisi terakhir dan langkah berikutnya / where work stands, next steps | Setiap pekerjaan ditutup / every close |
| `docs/ai/MEMORY.md`    | Kondisi terkini dan peta proyek / current state and map                | Bila berubah / when it changes         |
| `docs/ai/HISTORY.md`   | Permintaan, perubahan, dan persetujuan per rilis / per release         | Setiap rilis / every release           |
| `docs/ai/DECISIONS.md` | Keputusan, alasan, dan pemutusnya / decisions, reasons, who            | Setiap keputusan / every decision      |
| `docs/ai/LESSONS.md`   | Jebakan teknis dan solusinya / traps and fixes                         | Setiap jebakan baru / every new trap   |

Ditulis dalam dua bahasa, singkat, bertanggal, dan ikut di-commit. Bila catatan dan kode berbeda, percayai kodenya.
_Bilingual, short, dated, and committed. If notes and code disagree, trust the code._
