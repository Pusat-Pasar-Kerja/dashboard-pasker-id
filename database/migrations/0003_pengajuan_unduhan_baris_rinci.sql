-- Unduhan baris rinci selalu lewat pengajuan yang disetujui Admin, tanpa batas jumlah baris.
-- Pengajuan mencatat filter, jumlah baris, dan keperluannya. Setelah disetujui, berkasnya dibuat di
-- latar belakang dan dikompres; hanya pengaju yang bisa mengunduh, setiap unduhan dicatat, dan
-- berkasnya dihapus otomatis tujuh hari setelah siap. Nama dan NIK asli hanya ikut bila Admin
-- mencentangnya untuk pengaju yang memegang Tingkat 2.
-- Downloads of detail rows always go through a request an administrator approves, with no row
-- limit. The file is built in the background, compressed, downloaded only by the requester (every
-- download logged) and removed seven days after it is ready.

CREATE TABLE IF NOT EXISTS row_requests (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  dataset_id      BIGINT UNSIGNED NOT NULL,
  requested_by    BIGINT UNSIGNED NOT NULL,
  purpose         VARCHAR(300)    NOT NULL COMMENT 'Keperluan, satu kalimat',
  origin          VARCHAR(200)    NULL COMMENT 'Tempat pengajuan dibuat, mis. judul dashboard',
  filters_json    JSON            NOT NULL COMMENT 'Filter yang dipakai saat mengajukan',
  filters_text    VARCHAR(2000)   NULL COMMENT 'Filter dalam kata-kata, untuk Admin',
  level_code      VARCHAR(12)     NOT NULL COMMENT 'MASKED|FULL: tingkat izin pengaju saat mengajukan',
  row_count       BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Jumlah baris saat mengajukan',
  status_code     VARCHAR(12)     NOT NULL DEFAULT 'WAITING' COMMENT 'WAITING|REJECTED|CANCELLED|BUILDING|READY|FAILED|EXPIRED',
  real_identity   TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = nama dan NIK asli disertakan (dicentang Admin, hanya untuk Tingkat 2)',
  decided_by      BIGINT UNSIGNED NULL,
  decided_at      DATETIME(3)     NULL,
  decision_note   VARCHAR(300)    NULL,
  object_key      VARCHAR(255)    NULL COMMENT 'Berkas CSV terkompres di penyimpanan privat',
  file_bytes      BIGINT UNSIGNED NULL,
  ready_at        DATETIME(3)     NULL,
  expires_at      DATETIME(3)     NULL COMMENT 'Berkas dihapus otomatis tujuh hari setelah siap',
  error_message   VARCHAR(500)    NULL,
  download_count  INT UNSIGNED    NOT NULL DEFAULT 0,
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_rowreq_workspace (workspace_id, status_code, created_at),
  KEY ix_rowreq_dataset (dataset_id, created_at),
  KEY ix_rowreq_requester (requested_by, created_at),
  KEY ix_rowreq_status (status_code, expires_at),
  KEY ix_rowreq_decider (decided_by),
  CONSTRAINT fk_rowreq_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_rowreq_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_rowreq_requester FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_rowreq_decider FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT ck_rowreq_status CHECK (
    status_code IN ('WAITING', 'REJECTED', 'CANCELLED', 'BUILDING', 'READY', 'FAILED', 'EXPIRED')
  ),
  CONSTRAINT ck_rowreq_level CHECK (level_code IN ('MASKED', 'FULL')),
  CONSTRAINT ck_rowreq_purpose CHECK (CHAR_LENGTH(TRIM(purpose)) >= 10),
  CONSTRAINT ck_rowreq_identity CHECK (real_identity = 0 OR level_code = 'FULL')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Pengajuan unduhan baris rinci';
