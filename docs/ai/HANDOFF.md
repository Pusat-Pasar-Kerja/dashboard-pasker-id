# Serah Terima / Handoff

_Diperbarui / Updated: 2026-12-22 · v0.2.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.2.0 dirilis di GitHub dan menunggu dipasang Pemilik dengan `./update.sh v0.2.0`. Server masih menjalankan v0.1.1
  dengan data lowongan.
  _v0.2.0 is released on GitHub and waits for the owner to install it; the server still runs v0.1.1 with vacancy data._
- Empat dashboard (Kebutuhan Tenaga Kerja, Persediaan Tenaga Kerja, Struktur Ketenagakerjaan, IPK Pekerjaan Hijau) dan 18
  dashboard kecil untuk halaman Informasi Pasar Kerja Pasker ID siap diimpor. Langkah lengkapnya untuk Pemilik ada di
  `internal/langkah-pasang-v0.2.0.md`, dengan skrip pemasangan di `internal/pasang-server/`. Keduanya di luar git.
  _Four dashboards and 18 small ones for the Pasker ID labour market page are ready to import; the owner's steps and the
  setup script are in internal/, outside git._
- Semua diuji dengan data karangan yang bentuk tabelnya sama dengan view di server: `npm run check`,
  `npm run test:integration`, uji impor bolak-balik 22 dari 22 dashboard sama, dan tampilan di 1920, 1536, 768, 375, dan
  298 piksel.
  _Everything was tested on made-up data shaped like the server's views: checks, integration tests, a round-trip import
  (22 of 22 the same) and the screen sizes above._

## Mencoba di Komputer / Trying It Locally

`npm install`, `npm run db:init`, `npm run db:seed`, lalu `npm run dev`. Buka `http://127.0.0.1:5183/dashboard/`. Akun
contohnya ada di `.local-db/akun-contoh.txt`, yang tidak ikut ke git.
_The four commands above, then the address; the sample accounts are in a file that git ignores._

## Langkah Berikutnya / Next Steps

1. **Pemilik memasang v0.2.0** dengan tahap A sampai G di `internal/langkah-pasang-v0.2.0.md`: pembaruan, skrip view di
   DBeaver, skrip pemasangan, pemeriksaan angka, penayangan, lalu penggantian 18 kotak Tableau.
   _The owner installs v0.2.0 following stages A to G._
2. **Catat hasilnya di sini:** angka yang berbeda dengan Tableau, lama pembaruan data pencari kerja, dan tinggi kotak di
   halaman Pasker ID yang asli.
   _Record the outcome here: figures that differ from Tableau, refresh times, and box heights on the real page._

## Menunggu Pemilik / Waiting for the Owner

- **Sisa celah penyamaran kelompok kecil.** Ini hanya berlaku untuk data orang yang Angka Tepat-nya mati; data pencari
  kerja di keempat dashboard memakai Angka Tepat. Hasil uji acak dengan data karangan:
  - Grafik tiga kolom: pada data jarang, kelompok masih bisa dihitung dari gabungan grafik dua kolom dan satu kolom (762 dan
    1.217 dari 2.000 tabel, dengan 20% dan 40% sel kosong). Menutupnya berarti menyamarkan seluruh data sekali untuk semua
    grafiknya, sebuah perubahan rancangan.
  - Grafik 10 teratas dengan Lainnya: 64 dan 220 dari 2.000 tabel jarang masih membuka satu kelompok.
  - Grafik dua kolom: 15 dari 1.500 tabel jarang, batas cara memilih penyamar tambahan.
  - Data yang terhubung ke data lain tidak memakai Kelompok Terkecil miliknya sendiri.

  Pilihannya: menerima sisa ini, atau menyamarkan seluruh data sekali.
  _What is left of the small-group gaps, only for people data without exact figures (the four dashboards' job-seeker data
  uses exact figures): three-field charts, top-10 charts with Lainnya, some sparse two-field charts, and linked datasets
  that ignore their own smallest group. Accept, or mask each dataset as a whole once._
- Periode Sakernas: Tableau menyebut Februari 2025, sedangkan nama berkas Excel tim data menyebut Februari 2026. Pemilik
  memastikannya di tahap B langkah 4.
  _The Sakernas period: Tableau says February 2025, the data team's file name February 2026; the owner confirms it._
- Judul dua kotak di halaman Pasker ID: disarankan menjadi "Tren Lowongan Kerja" dan "Tren Pencari Kerja Terdaftar".
  _Two box headings on the Pasker ID page: suggested new names._
- Batas 10 orang per kelompok, pembulatan ke kelipatan 5 di halaman publik, pembaruan bulanan untuk data pencari kerja, dan
  pejabat yang menyetujui penayangan.
  _The limit of ten people per group, rounding to fives on public pages, the monthly update and who approves publishing._

## Batas yang Diketahui / Known Limits

- Di HP, kartu angka setinggi versi laptop (misalnya 208 piksel). Isinya utuh; memendekkannya mengubah tinggi 18 kotak
  embed.
  _On phones key figure cards keep their laptop height._
- Tab halaman dashboard tetap biru Pasker, juga di dashboard dengan susunan warna lain.
  _Page tabs stay Pasker blue on dashboards with other colour sets._
- Unduhan PNG satu grafik tetap polos, tanpa warna kartunya.
  _A single chart's PNG stays plain._
- Ungu anggur belum ditawarkan sebagai warna tambahan di pilihan warna.
  _Grape is not offered as an extra colour yet._
- Di HP, peta panas Keahlian dan tabel yang lebar digeser ke samping di dalam kartunya.
  _On phones the skills heatmap and wide tables scroll sideways inside their cards._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0005`). Perubahan tabel lewat migrasi baru,
  mulai `0006`.
  _The first script and released migrations; table changes are new migrations from 0006._
- Dokumen rancangan awal milik Pemilik dan folder `internal/` ada di komputer Pemilik saja, di luar git.
  _The owner's first blueprint and internal/ stay on the owner's computer, outside git._

## Belum Diperiksa / Not Checked

- Pembaruan dari v0.1.1 di server yang sebenarnya, data asli, dan halaman Pasker ID yang asli. Langkah pembaruan dari rilis
  lama diuji lewat alur kerja `Server` (kunci koneksi dibuat di langkah build).
  _The update from v0.1.1 on the real server, real data and the real Pasker ID page; the build step that makes the key is
  tested in the Server workflow._
- Kecepatan di server dan dengan data asli.
  _Speed on the server and with real data._
- Safari dan perangkat sungguhan; semua tampilan diukur di Chromium dengan ukuran layar tiruan.
  _Safari and real devices; all screens were measured in Chromium with emulated sizes._
- Firewall di depan situs: apakah alamat pengunjung diteruskan (Langkah 8 panduan server), dan apakah isi permintaan seperti
  rumus dan SQL ditahan (bagian 9).
  _Whether the firewall passes the visitor's address on (step 8 of the server guide) and whether it blocks formulas and SQL
  in requests (section 9)._
- Naskah PP Nomor 33 Tahun 2026 belum dicocokkan dengan JDIH.
  _The text of that regulation has not been compared with the official source._
