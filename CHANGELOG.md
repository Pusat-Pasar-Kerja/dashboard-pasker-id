# Catatan Perubahan

Perubahan Dashboard Pasker ID, dari yang terbaru. Nomor versinya mengikuti
[Semantic Versioning](https://semver.org/lang/id/), dan setiap rilis punya tag `vX.Y.Z` di repositori ini.

## [0.1.1] - 2026-12-20

Satu database sekarang cukup untuk semuanya, termasuk data sumbernya.

### Berubah

- Database aplikasi ini boleh menjadi sumber data, asalkan akun bacanya hanya bisa melihat tabel atau view berawalan
  `sumber_`. Akun yang bisa melihat tabel lain di sana ditolak, dan pesannya menyebutkan sebabnya.
- [Panduan server](docs/deploy/vps-deploy.md) menjelaskan cara memakai satu database.

## [0.1.0] - 2026-12-20

Versi pertama. Semua bagiannya sudah bisa dipakai dengan data contoh. Pemasangannya mengikuti
[panduan server](docs/deploy/vps-deploy.md), dan data aslinya dihubungkan setelah itu.

### Ditambahkan

**Untuk publik**

- Galeri semua dashboard yang tayang, dengan pencarian, urutan, dan satu sakelar untuk menutupnya.
- Halaman dashboard dengan beberapa halaman, saringan, klik satu grafik untuk menyaring yang lain, serta tombol Urungkan,
  Ulangi, Atur Ulang, Putar, Segarkan, Unduh, Layar Penuh, dan Bagikan.
- Saringan yang dipilih ikut tersimpan di alamat halaman, jadi penerima tautan melihat tampilan yang sama.
- Unduhan gambar (PNG), dokumen (PDF), Excel, dan CSV, lengkap dengan sumber, tanggal data, dan saringannya.
- Tautan pendek dan kode QR untuk setiap tayangan.
- Iframe yang lebarnya mengikuti tempatnya dan tingginya mengikuti isinya, dengan daftar website yang boleh memasang.
- Menu aksesibilitas di setiap halaman, tampilan terang, gelap, dan kontras tinggi, serta bahasa Indonesia dan Inggris.

**Untuk penyunting**

- Data dari berkas Excel dan CSV atau dari database MySQL dan MariaDB, dengan perapian otomatis, kolom hitungan, data
  pelengkap, dan jadwal pembaruan.
- Excel yang disusun sebagai laporan atau tabel pivot langsung terbaca: judul di atas tabel, judul kolom dua baris, dan sel
  yang digabung ke bawah. Baris jumlah, catatan, dan tanda tangan dilewati, jadi angkanya tidak terhitung dua kali.
- Penyusun grafik dengan 12 jenis grafik, penyusun dashboard yang isinya digeser di kanvas, dan penyusun cerita data.
- Riwayat versi yang bisa dikembalikan, dan Tempat Sampah selama 30 hari.
- SQL Lab untuk melihat isi database sumber tanpa bisa mengubahnya, bila diizinkan Admin.

**Untuk Admin**

- Pengajuan Tayang: menyetujui atau mengembalikan satu versi dengan catatan. Perubahan sesudahnya menunggu persetujuan
  baru.
- Tayangan Publik: menyalakan, mematikan, mengatur masa tayang, dan mengatur iframe setiap tautan.
- Ruang kerja dengan peran Penyunting dan Pembaca, akun, pemulihan akun, koneksi data, pengaturan situs, dan log
  aktivitas.

**Perlindungan data**

- Kolom pribadi tidak pernah disimpan. Kelompok yang berisi terlalu sedikit orang tidak ditampilkan, termasuk namanya.
- Di halaman publik, jumlah orang dibulatkan ke kelipatan 5. Nilai terkecil dan terbesar tidak tersedia untuk data tentang
  orang.
- Hanya data yang ditandai Terbuka oleh Admin yang bisa tayang. Bila tandanya dicabut, halaman publiknya ikut tertutup.
- Baris rinci dibuka per orang dengan tujuan dan batas waktu, tercatat setiap halamannya, dan tidak pernah tampil di
  halaman publik.
- Data baru yang barisnya berkurang banyak ditahan sampai ada yang memutuskan.

**Untuk pengelola server**

- Satu skrip untuk memasang, memperbarui, kembali ke versi lama, mencadangkan, memulihkan, dan memeriksa.
- Cadangan setiap malam, dan API yang menyala sendiri setelah server atau aplikasinya mati.
- Batas percobaan masuk dan batas beban untuk setiap alamat pengunjung, jadi satu orang tidak bisa memperlambat situs bagi
  yang lain.

### Batasnya

- Data sumber yang didukung baru MySQL, MariaDB, Excel, dan CSV.
- Belum ada pemberitahuan lewat email. Yang menunggu tampil sebagai angka di menu.
