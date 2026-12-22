-- Dua tingkat izin tabel rinci. Tingkat 1 (MASKED, "Lihat Baris Rinci"): baris tentang orang
-- disamarkan sampai setiap baris mewakili paling sedikit sepuluh orang, tanpa nama dan NIK.
-- Tingkat 2 (FULL, "Buka Data Orang"): baris utuh; nama dan NIK tetap tertutup sampai dibuka, dan
-- setiap pembukaan dicatat. Izin yang sudah ada tetap Tingkat 1.
-- Two levels of permission for detail rows. Level 1 masks rows about people until each looks like
-- at least ten people. Level 2 shows whole rows; names and NIK stay closed until opened, which is
-- logged. Existing permissions stay level 1.

ALTER TABLE content_permissions
  ADD COLUMN IF NOT EXISTS row_level_code VARCHAR(12) NOT NULL DEFAULT 'MASKED'
    COMMENT 'Tabel rinci: MASKED = Tingkat 1 (disamarkan); FULL = Tingkat 2 (utuh, nama dan NIK bisa dibuka)'
    CHECK (row_level_code IN ('MASKED', 'FULL'))
    AFTER can_view_rows;

-- Tabel sumber yang terlalu besar untuk memori: baris rincinya dibaca langsung dari tabel itu,
-- halaman demi halaman. Angka di grafik tetap dari ringkasan dataset.
-- Source tables too large for memory: their detail rows are read from that table page by page.
-- The figures of the charts still come from the dataset's summary.

ALTER TABLE datasets
  ADD COLUMN IF NOT EXISTS live_rows_json JSON NULL
    COMMENT 'Baris rinci langsung dari tabel sumber: {"table","key","identity":[kolom nama/NIK]}; kosong = dari cuplikan'
    AFTER mask_order_json;
