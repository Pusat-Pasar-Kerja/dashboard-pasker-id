-- A made-up source database, to try data connections and the SQL Lab on this computer.
-- Filled by: npm run db:source. Every row is calculated; nobody in it exists.
CREATE DATABASE IF NOT EXISTS sumber_contoh CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE sumber_contoh;

CREATE OR REPLACE TABLE lowongan (
  id                INT UNSIGNED NOT NULL PRIMARY KEY,
  jabatan           VARCHAR(100) NOT NULL,
  lapangan_usaha    VARCHAR(100) NOT NULL,
  provinsi          VARCHAR(60)  NOT NULL,
  pendidikan        VARCHAR(20)  NOT NULL,
  kebutuhan         INT UNSIGNED NOT NULL,
  gaji_minimum      INT UNSIGNED NULL,
  tanggal_tayang    DATE         NOT NULL,
  nama_narahubung   VARCHAR(100) NOT NULL,
  telepon           VARCHAR(20)  NOT NULL
) COMMENT = 'Contoh: satu baris satu lowongan';

INSERT INTO lowongan
SELECT seq,
       ELT(1 + seq % 7, 'Operator Produksi', 'Teknisi Listrik', 'Kasir', 'Perawat',
           'Pengembang Perangkat Lunak', 'Pengemudi', 'Staf Administrasi'),
       ELT(1 + seq % 7, 'Industri Pengolahan', 'Konstruksi', 'Perdagangan', 'Kesehatan',
           'Informasi dan Komunikasi', 'Pengangkutan', 'Jasa Perusahaan'),
       ELT(1 + (seq * seq) % 11, 'Jawa Barat', 'Jawa Timur', 'DKI Jakarta', 'Jawa Tengah', 'Banten',
           'Sumatera Utara', 'Sulawesi Selatan', 'Bali', 'Riau', 'Kalimantan Timur', 'Lampung'),
       ELT(1 + (seq * 5) % 6, 'SMA', 'SMK', 'SMK', 'D3', 'S1', 'SMP'),
       1 + (seq * 13) % 20,
       IF(seq % 5 = 0, NULL, 2500000 + 100000 * ((seq * 3) % 60)),
       DATE_ADD('2026-01-01', INTERVAL (seq * 17) % 334 DAY),
       CONCAT('Narahubung Contoh ', seq),
       CONCAT('0800-0000-', LPAD(seq % 10000, 4, '0'))
  FROM seq_1_to_4000;

CREATE OR REPLACE TABLE pencari_kerja (
  id               INT UNSIGNED NOT NULL PRIMARY KEY,
  nama_lengkap     VARCHAR(100) NOT NULL,
  nik              CHAR(16)     NOT NULL,
  email            VARCHAR(120) NOT NULL,
  jenis_kelamin    VARCHAR(10)  NOT NULL,
  umur             INT UNSIGNED NOT NULL,
  pendidikan       VARCHAR(20)  NOT NULL,
  provinsi         VARCHAR(60)  NOT NULL,
  tanggal_daftar   DATE         NOT NULL
) COMMENT = 'Contoh: data pribadinya sengaja ada, untuk melihat bahwa kolomnya tidak ikut diambil';

INSERT INTO pencari_kerja
SELECT seq,
       CONCAT('Orang Contoh ', seq),
       LPAD(seq, 16, '0'),
       CONCAT('orang.', seq, '@example.test'),
       IF(seq % 9 < 5, 'Laki-Laki', 'Perempuan'),
       17 + (seq * 7) % 40,
       ELT(1 + (seq * 5) % 6, 'SMA', 'SMK', 'SMK', 'D3', 'S1', 'SMP'),
       ELT(1 + (seq * seq) % 11, 'Jawa Barat', 'Jawa Timur', 'DKI Jakarta', 'Jawa Tengah', 'Banten',
           'Sumatera Utara', 'Sulawesi Selatan', 'Bali', 'Riau', 'Kalimantan Timur', 'Lampung'),
       DATE_ADD('2026-01-01', INTERVAL (seq * 11) % 334 DAY)
  FROM seq_1_to_6000;
