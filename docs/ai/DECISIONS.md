# Keputusan / Decisions

Jangan mengubah keputusan tanpa persetujuan Pemilik; tambahkan yang baru di bagiannya.
_Never reverse a decision without the owner; add new ones to their section._

## Diputuskan Pemilik, 19 Desember 2026 / Decided by the Owner, 19 December 2026

- Satu database bernama `dashboard`; pola kode dan hosting sama dengan Testboard.
  _One database called dashboard; the same code and hosting pattern as Testboard._
- Data sumbernya juga lewat database `dashboard`, sebagai view berawalan `sumber_` (20 Desember 2026).
  _The source data also comes through the dashboard database, as views starting with sumber_ (20 December 2026)._
- Tim database menyiapkan datanya dan alat ini hanya membaca; Excel dan CSV tetap bisa diunggah.
  _The database team prepares the data, this tool only reads it; Excel and CSV uploads stay possible._
- Akun sendiri dengan tiga peran: Admin, Penyunting, dan Pembaca. Publik tidak perlu masuk.
  _Its own accounts with three roles; the public needs none._
- Penyunting menekan Ajukan Tayang; Admin yang menyalakan dan mematikan.
  _Editors request; admins switch things on and off._
- Halaman depan publik berupa galeri. Iframe harus menyesuaikan wadahnya. Fiturnya paling sedikit sama dengan dashboard
  yang sekarang di Tableau Public.
  _A public gallery, iframes that fit their container, and at least the features of the present Tableau dashboards._
- Pimpinan boleh melihat baris data selama bukan data pribadi.
  _Leaders may see detail rows as long as they are not personal data._

## Diputuskan Pemilik, 22 Desember 2026 / Decided by the Owner, 22 December 2026

- Semua pengembangan masuk satu rilis, v0.2.0, yang dipasang Pemilik sendiri dengan `update.sh`.
  _All development goes into one release, v0.2.0, which the owner installs with update.sh._
- Berkas tim data (lowongan, pencari kerja, Sakernas) masuk utuh ke tabel `sumber_*` di database `dashboard`, tanpa satu
  nilai pun diubah. NIK dan nama asli ada di tabel sumber dan tidak pernah masuk salinan data aplikasi.
  _The data team's files go whole into sumber_ tables, no value changed; NIK and names stay in the source tables and never
  enter the app's copies._
- Baris rinci punya dua tingkat izin: Tingkat 1 "Lihat Baris Rinci" (data orang tersamar, tanpa NIK dan nama) dan Tingkat
  2 "Buka Data Orang" (lengkap; NIK dan nama dibuka dengan sakelar). Admin selalu melihat semuanya, dan setiap pembukaan
  tercatat.
  _Two permission levels for detail rows: level 1 masked, level 2 complete with NIK and names behind a switch; admins see
  everything, and every opening is logged._
- Unduhan baris rinci hanya lewat pengajuan yang disetujui Admin, tanpa batas baris. Filter dan keperluannya tercatat,
  berkasnya dibuat setelah disetujui, hanya pengaju yang bisa mengunduh, setiap unduhan tercatat, dan berkasnya dihapus
  setelah 7 hari. Pengajuan Admin sendiri langsung disetujui. NIK dan nama asli hanya ikut bila Admin mencentangnya untuk
  pengaju bertingkat 2.
  _Files of detail rows only through a request an admin approves, without a row limit; filters and purpose recorded, file
  built after approval, for the requester alone, every download logged, deleted after 7 days; an admin's own request is
  approved at once; real NIK and names only when an admin ticks it for a level-2 requester._
- Setiap dashboard punya tabel baris rinci di bawahnya yang mengikuti filter atas dan klik grafik. Tabel itu boleh tampil
  ke publik dengan syarat di `AGENTS.md` bagian 6; data pencari kerja tidak pernah.
  _Every dashboard has a detail-row table below that follows the top filters and chart clicks; it may go public on the
  terms in AGENTS.md section 6, job seekers never._
- Klik pada grafik ikut tampil di filter atas, sehingga keduanya tidak bisa saling bertentangan.
  _A click on a chart shows in the top filter, so the two can never contradict each other._
- Nama yang ditulis berbeda digabung dengan mencentang beberapa nama, lalu memberi satu nama; aplikasi menyarankan nama
  yang mirip.
  _Differently written names are merged by ticking them and giving one name; the app suggests similar names._
- Cadangan malam tidak memuat dua tabel besar (lowongan dan pencari kerja), karena keduanya bisa dimuat ulang dari berkas
  tim data. Sakernas tetap ikut.
  _Nightly backups leave out the two large tables, which can be reloaded from the data team's files; Sakernas stays in._
- Nama situsnya "DashBoard oleh Pasker ID".
  _The site is called "DashBoard oleh Pasker ID"._
- Kata sandi koneksi data diketik di formulir Tambah Koneksi, seperti di Tableau, lalu disimpan terenkripsi (AES-256-GCM)
  dengan kunci `CONNECTION_PASSWORD_KEY` yang hanya ada di `api.env` server dan tidak ikut backup. Kata sandinya tidak
  pernah ditampilkan lagi dan tidak tertulis di log, catatan aktivitas, pesan galat, atau jawaban API. Kata sandi yang
  diketik didahulukan dan menggantikan nama `SOURCE_` koneksi itu; koneksi lama yang memakai `SOURCE_` tetap berjalan.
  Bila server, port, database, atau nama pengguna diganti, kata sandinya harus diketik ulang, supaya kata sandi yang
  tersimpan tidak pernah terkirim ke server lain (tambahan pengaman saat membangun, dilaporkan ke Pemilik).
  _Connection passwords are typed in the Add Connection form, as in Tableau, and stored encrypted with a key that lives
  only in the server's api.env and never in a backup; never shown again or written to logs, the activity log, errors or
  API answers. A typed password replaces the connection's SOURCE_ name; older SOURCE_ connections keep working. Changing
  the server, port, database or username needs the password again, so a stored password never reaches another server._
- Temuan audit C (`requireEditor` pada unggah berkas dan pemakaian salinan) dibiarkan seperti sekarang.
  _Audit finding C (requireEditor on file uploads and snapshot use) stays as it is._
- View lama `sumber_lowongan` dihapus. Superset dan PostgreSQL untuk tim data ditunda.
  _The old view sumber_lowongan is dropped; Superset and PostgreSQL are postponed._
- Istilah di layar memakai kata yang lazim di Indonesia dan mudah dipahami orang awam; kata teknis atau bahasa Inggris
  boleh bila memang umum. Aturan ini berlaku untuk semua website Pemilik. Daftar penggantinya disetujui, kecuali "SQL Lab"
  yang tetap dipakai.
  _Screens use common Indonesian words that ordinary readers know; technical or English words only when they are the
  common ones; this applies to all the owner's websites. The list of replacements is approved, except that "SQL Lab"
  stays._ Di antaranya / Among them: Log Aktivitas menjadi Riwayat Aktivitas, Iframe menjadi Kode Embed, Cuplikan menjadi
  Salinan, Segarkan menjadi Perbarui, Pernyataan menjadi Perintah, Ukuran menjadi Angka, Perapian Otomatis menjadi Rapikan
  Otomatis, Retensi Data menjadi Masa Simpan Data, Peta Panas dan Peta Kotak menjadi Heatmap dan Treemap, e-mail menjadi
  email.
- Angka pencari kerja di grafik tampil tepat seperti di Tableau ("Angka tepat seperti Tableau"), di halaman publik maupun
  untuk yang login. Caranya sakelar "Angka Tepat tanpa Penyamaran" di dataset tentang orang: hanya Admin yang bisa
  menyalakannya, bawaannya mati, dan setiap perubahannya tercatat. Nilai terkecil dan terbesar tetap tidak tersedia, dan
  tabel baris rinci tetap disamarkan. Aturan yang dilonggarkan dicatat di `AGENTS.md` bagian 6.
  _Job-seeker figures in charts are exact as in Tableau, for visitors and members alike, through an admin-only switch
  per dataset about people, off by default and logged; no smallest or largest value, detail rows stay masked; the
  loosened rule is recorded in AGENTS.md section 6._
- Hak baca lama akun pemilik view atas tabel lowongan lama dicabut di skrip 18, tetapi hanya bila tidak ada view lain yang
  masih memakainya; bila masih dipakai, skrip hanya menulis PERIKSA dan tidak mencabut apa pun.
  _The view owner's old read right on the old vacancy table is revoked in script 18, only when no other view still uses
  that table; otherwise the script writes PERIKSA and revokes nothing._
- Peta berupa peta Indonesia sungguhan dengan batas 38 provinsi, yang bisa diperbesar dan digeser. Batas provinsinya dari
  sumber berlisensi CC BY (sumbernya ditulis di bawah peta) sampai peta BIG tersedia, dan negara tetangga serta laut
  berwarna abu-abu.
  _Maps show real borders of the 38 provinces, with zoom and pan; CC BY borders, credited under the map, until BIG's are
  available; neighbouring countries and the sea in grey._
- Tiga dashboard Tableau dibangun ulang mengikuti rekomendasi: status aktif pencari kerja memakai kolom status terbaru
  dengan tanggalnya, lowongan aktif dihitung terhadap tanggal data, Total Postingan menghitung baris, nama wilayah
  dirapikan di view SQL, nilai kosong dibuang dengan cara yang sama dan jumlah "Tidak Ada Data" tetap terlihat, daftar
  panjang menampilkan 10 teratas dengan "Lihat Semua", kekeliruan Tableau dibetulkan, angka Sakernas dihitung dari datanya,
  dan 19 widget kecil tidak dibuat ulang.
  _The three Tableau dashboards are rebuilt as recommended: newest status column with its date, active vacancies against
  the data date, Total Postingan counts rows, regions tidied in SQL views, empty values dropped alike with the "Tidak Ada
  Data" count visible, top 10 with "Lihat Semua", Tableau's mistakes fixed, Sakernas figures computed, the 19 small
  widgets not rebuilt._
- Dashboard green job setara IPK Hijau dengan angka dan rumus yang sama: satu tahun (terbaru sebagai bawaan), ejaan KBJI
  yang ganda disatukan ke ejaan baku, nama pemberi kerja tampil di "10 Pemberi Kerja Teratas" dengan ejaan yang paling
  sering, dan tabel publiknya tanpa kolom nama pemberi kerja.
  _The green job dashboard matches IPK Hijau's figures and formulas: one year, newest by default; double KBJI spellings
  merged; employer names in the top 10 with their most frequent spelling; no employer column in the public table._
- Negara tetangga di peta digambar dari Natural Earth skala 1:50 juta (domain publik), dipotong ke sekitar Indonesia
  dan diperkecil di bawah 100 KB (15 negara, 41 KB). Sumbernya disebut di bawah peta walau tidak diwajibkan.
  _Neighbouring countries come from Natural Earth at 1:50 million (public domain), cut to the area around Indonesia and
  kept under 100 KB (15 countries, 41 KB); credited under the map although no credit is required._
- Kuning dan oranye bawaan grafik digelapkan sedikit sampai kontrasnya 3:1 di atas latar putih, juga di tampilan biasa:
  `#eda100` menjadi `#c6870a`, `#ee7430` menjadi `#ea702c`. Warna tema gelapnya tetap.
  _The default amber and orange are darkened just enough to reach 3:1 on white, in the normal view too; the dark steps
  stay._
- Admin bisa mencentang "Sertakan NIK dan Nama Asli" pada pengajuan unduhannya sendiri; pilihannya tercatat.
  _Administrators may tick real NIK and names on their own download requests; the choice is logged._
- Setiap halaman punya jejak navigasi di atas judulnya, supaya judul selalu di tinggi yang sama. Halaman akun memakai
  langkah "Akun Saya", dan halaman Administrasi berawal dari "Administrasi", yang menuju Pengajuan Tayang.
  _Every page has a breadcrumb row above its title, so titles always sit at the same height; account pages start at "Akun
  Saya" and administration pages at "Administrasi", which leads to the publishing requests._
- Empat fitur untuk dashboard Tableau dibangun di v0.2.0: tombol Lihat Semua di grafik 10 teratas, jenjang waktu
  otomatis (per tahun bila banyak tahun, per bulan bila satu tahun), awalan dan akhiran angka per bahasa ("juta" dan
  "million"), dan label angka per ukuran di grafik dengan beberapa ukuran.
  _Four features for the Tableau dashboards are built in v0.2.0: See All under top-10 charts, an automatic time grain,
  number prefixes and suffixes per language, and value labels per figure._
- Dashboard Tableau dan Lowongan Hijau dikirim sebagai berkas siap impor. Pengembang menyusunnya di komputer sendiri
  dengan data karangan yang bentuknya sama dengan view di server; Pemilik membuat datasetnya di server menurut panduan,
  lalu memakai Impor dari Berkas. Pengembang tidak menyambung ke database server.
  _The dashboards come as import files built locally on made-up data shaped like the server's views; the owner creates
  the datasets by the guide and imports the files. Nobody connects to the server's database._
- Tabel baris rinci di dashboard Kebutuhan Tenaga Kerja tampil ke publik lengkap dengan nama perusahaan dan tautan
  sumber lowongannya, berbeda dengan tabel publik Lowongan Hijau. Deskripsi dan benefit tetap tidak ada.
  _The public vacancy table shows company names and source links, unlike the green job table; description and benefits
  stay out._
- Ringkasan pencari kerja mengikuti usul rencana: daftar panjang (sekolah, jurusan, pelatihan) dihitung per tahun dan
  nilai di bawah 10 orang digabung ke "Lainnya", keterampilan hanya 100 teratas, dan isian "TIDAK ADA" dianggap kosong.
  Keputusan lain di rencana dashboard bagian 6 mengikuti usulnya.
  _Job-seeker summaries follow the plan: long lists per year with values under ten merged into "Lainnya", the top 100
  skills, "TIDAK ADA" as empty; the plan's other open points follow its proposals._

## Diputuskan Pemilik, 23 Desember 2026 / Decided by the Owner, 23 December 2026

- Data Sakernas yang dimuat 22 Desember 2026 adalah Februari 2026, sesuai nama berkas Excel-nya. Angkanya (TPT 4,68
  persen) berbeda dengan Februari 2025 (4,76 persen), yang masih tertulis di Tableau.
  _The Sakernas data loaded on 22 December 2026 is February 2026, as its Excel file name says; its figures differ from
  February 2025, which Tableau still shows._
- Bila kolom Pengangguran di Excel Sakernas ditulis dalam juta atau ribu (kali ini 7,28), view Struktur Ketenagakerjaan
  menghitungnya dari angkatan kerja dikurangi penduduk bekerja (7.243.605 orang). Hasil ini cocok dengan TPT 4,68 persen
  dan rincian menurut umur dan pendidikan, sedangkan 7,28 juta sama dengan angka Februari 2025. Nilai di tabel sumber
  tetap.
  _When the Sakernas unemployment column is written in millions or thousands, the Struktur view computes it as labour
  force minus employed; the source table keeps its value._
- Spanduk berfoto memakai versi B, mirip Tableau: di layar lebar foto tampil jelas di kanan, dan bayangan gelap 0,85
  menutupi bagian tulisan sampai 50rem, lalu memudar sampai 64rem. Tulisan dibatasi 48rem supaya kontrasnya tetap 4,5:1.
  _Photo banners use version B, like Tableau: the photo shows clearly on the right of wide screens, and a 0.85 shade
  covers the words up to 50rem, fading by 64rem; the words stay within 48rem to keep 4.5:1._
- Footer "Monthly SIPK Insight" hanya di empat dashboard besar: kotak teks berlatar Biru selebar 2/3 berisi dua baris,
  dan tombol "Lihat Infografis SIPK" selebar 1/3 yang membuka daftar Infografis SIPK di Publikasi website Pasker ID.
  _The footer goes on the four big dashboards only: a blue two-line text box two thirds wide and a one-third button to
  the SIPK infographics list._
- Foto spanduk dipilih sendiri atas izin Pemilik, dari Pexels yang berlisensi bebas tanpa wajib menyebut sumber: pekerja
  berhelm (Struktur), gedung Jakarta dengan Wisma 46 (Kebutuhan), pencari kerja di Jakarta (Persediaan), dan pemasang
  panel surya (IPK Hijau). Foto pabrik dari luar negeri ditolak; logo organisasi lain di foto disamarkan.
  _The photos were chosen with the owner's leave, from free Pexels pictures needing no credit; a foreign factory photo was
  rejected, and other organisations' logos are blurred._
- Backup tidak lagi menyalin view, sama seperti dua tabel besar dari tim data (pilihan "Backup Tanpa View", bukan izin
  `SHOW VIEW` untuk seluruh database dan bukan sekadar peringatan). Rumus view ada di skrip pembuatnya, dan pemulihan
  membiarkan view yang ada. Akun aplikasi tidak butuh `SHOW VIEW`, dan view yang rusak tidak menghentikan backup maupun
  pembaruan. Dirilis sebagai v0.2.2 atas izin Pemilik.
  _Backups no longer copy views, like the two large data-team tables ("Backup Tanpa View", rather than SHOW VIEW on the
  whole database or a warning only): their scripts hold the definitions and a restore leaves views alone; the app account
  needs no SHOW VIEW, and a broken view stops neither a backup nor an update. Released as v0.2.2 with the owner's leave._
- **Warna isi dashboard** mengikuti susunan warnanya ("Ikuti Susunan Warna"): tombol, teks pekat, tab halaman, pilihan
  filter, judul kartu, dan latar halaman, termasuk di empat dashboard besar. Bingkai website tetap biru Kemnaker. Setiap
  tombol dan teks pekat boleh memilih warnanya sendiri dari semua warna atau kode warna; hurufnya putih atau gelap
  dengan sendirinya. Tema kontras tinggi tetap memakai biru yang tegas.
  _Dashboard insides follow their colour set; the website frame stays Kemnaker blue; buttons and solid texts may take any
  colour, with letters that turn white or dark by themselves; high contrast keeps its strong blue._
- **Susunan warna** ditambah sebanyak mungkin ("A lot of variations would be great"), dari keempat kelompok yang
  ditawarkan: hangat, Nusantara, lembut, dan netral. Hasilnya 16 susunan baru, jadi 23, dikelompokkan menurut warna di
  panel. Setiap susunan tetap delapan warna yang lolos uji buta warna, dan "Warna Kartu" menawarkan semua warna serta
  kode warna sendiri.
  _As many colour sets as possible, from all four offered groups: 16 new ones, 23 in all, grouped by colour; each keeps
  eight colour-blind-safe colours; card colours offer every colour and a code of one's own._
- **Latar halaman** bawaannya warna lembut dari susunan warna ("Ikuti Susunan Warna"); dashboard yang sudah ada ikut
  berubah dan bisa kembali ke Biru Muda kapan saja. Ada 12 warna lembut lain dan kode warna sendiri; warna yang terlalu
  gelap dibuat lebih muda supaya tulisan tetap 4,5:1.
  _The page ground follows the colour set by default, existing dashboards too, with Light Blue a click away; twelve other
  soft colours and a code of one's own, softened until text reads at 4.5:1._
- **Baris sumber** digabung ("Ringkas Jadi Satu Baris") dan boleh disembunyikan ("Ringkas dan Bisa Disembunyikan").
  Data dengan sumber, "Data per", dan catatan penyamaran yang sama tampil dalam satu baris dengan waktu pembaruan paling
  akhir. Sakelar "Tampilkan Sumber Data" di Tampilan dashboard; bawaannya menyala, dan unduhan serta "Lihat Semua" tetap
  memuat sumbernya. Ini melonggarkan aturan "Sumber dan Data per selalu terlihat" (AGENTS.md bagian 3).
  _Source lines merge, and may be hidden by a switch that is on by default; downloads keep them. This loosens the rule
  that source and date are always visible._
- **Riwayat versi** dan **filter banyak pilihan** sudah ada; Riwayat Versi kini tampil dengan namanya, dan filter tahun
  tetap satu pilihan sampai penyusun mencentang "Boleh Memilih Beberapa".
  _Version history and multi-select filters already exist; the history button now shows its name, and year filters stay
  single until an editor ticks the box._
- **Tombol mengisi seluruh tempatnya** ("Isi Seluruh Tempatnya"), seperti kotak teks, bukan lagi setinggi 48 piksel di
  tengah tempatnya. Tombol yang sudah ada ikut berubah. Panel Letak dan Ukuran mendapat **Tinggi** dengan tombol minus
  dan plus ("Tambah Tinggi"), dan perubahan ini langsung dirilis sebagai v0.3.1 ("Langsung Rilis v0.3.1").
  _Buttons fill their whole place, existing ones too; the Place and Size panel gets a Height stepper; released at once as
  v0.3.1._
- **Tujuh usulan sesudah v0.3.1 dibangun semuanya dalam satu rilis, v0.4.0** ("SAYA MAU SEMUANYA ITU, UNTUK V0.4.0
  LANGSUNG DIKEMBANGKAN SATU RILIS"), ditambah tiga butir kecil: judul "Reset" pada tombol baru di tampilan Inggris, PDF
  dengan warna baru, dan pemeriksaan Safari. Rinciannya dipilih Pemilik di bawah ini (semuanya pilihan yang disarankan).
  _All seven proposals go into one release, v0.4.0, plus three small items; the owner chose every detail below (all the
  recommended options)._
- **Unduh Slide PowerPoint** ("Sampul + 1 Grafik per Slide"): layar lebar 16:9 (13,33 x 7,5 inci). Slide sampul berisi
  judul dashboard, filter yang dipilih, Data per, dan logo Kemnaker serta Pasker ID; lalu satu grafik per slide dengan
  judul, sumber, dan Data per, dalam warna dashboard. Kartu angka satu halaman dikumpulkan di satu slide. Batang, garis,
  dan lingkaran bisa diubah di PowerPoint; peta dan heatmap berupa gambar. Pustakanya pptxgenjs (MIT), dimuat hanya saat
  mengunduh.
  _PowerPoint download: 16:9, a cover slide, then one chart per slide with title, source and data date in the dashboard's
  colours; a page's key figures share one slide; bars, lines and pies stay editable, maps and heatmaps are pictures;
  pptxgenjs (MIT), loaded only on download._
- **Teks dengan Angka Otomatis** ("Tombol Sisipkan Angka"): di panel teks, penyunting memilih grafik dari ruang kerja dan
  jenis angkanya (Angka Utama, Perubahan dari periode sebelumnya, Nama Tertinggi, atau Nilai Tertinggi). Kotak teks
  memuat penanda seperti `{angka-1}`, yang di dashboard menjadi angka yang ikut filter, dengan penyamaran yang sama
  persis dengan grafik.
  _Live figures in text: an Insert Figure button picks a chart and a kind of figure; a marker like {angka-1} becomes a
  figure that follows the filters and is masked exactly as charts are._
- **Tampilan HP** ("Muat di Layar"): heatmap diputar di HP sehingga daftar panjangnya turun ke bawah tanpa geser ke
  samping, tabel lebar menjadi kartu per baris, dan kartu angka setinggi isinya.
  _Phones: heatmaps turn so long lists run downwards, wide tables become one card per row, and key figure cards are as
  tall as their content._
- **Peta Kabupaten/Kota** ("Peta Resmi BIG Juni 2026"): batas wilayah kabupaten/kota Badan Informasi Geospasial edisi
  Juni 2026 (38 provinsi, 514 kabupaten/kota, kode Kemendagri), gratis dan berstatus Terbuka di data.go.id walau tanpa
  lisensi CC BY. Sumber dan catatan bahwa batasnya indikatif ditulis di bawah peta. Berkasnya diunduh sekali dari
  layanan peta BIG, dipadatkan di bawah 1 MB, dan dimuat hanya saat peta kabupaten dibuka. Peta provinsi tetap memakai
  sumber CC BY yang sekarang.
  _Regency map: BIG's June 2026 regency and city borders (38 provinces, 514 units, Kemendagri codes), free and listed as
  open though not CC BY; source and an "indicative borders" note under the map; under 1 MB, loaded only when needed; the
  province map keeps its present CC BY source._
- **Verifikasi Dua Langkah** ("Wajib Admin, Pilihan Penyunting"): aplikasi autentikator wajib bagi Admin, karena Admin
  bisa membuka NIK dan nama serta menayangkan dashboard; Penyunting diingatkan sampai memasangnya. Ada 10 kode cadangan,
  Admin bisa mereset verifikasi orang lain, dan semuanya tercatat di Log Audit. **Diganti Pemilik pada malam yang sama:**
  kini pilihan setiap orang (lihat di bawah).
  _Two-step verification: required for administrators, who can open ID numbers and names and publish; editors are
  reminded; ten backup codes, reset by an administrator, everything in the audit log. Replaced by the owner the same
  night: it is now everyone's own choice (below)._
- **Halaman Kesehatan Sistem** ("Lima Hal dengan Tanda OK/PERLU"), hanya untuk Admin: versi yang berjalan, backup
  terakhir (PERLU bila lebih dari 2 hari), ruang disk kosong (PERLU bila kurang dari 5 GB), ukuran database, dan
  pembaruan terakhir setiap data (PERLU bila gagal atau terlambat dari jadwal).
  _System health page for administrators: version, last backup, free disk, database size and each dataset's last
  refresh, each marked OK or PERLU._
- **Rilis** ("Ya, Langsung Rilis"): v0.4.0 dirilis begitu semua pemeriksaan lolos, lalu Pemilik menerima langkah
  MobaXterm. Migrasi `0006` membuat `update.sh` meminta YA dan akun admin MariaDB.
  _v0.4.0 is released as soon as every check passes; migration 0006 makes update.sh ask for YA and the MariaDB admin._
- **Verifikasi dua langkah menjadi pilihan setiap orang** (23 Desember 2026 malam, "Pilihan Setiap Orang"), menggantikan
  "Wajib Admin, Pilihan Penyunting" di atas. Pemilik menolak kewajiban itu begitu tahu Admin dipaksa memasangnya. Tidak
  ada yang dipaksa, termasuk Admin dan Admin Utama. Setiap orang boleh memasang dan mematikannya sendiri di Profil Saya,
  dan Admin tetap bisa me-reset milik orang yang kehilangan ponsel. Sejak itu, pilihan yang mewajibkan sesuatu
  ditanyakan beserta siapa yang dipaksa dan apa akibatnya sesudah pembaruan.
  _Two-step verification is everyone's own choice, replacing the rule above: the owner refused it once they learned
  administrators were forced. Nobody is forced; everyone may set it up or switch it off in My Profile, and administrators
  can still reset it. Since then, any option that makes something required is asked together with who is forced and
  what happens after the update._
- **Pengingat sekali, bisa ditutup** ("Sekali, Bisa Ditutup"): Admin dan Penyunting yang belum memasang verifikasi dua
  langkah melihat satu baris kecil di atas halaman kerja dengan tombol Pasang Sekarang. Sekali ditutup, baris itu tidak
  muncul lagi di browser tersebut.
  _Administrators and editors without it see a one-line reminder with a set-up button; once closed it stays closed in
  that browser._
- **v0.4.1 langsung dirilis** ("Ya, Langsung Rilis") bersama dua usulan yang disimpan Pemilik: peta kabupaten/kota yang
  lebih cepat diperbesar, serta jadwal data yang dipulihkan dari Tempat Sampah dan tulisan WIB dalam bahasa Inggris.
  Server naik langsung ke v0.4.1, dan v0.4.0 dilewati.
  _v0.4.1 is released at once with the two saved proposals: a faster regency map, and a restored dataset's schedule with
  WIB in English. The server goes straight to v0.4.1, skipping v0.4.0._

## Diputuskan Pemilik, 24 Desember 2026 / Decided by the Owner, 24 December 2026

- **Gerak halus peta dikembalikan di v0.4.2.** Ditanya apakah gerak halus peta saat diperbesar dikembalikan sebagai
  v0.4.2, Pemilik menjawab "Yes, Bring It Back". Peta bergeser sekitar 0,3 detik dengan percepatan yang sama seperti
  v0.4.0, tetap tanpa digambar ulang, dan langsung pindah bila Kurangi Gerakan menyala.
  _Asked whether to bring the map's glide back as v0.4.2, the owner said yes: about 0.3 s with v0.4.0's easing, still
  without a redraw, and none with reduced motion._
- **Dipilih tanpa bertanya, disetujui Pemilik pada 28 Desember 2026:** bila bingkai pertama gambar baru tertahan, peta menunggu lalu bergerak
  penuh, bukan melompat sebagian jalannya. Akibatnya peta kabupaten/kota diam sesaat (0,1 sampai 0,35 detik di laptop
  uji) sebelum bergerak saat diperbesar.
  _Chosen without asking, so provisional: when the new picture's first frame holds, the map waits and then glides the
  whole way instead of leaping part of it, so the regency map pauses briefly before zooming in._

## Diputuskan Pemilik, 28 Desember 2026 / Decided by the Owner, 28 December 2026

- **Galat saringan tabel diperbaiki di aplikasi (v0.4.3).** Tim data melaporkan tabel Daftar Lowongan gagal saat
  disaring Status Lowongan = Aktif ("Illegal mix of collations"). Pemilik memilih "Perbaiki di Aplikasi": nilai
  saringan memakai susunan huruf kolomnya sendiri, dan view di server tidak diubah.
  _The owner chose the fix in the application; the server's views stay as they are._
- **Batas baris untuk publik dipilih per tabel, bawaannya 20 (v0.5.0).** Penyunting memilih 10, 20, 50, 100, atau
  10.000 baris di panel Baris Data. Di bawah tabel tertulis jumlah seluruhnya dan ajakan Masuk untuk melihat semuanya.
  Ajukan Akses bagi pengunjung tanpa akun tidak dipilih, karena menyimpan data pribadi pemohon.
  _A public row limit per table, 20 by default, with the total and an invitation to sign in below the table; access
  requests from visitors without an account were not chosen._
- **Empat pilihan baru di panel Baris Data (v0.5.0):** Kolom Khusus Publik, Urutan Bawaan, Cari di Tabel untuk Publik
  (nyala atau mati), dan Tautan ke Iklan Asli (kolom alamat web tampil sebagai tautan "Lihat Iklan"). Pilihannya ada di
  penyusun saat tabel dipilih; pembaca hanya melihat hasilnya.
  _Four new choices in the table panel: public columns, a default order, public search on or off, and a link to the
  original ad; set in the editor, readers only see the result._
- **Pilihan Muat Semua untuk kode embed (v0.5.0).** Pengelola website memilih Bisa Di-scroll atau Muat Semua. Muat Semua
  memperkecil seluruh isi sampai terlihat tanpa gulir, jadi tulisannya ikut mengecil.
  _An embed choice between scrolling and fitting everything in by shrinking it, text included._
- **iFrame yang sudah terpasang dibuat tampil utuh (v0.4.3).** Pemilik meminta iFrame di halaman Informasi Pasar Kerja
  "dibuat fit semua ... muncul kelihatan semua isinya". Kode di sana adalah Mengikuti Isi tanpa baris skrip, jadi
  tingginya tertahan 640 piksel. Sebagai perbaikan kecil, iFrame di website yang sama kini mengatur tingginya sendiri,
  sehingga seluruh isinya terlihat tanpa gulir dan tanpa diperkecil. Bila Pemilik tetap ingin versi yang diperkecil,
  pilihan Muat Semua datang di v0.5.0.
  _The owner asked for the frame on the labour-market page to show everything. Its code is auto height without the
  script line, so as a small fix a frame on the same website now sizes itself; the shrinking choice comes in v0.5.0 if
  still wanted._
- **v0.5.0 langsung dirilis.** Pemilik bertanya "Ada berapa version lagi? mau semuanya langsung rilis". Hanya v0.5.0
  yang tersisa, jadi versi itu dibangun dan dirilis tanpa berhenti; pilihan kecilnya dicatat sementara di bawah.
  _Only v0.5.0 was left, so it was built and released without stopping; its small choices are provisional below._
- **Celah bekas tabel yang tidak tayang ditutup (v0.5.0).** Pemilik mengirim tangkapan layar halaman publik dengan ruang
  kosong besar dan memilih "Tutup Celahnya (Disarankan)": kartu di bawahnya naik di halaman publik dan embed, tanpa
  menayangkan ulang.
  _Tables kept from the public no longer leave a gap; the cards below move up, with no new approval needed._
- **Kartu tabel setinggi isinya (v0.5.0).** Pemilik memilih "Setinggi Isinya (Disarankan)": "Saat dashboard dibuka,
  atau saat filter dan pencarian berubah, tinggi kartu mengikuti isi tabel. Saat pindah halaman tabel, kartu hanya
  memanjang bila perlu, supaya tombol Berikutnya tidak bergeser dari bawah kursor. Berlaku di halaman publik, embed, dan
  Ruang Kerja. Bila di sampingnya ada kartu lain, tingginya tetap sama dengan kartu itu."
  _Table cards as tall as their rows on public pages, embeds and workspaces; paging only grows them so Next stays put;
  beside another card they keep its height._
- **Tombol Galeri di bilah atas (v0.5.0).** Pemilik meminta jalan ke `https://paskerid.kemnaker.go.id/dashboard` dari
  Ruang Kerja ("Mau lihat galeri") dan memilih "Bilah Atas (Disarankan)": tombol berikon di bilah atas di sebelah
  Panduan, yang pindah ke menu di HP.
  _A Galeri button with an icon in the top bar next to Panduan, inside the menu on phones._
- **Rumus saringan diatur penyunting (catatan, belum dikembangkan).** Pemilik bertanya kenapa angka Aktif tahun 2026
  berbeda dari Tableau, lalu menulis "rumus dan detailed dari filter itu kan seharusnya modify-able oleh pengguna", dan
  memilih "Penyunting di Aplikasi (Disarankan)": penyunting membuat atau mengubah rumus kolom hitungan di aplikasi,
  sedangkan pembaca hanya memilih nilai saringan dan bisa membaca penjelasan rumusnya. Pemilik meminta semuanya dicatat
  dulu, tanpa pengembangan ("PAHAMI DULU").
  _Editors are to set the formulas behind filters in the app, and readers only pick values and read how they are worked
  out; notes only, nothing is built yet._
- **Grafik khusus ditanyakan dulu ke peminta (catatan, belum dikembangkan).** Untuk keinginan agar satu kotak hanya
  berisi grafik yang dibutuhkan, misalnya tren atau usia, Pemilik menjawab "jujur belum fix, jadi nanti aja ya" dan
  memilih "Tanya Peminta Dulu": kebutuhannya ditanyakan dulu ke yang meminta, lalu jawabannya dicatat.
  _A box holding only the chart someone needs waits: its requirements are asked of whoever wanted it first, then
  recorded._
- **Status Aktif lowongan tetap dihitung terhadap tanggal data.** Pemilik meminta saran ("ini baiknya gimana"), lalu
  memilih "Setuju Tanggal Data" sesudah dijelaskan: angkanya cocok dengan "Data per" dan tidak berubah sendiri,
  sedangkan cara hari ini seperti Tableau hanya mengurangi lowongan yang berakhir tanpa menambah lowongan baru yang
  belum ditarik. Ini juga menjadi bawaan bila nanti penyunting bisa mengatur rumusnya, dan angka tahun berjalan tetap
  bisa berbeda dari Tableau. Keputusan 22 Desember 2026 tidak berubah.
  _Active vacancies stay counted against the data date, which is also the default once editors can set the formula;
  this year's figures may still differ from Tableau; the decision of 22 December 2026 stands._
- **Waktu muat data dibaca dari waktu tabel dibuat.** Pemilik melihat `created_date` di data lowongan kosong semua,
  dan tim data juga tidak punya isinya. Tabel milik aplikasi sudah punya id AUTO_INCREMENT dan `created_at` yang
  terisi otomatis; tabel data dari tim data sudah punya `no_baris`, tetapi belum punya tanggal muat. Karena tabel data
  dibuat ulang setiap kali berkasnya dimuat, Pemilik memilih "Pakai Waktu Tabel Dibuat (Disarankan)": tidak ada kolom
  baru, waktu muatnya dibaca dari waktu tabel dibuat lewat satu perintah SELECT di DBeaver, dan `created_date`
  dibiarkan apa adanya.
  _The load time of the data team's tables is read from when each table was created, as every load rebuilds them; no
  new column, and the empty created_date stays as it is._
- **Rilis berikutnya mengerjakan nomor 6, 11 sampai 16, dan 23 sampai 25 dari daftar PR; nomor 7 dilewati.** Pemilik:
  "KERJAKAN SEKARANG UNTUK NEXT VERSION RELEASE NOMOR: 11, 12, 14, 14, 15, 16 / 23, 24, 25 / ... / 6 / INI SKIP SAJA:
  7", dan "selain yang disebutkan tolong tetap di-notes". Ditanya soal angka 14 yang tertulis dua kali, Pemilik memilih
  "Kerjakan 13 Juga (Disarankan)". Pemilik minta semua pertanyaan diajukan dulu, lalu langsung dikerjakan dan dirilis di
  GitHub tanpa menunggu.
  _The next release does items 6, 11 to 16 and 23 to 25 of the to-do list, 13 included once confirmed; 7 is skipped;
  every question first, then build and release without waiting._
- **Galat "Terlalu banyak permintaan": jatah tabel dipisah.** Pemilik bertanya kenapa galat itu muncul padahal sudah ada
  snapshot. Penyebabnya: tabel Daftar Lowongan membaca 2,4 juta baris langsung dari sumber, bukan dari salinan, dan
  sekali buka memakai seluruh jatah 20 detik kerja server per menit milik satu alamat, sehingga grafik sesudahnya ikut
  ditolak. Pemilik memilih "Jatah Tabel Dipisah (Disarankan)": tabel punya jatah sendiri, jawaban tabel yang sudah
  diketahui tidak memotong jatah, dan halaman menunggu sendiri lalu mencoba lagi tanpa tulisan galat.
  _The live table used the whole per-address allowance, so the charts after it were refused; the owner chose a separate
  allowance for tables, known table answers for free, and pages that wait and retry by themselves._
- **Nomor 11: keterangan kolom untuk pembaca hanya yang dinyalakan.** Pemilik memilih "Hanya yang Dinyalakan
  (Disarankan)": penyunting menyalakan "Tampilkan ke Pembaca" per kolom, jadi halaman publik tidak berubah sampai ada
  yang dinyalakan.
  _Readers see a column's description only where an editor switches it on._
- **Penyunting mendapat keterangan, saringan rumus, dan templat.** Pemilik: "rumus atau filter yang sekarang ada di
  penyunting ... gak ada keterangannya, jadinya kami pun yang menyunting bingung", lalu "serta juga ada filter rumus yang
  bisa disusun oleh penyunting sesuka hati mereka" dan "berikan template juga". Pemilik memilih ketiganya: tanda (i) di
  penyusun dashboard yang selalu menampilkan keterangan dan rumusnya, keterangan untuk kolom dari ketiga view sumber
  beserta cara mengisinya sekali jalan, dan contoh rumus di Panduan Admin. Saringan rumus disusun "Langsung di Penyusun
  Dashboard (Disarankan)" dan tersimpan sebagai kolom hitungan di data itu, hanya untuk yang boleh mengubah data itu.
  _Editors get (i) marks with descriptions and formulas, descriptions for the source views' columns, formula examples
  in the guide, and formula filters built in the dashboard editor from templates, kept as calculated columns._
- **Nomor 12 dan 14: fungsi tanggal dan pilihan pembanding.** Nama fungsi Indonesia dan Inggris: `HARI_INI()` sama
  dengan `TODAY()`, dan `TANGGAL_ACUAN()` sama dengan `REFERENCE_DATE()`. Pilihan "Dihitung per: Tanggal Data | Hari
  Ini" tampil di bawah tombol saringan status ("Di Saringan Status (Disarankan)"), dinyalakan penyunting di pengaturan
  saringan, dan berlaku untuk semua grafik dan tabel di halaman itu. Bawaannya tetap tanggal data.
  _Indonesian and English function names; the reader's choice sits under the status filter, is switched on by an
  editor and applies to the whole page; the data date stays the default._
- **Nomor 15: skrip view lowongan diberi kolom bantu berindeks.** Pemilik memilih "Ubah Skrip View (Disarankan)":
  skrip view versi baru menambah kolom bantu berindeks untuk status dan tanggal berakhir, dan dijalankan Pemilik
  sesudah pembaruan serta setiap kali data lowongan baru dimuat. Isi datanya tidak diubah.
  _The vacancy view script gains indexed helper columns, run by the owner after the update and every new load; no value
  changes._
- **Nomor 16: ukuran dari aplikasi menang bila diisi.** Pemilik memilih "Aplikasi Menang Bila Diisi (Disarankan)":
  Tinggi Minimum dan Tinggi Maksimum yang diisi di aplikasi berlaku juga pada kode yang sudah terpasang; bila tidak
  diisi, angka di kode situs lain tetap dipakai.
  _Heights filled in the app override installed codes; otherwise each code keeps its own numbers._
- **Pilihan sementara v0.5.0, v0.4.1, v0.4.2, dan sesi 22 Desember malam disetujui.** Pemilik menyetujui tabel publik
  (pengurutan ikut mati bersama pencarian, halaman di luar batas ditolak, kolom terakhir untuk pengunjung tidak bisa
  dilepas), Muat Semua paling kecil seperlima, tampilan dan label v0.5.0, pengingat verifikasi per akun, jam jadwal data
  yang dipulihkan, peta yang menunggu sesaat lalu bergerak, dan keputusan 22 Desember malam. Pilihan sementara v0.4.0
  yang tidak ditanyakan (judul tombol baru, kartu angka di HP, batas 600 piksel, angka di heatmap) tetap sementara.
  _The provisional choices of v0.5.0, v0.4.1, v0.4.2 and the evening of 22 December are approved; the v0.4.0 ones that
  were not asked stay provisional._
- **Pertanyaan terbuka v0.4.0 dijawab.** Ukuran database tidak diberi tanda PERLU ("Cukup Sisa Disk (Disarankan)");
  versi tampilan dan API yang berbeda diberi tanda PERLU; "ATTENTION" tetap; Google Authenticator dan Microsoft
  Authenticator boleh disebut; logo tetap di setiap slide; peringkat panjang tetap dibagi ke beberapa slide; catatan
  "ada di berkas Excel" tetap; catatan pembicara diberi perkiraan waktu; "Peta Provinsi" diganti "Peta Wilayah"; tautan
  BIG tetap.
  _The open v0.4.0 questions are answered as listed._
- **Data tentang orang.** Celah grafik tiga kolom dan "Lainnya" dicatat untuk nanti dan ditutup sebelum ada data orang
  tanpa Angka Tepat yang tayang ke publik (diganti keputusan 2 Januari 2027: dibiarkan, angka tetap riil). Batas 10
  orang dan pembulatan kelipatan 5 tetap. Data pencari kerja diperbarui "Setiap Ada Data Baru", bukan sebulan sekali
  (saran sebulan sekali tidak dipilih). Izin penayangan: "Cukup Admin Aplikasi".
  _The remaining masking gaps wait (settled on 2 January 2027: they stay, figures stay real); the ten-person limit and
  rounding stay; job-seeker data is refreshed whenever new data comes, not monthly; an administrator's approval in the
  app is enough to publish._
- **Unduhan browser uji diizinkan.** Paket playwright dari npm serta Firefox dan WebKit dari server resmi Playwright,
  disimpan di D: dan dihapus sesudah pemeriksaan.
  _Test browsers may be downloaded to D: and are deleted after the checks._

## Diputuskan Pemilik, 29 Desember 2026 / Decided by the Owner, 29 December 2026

- **v0.6.0 terpasang di server.** Pemilik menjalankan `update.sh v0.6.0`, dan alamat kesehatan API menjawab versi 0.6.0
  dengan database tersambung.
  _v0.6.0 is installed; the API health address answers 0.6.0 with the database up._
- **Panduan mendapat bagian Untuk Tim Data (v0.7.0).** Bagian ini hanya tampil setelah masuk, untuk Admin dan Penyunting
  ("Admin dan Penyunting"): paket berkas untuk AI, perbandingan cara kerja dengan Tableau, dan daftar periksa sebelum
  tayang. Daftar database, koneksi, dan nama akun hanya untuk Admin. Kata sandi tidak pernah ditampilkan; yang tampil
  hanya tempat menyimpannya.
  _A part for the data team, shown only after signing in, to administrators and editors: the AI kit, a comparison with
  Tableau and a checklist. Databases, connections and account names are for administrators only; passwords are never
  shown, only where they are kept._
- **Kata "AI" boleh tertulis di bagian yang hanya terlihat setelah masuk** ("Boleh, Setelah Masuk Saja"). Halaman
  publik, README, CHANGELOG, commit, dan dokumen lain tetap tidak menyebut AI. Ini melonggarkan `AGENTS.md` bagian 4.
  _"AI" may appear in the signed-in part only; public pages and everything else still never mention it. This loosens
  AGENTS.md section 4._
- **Gambar langkah demi langkah di Panduan untuk semua orang:** satu gambar per langkah, tombol yang ditekan diberi
  penanda, dan gambarnya bisa diperbesar ("Satu Gambar per Langkah"). Gambar mengikuti bahasa layar dan dibuat otomatis
  dengan skrip dari data contoh ("Ikut Bahasa Layar"), sekitar 57 gambar per bahasa.
  _Step-by-step pictures for everyone: one per step with the control marked, enlargeable, in the interface's language,
  made by a script from the sample data._
- **Keempat tambahan dipilih:** pesan galat impor yang bisa disalin, Perbarui dari Berkas (dashboard yang ada diperbarui
  dari berkas; tautan dan kode embed tetap, penayangan tetap lewat persetujuan), templat awal per bagian, dan daftar
  periksa sebelum tayang.
  _All four extras: copyable import errors, updating a dashboard from a file (links and embed codes stay, publishing
  still needs approval), starter templates per section, and a pre-publish checklist._
- **Langsung dirilis sebagai v0.7.0** sesudah lolos pemeriksaan ("Langsung Rilis").
  _Released as v0.7.0 straight after the checks._

## Diputuskan Pemilik, 30 Desember 2026 / Decided by the Owner, 30 December 2026

- **XAMPP menyala sendiri: ditanyakan dulu ke pengelola server** ("Tanya Pengelola Server Dulu"). Server menyala ulang
  mendadak, dan Apache serta MariaDB dari XAMPP baru hidup setelah dinyalakan dengan tangan. Tidak ada layanan autostart
  yang dipasang sebelum pengelola server menjawab.
  _Starting XAMPP with the server is asked of its manager first: the server restarted on its own and XAMPP came back
  only by hand; no autostart service is added before the manager answers._
- **Peringatan otomatis saat situs mati: nanti** ("Nanti Saja").
  _An automatic alert when the site is down: later._

## Diputuskan Pemilik, 2 Januari 2027 / Decided by the Owner, 2 January 2027

- **v0.7.0 diterima** ("0.7.0 sudah oke").
  _v0.7.0 is accepted._
- **Catatan untuk server belum dikerjakan dulu, cukup dicatat.** Daftarnya di `HANDOFF.md`, Langkah Berikutnya.
  _The server's to-do items stay as notes for now; HANDOFF.md lists them under Next Steps._
- **Folder proyek dibagi tiga seperti Testboard** ("Rapikan Penuh"). `Aplikasi DashBoard Pasker ID` berisi repo ini,
  sedangkan `Data` dan `Arsip` di luar git menampung isi `internal/` dan `references/` yang lama. Tidak ada berkas yang
  dihapus, dan alamat di dalam skripnya disesuaikan.
  _The project folder has three parts, as in Testboard: this repo, then Data and Arsip outside git for what internal/
  and references/ held; nothing was deleted, and the scripts' paths follow._
- **`.git` ikut ke dalam folder aplikasi** ("Pindahkan .git ke Dalam"), supaya alamat berkas di repo dan cara pasang di
  server tetap sama.
  _.git goes into the app folder, so the repo's paths and the server's set-up stay the same._
- **Kolom Tautan Lowongan yang tampil dua kali diperbaiki sekarang sebagai v0.7.1** ("Perbaiki sekarang").
  _The Tautan Lowongan column that showed twice is fixed now, as v0.7.1._
- **Yang dimaksud "Grafik khusus di satu kotak" ternyata pilihan isi unduhan (v0.8.0).** Contoh Pemilik: staf Disnaker
  Depok memfilter dashboard, lalu ingin mengunduh yang sudah difilter maupun yang asli. Tampilannya "Sakelar di Atas
  Menu": isinya dipilih dulu (**Sesuai Filter** atau **Asli**), lalu jenis berkasnya. Menunya mulai dari Sesuai Filter,
  dan tetap seperti dulu bila tidak ada yang difilter. Berlaku di dashboard, menu setiap grafik, cerita data, dan
  embed, untuk pengunjung maupun yang masuk, juga yang sudah tayang, tanpa ditayangkan ulang.
  _The "single-chart box" turned out to mean a choice of what a download holds: a switch above the menu, As Filtered or
  Original, then the file type. It starts on As Filtered, is absent while nothing is filtered, and works in dashboards,
  chart menus, data stories and embeds, for everyone, also those already published._
- **"Asli" berarti seperti pertama dibuka.** Filter bawaan dari penyunting tetap berlaku, misalnya Tahun 2025 di
  Pekerjaan Hijau. Di cerita data, aslinya adalah pilihan yang disiapkan penyusun bagian itu.
  _Original means as first opened: an editor's default filters stay, and a story part keeps what its author prepared._
- **Baris Daftar Lowongan tetap tidak ikut di berkas unduhan** (sama dengan keputusan 22 Desember 2026), dan ruang
  kosong yang ditinggalkannya di PNG dan PDF ditutup.
  _The vacancy rows stay out of downloads, as decided on 22 December 2026; the empty space they left in PNG and PDF
  files is closed._
- **Sisa celah penyamaran data orang dibiarkan: angkanya tetap riil** ("Biarkan, Angka Tetap Riil"). Pemilik: data
  pemerintah harus riil dan live. Orang yang masuk tetap melihat angka tepat, dan pengunjung tetap melihat kelipatan 5
  untuk data orang tanpa Angka Tepat (keputusan 28 Desember 2026). Mesinnya tidak diubah. Pembulatan atau pengubahan
  angka untuk orang yang masuk tidak diusulkan lagi. Kelipatan 5 memperkecil risiko, bukan jaminan; hasil ukurnya ada di
  folder `Arsip`, di luar git.
  _What is left of the masking gaps stays as it is, and figures stay real: signed-in people keep exact figures, visitors
  keep fives for people data without exact figures. The engine is unchanged, and rounding or altering figures for
  signed-in people is not proposed again. Fives lower the risk and are no guarantee; the measurements are in the Arsip
  folder, outside git._

## Dipilih Sementara untuk v0.8.0, 2 Januari 2027 / Chosen for Now for v0.8.0, 2 January 2027

Pilihan kecil yang diambil sendiri, sementara sampai Pemilik melihatnya.
_Small choices taken without asking, provisional until the owner sees them._

- **Nama berkas menyebut pilihannya**, misalnya "Persediaan Tenaga Kerja (Kota Depok, Perempuan) 2027-01-02.pdf", supaya
  tidak tertukar dengan aslinya. Nama berkas yang asli tidak berubah. Pilihan yang panjang diringkas, misalnya "+3".
  _The file name carries the choices, so it is never mistaken for the original, whose name stays; long lists are cut
  short._
- **Berkas satu grafik hanya menyebut filter yang mengenainya**, dan sakelarnya hanya muncul bila grafik itu memang
  berubah. Di Persediaan Tenaga Kerja, misalnya, filter bulan tidak mengenai semua grafik.
  _The file of one chart names only the filters that reach it, and its menu has the switch only when that chart
  changed._
- **Atur Ulang di cerita data kembali ke pilihan penyusunnya**, sama dengan isi Asli, bukan ke filter bawaan
  dashboard-nya.
  _Reset in a data story returns to its author's choices, the same as Original, not to the dashboard's own defaults._
- **"Dihitung per: Hari Ini" ditulis di berkas**, karena angkanya berbeda dari Tanggal Data.
  _Files say when statuses are worked out from today, as the figures differ._
- **Berkas menunggu angkanya.** Bila grafik masih memuat angka untuk filter yang baru dipilih, berkasnya dibuat sesudah
  angka itu datang, jadi isi dan keterangannya selalu cocok.
  _A file waits for the figures of a filter just chosen, so its contents always match what it says._
- **Menu yang dibuka di dekat tepi bawah layar membuka ke atas** bila ruangnya ada, karena menu grafik kini lebih
  tinggi. Menggeser halaman tidak dipilih: kursor tahu-tahu berada di atas salah satu unduhan.
  _A menu opened near the bottom of the window opens upwards where there is room, as the chart menu is taller now;
  scrolling the page instead would leave the pointer on one of the downloads._

## Dipilih Sementara untuk v0.7.1, 2 Januari 2027 / Chosen for Now for v0.7.1, 2 January 2027

Satu pilihan kecil yang diambil sendiri, sementara sampai Pemilik melihatnya.
_One small choice taken without asking, provisional until the owner sees it._

- **Kolom hitungan yang rumusnya berisi menggantikan kolom sumber yang bernama sama** di tabel yang dibaca langsung,
  karena penyunting menulis rumusnya untuk dilihat. Kolom hitungan yang kosong mengalah, seperti Tautan Lowongan.
  _In live tables a calculated column whose formula says something takes the place of the source column of the same
  name, as an editor wrote it to be seen; an empty one steps aside, as the vacancy link does._

## Dipilih Sementara untuk v0.7.0, 29 Desember 2026 / Chosen for Now for v0.7.0, 29 December 2026

Pilihan kecil yang diambil sendiri saat membangun v0.7.0, sesudah semua pertanyaan Pemilik dijawab. Semuanya sementara
sampai Pemilik melihatnya.
_Small choices taken while building v0.7.0, after the owner's questions were answered; provisional until the owner sees
them._

- **Bagian Untuk Tim Data** menjadi bagian kelima Panduan, dengan ikon kilau dan warna kuning lembut, juga di Daftar Isi.
  Pengunjung dan Pembaca tidak melihatnya; siapa pun yang boleh mengubah isi di satu ruang kerja melihatnya.
  _The data team part is the guide's fifth part, also in the contents; visitors and readers do not see it._
- **Paket dibuat di browser**, dalam bahasa layar, sebagai satu berkas `.md` atau `.zip` berisi enam berkas. Contohnya
  diambil dari data pertama yang siap dipakai. Nama tabel dan isi baris tidak pernah ikut; rincian data diambil tiga
  sekaligus.
  _The kit is made in the browser in the screen language, as one .md or a .zip of six files; no table names or rows._
- **Templat Awal** adalah berkas unduhan dashboard yang ada, tanpa gambar; kotak cari muncul bila lebih dari enam.
  _Starter templates are exports of existing dashboards without pictures; a search box shows above six._
- **Daftar Periksa** berupa daftar tetap, sama dengan yang ada di paket. **Tabel Tableau** menjadi kartu di layar sempit.
  _The checklist is a fixed list, the same as in the kit; the Tableau table turns into cards on narrow screens._
- **Galat impor** menyebut cara membetulkan setiap masalah, dan **Salin Pesan Galat** menyalin semuanya sekaligus.
  _Import errors say how to fix each problem; one button copies them all._
- **Perbarui dari Berkas** menolak dengan pesan yang jelas bila orang lain menyimpan dashboard itu di antara pratinjau dan
  pembaruan; grafik salinan yang tidak dipakai lagi tidak ikut dihitung.
  _Updating from a file refuses with a clear message when someone saved in between; unused copied charts are left out._
- **Gambar Panduan dibuat dari database sementara** di komputer pengembang, berisi data karangan, lalu database itu
  dihapus. Ukurannya 1440 x 900 (layar 1280 x 800), WebP mutu 74, sekitar 6 MB untuk dua bahasa; tombolnya diberi kotak
  oranye. Alamat di gambar ditulis `https://paskerid.kemnaker.go.id`, termasuk di kode QR, bukan alamat komputer
  pengembang.
  _Guide pictures come from a temporary local database with made-up data, at 1440 x 900, WebP 74, about 6 MB for both
  languages, with an orange box; addresses in them show the public address, QR codes included._
- **61 gambar per bahasa.** Langkah yang layarnya sama memakai gambar yang sama (Memperbarui langkah 1 = Templat langkah
  1, Templat langkah 3 = Paket langkah 4, Paket langkah 6 dan Memperbarui langkah 6 = Mengajukan langkah 3). Langkah di
  luar aplikasi (memasang aplikasi autentikator, percakapan AI, Notepad, meminta akun ke tim database, WordPress) tidak
  bergambar, begitu juga Menyetujui langkah 4 karena data contoh tidak punya tabel baris rinci di dashboard. Tujuh topik
  tanpa langkah mendapat satu gambar; Kendala, Tableau, Daftar Periksa, dan Database tidak.
  _61 pictures per language; steps on the same screen share one; steps outside the app have none, nor does approving
  step 4; seven topics without steps get one picture each._
- **Tampilan gambar:** gambar kecil di bawah setiap langkah (paling lebar 36rem) dengan tanda **Perbesar**; tampilan
  besar dengan **Sebelumnya**, **Berikutnya**, tombol panah, dan "Langkah X dari Y".
  _A small picture under each step that enlarges, with previous, next, the arrow keys and "Step X of Y"._

## Dipilih Sementara untuk v0.6.0, 28 Desember 2026 / Chosen for Now for v0.6.0, 28 December 2026

Pilihan kecil yang diambil sendiri saat membangun v0.6.0, sesudah semua pertanyaan Pemilik dijawab. Semuanya sementara
sampai Pemilik melihatnya.
_Small choices taken while building v0.6.0, after the owner's questions were answered; provisional until the owner sees
them._

- **Kata "filter", bukan "saringan", di teks baru.** Tiga teks baru sempat menulis "saringan"; semuanya diganti
  "filter", sesuai istilah yang sudah disetujui dan dipakai di seluruh aplikasi.
  _"Filter" rather than "saringan" in the new texts, as in the agreed list of common terms._
- **Enam templat rumus.** Status Aktif per Tanggal Acuan, Masih Berlaku Hari Ini, Kelompok Waktu (sampai 7 hari, 8
  sampai 30 hari, lebih dari 30 hari), Kelompok Angka (Besar 100 atau lebih, Sedang 10 sampai di bawah 100, Kecil di
  bawah 10 atau kosong), Terisi atau Kosong, dan Mengandung Kata, ditambah Tulis Sendiri. Batas dan kata contohnya bisa
  diubah di rumus.
  _Six formula templates plus a blank one; their limits and sample words can be changed in the formula._
- **Kata pilihan templat selalu berbahasa Indonesia.** Kata seperti Aktif dan Tidak Aktif menjadi isi data dan pilihan
  filter, jadi tetap Indonesia di layar berbahasa Inggris. Judul filter punya isian Nama Filter (Inggris) sendiri.
  Keterangan Inggris dari templat dikosongkan begitu penyunting menulis keterangannya sendiri.
  _Template words stay Indonesian on English screens, as they become data; the filter's name has its own English field;
  the template's English description is dropped once the editor writes their own._
- **Filter rumus hanya memakai fungsi per baris.** Dialognya tidak menawarkan SUM, COUNT, AVG, MEDIAN, MIN, dan MAX, dan
  rumus yang memakainya ditolak untuk filter.
  _Formula filters offer per-row functions only; totals are left out and refused._
- **Versi baru sesudah keterangan kolom berubah.** Bila deskripsi atau sakelar Tampilkan ke Pembaca berubah sesudah
  versi terbaru, dialog tayang menyebut "Ada Perubahan Baru" beserta alasannya dan menawarkan pengajuan; versi barunya
  dibuat saat diajukan atau ditayangkan. Pembaca ruang kerja tidak melihat tanda itu. Versi yang disimpan sebelum 0.6.0
  dianggap sama bila tidak ada perubahan lain, supaya dashboard tidak bertanda sesudah pembaruan.
  _A description or readers-switch change after the newest version shows "Ada Perubahan Baru" with its reason and offers
  a request; versions saved before 0.6.0 count as the same when nothing else changed._
- **Tanda (i) seluas jempol.** Tandanya digambar 20 piksel, tetapi di layar sentuh area tekannya 44 x 44 piksel.
  _The (i) is drawn at 20 px but takes 44 by 44 px on touch screens._
- **Jatah tabel 20 detik per menit per alamat,** sama besar dengan jatah grafik tetapi terpisah. Halaman mencoba lagi
  paling banyak enam kali, menunggu selama yang diminta server, paling lama 60 detik sekali tunggu.
  _A table allowance of 20 s per minute per address, apart from charts; pages retry up to six times, waiting as long as
  the server says, at most 60 s each._
- **Catatan sampul menyebut waktu seluruh paparan,** dibulatkan ke atas ke menit penuh, misalnya "Seluruh paparan
  sekitar 4 menit untuk 4 slide".
  _The cover's notes give the whole talk's time, rounded up to whole minutes._
- **Muat Semua tanpa ruang gulir kosong** (perbaikan kecil). Bingkai hanya bisa digulir bila isinya tetap lebih tinggi
  pada ukuran terkecil, dan hanya sejauh isinya.
  _A small fix: a fitted embed scrolls only while its content is still too tall at the smallest size, and only as far as
  it reaches._
- **Pengisian keterangan kolom sumber hanya di langkah internal.** `pasang.sh --isi-keterangan` disebut di `internal/`,
  tidak di Panduan Admin publik, karena skripnya ada di folder internal.
  _The one-time description fill is described in internal/ only, where its script lives._
- **Browser lain diperiksa Pemilik.** Firefox dan WebKit dari Playwright diblokir Smart App Control Windows; pengaturan
  itu tidak dilemahkan dan browser unduhannya dihapus. Safari, Firefox, dan perangkat sungguhan menunggu Pemilik.
  _Playwright's Firefox and WebKit were blocked by Windows Smart App Control, which stays on; the downloads were
  deleted; real browsers and devices are for the owner._

## Dipilih Sementara untuk v0.5.0, 28 Desember 2026 / Chosen for Now for v0.5.0, 28 December 2026

**Disetujui Pemilik pada 28 Desember 2026.** _Approved by the owner on 28 December 2026._

Pilihan kecil di bawah ini diambil tanpa bertanya, karena Pemilik meminta v0.5.0 langsung dirilis. Semuanya berlaku
sementara sampai Pemilik menyetujui atau mengubahnya.
_The small choices below were made without asking, as the owner wanted v0.5.0 released at once; they hold until the
owner approves or changes them._

- **Pencarian publik mati berarti pengurutan ikut mati.** Bila **Cari di Tabel untuk Publik** dimatikan, pengunjung
  tidak bisa mencari maupun mengurutkan, dan API menjawab `SEARCH_OFF` untuk keduanya. Catatan "dibaca langsung dari
  tabel sumber" tidak ditampilkan di tabel itu, karena sumbernya bukan alasannya.
  _With visitor search off, visitors can neither search nor sort, the API answers SEARCH_OFF, and the "read from the
  source table" note is not shown there._
- **Halaman di luar batas ditolak.** Pengunjung yang meminta halaman sesudah batas barisnya mendapat `422
  BEYOND_PUBLIC_ROWS`. Tabel publik yang semua kolom pengunjungnya tidak ada lagi di tabelnya tidak dikirim ke halaman
  publik, dan barisnya dijawab 403.
  _A page beyond the visitor limit is refused with 422; a public table with none of its visitor columns left in the
  table stays off the public page, and its rows answer 403._
- **Kolom terakhir untuk pengunjung tidak bisa dilepas dari tabel**, karena pengunjung lalu akan melihat semua kolom.
  Penyusun menulis "Kolom terakhir untuk pengunjung. Pilih kolom lain untuk pengunjung dulu." Kolom pengunjung, kolom
  urutan, dan kolom alamat web harus kolom tabel itu sendiri; API menolak yang lain dengan `UNKNOWN_FIELD`.
  _The last visitor column cannot leave the table; visitor, order and web-address columns must be columns of the table,
  and the API refuses others._
- **Urutan Bawaan pada tabel sumber langsung** dibaca per 50 baris dan disimpan 10 menit, paling banyak 60 bagian.
  Urutan menurun memakai `ORDER BY kolom DESC, kunci DESC` dan bisa memakai indeks. Urutan menaik menaruh sel kosong di
  akhir (`kolom IS NULL, kolom, kunci`), jadi tidak bisa memakai indeks: sekitar 4 detik untuk 1,4 juta baris di
  database uji lokal.
  _A default order on a live source table is read 50 rows at a time and kept 10 minutes, at most 60 windows; descending
  orders can use an index, ascending ones put empty cells last and cannot: about 4 s on 1.4 million rows locally._
- **Muat Semua paling kecil seperlima.** Isi yang tetap tidak muat pada skala 0,2 digulir di dalam bingkai. Pilihan ini
  tersimpan per tautan di `share_links.fit_code` (migrasi 0007), bawaannya `SCROLL`.
  _Fitting shrinks to one fifth at most; what still does not fit scrolls inside the frame; stored per link, SCROLL by
  default._
- **Tinggi diukur sebelum diperkecil.** Kartu melaporkan tinggi tata letaknya, bukan tinggi yang tampak, karena embed
  Muat Semua menggambar seluruh halaman lebih kecil. Tanpa ini, mengurutkan tabel di embed Muat Semua membuat kartunya
  menciut dan menimpa kartu di bawahnya (ditemukan saat pemeriksaan browser).
  _Cards report their layout height, not the drawn one; without it, sorting a table in a fitted embed shrank its card
  over the next one (found in the browser check)._
- **Cara kartu tabel setinggi isinya.** Tabel yang berdiri sendiri di barisnya memanjang atau memendek mengikuti isinya.
  Tabel yang bersebelahan dengan kartu lain memendek paling jauh sampai setinggi kartu sebelahnya, dan memanjang hanya
  bila berdiri sendiri. Dua tabel bersebelahan setinggi yang lebih panjang. Area barisnya menahan tinggi terbesarnya
  selama pilihan, pencarian, urutan, dan lebarnya sama, jadi tombol halaman tidak bergeser di halaman terakhir yang lebih
  pendek. Lebar yang berubah, misalnya HP diputar, membuat kartunya pas lagi. Sisa pembulatan baris kanvas paling banyak
  sekitar 43 piksel di bawah tabel.
  _A table alone in its band grows or shrinks to its rows; beside other cards it shrinks no lower than them and grows
  only when alone; two tables side by side take the longer one's height; the rows hold their tallest while the reading
  and width stay the same; a new width fits the card again; grid rounding leaves at most about 43 px._
- **Galeri bernama, Panduan tetap ikon.** Tombol Galeri memakai ikon dan tulisan supaya langsung terlihat, sedangkan
  Panduan tetap ikon dengan keterangan saat ditunjuk. Di HP keduanya ada di menu, pada bagian **Menu Utama**, untuk
  Ruang Kerja dan Administrasi.
  _Galeri shows its name with the icon so it is seen at once; Panduan stays an icon with its tip; on phones both sit in
  the menu under Menu Utama._
- **Masuk untuk Melihat Semua** membuka `/lihat/<alamat>/semua`, yang meminta masuk lalu meneruskan anggota ke dashboard
  yang sama di ruang kerjanya. Bukan anggota melihat halaman **Belum Menjadi Anggota Ruang Kerja** dengan tombol kembali.
  Di dalam iFrame tautannya membuka tab baru, karena masuk di dalam iFrame website lain tidak bisa.
  _The sign-in link leads members to the same dashboard in their workspace; others see a not-a-member page with a way
  back; inside a frame it opens a new tab._
- **Label baru:** Baris untuk Pengunjung, Kolom untuk Pengunjung, Semua Kolom Tabel, Cari di Tabel untuk Publik, Urutan
  Bawaan, Kolom Urutan, Terbaru Dulu dan Terlama Dulu, Terbesar Dulu dan Terkecil Dulu, A ke Z dan Z ke A, Tautan ke Iklan
  Asli, Kolom Alamat Web, Lihat Iklan, Masuk untuk Melihat Semua, Isi Lebih Tinggi dari Bingkai, Bisa Di-scroll, dan Muat
  Semua. Pembaca layar mendengar "Lihat Iklan (membuka tab baru)". Awalan sebelum tanda hubung ditulis kapital sebagai
  bagian kata, jadi "Bisa Di-scroll", bukan "Bisa di-scroll".
  _New labels as listed; screen readers hear that the ad opens a new tab; a prefix before a hyphen is capitalised as part
  of the word._

## Dipilih Sementara untuk v0.4.0, 23 Desember 2026 / Chosen for Now for v0.4.0, 23 December 2026

Pemilik meminta v0.4.0 dikerjakan langsung tanpa berhenti. Pilihan kecil di bawah ini diambil tanpa bertanya, jadi
berlaku sementara sampai Pemilik menyetujui atau mengubahnya.
_The owner asked for v0.4.0 without stops. The small choices below were made without asking, so they hold until the
owner approves or changes them._

- **Judul tombol dan teks baru.** Tombol baru selalu berjudul "Atur Ulang" dan "Reset", masing-masing di kolom bahasanya,
  apa pun bahasa tampilan penyunting. Teks baru mendapat contoh bahasa Indonesia; contoh bahasa Inggrisnya hanya diisi
  bila penyunting bekerja dalam bahasa Inggris, supaya pembaca berbahasa Inggris tetap melihat teks Indonesia sampai
  terjemahannya ditulis.
  _A new button is always titled "Atur Ulang" and "Reset", each in its own language field; a new text gets the
  Indonesian example, and the English one only when the editor works in English, so English readers keep seeing the
  Indonesian text until a translation is written._
- **Kartu angka setinggi isinya** hanya di tampilan HP (kanvas di bawah 600 piksel), dan hanya pada baris yang isinya
  semuanya kartu angka dengan tinggi sama. Baris campuran tetap seperti susunan penyunting. Keputusan Pemilik ini
  menggantikan catatan lama bahwa kartu angka di HP setinggi versi laptop. Embed **Mengikuti Isi** (bawaannya) di HP ikut
  lebih pendek; embed **Perbandingan Tetap** dan **Tinggi Tetap** tidak berubah ukurannya, jadi di bawah isinya bisa ada
  ruang kosong.
  _Key figure cards fit their content only on phones (a canvas under 600 pixels) and only in rows made of key figure
  cards of one height; mixed rows keep the editor's layout. This owner decision replaces the older note that kept laptop
  heights on phones. Auto-height embeds (the default) get shorter on phones; fixed-ratio and fixed-height ones keep their
  size, so some empty room may show below the content._
- **Batas 600 piksel** untuk heatmap yang diputar dan tabel yang menjadi kartu: heatmap diputar bila kartunya di
  bawah 600 piksel, daftarnya lebih panjang dari barisnya, dan kolomnya tidak muat. Tabel menjadi kartu bila kartunya di
  bawah 600 piksel dan tabelnya lebih lebar dari kartunya, lalu kembali menjadi tabel begitu muat.
  _A 600-pixel limit for turning heat maps and for table cards: a heat map turns on a card under 600 pixels when its list
  is longer than its rows and the columns do not fit; a table becomes cards on a card under 600 pixels when it is wider
  than the card, and turns back once it fits._
- **Kesehatan Sistem:** umur backup dibaca dari waktu di nama berkasnya; folder backup yang tidak ada dibedakan dari yang
  tidak bisa dibaca; ruang disk diukur di folder penyimpanan aplikasi; PERLU ditulis "ATTENTION" dalam bahasa Inggris.
  Data dianggap terlambat bila lewat jadwalnya lebih dari separuh selang jadwal, paling sedikit 1 jam dan paling lama 1
  hari. Data dari berkas tidak pernah terlambat, dan pembaruan yang sedang berjalan tidak dihitung terlambat.
  _System health: backup age comes from the time in the file name; a missing backup folder is told apart from an
  unreadable one; free disk is measured where the app stores files; PERLU reads "ATTENTION" in English. A dataset is late
  once it passes its schedule by more than half the interval, at least 1 hour and at most 1 day; file data is never
  late, and a refresh in progress does not count as late._
- **Verifikasi dua langkah:** sesudah kata sandi benar, server mengirim tanda masuk sekali pakai yang berlaku 5 menit dan
  tidak berguna tanpa kodenya. Memasang tidak meminta kata sandi lagi. Kunci QR yang belum dipastikan disimpan 24 jam,
  tetapi hanya untuk sesi yang memintanya: sesi lain mendapat kunci baru dan kunci lama berhenti, sehingga orang yang
  pernah masuk dengan kata sandi curian tidak bisa menyimpan kunci untuk nanti. Akun yang sudah memasang verifikasi tidak
  bisa masuk bila kunci server hilang atau berganti, dan dipulihkan lewat perintah server. Akun Admin hanya di-reset Admin
  Utama, dan akun pemilik hanya lewat server. Pengingat untuk Penyunting yang ditutup berlaku untuk satu tab (diganti
  Pemilik: kini untuk seluruh browser). Panduan menyebut Google Authenticator dan Microsoft Authenticator sebagai contoh
  aplikasi gratis. Berkas kode cadangan bernama "Kode Cadangan Dashboard Pasker ID TTTT-BB-HH.txt".
  _Two-step verification: after a right password the server returns a one-time sign-in handle that lasts 5 minutes and is
  useless without the code; set-up asks no password again; an unconfirmed QR key is kept for 24 hours for the session
  that asked for it only, so another session gets a new key and the old one stops; accounts that use it cannot sign in
  when the server key is lost or changed and are recovered by the server command; administrators are reset by the Lead
  Admin and the owner only on the server; a closed reminder stayed closed for one tab (the owner has since chosen the
  whole browser); the guide names two free apps as examples; the backup codes file is named with the date._
- **Slide PowerPoint:** logo Kemnaker dan Pasker ID ada di setiap slide, bukan hanya di sampul. Peringkat yang terlalu
  panjang dibagi rata ke beberapa slide dengan sumbu yang sama. Tabel yang terlalu panjang berhenti dengan catatan "N
  baris lain ada di berkas Excel". Judul kolom tabel boleh dua baris, angka tidak pernah dipotong, dan nama yang terlalu
  panjang dipotong dengan "…". Angka di grafik ditulis sebagai teks persis seperti di dashboard, karena format angka
  PowerPoint mengikuti pengaturan Windows dan bisa menulis "5,382" untuk 5.382; akibatnya label tidak ikut berubah bila
  datanya diubah lewat **Edit Data**. Catatan pembicara tanpa perkiraan waktu.
  _PowerPoint slides: the logos are on every slide, not only the cover; long rankings are split evenly over slides on one
  axis; a long table stops with a note that the other rows are in the Excel file; table headings may take two lines,
  figures are never cut and long names end in "…"; chart figures are written as text exactly as on the dashboard,
  because PowerPoint's number formats follow Windows settings and may write 5,382 for 5.382, so labels do not follow data
  edited in PowerPoint; speaker notes have no time estimates._
- **Peta kabupaten/kota:** jenis grafiknya tetap bernama "Peta Provinsi" (diganti Pemilik pada 28 Desember 2026 menjadi
  "Peta Wilayah"), dengan pilihan **Tingkat Wilayah** (Otomatis, Provinsi, Kabupaten/Kota) di tab **Tampilan**. Nama
  tanpa "Kab." atau "Kota" dibaca sebagai kabupaten, dan sebagai kota bila hanya kotanya yang ada. **Kotak Sama Besar**
  hanya untuk provinsi. Tautan sumber di bawah peta menuju `https://tanahair.indonesia.go.id/`. Dashboard contoh
  "Kebutuhan Tenaga Kerja" mendapat satu peta kabupaten/kota.
  _Regency map: the chart type keeps its name "Peta Provinsi" (renamed "Peta Wilayah" by the owner on 28 December 2026)
  with a Region Level choice in the Look tab; a name without "Kab." or "Kota" is the regency, or the city when only that
  exists; equal squares are for provinces only; the source links to BIG's Tanah Air page; the sample dashboard gets one
  regency map._
- **Angka di heatmap** yang tidak muat di kotaknya dibulatkan dulu ("1,2 jt", lalu "1 jt"), dan tidak ditulis bila tetap
  tidak muat. Angka yang bukan nol tidak pernah ditulis "0 jt".
  _Heatmap figures that do not fit their box are rounded further, then left out; a figure that is not zero never reads
  "0 jt"._
- **Pertanyaan yang dijawab Pemilik pada 28 Desember 2026** (jawabannya di bagian 28 Desember): apakah ukuran database perlu bertanda PERLU di atas batas tertentu, apakah
  versi perlu bertanda PERLU bila versi tampilan dan API berbeda, apakah "ATTENTION" sudah tepat, dan apakah nama kedua
  aplikasi autentikator boleh disebut. Untuk slide: logo di setiap slide atau hanya di sampul, peringkat panjang dibagi
  atau cukup yang teratas di satu slide, kalimat "ada di berkas Excel" di slide, dan perkiraan waktu di catatan
  pembicara. Untuk peta: apakah "Peta Provinsi" diganti "Peta Wilayah", dan apakah tautan BIG di bawah peta sudah
  tepat. Pengingat verifikasi yang ditutup sudah dijawab Pemilik: berlaku untuk seluruh browser.
  _Open questions for the owner: a PERLU limit for database size, PERLU when the web and API versions differ, whether
  "ATTENTION" is right, and whether the two app names may be named; for slides, logos on every slide or the cover only,
  split rankings or the top ones on one slide, the "in the Excel file" wording, and time estimates in the notes; for
  maps, renaming the type "Peta Wilayah", and the BIG link. The closed reminder is answered: the whole browser._

## Dipilih Sementara untuk v0.4.1, 24 Desember 2026 / Chosen for Now for v0.4.1, 24 December 2026

**Disetujui Pemilik pada 28 Desember 2026.** _Approved by the owner on 28 December 2026._

Pilihan kecil di bawah ini diambil tanpa bertanya saat mengerjakan v0.4.1, jadi berlaku sementara sampai Pemilik
menyetujui atau mengubahnya.
_The small choices below were made without asking while building v0.4.1, so they hold until the owner approves or
changes them._

- **Pengingat verifikasi** diingat per akun di browser itu, paling banyak 20 akun, sehingga orang lain yang masuk di
  komputer yang sama tetap melihatnya sekali. Mematikan verifikasi tetap meminta kata sandi, lalu kode dari aplikasi
  atau satu kode cadangan.
  _The reminder is remembered per account in that browser, up to 20 accounts, so someone else signing in on the same
  computer still sees it once; switching verification off still asks for the password, then an app or backup code._
- **Data yang dipulihkan dari Tempat Sampah** diperbarui pada jam jadwalnya yang semula. Bila jam itu lewat selama data
  ada di Tempat Sampah, pembaruannya pindah ke jam yang sama pada putaran berikutnya. Data yang dihapus sebelum v0.4.1
  sudah kehilangan jamnya, jadi pembaruan pertamanya satu jangka jadwal setelah dipulihkan.
  _A restored dataset keeps the hour of its schedule; a time missed while it was in the trash moves to the same hour in
  the next round; datasets deleted before v0.4.1 lost their hour and refresh one interval after they come back._

## Dipilih atas Permintaan Pemilik, 22 Desember 2026 / Chosen at the Owner's Request, 22 December 2026

**Disetujui Pemilik pada 28 Desember 2026.** _Approved by the owner on 28 December 2026._

Pemilik meminta sesi ini memutuskan sendiri tanpa bertanya, lalu melaporkan alasannya.
_The owner asked this session to decide without asking, then report the reasons._

- Nomor rilisnya v0.2.0, bukan "v2.0". Angka pertama 0 berarti aplikasi belum dinyatakan versi resmi 1.0.0, angka kedua
  naik karena ada fitur baru, dan angka ketiga untuk perbaikan kecil. "v2.0" akan menandakan perubahan besar yang
  memerlukan langkah pasang baru.
  _The release is v0.2.0, not "v2.0": major 0 means before the first official 1.0.0, the minor number counts feature
  releases, the patch number small fixes; "v2.0" would announce a break that needs new install steps._
- Angka batang di grafik batang dan garis selalu ditulis di atas garis, juga dengan sakelar lama Tulis Angkanya di
  Grafik. Maknanya tidak berubah; garis hanya tidak lagi menutupi angkanya.
  _Bar figures in bar-and-line charts always sit above the line, the old switch included; the meaning is unchanged, the
  line just no longer covers them._
- Angka yang diperpendek supaya muat tidak boleh menjadi 0 bila nilainya bukan 0. Bila tidak muat, angkanya tidak ditulis
  dan tetap ada di tabel serta keterangan kursor. Sumbu angka dimulai dari 0 tanpa satuan.
  _A shortened figure never turns into a zero that is not one; when it does not fit it is left out and stays in the table
  and tooltip. Number axes start at a plain 0._
- Pengaturan memori MariaDB untuk baris rinci pencari kerja (256 MB untuk tabel sementara) ditulis sebagai langkah pilihan
  di panduan pasang, bukan wajib. Aplikasi berjalan tanpanya, hanya lebih lambat, sedangkan sisa memori server bersama
  perlu dilihat dulu.
  _The MariaDB memory setting for job-seeker detail rows is an optional install step: the app works without it, only
  slower, and the shared server's free memory must be checked first._
- Data yang menyamarkan kelompok kecil tidak punya daftar Lihat Semua. Tiga celah yang ditemukan peninjau ditutup,
  tetapi uji acak pada 1.490 tabel karangan menunjukkan bahwa menyandingkan grafik dengan daftarnya kadang masih membuka
  satu kelompok kecil. Aturan perlindungan tidak boleh dilonggarkan tanpa Pemilik, jadi daftarnya ditiadakan di data itu.
  Data pencari kerja yang Angka Tepat-nya dinyalakan tetap punya daftar. Celah lama yang tidak memerlukan daftar dicatat
  di `HANDOFF.md` untuk diputuskan Pemilik.
  _Data that hides small groups has no See All list: the three reported gaps are closed, but a random test on 1,490 made-up
  tables showed that a chart beside its list can still reveal a small group now and then, and the protection may not be
  loosened without the owner. Job-seeker data with exact figures keeps its list; older gaps that need no list wait in
  HANDOFF.md for the owner._
- Gambar header dashboard Tableau tidak dipakai ulang. Ukurannya hanya 985 x 120 piksel sehingga buram di layar 1536
  piksel ke atas, dan judul serta "Februari 2026" tertanam di gambarnya sehingga tidak bisa diterjemahkan atau
  diperbarui. Penggantinya banner berwarna yang mengikuti palet dashboard, dengan logo resmi Kemnaker (berkas vektor)
  dan Pasker ID (gambar PNG tajam tanpa kehilangan mutu) di atas pelat putih. Pemilik tetap bisa mengunggah foto sendiri
  sebagai banner.
  _The Tableau header pictures are not reused: at 985 x 120 pixels they blur on wide screens, and their title and month
  are baked in. Instead the banner takes the dashboard's colours and shows the official logos on a white plate: the
  Kemnaker emblem as a vector file, the Pasker ID wordmark as a sharp lossless PNG; the owner can still upload a photo._
- Delapan belas grafik kecil di halaman Informasi Pasar Kerja dibuatkan padanannya di berkas dashboard, masing-masing
  satu item yang bisa ditayangkan dan disematkan. Kode situs itu bukan bagian repo ini, jadi penggantian iframe-nya
  dijelaskan langkah demi langkah di panduan Pemilik.
  _The eighteen small charts on the labour market page get counterparts in the dashboard files, one embeddable item each;
  that site's code is not in this repo, so the swap is explained step by step in the owner's guide._
- Pemilik meminta dashboard yang lebih berwarna dan memakai logo yang sesuai. Spanduk kini mengikuti susunan warna
  dashboard (Biru Pasker tetap seperti sebelumnya), ada susunan Ungu yang dekat dengan dashboard Tableau lowongan, dan
  kartu bisa Berwarna Lembut atau diberi warna sendiri. Logo Kemnaker dan Pasker ID tampil di atas pelat putih, karena
  warna dan bentuk logo resmi tidak boleh diubah, termasuk di tema gelap. Warna kartunya dibuat lembut supaya semua
  tulisan tetap paling sedikit 4,5:1; uji otomatis memeriksanya untuk setiap warna, terang dan gelap. Logo dan warna
  kartu mati sebagai bawaan; yang langsung terlihat berubah hanya spanduk dashboard bersusunan warna selain Biru Pasker.
  _The owner asked for more colour and the right logos: banners follow the dashboard's colour set (Pasker blue as
  before), a Purple set close to the Tableau vacancy dashboard, and cards in a soft colour or one of their own. The
  Kemnaker and Pasker ID logos stand on a white plate because official logos may not be recoloured or reshaped, dark
  theme included. Tints stay soft so every text keeps 4.5:1, which a test checks for every colour, light and dark. Logos
  and card colours are off by default; the only change seen at once is the banner of dashboards with a colour set other
  than Pasker blue._
- Dashboard kecil untuk halaman Informasi Pasar Kerja dibuat setinggi sekitar 610 sampai 630 piksel, bukan 427 piksel
  seperti grafik Tableau. Sepuluh batang, judul, sumber, dan tombol tidak muat di 427 piksel tanpa digeser di dalam
  kotaknya, dan batang yang diperkecil sulit dibaca. Kotak di situs itu ikut memanjang karena kodenya memakai Tinggi
  Embed Mengikuti Isi. Dashboard kecil tidak memakai spanduk dan logo, karena halaman tempatnya dipasang sudah membawa
  identitasnya sendiri.
  _The small dashboards for the labour market page are about 610 to 630 pixels high, not Tableau's 427: ten bars, a
  title, the source and buttons do not fit 427 pixels without scrolling inside the box, and shrunken bars are hard to
  read. The site's boxes grow with them through "Mengikuti Isi". They carry no banner or logos, as the host page
  already carries its own._
- Di HP, grafik dengan sepuluh kategori kini muat tanpa digeser: tiap kolom boleh selebar 21 piksel (sebelumnya 26) dan
  namanya dimiringkan 60 derajat. Daftar donat pindah ke bawah lingkaran bila nama di sampingnya akan terpotong. Alat
  dashboard yang lebih dari enam tombol menjadi dua baris, dan tab halaman pindah ke baris kedua.
  _On phones ten categories now fit without scrolling: 21 pixels per column (was 26), names at 60 degrees. A donut's
  list moves below the ring where names beside it would be cut; more than six tools take two rows; page tabs wrap._
- Spanduk Biru Pasker: cahaya hijau toska di pojok kanan atas dibiarkan seperti sebelumnya, karena tulisan tidak pernah
  sampai ke sana (diukur paling rendah 4,59:1 di HP 375 piksel dan 5,14:1 di 298 piksel). Bayangan di atas foto dibuat
  sama pekatnya dengan susunan warna lain (0,9, 0,8, 0,7), karena di HP deskripsinya melintasi sisi kanan yang tadinya
  hanya 0,4, sehingga tulisan putih turun ke sekitar 2,3:1 di atas foto yang terang.
  _Pasker blue banner: the teal glow in the top right corner stays, as no text reaches it (at worst 4.59:1 on a 375 pixel
  phone, 5.14:1 at 298). The shade over a photo now matches the other colour sets (0.9, 0.8, 0.7): on phones the
  description crossed its right end, which at 0.4 left white text at about 2.3:1 over a light photo._
- Warna Angka pada kartu angka bisa diubah dan dihapus di penyusun grafik, karena warna itu bisa datang dari berkas impor
  dan semua yang bisa dibuat harus bisa diubah.
  _A key figure's colour can be changed and removed in the chart builder, since imported files may bring one and
  whatever can be made must be changeable._
- Pembaruan pertama dari v0.1.1 ikut membuat kunci kata sandi koneksi. `./update.sh` di server masih menjalankan
  skrip versi 0.1.1, yang hanya memanggil langkah build dari kode baru, jadi kuncinya kini dibuat di langkah build itu
  bila belum ada. Tanpa ini, kunci baru muncul pada pembaruan berikutnya, dan sampai saat itu kata sandi koneksi yang
  diketik tidak bisa disimpan. Uji pemasangan di GitHub memeriksanya.
  _The first update from v0.1.1 makes the connection key too: the server's update.sh still runs the 0.1.1 script, which
  only calls the build step of the new code, so the build now makes a missing key. Otherwise the key would only come
  with the next update, and typed connection passwords could not be saved until then. The installation test checks
  it._
- Di HP dan tablet, tabel yang terpotong oleh kartunya mendapat tinggi untuk semua barisnya, asalkan kartunya paling
  banyak menjadi dua kali lebih tinggi; tabel yang lebih panjang tetap digulir di dalam kartunya. Di laptop ukuran
  pilihan penyunting tidak berubah. Grafik yang hanya kurang paling banyak 6 piksel digambar sedikit lebih rapat, bukan
  digulir. Kartu angka di HP tetap setinggi versi laptop: isinya utuh, dan memendekkannya akan mengubah tinggi 18 kotak
  embed yang sudah diukur.
  _On phones and tablets a table its card cuts off gets the height for all its rows, as long as the card at most
  doubles; longer tables keep scrolling inside the card. Laptops keep the editor's sizes. A chart at most 6 pixels short
  is drawn a little tighter instead of scrolling. Key figure cards keep their laptop height on phones: nothing is cut,
  and shortening them would change the measured height of the 18 embedded boxes._
- Ke-18 dashboard kecil ditayangkan lewat perintah `--tayangkan-kecil` di folder pemasangan, setelah Pemilik mencocokkan
  angkanya dan mengetik YA. Dengan tangan ada sekitar 140 pengaturan di 18 halaman, dan satu salah pilih langsung
  terlihat di halaman Pasker ID. Kode embed ke-18 kotak ditulis ke satu berkas, urut seperti di halaman itu. Empat
  dashboard besar tetap ditayangkan Pemilik sendiri setelah diperiksa.
  _The 18 small dashboards are published by the setup folder's --tayangkan-kecil command once the owner has checked
  the figures and typed YA: by hand that is about 140 settings on 18 pages, and one slip shows on the Pasker ID page.
  Their embed codes go into one file, in the page's order. The owner publishes the four big dashboards after checking
  them._
- Dua dashboard kecil diberi nama yang benar dalam kedua keadaannya: Tren Lowongan Kerja (sebelumnya "Tren Lowongan
  Kerja per Bulan") dan Tren Pencari Kerja Terdaftar (sebelumnya "Pencari Kerja Terdaftar per Tahun"). Grafiknya per
  tahun bila semua tahun dipilih dan per bulan bila satu tahun dipilih. Judul kotaknya di halaman Pasker ID disarankan
  ikut diganti oleh pengelola halaman itu.
  _Two small dashboards got names that hold either way: Tren Lowongan Kerja (was "... per Bulan") and Tren Pencari
  Kerja Terdaftar (was "... per Tahun"); their chart is yearly for all years and monthly for one. The Pasker ID page's
  own box headings are best renamed by its editors._
- Pilihan saat menata ulang keempat dashboard: Struktur Ketenagakerjaan memakai susunan warna Laut, dengan kartu merah
  muda untuk Penduduk Bekerja dan ungu muda untuk Pengangguran; dashboard kecil bertema Terang walaupun HP pengunjung
  bermode gelap, karena halaman Pasker ID berlatar terang; dashboard kecil tidak tampil di galeri, supaya galeri berisi
  empat dashboard besar; dan kotak Tren menampilkan semua tahun sebagai bawaan, supaya totalnya sama dengan kotak Total
  di sebelahnya.
  _Choices made restyling the four dashboards: Struktur Ketenagakerjaan uses the Sea colour set, with pink cards for
  the employed and lavender for the unemployed; small dashboards stay light even when a visitor's phone is dark, as the
  Pasker ID page is light; they stay out of the gallery, which keeps the four big dashboards; and the trend boxes start
  with all years, so their total matches the Total box beside them._
- Tiga celah penyamaran kelompok kecil ditutup tanpa melonggarkan aturannya:
  1. Total berjalan tidak pernah menampilkan angka yang salah. Dari kelompok tersembunyi pertama sampai sebelum titik
     terakhir, titiknya kosong. Titik terakhir menampilkan total sebenarnya hanya bila grafik menurut kolom lainnya
     juga menampilkannya. Harganya: pada grafik dengan banyak kelompok kecil, sekitar separuh titiknya kosong.
  2. Grafik dengan dua kolom atau lebih ikut menyembunyikan kelompok yang disembunyikan grafik per satu kolomnya, untuk
     jumlah orang maupun angka lain.
  3. Pada grafik dua kolom, kelompok yang sendirian di barisnya tidak dipilih sebagai penyamar tambahan, karena totalnya
     sudah terlihat di grafik satu kolom. Aturan ini tidak dipakai untuk tiga kolom, karena di sana justru membuka lebih
     banyak kelompok. Uji acak dengan data karangan: titik total berjalan yang salah turun dari 5.535 menjadi 0, dan
     tabel jarang yang masih bisa dibuka turun dari 38 menjadi 15 dari 1.500. Sisa celahnya, yaitu grafik tiga kolom dan
     Lainnya pada 10 teratas, dibiarkan menurut keputusan Pemilik 2 Januari 2027. Data pencari kerja di keempat
     dashboard memakai Angka Tepat, jadi tidak terpengaruh.
  _Three gaps in hiding small groups are closed without loosening the rule: a running total is never wrong (empty from
  the first hidden group, the true total at the end only where the chart by the other fields shows it too, at the price
  of about half the points in charts with many small groups); charts with two or more fields also hide what their
  one-field charts hide, for people and other figures; and on two-field charts a group alone in its line is not picked
  as extra cover, which on three fields would open more groups, so it is not used there. Random made-up tables: wrong
  running-total points 5,535 to 0, sparse tables still open 38 to 15 of 1,500. What is left, three-field charts and
  Lainnya in top-10 charts, stays as the owner decided on 2 January 2027. The four dashboards' job-seeker data uses
  exact figures and is not affected._

Keputusan di bawah ini diambil saat membangun versi 0.1.0, atas permintaan Pemilik untuk memilih sendiri lalu
melaporkannya. Yang masih menunggu jawaban Pemilik ada di `HANDOFF.md`.
_The decisions below were taken while building 0.1.0, because the owner asked for choices to be made and reported. What
still waits for an answer is in HANDOFF.md._

## Data dan Privasi / Data and Privacy

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Grafik dihitung dari salinan data di server, bukan dari database sumber setiap kali halaman dibuka. _Charts come from a snapshot, not the live database._ | Satu grafik langsung dari tabel jutaan baris butuh 4 sampai lebih dari 30 detik; satu halaman dari salinan 0,1 sampai 0,35 detik. _Seconds instead of half a minute._ |
| Data baru yang barisnya berkurang 10% atau lebih ditahan sampai disetujui. _A much smaller snapshot waits for approval._ | Data yang terkirim sebagian tidak sempat tampil ke publik. _Half a delivery never reaches the public._ |
| Kelompok kecil disamarkan, juga di pilihan saringan; kolom pribadi tidak pernah disimpan. _Small groups are masked, personal columns never stored._ | Angka kecil bisa menunjuk satu orang (UU PDP). _A small figure can point at one person._ |
| Kelompok kecil tidak disebut sama sekali, dan "terlalu sedikit" terlihat sama dengan "tidak ada". _Small groups are left out, names too; too few looks like none._ | Nama kelompoknya, atau jawaban yang berbeda, sudah memberi tahu bahwa orangnya ada. _A name or a different answer already tells that somebody is there._ |
| Di halaman publik jumlah orang dibulatkan ke kelipatan 5; pengguna yang masuk melihat angka tepat. Dataset yang angka tepatnya dinyalakan Admin tidak dibulatkan dan tidak menyembunyikan kelompok kecil (keputusan Pemilik 22 Desember 2026). _Visitors see people in fives, signed-in people see exact figures; a dataset an administrator switched to exact figures is neither rounded nor masked (owner, 22 December 2026)._ | Selisih dua saringan tidak menunjuk satu orang. Ini memperkecil risiko, bukan jaminan terhadap banyak pertanyaan gabungan; karena itu ada batas beban per alamat. _The difference between two filters no longer points at one person; it lowers the risk and is no proof against many combined questions, hence the limit per address._ |
| Nilai terkecil dan terbesar tidak tersedia untuk data orang. _No smallest or largest value for data about people._ | Keduanya selalu milik satu orang. _Each of them is one person._ |
| Baris rinci hanya dengan izin, keperluan tertulis, dan masa berlaku; di halaman publik hanya tabel dashboard yang dinyalakan untuk publik (keputusan Pemilik 22 Desember 2026). Setiap halaman data orang tercatat. _Detail rows need permission and a purpose; in public only a dashboard table switched on for it (owner, 22 December 2026); every page about people is logged._ | Pimpinan tetap bisa melihatnya, dan selalu jelas siapa membuka apa. _Leaders can look; access is recorded._ |
| Tabel publik hanya untuk data yang baris rincinya sudah terbuka bagi anggota ruang kerja, paling dalam 1.000 halaman, tanpa pencarian di kolom yang tidak tampil. _A public table needs rows already open to members, goes 1,000 pages deep at most, and searches only shown columns._ | Publik tidak boleh melihat lebih dari anggota ruang kerja, dan seluruh data tidak bisa disalin halaman demi halaman. _The public never sees more than members, and the whole data cannot be copied page by page._ |
| Baris rinci yang dibaca langsung dari tabel sumber memakai perapian yang sama dengan salinan data, juga untuk pencarian; urutannya mengikuti kunci tabel dan tidak bisa diurutkan ulang. _Rows read from a source table get the same clean-up as the copy, searches too; they keep the table's key order._ | Tabel di bawah grafik harus menyebut nama yang sama dengan grafiknya, dan mengurutkan jutaan baris tiap halaman terlalu berat. _The table must name things as the chart does; sorting millions of rows per page is too heavy._ |
| Data orang di Tingkat 1 tampil sebagai kelompok berisi paling sedikit 10 orang; baris yang tampak sama setelah disamarkan digabung dan jumlahnya dijumlahkan. _Level 1 sees groups of at least ten; rows that look alike once masked are merged and added up._ | Tanpa digabung, jumlah setiap kelompok kecil tetap terbaca. _Unmerged, the count of every small group could still be read._ |
| Berkas unduhan tidak memuat NIK dan nama kecuali "Sertakan NIK dan Nama Asli" dicentang Admin. _Files leave out NIK and names unless an admin ticks it._ | Berkas mudah berpindah tangan, jadi bawaannya yang paling aman. _Files travel; the default is the safest._ |
| Hanya data berstatus TERBUKA yang boleh tayang; data baru selalu mulai TERBATAS. _Only open datasets may be public._ | Lupa mengatur tidak berakibat bocor. _Forgetting a setting leaks nothing._ |
| Sumber baru berupa MariaDB, CSV, dan Excel. _MariaDB, CSV and Excel first._ | Itu yang dipakai sekarang; lainnya menyusul bila ada kebutuhannya. _That is what is in use today._ |
| Baris jumlah di berkas Excel dan CSV dibuang hanya bila terbukti sama dengan penjumlahan baris di atasnya; yang meragukan tetap disimpan dan ditunjukkan. _Totals in a file are left out only when they add up; doubtful ones stay and are pointed out._ | Jumlah yang ikut tersimpan menggandakan semua angka, sedangkan data yang hilang diam-diam lebih sulit ketahuan. _A stored total doubles every figure, and data that vanishes silently is harder to notice._ |
| Nama dan nomor narahubung dihitung sebagai data pribadi. _Contact persons count as personal data._ | Tetap menunjuk satu orang walaupun tertulis di lowongan. _They still point at one person._ |
| Isi kolom yang ditulis dengan huruf besar semua dirapikan, dengan nama provinsi resmi. _Values in capitals are tidied with the official province names._ | Nama wilayah dari beberapa sumber harus satu bentuk di grafik dan saringan. _One spelling on charts and filters, whatever the source writes._ |
| Yang dihapus disimpan 30 hari, berkasnya 7 hari lagi; catatan masuk 90 hari. _Trash for 30 days, files for 7 more, sign-in attempts for 90._ | Cukup untuk membatalkan kekeliruan tanpa menumpuk data. _Long enough to undo a mistake._ |

## Penayangan / Publishing

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Penyunting mengajukan satu versi; Admin menyetujui, menolak dengan catatan, atau mematikan kapan saja. _Editors request, admins decide._ | Sesuai keputusan Pemilik, dan perubahan berikutnya tidak tampil sebelum disetujui lagi. _Later changes wait for a new approval._ |
| Setiap Simpan membuat versi utuh, termasuk nama kolom, format angka, dan rumus yang dipakai. _Every save is a complete version, with its labels, formats and formulas._ | Versi lama bisa dikembalikan, dan mengubah data tidak diam-diam mengubah halaman publik. _Old versions can return; changing a dataset never changes a public page silently._ |
| Data yang ditutup ikut menutup seluruh halaman publik yang memakainya. _Closing a dataset closes every public page that uses it._ | Menutup harus berarti tertutup, dan halaman yang separuh kosong membingungkan. _Closed must mean closed; half a page only confuses._ |
| Admin bisa bekerja di semua ruang kerja, tetapi hanya Admin Utama yang mengangkat dan mencabut Admin. _Admins work everywhere; only the main admin appoints admins._ | Satu Admin tidak bisa mengeluarkan Admin lain. _No admin can push out another._ |
| Penggunaan dihitung per hari dan per situs, tanpa data pengunjung. _Usage per day and site, nothing about visitors._ | Cukup untuk menilai manfaat dan tidak mengumpulkan data pribadi. _Enough to judge use without personal data._ |

## Iframe

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Susunan mengikuti lebar wadah (12, 8, atau 4 kolom) dan tingginya dikirim ke halaman pemasang lewat `embed.js`. _Layout follows the container; the frame reports its height._ | Tidak ada ruang kosong atau gulungan ganda di situs mana pun. _No blank space and no double scrollbars._ |
| Setiap tautan punya daftar situs yang boleh memasangnya. _Each link lists the sites that may embed it._ | Dashboard tidak bisa dipasang di situs yang tidak dikenal. _Unknown sites cannot show it._ |
| Bahasa dan tema bisa ditetapkan lewat `?bahasa=` dan `?tema=`. _Language and theme can be set in the address._ | Iframe menyatu dengan halaman pemasangnya. _The frame matches the page around it._ |

## Penyusun / Editors

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Grafik dibuat dengan memilih dari panel, bukan menyeret kolom. _Choosing from a panel instead of dragging fields._ | Lebih mudah dipelajari, dan bisa dipakai dengan papan ketik maupun layar sentuh. _Easier to learn; works with keyboard and touch._ |
| Susunan tablet dan HP mengikuti susunan laptop. _Tablet and phone layouts follow the laptop layout._ | Penyunting cukup menyusun satu kali. _One layout to maintain._ |
| Peta menggambar batas 38 provinsi; kotak sama besar tetap bisa dipilih (keputusan Pemilik 22 Desember 2026, menggantikan peta kotak saja). _A map of the 38 provinces' borders; equal squares stay a choice (owner, 22 December 2026, replacing the tile map alone)._ | Pemilik ingin peta sungguhan, sedangkan kotak sama besar tetap berguna agar DKI Jakarta terbaca semudah Papua. _The owner wants a real map; squares keep small provinces readable._ |
| Delapan warna bawaan dengan urutan tetap, sisanya "Lainnya"; warna mengikuti nama, bukan urutan. Penyunting boleh memilih warna lain, juga kode warna sendiri. _Eight default colours in a fixed order; colour follows the name; editors may choose other colours, their own codes too._ | Bawaannya tetap terbaca oleh orang buta warna dan tidak berpindah saat disaring, sedangkan warna resmi sebuah program tetap bisa dipakai. _The defaults stay readable with colour blindness and never jump; a programme's own colours remain possible._ |
| Grafik, dashboard, dan cerita data dibawa ke ruang kerja lain lewat berkas JSON (**Unduh Berkas** dan **Impor dari Berkas**). Datanya dicocokkan menurut nama atau tabel sumber, dan semuanya masuk sebagai draf. _Charts, dashboards and stories move between workspaces as a JSON file, matched to data by name or source table, always as drafts._ | Ruang kerja lain tidak perlu menyusun ulang, dan penayangan tetap lewat persetujuan. _No rebuilding elsewhere; publishing still needs approval._ |
| Tabel baris rinci tanpa judul sendiri disebut "Baris Rinci" di halaman publik. _A detail-row table without its own title is called "Baris Rinci" in public._ | Halaman publik hanya mengenal data lewat label sumbernya, jadi nama data internal tidak pernah tampil. _Public pages know a dataset only by its source label._ |
| Tabel baris rinci tidak tampil sama sekali bagi yang tidak punya izin, dan isi di bawahnya merapat. _A detail-row table is simply not there for those without permission; what follows closes up._ | Pesan "tidak ada izin" di tengah dashboard membingungkan pimpinan yang membacanya. _A "no permission" message in the middle of a dashboard only confuses its reader._ |
| PNG, PDF, Excel, dan CSV dibuat di browser, selalu dengan warna terang. _Files are made in the browser, always in light colours._ | Server tidak terbebani, isinya sama dengan yang dilihat, dan hasil cetaknya terbaca. _No load on the server; files match the screen and print well._ |
| Kartu angka membesar mengikuti isinya, dan susunan mengikuti ukuran teks, bukan hanya lebar layar. _Key figure cards grow with their text; the layout follows the text size too._ | Tulisan tidak menutupi angka di HP kecil atau saat teks dibesarkan. _Words never cover a figure on a small phone or with larger text._ |
| Angka di grafik batang dan garis tidak tampil bila tidak diminta penyunting. _Figures on bars and lines are off until an editor asks._ | Angka yang berdesakan sulit dibaca; nilainya selalu ada di keterangan kursor dan tabel. _Crowded figures are hard to read._ |

## Keamanan / Security

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Hitungan baru dari satu alamat dibatasi 20 detik kerja server per menit. _New questions from one address get 20 seconds of server time per minute._ | Satu orang tidak bisa memperlambat situs bagi yang lain. Jawaban yang sudah ada tidak dihitung, jadi pembaca biasa tidak terkena. _Nobody can slow the site down for others; known answers cost nothing._ |
| Ganti peran, email, atau status akun mengakhiri semua sesi dan tautan reset orangnya. _A new role, address or status ends every session and reset link._ | Hak lama tidak tertinggal di perangkat lain. _Old rights do not stay behind on another device._ |
| Permintaan pemulihan dengan kontak yang berbeda tidak digabung. _Recovery requests with different contact details stay apart._ | Orang lain tidak bisa menyisipkan nomornya ke permintaan yang asli. _Nobody can slip a number into someone else's request._ |
| Menulis SQL butuh izin di koneksinya, dan database aplikasi ini hanya meminjamkan tabel berawalan `sumber_` ke akun yang tidak melihat tabel lain. _Writing SQL needs the connection's permission; the application's own database only lends out sumber_ tables, to an account that sees nothing else._ | Penyunting tidak bisa melihat akun, log, atau isi ruang kerja lain lewat SQL. _Editors cannot reach accounts, logs or other workspaces through SQL._ |
| Alamat IP ditampilkan di daftar perangkat pada Profil Saya. _The list of signed-in devices shows the address._ | Pemilik akun bisa mengenali perangkat asing, dan pengelola server bisa memastikan alamat pengunjung terbaca. _People can spot a strange device, and the server team can see that addresses are read correctly._ |

## Teknologi / Technology

| Keputusan / Decision | Alasan / Reason |
|---|---|
| Susunan kode dan cara pasang sama dengan Testboard (React, Hono, MariaDB). _Same code and hosting as Testboard._ | Permintaan Pemilik, dan tim cukup mempelajari satu pola. _The owner's request; one pattern to learn._ |
| Grafik memakai Apache ECharts. _Charts use Apache ECharts._ | Gratis, lengkap, dan hanya diunduh saat ada grafik. _Free, complete, loaded only when needed._ |
| Halaman publik disajikan server aplikasi. _Public pages are served by the app server._ | Pratinjau tautan memuat judul yang benar dan daftar situs iframe berlaku per dashboard. _Correct link previews and per-dashboard embed rules._ |
| API di port 8790, hanya dari dalam server. _The API listens on loopback port 8790._ | Berdampingan dengan Testboard dan tidak bisa dijangkau langsung dari internet. _Runs beside Testboard, unreachable from outside._ |
| Pemasangan diuji di Linux kosong lewat GitHub setiap rilis, dengan data karangan. _Every release is installed on an empty Linux machine on GitHub, with made-up data._ | Kekeliruan skrip ketahuan sebelum sampai ke server, dan tanpa biaya karena repo-nya publik. _Faults show before they reach the server; free for a public repo._ |
| Header HSTS tidak dikirim aplikasi. _The application sends no HSTS header._ | Berlaku untuk seluruh domain yang dipakai bersama website lain, jadi diatur di domainnya. _It covers the whole shared domain._ |
| Dokumen rancangan awal serta folder `Data` dan `Arsip` (dulu `internal/` dan `references/`) tidak masuk repo. _The first blueprint and the Data and Arsip folders (internal/ and references/ before) stay out of the repo._ | Repo-nya publik, sedangkan isinya menyebut sistem internal. _The repo is public and they describe internal systems._ |
