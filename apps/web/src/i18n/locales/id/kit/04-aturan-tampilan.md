# Aturan Tampilan, Teks, dan Privasi

Dashboard dibaca masyarakat dan pimpinan. Aturan ini membuat semua dashboard terasa satu keluarga.

## Judul dan Teks

- Judul, nama halaman, dan label memakai huruf kapital judul. Bahasa Indonesia mengikuti PUEBI: setiap kata diawali
  huruf kapital, kecuali kata tugas seperti di, ke, dari, pada, untuk, dengan, dan, atau, yang, dan per yang tidak di
  awal. Contoh: "Lowongan Kerja per Provinsi", "Pencari Kerja Menurut Pendidikan".
- Bahasa Inggris memakai Title Case: "Job Vacancies by Province".
- Isi selalu `title_en`, `subtitle_en`, `text_en`, dan isian `_en` lain yang dipakai.
- Kalimat pendek dan faktual, dengan istilah yang lazim di Indonesia. Tanpa basa-basi dan tanpa emoji.
- Judul grafik menyebut apa yang dihitung dan pembaginya. Satuan ditulis di judul, subjudul, atau `format`
  (misalnya `"suffix": " orang"`), bukan di dalam angka.

## Warna

- Pilih satu susunan warna untuk dashboard di `theme.palette`. Grafik tidak perlu `style.palette` supaya ikut dashboard.
- Delapan warna pertama susunan itu dipakai berurutan. Warna mengikuti nama: anggota yang sama, misalnya Laki-laki,
  berwarna sama di semua grafik di halaman itu.
- `style.colors` hanya dipakai bila warnanya bermakna, misalnya warna tetap untuk Laki-laki dan Perempuan.
- Satu grafik memakai satu sumbu angka, kecuali Batang dan Garis yang memang membandingkan dua satuan.

Susunan warna yang tersedia (`palette`):

{{palettes}}

## Angka dan Data

- Tidak Ada Data bukan nol. Jangan menambah filter atau rumus yang mengubah isi kosong menjadi 0, kecuali memang berarti
  nol.
- Sumber dan Data per tampil sendiri di bawah dashboard dari pengaturan data. Jangan menulis ulang sumber atau tanggal
  di teks, karena teks tidak ikut diperbarui.
- Setiap grafik punya tabel di baliknya (Lihat Tabel). Tabel `TABLE` dipakai bila angka persisnya yang penting.
- Urutkan kategori menurut angka (`"by": "VALUE"`) bila yang dibandingkan besarnya; menurut nama atau waktu bila
  urutannya bermakna, misalnya bulan atau jenjang pendidikan.

## Privasi

- Data tentang orang (bertanda Tentang Orang di 01-data-dan-kolom.md) disamarkan: kelompok berisi kurang dari 10 orang tidak
  ditampilkan angkanya, kecuali Admin menyalakan Angka Tepat tanpa Penyamaran untuk data itu. Jangan mencoba memecah kelompok supaya
  angka kecil terlihat.
- Tabel baris rinci (`ROWS`) dari data tentang orang tidak pernah tampil ke publik. Jangan mengisi `public_rows: true`
  untuk data itu.
- Hanya data berklasifikasi TERBUKA yang bisa tampil ke publik. Dashboard dari data TERBATAS atau TERTUTUP tetap bisa
  dibuat untuk anggota ruang kerja.

## Susunan Halaman

- Urutan yang lazim: filter di atas, lalu Angka Kunci sebaris (3 × 4 masing-masing, empat dalam satu baris), lalu grafik
  utama, lalu rincian dan tabel.
- Kotak sebaris sama tingginya, dan baris penuh 12 kolom tanpa celah.
- Satu halaman satu pesan. Bila isinya banyak, pecah menjadi beberapa halaman.
