-- ============================================================================
-- DASHBOARD PASKER ID - LANGKAH 2: PEMERIKSAAN (HANYA MEMBACA)
-- Aman dijalankan kapan saja. Hasilnya satu tabel; setiap baris harus bertanda OK.
-- Akun aplikasi bertanda BELUM DIBUAT sampai langkah 3 dijalankan; itu wajar.
-- Bila muncul pesan bahwa tabelnya tidak ada, jalankan langkah 1 dulu.
-- ============================================================================

SELECT 'Jumlah tabel (33)' AS pemeriksaan,
       IF(COUNT(*) >= 33, 'OK', CONCAT('PERIKSA: baru ada ', COUNT(*), ' tabel, ulangi langkah 1')) AS hasil
FROM information_schema.tables
WHERE table_schema = 'dashboard' AND table_type = 'BASE TABLE'
UNION ALL
SELECT 'Susunan tabel versi terbaru',
       IF(SUM(table_name IN ('lowongan', 'pencaker_ringkas', 'pencaker_rincian', 'pencaker_kelompok')) = 0
          AND SUM(CONCAT(table_name, '.', column_name) IN (
                'datasets.is_people', 'datasets.mask_order_json', 'datasets.source_file_id',
                'dashboards.thumbnail_file_id', 'stories.thumbnail_file_id',
                'share_links.is_listed', 'publish_requests.is_pending')) = 7,
          'OK', 'PERIKSA: versi lama. Selama belum ada isinya, hapus database dashboard lalu ulangi langkah 1')
FROM information_schema.columns
WHERE table_schema = 'dashboard'
UNION ALL
SELECT 'Mesin dan huruf',
       IF(COUNT(*) = 0, 'OK', CONCAT('PERIKSA: ', GROUP_CONCAT(table_name SEPARATOR ', ')))
FROM information_schema.tables
WHERE table_schema = 'dashboard'
  AND table_type = 'BASE TABLE'
  AND (engine <> 'InnoDB' OR table_collation <> 'utf8mb4_general_ci')
UNION ALL
SELECT 'Yang tampil ke publik hanya memakai data TERBUKA',
       IF(COUNT(*) = 0, 'OK', CONCAT('PERIKSA: ', COUNT(*), ' grafik memakai data selain TERBUKA'))
FROM dashboard.worksheets w
JOIN dashboard.datasets d ON d.id = w.dataset_id
WHERE d.classification_code <> 'TERBUKA'
  AND (
    w.visibility_code = 'PUBLIC'
    OR w.id IN (
      SELECT i.worksheet_id
      FROM dashboard.dashboard_items i
      JOIN dashboard.dashboard_pages p ON p.id = i.page_id
      JOIN dashboard.dashboards b ON b.id = p.dashboard_id
      LEFT JOIN dashboard.story_slides s ON s.dashboard_id = b.id
      LEFT JOIN dashboard.stories c ON c.id = s.story_id
      WHERE i.worksheet_id IS NOT NULL
        AND (b.visibility_code = 'PUBLIC' OR c.visibility_code = 'PUBLIC')
    )
    OR w.id IN (
      SELECT s.worksheet_id
      FROM dashboard.story_slides s
      JOIN dashboard.stories c ON c.id = s.story_id
      WHERE s.worksheet_id IS NOT NULL AND c.visibility_code = 'PUBLIC'
    )
  )
UNION ALL
SELECT 'Hak akun dashboard_app',
       CASE
         WHEN ada = 0 THEN 'BELUM DIBUAT'
         WHEN bebas > 0 THEN 'PERIKSA: akunnya bisa masuk dari mana saja. Hapus akunnya, lalu ulangi langkah 3'
         WHEN hak_server = 0 AND hak = 'dashboard: DELETE, dashboard: INSERT, dashboard: SELECT, dashboard: UPDATE' THEN 'OK'
         ELSE 'PERIKSA: haknya harus SELECT, INSERT, UPDATE, dan DELETE di database dashboard saja'
       END
FROM (
  SELECT
    (SELECT COUNT(*) FROM information_schema.user_privileges
      WHERE grantee LIKE '%dashboard_app%') AS ada,
    (SELECT COUNT(*) FROM information_schema.user_privileges
      WHERE grantee LIKE '%dashboard_app%' AND RIGHT(grantee, 4) = CONCAT('@', QUOTE('%'))) AS bebas,
    (SELECT COUNT(*) FROM information_schema.user_privileges
      WHERE grantee LIKE '%dashboard_app%' AND privilege_type <> 'USAGE') AS hak_server,
    (SELECT GROUP_CONCAT(DISTINCT table_schema, ': ', privilege_type ORDER BY table_schema, privilege_type SEPARATOR ', ')
       FROM information_schema.schema_privileges
      WHERE grantee LIKE '%dashboard_app%') AS hak
) AS a;
