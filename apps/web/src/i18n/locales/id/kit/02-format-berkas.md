# Bentuk Berkas Dashboard

Berkas impor adalah satu berkas JSON (UTF-8) berbentuk `dashboard-pasker-id` versi 1. Isinya hanya dibaca, tidak pernah
dijalankan. Setiap bagian diperiksa dengan aturan yang sama seperti saat menyimpan di penyunting.

## Bagian Utama

| Isian         | Isi                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------- |
| `format`      | Selalu `"dashboard-pasker-id"`.                                                              |
| `version`     | Selalu `1`.                                                                                  |
| `kind`        | `"DASHBOARD"` untuk dashboard, `"WORKSHEET"` untuk satu grafik, `"STORY"` untuk cerita data. |
| `root`        | Kunci dashboard (atau grafik, atau cerita) utama di dalam berkas.                            |
| `exported_at` | Boleh `null`.                                                                                |
| `datasets`    | Data yang dipakai, masing-masing dengan kunci berkas.                                        |
| `worksheets`  | Grafik, masing-masing dengan kunci berkas.                                                   |
| `dashboards`  | Dashboard, masing-masing dengan kunci berkas.                                                |
| `stories`     | Cerita data; boleh `{}`.                                                                     |
| `pictures`    | Gambar; untuk berkas baru biarkan `{}`. Pada berkas yang diunduh, salin apa adanya.          |

## Kunci

- Kunci memakai huruf kecil, angka, dan tanda hubung, paling panjang 40 huruf, misalnya `lowongan-per-provinsi`.
- Kunci halaman dan kunci kotak (`config.key`) di satu dashboard tidak boleh dipakai dua kali.
- Setiap isian `*_id` berisi kunci berkas, bukan angka: `dataset_id` berisi kunci data, `worksheet_id` kunci grafik,
  `file_id` dan `banner_file_id` kunci gambar. Begitu juga `dataset` pada filter dan tabel baris rinci.
- Kolom ditulis dengan kuncinya dari 01-data-dan-kolom.md: `"provinsi"` untuk kolom data grafik itu sendiri, atau
  `"wilayah.nama"` untuk kolom data lain yang terhubung.

## Data (`datasets`)

```json
"lowongan-kerja": {
  "name": "Nama data persis seperti di 01-data-dan-kolom.md",
  "name_en": null,
  "source_kind": "TABLE",
  "table": null,
  "fields": {
    "provinsi": { "label": "Provinsi", "label_en": "Province", "type": "TEXT", "role": "DIMENSION" }
  }
}
```

- `name` harus sama persis dengan nama datanya; dengan nama itulah data dicocokkan saat impor.
- `source_kind` disalin dari 01-data-dan-kolom.md. `table` diisi `null`.
- `fields` mendaftar kolom yang dipakai, disalin dari 01-data-dan-kolom.md: label, jenis (`type`), dan peran (`role`).

## Grafik (`worksheets`)

| Isian                               | Isi                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `title`, `title_en`                 | Judul grafik (wajib) dan judul bahasa Inggrisnya.                        |
| `subtitle`, `note`, dan versi `_en` | Keterangan di bawah judul dan catatan; boleh `null`.                     |
| `dataset_id`                        | Kunci data di `datasets`.                                                |
| `chart_type`                        | Salah satu jenis di 03-grafik-dan-rumus.md.                              |
| `query`                             | Yang dihitung: `dims`, `series`, `measures`, `filters`, `sort`, `limit`. |
| `style`                             | Tampilan; `{}` berarti mengikuti gaya bawaan.                            |

Isi `query`:

- `dims`: kategori, paling banyak 4, misalnya `[{ "field": "provinsi" }]`. Kolom tanggal memberi `grain`: `YEAR`,
  `QUARTER`, `MONTH`, `WEEK`, `DAY`, `MONTH_OF_YEAR` (Januari sampai Desember), `DAY_OF_WEEK` (Senin sampai Minggu),
  atau `AUTO` (bulan atau tahun, mengikuti tanggal yang dipilih pembaca).
- `series`: satu kolom yang membagi angka menjadi warna, atau `null`.
- `measures`: angka, misalnya `{ "field": "jumlah", "agg": "SUM" }`. `"field": null` dengan `"agg": "COUNT"` berarti
  banyaknya baris. `calc` memilih Tampilkan sebagai, misalnya `"PERCENT_OF_TOTAL"`.
- `filters`: filter tetap yang selalu berlaku di grafik ini, misalnya
  `{ "field": "tahun", "op": "IN", "values": ["2026"] }`. Filter untuk pembaca dipasang di dashboard.
- `sort`: `{ "by": "VALUE", "dir": "DESC" }` mengurutkan dari angka terbesar.
- `limit`: `{ "count": 10 }` menampilkan 10 teratas; `"other": true` menggabungkan sisanya menjadi "Lainnya".

## Dashboard (`dashboards`)

- Isian utama: `title`, `title_en`, `description`, `description_en`, `theme` (misalnya `{ "palette": "PASKER" }`), dan
  `pages`.
- `pages` berisi 1 sampai 20 halaman:
  `{ "key": "ringkasan", "title": "Ringkasan", "title_en": "Summary", "items": [ ... ] }`.
- Setiap kotak di `items`:
  `{ "type": "WORKSHEET", "worksheet_id": "kunci-grafik", "file_id": null, "config": { "key": "kotak-1" },
"layout": { "lg": { "x": 0, "y": 0, "w": 6, "h": 9 } } }`.
- Kanvas lebarnya 12 kolom, dan `x + w` paling besar 12. Tinggi dihitung dalam baris; satu baris 32 piksel. Tablet dan
  HP menyusun sendiri, jadi cukup isi `lg`.
- Ukuran awal yang lazim (lebar × tinggi): Angka Kunci 3 × 4, grafik 6 × 9, tabel 12 × 9, filter 3 × 2, teks 12 × 2,
  gambar 4 × 6, tabel baris rinci 12 × 14.

Jenis kotak (`type`):

| Jenis       | Wajib diisi                                                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `WORKSHEET` | `worksheet_id`. `config.click: true` membuat klik pada grafik menyaring isi halaman.                                                      |
| `FILTER`    | `config.control` dan `config.targets`, misalnya `[{ "dataset": "lowongan-kerja", "field": "provinsi" }]`.                                 |
| `TEXT`      | `config.text` dan `config.text_en`, dengan tulisan sederhana: `# Judul`, `- butir`, `**tebal**`, `*miring*`, `[tulisan](https://alamat)`. |
| `IMAGE`     | `file_id`, kunci gambar di `pictures`.                                                                                                    |
| `BUTTON`    | `config.action`: `LINK` dengan `url`, `PAGE` dengan `page`, `RESET`, atau `DOWNLOAD`.                                                     |
| `ROWS`      | `config.dataset`; tabel baris rinci.                                                                                                      |

## Contoh Siap Impor

{{exampleNote}}

{{example}}

## Skema JSON

Skema ini dibuat dari aturan yang dipakai saat impor. Di dalam berkas, setiap isian yang di skema berbentuk id berisi
kunci berkas atau kunci kolom.

### Grafik (setiap isi `worksheets`)

```json
{{worksheetSchema}}
```

### Dashboard (setiap isi `dashboards`)

```json
{{dashboardSchema}}
```

### Cerita Data (setiap isi `stories`)

```json
{{storySchema}}
```
