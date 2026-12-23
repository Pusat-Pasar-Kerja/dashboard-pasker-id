# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-23 11.30 WIB · versi / version v0.2.0 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.2.0 terpasang di server sejak 23 Desember 2026. Sepuluh data dibuat lewat skrip pemasangan, keempat dashboard besar
  tayang setelah angkanya dicocokkan Pemilik, dan ke-18 dashboard kecil tayang dengan kode embed-nya. View lama
  `sumber_lowongan` sudah dihapus.
  _v0.2.0 runs on the server: ten datasets, the four dashboards public after the owner checked them, the 18 small ones
  public with their embed codes, and the old view dropped._
- Selama pemasangan, Struktur Ketenagakerjaan diubah supaya menghitung pengangguran dari data (Februari 2026, 7.243.605
  orang), dan Jenis Isi ID Lowongan di dua data hijau dikembalikan ke Teks (`DECISIONS.md`, `LESSONS.md`).
  _During installation, unemployment became computed from the data and the green vacancy ID went back to text._

## Sedang Dikerjakan / In Progress

- Pemilik sendiri mengganti 18 kotak Tableau di halaman Informasi Pasar Kerja dengan kode dari `kode-embed.html`.
  _The owner is swapping the 18 Tableau boxes on the labour market page._

## Sudah Dicoba dan Gagal / Tried and Failed

- Jenis Isi ID Lowongan sebagai Angka Bulat: di server semua isinya tidak terbaca, dan salinan datanya ditahan
  (`LESSONS.md`).
  _Typing the vacancy ID as a whole number held the copy on the server._
- Skrip view pencari kerja di DBeaver terputus; lewat MobaXterm berhasil (`LESSONS.md`).
  _The job-seeker view script dropped in DBeaver and worked in MobaXterm._

## Langkah Berikutnya / Next Steps

1. Catat hasil pemeriksaan halaman Informasi Pasar Kerja di laptop dan HP: kotak utuh tanpa batang gulir, dua kotak
   sebaris sama tinggi, Pilih Tahun, Lihat Semua, dan tombolnya.
   _Record the check of the labour market page on laptop and phone._
2. Data karangan untuk uji lokal memakai ID lowongan hijau berupa angka; samakan bentuknya dengan ID di server supaya uji
   lokal menangkap kesalahan seperti ini.
   _Make the sample green vacancy IDs look like the real ones._

## Menunggu Pemilik / Waiting for the Owner

- Kabari tim data: sel Pengangguran di Excel Sakernas (7,28) sama dengan angka Februari 2025, dan 61.898 pencari kerja
  punya kelompok umur yang tidak cocok dengan umurnya.
  _Tell the data team about the stale unemployment cell and the age groups that do not match ages._
- Keputusan sesi 22 Desember malam di `DECISIONS.md` ("Dipilih atas Permintaan Pemilik") masih sementara.
  _The evening's decisions are provisional until the owner responds._
- Sisa celah penyamaran, hanya untuk data orang yang Angka Tepat-nya mati: diterima, atau setiap data disamarkan sekali
  untuk semua grafiknya.
  _Remaining masking gaps for people data without exact figures._
- Memori tabel sementara MariaDB 256 MB lewat `SET GLOBAL` belum dipastikan sudah berlaku, dan hilang bila MariaDB
  dinyalakan ulang; supaya tetap, tulis di berkas pengaturannya saat situs sepi. Pastikan juga DBeaver tersambung lewat
  SSH Tunnel.
  _The larger temporary table memory is not confirmed and is lost on a restart unless written to the config; check that
  DBeaver uses an SSH tunnel._
- Batas 10 orang per kelompok, pembulatan kelipatan 5, pembaruan bulanan data pencari kerja, dan pejabat yang menyetujui
  penayangan.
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

- Halaman Informasi Pasar Kerja yang asli dengan kotak barunya, Safari, dan perangkat sungguhan.
  _The real labour market page with its new boxes, Safari and real devices._
- Total berjalan yang kosong sejak kelompok tersembunyi pertama hanya diuji dengan tes, belum dilihat di browser.
  _Running totals that go empty after the first hidden group were tested, not seen in a browser._
- Firewall di depan situs (Langkah 8 dan bagian 9 panduan server) dan naskah PP Nomor 33 Tahun 2026 di JDIH.
  _The firewall in front of the site and the text of that regulation._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
