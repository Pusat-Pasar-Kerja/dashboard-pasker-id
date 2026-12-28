-- Keterangan kolom untuk pembaca, keputusan Pemilik 28 Desember 2026: keterangan yang ditulis
-- penyunting tampil di tanda (i) halaman publik hanya bila "Tampilkan ke Pembaca" dinyalakan untuk
-- kolom itu. Bawaannya mati, jadi halaman publik tidak berubah sampai penyunting menyalakannya.
-- Column descriptions for readers, decided by the owner on 28 December 2026: an editor's
-- description shows behind the (i) of public pages only once "Tampilkan ke Pembaca" is switched on
-- for that column. Off by default, so public pages stay as they are until then.

ALTER TABLE dataset_fields
  ADD COLUMN IF NOT EXISTS description_public TINYINT(1) NOT NULL DEFAULT 0
    COMMENT 'Keterangan tampil ke pembaca halaman publik; 0 = hanya untuk penyunting'
    AFTER description_en;
