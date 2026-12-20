# Panduan Admin Dashboard Pasker ID

Panduan ini untuk Admin dan Admin Utama: orang yang menentukan siapa yang bekerja di Dashboard Pasker ID dan apa yang
dilihat publik. Tidak perlu menulis kode.

- Cara membaca, menyusun, dan memasang dashboard ada di website, menu **Panduan**.
- Cara memasang aplikasi di server ada di [panduan server](deploy/vps-deploy.md).

## 1. Siapa Boleh Apa

| Peran | Yang bisa dilakukan |
|---|---|
| Admin Utama | Semua yang bisa dilakukan Admin, ditambah mengangkat dan mencabut Admin |
| Admin | Menyetujui dan mematikan tayangan, mengelola ruang kerja, akun, koneksi data, dan pengaturan situs. Bisa bekerja di semua ruang kerja |
| Penyunting | Menyiapkan data, menyusun grafik, dashboard, dan cerita data di ruang kerjanya, lalu mengajukannya untuk tayang |
| Pembaca | Membuka dashboard internal di ruang kerjanya. Cocok untuk pimpinan |
| Pengunjung | Membuka yang sedang tayang, tanpa akun |

Penyunting dan Pembaca ditentukan untuk setiap ruang kerja. Satu orang bisa menjadi Penyunting di satu tim dan Pembaca di
tim lain.

## 2. Hari Pertama

1. Masuk dengan kata sandi sementara, lalu ganti di **Profil Saya**.
2. Buka **Pengaturan Situs** dan isi:
   - **Kontak Bantuan**, misalnya nama tim dan nomor kantor. Tampil di halaman masuk.
   - **Situs yang Boleh Memasang Iframe**, satu alamat per baris.
   - **Judul Galeri** dan **Kalimat Pembuka Galeri**, bila ingin berbeda dari bawaannya.
3. Buka **Ruang Kerja**, lalu tekan **Buat Ruang Kerja**. Satu ruang kerja untuk satu tim atau satu topik.
4. Buka **Pengguna**, lalu tekan **Buat Akun** untuk setiap orang. Kata sandi sementaranya tampil satu kali.
5. Angkat satu Admin lagi, supaya selalu ada yang bisa menyetujui saat Anda tidak di tempat. Langkah ini hanya bisa
   dilakukan Admin Utama.
6. Siapkan data pertama dari berkas Excel atau CSV, atau hubungkan database di **Koneksi Data**.

## 3. Menyetujui Pengajuan

Angka di menu **Pengajuan Tayang** adalah jumlah yang menunggu.

1. Buka **Pengajuan Tayang**, lalu tekan **Lihat Versi** pada pengajuannya.
2. Periksa:
   - [ ] Judulnya menyebut isi dan periodenya.
   - [ ] Angkanya masuk akal. Cocokkan satu atau dua angka dengan sumbernya.
   - [ ] Sumber dan tanggal datanya tertulis dan benar.
   - [ ] Nama orang, kontak, dan keterangan lain tentang seseorang tidak ada.
   - [ ] Saringannya dicoba, dan tampilannya dilihat juga di HP.
3. Tekan **Setujui dan Tayangkan**, atau **Kembalikan** dengan catatan yang jelas. Penyuntingnya membaca catatan itu.

Yang tayang adalah versi yang diajukan. Perubahan sesudahnya harus diajukan lagi, dan selama itu publik tetap melihat
versi lama. Nama kolom, format angka, dan rumus yang diubah di datanya ikut menunggu persetujuan. Angkanya sendiri tetap
diperbarui menurut jadwal datanya.

Bila muncul **Belum Bisa Disetujui**, ada data yang belum ditandai **Terbuka**. Buka datanya, pastikan isinya boleh
dilihat umum, lalu ubah tandanya di bagian **Perlindungan Data**.

## 4. Mematikan dan Mengatur Tayangan

| Keperluan | Caranya |
|---|---|
| Mematikan satu tayangan | **Tayangan Publik**, matikan sakelar **Tayang untuk Publik**. Tautan, kode QR, dan iframe langsung berhenti menampilkan isi |
| Menyalakannya lagi | Sakelar yang sama. Persetujuannya tetap tersimpan, jadi tidak perlu diajukan ulang |
| Mematikan semuanya sekaligus | **Pengaturan Situs**, matikan **Buka Galeri dan Semua Tayangan Publik** |
| Tidak tampil di galeri, tetapi tautannya tetap bisa dibuka | **Tayangan Publik**, **Atur**, tab **Akses**, matikan **Tampil di Galeri** |
| Berhenti sendiri pada tanggal tertentu | **Atur**, tab **Akses**, isi **Tanggal Berakhir** |
| Menyembunyikan tombol, misalnya Unduh | **Atur**, tab **Tampilan**, bagian **Tombol di Atas Tayangan** |
| Mengganti alamat halaman | **Atur**, tab **Akses**, **Alamat Halaman**. Tautan dan iframe lama berhenti bekerja; tautan pendek dan kode QR tetap |

Jumlah dilihat dan diunduh dihitung per hari, tanpa menyimpan data pengunjung.

## 5. Memasang di Website Lain

1. Pastikan alamat websitenya ada di **Pengaturan Situs**, bagian **Situs yang Boleh Memasang Iframe**. Tanda bintang
   mencakup semua subdomain, misalnya `https://*.kemnaker.go.id`.
2. Buka **Tayangan Publik**, tekan **Atur**, tab **Iframe**, lalu salin kodenya.
3. Tempel kode itu sebagai HTML di halaman website. Di WordPress, pakai blok HTML Khusus.

Dengan pilihan **Mengikuti Isi**, lebar iframe mengikuti tempatnya dan tingginya mengikuti isinya, termasuk di HP. Bila
website itu tidak mengizinkan skrip, pilih **Perbandingan Tetap** atau **Tinggi Tetap**.

## 6. Menjaga Data

**Klasifikasi.** Data baru selalu dimulai sebagai **Terbatas**. Hanya Admin yang bisa menandainya **Terbuka**, dan hanya
data **Terbuka** yang bisa tayang. Mengembalikannya menjadi **Terbatas** langsung menutup semua halaman publik yang
memakainya.

**Data tentang orang.** Pilih **Tentang Orang** untuk data seperti pencari kerja atau pelamar. Sesudah itu:

- Kelompok yang berisi terlalu sedikit orang tidak ditampilkan, termasuk namanya. Batasnya ada di **Kelompok Terkecil**,
  paling kecil 10 orang.
- Di halaman publik, jumlah orang dibulatkan ke kelipatan 5. Di ruang kerja angkanya tepat.
- Nilai terkecil dan terbesar tidak bisa dipakai, karena keduanya selalu milik satu orang.

Hanya Admin yang bisa mengurangi perlindungan ini.

**Kolom pribadi.** Kolom seperti NIK, nama orang, email, dan nomor telepon tidak ikut disimpan. Kolom yang meragukan
ditanyakan kepada penyunting. Bila ragu, anggap data pribadi. Pemeriksaan ini hanya pengaman kedua. Yang pertama adalah
tabel sumber yang memang tidak memuat kolom pribadi, jadi mintalah tabel seperti itu kepada tim database.

**Baris jumlah.** Baris seperti "JUMLAH" di Excel tidak ikut disimpan bila angkanya sama dengan penjumlahan baris di atasnya.
Bila tidak sama, baris itu tetap disimpan dan langkah **Periksa Kolom** memberitahukannya. Betulkan atau hapus di berkasnya,
lalu kirim ulang, supaya angkanya tidak terhitung dua kali.

**Tabel pivot Excel.** Pilih susunan Tabular Form (**Design**, **Report Layout**, **Show in Tabular Form**) sebelum dikirim.
Baris seperti "Aceh Total" dan "Grand Total" dilewati, dan nama kelompok yang hanya ditulis sekali dilengkapi sendiri. Pada
susunan bawaan Excel, jumlah tiap provinsi berada di antara rinciannya tanpa tanda, jadi angkanya terhitung dua kali.
**Periksa Kolom** memperingatkannya selama baris "Grand Total" masih ada.

**Data yang ditahan.** Bila barisnya berkurang 10% atau lebih, data baru ditahan dan grafiknya tetap memakai angka lama.
Buka datanya, tab **Pembaruan**, lalu pilih **Pakai Data Ini** atau **Buang**. Tanyakan dulu kepada pemilik datanya kenapa
jumlahnya berkurang.

## 7. Baris Rinci untuk Pimpinan

Grafik sudah menjawab sebagian besar pertanyaan. Bila baris datanya tetap dibutuhkan:

1. Buka datanya, tab **Baris Rinci**. Untuk data tentang orang, pilih **Orang Tertentu** dan atur **Urutan Penyamaran**.
2. Di **Izin per Orang**, pilih orangnya, isi tujuan dan tanggal berakhirnya. Cantumkan nomor suratnya bila ada.
3. Setiap halaman yang dibuka, dicari, atau diunduh tercatat di **Log Aktivitas**: siapa, kapan, saringannya, dan berapa
   baris.

Baris data tentang orang tidak bisa dibuka siapa pun tanpa izin ini, termasuk Admin. Untuk data lain, misalnya lowongan,
baris rincinya bisa dibuka untuk **Semua Anggota**. Baris rinci tidak pernah tampil di halaman publik, iframe, atau tautan
berbagi.

## 8. Akun

| Keadaan | Caranya |
|---|---|
| Orang baru | **Pengguna**, **Buat Akun**. Pilih ruang kerja pertamanya di isian yang sama |
| Lupa kata sandi atau email | **Pemulihan Akun**. Hubungi orangnya lewat kontak yang sudah Anda kenal, bukan yang tertulis di permintaannya, baru kirim tautan reset. Tautannya berlaku terbatas dan hanya sekali pakai |
| Ganti peran atau email | **Pengguna**, lalu ubah akunnya. Orangnya keluar dari semua perangkat dan harus masuk lagi |
| Pindah tugas | Keluarkan dari ruang kerjanya di **Anggota** |
| Berhenti | **Pengguna**, **Nonaktifkan**. Orangnya langsung keluar dari semua perangkat, dan pekerjaannya tetap ada |
| Admin Utama lupa kata sandi | Dipulihkan di server oleh tim teknis, demi keamanan |

Satu akun untuk satu orang. Kata sandi tidak pernah diminta oleh siapa pun, termasuk Admin.

## 9. Menghubungkan Database

1. Minta tim database membuat akun yang hanya bisa membaca tabel yang dibutuhkan. Contoh skripnya ada di
   `database/04_sumber_akun_contoh.sql`.
2. Minta tim server memasang kata sandinya di server dengan nama yang diawali `SOURCE_`, misalnya `SOURCE_LOWONGAN`.
3. Buka **Koneksi Data**, tekan **Tambah Koneksi**, isi alamat dan akunnya, lalu tulis nama itu di **Nama Kata Sandi di
   Server**. Kata sandinya sendiri tidak pernah diisi di website.
4. Tekan **Simpan dan Uji**.

Nyalakan **Izinkan SQL Lab** hanya bila penyuntingnya memang perlu menulis perintah sendiri, karena hasilnya tampil baris
demi baris. Tanpa izin ini, penyunting memilih dari tabel yang tersedia, dan hanya Admin yang bisa menulis SQL.

Database aplikasi ini sendiri boleh menjadi sumber, asalkan akunnya hanya bisa melihat tabel berawalan `sumber_`. Akun yang
bisa melihat tabel lain di sana ditolak.

## 10. Yang Diperiksa Berkala

| Kapan | Yang diperiksa |
|---|---|
| Setiap hari kerja | Angka di **Pengajuan Tayang** dan **Pemulihan Akun** |
| Setiap minggu | Data yang bertanda **Menunggu Keputusan** atau **Gagal Diperbarui** |
| Setiap bulan | **Tayangan Publik**: matikan yang sudah tidak berlaku. **Pengguna**: nonaktifkan yang sudah pindah atau berhenti |
| Setiap tiga bulan | Minta tim server menguji cadangannya dan menyimpan satu salinan di tempat lain |

## 11. Bila Ada Masalah

| Gejala | Yang dilakukan |
|---|---|
| Iframe kosong atau ditolak di website lain | Tambahkan alamat website itu di **Situs yang Boleh Memasang Iframe** |
| Tulisan "Dashboard Tidak Ditayangkan" | Tayangannya dimatikan, sudah berakhir, atau datanya tidak lagi **Terbuka** |
| Tulisan "Angkanya Disamarkan", atau catatan tentang kelompok kecil | Orangnya terlalu sedikit untuk ditampilkan. Kurangi saringannya, atau pakai kelompok yang lebih besar, misalnya provinsi dan bukan kabupaten |
| Angka di halaman publik sedikit berbeda dengan di ruang kerja | Wajar untuk data tentang orang, karena untuk publik dibulatkan ke kelipatan 5 |
| Tulisan "Terlalu banyak permintaan" | Satu jaringan meminta terlalu banyak hitungan baru dalam satu menit. Tunggu sebentar. Bila sering muncul, minta tim server mengulang Langkah 8 di panduan server |
| Angkanya tidak berubah padahal datanya baru | Buka datanya, tab **Pembaruan**. Mungkin ditahan atau gagal diambil |
| **Gagal Tersambung** di Koneksi Data | Tekan **Uji Koneksi** dan baca keterangannya. Biasanya kata sandinya belum dipasang atau servernya menolak sambungan |
| Perubahan Penyunting belum terlihat publik | Versi barunya belum diajukan atau belum disetujui |
| Dashboard atau grafik terhapus | **Tempat Sampah** di ruang kerjanya. Bisa dipulihkan selama 30 hari |
| Ingin kembali ke susunan sebelumnya | Buka penyusunnya, lalu **Riwayat Versi** |
| Website tidak bisa dibuka sama sekali | Hubungi tim server dan kirim alamat halaman serta jam kejadiannya |

## 12. Yang Tidak Boleh Dilakukan

- Memakai satu akun bersama-sama.
- Menandai data **Terbuka** tanpa membaca isi kolomnya.
- Mengirim kata sandi atau tautan reset ke grup percakapan.
- Mengunggah data pencari kerja yang masih memuat nama, NIK, alamat, atau kontak.
- Memberi izin baris rinci tanpa tujuan yang jelas.
