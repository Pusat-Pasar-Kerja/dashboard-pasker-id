# Paket untuk AI: DashBoard oleh Pasker ID

- Ruang kerja: {{workspace}} (`{{code}}`)
- Dibuat: {{date}} WIB, aplikasi versi {{version}}

Paket ini membantu AI menyusun dashboard yang siap diimpor ke DashBoard oleh Pasker ID. Berikan semua berkas paket ini
ke AI, lalu tempel perintah di bawah. Paket tidak memuat kata sandi, alamat server, atau baris data; isinya hanya nama
data, kolom, dan aturan.

## Perintah untuk Ditempel ke AI

```text
{{prompt}}
```

## Langkah

1. Buka percakapan baru di AI, lampirkan semua berkas paket ini (atau satu berkas gabungannya), lalu tempel perintah
   di atas dan ganti bagian Tugas.
2. Salin blok kode JSON dari jawaban AI ke Notepad, lalu simpan dengan nama berakhiran `.json`, misalnya
   `dashboard-lowongan.json`. Pilih Encoding UTF-8.
3. Di DashBoard, buka ruang kerja {{workspace}}, menu Dashboard, lalu tekan **Impor dari Berkas** dan pilih berkasnya.
4. Periksa ringkasannya: setiap data harus bertanda Cocok. Tekan **Impor**. Semuanya masuk sebagai draf.
5. Buka dashboard-nya, periksa dengan 05-daftar-periksa.md, rapikan di penyunting bila perlu, lalu **Ajukan Tayang**.

## Bila Impor Ditolak

1. Di jendela impor, tekan **Salin Pesan Galat**.
2. Tempel pesannya ke percakapan AI yang sama, lalu minta berkas yang sudah diperbaiki.
3. Simpan lagi sebagai `.json`, lalu pilih berkas itu di Impor dari Berkas.

## Memperbarui Dashboard yang Sudah Ada

1. Di Panduan, bagian Templat Awal per Bagian, tekan **Unduh untuk AI** pada dashboard itu. Berkasnya tanpa isi gambar,
   supaya ringan dibaca AI; gambar dashboard tetap dipakai.
2. Berikan berkas itu bersama paket ini ke AI dan sebutkan perubahannya. Minta AI menjaga kunci yang sudah ada dan
   tidak mengubah bagian `pictures`.
3. Di daftar Dashboard, buka menu pada kartu dashboard itu, pilih **Perbarui dari Berkas**, lalu pilih berkas dari AI.
4. Periksa ringkasannya: grafik yang sama tetap dipakai, grafik yang berubah diperbarui, dan grafik baru dibuat.
   Tekan **Perbarui**.
5. Hasilnya menjadi draf terbaru. Alamat, tautan, dan kode embed tetap sama, dan publik tetap melihat versi lama sampai
   versi barunya disetujui.

## Isi Paket

- `00-mulai-di-sini.md`: berkas ini.
- `01-data-dan-kolom.md`: data dan kolom di ruang kerja ini.
- `02-format-berkas.md`: bentuk berkas JSON, contoh siap impor, dan skemanya.
- `03-grafik-dan-rumus.md`: jenis grafik, cara menghitung, filter, dan rumus.
- `04-aturan-tampilan.md`: aturan judul, warna, teks, dan privasi.
- `05-daftar-periksa.md`: yang diperiksa sebelum mengajukan tayang.
