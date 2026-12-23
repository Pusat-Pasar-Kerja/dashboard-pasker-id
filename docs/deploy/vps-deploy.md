# Memasang Dashboard Pasker ID di Server

_Installing Dashboard Pasker ID on the server_

Panduan ini untuk admin server. Semua perintah dijalankan di server lewat SSH dan boleh sebagai `root`. Polanya sama
dengan Testboard: satu skrip, `ops/dashboard.sh`, mengurus pemasangan, pembaruan, backup, dan pemeriksaan. Keduanya bisa
berada di server yang sama tanpa saling mengganggu, karena akun Linux, folder data, port, database, dan jadwalnya
berbeda.

_For the server administrator. Every command runs on the server over SSH, root is fine. One script, ops/dashboard.sh,
handles installing, updating, backups and checks, the same way Testboard does. Both can share a server: each has its own
Linux user, data folder, port, database and schedule._

Ganti dua tulisan berikut di setiap perintah:

| Tulisan | Artinya |
|---|---|
| `FOLDER-WEB` | Folder publik website di server, tempat folder `testboard` berada |
| `DOMAIN` | Domain website, tanpa `https://` |

## 1. Letak Setiap Bagian

| Bagian | Letak di server | Bisa dibuka dari internet? |
|---|---|---|
| Kode | `FOLDER-WEB/dashboard` | Tidak, ditutup `.htaccess` |
| Website hasil build | `FOLDER-WEB/dashboard/apps/web/dist` | Ya, di `https://DOMAIN/dashboard/` |
| API | `127.0.0.1:8790` | Hanya lewat Apache |
| Pengaturan rahasia | `/home/dashboard/dashboard-data/config/api.env` | Tidak |
| Salinan data, gambar, dan unggahan | `/home/dashboard/dashboard-data/storage` | Tidak, hanya lewat API sesuai izinnya |
| Backup, log, dan Node.js | `/home/dashboard/dashboard-data/` | Tidak |

Aplikasi berjalan atas nama akun Linux `dashboard`, bukan `root`. Akun itu tidak punya kata sandi dan tidak bisa dipakai
login dari luar. Anda tetap bekerja sebagai `root`; skripnya yang berpindah akun sendiri.

_Code sits in the public folder but is closed by .htaccess; secrets, data, backups and logs live outside it. The
application runs as the locked Linux user "dashboard", and the script switches to it by itself._

## 2. Yang Disiapkan

- Apache (LAMPP) dan MariaDB 10.4, sama seperti untuk Testboard. Modul `rewrite`, `proxy`, `proxy_http`, dan `headers`
  aktif, dan `AllowOverride All` berlaku di folder web.
- Database `dashboard` berisi 33 tabel. Cara memasangnya ada di [rancangan database](../rancangan-database.md), bagian 2.
- Memori kosong sekitar 1,5 GB saat memasang, dan ruang disk kosong paling sedikit 3 GB.
- Program `git`, `curl`, `tar`, `gzip`, `sha256sum`, dan `crontab`.
- Sambungan dari server ke `github.com`, `registry.npmjs.org`, dan `nodejs.org`.
- Akun admin MySQL untuk migrasi dan pemulihan. Kata sandinya diketik saat diminta dan tidak disimpan.

Panduan ini berlaku bila aplikasi dan database `dashboard` berada di server yang sama. Bila terpisah, hubungi pengembang
sebelum mulai. Sambungannya harus lewat jalur tertutup, misalnya jaringan internal atau SSH tunnel, bukan dengan membuka
port 3306 ke internet.

_Same Apache and MariaDB as Testboard, the dashboard database with its 33 tables, about 1.5 GB of free memory while
building, 3 GB of disk, a few standard programs, outgoing access to GitHub, npm and nodejs.org, and a MySQL admin account
that is typed when asked and never stored. The guide assumes that the application and its database share one server; ask
the developer first when they do not, and never open port 3306 to the internet._

## 3. Pemasangan Pertama

### Langkah 1: Buat Akun Database untuk Aplikasi

Jalankan `database/03_akun_contoh.sql` dengan akun admin MySQL. Ikuti petunjuk di dalamnya, lalu jalankan lagi
`database/02_periksa.sql`. Baris akun `dashboard_app` harus bertanda `OK`.

_Create the limited application account with database/03_akun_contoh.sql, then run 02_periksa.sql again._

### Langkah 2: Ambil Kodenya

```bash
cd FOLDER-WEB
git clone https://github.com/Pusat-Pasar-Kerja/dashboard-pasker-id.git dashboard
cd dashboard
```

Semua perintah berikutnya dijalankan dari folder `dashboard` ini.

_Clone the repository into the folder named dashboard; every later command runs from there._

### Langkah 3: Periksa Server

```bash
bash ops/dashboard.sh check
```

Perintah ini hanya membaca. Baris `GAGAL` harus dibereskan dulu. Baris `PERLU` menyebut apa yang kurang, dan sebagian
diselesaikan sendiri oleh langkah berikutnya. Hasilnya tidak memuat kata sandi, jadi boleh dikirim ke pengembang.

_A read-only report. Fix every GAGAL line first; PERLU lines say what is missing. It holds no passwords._

### Langkah 4: Siapkan Folder Data

```bash
bash ops/dashboard.sh setup
```

Saat ditanya alamat publik, isi `https://DOMAIN/dashboard/`. Yang dikerjakan:

1. Membuat akun Linux `dashboard` dan menyerahkan folder kodenya kepada akun itu.
2. Membuat folder data di `/home/dashboard/dashboard-data`.
3. Mengunduh Node.js 24 dari nodejs.org bila belum ada, dan mencocokkan checksum-nya. Program lain di server tidak
   berubah.
4. Membuat `api.env` dari `ops/env/api.env.example`.
5. Membuat kunci kata sandi koneksi (`CONNECTION_PASSWORD_KEY`) di `api.env`. Isinya tidak pernah ditampilkan. Salin
   kuncinya ke pengelola kata sandi tim, karena backup tidak memuat `api.env`.
6. Memasang jadwal: API menyala saat server menyala, diperiksa setiap 5 menit, dan backup setiap pukul 02.45.

_Enter the public address when asked. Setup creates the Linux user, the data folder, its own Node.js when needed, the
settings file with the key for connection passwords (copy it to the team's password manager, as backups leave api.env
out) and the cron jobs._

### Langkah 5: Isi Akun Databasenya

```bash
nano /home/dashboard/dashboard-data/config/api.env
```

Ganti `__DB_USER__` dengan `dashboard_app` dan `__DB_PASSWORD__` dengan kata sandinya. Biarkan tanda petik tunggalnya.
Simpan dengan `Ctrl+O` lalu `Enter`, dan keluar dengan `Ctrl+X`.

_Fill in the database account; keep the single quotes around the values._

### Langkah 6: Pasang

```bash
bash ops/dashboard.sh deploy
```

Butuh beberapa menit. Urutannya: backup, mengambil versi terbaru, memasang paket, build, migrasi database, menyalakan
API, lalu menguji alamatnya. Bila ada migrasi, daftarnya ditampilkan dulu dan baru dijalankan setelah Anda mengetik `YA`.
Bila versi barunya tidak sehat, skrip kembali ke versi sebelumnya.

Di bagian uji alamat, peringatan bahwa alamat publik tidak terjangkau dari server itu biasa bila ada firewall di depan
website. Pengujiannya dilanjutkan langsung ke Apache. Bila ada baris `TERBUKA`, jangan bagikan alamatnya sebelum
dibetulkan.

_Takes a few minutes: backup, new code, packages, build, migrations after you type YA, restart, address checks. An
unhealthy version is rolled back. Never share the address while a line says TERBUKA._

### Langkah 7: Buat Akun Admin Pertama

```bash
bash ops/dashboard.sh create-admin --email NAMA@INSTANSI.go.id --name "Nama Anda"
bash ops/dashboard.sh protect-admin --email NAMA@INSTANSI.go.id
```

Kata sandi sementaranya tampil satu kali. Perintah kedua membuat akun itu menjadi Admin Utama tetap: akunnya tidak bisa
dicabut atau dimatikan dari website, hanya lewat perintah di server.

_Creates the first administrator with a temporary password shown once, and makes the account permanent, so nobody can
remove it from the website._

### Langkah 8: Pastikan Alamat Pengunjung Terbaca

Batas percobaan masuk dan batas beban dihitung untuk setiap alamat IP pengunjung. Bila yang terbaca justru alamat
firewall, semua orang dihitung sebagai satu pengunjung, dan satu orang yang salah kata sandi bisa menahan semuanya.

1. Masuk ke website dari dua jaringan, misalnya dari kantor dan dari HP dengan data seluler.
2. Buka **Profil Saya**, lalu lihat **Perangkat yang Sedang Masuk**. Kedua alamat IP-nya harus berbeda.
3. Bila sama, ganti `PROXY_HOPS=1` menjadi `PROXY_HOPS=2` di `api.env`, lalu jalankan `bash ops/dashboard.sh restart`.
   Keluar dan masuk lagi dari keduanya, lalu periksa ulang.
4. Bila masih sama, kembalikan ke `1` dan minta tim jaringan meneruskan alamat pengunjung lewat header
   `X-Forwarded-For`.

Jangan memakai angka yang lebih besar dari yang dibutuhkan, karena pengunjung jadi bisa mengarang alamatnya.

_Limits count per visitor address. Sign in from two networks and compare the addresses under Profil Saya. When they are
the same, set PROXY_HOPS=2 and restart; when that does not help, set it back to 1 and ask the network team to pass
X-Forwarded-For on. A number that is too large lets visitors invent their address._

### Langkah 9: Pasang Perintah Pembaruan

```bash
cp ops/update.sh.example update.sh && chmod +x update.sh
```

Sesudah ini pembaruan cukup dengan `./update.sh`.

_From now on, ./update.sh is all an update needs._

### Langkah 10: Uji Backup

```bash
bash ops/dashboard.sh backup uji
bash ops/dashboard.sh restore /home/dashboard/dashboard-data/backups/NAMA-FOLDER-BACKUP
```

Uji ini memulihkan backup ke database sementara `dashboard_restore_check`, mencocokkan jumlah tabel, baris, dan berkasnya,
lalu menghapusnya lagi. Data yang dipakai tidak disentuh. Dua tabel dari tim data dan semua view sengaja tidak ikut di
dalam backup (bagian 8). Keduanya disebut di baris "Tidak disalin" pada hasil backup, dan uji ini tidak mencocokkannya.

_Restores a backup into a scratch database, compares tables, rows and files, and removes it again. Live data is not
touched. The two tables from the data team and every view are left out of every backup on purpose (section 8): the
backup names them on its "Tidak disalin" lines, and the test does not compare them._

## 4. Daftar Periksa sebelum Dibagikan

- [ ] `bash ops/dashboard.sh smoke` selesai dengan "Semua uji alamat LULUS".
- [ ] `https://DOMAIN/dashboard/` terbuka dari HP dengan data seluler.
- [ ] Testboard tetap terbuka seperti biasa.
- [ ] Admin Utama sudah masuk dan mengganti kata sandi sementaranya di Profil Saya.
- [ ] Di Pengaturan Situs, Kontak Bantuan dan Situs yang Boleh Memasang Iframe sudah diisi.
- [ ] Dua jaringan yang berbeda menampilkan alamat IP yang berbeda di Profil Saya (Langkah 8).
- [ ] Uji backup di Langkah 10 berhasil, dan satu salinannya sudah disimpan di tempat lain.
- [ ] Alamat `http://DOMAIN/dashboard/` berpindah sendiri ke `https://`. Pengalihan ini dan header HSTS diatur di domain
      atau firewall-nya, karena berlaku untuk semua website di domain itu. Aplikasi ini tidak mengirim header HSTS.

_Before sharing: address checks pass, the site opens on mobile data, Testboard still works, the administrator changed the
temporary password, site settings are filled in, visitors are told apart by address, a tested backup is stored elsewhere,
and http moves on to https, which the domain or its firewall arranges together with HSTS._

## 5. Menyambungkan Database Sumber

Kata sandi database sumber diketik di website, di formulir Tambah Koneksi. Server menyimpannya terenkripsi dan tidak
pernah menampilkannya lagi. Kuncinya, `CONNECTION_PASSWORD_KEY`, hanya ada di `api.env`.

1. Tim database membuat akun baca dengan `database/04_sumber_akun_contoh.sql`. Akun itu hanya boleh membaca tabel atau
   view yang tidak memuat kolom pribadi. Inilah pengaman yang sebenarnya; pemeriksaan di aplikasi hanya pengaman kedua.

   Sumbernya boleh database `dashboard` sendiri, jadi cukup satu database. Nama tabel atau view-nya diawali `sumber_`, dan
   akun bacanya tidak bisa melihat tabel lain di sana. Bila berupa view, pemiliknya hanya boleh membaca tabel asalnya
   supaya data aslinya tidak bisa diubah lewat view. View tidak ikut di dalam backup (bagian 8), jadi `dashboard_app`
   tidak butuh hak tambahan.
2. Di website, buka Koneksi Data, tekan Tambah Koneksi, lalu isi Server, Port, Database, Nama Pengguna, dan Kata Sandi
   akun baca itu. Tekan Simpan dan Uji.

Kunci `CONNECTION_PASSWORD_KEY` dibuat sendiri oleh `ops/dashboard.sh` saat pemasangan dan pembaruan bila belum ada.
Jangan mengganti atau menghapusnya, karena semua kata sandi yang tersimpan harus diketik ulang. Kunci ini tidak ikut di
dalam backup, jadi simpan salinannya di pengelola kata sandi tim.

Sejak v0.4.0 kunci yang sama juga mengunci verifikasi dua langkah. Bila kuncinya hilang atau berganti, akun yang sudah
memasang verifikasi tidak bisa masuk sampai verifikasinya di-reset di server:

```bash
bash ops/dashboard.sh create-admin --email <email> --reset-two-factor
```

Perintah itu hanya mematikan verifikasi akun tersebut. Orangnya lalu memasangnya lagi dari **Profil Saya**.

Koneksi lama yang memakai baris `SOURCE_...` di `api.env` tetap berjalan tanpa diubah. Begitu kata sandinya diketik di
website, yang diketik itulah yang dipakai. Baris `SOURCE_...` itu boleh dihapus setelah koneksinya berhasil diuji.

_The reading account only sees tables or views without personal columns; that is the real lock, the application's own
check is the second one. The source may be the dashboard database itself: its tables or views start with sumber_, and the
reading account sees nothing else there. The owner of such a view may only read the original table; views stay out of
backups (section 8), so dashboard_app needs no extra privilege. The password of the reading account is typed in the Add
Connection form and stored encrypted
with CONNECTION_PASSWORD_KEY, which lives only in api.env, is created by ops/dashboard.sh when missing, must never change,
and is not in any backup: keep a copy in the team's password manager. Since v0.4.0 the same key also seals two-step
verification; if it is lost or changed, accounts that use it cannot sign in until the command above resets them.
Connections that name a SOURCE_ setting in api.env keep working; once a password is typed on the website, it is used
instead._

## 6. Perintah Sehari-hari

| Keperluan | Perintah |
|---|---|
| Memperbarui ke versi terbaru | `./update.sh` |
| Memperbarui ke versi tertentu | `./update.sh v1.0.0` |
| Kembali ke versi sebelumnya | `bash ops/dashboard.sh rollback` |
| Melihat keadaan aplikasi dan backup terakhir | `bash ops/dashboard.sh status` |
| Menyalakan, mematikan, menyalakan ulang | `bash ops/dashboard.sh start`, `stop`, atau `restart` |
| Melihat catatan API | `bash ops/dashboard.sh logs 200` |
| Backup sekarang | `bash ops/dashboard.sh backup` |
| Menguji alamat | `bash ops/dashboard.sh smoke` |
| Melihat apa yang akan dibersihkan | `bash ops/dashboard.sh maintenance --dry-run` |
| Membuat kata sandi baru untuk Admin Utama | `bash ops/dashboard.sh create-admin --email NAMA@INSTANSI.go.id --reset-password` |

Pengguna lain yang lupa kata sandi atau email memakai tautan di halaman masuk. Permintaannya muncul di menu Pemulihan
Akun.

_Daily commands. Other users who forget their password ask through the sign-in page; requests appear under Pemulihan
Akun._

## 7. Memperbarui dan Kembali ke Versi Lama

`./update.sh` menjalankan urutan yang sama dengan Langkah 6. Selama build, versi lama tetap melayani pengunjung. Halaman
yang sedang terbuka, misalnya di iframe, tetap berfungsi sampai dua minggu sesudah pembaruan.

`rollback` hanya mengembalikan kode. Isi database tidak ikut kembali. Bila versi lama tidak cocok dengan tabel yang baru,
pulihkan backup berakhiran `pre-deploy` dengan cara di bagian 8.

_Visitors keep using the old version while the new one is built, and pages that are already open keep working for two
weeks. A rollback changes the code only; restore the pre-deploy backup when the database has to go back too._

## 8. Backup dan Pemulihan

- Backup berjalan setiap pukul 02.45 waktu server dan sebelum setiap pembaruan. Isinya database, salinan data, gambar,
  dan unggahan.
- Dua tabel dari tim data tidak ikut di dalam backup: `sumber_kebutuhan_tenaga_kerja` (lowongan) dan
  `sumber_persediaan_tenaga_kerja` (pencari kerja). Keduanya besar dan memuat NIK serta nama. Bila database hilang,
  muat ulang keduanya dari berkas tim data.
- Daftar tabel yang tidak ikut di dalam backup bisa diubah lewat baris `BACKUP_SKIP_TABLES=` di
  `/home/dashboard/dashboard-data/deploy.conf`. Tulis nama tabelnya sesudah tanda `=`, dipisah spasi. Bila baris itu
  tidak ada atau isinya kosong, yang tidak ikut adalah kedua tabel di atas.
- View di database `dashboard` juga tidak ikut di dalam backup, karena rumusnya ada di skrip pembuatnya. Bila database
  hilang, jalankan lagi skrip itu sesudah tabel tim data dimuat ulang. Karena itu view baru tidak butuh hak `SHOW VIEW`,
  dan view yang rusak tidak menghentikan backup maupun pembaruan.
- Backup disimpan 30 hari. Tiga yang terbaru tidak pernah dihapus. Jumlah harinya bisa diubah di
  `/home/dashboard/dashboard-data/deploy.conf`.
- Backup dibatalkan bila sesudahnya disk tersisa kurang dari 1 GB, supaya server tidak penuh. `status` memberi tahu bila
  backup terakhir sudah lebih dari dua hari.
- Backup berada di disk yang sama dengan aplikasinya. Salin yang terbaru ke tempat lain secara berkala, misalnya lewat
  WinSCP. Isinya memuat data akun, jadi simpan di tempat yang tertutup.
- `api.env` tidak ikut di dalam backup, begitu juga kunci kata sandi koneksi (`CONNECTION_PASSWORD_KEY`) di dalamnya.
  Database di dalam backup hanya memuat kata sandi koneksi yang terenkripsi, jadi tanpa kunci itu isinya tidak bisa
  dibuka. Simpan isi `api.env`, termasuk kuncinya, di pengelola kata sandi tim. Bila backup dipulihkan di server lain,
  pasang kunci yang sama di `api.env` server itu, atau ketik ulang kata sandi setiap koneksi.

Memulihkan ke database yang dipakai:

```bash
bash ops/dashboard.sh restore /home/dashboard/dashboard-data/backups/NAMA-FOLDER-BACKUP --production
```

Seluruh isi database dan berkas data diganti dengan isi backup, kecuali kedua tabel dari tim data dan semua view:
semuanya dibiarkan seperti sekarang. Backup dari versi 0.2.1 atau sebelumnya masih memuat view, jadi memulihkannya ikut
mengembalikan rumus view yang lama. Skrip meminta Anda mengetik nama databasenya, membuat backup `before-restore` lebih
dulu, lalu menyalakan API lagi.

_Nightly at 02:45 server time and before every update, kept 30 days and never fewer than three. The two tables from the
data team, job vacancies and job seekers, are left out: they are large, hold ID numbers and names, and are reloaded from
the data team's files if the database is lost. BACKUP_SKIP_TABLES in deploy.conf lists the tables left out, separated
by spaces. Views are left out too: their scripts make them again, so a new view needs no SHOW VIEW and a broken one
stops neither a backup nor an update. A backup is refused when it would leave less than 1 GB free. Copy one elsewhere
regularly and keep it closed, because it holds account data. api.env is not included, and neither is the key of the
connection passwords, which the database holds only in encrypted form; on another server, use the same key or type the
passwords again. Restoring into the live database asks for its name, makes a backup first, and leaves the two tables
from the data team and every view as they are; backups from 0.2.1 or older still hold views and bring their old
definitions back._

## 9. Bila Ada Masalah

| Gejala | Yang dilakukan |
|---|---|
| `smoke` menyebut `TERBUKA` | `.htaccess` tidak dibaca. Pastikan `AllowOverride All` berlaku di folder web dan `mod_rewrite` aktif. |
| Halaman tampil, tetapi "API lewat Apache tidak menjawab" | Jalankan `status`. Bila API berjalan, aktifkan `mod_proxy` dan `mod_proxy_http`. |
| API tidak sehat setelah dinyalakan | Lihat `bash ops/dashboard.sh logs 50`. Biasanya akun database di `api.env` salah, atau databasenya mati. |
| "Port 8790 dipakai program lain" | Cari programnya dengan `ss -ltnp`. Port ini tertulis di `.htaccess`, jadi hubungi pengembang sebelum menggantinya. |
| "Paket gagal dipasang" | Server tidak bisa menjangkau `registry.npmjs.org`. Versi lama tetap berjalan; ulangi setelah sambungannya pulih. |
| "GLIBC ... not found" saat menjalankan Node.js | Sistem operasinya terlalu lama untuk Node.js 24. Kirim hasil `check` ke pengembang. |
| "Deploy lain sedang berjalan", padahal tidak ada | Hapus folder `deploy.lock` di `/home/dashboard/dashboard-data/run`. |
| `update.sh` berhenti dengan "SHOW VIEW command denied" (server versi 0.2.1 atau sebelumnya) | Backup versi itu masih menyalin view. Dengan akun root database, lihat daftar view lewat `SHOW FULL TABLES IN dashboard WHERE Table_type = 'VIEW';`, lalu untuk setiap view jalankan `GRANT SHOW VIEW ON dashboard.NAMA_VIEW TO 'dashboard_app'@'127.0.0.1';`, dengan akun persis seperti di pesan galatnya. Ulangi `update.sh`. Mulai versi 0.2.2 hak ini tidak dibutuhkan lagi. |
| `git` menolak dengan "dubious ownership" | `git` dijalankan langsung sebagai `root`. Pakai `./update.sh`, yang berpindah akun sendiri. |
| "Web Page Blocked!" saat menyimpan grafik atau SQL | Firewall di depan website menahan isinya. Minta tim jaringan mengecualikan `/dashboard/api/`. |
| Banyak orang tidak bisa masuk, atau melihat "Terlalu banyak permintaan", pada waktu yang sama | Alamat pengunjung tidak terbaca, jadi semuanya dihitung sebagai satu orang. Ulangi Langkah 8. |
| Iframe kosong di website lain | Tambahkan alamat website itu di Pengaturan Situs, bagian Situs yang Boleh Memasang Iframe. |
| Data tidak ikut diperbarui | Buka datanya dan baca Riwayat Pembaruan, lalu uji lagi koneksinya di Koneksi Data. |
| Website tidak bisa dibuka dari satu kantor saja | Firewall mungkin memblokir alamat IP kantor itu. Coba dengan data seluler, lalu hubungi tim jaringan. |

_What to do for the usual symptoms: .htaccess not read, proxy modules off, wrong database account, a busy port, no access
to npm, an operating system that is too old, a leftover lock, an older version whose backup lacks SHOW VIEW, git run as
root, a firewall that blocks request bodies or hides the visitors, iframes on websites that are not on the list, refresh
errors, and a blocked office network._

## 10. Yang Tidak Boleh Dilakukan

- Menaruh `api.env`, backup, atau data di dalam `FOLDER-WEB`.
- Membuka port 8790 di firewall. API hanya untuk Apache di server yang sama.
- Mengubah kode langsung di server. Pembaruan berikutnya akan berhenti; semua perubahan lewat GitHub.
- Mengirim kata sandi lewat chat, tiket, atau dokumen.
- Mencoba alamat seperti `.git` atau `.env` berulang kali ke alamat publik. Firewall bisa memblokir jaringan Anda;
  `smoke` mengujinya langsung ke Apache.

_Never keep secrets, backups or data in the web folder, open port 8790, edit code on the server, send passwords in chat,
or probe the public address over and over._
