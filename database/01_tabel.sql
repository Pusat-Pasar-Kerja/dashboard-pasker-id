-- ============================================================================
-- DASHBOARD PASKER ID - LANGKAH 1: SEMUA TABEL (33 TABEL)
-- Untuk MariaDB 10.4. Jalankan lewat DBeaver dengan akun admin, tombol Alt+X.
--
-- Semuanya masuk ke satu database bernama dashboard. Bila databasenya belum ada,
-- skrip ini membuatnya. Database lain di server tidak disentuh.
--
-- Aman dijalankan ulang: tabel yang sudah ada tidak diubah dan tidak dihapus.
-- Skrip ini tidak membuat akun MySQL dan tidak berisi kata sandi.
--
-- Isinya hanya pengaturan: akun, ruang kerja, worksheet, dashboard, izin, dan
-- tautan. Data lowongan dan pencari kerja TIDAK disimpan di sini. Alat membacanya
-- dari tabel yang disiapkan tim database atau dari berkas Excel dan CSV, lalu
-- menyimpan cuplikannya sebagai berkas di folder data server.
--
-- Waktu disimpan dalam UTC; aplikasi menampilkannya dalam WIB. Nama kolom
-- berakhiran _json berisi pengaturan dalam format JSON.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `dashboard`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

USE `dashboard`;

-- 1. AKUN DAN SESI (susunannya sama dengan Testboard Pasker ID) ---------------

CREATE TABLE IF NOT EXISTS users (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  display_name      VARCHAR(200)    NOT NULL COMMENT 'Nama lengkap yang tampil',
  email             VARCHAR(254)    NOT NULL,
  password_hash     VARCHAR(255)    NULL COMMENT 'Hash Argon2id; kata sandi asli tidak pernah disimpan',
  auth_provider     VARCHAR(40)     NOT NULL DEFAULT 'LOCAL' COMMENT 'LOCAL, atau nama layanan login bersama',
  auth_subject      VARCHAR(191)    NULL COMMENT 'Id akun di layanan login bersama',
  preferred_locale  VARCHAR(5)      NOT NULL DEFAULT 'id' COMMENT 'id|en',
  is_active         TINYINT(1)      NOT NULL DEFAULT 1,
  deleted_at        DATETIME(3)     NULL COMMENT 'Dihapus dari situs; namanya tetap pada pekerjaan yang pernah dibuat',
  created_at        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_auth (auth_provider, auth_subject)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Akun pengguna';

CREATE TABLE IF NOT EXISTS user_system_roles (
  user_id       BIGINT UNSIGNED NOT NULL,
  role_code     VARCHAR(32)     NOT NULL COMMENT 'SUPER_ADMIN|ADMIN. Hanya mereka yang bisa menyalakan dan mematikan tampilan publik',
  is_permanent  TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = Super Admin pemilik, tidak bisa dicabut dari website',
  granted_by    BIGINT UNSIGNED NULL,
  granted_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, role_code),
  KEY ix_sysroles_granter (granted_by),
  CONSTRAINT fk_sysroles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sysroles_granter FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Peran untuk seluruh website';

CREATE TABLE IF NOT EXISTS user_sessions (
  id               CHAR(64)        NOT NULL COMMENT 'SHA-256 dari token sesi; tokennya sendiri tidak disimpan',
  user_id          BIGINT UNSIGNED NOT NULL,
  csrf_token_hash  CHAR(64)        NOT NULL COMMENT 'SHA-256 dari token CSRF sesi ini',
  created_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at       DATETIME(3)     NOT NULL COMMENT 'Batas akhir sesi (UTC)',
  remember_device  TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = Selalu login di perangkat ini',
  revoked_at       DATETIME(3)     NULL COMMENT 'Terisi saat keluar, ganti kata sandi, atau dicabut admin',
  ip_address       VARCHAR(45)     NULL,
  user_agent       VARCHAR(255)    NULL,
  PRIMARY KEY (id),
  KEY ix_sessions_user (user_id, revoked_at),
  KEY ix_sessions_expiry (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Sesi login';

CREATE TABLE IF NOT EXISTS auth_login_attempts (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email_hash    CHAR(64)        NOT NULL COMMENT 'SHA-256 dari email huruf kecil',
  ip_address    VARCHAR(45)     NULL,
  succeeded     TINYINT(1)      NOT NULL,
  attempted_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_login_attempts_email (email_hash, attempted_at),
  KEY ix_login_attempts_ip (ip_address, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Percobaan login, untuk membatasi tebakan kata sandi';

CREATE TABLE IF NOT EXISTS account_recovery_requests (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_kind       VARCHAR(20)     NOT NULL COMMENT 'FORGOT_PASSWORD|FORGOT_EMAIL',
  status_code        VARCHAR(20)     NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN|RESOLVED|DISMISSED',
  submitted_name     VARCHAR(120)    NOT NULL,
  submitted_email    VARCHAR(254)    NULL COMMENT 'Seperti yang diketik pengunjung; belum tentu ada akunnya',
  contact_info       VARCHAR(200)    NULL,
  message_text       VARCHAR(1000)   NULL,
  user_id            BIGINT UNSIGNED NULL COMMENT 'Akun yang cocok, diisi Super Admin',
  submit_count       INT UNSIGNED    NOT NULL DEFAULT 1,
  ip_address         VARCHAR(45)     NULL,
  user_agent         VARCHAR(255)    NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_submitted_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  handled_by         BIGINT UNSIGNED NULL,
  handled_at         DATETIME(3)     NULL,
  resolution_note    VARCHAR(500)    NULL,
  PRIMARY KEY (id),
  KEY ix_recovery_status (status_code, last_submitted_at),
  KEY ix_recovery_ip (ip_address, created_at),
  KEY ix_recovery_email (submitted_email),
  KEY ix_recovery_user (user_id),
  KEY ix_recovery_handler (handled_by),
  CONSTRAINT fk_recovery_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_recovery_handler FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Permintaan lupa email atau kata sandi';

CREATE TABLE IF NOT EXISTS password_reset_links (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id          BIGINT UNSIGNED NOT NULL,
  token_hash       CHAR(64)        NOT NULL COMMENT 'SHA-256 dari token di dalam tautan',
  active_user_id   BIGINT UNSIGNED NULL COMMENT 'Sama dengan user_id selama tautan masih berlaku; kosong sesudahnya',
  request_id       BIGINT UNSIGNED NULL,
  issued_by        BIGINT UNSIGNED NULL,
  issued_at        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at       DATETIME(3)     NOT NULL,
  used_at          DATETIME(3)     NULL,
  revoked_at       DATETIME(3)     NULL,
  revoked_by       BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token (token_hash),
  UNIQUE KEY uq_reset_active_user (active_user_id),
  KEY ix_reset_user (user_id, issued_at),
  KEY ix_reset_request (request_id),
  KEY ix_reset_issuer (issued_by),
  KEY ix_reset_revoker (revoked_by),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reset_request FOREIGN KEY (request_id) REFERENCES account_recovery_requests(id) ON DELETE SET NULL,
  CONSTRAINT fk_reset_issuer FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_reset_revoker FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Tautan ganti kata sandi, satu yang aktif per akun';

-- 2. RUANG KERJA --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS workspaces (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_code  VARCHAR(60)     NOT NULL COMMENT 'Dipakai di alamat, mis. datin',
  name            VARCHAR(200)    NOT NULL COMMENT 'Nama unit atau tim',
  name_en         VARCHAR(200)    NULL,
  description     TEXT            NULL,
  theme_json      JSON            NULL COMMENT 'Warna dan logo bawaan untuk dashboard baru',
  is_archived     TINYINT(1)      NOT NULL DEFAULT 0,
  created_by      BIGINT UNSIGNED NULL,
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_workspaces_code (workspace_code),
  KEY ix_workspaces_creator (created_by),
  CONSTRAINT fk_workspaces_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Ruang kerja per unit atau tim';

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id  BIGINT UNSIGNED NOT NULL,
  user_id       BIGINT UNSIGNED NOT NULL,
  role_code     VARCHAR(32)     NOT NULL DEFAULT 'VIEWER' COMMENT 'EDITOR = Penyunting; VIEWER = Pembaca',
  joined_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (workspace_id, user_id),
  KEY ix_wsmembers_user (user_id),
  CONSTRAINT fk_wsmembers_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_wsmembers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Anggota ruang kerja dan perannya';

CREATE TABLE IF NOT EXISTS file_objects (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id       BIGINT UNSIGNED NOT NULL,
  file_kind          VARCHAR(24)     NOT NULL COMMENT 'BANNER|LOGO|IMAGE|THUMBNAIL|DATA. DATA = Excel atau CSV',
  original_filename  VARCHAR(255)    NOT NULL,
  storage_path       VARCHAR(500)    NOT NULL COMMENT 'Lokasi di folder data server; isi berkas tidak disimpan di database',
  mime_type          VARCHAR(120)    NOT NULL,
  file_bytes         BIGINT UNSIGNED NOT NULL,
  checksum_sha256    CHAR(64)        NOT NULL,
  alt_text           VARCHAR(300)    NULL COMMENT 'Keterangan gambar untuk pembaca layar',
  alt_text_en        VARCHAR(300)    NULL,
  uploaded_by        BIGINT UNSIGNED NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at         DATETIME(3)     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_files_path (storage_path),
  KEY ix_files_workspace (workspace_id, file_kind),
  KEY ix_files_uploader (uploaded_by),
  CONSTRAINT fk_files_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_files_uploader FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Keterangan berkas yang diunggah, mis. banner, gambar kartu, dan Excel';

-- 3. SUMBER DATA --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS data_connections (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id        BIGINT UNSIGNED NULL COMMENT 'Kosong = boleh dipakai semua ruang kerja',
  name                VARCHAR(200)    NOT NULL,
  connection_kind     VARCHAR(20)     NOT NULL COMMENT 'MARIADB|POSTGRESQL|API|FILE',
  config_json         JSON            NULL COMMENT 'Alamat, nama database, atau path API. TANPA kata sandi dan token',
  secret_name         VARCHAR(120)    NULL COMMENT 'Nama variabel di api.env. Nilainya tidak pernah masuk database',
  is_active           TINYINT(1)      NOT NULL DEFAULT 1,
  last_checked_at     DATETIME(3)     NULL,
  last_check_status   VARCHAR(16)     NULL COMMENT 'OK|FAILED',
  last_check_message  VARCHAR(500)    NULL,
  created_by          BIGINT UNSIGNED NULL,
  created_at          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_connections_workspace (workspace_id, is_active),
  KEY ix_connections_creator (created_by),
  CONSTRAINT fk_connections_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_connections_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_connections_secret CHECK (
    config_json IS NULL
    OR LOWER(config_json) NOT REGEXP '"[a-z_]*(password|passwd|kata_?sandi|token|secret|api_?key|authorization)[a-z_]*" *:'
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Daftar sumber data: database, API, atau berkas';

CREATE TABLE IF NOT EXISTS datasets (
  id                        BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  workspace_id              BIGINT UNSIGNED   NOT NULL,
  connection_id             BIGINT UNSIGNED   NOT NULL,
  name                      VARCHAR(200)      NOT NULL,
  name_en                   VARCHAR(200)      NULL,
  description               TEXT              NULL,
  source_kind               VARCHAR(16)       NOT NULL COMMENT 'TABLE|SQL|API|FILE',
  source_json               JSON              NOT NULL COMMENT 'Nama tabel, perintah SELECT, atau path API dan parameternya',
  source_file_id            BIGINT UNSIGNED   NULL COMMENT 'Berkas Excel atau CSV; wajib untuk FILE',
  prep_steps_json           JSON              NULL COMMENT 'Langkah merapikan data, mis. memecah kolom; tiap langkah bisa diubah atau dibatalkan',
  canvas_json               JSON              NULL COMMENT 'Posisi kotak dataset di kanvas hubungan data',
  data_producer             VARCHAR(200)      NULL COMMENT 'Produsen Data, mis. Pusat Pasar Kerja',
  source_label              VARCHAR(300)      NOT NULL COMMENT 'Teks Sumber yang selalu tampil di bawah grafik',
  source_label_en           VARCHAR(300)      NULL,
  classification_code       VARCHAR(16)       NOT NULL DEFAULT 'TERBATAS' COMMENT 'TERBUKA|TERBATAS|TERTUTUP. Hanya TERBUKA yang boleh tampil ke publik',
  is_people                 TINYINT(1)        NOT NULL DEFAULT 1 COMMENT '1 = datanya tentang orang, mis. pencari kerja. Bawaannya 1 supaya tidak terlewat',
  people_field_key          VARCHAR(120)      NULL COMMENT 'Kolom yang berisi jumlah orang; kosong = satu baris satu orang',
  min_cell_size             SMALLINT UNSIGNED NOT NULL DEFAULT 10 COMMENT 'Kelompok berisi kurang dari angka ini disamarkan. 0 = tanpa batas; untuk data tentang orang paling sedikit 10',
  row_access_code           VARCHAR(12)       NOT NULL DEFAULT 'NONE' COMMENT 'Tabel rinci: NONE = tertutup; MEMBERS = anggota ruang kerja; GRANTED = hanya akun yang diberi izin. Tidak pernah untuk publik',
  mask_order_json           JSON              NULL COMMENT 'Tabel rinci tentang orang: urutan kolom yang disamarkan sampai setiap baris mewakili paling sedikit min_cell_size orang',
  drop_alert_percent        TINYINT UNSIGNED  NOT NULL DEFAULT 10 COMMENT 'Bila barisnya turun lebih dari persen ini, cuplikan baru ditahan dulu',
  refresh_interval_minutes  INT UNSIGNED      NULL COMMENT 'Kosong = diperbarui dengan tombol',
  next_refresh_at           DATETIME(3)       NULL,
  status_code               VARCHAR(16)       NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT|READY|ARCHIVED',
  created_by                BIGINT UNSIGNED   NULL,
  updated_by                BIGINT UNSIGNED   NULL,
  created_at                DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at                DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at                DATETIME(3)       NULL COMMENT 'Terisi = ada di Sampah',
  PRIMARY KEY (id),
  KEY ix_datasets_workspace (workspace_id, deleted_at, updated_at),
  KEY ix_datasets_connection (connection_id),
  KEY ix_datasets_file (source_file_id),
  KEY ix_datasets_refresh (next_refresh_at),
  KEY ix_datasets_creator (created_by),
  KEY ix_datasets_updater (updated_by),
  CONSTRAINT fk_datasets_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_datasets_connection FOREIGN KEY (connection_id) REFERENCES data_connections(id) ON DELETE RESTRICT,
  CONSTRAINT fk_datasets_file FOREIGN KEY (source_file_id) REFERENCES file_objects(id) ON DELETE RESTRICT,
  CONSTRAINT fk_datasets_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_datasets_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_datasets_class CHECK (classification_code IN ('TERBUKA', 'TERBATAS', 'TERTUTUP')),
  CONSTRAINT ck_datasets_file CHECK (source_kind <> 'FILE' OR source_file_id IS NOT NULL),
  CONSTRAINT ck_datasets_people CHECK (is_people = 0 OR min_cell_size >= 10),
  CONSTRAINT ck_datasets_rows CHECK (
    row_access_code = 'NONE'
    OR (row_access_code IN ('MEMBERS', 'GRANTED') AND is_people = 0)
    OR (row_access_code = 'GRANTED' AND COALESCE(JSON_LENGTH(mask_order_json), 0) > 0)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Data yang siap dijadikan grafik';

CREATE TABLE IF NOT EXISTS dataset_fields (
  id                   BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  dataset_id           BIGINT UNSIGNED   NOT NULL,
  parent_field_id      BIGINT UNSIGNED   NULL COMMENT 'Urutan rincian, mis. Bulan di bawah Tahun, Kabupaten/Kota di bawah Provinsi',
  field_key            VARCHAR(120)      NOT NULL COMMENT 'Nama kolom di sumber, atau nama kolom hitungan',
  label                VARCHAR(200)      NOT NULL,
  label_en             VARCHAR(200)      NULL,
  description          TEXT              NULL COMMENT 'Arti kolom; tampil di ikon informasi',
  description_en       TEXT              NULL,
  field_role           VARCHAR(12)       NOT NULL COMMENT 'DIMENSION|MEASURE',
  data_type            VARCHAR(12)       NOT NULL COMMENT 'TEXT|INTEGER|DECIMAL|DATE|DATETIME|BOOLEAN',
  default_aggregation  VARCHAR(16)       NOT NULL DEFAULT 'NONE' COMMENT 'NONE|SUM|AVG|MIN|MAX|COUNT|COUNT_DISTINCT',
  formula              TEXT              NULL COMMENT 'Terisi bila kolom hitungan',
  format_json          JSON              NULL COMMENT 'Desimal, satuan, awalan, dan warna per kategori',
  is_hidden            TINYINT(1)        NOT NULL DEFAULT 0,
  sort_order           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at           DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_fields_key (dataset_id, field_key),
  KEY ix_fields_parent (parent_field_id),
  CONSTRAINT fk_fields_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_fields_parent FOREIGN KEY (parent_field_id) REFERENCES dataset_fields(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Kolom tiap dataset: label, arti, jenis, dan rumus';

CREATE TABLE IF NOT EXISTS dataset_relations (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  left_dataset_id   BIGINT UNSIGNED NOT NULL,
  right_dataset_id  BIGINT UNSIGNED NOT NULL,
  join_kind         VARCHAR(12)     NOT NULL DEFAULT 'LEFT' COMMENT 'LEFT|INNER|FULL|UNION',
  cardinality_code  VARCHAR(16)     NOT NULL COMMENT 'ONE_TO_ONE|ONE_TO_MANY|MANY_TO_ONE|MANY_TO_MANY',
  filter_direction  VARCHAR(8)      NOT NULL DEFAULT 'SINGLE' COMMENT 'SINGLE = saringan berlaku satu arah; BOTH = dua arah',
  keys_json         JSON            NOT NULL COMMENT 'Pasangan kolom penghubung',
  created_by        BIGINT UNSIGNED NULL,
  created_at        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_relations_pair (left_dataset_id, right_dataset_id),
  KEY ix_relations_right (right_dataset_id),
  KEY ix_relations_creator (created_by),
  CONSTRAINT fk_relations_left FOREIGN KEY (left_dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_relations_right FOREIGN KEY (right_dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_relations_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_relations_pair CHECK (left_dataset_id <> right_dataset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Hubungan antar-dataset (data modeling)';

CREATE TABLE IF NOT EXISTS dataset_snapshots (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  dataset_id          BIGINT UNSIGNED NOT NULL,
  current_dataset_id  BIGINT UNSIGNED NULL COMMENT 'Sama dengan dataset_id selama cuplikan ini dipakai; kosong sesudahnya',
  trigger_code        VARCHAR(12)     NOT NULL COMMENT 'SCHEDULE|MANUAL|IMPORT',
  status_code         VARCHAR(12)     NOT NULL DEFAULT 'RUNNING' COMMENT 'RUNNING|READY|HELD|FAILED|EXPIRED. HELD = menunggu persetujuan karena angkanya turun tajam',
  data_as_of          DATE            NULL COMMENT 'Tanggal yang tampil sebagai Data per',
  file_path           VARCHAR(500)    NULL COMMENT 'Lokasi di folder data server, bukan folder publik',
  file_format         VARCHAR(12)     NULL COMMENT 'PARQUET|JSON_GZ',
  file_bytes          BIGINT UNSIGNED NULL,
  checksum_sha256     CHAR(64)        NULL,
  row_count           BIGINT UNSIGNED NULL,
  row_change_percent  DECIMAL(7,2)    NULL COMMENT 'Dibanding cuplikan sebelumnya',
  error_message       VARCHAR(1000)   NULL,
  started_by          BIGINT UNSIGNED NULL COMMENT 'Kosong = jadwal otomatis',
  approved_by         BIGINT UNSIGNED NULL COMMENT 'Yang menyetujui cuplikan berstatus HELD',
  started_at          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at         DATETIME(3)     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_snapshots_current (current_dataset_id),
  KEY ix_snapshots_dataset (dataset_id, started_at),
  KEY ix_snapshots_starter (started_by),
  KEY ix_snapshots_approver (approved_by),
  CONSTRAINT fk_snapshots_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_snapshots_starter FOREIGN KEY (started_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_snapshots_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_snapshots_current CHECK (current_dataset_id IS NULL OR (current_dataset_id = dataset_id AND status_code = 'READY'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Riwayat cuplikan data; yang lama disimpan supaya bisa dikembalikan';

-- Kolom yang dipakai untuk membatasi baris tidak bisa dihapus, supaya pembatasannya
-- tidak hilang diam-diam. Saat dataset dihapus permanen, aplikasi menghapus
-- pembatasannya lebih dulu.
CREATE TABLE IF NOT EXISTS dataset_access_rules (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  dataset_id     BIGINT UNSIGNED NOT NULL,
  user_id        BIGINT UNSIGNED NOT NULL,
  field_id       BIGINT UNSIGNED NOT NULL,
  operator_code  VARCHAR(12)     NOT NULL DEFAULT 'IN' COMMENT 'IN|NOT_IN',
  values_json    JSON            NOT NULL COMMENT 'Nilai yang boleh dilihat, mis. ["32"] untuk Jawa Barat',
  created_by     BIGINT UNSIGNED NULL,
  created_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_rules_user_field (dataset_id, user_id, field_id),
  KEY ix_rules_user (user_id),
  KEY ix_rules_field (field_id),
  KEY ix_rules_creator (created_by),
  CONSTRAINT fk_rules_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_rules_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_rules_field FOREIGN KEY (field_id) REFERENCES dataset_fields(id) ON DELETE RESTRICT,
  CONSTRAINT fk_rules_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Pembatasan baris data per pengguna; dijalankan di server';

-- 4. WORKSHEET, DASHBOARD, DAN STORY ------------------------------------------

CREATE TABLE IF NOT EXISTS worksheets (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id       BIGINT UNSIGNED NOT NULL,
  dataset_id         BIGINT UNSIGNED NOT NULL,
  title              VARCHAR(200)    NOT NULL,
  title_en           VARCHAR(200)    NULL,
  subtitle           VARCHAR(300)    NULL,
  subtitle_en        VARCHAR(300)    NULL,
  note               TEXT            NULL COMMENT 'Isi ikon informasi',
  note_en            TEXT            NULL,
  chart_type         VARCHAR(24)     NOT NULL COMMENT 'KPI|BAR|BAR_HORIZONTAL|LINE|AREA|COMBO|DONUT|MAP|TABLE|HEATMAP|TREEMAP|SCATTER',
  query_json         JSON            NOT NULL COMMENT 'Kolom, baris, warna, saringan, urutan, dan Top N',
  style_json         JSON            NULL COMMENT 'Warna, sumbu, label angka, dan isi tooltip',
  visibility_code    VARCHAR(12)     NOT NULL DEFAULT 'PRIVATE' COMMENT 'PRIVATE = penyusun dan admin; USER_ONLY = anggota ruang kerja dan yang diberi izin; PUBLIC = tanpa login, hanya dinyalakan admin',
  current_version    INT UNSIGNED    NOT NULL DEFAULT 1,
  published_version  INT UNSIGNED    NULL COMMENT 'Versi yang dilihat pembaca; kosong = belum diterbitkan',
  published_by       BIGINT UNSIGNED NULL,
  published_at       DATETIME(3)     NULL,
  created_by         BIGINT UNSIGNED NULL,
  updated_by         BIGINT UNSIGNED NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at         DATETIME(3)     NULL COMMENT 'Terisi = ada di Sampah',
  PRIMARY KEY (id),
  KEY ix_worksheets_workspace (workspace_id, deleted_at, updated_at),
  KEY ix_worksheets_dataset (dataset_id),
  KEY ix_worksheets_publisher (published_by),
  KEY ix_worksheets_creator (created_by),
  KEY ix_worksheets_updater (updated_by),
  CONSTRAINT fk_worksheets_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_worksheets_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE RESTRICT,
  CONSTRAINT fk_worksheets_publisher FOREIGN KEY (published_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_worksheets_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_worksheets_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_worksheets_visibility CHECK (
    visibility_code IN ('PRIVATE', 'USER_ONLY')
    OR (visibility_code = 'PUBLIC' AND published_version IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Satu grafik, kartu angka, peta, atau tabel';

CREATE TABLE IF NOT EXISTS worksheet_fields (
  worksheet_id  BIGINT UNSIGNED NOT NULL,
  field_id      BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (worksheet_id, field_id),
  KEY ix_wsfields_field (field_id),
  CONSTRAINT fk_wsfields_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE CASCADE,
  CONSTRAINT fk_wsfields_field FOREIGN KEY (field_id) REFERENCES dataset_fields(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Kolom yang dipakai tiap worksheet, supaya kolom terpakai tidak terhapus';

CREATE TABLE IF NOT EXISTS dashboards (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id       BIGINT UNSIGNED NOT NULL,
  title              VARCHAR(200)    NOT NULL,
  title_en           VARCHAR(200)    NULL,
  description        TEXT            NULL,
  description_en     TEXT            NULL,
  banner_file_id     BIGINT UNSIGNED NULL,
  thumbnail_file_id  BIGINT UNSIGNED NULL COMMENT 'Gambar kartu di galeri; dibuat otomatis saat diterbitkan dan bisa diganti',
  theme_json         JSON            NULL COMMENT 'Warna, isi kepala dashboard, dan teks kaki',
  interaction_json   JSON            NULL COMMENT 'Saat satu batang diklik, grafik mana yang ikut tersaring',
  visibility_code    VARCHAR(12)     NOT NULL DEFAULT 'PRIVATE' COMMENT 'PRIVATE = penyusun dan admin; USER_ONLY = anggota ruang kerja dan yang diberi izin; PUBLIC = tanpa login, hanya dinyalakan admin',
  current_version    INT UNSIGNED    NOT NULL DEFAULT 1,
  published_version  INT UNSIGNED    NULL COMMENT 'Versi yang dilihat pembaca; kosong = belum diterbitkan',
  published_by       BIGINT UNSIGNED NULL,
  published_at       DATETIME(3)     NULL,
  created_by         BIGINT UNSIGNED NULL,
  updated_by         BIGINT UNSIGNED NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at         DATETIME(3)     NULL COMMENT 'Terisi = ada di Sampah',
  PRIMARY KEY (id),
  KEY ix_dashboards_workspace (workspace_id, deleted_at, updated_at),
  KEY ix_dashboards_banner (banner_file_id),
  KEY ix_dashboards_thumbnail (thumbnail_file_id),
  KEY ix_dashboards_publisher (published_by),
  KEY ix_dashboards_creator (created_by),
  KEY ix_dashboards_updater (updated_by),
  CONSTRAINT fk_dashboards_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dashboards_banner FOREIGN KEY (banner_file_id) REFERENCES file_objects(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dashboards_thumbnail FOREIGN KEY (thumbnail_file_id) REFERENCES file_objects(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dashboards_publisher FOREIGN KEY (published_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_dashboards_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_dashboards_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_dashboards_visibility CHECK (
    visibility_code IN ('PRIVATE', 'USER_ONLY')
    OR (visibility_code = 'PUBLIC' AND published_version IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Kumpulan worksheet dalam satu kanvas';

CREATE TABLE IF NOT EXISTS dashboard_pages (
  id            BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  dashboard_id  BIGINT UNSIGNED   NOT NULL,
  title         VARCHAR(200)      NOT NULL,
  title_en      VARCHAR(200)      NULL,
  sort_order    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_pages_dashboard (dashboard_id, sort_order),
  CONSTRAINT fk_pages_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Halaman di dalam dashboard';

CREATE TABLE IF NOT EXISTS dashboard_items (
  id            BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  page_id       BIGINT UNSIGNED   NOT NULL,
  item_type     VARCHAR(16)       NOT NULL COMMENT 'WORKSHEET|FILTER|TEXT|IMAGE|BUTTON',
  worksheet_id  BIGINT UNSIGNED   NULL COMMENT 'Wajib untuk WORKSHEET',
  field_id      BIGINT UNSIGNED   NULL COMMENT 'Wajib untuk FILTER: kolom yang disaring',
  file_id       BIGINT UNSIGNED   NULL COMMENT 'Untuk IMAGE',
  config_json   JSON              NULL COMMENT 'Bentuk saringan (dropdown, kotak cari, geser), isi teks, atau tujuan tombol',
  layout_json   JSON              NOT NULL COMMENT 'Posisi dan ukuran terpisah untuk laptop, tablet, dan HP',
  sort_order    SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Urutan baca, juga urutan susun di HP',
  PRIMARY KEY (id),
  KEY ix_items_page (page_id, sort_order),
  KEY ix_items_worksheet (worksheet_id),
  KEY ix_items_field (field_id),
  KEY ix_items_file (file_id),
  CONSTRAINT fk_items_page FOREIGN KEY (page_id) REFERENCES dashboard_pages(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_field FOREIGN KEY (field_id) REFERENCES dataset_fields(id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_file FOREIGN KEY (file_id) REFERENCES file_objects(id) ON DELETE RESTRICT,
  CONSTRAINT ck_items_worksheet CHECK (item_type <> 'WORKSHEET' OR worksheet_id IS NOT NULL),
  CONSTRAINT ck_items_filter CHECK (item_type <> 'FILTER' OR field_id IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Isi halaman: grafik, saringan, teks, gambar, dan tombol';

CREATE TABLE IF NOT EXISTS stories (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id       BIGINT UNSIGNED NOT NULL,
  title              VARCHAR(200)    NOT NULL,
  title_en           VARCHAR(200)    NULL,
  description        TEXT            NULL,
  description_en     TEXT            NULL,
  thumbnail_file_id  BIGINT UNSIGNED NULL COMMENT 'Gambar kartu di galeri; dibuat otomatis saat diterbitkan dan bisa diganti',
  theme_json         JSON            NULL,
  visibility_code    VARCHAR(12)     NOT NULL DEFAULT 'PRIVATE' COMMENT 'PRIVATE = penyusun dan admin; USER_ONLY = anggota ruang kerja dan yang diberi izin; PUBLIC = tanpa login, hanya dinyalakan admin',
  current_version    INT UNSIGNED    NOT NULL DEFAULT 1,
  published_version  INT UNSIGNED    NULL COMMENT 'Versi yang dilihat pembaca; kosong = belum diterbitkan',
  published_by       BIGINT UNSIGNED NULL,
  published_at       DATETIME(3)     NULL,
  created_by         BIGINT UNSIGNED NULL,
  updated_by         BIGINT UNSIGNED NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at         DATETIME(3)     NULL COMMENT 'Terisi = ada di Sampah',
  PRIMARY KEY (id),
  KEY ix_stories_workspace (workspace_id, deleted_at, updated_at),
  KEY ix_stories_thumbnail (thumbnail_file_id),
  KEY ix_stories_publisher (published_by),
  KEY ix_stories_creator (created_by),
  KEY ix_stories_updater (updated_by),
  CONSTRAINT fk_stories_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_stories_thumbnail FOREIGN KEY (thumbnail_file_id) REFERENCES file_objects(id) ON DELETE RESTRICT,
  CONSTRAINT fk_stories_publisher FOREIGN KEY (published_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_stories_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_stories_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_stories_visibility CHECK (
    visibility_code IN ('PRIVATE', 'USER_ONLY')
    OR (visibility_code = 'PUBLIC' AND published_version IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Cerita data: urutan layar dengan narasi';

CREATE TABLE IF NOT EXISTS story_slides (
  id            BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  story_id      BIGINT UNSIGNED   NOT NULL,
  worksheet_id  BIGINT UNSIGNED   NULL,
  dashboard_id  BIGINT UNSIGNED   NULL,
  title         VARCHAR(200)      NOT NULL,
  title_en      VARCHAR(200)      NULL,
  narrative     TEXT              NULL,
  narrative_en  TEXT              NULL,
  state_json    JSON              NULL COMMENT 'Saringan yang terpasang di layar ini',
  sort_order    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_slides_story (story_id, sort_order),
  KEY ix_slides_worksheet (worksheet_id),
  KEY ix_slides_dashboard (dashboard_id),
  CONSTRAINT fk_slides_story FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  CONSTRAINT fk_slides_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE RESTRICT,
  CONSTRAINT fk_slides_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE RESTRICT,
  CONSTRAINT ck_slides_one CHECK ((worksheet_id IS NOT NULL) + (dashboard_id IS NOT NULL) <= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Layar di dalam story';

CREATE TABLE IF NOT EXISTS content_revisions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  content_kind    VARCHAR(16)     NOT NULL COMMENT 'WORKSHEET|DASHBOARD|STORY|DATASET',
  content_id      BIGINT UNSIGNED NOT NULL,
  version_number  INT UNSIGNED    NOT NULL,
  content_json    JSON            NOT NULL COMMENT 'Isi lengkap pada versi ini, termasuk pengaturan grafik di dalamnya. Inilah yang tampil ke pembaca dan publik',
  change_note     VARCHAR(500)    NULL,
  created_by      BIGINT UNSIGNED NULL,
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_revisions_version (content_kind, content_id, version_number),
  KEY ix_revisions_creator (created_by),
  CONSTRAINT fk_revisions_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Riwayat versi; versi lama bisa dikembalikan';

-- 5. TAYANGAN PUBLIK, BERBAGI, DAN IFRAME -------------------------------------

-- Penyunting mengajukan, admin memeriksa lalu menyalakan. Perubahan pada isi yang
-- sudah tayang juga diajukan; sebelum disetujui, publik tetap melihat versi lama.
-- Satu isi hanya bisa punya satu pengajuan yang menunggu.
CREATE TABLE IF NOT EXISTS publish_requests (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  worksheet_id    BIGINT UNSIGNED NULL,
  dashboard_id    BIGINT UNSIGNED NULL,
  story_id        BIGINT UNSIGNED NULL,
  version_number  INT UNSIGNED    NOT NULL COMMENT 'Versi yang diajukan; yang tayang persis versi ini',
  status_code     VARCHAR(12)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING|APPROVED|REJECTED|CANCELLED',
  is_pending      TINYINT(1)      GENERATED ALWAYS AS (IF(status_code = 'PENDING', 1, NULL)) STORED,
  request_note    VARCHAR(500)    NULL COMMENT 'Pesan penyunting untuk admin',
  decision_note   VARCHAR(500)    NULL COMMENT 'Catatan admin, mis. alasan ditolak',
  requested_by    BIGINT UNSIGNED NULL,
  requested_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  decided_by      BIGINT UNSIGNED NULL,
  decided_at      DATETIME(3)     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_requests_worksheet (worksheet_id, is_pending),
  UNIQUE KEY uq_requests_dashboard (dashboard_id, is_pending),
  UNIQUE KEY uq_requests_story (story_id, is_pending),
  KEY ix_requests_status (status_code, requested_at),
  KEY ix_requests_requester (requested_by),
  KEY ix_requests_decider (decided_by),
  CONSTRAINT fk_requests_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_story FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_requester FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_requests_decider FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_requests_one CHECK ((worksheet_id IS NOT NULL) + (dashboard_id IS NOT NULL) + (story_id IS NOT NULL) = 1),
  CONSTRAINT ck_requests_status CHECK (
    status_code IN ('PENDING', 'CANCELLED')
    OR (status_code IN ('APPROVED', 'REJECTED') AND decided_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Pengajuan tampil ke publik dan keputusan admin';

CREATE TABLE IF NOT EXISTS share_links (
  id                    BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  slug                  VARCHAR(120)      NOT NULL COMMENT 'Bagian akhir alamat, mis. kebutuhan-tenaga-kerja',
  short_code            VARCHAR(8)        NULL COMMENT 'Kode 4 karakter untuk tautan pendek dan QR',
  worksheet_id          BIGINT UNSIGNED   NULL,
  dashboard_id          BIGINT UNSIGNED   NULL,
  story_id              BIGINT UNSIGNED   NULL,
  sizing_code           VARCHAR(8)        NOT NULL DEFAULT 'AUTO' COMMENT 'AUTO = lebar ikut wadah dan tinggi ikut isi; RATIO; FIXED',
  ratio_width           SMALLINT UNSIGNED NULL COMMENT 'Untuk RATIO, mis. 16',
  ratio_height          SMALLINT UNSIGNED NULL COMMENT 'Untuk RATIO, mis. 9',
  height_px             SMALLINT UNSIGNED NULL COMMENT 'Tinggi tetap untuk FIXED',
  min_height_px         SMALLINT UNSIGNED NOT NULL DEFAULT 240,
  max_height_px         SMALLINT UNSIGNED NULL COMMENT 'Kosong = tanpa batas',
  toolbar_json          JSON              NULL COMMENT 'Tombol yang tampil: urungkan, ulangi, atur ulang, putar animasi, segarkan, unduh, layar penuh, bagikan',
  default_state_json    JSON              NULL COMMENT 'Saringan awal untuk tautan ini',
  allowed_origins_json  JSON              NULL COMMENT 'Situs yang boleh memasang iframe; kosong = daftar bawaan di system_settings',
  locale                VARCHAR(5)        NULL COMMENT 'Kosong = ikut bahasa pengunjung',
  color_mode            VARCHAR(8)        NOT NULL DEFAULT 'LIGHT' COMMENT 'LIGHT|DARK|AUTO',
  is_listed             TINYINT(1)        NOT NULL DEFAULT 1 COMMENT '1 = muncul di galeri selama tampil ke publik; 0 = hanya lewat tautan dan iframe',
  is_active             TINYINT(1)        NOT NULL DEFAULT 1,
  expires_at            DATETIME(3)       NULL,
  created_by            BIGINT UNSIGNED   NULL,
  created_at            DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at            DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_links_slug (slug),
  UNIQUE KEY uq_links_code (short_code),
  KEY ix_links_worksheet (worksheet_id),
  KEY ix_links_dashboard (dashboard_id),
  KEY ix_links_story (story_id),
  KEY ix_links_creator (created_by),
  CONSTRAINT fk_links_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE CASCADE,
  CONSTRAINT fk_links_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE,
  CONSTRAINT fk_links_story FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  CONSTRAINT fk_links_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_links_one CHECK ((worksheet_id IS NOT NULL) + (dashboard_id IS NOT NULL) + (story_id IS NOT NULL) = 1),
  CONSTRAINT ck_links_sizing CHECK (
    sizing_code = 'AUTO'
    OR (sizing_code = 'RATIO' AND COALESCE(ratio_width, 0) > 0 AND COALESCE(ratio_height, 0) > 0)
    OR (sizing_code = 'FIXED' AND COALESCE(height_px, 0) > 0)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Tautan berbagi dan pengaturan iframe';

CREATE TABLE IF NOT EXISTS usage_daily (
  usage_date      DATE            NOT NULL,
  share_link_id   BIGINT UNSIGNED NOT NULL,
  origin_host     VARCHAR(190)    NOT NULL DEFAULT '' COMMENT 'Situs tempat iframe dipasang. Tanpa IP dan identitas pengunjung',
  view_count      INT UNSIGNED    NOT NULL DEFAULT 0,
  download_count  INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (usage_date, share_link_id, origin_host),
  KEY ix_usage_link (share_link_id, usage_date),
  CONSTRAINT fk_usage_link FOREIGN KEY (share_link_id) REFERENCES share_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Jumlah dilihat dan diunduh per hari';

CREATE TABLE IF NOT EXISTS content_permissions (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        BIGINT UNSIGNED NOT NULL,
  dataset_id     BIGINT UNSIGNED NULL,
  worksheet_id   BIGINT UNSIGNED NULL,
  dashboard_id   BIGINT UNSIGNED NULL,
  story_id       BIGINT UNSIGNED NULL,
  access_level   VARCHAR(12)     NOT NULL DEFAULT 'VIEWER' COMMENT 'VIEWER|EDITOR',
  can_view_rows  TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = boleh membuka dan mengunduh tabel rinci dataset ini',
  purpose        VARCHAR(300)    NULL COMMENT 'Keperluan membuka tabel rinci',
  expires_at     DATETIME(3)     NULL COMMENT 'Batas waktu izin. Wajib diisi untuk tabel rinci; untuk izin lain boleh kosong',
  granted_by     BIGINT UNSIGNED NULL,
  granted_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_perm_dataset (dataset_id, user_id),
  UNIQUE KEY uq_perm_worksheet (worksheet_id, user_id),
  UNIQUE KEY uq_perm_dashboard (dashboard_id, user_id),
  UNIQUE KEY uq_perm_story (story_id, user_id),
  KEY ix_perm_user (user_id),
  KEY ix_perm_granter (granted_by),
  CONSTRAINT fk_perm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_perm_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_perm_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE CASCADE,
  CONSTRAINT fk_perm_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE,
  CONSTRAINT fk_perm_story FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  CONSTRAINT fk_perm_granter FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_perm_one CHECK ((dataset_id IS NOT NULL) + (worksheet_id IS NOT NULL) + (dashboard_id IS NOT NULL) + (story_id IS NOT NULL) = 1),
  CONSTRAINT ck_perm_rows CHECK (
    can_view_rows = 0
    OR (dataset_id IS NOT NULL AND COALESCE(CHAR_LENGTH(TRIM(purpose)), 0) >= 10 AND expires_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Izin khusus per orang. Izin tabel rinci wajib punya keperluan dan batas waktu';

CREATE TABLE IF NOT EXISTS bookmarks (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NOT NULL,
  worksheet_id  BIGINT UNSIGNED NULL,
  dashboard_id  BIGINT UNSIGNED NULL,
  name          VARCHAR(200)    NOT NULL,
  state_json    JSON            NOT NULL COMMENT 'Pilihan saringan yang disimpan',
  is_default    TINYINT(1)      NOT NULL DEFAULT 0,
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_bookmarks_user (user_id, created_at),
  KEY ix_bookmarks_worksheet (worksheet_id),
  KEY ix_bookmarks_dashboard (dashboard_id),
  CONSTRAINT fk_bookmarks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_bookmarks_worksheet FOREIGN KEY (worksheet_id) REFERENCES worksheets(id) ON DELETE CASCADE,
  CONSTRAINT fk_bookmarks_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE,
  CONSTRAINT ck_bookmarks_one CHECK ((worksheet_id IS NOT NULL) + (dashboard_id IS NOT NULL) = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Tampilan yang disimpan pengguna';

-- 6. SQL LAB ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saved_queries (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id   BIGINT UNSIGNED NOT NULL,
  connection_id  BIGINT UNSIGNED NOT NULL,
  title          VARCHAR(200)    NOT NULL,
  description    VARCHAR(500)    NULL,
  sql_text       MEDIUMTEXT      NOT NULL,
  is_shared      TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = terlihat oleh anggota ruang kerja',
  created_by     BIGINT UNSIGNED NULL,
  updated_by     BIGINT UNSIGNED NULL,
  created_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at     DATETIME(3)     NULL COMMENT 'Terisi = ada di Sampah',
  PRIMARY KEY (id),
  KEY ix_queries_workspace (workspace_id, deleted_at, updated_at),
  KEY ix_queries_connection (connection_id),
  KEY ix_queries_creator (created_by),
  KEY ix_queries_updater (updated_by),
  CONSTRAINT fk_queries_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  CONSTRAINT fk_queries_connection FOREIGN KEY (connection_id) REFERENCES data_connections(id) ON DELETE RESTRICT,
  CONSTRAINT fk_queries_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_queries_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Perintah SQL yang disimpan di SQL Lab';

CREATE TABLE IF NOT EXISTS query_runs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  saved_query_id  BIGINT UNSIGNED NULL,
  connection_id   BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NULL,
  sql_text        MEDIUMTEXT      NOT NULL,
  status_code     VARCHAR(12)     NOT NULL COMMENT 'OK|FAILED|TIMEOUT|REJECTED',
  row_count       INT UNSIGNED    NULL,
  duration_ms     INT UNSIGNED    NULL,
  error_message   VARCHAR(1000)   NULL,
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_runs_user (user_id, created_at),
  KEY ix_runs_query (saved_query_id),
  KEY ix_runs_connection (connection_id),
  KEY ix_runs_date (created_at),
  CONSTRAINT fk_runs_query FOREIGN KEY (saved_query_id) REFERENCES saved_queries(id) ON DELETE SET NULL,
  CONSTRAINT fk_runs_connection FOREIGN KEY (connection_id) REFERENCES data_connections(id) ON DELETE RESTRICT,
  CONSTRAINT fk_runs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Catatan perintah yang pernah dijalankan di SQL Lab';

-- 7. SISTEM -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS system_settings (
  setting_key  VARCHAR(120)    NOT NULL,
  value_json   JSON            NOT NULL,
  updated_by   BIGINT UNSIGNED NULL,
  updated_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (setting_key),
  KEY ix_sysset_actor (updated_by),
  CONSTRAINT fk_sysset_actor FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Pengaturan website, mis. saklar utama halaman publik dan situs yang boleh memasang iframe';

CREATE TABLE IF NOT EXISTS audit_logs (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id     BIGINT UNSIGNED NULL,
  actor_id         BIGINT UNSIGNED NULL,
  entity_type      VARCHAR(100)    NOT NULL COMMENT 'user|dataset|worksheet|dashboard|story|share_link',
  entity_id        BIGINT UNSIGNED NOT NULL,
  action_code      VARCHAR(100)    NOT NULL COMMENT 'CREATE|UPDATE|DELETE|RESTORE|PUBLISH|REQUEST_PUBLIC|PUBLIC_ON|PUBLIC_OFF|VIEW_ROWS|EXPORT|LOGIN',
  old_values_json  JSON            NULL,
  new_values_json  JSON            NULL COMMENT 'Untuk VIEW_ROWS dan EXPORT: saringan dan jumlah barisnya',
  request_id       VARCHAR(100)    NULL,
  client_ip        VARCHAR(45)     NULL,
  created_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_audit_entity (entity_type, entity_id, created_at),
  KEY ix_audit_workspace_date (workspace_id, created_at),
  KEY ix_audit_actor (actor_id, created_at),
  CONSTRAINT fk_audit_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE SET NULL,
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Siapa mengubah, membuka, atau mengunduh apa, dan kapan';

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(100) NOT NULL COMMENT 'Nama berkas migrasi tanpa .sql',
  checksum    CHAR(64)     NOT NULL COMMENT 'SHA-256 berkas; berkas yang berubah ditolak',
  applied_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  applied_by  VARCHAR(100) NULL,
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Perubahan susunan tabel yang sudah diterapkan';
