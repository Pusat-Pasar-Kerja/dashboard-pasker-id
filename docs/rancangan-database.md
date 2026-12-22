# Rancangan Database DashBoard oleh Pasker ID

Status: databasenya dipasang pada 19 Desember 2026. Aplikasinya selesai sebagai versi 0.1.0 pada 20 Desember 2026 dan
belum dipasang di server.

DashBoard oleh Pasker ID adalah alat untuk menyusun dashboard. Tim database menyiapkan datanya, penyunting menyusun
grafiknya, dan admin menentukan mana yang tampil ke publik. Dokumen ini menjelaskan database yang dibutuhkan alat itu.
Skripnya ada di folder `database/` dan dijalankan lewat DBeaver.

## 1. Ringkasan

| Yang dibuat | Isinya |
|---|---|
| Satu database `dashboard` | 33 tabel: akun, ruang kerja, sumber data, worksheet, dashboard, story, tayangan publik, izin, dan catatan |
| Satu akun di server dashboard | `dashboard_app`, dipakai aplikasi |
| Dua akun di database sumber | `dashboard_sumber` dan `dashboard_sql`, hanya bisa membaca, dibuat tim database |

Data lowongan dan pencari kerja tidak disimpan di database ini. Semua tabel berada di satu database, sama seperti
Testboard, dan database lain di server tidak diubah.

## 2. Memasang lewat DBeaver

Pakai koneksi dengan akun admin, yaitu akun yang boleh membuat database dan akun.

1. Buat database `dashboard` dengan charset `utf8mb4` dan collation `utf8mb4_general_ci`. Bila langkah ini dilewati,
   berkas nomor 1 yang membuatnya.
2. Buka berkas lewat **File > Open File**, lalu pastikan nama koneksi di bagian atas editor sudah benar.
3. Jalankan seluruh isi berkas dengan **Alt+X** (Execute SQL Script). Ctrl+Enter hanya menjalankan satu perintah. Bila
   muncul galat, berhenti dan jangan lanjut ke berkas berikutnya.
4. Urutannya:

   | Urutan | Berkas | Dijalankan di | Kapan | Hasil |
   |---|---|---|---|---|
   | 1 | `01_tabel.sql` | Server dashboard | Di awal | 33 tabel |
   | 2 | `02_periksa.sql` | Server dashboard | Di awal | Setiap baris bertanda `OK`; akun aplikasi masih `BELUM DIBUAT` |
   | 3 | `03_akun_contoh.sql` | Server dashboard | Saat aplikasi dipasang | Akun `dashboard_app` |
   | 4 | `04_sumber_akun_contoh.sql` | Server database sumber, oleh tim database | Setelah tabel siap pakainya jadi | Dua akun baca dan pemeriksaan kolom |

5. Berkas nomor 3 dan 4 memuat kata sandi. Nyalakan **SSH Tunnel** di pengaturan koneksi DBeaver dulu, atau jalankan
   perintahnya langsung di server, supaya kata sandinya tidak terkirim tanpa enkripsi. Salin isinya ke editor SQL baru,
   ganti tulisan `GANTI_` di sana, jalankan, lalu tutup tanpa disimpan. Kata sandi akun aplikasi hanya disimpan di
   `api.env` di server. Kata sandi akun baca diketik Admin di formulir Tambah Koneksi dan disimpan terenkripsi.
   Setelah berkas nomor 3 dijalankan, jalankan lagi berkas nomor 2; akun aplikasinya harus bertanda `OK`.
6. Klik kanan koneksi, pilih **Refresh**, lalu periksa tabelnya sudah muncul di database `dashboard`.

Skrip aman dijalankan ulang. Tidak ada perintah yang menghapus tabel atau data. Bila berkas nomor 2 menyebut versi lama,
hapus database `dashboard` selama belum ada isinya, lalu ulangi dari berkas nomor 1.

## 3. Peran

| Peran | Login | Yang bisa dilakukan |
|---|---|---|
| Admin | Perlu | Mengatur akun, ruang kerja, sumber data, dan izin tabel rinci; memeriksa pengajuan; menyalakan dan mematikan tampilan publik |
| Penyunting | Perlu | Menyiapkan data serta menyusun worksheet, dashboard, dan story di ruang kerjanya; mengajukan tayang ke publik |
| Pembaca | Perlu | Membuka dashboard internal di ruang kerjanya dan tabel rinci yang diizinkan |
| Pengunjung umum | Tidak perlu | Membuka galeri dan dashboard yang sudah dinyalakan admin, lalu memfilter, mengunduh, dan membagikannya |

- Admin berlaku untuk seluruh website (`user_system_roles`). Satu akun admin pemilik tidak bisa dicabut dari website.
- Penyunting dan Pembaca diatur per ruang kerja (`workspace_members`). Satu orang bisa menjadi Penyunting di satu tim dan
  Pembaca di tim lain.
- Izin membuka baris rinci diberikan per orang (`content_permissions`). Tabel itu juga bisa menyimpan izin untuk satu
  dashboard saja, tetapi versi 0.1.0 belum menyediakan pengaturannya.

## 4. Tampilan Publik

Cara kerjanya seperti Tableau Public. Halaman `paskerid.kemnaker.go.id/dashboard` berisi kartu bergambar untuk setiap
dashboard yang tayang, dengan pencarian. Setiap dashboard punya alamat sendiri, filter, tombol unduh dan bagikan, serta
kode iframe.

1. Penyunting menekan **Ajukan Tayang**. Yang diajukan adalah satu versi tertentu.
2. Admin membuka isinya, lalu menyetujui atau menolak dengan catatan.
3. Setelah disetujui, dashboard muncul di galeri dan bisa dibuka lewat tautan dan iframe.
4. Admin bisa mematikannya kapan saja. Dashboard hilang dari galeri, sedangkan tautan dan iframe-nya menampilkan
   keterangan bahwa dashboard sedang tidak ditayangkan.
5. Perubahan setelah tayang tidak langsung terlihat publik. Versi barunya diajukan lagi; sebelum disetujui, publik tetap
   melihat versi lama, termasuk nama kolom, format angka, dan rumusnya.

Worksheet dan story mengikuti cara yang sama. Ada juga satu saklar utama untuk menutup seluruh halaman publik sekaligus
(`system_settings`), dan pilihan untuk tidak menampilkan satu dashboard di galeri tanpa mematikan iframe-nya
(`share_links.is_listed`).

| Aturan | Dijaga oleh |
|---|---|
| Hanya admin yang menyalakan dan mematikan | Aplikasi; setiap perubahan dicatat di `audit_logs` |
| Isi baru selalu tertutup, dan yang belum diterbitkan tidak bisa tampil ke publik | Database |
| Satu isi hanya punya satu pengajuan yang menunggu | Database |
| Hanya data berklasifikasi `TERBUKA` yang tampil ke publik | Aplikasi, yang menutup halamannya begitu salah satu datanya tidak lagi terbuka; diperiksa `02_periksa.sql` |
| Tabel rinci tidak pernah dibuka untuk umum | Database |

## 5. Alur Data

```text
Database sumber
   -> tabel siap pakai tanpa data pribadi, disiapkan tim database
   -> cuplikan di server dashboard, dibuat sekali setiap ada pembaruan
   -> halaman, dashboard, dan iframe
```

- Yang dibutuhkan dari tim database: lowongan per baris, jumlah pencari kerja per kelompok, paket green job, dan catatan
  tanggal pembaruannya. Nama tabel dan kolomnya ada di dokumen internal, tidak di repositori ini.
- Berkas Excel dan CSV, misalnya angka BPS, diunggah penyunting dan diproses dengan cara yang sama.
- Grafik tidak dihitung langsung dari database. Pada uji dengan 2,4 juta lowongan, satu grafik yang dihitung langsung
  butuh 4 sampai lebih dari 30 detik. Semua grafik satu halaman yang dihitung dari cuplikan di memori server selesai
  dalam 0,1 sampai 0,35 detik, dengan memori 132 MB untuk dua dashboard.
- Tabel rinci dibaca dari cuplikan yang sama, paling banyak 100 baris per halaman. Baris data tentang orang disamarkan
  dulu sebelum ditampilkan.
- Bila jumlah baris data baru turun 10% atau lebih, cuplikannya ditahan sampai disetujui. Cuplikan lama tetap dipakai.

## 6. Tabel

| Kelompok | Tabel |
|---|---|
| Akun dan sesi | `users`, `user_system_roles`, `user_sessions`, `auth_login_attempts`, `account_recovery_requests`, `password_reset_links` |
| Ruang kerja | `workspaces`, `workspace_members`, `file_objects` |
| Sumber data | `data_connections`, `datasets`, `dataset_fields`, `dataset_relations`, `dataset_snapshots`, `dataset_access_rules` |
| Worksheet, dashboard, dan story | `worksheets`, `worksheet_fields`, `dashboards`, `dashboard_pages`, `dashboard_items`, `stories`, `story_slides`, `content_revisions` |
| Tayangan publik, berbagi, dan izin | `publish_requests`, `share_links`, `usage_daily`, `content_permissions`, `bookmarks` |
| SQL Lab | `saved_queries`, `query_runs` |
| Sistem | `system_settings`, `audit_logs`, `schema_migrations` |

Selain aturan di bagian 4, database juga menjaga hal berikut:

- Dataset, kolom, worksheet, dan berkas yang sedang dipakai tidak bisa terhapus.
- Satu tautan menunjuk tepat satu worksheet, dashboard, atau story.
- Satu dataset hanya punya satu cuplikan yang dipakai. Cuplikan yang ditahan tidak bisa dipakai.
- Kata sandi dan token tidak bisa disimpan di pengaturan sumber data. Kata sandi database sumber hanya disimpan
  terenkripsi di kolomnya sendiri; kuncinya ada di `api.env` di server, tidak di database dan tidak di backup.
- Dataset baru dianggap berisi data tentang orang, dengan batas 10 orang per kelompok, sampai penyunting menyatakan
  sebaliknya. Klasifikasinya `TERBATAS` sampai ada yang mengubahnya.

## 7. Data Rinci untuk Pimpinan dan Batasnya

Ada dua tabel rinci yang bisa difilter dan diunduh ke Excel:

| Tabel rinci | Satu baris mewakili | Kolom |
|---|---|---|
| Lowongan | Satu lowongan | Jabatan, pemberi kerja, sumber, wilayah, lapangan usaha, pendidikan, gaji, tanggal, dan jumlah orang |
| Pencari kerja | Paling sedikit 10 pencari kerja dengan ciri yang sama | Tahun daftar, provinsi, kabupaten/kota, jenis kelamin, kelompok umur, pendidikan, jurusan, status, dan jumlah orang |

Baris lowongan bukan data pribadi, karena isinya tentang pekerjaan dan perusahaan. Satu baris untuk satu pencari kerja
tetap data pribadi walaupun tanpa nama, karena gabungan umur, wilayah, pendidikan, dan jurusannya bisa menunjuk ke satu
orang. Karena itu satu baris selalu mewakili paling sedikit 10 orang. Contoh tampilannya, dengan angka karangan:

| Tahun | Kabupaten/Kota | Jenis Kelamin | Kelompok Umur | Pendidikan | Jurusan | Status | Jumlah Orang |
|---|---|---|---|---|---|---|---|
| 2026 | Kota Bandung | Perempuan | 20-24 | Sarjana | Akuntansi | Aktif | 37 |
| 2026 | Kota Bandung | Perempuan | 20-24 | Sarjana | Disamarkan | Aktif | 112 |

### Batas

| Batas | Aturannya | Dijaga oleh |
|---|---|---|
| Tidak pernah dibaca | Nama, NIK, alamat, kecamatan, kelurahan, kontak, tanggal lahir, ID pencari kerja, agama, status perkawinan, dan jenis disabilitas | Tabel siap pakai, yang tidak memuat kolomnya; diperiksa `04_sumber_akun_contoh.sql` |
| Hanya sebagai jumlah di grafik | Kondisi fisik, keterampilan, sekolah, pelatihan, dan pencari kerja di bawah 18 tahun | Tabel siap pakai untuk tabel rinci, yang tidak memuatnya |
| Isi setiap baris | Paling sedikit 10 orang | Aplikasi saat membuat cuplikan; database menolak batas di bawah 10 untuk data tentang orang |
| Bila kurang dari 10 orang | Jurusan disamarkan dulu, lalu kabupaten/kota, umur, dan tahun daftar. Bila tetap kurang dari 10, hanya jumlah orangnya yang disebut | Aplikasi, menurut `datasets.mask_order_json`; tanpa urutan itu tabel rincinya tidak bisa dibuka |
| Grafik pencari kerja | Kelompok di bawah 10 orang tidak ditampilkan, termasuk namanya. Bila totalnya bisa membocorkan kelompok itu, kelompok terkecil berikutnya ikut tidak ditampilkan | Aplikasi, menurut `datasets.min_cell_size` |
| Grafik dengan angka tepat | Bila Admin menyalakan angka tepat (keputusan Pemilik 22 Desember 2026), semua kelompok tampil dengan angka persis, juga di halaman publik. Nilai terkecil dan terbesar tetap tidak tersedia, dan tabel baris rinci tetap disamarkan | Aplikasi, menurut `datasets.exact_people`; setiap perubahannya tercatat |
| Pilihan yang menyisakan terlalu sedikit orang | Jawabannya sama dengan pilihan yang tidak ada orangnya | Aplikasi |
| Angka di halaman publik | Jumlah orang dibulatkan ke kelipatan 5 | Aplikasi, untuk data dengan `datasets.is_people` |
| Nilai terkecil dan terbesar | Tidak tersedia untuk data tentang orang, karena selalu milik satu orang | Aplikasi |
| Siapa yang boleh membuka | Akun yang diberi izin, dengan keperluan tertulis dan batas waktu | Aplikasi; database menolak izin tanpa keperluan atau batas waktu |
| Tempat membukanya | Hanya setelah login. Tidak di halaman publik, iframe, atau tautan berbagi | Aplikasi; database tidak punya pilihan untuk umum |
| Pencatatan | Setiap halaman yang dibuka, dicari, dan diunduh: siapa, kapan, filternya, dan jumlah barisnya | Aplikasi, di `audit_logs` |
| Pembaruan tabel rinci pencari kerja | Sebulan sekali, supaya selisih dua unduhan tidak menunjuk ke satu orang | Jadwal dataset |
| Menghubungi pencari kerja | Lewat Karirhub atau SIAPkerja oleh petugas yang berwenang, bukan dari dashboard | Aturan kerja |

Pada data tiruan 6,1 juta orang, tabel rincinya berisi 181.873 baris. Kelompok umur tetap terlihat untuk 98% orang,
kabupaten/kota untuk 79%, dan jurusan untuk 23%. Yang tidak masuk 1.848 orang. Pada data asli angkanya bisa berbeda.

### Dasar Hukum

- [UU Nomor 27 Tahun 2022](https://pasal.id/peraturan/uu/uu-no-27-tahun-2022/pasal-1) tentang Pelindungan Data Pribadi:
  arti data pribadi (Pasal 1), data kesehatan dan data anak (Pasal 4), pemrosesan yang terbatas dan sesuai tujuan
  (Pasal 16), serta penilaian dampak (Pasal 34).
- [PP Nomor 33 Tahun 2026](https://www.datahukum.com/peraturan/PP_33_Tahun_2026.html), berlaku 16 Januari 2027: gabungan
  data yang menunjuk ke seseorang (Pasal 7), memakai data sesedikit mungkin (Pasal 59), penilaian dampak sebelum data
  diproses (Pasal 120 dan 121), serta syarat pengecualian hak subjek data untuk kepentingan statistik dan penelitian
  ilmiah (Pasal 148 ayat (1) huruf e dan Pasal 154). Naskah yang dibaca bukan dari JDIH, jadi perlu dicocokkan dengan
  naskah resminya.
- Kedua aturan tidak menyebut angka 10. Angka itu dipilih supaya aman. Sebagai pembanding,
  [pengelola asuransi kesehatan Amerika Serikat (CMS)](https://www.hhs.gov/guidance/document/cms-cell-suppression-policy)
  tidak menampilkan kelompok berisi 1 sampai 10 orang.

Sebelum data pencari kerja dimuat, harus ada penilaian dampak pelindungan data, karena jumlahnya besar dan memuat kondisi
fisik. Data lowongan dan angka BPS tidak perlu menunggu.

## 8. Fitur Dashboard yang Sekarang dan Tempatnya

Ketiga dashboard Tableau dan 18 grafik kecil di halaman Informasi Pasar Kerja menjadi patokan paling sedikit.

| Fitur | Tempat di database |
|---|---|
| Halaman galeri | `share_links.is_listed`; gambar kartunya digambar dari susunan dashboard-nya |
| Kartu angka, batang, donat, garis, serta gabungan batang dan garis | `worksheets.chart_type` dan `query_json` |
| 10 besar dan 10 terendah | `worksheets.query_json` |
| Klik satu batang memfilter grafik lain | `dashboards.interaction_json` |
| Filter tahun, bulan, sumber, provinsi, kabupaten/kota, dan status | `dashboard_items` jenis `FILTER` |
| Bentuk filter: dropdown, kotak cari, tombol geser | `dashboard_items.config_json` |
| Ikon informasi | `worksheets.note` dan `dataset_fields.description` |
| Keterangan saat kursor diarahkan | `worksheets.style_json` |
| Banner, judul, dan teks kaki | `dashboards.banner_file_id`, `theme_json`, dan `dashboard_items` jenis `TEXT` |
| Tanggal "Diperbarui" | `dataset_snapshots.data_as_of` |
| Urungkan, Ulangi, Atur Ulang, Putar Animasi, Unduh, Layar Penuh, Bagikan | `share_links.toolbar_json` |
| Unduh PDF dan jumlah dilihat | `usage_daily` |
| Grafik kecil yang dipasang satu per satu | Satu `worksheets` dan satu `share_links` per grafik |
| Melihat baris data di balik grafik (tambahan) | `datasets.row_access_code` dan izin di `content_permissions` |

Satu hal belum sama dengan Tableau: grafik sekolah, jurusan, keterampilan, dan pelatihan bisa difilter menurut tahun,
wilayah, dan status, tetapi tidak ikut terfilter saat jenis kelamin, umur, atau pendidikan diklik. Menyediakan semua
gabungannya akan menghasilkan sangat banyak kelompok berisi satu orang.

## 9. Iframe yang Menyesuaikan Wadah

Pengaturannya ada di `share_links`:

| Pilihan | Perilaku |
|---|---|
| `AUTO` (bawaan) | Lebar mengikuti wadah, tinggi mengikuti isi dashboard |
| `RATIO` | Lebar mengikuti wadah, tinggi mengikuti perbandingan, misalnya 16:9 |
| `FIXED` | Tinggi tetap, untuk situs yang menolak skrip |

Tinggi paling kecil dan paling besar bisa diatur. Tata letak setiap isi dashboard disimpan terpisah untuk laptop, tablet,
dan HP (`dashboard_items.layout_json`).

Contoh kodenya, yang bisa disalin dari tombol **Bagikan**:

```html
<iframe data-dashboard-pasker data-min="320" data-maks="20000" src="https://paskerid.kemnaker.go.id/dashboard/embed/kebutuhan-tenaga-kerja" title="Kebutuhan Tenaga Kerja" loading="lazy" allow="fullscreen; clipboard-write" style="width:100%;height:640px;border:0"></iframe>
<script src="https://paskerid.kemnaker.go.id/dashboard/embed.js" async></script>
```

Cara ini sudah diuji dengan halaman percobaan:

| Lebar layar | Lebar wadah | Lebar iframe | Tinggi isi | Tinggi iframe |
|---|---|---|---|---|
| 1536 px | 1445 px | 1445 px | 708 px | 708 px |
| 768 px | 677 px | 677 px | 1636 px | 1636 px |
| 375 px | 299 px | 299 px | 3260 px | 3260 px |

Yang perlu diubah di situs Pasker ID: gaya `.market-dashboard-embed` di halaman Informasi Pasar Kerja menetapkan
`min-width: 400px`. Selama baris itu ada, iframe di HP tetap selebar 400 px dan wadahnya harus digeser ke samping.

## 10. Perubahan dari Blueprint

| Blueprint | Rancangan ini | Alasan |
|---|---|---|
| Tujuh tabel `bi_`, tanpa tabel pengguna | Tabel akun, peran, sesi, pengaturan, riwayat perubahan, dan migrasi | `owner_id` membutuhkan tabel pengguna |
| Tiga tingkat keterlihatan, tanpa aturan siapa yang boleh menampilkan ke publik | Pengajuan di `publish_requests`, dan hanya admin yang menyalakan | Keputusan Pemilik |
| Peran `VIEWER`, `EXPLORER`, dan `EDITOR` | Admin, Penyunting, dan Pembaca | Keputusan Pemilik |
| Tidak ada halaman depan untuk umum | Galeri dengan gambar kartu | Keputusan Pemilik |
| Berkas CSV dan Excel tidak disimpan di server | Boleh diunggah dan disimpan di folder data server | Angka BPS tidak ada di database sumber |
| Header login API di `connection_config` | Hanya nama variabel; nilainya di `api.env` | Kredensial tidak masuk database dan cadangannya |
| Pembatasan baris dijalankan di browser | Dijalankan di server | Browser sudah menerima seluruh data sebelum difilter |
| Cuplikan di folder publik | Di folder data server | Data terbatas tidak boleh bisa diunduh dari alamat publik |
| Satu berkas di bawah 500 KB, dihitung di browser | Dihitung di server; browser menerima hasilnya | Jutaan baris tidak muat di 500 KB |
| Satu cuplikan yang selalu ditimpa | Cuplikan lama disimpan; penurunan tajam ditahan dulu | Bisa dikembalikan bila data baru salah |
| Jadwal lewat Event Scheduler MariaDB | Jadwal di aplikasi, seperti Testboard | MariaDB tidak bisa membuat berkas cuplikannya |
| Menghapus dataset ikut menghapus worksheet | Dataset yang dipakai tidak bisa dihapus | Pekerjaan tidak hilang karena satu klik |
| Nomor worksheet tersimpan di dalam JSON halaman dan slide | Tabel `dashboard_items` dan `story_slides` | Database tahu grafik mana yang sedang dipakai |
| Satu tabel izin untuk semua jenis isi, bercampur dengan pembatasan baris | `content_permissions` dan `dataset_access_rules` | Setiap izin menunjuk isi yang benar-benar ada |
| Tidak ada draf dan riwayat versi | `published_version` dan `content_revisions` | Perubahan tidak langsung tampil ke publik dan bisa dikembalikan |
| Tidak ada ruang kerja | `workspaces` dan `workspace_members` | Beberapa tim bisa memakai sistem yang sama |
| Domain iframe hanya di dashboard, tanpa pengaturan ukuran | `share_links` untuk worksheet, dashboard, dan story | Iframe menyesuaikan wadah dan bisa dibatasi per situs |
| Tata letak desktop dan mobile di satu JSON | Tata letak per isi untuk laptop, tablet, dan HP | Susunan HP bisa diatur sendiri |
| Tidak ada definisi, sumber, dan klasifikasi data | Kolom di `datasets` dan `dataset_fields` | Mengikuti Satu Data Indonesia |
| Tidak ada batas kelompok kecil | `datasets.is_people` dan `datasets.min_cell_size` | Kelompok yang berisi sedikit orang bisa dikenali |
| Melihat data per baris tidak diatur | `datasets.row_access_code` serta keperluan dan batas waktu di `content_permissions` | Pimpinan bisa melihat rinciannya tanpa membuka data pribadi |
| Satu akun `bi_readonly` | Dua akun baca di database sumber | SQL Lab tidak bisa membuka tabel tentang orang |
| Hanya Bahasa Indonesia | Kolom `_en` untuk judul, catatan, dan definisi | Siap dua bahasa |
| Tidak ada penghitung kunjungan dan tautan pendek | `usage_daily` dan `share_links.short_code` | Tableau sudah menampilkan jumlah dilihat |
| Langkah merapikan data tidak punya tempat di tabel | `datasets.prep_steps_json` | Setiap langkah bisa diubah atau dibatalkan |
| Hubungan antar-dataset di dalam JSON | Tabel `dataset_relations`, termasuk arah filternya | Database tahu dataset mana yang terhubung |
| `TIMESTAMP` dan `ENUM` | `DATETIME(3)` UTC dan kode teks | Sama dengan Testboard |

Peringatan otomatis dan asisten tanya-jawab data (Fase 5 di blueprint) belum punya tabel. Tabelnya ditambah lewat migrasi
saat fiturnya dikerjakan.

## 11. Pola Kode dan Hosting

Mengikuti Testboard (keputusan Pemilik, 19 Desember 2026):

- TypeScript untuk semua bagian. React, Vite, dan Tailwind untuk tampilan; Hono di Node untuk API; `mysql2` ke MariaDB.
- Susunan folder `apps/web`, `apps/api`, dan `packages/shared`. Tidak memakai Vue.
- Perubahan tabel setelah pemasangan pertama lewat berkas migrasi bernomor, bukan diubah langsung di DBeaver.
- Langkah pemasangan, pembaruan, dan cadangan sama. Akun Linux, folder data, dan port dibuat terpisah.
- Database `dashboard`, cuplikan, dan berkas unggahan dicadangkan bersama setiap malam, supaya pemulihannya langsung
  menampilkan angka yang sama.

## 12. Hasil Uji

Diuji di MariaDB 10.4 pada komputer pengembang, dengan versi dan mode SQL yang sama seperti server.

| Yang diuji | Hasil |
|---|---|
| Keempat skrip dari database kosong, masing-masing dua kali kecuali pemeriksaan | Tanpa galat, susunannya tidak berubah |
| Database yang dibuat tangan dengan empat pengaturan huruf berbeda, lalu diisi skrip 1 | Susunannya sama persis |
| 125 uji aturan tabel dan hak akun | Lolos semua |
| Alur tayang: diajukan, ditolak, disetujui, versi baru, dimatikan | Publik hanya melihat versi yang disetujui |
| Susunan ketiga dashboard: 43 grafik dan 10 filter | Tersimpan lengkap |
| Dashboard green job: 10 grafik dari empat tabel yang saling terhubung | Tersimpan lengkap |
| 18 grafik kecil dengan iframe masing-masing | Tersimpan lengkap |
| Akun baca membuka tabel mentah, NIK, atau mengubah data (tabel tiruan) | Ditolak oleh database |
| Kecepatan pada 2,4 juta lowongan tiruan | Lihat bagian 5 |
| Pemasangan di Linux kosong: akun admin, cadangan, pemulihan, pembaruan, dan kembali ke versi lama | Lolos, dan diulang otomatis setiap rilis |

Skrip 1 dan 2 sudah dijalankan di server, dan hasil pemeriksaannya sesuai. Belum diuji: kecepatan di server dan data
sumber yang asli.

## 13. Keputusan

Sudah diputuskan Pemilik pada 19 Desember 2026:

- Satu database bernama `dashboard`.
- Pola kode dan hosting mengikuti Testboard.
- Data disiapkan tim database. Alat ini hanya membacanya, dan penyunting tetap bisa mengunggah Excel dan CSV.
- Akun login terpisah dari Testboard, dengan tiga peran: Admin, Penyunting, dan Pembaca.
- Tampilan publik dinyalakan dan dimatikan oleh admin, lewat tombol Ajukan Tayang.
- Halaman umum berupa galeri dashboard, seperti Tableau Public.
- Pimpinan bisa melihat data rinci, selama yang tampil bukan data pribadi.

Yang masih perlu diputuskan. Skrip sudah memakai pilihan yang disarankan.

| Keputusan | Disarankan |
|---|---|
| Letak aplikasi | Di server yang sama dengan databasenya |
| Isi paling sedikit setiap baris pencari kerja | 10 orang |
| Pembaruan tabel rinci pencari kerja | Sebulan sekali |
| Yang menyetujui izin membuka tabel rinci | Satu pejabat yang ditunjuk Pusat Pasar Kerja |
