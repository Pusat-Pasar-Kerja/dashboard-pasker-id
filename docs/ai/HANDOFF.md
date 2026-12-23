# Serah Terima / Handoff - Dashboard Pasker ID

Satu halaman, ditimpa setiap kali pekerjaan ditutup. Tanpa kredensial dan data pribadi.
_One page, overwritten whenever work closes. No credentials or personal data._

_Diperbarui / Updated: 2026-12-23 sore / afternoon · versi / version v0.3.1 · cabang / branch `main`._

## Posisi Terakhir / Where It Stands

- v0.3.1 dirilis 23 Desember 2026 atas izin Pemilik; tag `v0.3.1` dipasang setelah CI dan `Server` di GitHub lolos.
  Server menjalankan v0.3.0 (dilaporkan Pemilik "Berhasil!") sampai Pemilik memperbaruinya ke v0.3.1; database tidak
  berubah.
  _v0.3.1 is out, tagged once CI and Server passed; the server runs v0.3.0, as the owner reported, until the owner updates
  it; no database change._
- Isi v0.3.1: tombol mengisi seluruh tempatnya, **Tinggi** dengan tombol minus dan plus di **Letak dan Ukuran**, dan
  kanvas penyusun tidak lagi bergeser 2 piksel ke samping. `npm run check` lolos; dilihat di browser pada 1536 x 776,
  1920 x 1080, 768, dan 375 px, terang, gelap, dan kontras tinggi.
  _In v0.3.1: buttons fill their place, a Height stepper, and the editor canvas no longer scrolls 2 px sideways; checked
  at four sizes and three themes._
- Isi v0.3.0: 23 susunan warna, isi dashboard mengikuti susunan warnanya (`board/board-look.ts`), Warna Tombol, Latar
  Halaman, dan baris sumber yang bisa disembunyikan. Ke-18 dashboard kecil di halaman Informasi Pasar Kerja ikut berwarna
  menurut bagiannya (Struktur Laut, Kebutuhan Ungu, Persediaan Toska) tanpa ditayangkan ulang.
  _In v0.3.0: colour sets, dashboards in their own colours, button colours, page grounds, hideable sources; the 18 small
  embeds follow their section's colours too._

## Sedang Dikerjakan / In Progress

- Tidak ada. Pembaruan server ke v0.3.1 dijalankan Pemilik.
  _Nothing; the owner updates the server to v0.3.1._

## Sudah Dicoba dan Gagal / Tried and Failed

- Label "Ikuti Susunan Warna" untuk Latar Halaman terpecah tiga baris di panel yang sempit; diganti "Otomatis" dengan
  keterangan di bawahnya.
  _The long ground label broke into three lines; it became "Otomatis" with a hint below._

## Langkah Berikutnya / Next Steps

1. Setelah pembaruan, buka keempat dashboard besar. Tombol SIPK kini setinggi tempatnya; bila teks footer dan tombolnya
   belum sama tinggi, samakan angka **Tinggi** keduanya di **Letak dan Ukuran**, lalu Simpan dan Tayangkan.
   _After the update, make the footer text and button the same height where they still differ, then publish._
2. Bila Pemilik ingin tombol atau teks pekat kembali ke biru lama (`#17569A`), pilih "Biru Tua" di daftar warnanya,
   bukan "Biru" (`#1F6CBC`). Latar biru lama sama dengan "Biru Muda".
   _The old button and strong-text blue #17569A is the Biru Tua swatch, not Biru; the old ground equals Biru Muda._
3. Pastikan `bash ops/dashboard.sh status` menyebut backup `pre-deploy` hari itu.
   _Check that status names that day's pre-deploy backup._
4. Data karangan untuk uji lokal memakai ID lowongan hijau berupa angka; samakan bentuknya dengan ID di server.
   _Make the sample green vacancy IDs look like the real ones._

## Menunggu Pemilik / Waiting for the Owner

- Memperbarui server ke v0.3.1, lalu memeriksa keempat dashboard besar.
  _Update the server to v0.3.1, then look at the four big dashboards._
- Kabari tim data: sel Pengangguran di Excel Sakernas (7,28) sama dengan angka Februari 2025, dan 61.898 pencari kerja
  punya kelompok umur yang tidak cocok dengan umurnya.
  _Tell the data team about the stale unemployment cell and the age groups that do not match ages._
- Keputusan sesi 22 Desember malam di `DECISIONS.md` ("Dipilih atas Permintaan Pemilik") masih sementara.
  _The evening's decisions are provisional until the owner responds._
- Memori tabel sementara MariaDB 256 MB lewat `SET GLOBAL` hilang bila MariaDB dinyalakan ulang; tulis di berkas
  pengaturannya saat situs sepi. Pastikan DBeaver tersambung lewat SSH Tunnel.
  _Make the temporary table memory permanent; check that DBeaver uses an SSH tunnel._
- Sisa celah penyamaran untuk data orang tanpa Angka Tepat, batas 10 orang, pembulatan kelipatan 5, pembaruan bulanan data
  pencari kerja, dan pejabat yang menyetujui penayangan.
  _Remaining masking gaps, the group limit, rounding, the monthly update, and who approves publishing._

## Batas yang Diketahui / Known Limits

- Kartu dashboard di tema gelap tetap biru tua seperti website, di atas latar yang mengikuti susunan warna, karena
  kontras grafiknya diuji pada warna kartu itu.
  _In the dark theme cards stay the site's navy over a ground in the colour set, as chart contrast is tested on it._
- Kelabu Elegan dan Arang memakai gradasi peta yang sama (dari kelabu batu).
  _Slate and Charcoal share the same map shades._
- Teks yang butuh lebih banyak baris memanjang sendiri, dan isi di sebelahnya ikut memanjang hanya bila letak dan
  tingginya sama persis.
  _A text that needs more rows grows, and its neighbours grow along only when they share its row and height exactly._
- Backup tidak memuat view. Bila database hilang, view dibuat lagi dengan skripnya di `internal/` sesudah tabel tim data
  dimuat ulang.
  _Backups hold no views; their scripts make them again._
- Di HP, kartu angka setinggi versi laptop, dan peta panas Keahlian serta tabel lebar digeser ke samping di kartunya.
  _On phones key figure cards keep their laptop height; the skills heatmap and wide tables scroll sideways._

## Jangan Disentuh / Do Not Touch

- `database/01_tabel.sql` dan migrasi yang sudah dirilis (`0001` sampai `0005`); perubahan tabel berikutnya mulai `0006`.
  _The first script and released migrations; the next table change is 0006._
- Folder `internal/` dan rancangan awal Pemilik tetap di komputer Pemilik, di luar git.
  _internal/ and the owner's first blueprint stay outside git._

## Belum Diperiksa / Not Checked

- PDF unduhan dengan susunan warna baru belum dibuka. Halamannya digambar dengan fungsi yang sama dengan PNG
  (`paintPage`), dan PNG-nya sudah dilihat.
  _The PDF download in the new colours was not opened; its pages come from the same paintPage as the PNG, which was._
- Safari dan perangkat sungguhan.
  _Safari and real devices._

Mencoba di komputer: `npm install`, `npm run db:init`, `npm run db:seed`, `npm run dev`, lalu
`http://127.0.0.1:5183/dashboard/`; akun contoh di `.local-db/akun-contoh.txt`.
_To try it locally, run those four commands and open the address; sample accounts are in a file git ignores._
