-- Kata sandi koneksi data diketik di formulir Tambah Koneksi, seperti di Tableau, lalu disimpan
-- terenkripsi (AES-256-GCM). Kuncinya hanya ada di server (CONNECTION_PASSWORD_KEY di api.env) dan
-- tidak ikut di backup, jadi isi kolom ini tidak bisa dibuka tanpa server itu. Kata sandinya tidak
-- pernah ditampilkan lagi. Kata sandi itu hanya berlaku untuk server, port, database, dan nama
-- pengguna saat diketik; bila salah satunya diganti, kata sandinya diketik ulang. Koneksi lama yang
-- memakai nama SOURCE_... di api.env tetap berjalan; kata sandi yang diketik lebih diutamakan.
-- Connection passwords are typed in the Add Connection form and stored encrypted with a key that
-- exists only on the server and never in a backup. They are never shown again, and only open the
-- server, port, database and user they were typed for. Connections that name a SOURCE_ setting in
-- api.env keep working; a typed password comes first.

ALTER TABLE data_connections
  ADD COLUMN IF NOT EXISTS password_encrypted VARCHAR(1000) CHARACTER SET ascii COLLATE ascii_bin NULL
    COMMENT 'Kata sandi terenkripsi: v1.<iv>.<tag>.<isi>; kosong = memakai secret_name'
    CHECK (
      password_encrypted IS NULL
      OR password_encrypted REGEXP '^v[0-9]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$'
    )
    AFTER secret_name,
  ADD COLUMN IF NOT EXISTS password_set_at DATETIME(3) NULL
    COMMENT 'Kapan kata sandinya terakhir diketik (UTC); kosong bila tidak ada'
    AFTER password_encrypted;
