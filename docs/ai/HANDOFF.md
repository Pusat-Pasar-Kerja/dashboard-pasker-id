# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-22 20.40 WIB · versi / version v0.2.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.2.0 dirilis dengan tag `v0.2.0`, lolos `CI` dan uji pemasangan `Server`, dan menunggu dipasang Pemilik dengan
  `./update.sh v0.2.0`. Server masih menjalankan v0.1.1 dengan data lowongan.
  _v0.2.0 is tagged and passes both workflows; the server still runs v0.1.1 until the owner installs it._
- Empat dashboard dan 18 dashboard kecil pengganti kotak Tableau di halaman Informasi Pasar Kerja siap diimpor. Langkah
  Pemilik ada di `internal/langkah-pasang-v0.2.0.md` (tahap A sampai G) dan skripnya di `internal/pasang-server/`, di luar
  git. Semuanya dicoba dengan data karangan: impor bolak-balik 22 dari 22 sama, dan tampilan diukur di 1920, 1536, 768,
  375, dan 298 piksel.
  _Four dashboards and 18 small ones are ready to import; the owner's steps and the setup script are in internal/. All
  tried on made-up data._

## Sedang Dikerjakan / In Progress

- Tidak ada. / Nothing.

## Sudah Dicoba dan Gagal / Tried and Failed

- Aturan "kelompok yang sendirian di barisnya tidak dipilih sebagai penyamar" pada grafik tiga kolom membuka lebih banyak
  kelompok, jadi hanya dipakai untuk dua kolom (`DECISIONS.md`).
  _The lone-group rule opened more groups on three fields, so it applies to two fields only._
- Uji pemasangan tanpa terminal berhenti di pertanyaan migrasi; kini dijawab lewat `script` (`LESSONS.md`).
  _The installation test stopped at the migration question without a terminal; it now answers through script._

## Langkah Berikutnya / Next Steps

1. Pemilik memasang v0.2.0 mengikuti tahap A sampai G di `internal/langkah-pasang-v0.2.0.md`.
   _The owner installs v0.2.0 following stages A to G._
2. Catat hasilnya di sini: angka yang berbeda dengan Tableau, lama pembaruan data pencari kerja, dan tinggi kotak di
   halaman Pasker ID yang asli.
   _Record the outcome here: figures that differ from Tableau, refresh times, and box heights on the real page._

## Menunggu Pemilik / Waiting for the Owner

- Keputusan sesi 22 Desember malam di `DECISIONS.md` ("Dipilih atas Permintaan Pemilik") masih sementara.
  _The evening's decisions are provisional until the owner responds._
- Sisa celah penyamaran, hanya untuk data orang yang Angka Tepat-nya mati (data pencari kerja keempat dashboard memakai
  Angka Tepat). Uji acak dengan data karangan: grafik tiga kolom pada data jarang (762 dan 1.217 dari 2.000 tabel), 10
  teratas dengan Lainnya (64 dan 220 dari 2.000), grafik dua kolom (15 dari 1.500), dan data terhubung yang tidak memakai
  Kelompok Terkecil miliknya. Pilihannya: diterima, atau setiap data disamarkan sekali untuk semua grafiknya.
  _Remaining masking gaps, only for people data without exact figures: accept them, or mask each dataset once._
- Periode Sakernas: Tableau menyebut Februari 2025, nama berkas Excel menyebut Februari 2026 (tahap B langkah 4).
  _The Sakernas period, confirmed by the owner at stage B._
- Judul dua kotak di halaman Pasker ID: "Tren Lowongan Kerja" dan "Tren Pencari Kerja Terdaftar".
  _Two box headings on the Pasker ID page._
- Batas 10 orang per kelompok, pembulatan kelipatan 5 di halaman publik, pembaruan bulanan data pencari kerja, dan pejabat
  yang menyetujui penayangan.
  _The group limit, rounding, the monthly update, and who approves publishing._

## Batas yang Diketahui / Known Limits

- Di HP, kartu angka setinggi versi laptop, dan peta panas Keahlian serta tabel lebar digeser ke samping di kartunya.
  _On phones key figure cards keep their laptop height; the skills heatmap and wide tables scroll sideways._
- Tab halaman dashboard tetap biru Pasker, unduhan PNG satu grafik tetap polos, dan ungu anggur belum ada di pilihan warna.
  _Page tabs stay Pasker blue, a single chart's PNG stays plain, and grape is not an extra colour yet._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0005`); perubahan tabel berikutnya mulai `0006`.
  _The first script and released migrations; the next table change is 0006._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- Pembaruan dari v0.1.1 di server yang sebenarnya, data asli, halaman Pasker ID yang asli, dan kecepatannya di server.
  _The update on the real server, real data, the real Pasker ID page, and speed on the server._
- Safari dan perangkat sungguhan; tampilan diukur di Chromium dengan ukuran layar tiruan.
  _Safari and real devices; screens were measured in Chromium._
- Total berjalan yang kosong sejak kelompok tersembunyi pertama hanya diuji dengan tes, belum dilihat di browser.
  _Running totals that go empty after the first hidden group were tested, not seen in a browser._
- Firewall di depan situs (Langkah 8 dan bagian 9 panduan server) dan naskah PP Nomor 33 Tahun 2026 di JDIH.
  _The firewall in front of the site and the text of that regulation._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
