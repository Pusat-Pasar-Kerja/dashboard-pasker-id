-- ============================================================================
-- DASHBOARD PASKER ID - LANGKAH 3: AKUN APLIKASI (CONTOH)
-- Baru dibutuhkan saat aplikasinya dipasang di server.
-- Untuk MariaDB 10.4. Jalankan lewat DBeaver dengan akun admin.
--
-- 1. Ganti tulisan GANTI_... dengan kata sandi acak, paling sedikit 24 karakter.
-- 2. Nyalakan SSH Tunnel di pengaturan koneksi DBeaver, atau jalankan perintahnya
--    langsung di server. Kata sandinya ikut terkirim di dalam perintah, jadi bisa
--    terbaca orang lain bila sambungannya tidak terenkripsi.
-- 3. Jangan menyimpan berkas ini setelah kata sandinya diisi, dan jangan
--    mengirimnya ke GitHub atau chat. Kata sandinya hanya disimpan di berkas
--    api.env di server.
-- 4. Akun ini hanya bisa masuk dari server database itu sendiri (127.0.0.1), jadi
--    aplikasinya dipasang di server yang sama. Bila servernya berbeda: nyalakan TLS
--    di server database, ganti kedua tulisan 127.0.0.1 dengan alamat IP server
--    aplikasi, lalu tulis REQUIRE SSL sebelum titik koma di perintah CREATE USER.
--    Jangan memakai tanda persen.
-- ============================================================================

-- Aplikasi membaca dan mengubah isi database dashboard, tetapi tidak bisa membuat
-- atau menghapus tabel. Tabel baru di kemudian hari otomatis ikut, sama seperti
-- akun Testboard.
CREATE USER IF NOT EXISTS 'dashboard_app'@'127.0.0.1'
  IDENTIFIED BY 'GANTI_KATA_SANDI_APLIKASI';
GRANT SELECT, INSERT, UPDATE, DELETE
  ON `dashboard`.* TO 'dashboard_app'@'127.0.0.1';
