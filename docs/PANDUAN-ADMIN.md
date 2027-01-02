# Panduan Admin DashBoard oleh Pasker ID

Panduan ini untuk Admin dan Admin Utama: orang yang menentukan siapa yang bekerja di DashBoard oleh Pasker ID dan apa
yang dilihat publik. Tidak perlu menulis kode.

- Cara membaca, menyusun, dan memasang dashboard ada di website, menu **Panduan**, dengan gambar di langkah-langkahnya.
- Setelah masuk, Admin dan Penyunting juga melihat bagian **Untuk Tim Data** di menu itu: paket berkas untuk menyusun
  dashboard yang siap diimpor, templat awal, perbandingan dengan Tableau, dan daftar periksa sebelum tayang. Admin juga
  melihat **Database dan Akun**.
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
   - **Situs yang Boleh Memasang Kode Embed**, satu alamat per baris.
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
   - [ ] Filternya dicoba, dan tampilannya dilihat juga di HP.
   - [ ] Tabel baris rinci yang ditampilkan ke publik hanya memuat kolom yang boleh dilihat umum.
3. Tekan **Setujui dan Tayangkan**, atau **Kembalikan** dengan catatan yang jelas. Penyuntingnya membaca catatan itu.

Yang tayang adalah versi yang diajukan. Perubahan sesudahnya harus diajukan lagi, dan selama itu publik tetap melihat
versi lama. Nama kolom, format angka, dan rumus yang diubah di datanya ikut menunggu persetujuan. Angkanya sendiri tetap
diperbarui menurut jadwal datanya. Grafik, dashboard, dan cerita data yang dibawa dari ruang kerja lain lewat **Impor dari
Berkas** selalu masuk sebagai draf, jadi penayangannya tetap lewat pengajuan ini. Begitu juga dashboard yang diganti isinya
lewat **Perbarui dari Berkas**: alamat dan kode embed-nya tetap, dan publik tetap melihat versi lama sampai versi barunya
disetujui. Setiap pembaruan dari berkas tercatat di **Riwayat Aktivitas**.

Bila muncul **Belum Bisa Disetujui**, ada data yang belum ditandai **Terbuka**. Buka datanya, pastikan isinya boleh
dilihat umum, lalu ubah tandanya di bagian **Perlindungan Data**.

## 4. Mematikan dan Mengatur Tayangan

| Keperluan | Caranya |
|---|---|
| Mematikan satu tayangan | **Tayangan Publik**, matikan sakelar **Tayang untuk Publik**. Tautan, kode QR, dan tampilannya di website lain langsung berhenti menampilkan isi |
| Menyalakannya lagi | Sakelar yang sama. Persetujuannya tetap tersimpan, jadi tidak perlu diajukan ulang |
| Mematikan semuanya sekaligus | **Pengaturan Situs**, matikan **Buka Galeri dan Semua Tayangan Publik** |
| Tidak tampil di galeri, tetapi tautannya tetap bisa dibuka | **Tayangan Publik**, **Atur**, tab **Akses**, matikan **Tampil di Galeri** |
| Berhenti sendiri pada tanggal tertentu | **Atur**, tab **Akses**, isi **Tanggal Berakhir** |
| Menyembunyikan tombol, misalnya Unduh | **Atur**, tab **Tampilan**, bagian **Tombol di Atas Tayangan** |
| Menyembunyikan baris sumber di bawah dashboard | Penyusun dashboard, tab **Tampilan**, matikan **Tampilkan Sumber Data**, lalu tayangkan versi barunya. Unduhan tetap memuat sumbernya |
| Mengganti alamat halaman | **Atur**, tab **Akses**, **Alamat Halaman**. Tautan dan kode embed lama berhenti bekerja; tautan pendek dan kode QR tetap |

Jumlah dilihat dan diunduh dihitung per hari, tanpa menyimpan data pengunjung.

**Isi unduhan.** Siapa pun yang memilih filter atau mengeklik grafik akan melihat sakelar di menu **Unduh**: **Sesuai
Filter** menyimpan pilihannya, misalnya Kota Depok dan Perempuan, sedangkan **Asli** menyimpan dashboard seperti pertama
dibuka, termasuk filter bawaan dari penyuntingnya. Nama berkasnya menyebut pilihannya. Sakelar yang sama ada di menu
setiap grafik, di cerita data, dan di website yang memasang dashboardnya. Tabel baris rinci, seperti Daftar Lowongan,
tidak ikut di berkasnya; barisnya hanya lewat **Ajukan Unduhan** (bagian 7).

## 5. Memasang di Website Lain

1. Pastikan alamat websitenya ada di **Pengaturan Situs**, bagian **Situs yang Boleh Memasang Kode Embed**. Tanda bintang
   mencakup semua subdomain, misalnya `https://*.kemnaker.go.id`.
2. Buka **Tayangan Publik**, tekan **Atur**, tab **Kode Embed**, lalu salin kodenya.
3. Tempel kode itu sebagai HTML di halaman website. Di WordPress, pakai blok HTML Khusus.

Dengan pilihan **Mengikuti Isi**, lebarnya mengikuti tempatnya dan tingginya mengikuti isinya, termasuk di HP. Di
website yang sama dengan dashboard ini, tingginya tetap mengikuti isi walau baris skripnya tidak ikut terpasang. Bila
website lain tidak mengizinkan skrip, pilih **Perbandingan Tetap** atau **Tinggi Tetap**.

Untuk menggantikan grafik lain yang tingginya tetap, misalnya dari Tableau, isi **Tinggi Minimum (Piksel)** dengan
tinggi kotak lamanya, supaya susunan halaman itu tidak bergeser. Dashboard yang dibuat khusus untuk dipasang di website
lain sebaiknya tidak tampil di galeri: matikan **Tampil di Galeri** di tab **Akses**.

**Isi yang lebih tinggi dari bingkainya.** Di tab **Kode Embed**, bagian **Isi Lebih Tinggi dari Bingkai**:

| Pilihan | Yang terjadi |
|---|---|
| **Bisa Di-scroll** | Isi tetap berukuran asli, dan pembaca menggulirnya di dalam bingkai. Ini bawaannya |
| **Muat Semua** | Seluruh isi, termasuk tulisan, diperkecil sampai muat di bingkai tanpa digulir, paling kecil seperlima ukuran aslinya. Cocok untuk kotak setinggi tetap di website lain |

Pilihan ini tersimpan per tautan setelah **Simpan**, jadi kode yang sudah terpasang di website lain ikut berubah tanpa
disalin ulang. Begitu juga **Tinggi Minimum** dan **Tinggi Maksimum** pada **Mengikuti Isi**: angka yang diisi di
aplikasi berlaku juga pada kode yang sudah terpasang. Bila Tinggi Maksimum dikosongkan, kode yang sudah terpasang tetap
memakai batas yang tertulis di kodenya. Pilihan lain di bagian **Tinggi Embed**, yaitu cara mengatur tingginya serta
angka **Perbandingan Tetap** dan **Tinggi Tetap**, ikut tertulis di kode saat disalin, jadi perubahannya baru berlaku
setelah kodenya disalin dan dipasang ulang.

Dengan **Mengikuti Isi**, isi baru diperkecil bila lebih tinggi dari Tinggi Maksimum. Tanpa Tinggi Maksimum, isinya
tidak pernah diperkecil: bingkai dari kode baru memanjang mengikuti isi, sedangkan kode lama berhenti di batas yang
tertulis di kodenya.

Periksa hasilnya dengan **Lihat Tampilan Embed**. Halaman itu memakai tinggi jendela browser, jadi kecilkan jendelanya
setinggi bingkai di website tadi. Tulisan yang terlalu kecil berarti bingkainya perlu dibuat lebih tinggi.

## 6. Menjaga Data

**Klasifikasi.** Data baru selalu dimulai sebagai **Terbatas**. Hanya Admin yang bisa menandainya **Terbuka**, dan hanya
data **Terbuka** yang bisa tayang. Mengembalikannya menjadi **Terbatas** langsung menutup semua halaman publik yang
memakainya.

**Data tentang orang.** Pilih **Tentang Orang** untuk data seperti pencari kerja atau pelamar. Sesudah itu:

- Kelompok yang berisi terlalu sedikit orang tidak ditampilkan, termasuk namanya. Batasnya ada di **Kelompok Terkecil**,
  paling kecil 10 orang.
- Di halaman publik, jumlah orang dibulatkan ke kelipatan 5. Di ruang kerja angkanya tepat.
- Nilai terkecil dan terbesar tidak bisa dipakai, karena keduanya selalu milik satu orang.
- Data yang menyamarkan kelompok kecil tidak punya daftar **Lihat Semua**. Daftar lengkap di samping grafik adalah satu
  tampilan lagi dari kelompok yang sama, dan beberapa tampilan yang disandingkan bisa membuka kelompok yang disembunyikan.
  Bila **Angka Tepat tanpa Penyamaran** dinyalakan, tombolnya muncul lagi.

Hanya Admin yang bisa mengurangi perlindungan ini.

Data pencari kerja diperbarui setiap ada data baru dari tim data, tidak menunggu jadwal bulanan. Dashboard dari data
tentang orang cukup disetujui Admin lewat **Pengajuan Tayang**, sama seperti dashboard lain.

**Angka tepat tanpa penyamaran.** Bila sumber resminya sudah menayangkan angka persis, misalnya dashboard pencari kerja di
Tableau, Admin bisa menyalakan **Angka Tepat tanpa Penyamaran** di **Ubah: Perlindungan Data**. Selama sakelar ini
menyala, grafik dari dataset itu menampilkan semua kelompok dengan angka persis, termasuk kelompok berisi 1 sampai 9
orang, di halaman publik maupun di ruang kerja. **Kelompok Terkecil** tidak dipakai, dan jumlah orang di halaman publik
tidak dibulatkan. Yang tetap berlaku:

- Nilai terkecil dan terbesar tetap tidak bisa dipakai.
- Tabel baris rinci tetap disamarkan menurut izinnya, dan baris data pencari kerja tetap tidak pernah tampil ke publik.
- Setiap perubahan sakelar tercatat di Riwayat Aktivitas. Siapa pun yang boleh mengubah dataset boleh mematikannya.

**Kolom pribadi.** Kolom seperti NIK, nama orang, email, dan nomor telepon tidak ikut disimpan. Kolom yang meragukan
ditanyakan kepada penyunting. Bila ragu, anggap data pribadi. Pemeriksaan ini hanya pengaman kedua. Yang pertama adalah
tabel sumber yang memang tidak memuat kolom pribadi, jadi mintalah tabel seperti itu kepada tim database. Tabel sumber
yang baris rincinya dibaca langsung, misalnya data pencari kerja dari tim data, tetap memuat NIK dan nama di database.
Keduanya hanya terbuka untuk Tingkat 2 (bagian 7).

**Baris jumlah.** Baris seperti "JUMLAH" di Excel tidak ikut disimpan bila angkanya sama dengan penjumlahan baris di atasnya.
Bila tidak sama, baris itu tetap disimpan dan langkah **Periksa Kolom** memberitahukannya. Betulkan atau hapus di berkasnya,
lalu kirim ulang, supaya angkanya tidak terhitung dua kali.

**Tabel pivot Excel.** Pilih susunan Tabular Form (**Design**, **Report Layout**, **Show in Tabular Form**) sebelum dikirim.
Baris seperti "Aceh Total" dan "Grand Total" dilewati, dan nama kelompok yang hanya ditulis sekali dilengkapi sendiri. Pada
susunan bawaan Excel, jumlah tiap provinsi berada di antara rinciannya tanpa tanda, jadi angkanya terhitung dua kali.
**Periksa Kolom** memperingatkannya selama baris "Grand Total" masih ada.

**Nilai yang ditulis berbeda.** Bila satu nama ditulis dengan beberapa cara, misalnya "JAWA TENGAH" dan "Jateng",
penyunting menyatukannya lewat **Gabungkan Nilai** di tab **Kolom**. Nilai yang kemungkinan sama disarankan untuk
diperiksa, dan isi sumbernya tidak berubah.

**Keterangan kolom.** Deskripsi yang ditulis penyunting di tab **Kolom** tampil di tanda (i) pada filter dan judul kolom
tabel baris rinci. Anggota ruang kerja selalu melihatnya, beserta rumusnya bila kolom itu kolom hitungan. Pengunjung
halaman publik hanya melihat deskripsi kolom yang **Tampilkan ke Pembaca**-nya dinyalakan, sesudah dashboard-nya
disetujui lagi. Rumusnya tidak pernah tampil ke publik. Baca deskripsinya saat memeriksa pengajuan, karena teksnya ikut
tayang. Sesudah deskripsi atau sakelarnya diubah, dashboard yang memakai data itu bertanda **Ada Perubahan Baru**, dan
pengajuan berikutnya membuat versi barunya.

**Data yang ditahan.** Bila barisnya berkurang 10% atau lebih, data baru ditahan dan grafiknya tetap memakai angka lama.
Buka datanya, tab **Pembaruan**, lalu pilih **Pakai Data Ini** atau **Buang**. Tanyakan dulu kepada pemilik datanya kenapa
jumlahnya berkurang.

**Rumus untuk kolom hitungan dan filter.** Kolom hitungan dibuat penyunting di tab **Kolom** (**Tambah Kolom Hitungan**)
atau langsung dari dashboard lewat **Buat Filter dengan Rumus** di pengaturan filter. Keduanya menawarkan contoh yang
bisa langsung dipakai, lalu kolom dan katanya diganti. Nama kolom ditulis di dalam kurung siku, teks di dalam tanda kutip
tunggal, dan desimal memakai titik. Dua fungsi punya nama Indonesia; nama Inggrisnya juga dikenali.

| Fungsi | Isinya |
|---|---|
| `HARI_INI()` (`TODAY()`) | Tanggal hari ini dalam WIB |
| `TANGGAL_ACUAN()` (`REFERENCE_DATE()`) | Tanggal data (**Data per**), atau hari ini bila pembaca memilih **Hari Ini** di **Dihitung per** |
| `IF(syarat, bila ya, bila tidak)` | Memilih hasil |
| `DAYS_BETWEEN(awal, akhir)` | Banyaknya hari dari tanggal awal ke tanggal akhir |
| `CONTAINS(teks, kata)` | Apakah teksnya berisi kata itu, tanpa membedakan huruf besar dan kecil |
| `COALESCE(isi, pengganti)` | Mengganti isi yang kosong |

Contoh yang sering dipakai:

| Untuk | Rumus |
|---|---|
| Status lowongan per tanggal data | `IF([tanggal_berakhir] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')` |
| Masih berlaku hari ini | `IF([tanggal_berakhir] >= HARI_INI(), 'Masih Berlaku', 'Sudah Berakhir')` |
| Umur lowongan | `IF(DAYS_BETWEEN([tanggal_terbit], TANGGAL_ACUAN()) <= 7, 'Sampai 7 Hari', IF(DAYS_BETWEEN([tanggal_terbit], TANGGAL_ACUAN()) <= 30, '8 sampai 30 Hari', 'Lebih dari 30 Hari'))` |
| Kelompok angka | `IF([kuota] >= 100, 'Besar', IF([kuota] >= 10, 'Sedang', 'Kecil'))` |
| Terisi atau kosong | `IF(TRIM(COALESCE([nama_perusahaan], '')) = '', 'Kosong', 'Terisi')` |
| Mengandung kata | `IF(CONTAINS([judul], 'perawat'), 'Ada', 'Tidak Ada')` |

Filter memilih baris, jadi rumusnya dihitung per baris. Rumus yang menjumlahkan, misalnya `SUM([kuota])`, ditolak
untuk filter. **Lihat Pilihan** menunjukkan pilihan filternya beserta jumlah barisnya sebelum disimpan. Kolom hitungan
yang dibuat dari dashboard tersimpan di datanya, jadi bisa dipakai juga oleh grafik lain. Hanya penyunting ruang kerja
yang bisa membuat dan mengubahnya.

**Dihitung per.** Bawaannya `TANGGAL_ACUAN()` adalah tanggal data, jadi lowongan yang berakhir sesudah tanggal itu
terhitung **Aktif** walau datanya lama. Bila pembaca perlu melihat keadaan hari ini, penyunting menyalakan **Tampilkan
Pilihan Dihitung per** di pengaturan filter. Pilihan **Tanggal Data** dan **Hari Ini** lalu muncul di bawah filter itu
dan berlaku untuk semua grafik dan tabel di halaman tersebut.

## 7. Baris Rinci untuk Pimpinan

Grafik sudah menjawab sebagian besar pertanyaan. Bila baris datanya tetap dibutuhkan, buka datanya, tab **Baris Rinci**,
bagian **Izin Baris Rinci**:

- **Semua Anggota**: setiap anggota ruang kerja bisa membuka baris rincinya. Cocok untuk data yang bukan data orang,
  misalnya lowongan.
- **Orang Tertentu**: hanya orang yang diberi izin di **Izin per Orang**. Isi tujuan dan tanggal berakhirnya, dan
  cantumkan nomor suratnya bila ada.

Untuk data tentang orang, izinnya punya dua tingkat. **Semua Anggota** hanya memberi Tingkat 1.

| Tingkat | Yang terlihat | Untuk |
|---|---|---|
| **Tingkat 1: Lihat Baris Rinci** | Kelompok yang kurang dari batasnya dikosongkan, tanpa NIK dan nama | Tim data dan penyunting |
| **Tingkat 2: Buka Data Orang** | Semua baris. NIK dan nama tersembunyi di balik sakelar **Tampilkan NIK dan Nama**, dan setiap pembukaannya tercatat | Pimpinan dan petugas verifikasi |

Admin selalu bisa membuka semuanya. Setiap halaman yang dibuka atau dicari tercatat di **Riwayat Aktivitas**: siapa,
kapan, filternya, dan berapa baris. Di **Urutan Penyamaran**, taruh kolom yang paling tidak dibutuhkan di atas: baris
yang bisa mengungkap seseorang dikosongkan kolomnya satu per satu, mulai dari urutan pertama.

**Unduhan lewat pengajuan.** Baris rinci tidak bisa langsung diunduh. Orang yang boleh membukanya menekan **Ajukan
Unduhan** di tab **Baris Rinci** atau di tabel dashboard, lalu menulis tujuannya. Filter, kolom, dan jumlah barisnya ikut
tercatat.

1. Buka **Pengajuan Unduhan**. Angka di menu menunjukkan yang sedang menunggu.
2. Periksa tujuan, filter, dan jumlah barisnya, lalu tekan **Setujui** atau **Tolak**.
3. NIK dan nama di berkasnya disamarkan. Centang **Sertakan NIK dan Nama Asli** hanya bila memang dibutuhkan, dan hanya
   untuk pengaju yang punya Tingkat 2. Centang ini hanya muncul bila baris rincinya dibaca langsung dari tabel sumber
   yang memuat NIK atau nama, karena salinan data tidak pernah menyimpannya.

Setelah disetujui, server menyiapkan berkasnya. Pengaju mengunduhnya dari **Pengajuan Saya**, dan setiap unduhan
tercatat. Berkasnya terhapus otomatis 7 hari setelah siap. Pengajuan Admin sendiri langsung disetujui dan tetap tercatat.
Pada pengajuan Admin sendiri, centang **Sertakan NIK dan Nama Asli** ada di formulirnya; centang hanya bila memang
dibutuhkan, dan pilihannya ikut tercatat di **Riwayat Aktivitas**. Jumlah barisnya tidak dibatasi.

**Tabel di dashboard.** Penyunting bisa menambahkan **Tabel Baris Rinci** ke dashboard. Tabelnya mengikuti filter di atas
dan klik pada grafik, dan setiap orang melihatnya sesuai izinnya sendiri. Bagi yang tidak punya izin, tabelnya tidak
ada.

**Tabel di halaman publik.** Sakelar **Tampilkan ke Publik** di pengaturan tabelnya hanya bisa dinyalakan untuk data
**Terbuka** yang bukan data orang dan yang baris rincinya dibuka untuk **Semua Anggota**. Sakelarnya ikut Anda setujui
bersama dashboardnya di **Pengajuan Tayang**. Pengunjung melihat tabelnya per halaman tanpa unduhan, dan nomor HP serta
email di dalamnya disamarkan. Data pencari kerja tidak pernah tampil ke publik.

Setelah sakelarnya menyala, penyunting mengatur yang dibaca pengunjung. Pengaturan ini ikut versi dashboard, jadi
berlaku setelah versinya Anda setujui. Anggota ruang kerja yang masuk tetap melihat semua baris dan semua kolom.

| Pengaturan | Untuk pengunjung |
|---|---|
| **Baris untuk Pengunjung** | Hanya baris teratas sesuai urutan tabel: 10, 20, 50, 100, atau 10.000. Bawaannya 20. Di bawah tabel tertulis jumlah seluruh barisnya, dengan tautan **Masuk untuk Melihat Semua** |
| **Kolom untuk Pengunjung** | Hanya kolom yang dicentang. Hilangkan centang **Semua Kolom Tabel** untuk memilihnya; pilihannya hanya dari kolom tabel itu sendiri |
| **Cari di Tabel untuk Publik** | Pencarian dan pengurutan oleh pengunjung. Bawaannya menyala |

Dua pengaturan lain berlaku untuk semua pembaca:

- **Urutan Bawaan**: satu kolom dan arahnya saat tabel dibuka. Pada tabel sumber yang sangat besar dan dibaca langsung,
  urutan dari yang terbaru atau terbesar cepat bila kolomnya punya indeks. Urutan dari yang terlama, terkecil, atau A ke
  Z bisa memakan beberapa detik; hasilnya disimpan 10 menit.
- **Tautan ke Iklan Asli**: kolom berisi alamat web. Alamat yang diawali `http://` atau `https://` tampil sebagai tautan
  **Lihat Iklan** yang membuka tab baru. Hanya kolom teks yang bisa dipilih.

Kartu tabel di halaman publik, embed, dan Ruang Kerja setinggi isinya: tidak ada ruang kosong di bawah baris terakhir,
dan tabel yang tidak tampil ke publik tidak meninggalkan celah. Di penyusun dashboard, kartunya tetap seukuran yang
diatur.

**Masuk untuk Melihat Semua.** Tautan ini membawa anggota ruang kerja ke dashboard yang sama di ruang kerjanya setelah
masuk, dengan semua barisnya. Orang yang bukan anggota melihat halaman **Belum Menjadi Anggota Ruang Kerja** dengan tombol
kembali ke dashboard publik.

## 8. Akun

| Keadaan | Caranya |
|---|---|
| Orang baru | **Pengguna**, **Buat Akun**. Pilih ruang kerja pertamanya di isian yang sama |
| Lupa kata sandi atau email | **Pemulihan Akun**. Hubungi orangnya lewat kontak yang sudah Anda kenal, bukan yang tertulis di permintaannya, baru kirim tautan reset kata sandi. Tautannya berlaku terbatas dan hanya sekali pakai |
| Ganti peran atau email | **Pengguna**, lalu ubah akunnya. Orangnya keluar dari semua perangkat dan harus masuk lagi |
| Pindah tugas | Keluarkan dari ruang kerjanya di **Anggota** |
| Berhenti | **Pengguna**, **Nonaktifkan**. Orangnya langsung keluar dari semua perangkat, dan pekerjaannya tetap ada |
| Admin Utama lupa kata sandi | Dipulihkan di server oleh tim teknis, demi keamanan |

Satu akun untuk satu orang. Kata sandi tidak pernah diminta oleh siapa pun, termasuk Admin.

**Memasang verifikasi dua langkah.** Pasang dulu aplikasi autentikator yang gratis di ponsel. Buka **Profil Saya**, lalu
tekan **Pasang Verifikasi Dua Langkah**. Pindai kode QR dengan aplikasi itu, lalu ketik 6 angka yang tampil di
aplikasi. Setelah itu tampil 10 kode cadangan. Salin, unduh, atau cetak kodenya, centang **Saya Sudah Menyimpan Kode
Ini**, lalu tekan **Selesai**. Kode cadangan hanya tampil sekali, dan setiap kode hanya bisa dipakai sekali.

**Pilihan setiap orang.** Verifikasi dua langkah tidak wajib, termasuk untuk Admin dan Admin Utama. Admin dan
Penyunting yang belum memasangnya melihat satu baris pengingat di atas halaman kerja. Sekali ditutup, pengingat itu tidak
muncul lagi di browser tersebut. Untuk berhenti memakainya, tekan **Matikan Verifikasi Dua Langkah** di **Profil Saya**,
lalu ketik kata sandi dan kode dari aplikasi atau satu kode cadangan. Bila kode cadangan tinggal sedikit, tekan **Buat
Kode Cadangan Baru**. Bila ganti ponsel, tekan **Ganti Ponsel**; ponsel lama tetap berlaku sampai ponsel baru dipastikan
dengan kodenya.

**Reset oleh Admin.** Bila seseorang kehilangan ponsel dan kode cadangannya, pastikan dulu orangnya lewat kontak yang
sudah Anda kenal. Lalu buka **Pengguna**, menu akunnya, **Reset Verifikasi Dua Langkah**. Verifikasinya mati, kode
cadangannya tidak berlaku, dan orangnya keluar dari semua perangkat. Akun Admin hanya bisa di-reset oleh Admin Utama,
dan akun sendiri diatur dari **Profil Saya**.

**Lewat server.** Akun Admin Utama pemilik hanya bisa di-reset di server oleh tim teknis dengan
`bash ops/dashboard.sh create-admin --email <email> --reset-two-factor`. Perintah ini hanya mematikan verifikasinya dan
tidak mengubah yang lain. Di **Riwayat Aktivitas** pelakunya tertulis **Tim Server**.

## 9. Menghubungkan Database

1. Minta tim database membuat akun yang hanya bisa membaca tabel yang dibutuhkan. Contoh skripnya ada di
   `database/04_sumber_akun_contoh.sql`.
2. Buka **Koneksi Data**, tekan **Tambah Koneksi**, lalu isi **Server**, **Port**, **Database**, **Nama Pengguna**, dan
   **Kata Sandi** akun itu. Kata sandinya disimpan terenkripsi di server dan tidak pernah ditampilkan lagi.
3. Tekan **Simpan dan Uji**.

Untuk mengganti kata sandinya, buka **Ubah** di koneksinya, lalu pilih **Ganti** atau **Hapus** di **Kata Sandi
Tersimpan**. Bila **Server**, **Port**, **Database**, atau **Nama Pengguna** diubah, kata sandinya diminta lagi, supaya
kata sandi yang tersimpan tidak terkirim ke server lain.

Koneksi lama yang kata sandinya dipasang tim server tetap berjalan. Di formulirnya tertulis **Kata Sandi dari Pengaturan
Server**. Tekan **Ketik Kata Sandi** untuk beralih ke cara baru.

Nyalakan **Izinkan SQL Lab** hanya bila penyuntingnya memang perlu menulis perintah sendiri, karena hasilnya tampil baris
demi baris. Tanpa izin ini, penyunting memilih dari tabel yang tersedia, dan hanya Admin yang bisa menulis SQL.

Database aplikasi ini sendiri boleh menjadi sumber, asalkan akunnya hanya bisa melihat tabel berawalan `sumber_`. Akun yang
bisa melihat tabel lain di sana ditolak.

Daftar database dan koneksi yang sedang dipakai, beserta nama akunnya, ada di menu **Panduan**, bagian **Untuk Tim Data**,
topik **Database dan Akun**. Hanya Admin yang melihatnya. Kata sandi tidak pernah tampil di sana; minta ke Admin Utama
lewat pengelola kata sandi tim, bukan lewat chat atau e-mail.

## 10. Yang Diperiksa Berkala

| Kapan | Yang diperiksa |
|---|---|
| Setiap hari kerja | Angka di **Pengajuan Tayang**, **Pengajuan Unduhan**, dan **Pemulihan Akun** |
| Setiap minggu | **Kesehatan Sistem**: kelima hal bertanda OK. Data yang bertanda **Menunggu Keputusan** atau **Gagal Diperbarui** ikut tampil di sana |
| Setiap bulan | **Tayangan Publik**: matikan yang sudah tidak berlaku. **Pengguna**: nonaktifkan yang sudah pindah atau berhenti |
| Setiap tiga bulan | Minta tim server menguji cadangannya dan menyimpan satu salinan di tempat lain |

**Kesehatan Sistem** ada di menu Administrasi dan hanya bisa dibuka Admin dan Admin Utama. Halaman ini hanya membaca dan
tidak mengubah apa pun. Tekan **Periksa Lagi** untuk memeriksa ulang. Setiap baris bertanda OK atau PERLU, beserta
langkah berikutnya dan perintah untuk tim server bila perlu:

- **Versi yang Berjalan**: versi aplikasi di server. Sesudah pembaruan, pastikan nomornya sudah yang baru. PERLU juga
  bila versi tampilan di browser berbeda dengan versi server. Muat ulang halamannya dulu. Bila masih berbeda, minta tim
  server menjalankan pembaruan sekali lagi.
- **Backup Terakhir**: waktu (WIB), nama, dan ukuran backup terakhir yang selesai. PERLU bila belum ada, atau yang
  terakhir sudah 2 hari atau lebih. **Tidak Terbaca** berarti tim server perlu memeriksa pemilik dan izin folder backup.
- **Ruang Disk Kosong**: ruang kosong di disk tempat data disimpan. PERLU bila kurang dari 5 GB, karena backup dan
  pembaruan data bisa berhenti bila disk penuh. Minta tim server melonggarkan ruang, misalnya dengan memindahkan backup
  lama ke tempat lain. Jangan menghapus folder data.
- **Ukuran Database**: data dan indeks database aplikasi ini saja, untuk memantau pertumbuhannya. PERLU hanya bila
  ukurannya tidak terbaca.
- **Pembaruan Data**: setiap data di ruang kerja yang aktif, dan yang PERLU tampil paling atas. Yang gagal: baca
  alasannya, perbaiki, lalu perbarui lagi. Yang **Menunggu Keputusan**: buka datanya, lalu pakai atau buang data
  barunya. Yang terlambat, yaitu belum berhasil diperbarui selama jadwalnya ditambah setengah jadwal (paling sedikit 1
  jam dan paling lama 1 hari): buka datanya, lalu tekan **Perbarui Sekarang**.

## 11. Bila Ada Masalah

| Gejala | Yang dilakukan |
|---|---|
| Tampilan di website lain kosong atau ditolak | Tambahkan alamat website itu di **Situs yang Boleh Memasang Kode Embed** |
| Tulisan "Dashboard Tidak Ditayangkan" | Tayangannya dimatikan, sudah berakhir, atau datanya tidak lagi **Terbuka** |
| Tulisan "Angkanya Disamarkan", atau catatan tentang kelompok kecil | Orangnya terlalu sedikit untuk ditampilkan. Kurangi filternya, atau pakai kelompok yang lebih besar, misalnya provinsi dan bukan kabupaten |
| Angka di halaman publik sedikit berbeda dengan di ruang kerja | Wajar untuk data tentang orang, karena untuk publik dibulatkan ke kelipatan 5 |
| Tulisan "Terlalu banyak permintaan" | Halaman menunggu lalu mencoba lagi sendiri, jadi biasanya tulisan ini hilang sendiri. Angka yang sudah pernah dihitung tidak ikut dibatasi, dan tabel baris rinci punya batasnya sendiri. Bila tetap muncul, satu jaringan meminta terlalu banyak hitungan baru dalam satu menit: tunggu sebentar. Bila sering muncul, minta tim server mengulang Langkah 8 di panduan server |
| Status **Aktif** tidak sama dengan keadaan hari ini | Status dihitung per tanggal data. Nyalakan **Tampilkan Pilihan Dihitung per** di pengaturan filter, lalu pilih **Hari Ini** |
| Penyunting bingung maksud sebuah filter | Tekan tanda (i) di filternya untuk melihat deskripsi dan rumusnya. Bila belum ada, tulis deskripsinya di tab **Kolom** |
| Di bawah peta tertulis "nama tidak dikenali sebagai kabupaten/kota" | Nama itu tidak berwarna di peta. Tulis namanya seperti "Kab. Bogor" atau "Kota Bandung", atau pakai kode Kemendagri seperti "32.01". Bila peta memilih tingkat yang salah, pilih sendiri di **Tingkat Wilayah**, tab **Tampilan** |
| Pilihan **Sesuai Filter** dan **Asli** tidak ada di menu Unduh | Belum ada filter yang dipilih, jadi isinya sama saja. Di menu satu grafik, pilihannya hanya ada bila filternya terhubung dengan grafik itu |
| Orang daerah ingin data satu kabupaten/kota, tetapi filternya tidak ada | Minta penyuntingnya menambah filter **Kabupaten/Kota** di penyusun dashboard, lalu setujui versi barunya. Datanya harus punya kolom kabupaten/kota |
| Angka grafik di slide PowerPoint tidak ikut berubah setelah datanya diubah di PowerPoint | Angkanya ditulis seperti di dashboard. Ubah juga label angkanya, atau unduh ulang slidenya dari dashboard |
| Angkanya tidak berubah padahal datanya baru | Buka datanya, tab **Pembaruan**. Mungkin ditahan atau gagal diambil |
| **Gagal Tersambung** di Koneksi Data | Tekan **Uji Koneksi** dan baca keterangannya. Biasanya kata sandinya salah atau belum diisi, atau servernya menolak sambungan. Ketik ulang kata sandinya lewat **Ubah** |
| "Server belum siap menyimpan kata sandi" | Kunci penyimpan kata sandi belum ada di server. Minta tim server menjalankan pembaruan |
| "Server belum siap untuk verifikasi dua langkah" | Kunci server untuk verifikasi dua langkah tidak ada atau berganti. Minta tim server memeriksanya |
| Perubahan Penyunting belum terlihat publik | Versi barunya belum diajukan atau belum disetujui |
| Dashboard atau grafik terhapus | **Tempat Sampah** di ruang kerjanya. Bisa dipulihkan selama 30 hari |
| Ingin kembali ke susunan sebelumnya | Buka penyusunnya, lalu **Riwayat Versi** |
| Website tidak bisa dibuka sama sekali | Hubungi tim server dan kirim alamat halaman serta jam kejadiannya |

## 12. Yang Tidak Boleh Dilakukan

- Memakai satu akun bersama-sama.
- Menandai data **Terbuka** tanpa membaca isi kolomnya.
- Mengirim kata sandi atau tautan reset kata sandi ke grup percakapan.
- Mengunggah data pencari kerja yang masih memuat nama, NIK, alamat, atau kontak.
- Memberi izin baris rinci tanpa tujuan yang jelas.
