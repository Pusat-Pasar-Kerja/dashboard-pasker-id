# Grafik, Cara Menghitung, Filter, dan Rumus

## Jenis Grafik (`chart_type`)

Kolom Kategori menyebut banyaknya isi `dims`, Warna menyebut `series`, dan Angka menyebut banyaknya isi `measures`.
Bila `series` dipakai, grafik hanya boleh punya satu angka, kecuali Grafik Sebar.

{{chartTypes}}

Catatan:

- Angka Kunci menampilkan satu angka besar. Dengan satu kategori tanggal ia bisa membandingkan dengan periode
  sebelumnya (`style.kpi.compare`) dan menampilkan garis kecil (`style.kpi.spark`).
- Batang dan Garis memberi setiap angka bentuknya sendiri: `"mark": "BAR"`, `"LINE"`, atau `"AREA"`, dan sumbunya
  `"axis": "LEFT"` atau `"RIGHT"`.
- Peta Wilayah membutuhkan kolom berisi nama atau kode provinsi atau kabupaten/kota. `style.map_level` berisi
  `PROVINCE` atau `REGENCY`.
- Grafik Sebar: angka pertama mendatar, angka kedua tegak, angka ketiga menjadi besar titiknya.

## Cara Menghitung (`agg`)

{{aggregations}}

## Tampilkan sebagai (`calc`)

{{calculations}}

## Filter untuk Pembaca

Filter dipasang sebagai kotak `FILTER` di dashboard. `config.targets` menyebut kolom yang disaring di setiap data; satu
filter boleh menyaring beberapa data sekaligus bila kolomnya sama, misalnya tahun.

{{controls}}

- `config.multiple: true` membolehkan memilih lebih dari satu.
- `config.default` berisi pilihan awal, misalnya `{ "values": ["2026"] }`.
- `config.all_pages: true` membuat filter berlaku di semua halaman.
- `config.reference_choice: true` menampilkan pilihan **Dihitung per** (Tanggal Data atau Hari Ini) di bawah filter,
  untuk kolom yang memakai `TANGGAL_ACUAN()`.

## Operasi Filter Tetap (`op`)

- `IN` dan `NOT_IN`: termasuk atau tidak termasuk daftar `values`.
- `BETWEEN`, `GTE`, `LTE`: angka atau tanggal (`YYYY-MM-DD`) dengan `from` dan `to`.
- `CONTAINS`: berisi teks di `values`.
- `LAST`: periode terbaru sebanyak `count`, dengan `grain`.
- `IS_NULL` dan `NOT_NULL`: kosong atau terisi.

## Rumus Kolom Hitungan

Kolom hitungan dibuat penyunting di halaman data (**Tambah Kolom Hitungan**) atau lewat **Buat Filter dengan Rumus** di
penyunting dashboard. Berkas impor tidak bisa membuat kolom baru. Bila dashboard butuh kolom baru, tulis usulan
rumusnya di luar blok kode supaya penyunting bisa membuatnya dulu.

- Nama kolom ditulis di dalam kurung siku: `[lamaran]`.
- Desimal memakai titik, dan isian fungsi dipisah koma: `ROUND([upah] / 1000000, 1)`.
- Teks ditulis di antara tanda kutip: `IF([status] = "Aktif", 1, 0)`.
- Pembanding: `=`, `<>`, `<`, `<=`, `>`, `>=`. Penggabung: `AND`, `OR`, `NOT`. Hitungan: `+`, `-`, `*`, `/`.
- `HARI_INI()` sama dengan `TODAY()`, dan `TANGGAL_ACUAN()` sama dengan `REFERENCE_DATE()`.

{{functions}}
