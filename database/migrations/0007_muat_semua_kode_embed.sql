-- Pilihan Muat Semua untuk kode embed, keputusan Pemilik 28 Desember 2026: pengelola website memilih
-- apakah isi yang lebih tinggi dari bingkainya bisa digulir (bawaan, seperti sebelumnya) atau
-- diperkecil seluruhnya sampai terlihat tanpa gulir, termasuk tulisannya. Pilihannya disimpan per
-- tautan, jadi iframe yang sudah terpasang ikut berubah tanpa mengganti kodenya.
-- The Fit All choice for embed codes, decided by the owner on 28 December 2026: content taller
-- than its frame either scrolls (the default, as before) or is shrunk, text included, until all
-- of it shows. Stored per link, so frames already on other websites follow without new code.

ALTER TABLE share_links
  ADD COLUMN IF NOT EXISTS fit_code VARCHAR(8) NOT NULL DEFAULT 'SCROLL'
    COMMENT 'Isi yang lebih tinggi dari bingkai: SCROLL = bisa digulir; FIT = diperkecil sampai muat semua'
    CHECK (fit_code IN ('SCROLL', 'FIT'))
    AFTER max_height_px;
