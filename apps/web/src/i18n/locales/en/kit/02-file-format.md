# The Shape of a Dashboard File

An import file is one JSON file (UTF-8) in the `dashboard-pasker-id` format version 1. It is only read, never run. Every
part is checked with the same rules as a save in the editor.

## Main Parts

| Setting       | Holds                                                                              |
| ------------- | ---------------------------------------------------------------------------------- |
| `format`      | Always `"dashboard-pasker-id"`.                                                    |
| `version`     | Always `1`.                                                                        |
| `kind`        | `"DASHBOARD"` for a dashboard, `"WORKSHEET"` for one chart, `"STORY"` for a story. |
| `root`        | The key of the main dashboard (or chart, or story) in the file.                    |
| `exported_at` | May be `null`.                                                                     |
| `datasets`    | The datasets used, each under a key of the file.                                   |
| `worksheets`  | Charts, each under a key of the file.                                              |
| `dashboards`  | Dashboards, each under a key of the file.                                          |
| `stories`     | Stories; may be `{}`.                                                              |
| `pictures`    | Pictures; leave `{}` in a new file. In a downloaded file, copy it as it is.        |

## Keys

- Keys use small letters, digits and dashes, at most 40 characters, for example `vacancies-by-province`.
- Page keys and box keys (`config.key`) of one dashboard may not be used twice.
- Every `*_id` setting holds a key of the file, not a number: `dataset_id` a dataset key, `worksheet_id` a chart key,
  `file_id` and `banner_file_id` a picture key. So does `dataset` of a filter and of a detail-row table.
- Columns are written by their key from 01-datasets-and-columns.md: `"provinsi"` for a column of the chart's own dataset, or
  `"wilayah.nama"` for a column of another dataset that is linked.

## Datasets (`datasets`)

```json
"lowongan-kerja": {
  "name": "The dataset name exactly as in 01-datasets-and-columns.md",
  "name_en": null,
  "source_kind": "TABLE",
  "table": null,
  "fields": {
    "provinsi": { "label": "Provinsi", "label_en": "Province", "type": "TEXT", "role": "DIMENSION" }
  }
}
```

- `name` must be exactly the dataset's name; that name is how the dataset is matched on import.
- `source_kind` is copied from 01-datasets-and-columns.md. `table` is `null`.
- `fields` lists the columns used, copied from 01-datasets-and-columns.md: label, type (`type`) and role (`role`).

## Charts (`worksheets`)

| Setting                             | Holds                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `title`, `title_en`                 | The chart's title (required) and its English title.                        |
| `subtitle`, `note`, and their `_en` | The line under the title and a note; may be `null`.                        |
| `dataset_id`                        | The key of the dataset in `datasets`.                                      |
| `chart_type`                        | One of the types in 03-charts-and-formulas.md.                             |
| `query`                             | What is counted: `dims`, `series`, `measures`, `filters`, `sort`, `limit`. |
| `style`                             | The look; `{}` follows the house style.                                    |

The `query`:

- `dims`: categories, at most 4, for example `[{ "field": "provinsi" }]`. A date column takes a `grain`: `YEAR`,
  `QUARTER`, `MONTH`, `WEEK`, `DAY`, `MONTH_OF_YEAR` (January to December), `DAY_OF_WEEK` (Monday to Sunday), or `AUTO`
  (months or years, following the dates a reader picks).
- `series`: one column that splits the figures into colours, or `null`.
- `measures`: figures, for example `{ "field": "jumlah", "agg": "SUM" }`. `"field": null` with `"agg": "COUNT"` is the
  number of rows. `calc` picks Show As, for example `"PERCENT_OF_TOTAL"`.
- `filters`: fixed filters that always apply to this chart, for example
  `{ "field": "tahun", "op": "IN", "values": ["2026"] }`. Filters for readers are placed on the dashboard.
- `sort`: `{ "by": "VALUE", "dir": "DESC" }` sorts from the largest figure.
- `limit`: `{ "count": 10 }` shows the top 10; `"other": true` adds the rest up as "Lainnya" (Other).

## Dashboards (`dashboards`)

- Main settings: `title`, `title_en`, `description`, `description_en`, `theme` (for example `{ "palette": "PASKER" }`),
  and `pages`.
- `pages` holds 1 to 20 pages:
  `{ "key": "ringkasan", "title": "Ringkasan", "title_en": "Summary", "items": [ ... ] }`.
- Every box in `items`:
  `{ "type": "WORKSHEET", "worksheet_id": "chart-key", "file_id": null, "config": { "key": "box-1" },
"layout": { "lg": { "x": 0, "y": 0, "w": 6, "h": 9 } } }`.
- The canvas is 12 columns wide, and `x + w` is at most 12. Heights count in rows; one row is 32 pixels. Tablets and
  phones arrange themselves, so `lg` is enough.
- Usual starting sizes (width × height): Key Figure 3 × 4, chart 6 × 9, table 12 × 9, filter 3 × 2, text 12 × 2,
  picture 4 × 6, detail-row table 12 × 14.

Kinds of box (`type`):

| Kind        | Required                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `WORKSHEET` | `worksheet_id`. `config.click: true` makes a click on the chart filter the page.                                                        |
| `FILTER`    | `config.control` and `config.targets`, for example `[{ "dataset": "lowongan-kerja", "field": "provinsi" }]`.                            |
| `TEXT`      | `config.text` and `config.text_en`, in a small writing style: `# Heading`, `- item`, `**bold**`, `*italic*`, `[text](https://address)`. |
| `IMAGE`     | `file_id`, the key of a picture in `pictures`.                                                                                          |
| `BUTTON`    | `config.action`: `LINK` with `url`, `PAGE` with `page`, `RESET`, or `DOWNLOAD`.                                                         |
| `ROWS`      | `config.dataset`; a table of detail rows.                                                                                               |

## An Example Ready to Import

{{exampleNote}}

{{example}}

## JSON Schemas

These schemas are made from the rules the import uses. Inside a file, every setting that the schema shows as an id holds
a key of the file or a column key.

### Chart (each entry of `worksheets`)

```json
{{worksheetSchema}}
```

### Dashboard (each entry of `dashboards`)

```json
{{dashboardSchema}}
```

### Story (each entry of `stories`)

```json
{{storySchema}}
```
