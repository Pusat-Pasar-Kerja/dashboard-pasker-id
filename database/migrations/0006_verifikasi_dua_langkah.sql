-- Verifikasi dua langkah, keputusan Pemilik 23 Desember 2026: sesudah kata sandi yang benar, akun
-- yang memasangnya mengetik kode 6 angka dari aplikasi autentikator di ponselnya, atau salah satu
-- dari 10 kode cadangan. Wajib untuk Admin dan Admin Utama; Penyunting dan Pembaca boleh memasangnya
-- sendiri. Kunci aplikasinya disimpan terenkripsi (AES-256-GCM) dengan kunci yang hanya ada di
-- server (CONNECTION_PASSWORD_KEY di api.env) dan tidak ikut di backup. Kode cadangan disimpan
-- sebagai HMAC, jadi salinan database tidak bisa dipakai untuk mencari kodenya. Setiap kode dari
-- aplikasi hanya berlaku sekali.
-- Two-step verification, decided by the owner on 23 December 2026: after a correct password, an
-- account that set it up types a 6-digit code from an authenticator app, or one of 10 backup codes.
-- Required for administrators, optional for everyone else. The app key is stored encrypted with a
-- key that exists only on the server and never in a backup; backup codes are stored as HMACs; each
-- app code works once.

CREATE TABLE IF NOT EXISTS user_two_factor (
  user_id                   BIGINT UNSIGNED NOT NULL,
  secret_encrypted          VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL
    COMMENT 'Kunci aplikasi yang berlaku, terenkripsi: v1.<iv>.<tag>.<isi>; kosong = belum menyala',
  enabled_at                DATETIME(3)     NULL COMMENT 'Kapan verifikasi dua langkah menyala (UTC)',
  last_step                 BIGINT UNSIGNED NOT NULL DEFAULT 0
    COMMENT 'Langkah waktu (30 detik) kode terakhir yang dipakai; kode itu dan yang lebih lama tidak berlaku lagi',
  pending_secret_encrypted  VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL
    COMMENT 'Kunci baru yang belum dipastikan (pemasangan atau ganti ponsel), terenkripsi',
  pending_created_at        DATETIME(3)     NULL COMMENT 'Kapan kunci baru dibuat (UTC)',
  updated_at                DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_two_factor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_two_factor_secret CHECK (
    secret_encrypted IS NULL
    OR secret_encrypted REGEXP '^v[0-9]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$'
  ),
  CONSTRAINT ck_two_factor_pending CHECK (
    pending_secret_encrypted IS NULL
    OR pending_secret_encrypted REGEXP '^v[0-9]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$'
  ),
  CONSTRAINT ck_two_factor_on CHECK ((secret_encrypted IS NULL) = (enabled_at IS NULL)),
  CONSTRAINT ck_two_factor_pending_time CHECK (
    (pending_secret_encrypted IS NULL) = (pending_created_at IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Verifikasi dua langkah per akun';

CREATE TABLE IF NOT EXISTS user_backup_codes (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  code_hmac   CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
    COMMENT 'HMAC-SHA256 dari kode cadangan; kodenya sendiri tidak disimpan',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  used_at     DATETIME(3)     NULL COMMENT 'Kapan kode ini dipakai (UTC); kosong = masih berlaku',
  PRIMARY KEY (id),
  UNIQUE KEY uq_backup_code (user_id, code_hmac),
  CONSTRAINT fk_backup_codes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Kode cadangan verifikasi dua langkah, masing-masing sekali pakai';

CREATE TABLE IF NOT EXISTS two_factor_challenges (
  id               CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
    COMMENT 'SHA-256 dari token langkah kedua; tokennya sendiri tidak disimpan',
  user_id          BIGINT UNSIGNED  NOT NULL,
  remember_device  TINYINT(1)       NOT NULL DEFAULT 0 COMMENT '1 = Tetap Masuk di Perangkat Ini dipilih',
  failed_attempts  TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Jumlah kode yang salah; habis sesudah 5',
  created_at       DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at       DATETIME(3)      NOT NULL COMMENT 'Batas akhir (UTC), 5 menit sesudah kata sandi benar',
  PRIMARY KEY (id),
  KEY ix_challenges_user (user_id),
  KEY ix_challenges_expiry (expires_at),
  CONSTRAINT fk_challenges_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Langkah kedua masuk yang sedang menunggu kode';
