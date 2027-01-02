# Catatan Perubahan

Perubahan DashBoard oleh Pasker ID, dari yang terbaru. Nomor versinya mengikuti
[Semantic Versioning](https://semver.org/lang/id/), dan setiap rilis punya tag `vX.Y.Z` di repositori ini.

## [0.8.0] - 2027-01-02

Unduhan kini bisa dipilih isinya: sesuai filter yang sedang dipakai, atau dashboard aslinya. Ruang kosong bekas tabel
baris rinci di PNG dan PDF juga hilang. Pasang dengan `update.sh`; versi ini tidak menambah migrasi, dan semua yang
sudah tayang ikut berubah tanpa ditayangkan ulang.

### Baru

- **Sesuai Filter atau Asli.** Begitu ada filter yang dipilih atau bagian grafik yang diklik, menu **Unduh** menampilkan
  sakelar isi di atas jenis berkasnya. **Sesuai Filter** menyimpan yang sedang terlihat, misalnya Kota Depok dan
  Perempuan. **Asli** menyimpan dashboard seperti pertama dibuka, termasuk filter bawaan dari penyuntingnya, tanpa
  mengubah pilihan di layar. Di bawah sakelar tertulis filter yang ikut. Sakelar yang sama ada di menu setiap grafik, di
  cerita data, dan di embed, untuk pengunjung maupun yang masuk. Selama tidak ada yang difilter, menunya sama seperti
  sebelumnya.
- **Nama berkas menyebut filternya**, misalnya `Persediaan Tenaga Kerja (Kota Depok, Perempuan) 2027-01-02.pdf`, jadi
  tidak tertukar dengan yang asli. Nama berkas yang asli tidak berubah.
- **Langkah mengunduh di Panduan**, lengkap dengan gambarnya, di topik **Memakai Filter**.

### Berubah

- **Atur Ulang di cerita data** kembali ke filter yang disiapkan penyusun bagian itu. Sebelumnya tombol itu kembali ke
  filter bawaan dashboard-nya, sehingga tampilannya berbeda dengan saat bagian itu pertama dibuka.
- **Keterangan di berkas satu grafik** hanya menyebut filter yang mengenai grafik itu. Filter yang tidak terhubung
  dengannya tidak lagi ditulis seolah-olah ikut menyaring. Keterangan di berkas Excel satu dashboard kini menyebut
  filter dan klik di semua halamannya, dan pilihan **Dihitung per: Hari Ini** ikut ditulis.
- **Menu dan daftar filter yang dibuka di dekat tepi bawah layar** membuka ke atas bila ruang di bawahnya tidak cukup,
  jadi pilihan terbawahnya tidak terpotong.

### Diperbaiki

- **Ruang kosong di PNG dan PDF.** Tabel baris rinci, seperti Daftar Lowongan, sengaja tidak ikut di berkas unduhan,
  tetapi tempatnya tetap tersisa sebagai ruang kosong yang panjang. Kini isi di bawahnya naik mengisi tempat itu.

## [0.7.1] - 2027-01-02

Satu perbaikan: kolom **Tautan Lowongan** di tabel Daftar Lowongan tidak lagi tampil dua kali. Pasang dengan
`update.sh`; versi ini tidak menambah migrasi.

### Diperbaiki

- **Kolom bernama sama di tabel yang dibaca langsung dari sumbernya.** Sejak 0.6.0 tabel seperti itu juga menampilkan
  kolom hitungan. Data lowongan punya kolom hitungan kosong yang hanya memberi nama pada kolom tautan di tabel sumber,
  karena tautannya tidak ikut disalin, sehingga **Tautan Lowongan** tampil dua kali dan yang kedua selalu kosong. Kini
  tabelnya menampilkan satu kolom berisi tautan dari sumber. Bila rumus kolom hitungannya berisi, hasil rumusnya yang
  tampil, dan kolom sumber yang bernama sama tidak ikut. Tabel yang sudah tayang ikut benar tanpa ditayangkan ulang.

## [0.7.0] - 2026-12-29

Langkah-langkah di Panduan kini bergambar, dan tim data mendapat bagian sendiri untuk menyusun dashboard dari berkas
sampai tayang. Dashboard yang sudah ada bisa diperbarui dari berkas tanpa mengubah alamat dan kode embed-nya. Pasang
dengan `update.sh`; versi ini tidak menambah migrasi.

### Baru

- **Gambar di langkah-langkah Panduan.** Hampir setiap langkah yang terjadi di aplikasi punya gambar layar dengan kotak
  oranye di tombol atau kolom yang dimaksud; langkah di luar aplikasi, misalnya memasang aplikasi autentikator, tidak
  bergambar. Gambarnya mengikuti bahasa layar, baru dimuat saat terlihat, dan bisa diperbesar; tampilan besarnya punya
  **Sebelumnya**, **Berikutnya**, dan tombol panah. Topik tanpa langkah, misalnya **Tombol di Atas Dashboard** dan
  **Memeriksa Kesehatan Sistem**, mendapat satu gambar. Semua gambar dibuat dari data contoh dengan
  `npm run guide:pictures`, jadi mudah dibuat ulang saat tampilan berubah.
- **Bagian Untuk Tim Data di Panduan.** Hanya tampil setelah masuk, untuk Admin dan Penyunting: paket berkas, templat
  awal, memperbarui dari berkas, membaca penolakan impor, perbandingan dengan Tableau, dan daftar periksa sebelum tayang.
- **Paket berkas Markdown untuk menyusun dashboard yang siap diimpor.** Dibuat di browser dalam bahasa layar, sebagai
  satu berkas `.md` atau `.zip` berisi enam berkas: data di ruang kerja beserta kolomnya, bentuk berkas impor, aturan
  tampilan, contoh berkas, daftar periksa, dan cara memakainya. Nama tabel di database dan isi baris data tidak pernah
  ikut.
- **Templat Awal per Bagian.** Dashboard yang sudah ada, misalnya Kebutuhan Tenaga Kerja, Persediaan Tenaga Kerja, dan
  Struktur Ketenagakerjaan, bisa diunduh dari Panduan sebagai titik awal. Berkasnya tanpa gambar supaya kecil.
- **Perbarui dari Berkas.** Pilihan baru di menu kartu dashboard. Isi dashboard diganti dengan isi berkas, sedangkan
  alamat, tautan, kode embed, dan riwayat versinya tetap. Sebelum diperbarui, **Yang Terjadi pada Dashboard Ini**
  menyebut grafik yang tetap sama, yang diperbarui di tempatnya karena hanya dashboard itu yang memakainya, dan yang
  dibuat baru; grafik yang tidak dipakai lagi tetap ada di daftar Grafik. Yang tayang ke publik baru berubah setelah
  versi barunya disetujui. Bila orang lain menyimpan dashboard itu di antara pratinjau dan pembaruan, pembaruannya
  ditolak dengan pesan yang jelas. Setiap pembaruan tercatat di **Riwayat Aktivitas**.
- **Pesan galat impor yang bisa disalin.** Bila berkas belum bisa diimpor, jendela impor menyebut setiap bagian yang
  salah, alasannya, dan cara membetulkannya. **Salin Pesan Galat** menyalin semuanya sekaligus.
- **Dari Tableau ke DashBoard.** Nama dan cara kerja Tableau beserta padanannya di sini, dan bedanya.
- **Daftar Periksa Sebelum Tayang.** Butir yang diperiksa sebelum menekan **Ajukan Tayang**; daftar yang sama ada di
  paket berkas.
- **Database dan Akun, khusus Admin.** Database dan koneksi yang dipakai aplikasi beserta nama akunnya. Kata sandi tidak
  pernah ditampilkan; yang tertulis hanya tempat menyimpannya.

### Berubah

- Tautan ke bagian Panduan yang hanya tampil setelah masuk, misalnya `/panduan#tim-data`, kini langsung menuju bagiannya
  setelah halaman selesai dimuat.

## [0.6.0] - 2026-12-28

Penyunting kini bisa menjelaskan dan menyusun sendiri rumus di balik filter, pembaca bisa memilih status dihitung per
tanggal data atau hari ini, dan tabel yang dibaca langsung tidak lagi membuat grafik lain ditolak. Pasang dengan
`update.sh`. Versi ini menambah satu kolom di tabel kolom data (migrasi 0008), jadi skripnya meminta `YA` lalu akun
admin MySQL. Server yang belum memakai 0.5.0 sekaligus mendapat migrasi 0007, dan 0006 bila belum memakai 0.4.0.

### Baru

- **Keterangan kolom di tanda (i).** Deskripsi yang ditulis di tab **Kolom** tampil di tanda (i) di samping nama filter
  dan judul kolom tabel baris rinci. Anggota ruang kerja selalu melihatnya, beserta rumusnya bila kolom itu kolom
  hitungan, termasuk filter yang hanya terlihat di penyusun. Pengunjung halaman publik hanya melihat deskripsi kolom
  yang sakelar **Tampilkan ke Pembaca**-nya dinyalakan, sesudah dashboard-nya disetujui lagi; rumusnya tidak pernah
  tampil ke publik. Sesudah deskripsi atau sakelar itu diubah, dashboard yang memakai datanya bertanda **Ada Perubahan
  Baru**, dan pengajuan berikutnya membuat versi baru.
- **Buat Filter dengan Rumus.** Di pengaturan filter penyusun dashboard, penyunting menyusun filter dari rumus, mulai
  dari enam templat (**Status Aktif per Tanggal Acuan**, **Masih Berlaku Hari Ini**, **Kelompok Waktu**, **Kelompok
  Angka**, **Terisi atau Kosong**, dan **Mengandung Kata**) atau dari rumus kosong. **Lihat Pilihan** menunjukkan
  pilihan yang akan muncul beserta jumlah barisnya sebelum disimpan. Rumusnya tersimpan sebagai kolom hitungan di data
  itu, jadi grafik dan filter lain bisa memakainya, dan **Ubah Rumus** mengubahnya lagi. Kata pilihan dari templat,
  misalnya **Aktif** dan **Tidak Aktif**, selalu berbahasa Indonesia karena menjadi isi data. Hanya yang boleh mengubah
  data itu yang bisa membuat dan mengubah rumusnya.
- **Contoh Rumus.** Selama rumus kolom hitungan di tab **Kolom** masih kosong, **Contoh Rumus** menawarkan rumus yang
  bisa langsung dipakai; kolom dan katanya diganti sesudahnya. Panduan Admin memuat contoh serupa.
- **Fungsi `HARI_INI()` dan `TANGGAL_ACUAN()`.** `HARI_INI()` memberi tanggal hari ini dalam WIB. `TANGGAL_ACUAN()`
  memberi tanggal data (**Data per**), atau hari ini bila pembaca memilih **Hari Ini**. Nama Inggrisnya, `TODAY()` dan
  `REFERENCE_DATE()`, juga dikenali.
- **Dihitung per: Tanggal Data atau Hari Ini.** Penyunting menyalakan **Tampilkan Pilihan Dihitung per** di pengaturan
  filter. Pilihannya lalu muncul di bawah filter itu, berlaku untuk semua grafik dan tabel di halaman tersebut, dan ikut
  tersimpan di alamat halamannya. Bawaannya tetap **Tanggal Data**.
- **Kolom hitungan di tabel yang dibaca langsung.** Tabel baris rinci yang membaca tabel sumber secara langsung kini
  bisa menampilkan dan menyaring kolom hitungan; rumusnya dihitung per baris di database. Rumus yang menjumlahkan,
  mengambil kolom dari data lain, atau memakai kolom yang nilainya diubah saat dirapikan (selain merapikan spasi) belum
  bisa dihitung di sana. Tabel dari data tentang orang tetap tanpa kolom hitungan.

### Berubah

- **Galat "Terlalu banyak permintaan" jarang muncul.** Tabel yang dibaca langsung punya jatah waktu kerja server
  sendiri, 20 detik per menit untuk setiap alamat, terpisah dari jatah grafik. Jawaban yang sudah pernah dihitung tidak
  memotong jatah. Bila server meminta menunggu, halaman menunggu selama yang diminta lalu mencoba lagi sendiri, paling
  banyak enam kali, tanpa menampilkan galat.
- **Daftar Lowongan lebih cepat disaring.** Filter dari rumus dengan dua pilihan, misalnya **Aktif** atau **Tidak
  Aktif**, dibaca langsung sebagai syaratnya di tabel sumber, misalnya tanggal berakhir sama dengan atau sesudah tanggal
  acuan, jadi database bisa memakai indeks kolom itu. Skrip view lowongan versi baru, yang dijalankan pengelola server
  dan disimpan di luar repositori ini, menyimpan status dan tanggal berakhir lowongan di kolom bantu berindeks tanpa
  mengubah isi data lain.
- **Tinggi embed dari aplikasi berlaku pada kode yang sudah terpasang.** **Tinggi Minimum** dan **Tinggi Maksimum** di
  **Tayangan Publik**, **Atur**, tab **Kode Embed**, kini berlaku juga pada kode **Mengikuti Isi** yang sudah terpasang,
  tanpa disalin ulang. Bila Tinggi Maksimum dikosongkan, kode yang sudah terpasang tetap memakai batas di kodenya
  sendiri. Di website lain, kodenya perlu memuat baris skrip, seperti sebelumnya.
- **Peta Provinsi menjadi Peta Wilayah.** Jenis grafik peta kini bernama **Peta Wilayah**, karena bisa menampilkan
  provinsi atau kabupaten/kota. Grafik yang sudah ada tidak berubah.
- **Perkiraan waktu di catatan pembicara.** Slide PowerPoint kini menulis perkiraan waktu di catatan pembicara: sekitar
  30 detik untuk sampul dan sekitar 1 menit untuk setiap slide sesudahnya. Catatan sampul juga menyebut perkiraan waktu
  seluruh paparan.
- **Kesehatan Sistem memeriksa versi tampilan.** Baris **Versi yang Berjalan** bertanda PERLU bila versi tampilan di
  browser berbeda dengan versi server, misalnya bila halamannya belum dimuat ulang sesudah pembaruan.

### Diperbaiki

- **Muat Semua tanpa ruang gulir kosong.** Pada embed dengan **Muat Semua**, isi yang sudah diperkecil masih menyisakan
  ruang kosong yang bisa digulir di dalam bingkai, sehingga batang gulir tampil walau seluruh isi sudah terlihat. Kini
  bingkai hanya bisa digulir bila isinya tetap lebih tinggi pada ukuran terkecil, dan hanya sejauh isinya.

## [0.5.0] - 2026-12-28

Tabel baris rinci di halaman publik kini diatur penyusunnya: jumlah baris, kolom, urutan, pencarian, dan tautan ke iklan
asli. Kode embed bisa memperkecil isinya sampai muat di bingkai, kartu tabel setinggi isinya, dan halaman kerja punya
tombol ke Galeri. Pasang dengan `update.sh`. Versi ini menambah satu kolom di tabel tautan publik (migrasi 0007), jadi
skripnya meminta `YA` lalu akun admin MySQL. Server yang belum memakai 0.4.0 sekaligus mendapat tiga tabel verifikasi
dua langkah (migrasi 0006).

### Baru

- **Baris untuk Pengunjung.** Di pengaturan **Tabel Baris Rinci**, penyunting memilih berapa baris teratas yang bisa
  dibaca pengunjung halaman publik: 10, 20, 50, 100, atau 10.000. Bawaannya 20, termasuk untuk tabel yang sudah tayang.
  Di bawah tabel, pengunjung membaca jumlah seluruh barisnya dan tautan **Masuk untuk Melihat Semua**, yang membawa
  anggota ruang kerja ke dashboard yang sama setelah masuk. Anggota ruang kerja melihat semua baris. Server menolak
  halaman di luar batas itu.
- **Kolom untuk Pengunjung.** Pengunjung hanya melihat kolom yang dicentang, sedangkan anggota tetap melihat semua kolom
  tabel. Server ikut menyaring kolomnya, jadi kolom lain tidak terkirim ke browser pengunjung.
- **Urutan Bawaan.** Satu kolom dan arahnya, misalnya **Tayang**, **Terbaru Dulu**. Pembaca tetap bisa mengurutkan lewat
  judul kolom. Pada tabel sumber yang dibaca langsung, urutan dari yang terbaru atau terbesar tetap cepat bila kolomnya
  punya indeks di tabel sumber. Urutan dari yang terlama, terkecil, atau A ke Z bisa lambat pada tabel yang sangat
  besar: sekitar 4 detik untuk 1,4 juta baris di komputer uji. Setiap 50 baris hasil urutan disimpan 10 menit.
- **Cari di Tabel untuk Publik.** Sakelar pencarian untuk pengunjung, bawaannya menyala. Bila dimatikan, pengunjung juga
  tidak bisa mengurutkan, dan server menolak pencarian serta urutan dari pengunjung.
- **Tautan ke Iklan Asli.** Penyunting memilih kolom berisi alamat web. Alamat yang diawali `http://` atau `https://`
  tampil sebagai tautan **Lihat Iklan** yang membuka tab baru. Isi lain tetap tampil sebagai teks biasa.
- **Muat Semua di kode embed.** Di **Tayangan Publik**, **Atur**, tab **Kode Embed**, bagian **Isi Lebih Tinggi dari
  Bingkai**, pilih **Bisa Di-scroll** atau **Muat Semua**. **Muat Semua** memperkecil seluruh isi, termasuk tulisan,
  sampai muat di bingkai tanpa digulir, paling kecil seperlima ukuran aslinya. Pilihan ini tersimpan per tautan, jadi
  kode yang sudah terpasang di website lain ikut berubah tanpa disalin ulang. Dengan **Mengikuti Isi**, isi baru
  diperkecil bila lebih tinggi dari **Tinggi Maksimum**.
- **Tombol Galeri di halaman kerja.** Bilah atas Ruang Kerja dan Administrasi kini punya tombol **Galeri** di sebelah
  Panduan. Di HP, Galeri dan Panduan ada di menu, pada bagian **Menu Utama**.

### Berubah

- **Kartu tabel setinggi isinya.** Saat dashboard dibuka, atau saat filter dan pencarian berubah, tinggi kartu tabel
  mengikuti isi tabelnya. Saat pindah halaman tabel, kartu hanya memanjang bila perlu, dan tombol **Berikutnya** tetap di
  tempatnya walau halaman terakhir lebih pendek. Berlaku di halaman publik, embed, dan Ruang Kerja. Bila di sampingnya
  ada kartu lain, tingginya mengikuti kartu itu. Di penyusun dashboard, kartu tabel tetap seukuran yang diatur.

### Diperbaiki

- **Tidak ada lagi ruang kosong bekas tabel yang tidak tayang.** Tabel yang tidak ditampilkan ke publik sempat
  meninggalkan celah besar di halaman publik dan embed. Kini kartu di bawahnya naik menutup celah itu. Dashboard yang
  sudah tayang ikut rapi tanpa diajukan ulang.

## [0.4.3] - 2026-12-28

Dua perbaikan: tabel baris rinci bisa disaring lagi, dan kode embed di website yang sama tampil utuh. Pasang dengan
`update.sh`. Versi ini tidak menambah tabel. Server yang belum memakai 0.4.0 tetap diminta `YA` dan akun admin MySQL,
karena skripnya membuat tiga tabel verifikasi dua langkah dari 0.4.0.

### Diperbaiki

- **Tabel baris rinci bisa disaring lagi.** Menyaring tabel yang membaca view sumber langsung, misalnya **Status
  Lowongan** = **Aktif**, sempat gagal dengan pesan "Illegal mix of collations". View seperti itu membuat kata
  "Aktif" dengan susunan huruf `utf8mb4_unicode_ci`, sedangkan website ini memakai `utf8mb4_general_ci`, dan MariaDB
  menolak membandingkan keduanya. Kini nilai saringan, pencarian di tabel, dan pengecekan sel kosong memakai susunan
  huruf kolomnya sendiri. View di server tidak perlu diubah.
- **Kode embed di website yang sama tampil utuh.** Kode **Mengikuti Isi** yang dipasang tanpa baris skripnya sempat
  tertahan setinggi 640 piksel: isi yang pendek menyisakan ruang kosong, isi yang panjang harus digulir. Bila halaman
  itu ada di website yang sama dengan dashboard, tingginya kini mengikuti isinya tanpa baris skrip, tetap di antara
  `data-min` dan `data-maks`. Website lain tetap memerlukan baris skrip itu.

## [0.4.2] - 2026-12-24

Peta kembali bergerak halus saat diperbesar, tanpa kehilangan kecepatannya. Pasang dengan `update.sh`. Versi ini tidak
menambah tabel. Server yang belum memakai 0.4.0 atau 0.4.1 bisa langsung memasang versi ini: skripnya tetap membuat tiga
tabel untuk verifikasi dua langkah dari 0.4.0, jadi ia meminta `YA` lalu akun admin MySQL.

### Berubah

- **Peta kembali bergerak halus.** Menekan +, −, atau **Tampilkan Seluruh Indonesia** kini membawa peta ke tempat
  barunya dengan gerakan halus sekitar 0,3 detik, seperti di 0.4.0. Kecepatan 0.4.1 tetap terjaga karena peta tidak
  digambar ulang selama bergerak; browser cukup menggeser gambar yang sudah jadi. Saat peta kabupaten/kota diperbesar,
  petanya bisa diam sesaat sebelum mulai bergerak, paling lama sekitar 0,35 detik di laptop uji. Bila **Kurangi
  Gerakan** menyala, peta langsung berpindah tanpa gerakan. Menyeret peta yang sedang bergerak menghentikan gerakannya
  seketika.

## [0.4.1] - 2026-12-24

Verifikasi dua langkah kini pilihan setiap orang, peta lebih cepat diperbesar, dan dua perbaikan. Pasang dengan
`update.sh`. Server yang belum memakai 0.4.0 bisa langsung memasang versi ini: skripnya membuat tiga tabel untuk
verifikasi dua langkah, jadi ia meminta `YA` lalu akun admin MySQL. Sesudahnya tidak ada yang wajib memasang
verifikasi dua langkah.

### Berubah

- **Verifikasi dua langkah kini pilihan setiap orang**, termasuk Admin dan Admin Utama. Siapa pun boleh memasang atau
  mematikannya sendiri di **Profil Saya**. Mematikannya meminta kata sandi dan kode dari aplikasi atau satu kode
  cadangan. Admin dan Penyunting yang belum memasangnya melihat pengingat kecil di atas halaman kerja. Setelah
  ditutup, pengingat itu tidak muncul lagi di browser tersebut. Admin tetap bisa me-reset verifikasi akun lain di
  **Pengguna**.
- **Peta lebih cepat diperbesar.** Menekan + atau − tidak lagi menggambar ulang seluruh peta; petanya cukup diperbesar
  dan digeser. Di laptop uji, satu langkah pada peta kabupaten/kota kini sekitar 0,1 detik, sebelumnya 0,4 detik atau
  lebih. Warna, keterangan, arsiran "Tidak Ada Data", keterangan saat ditunjuk, klik untuk menyaring, dan unduhan tetap
  sama. Peta provinsi ikut lebih cepat.

### Diperbaiki

- Data yang dipulihkan dari **Tempat Sampah** kembali diperbarui sesuai jadwalnya, pada jam yang sama seperti sebelum
  dihapus. Sebelumnya pembaruan terjadwalnya berhenti dan **Kesehatan Sistem** menandainya terlambat. Data yang dihapus
  sebelum versi ini sudah kehilangan jamnya, jadi pembaruan pertamanya satu jangka jadwal setelah dipulihkan, misalnya
  24 jam kemudian untuk jadwal harian.
- Dalam bahasa Inggris, jam kini ditulis "WIB", tidak lagi "GMT+7", sama seperti dalam bahasa Indonesia.

## [0.4.0] - 2026-12-23

Slide PowerPoint, angka otomatis di teks, peta kabupaten/kota, verifikasi dua langkah, dan halaman Kesehatan Sistem.
Pasang dengan `update.sh`. Pembaruan ini menambah tiga tabel untuk verifikasi dua langkah, jadi skripnya meminta `YA`
lalu akun admin MySQL. Sesudahnya setiap Admin diminta memasang verifikasi dua langkah sebelum bisa bekerja, jadi
siapkan aplikasi autentikator di ponsel.

### Baru

- **Slide PowerPoint**: pilihan **Slide (PowerPoint)** di menu **Unduh** dashboard, dan **Unduh Slide (PowerPoint)** di
  menu setiap grafik untuk satu grafik saja. Berkasnya layar lebar 16:9. Slide pertama adalah sampul berisi judul,
  keterangan, filter yang dipilih, sumber, "Data per", waktu unduh (WIB), dan logo Kemnaker serta Pasker ID. Sesudahnya
  kartu angka tiap halaman dikumpulkan dalam satu slide, lalu satu grafik per slide dengan judul, sumber, "Data per",
  logo, dan warna dashboard. Grafik batang, garis, area, donat, serta batang dan garis tetap grafik PowerPoint yang
  datanya bisa diubah lewat **Edit Data**. Angkanya ditulis persis seperti di dashboard, jadi bila datanya diubah di
  PowerPoint, label angkanya perlu ditulis ulang. Peta, heatmap, treemap, dan grafik sebar masuk sebagai gambar. Tabel
  tetap tabel, dan tabel yang terlalu panjang menyebut berapa baris lainnya. Daftar yang terlalu panjang dibagi ke
  beberapa slide, dan setiap slide punya catatan pembicara. Teks, filter, gambar, dan tombol tidak dibuatkan slide.
  Pustakanya hanya dimuat saat tombol ini ditekan.
- **Peta Kabupaten/Kota.** Grafik peta kini bisa mewarnai 514 kabupaten/kota, tidak hanya 38 provinsi. Tingkatnya dibaca
  otomatis dari nama di data, misalnya "Kab. Bogor", "Kota Bandung", atau kode "32.01", dan bisa dipilih sendiri lewat
  **Tingkat Wilayah**. Warna, keterangan, arsiran "Tidak Ada Data", tabel, dan klik untuk menyaring sama dengan peta
  provinsi. Batas wilayahnya dari Badan Informasi Geospasial edisi Juni 2026, disederhanakan menjadi berkas 387 KB yang
  hanya dimuat bila peta kabupaten/kota ditampilkan. Di bawah peta tertulis sumbernya dan keterangan bahwa batasnya
  indikatif, bukan rujukan hukum. Dashboard contoh "Kebutuhan Tenaga Kerja" mendapat satu peta kabupaten/kota.
- **Verifikasi Dua Langkah** dengan aplikasi autentikator di ponsel. Wajib untuk Admin dan Admin Utama. Penyunting dan
  Pembaca boleh memasangnya di **Profil Saya**, dan Penyunting yang belum memasangnya melihat pengingat. Setelah kata
  sandi, website meminta kode 6 angka dari aplikasi. Saat memasang, Anda mendapat 10 kode cadangan sekali pakai untuk
  saat ponsel tidak ada. Admin bisa me-reset verifikasi akun lain di **Pengguna**, dan setiap langkahnya tercatat di
  **Riwayat Aktivitas**.
- **Sisipkan Angka** di teks dashboard. Pilih grafiknya, lalu jenis angkanya: **Angka Utama**, **Perubahan dari Periode
  Sebelumnya**, **Nama Tertinggi**, atau **Nilai Tertinggi**. Penandanya, misalnya `{angka-1}`, tampil sebagai angka
  yang ikut filter halaman dan klik pada grafik, disamarkan persis seperti grafiknya, dan bertuliskan "Tidak Ada Data"
  bila datanya kosong. Angkanya ikut di gambar dan PDF unduhan. Grafik yang dipakai sebuah angka tidak bisa dihapus
  selama teksnya masih memakainya.
- **Kesehatan Sistem** untuk Admin di menu Administrasi. Halaman ini menampilkan versi yang berjalan, backup terakhir
  (waktu WIB, nama, dan ukuran), ruang disk kosong, ukuran database, dan pembaruan setiap data. Setiap baris bertanda OK
  atau PERLU, beserta langkah berikutnya. Halaman ini hanya membaca. `ops/dashboard.sh` kini memberi tahu aplikasi
  letak folder backup; sebelum aplikasi dijalankan ulang dengan skrip baru, letaknya dibaca dari letak berkas
  pengaturan.
- **Samakan Tinggi** di **Letak dan Ukuran**: semua isi yang sebaris dengan isi yang dipilih menjadi setinggi yang paling
  tinggi, dan yang di bawahnya bergeser turun.

### Berubah

- Di HP, kartu angka kini setinggi isinya, tidak lagi setinggi versi laptop. Garis tren di bawah angkanya tetap mendapat
  tempat. Embed yang tingginya **Mengikuti Isi** ikut lebih pendek di HP.
- Di layar sempit, heatmap yang daftarnya panjang diputar, sehingga daftarnya turun ke bawah dan kotaknya terbaca tanpa
  digeser ke samping.
- Di layar sempit, tabel yang lebih lebar dari kartunya menjadi satu kartu per baris, dengan pilihan **Urutkan** sebagai
  ganti judul kolom. Tabel baris rinci juga begitu.
- Angka di kotak heatmap yang sempit dibulatkan, misalnya "173 rb", dan tidak ditulis bila tetap tidak muat, supaya
  tidak menabrak kotak di sebelahnya. Angka lengkapnya tetap ada saat kotak ditunjuk dan di tabel.

### Diperbaiki

- Tombol baru yang ditambahkan saat tampilan berbahasa Inggris tidak lagi berjudul "Reset" dalam bahasa Indonesia.
  Judulnya kini "Atur Ulang" dalam bahasa Indonesia dan "Reset" dalam bahasa Inggris. Teks baru juga mendapat contoh
  dalam bahasanya sendiri.
- Petunjuk teks berbahasa Inggris kini menyebut tombol **Data Date** dengan namanya yang benar.
- Grafik yang digeser ke samping di dalam kartunya tidak lagi menutupi nama di sumbu bawah dengan batang gesernya.
- Angka yang tidak muat di labelnya tidak lagi ditulis "0 jt" bila angkanya bukan nol, misalnya 0,45 juta.

## [0.3.1] - 2026-12-23

Tombol dan teks di sebelahnya kini bisa dibuat sama tinggi. Pasang dengan `update.sh` seperti biasa; database tidak
berubah.

### Baru

- **Tinggi** di **Letak dan Ukuran**, dengan tombol minus dan plus beserta jumlah barisnya. Isi yang bersebelahan sama
  tinggi bila jumlah barisnya sama. Menarik pojok kotak di kanvas tetap bisa.

### Berubah

- Tombol kini mengisi seluruh tempatnya, seperti kotak teks, sehingga sejajar dengan teks, kartu filter, atau tombol lain
  di sebelahnya. Tombol yang sudah ada ikut berubah tanpa perlu ditayangkan ulang.

### Diperbaiki

- Kanvas penyusun tidak lagi bisa digeser ke samping sejauh 2 piksel karena bulatan pengubah ukuran di kotak paling
  kanan.

## [0.3.0] - 2026-12-23

Jauh lebih banyak pilihan warna, dan isi dashboard kini mengikuti warnanya sendiri. Pasang dengan `update.sh` seperti
biasa; database tidak berubah.

### Baru

- 16 susunan warna baru, jadi kini ada 23: Merah, Merah Marun, Merah Mawar, Merah Muda, Jingga Bata, Kuning Emas,
  Pasir, Cokelat Sogan, Hijau Zamrud, Hijau Pinus, Hijau Zaitun, Biru Baja, Lembayung, Magenta, Kelabu Elegan, dan Arang.
  Pilihannya dikelompokkan menurut warna. Setiap susunan tetap berisi delapan warna yang bisa dibedakan pembaca buta
  warna, dan punya spanduk sendiri.
- **Warna Tombol**: tombol bisa memakai warna dashboard, warna palet, belasan warna lain, atau kode warna sendiri.
  Warna hurufnya berubah sendiri menjadi putih atau gelap, mana yang lebih mudah dibaca.
- Teks berlatar **Pekat** (dulu "Biru") bisa diberi warna dengan cara yang sama di **Warna Latar Teks**.
- **Latar Halaman** kini bisa **Otomatis** (warna lembut dari susunan warna), salah satu dari 12 warna lembut, kode warna
  sendiri, atau **Tanpa Latar**. Warna yang terlalu gelap dibuat lebih muda dengan sendirinya supaya tulisan tetap
  terbaca.
- Sakelar **Tampilkan Sumber Data** di tab Tampilan untuk menyembunyikan baris sumber di bawah dashboard. Unduhan tetap
  memuat sumbernya.

### Berubah

- Isi dashboard mengikuti susunan warnanya: tombol, tab halaman, pilihan filter, judul kartu, teks pekat, dan latar
  halaman. Bingkai website tetap biru, dan tema kontras tinggi tetap memakai biru yang tegas. Dashboard yang sudah ada ikut
  berubah; latar biru muda bisa dipilih lagi lewat **Latar Halaman**, **Pilih Warna**, **Biru Muda**.
- **Warna Kartu** kini menawarkan semua warna dan kode warna sendiri, dan memberi tahu bila sebuah warna membuat tulisan
  sulit dibaca.
- Data dengan sumber dan "Data per" yang sama kini tampil dalam satu baris sumber, dengan waktu pembaruan paling akhir.
- Tombol **Riwayat Versi** di penyusun kini tampil dengan namanya di layar lebar.
- Gambar dan PDF unduhan dashboard ikut memakai susunan warnanya, tetap dalam warna terang.

## [0.2.2] - 2026-12-23

Backup tidak lagi berhenti karena view. Pasang dengan `update.sh` seperti biasa. Backup sebelum pembaruan ini masih
dijalankan versi lama, jadi bila `update.sh` berhenti dengan "SHOW VIEW command denied", ikuti dulu
[panduan server](docs/deploy/vps-deploy.md) bagian 9.

### Diperbaiki

- Backup sebelum pembaruan dan backup malam tidak lagi gagal karena akun aplikasi tidak boleh melihat rumus sebuah view,
  atau karena sebuah view rusak setelah tabel asalnya hilang. View kini tidak ikut di dalam backup, sama seperti dua
  tabel besar dari tim data, karena rumusnya ada di skrip pembuatnya. Pemulihan membiarkan view yang ada seperti
  sekarang, dan akun aplikasi tidak lagi butuh hak `SHOW VIEW`.

## [0.2.1] - 2026-12-23

Spanduk berfoto yang tampil seperti spanduk di website Pasker ID, dan perbaikan saat mengunggah gambar. Pasang dengan
`update.sh` seperti biasa.

### Berubah

- Di layar laptop dan komputer, foto spanduk tampil jelas di sisi kanan. Bagian kirinya tetap gelap, jadi judul dan
  keterangannya tetap mudah dibaca. Di tablet, HP, dan tema kontras tinggi, seluruh foto tetap digelapkan seperti
  sebelumnya.

### Diperbaiki

- Penyusun dashboard tidak lagi gagal ditampilkan setelah gambar spanduk atau gambar biasa diunggah dengan **Unggah dan
  Pakai**. Jendela lain yang berisi pilihan berkas juga bisa ditutup dengan aman.

## [0.2.0] - 2026-12-22

Tampilan yang seragam dan lebih halus, peta Indonesia sungguhan, tabel baris rinci di dashboard, dan unduhan baris rinci
lewat pengajuan. Pasang dengan `update.sh` seperti biasa. Kunci kata sandi koneksi dibuat sendiri saat pembaruan; simpan
salinannya mengikuti [panduan server](docs/deploy/vps-deploy.md).

### Ditambahkan

**Untuk pembaca**

- Peta Indonesia 38 provinsi yang bisa diperbesar dan digeser, dengan negara tetangga berwarna abu-abu di sekitarnya.
  Sumber peta dan tautan lisensinya ada di bawah peta. Peta kotak tetap tersedia sebagai pilihan.
- Tabel baris rinci di dashboard. Tabelnya mengikuti filter di atas dan klik pada grafik, bisa dicari, dan tampil per
  halaman. Tombol Ajukan Unduhan mencatat filter yang sedang dipakai. Bagi yang tidak punya izin, tabelnya tidak tampil
  dan isi halaman merapat.
- Tabel itu bisa ditampilkan di halaman publik untuk data Terbuka yang bukan data orang. Pengunjung melihatnya per
  halaman tanpa unduhan, dan nomor HP serta email di dalamnya disamarkan. Data pencari kerja tidak pernah tampil ke
  publik.
- Grafik yang hanya menampilkan bagian teratas, misalnya 10 teratas, punya tombol Lihat Semua. Daftar lengkapnya tampil
  sebagai tabel dengan urutan yang sama, bisa dicari, tampil per halaman, dan mengikuti filter serta klik. Data yang
  menyamarkan kelompok kecil tidak punya daftar ini, supaya kelompok kecilnya tidak bisa ditebak dari beberapa tampilan.
- Dashboard bisa tampil lebih berwarna: spanduk mengikuti susunan warna dashboard, kartu bisa berwarna lembut, dan
  logo Kemnaker serta Pasker ID bisa tampil di spanduk. Tulisan di atasnya tetap mudah dibaca, juga di tema gelap.

**Untuk penyunting**

- Grafik, dashboard, dan cerita data bisa diunduh sebagai berkas, lalu diimpor di ruang kerja lain dengan Impor dari
  Berkas. Data dan kolomnya dicocokkan dengan yang ada di ruang kerja tujuan.
- Warna grafik bebas dipilih, untuk seluruh grafik maupun tiap kategori. Delapan warna yang lama menjadi bawaan.
- Susunan warna Ungu, dengan ungu anggur sebagai warna pertama.
- Pengaturan dashboard punya Logo Kemnaker dan Pasker ID untuk spanduk, dan Warna Kartu: Polos atau Berwarna Lembut.
  Tiap kartu juga bisa diberi warnanya sendiri, misalnya untuk menandai satu bagian. Unduhan PNG dan PDF ikut berwarna.
- Kartu angka punya Warna Angka. Angkanya memakai warna itu bila cukup kontras dengan kartunya.
- Kelompokkan per Otomatis (Bulan atau Tahun) untuk kolom tanggal: grafik menjadi per bulan bila semua tanggal yang
  terpilih ada dalam satu tahun, dan per tahun bila lebih. Filter dan klik ikut menentukan.
- Tombol Lihat Semua muncul sendiri pada grafik yang memakai Paling Banyak Ditampilkan, dan bisa dimatikan per grafik di
  Urutan dan Batas.
- Grafik dengan dua angka atau lebih punya pilihan Angka yang Ditulis, satu centang per angka. Angka batang selalu
  berada di atas garis supaya tidak tertimpa.
- Tampilan Angka di kolom data dan di pengaturan angka grafik punya Awalan (Inggris) dan Akhiran (Inggris), misalnya
  " million" untuk " juta". Halaman berbahasa Inggris memakainya, dan bila kosong dipakai yang Indonesia.
- Gabungkan Nilai di tab Kolom: centang beberapa nilai yang sama artinya, misalnya "JAWA TENGAH" dan "Jateng", lalu
  satukan. Nilai yang kemungkinan sama disarankan untuk diperiksa.
- Kata sandi database sumber diketik di formulir Tambah Koneksi dan disimpan terenkripsi di server. Kata sandi itu tidak
  pernah ditampilkan lagi.

**Untuk Admin**

- Dua tingkat izin untuk baris rinci data orang. Tingkat 1, Lihat Baris Rinci: kelompok kecil dikosongkan, tanpa NIK dan
  nama. Tingkat 2, Buka Data Orang: semua baris tampil, NIK dan nama tersembunyi di balik sakelar, dan setiap
  pembukaannya tercatat. Admin selalu bisa membuka semuanya.
- Pengajuan Unduhan. Baris rinci diunduh lewat pengajuan yang mencatat filter, kolom, jumlah baris, dan keperluannya.
  Setelah Admin menyetujui, berkasnya disiapkan, hanya bisa diunduh pengaju dari Pengajuan Saya, dan terhapus otomatis
  setelah 7 hari. Tidak ada batas jumlah baris. Pengajuan Admin langsung disetujui dan tetap tercatat.
- NIK dan nama di berkas unduhan tetap samar, kecuali Admin mencentang Sertakan NIK dan Nama Asli, untuk pengaju yang
  punya izin Tingkat 2 atau pada pengajuannya sendiri. Centang ini hanya ada bila baris rincinya dibaca langsung dari
  tabel sumber yang memuat NIK atau nama, karena salinan data tidak pernah menyimpannya. Pilihannya tercatat di Riwayat
  Aktivitas.
- Angka Tepat tanpa Penyamaran untuk setiap data orang. Bila dinyalakan Admin, grafiknya menampilkan angka persis seperti
  di Tableau, termasuk kelompok berisi 1 sampai 9 orang. Bawaannya mati, dan setiap perubahannya tercatat.
- Baris rinci dari tabel sumber yang besar dibaca langsung per halaman, tanpa memuat seluruh isinya ke memori.

### Berubah

- Nama baru, DashBoard oleh Pasker ID, dengan logo yang sejalan dengan TestBoard.
- Kerangka semua halaman seragam. Kepala halaman, menu, dan lebar isi tidak bergeser saat berpindah halaman, dan
  perpindahannya lebih halus. Isian, pilihan, isian tanggal, dan tombol yang sebaris sama tinggi.
- Setiap halaman punya jejak navigasi di atas judulnya, misalnya Administrasi › Pengguna, sehingga judul selalu berada
  di tinggi yang sama.
- Urutan menu menjadi Grafik, Dashboard, lalu Cerita Data.
- Warna kuning dan oranye pada grafik sedikit lebih gelap, supaya jelas terlihat di latar putih.
- Saringan menjadi Filter. Beberapa istilah lain diganti dengan kata yang lebih umum, misalnya Riwayat Aktivitas, Kode
  Embed, Salinan Data, Perbarui, Perintah SQL, dan Keluar Otomatis Setelah.
- Klik pada grafik mengisi filter di atas untuk kolom yang sama, dan pilihan di filter atas menggantikan klik itu.
  Sebelumnya keduanya bisa bertentangan sampai semua grafik kosong.
- Kolom di penyusun grafik diganti cukup dengan mengklik namanya. Grafik garis dan isian periode mulai dengan kolom
  tanggal, dan grafik lain dengan kolom yang mudah dibaca.
- Backup tidak lagi menyalin dua tabel besar dari tim data. Keduanya dimuat ulang dari berkasnya bila database hilang,
  dan pemulihan membiarkannya seperti apa adanya.

### Diperbaiki

- Angka bergaya Inggris seperti "1,234" terbaca sebagai ribuan, bukan pecahan. Spasi ribuan seperti "1 300" juga
  terbaca.
- Satu sel yang tidak terbaca, misalnya "10-20" di kolom angka, tidak lagi mengosongkan seluruh kolomnya saat pembaruan.
  Bila kolom yang tadinya utuh mulai kehilangan sel, pembaruannya ditahan dan contoh selnya ditampilkan.
- Berkas dengan sel yang sangat panjang tanpa spasi tidak lagi memperlambat seluruh situs saat dibaca.
- "D.I. Yogyakarta" tidak lagi berubah menjadi "d.i. Yogyakarta" saat nama dirapikan.
- Hitung Banyaknya pada kolom ID berupa angka menghitung nilai yang berbeda, bukan menjumlahkan nomornya.
- Filter baru masuk di baris paling atas dashboard dan langsung bisa dipindah dengan tombol panah. Tabel baru masuk
  selebar halaman.
- Aplikasi tidak lagi mengirim header Strict-Transport-Security, sesuai panduan server yang menyerahkannya ke firewall.
- Angka yang diperpendek supaya muat di batang tidak pernah berubah menjadi 0 bila nilainya bukan 0, misalnya
  "0 million" untuk 0,45 juta. Bila tidak muat, angkanya tidak ditulis dan tetap ada di tabel.
- Sumbu angka dimulai dari 0 tanpa satuan, bukan "Rp0M" atau "0 million".
- Di layar sempit, misalnya kode embed di HP, tab halaman dashboard pindah ke baris kedua, tidak lagi terpotong di tepi.
- Di HP, alat dashboard yang lebih dari enam tombol disusun dua baris, supaya setiap tombol tetap paling kecil 44 piksel.
- Grafik batang berisi sepuluh kategori, misalnya kelompok umur, kini muat di layar HP tanpa digeser. Nama kategorinya
  dimiringkan lebih tegak supaya tidak bertumpuk.
- Daftar di samping grafik donat pindah ke bawah lingkaran bila di sampingnya nama kategori akan terpotong, misalnya
  "Tidak…" untuk "Tidak Aktif".
- Tautan logo di bagian bawah kode embed setinggi 44 piksel, supaya mudah disentuh.
- Bayangan di atas foto spanduk dashboard lebih pekat di sisi kanan, supaya tulisan putih tetap terbaca di HP walaupun
  fotonya terang.
- Bila daftar Lihat Semua tidak tersedia lagi setelah halaman dibuka, jendelanya menjelaskan hal itu dan meminta halaman
  dimuat ulang, bukan menampilkan galat yang gagal terus saat dicoba lagi.
- Di HP dan tablet, tabel yang terpotong oleh kartunya, misalnya ringkasan per klasifikasi, kini menampilkan semua
  barisnya. Tabel yang panjang tetap digulir di dalam kartunya, dan susunan di laptop tidak berubah.
- Grafik yang hanya kurang beberapa piksel dari kartunya digambar sedikit lebih rapat, bukan diberi batang gulir untuk
  1 sampai 2 piksel.
- Pada data orang yang menyamarkan kelompok kecil, total berjalan tidak pernah lagi menampilkan angka yang lebih kecil
  dari yang sebenarnya. Sejak kelompok pertama yang disamarkan, titiknya kosong. Titik terakhir menampilkan total
  sebenarnya bila grafik lain juga menampilkannya.
- Grafik dan tabel silang dengan dua kolom atau lebih pada data orang ikut menyembunyikan kelompok yang disembunyikan
  grafik per satu kolomnya. Kelompok kecil tidak lagi bisa dihitung dari selisih beberapa grafik, walaupun tabel silang
  kadang menyembunyikan sedikit lebih banyak sel. Data yang Angka Tepat-nya dinyalakan tidak berubah.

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
