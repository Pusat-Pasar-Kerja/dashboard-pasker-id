-- Sel yang tidak terbaca sebagai angka atau tanggal saat data dimuat, per kolom. Bila sebuah
-- kolom yang tadinya terbaca utuh mulai kehilangan sel, cuplikan baru ditahan (HELD) dan data
-- lama tetap dipakai sampai penyunting memilih Pakai atau Buang.
-- Cells that could not be read as a number or a date, per column. When a column that read every
-- cell starts losing some, the new copy is held and the old data stays until an editor decides.

ALTER TABLE dataset_snapshots
  ADD COLUMN IF NOT EXISTS lost_cells_json JSON NULL
    COMMENT 'Kolom yang selnya tidak terbaca: [{"field_key","label","cells","examples"}]; kosong = cuplikan lama'
    AFTER row_change_percent;
