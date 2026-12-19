-- ============================================================================
-- DASHBOARD PASKER ID - LANGKAH 4: AKUN BACA DI DATABASE SUMBER (CONTOH)
-- Untuk tim database. Jalankan di server database SUMBER dengan akun admin,
-- setelah tabel atau view siap pakainya jadi. Daftar tabelnya ada di dokumen
-- Kebutuhan Data Dashboard Pasker ID.
--
-- Tabel siap pakai dikumpulkan di satu database tersendiri. Dengan begitu kedua
-- akun di bawah tidak bisa membuka tabel mentah sama sekali.
--
-- 1. Ganti semua tulisan GANTI_...
--    GANTI_ALAMAT_DASHBOARD: 127.0.0.1 bila servernya sama dengan server
--    dashboard; selain itu alamat IP server dashboard.
-- 2. Bila servernya berbeda, nyalakan TLS di server sumber, lalu hapus tanda -- di
--    depan REQUIRE SSL.
-- 3. Bila sumbernya MySQL, bukan MariaDB, hapus tulisan MAX_STATEMENT_TIME dan
--    angkanya, karena MySQL tidak mengenalnya.
-- 4. Nyalakan SSH Tunnel di pengaturan koneksi DBeaver, atau jalankan perintahnya
--    langsung di server, karena kata sandinya ikut terkirim di dalam perintah.
-- 5. Jangan menyimpan berkas ini setelah kata sandinya diisi.
-- ============================================================================

-- A. Untuk mengambil cuplikan data setiap ada pembaruan. Hanya bisa membaca.
CREATE USER IF NOT EXISTS 'dashboard_sumber'@'GANTI_ALAMAT_DASHBOARD'
  IDENTIFIED BY 'GANTI_KATA_SANDI_SUMBER'
  -- REQUIRE SSL
  WITH MAX_STATEMENT_TIME 600 MAX_USER_CONNECTIONS 3;
GRANT SELECT ON `GANTI_DATABASE_SIAP_PAKAI`.*
  TO 'dashboard_sumber'@'GANTI_ALAMAT_DASHBOARD';

-- B. Untuk SQL Lab dan tabel rinci lowongan. Tabel tentang orang tidak ikut, karena
--    kelompok kecilnya belum disamarkan. Ulangi baris GRANT untuk setiap tabel lain
--    yang boleh dibuka.
CREATE USER IF NOT EXISTS 'dashboard_sql'@'GANTI_ALAMAT_DASHBOARD'
  IDENTIFIED BY 'GANTI_KATA_SANDI_SQL'
  -- REQUIRE SSL
  WITH MAX_STATEMENT_TIME 30 MAX_USER_CONNECTIONS 5;
GRANT SELECT ON `GANTI_DATABASE_SIAP_PAKAI`.`GANTI_TABEL_LOWONGAN`
  TO 'dashboard_sql'@'GANTI_ALAMAT_DASHBOARD';

-- C. Pemeriksaan nama kolom. Bila hasilnya PERIKSA, hapus kolom itu dari tabel siap
--    pakai, kecuali bila isinya memang bukan data pribadi. Deskripsi lowongan ikut
--    diperiksa karena sebagian memuat nomor telepon.
SELECT 'Kolom data pribadi di tabel siap pakai' AS pemeriksaan,
       CASE
         WHEN (SELECT COUNT(*) FROM information_schema.tables
                WHERE table_schema = 'GANTI_DATABASE_SIAP_PAKAI') = 0
           THEN 'PERIKSA: databasenya tidak ditemukan atau masih kosong'
         WHEN COUNT(*) = 0 THEN 'OK'
         ELSE CONCAT('PERIKSA: ', GROUP_CONCAT(table_name, '.', column_name SEPARATOR ', '))
       END AS hasil
FROM information_schema.columns
WHERE table_schema = 'GANTI_DATABASE_SIAP_PAKAI'
  AND (column_name REGEXP '(^|_)(nik|nip|ktp|kk|npwp|paspor|passport|rekening|bpjs|email|surel|password|kata_sandi|token)(_|$)'
    OR column_name REGEXP '(^|_)(phone|telepon|telp|tlp|hp|nohp|handphone|ponsel|wa|nowa|whatsapp)(_|$)'
    OR column_name REGEXP '(^|_)(kontak|contact|narahubung|pic|alamat|address|kecamatan|kelurahan|lahir|birth|dob)(_|$)'
    OR column_name REGEXP '(^|_)(agama|religion|marital|perkawinan|kawin|nikah|disabilitas|disability)(_|$)'
    OR column_name REGEXP '(^|_)(deskripsi|description|kualifikasi|qualifications?|benefits?)(_|$)'
    OR column_name REGEXP '^(nama|name|nama_(lengkap|depan|belakang|panggilan)|(full|first|last|nick)_?name)$'
    OR column_name REGEXP '^nama_(pencaker|pencari_kerja|pelamar|pekerja|peserta|siswa|karyawan|pegawai|pengguna|ibu|ayah|cp)$'
    OR column_name REGEXP '^(id_(pencaker|pelamar|user|job_?seeker)|(pencaker|pelamar|user|job_?seeker)_id)$');
