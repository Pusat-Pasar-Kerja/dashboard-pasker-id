# Charts, Ways to Count, Filters and Formulas

## Chart Types (`chart_type`)

The Categories column gives how many entries `dims` holds, Colours gives `series`, and Figures gives how many entries
`measures` holds. With a `series`, a chart may have one figure only, except the Scatter Chart.

{{chartTypes}}

Notes:

- A Key Figure shows one large figure. With one date category it can compare with the period before
  (`style.kpi.compare`) and show a small line (`style.kpi.spark`).
- Columns and Lines gives each figure its own shape: `"mark": "BAR"`, `"LINE"` or `"AREA"`, and its axis: `"axis": "LEFT"`
  or `"RIGHT"`.
- A Region Map needs a column holding names or codes of provinces or regencies and cities. `style.map_level` is
  `PROVINCE` or `REGENCY`.
- Scatter Chart: the first figure runs across, the second up, and the third sets the size of the dots.

## Ways to Count (`agg`)

{{aggregations}}

## Show As (`calc`)

{{calculations}}

## Filters for Readers

A filter is placed as a `FILTER` box on the dashboard. `config.targets` names the column filtered in each dataset; one
filter may filter several datasets at once when the column is the same, such as the year.

{{controls}}

- `config.multiple: true` lets readers pick more than one.
- `config.default` holds the first choice, for example `{ "values": ["2026"] }`.
- `config.all_pages: true` makes the filter apply on every page.
- `config.reference_choice: true` shows the **Reference Date** choice (Data Date or Today) under the filter, for columns
  that use `TANGGAL_ACUAN()`.

## Fixed Filter Operations (`op`)

- `IN` and `NOT_IN`: in or not in the list `values`.
- `BETWEEN`, `GTE`, `LTE`: numbers or dates (`YYYY-MM-DD`) with `from` and `to`.
- `CONTAINS`: holds the text in `values`.
- `LAST`: the newest periods, `count` of them, with a `grain`.
- `IS_NULL` and `NOT_NULL`: empty or filled.

## Formulas of Calculated Columns

Calculated columns are made by an editor on the dataset page (**Add Calculated Column**) or with **Create a Filter with
a Formula** in the dashboard editor. An import file cannot make new columns. When a dashboard needs a new column, write
the proposed formula outside the code block so an editor can make it first.

- Column names go between square brackets: `[lamaran]`.
- Decimals use a dot, and the parts of a function are separated by commas: `ROUND([upah] / 1000000, 1)`.
- Text goes between quotes: `IF([status] = "Aktif", 1, 0)`.
- Comparisons: `=`, `<>`, `<`, `<=`, `>`, `>=`. Joining: `AND`, `OR`, `NOT`. Arithmetic: `+`, `-`, `*`, `/`.
- `HARI_INI()` is the same as `TODAY()`, and `TANGGAL_ACUAN()` the same as `REFERENCE_DATE()`.

{{functions}}
