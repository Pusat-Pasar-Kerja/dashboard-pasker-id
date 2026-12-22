-- Angka tepat untuk data orang, keputusan Pemilik 22 Desember 2026: dashboard pencari kerja boleh
-- menampilkan angka persis seperti di Tableau, juga kelompok berisi 1 sampai 9 orang, di halaman
-- publik maupun untuk yang login. Hanya Admin yang bisa menyalakannya, dan setiap perubahannya
-- tercatat. Bawaannya mati, jadi data orang lain tetap dibulatkan dan kelompok kecilnya tetap
-- disembunyikan. Tabel baris rinci tidak terpengaruh: Tingkat 1 tetap melihat kelompok berisi
-- paling sedikit 10 orang, dan data orang tetap tidak pernah tampil sebagai baris ke publik.
-- Exact figures for data about people, decided by the owner on 22 December 2026: an admin may
-- show a dataset's figures as they are, small groups included, to visitors and members alike.
-- Off by default; detail rows keep their own protection.

ALTER TABLE datasets
  ADD COLUMN IF NOT EXISTS exact_people TINYINT(1) NOT NULL DEFAULT 0
    COMMENT 'Data orang: 1 = angka tepat tanpa pembulatan dan tanpa menyembunyikan kelompok kecil'
    CHECK (exact_people IN (0, 1))
    AFTER min_cell_size;
