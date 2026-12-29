# Rules for the Look, Texts and Privacy

Dashboards are read by the public and by leaders. These rules make every dashboard feel like one family.

## Titles and Texts

- Titles, page names and labels use title capitals. Indonesian follows PUEBI: every word starts with a capital, except
  small words such as di, ke, dari, pada, untuk, dengan, dan, atau, yang and per when they are not first. Examples:
  "Lowongan Kerja per Provinsi", "Pencari Kerja Menurut Pendidikan".
- English uses Title Case: "Job Vacancies by Province".
- Always fill in `title_en`, `subtitle_en`, `text_en` and every other `_en` setting in use.
- Short, factual sentences, with terms that are common in Indonesia. No filler and no emoji.
- A chart's title says what is counted and how it is split. Units go in the title, the subtitle or `format` (for example
  `"suffix": " orang"`), never inside the figure.

## Colours

- Choose one colour set for the dashboard in `theme.palette`. Charts need no `style.palette`, so they follow the
  dashboard.
- The first eight colours of that set are used in their order. Colour follows the name: the same member, such as
  Laki-laki (men), has the same colour in every chart of the page.
- Use `style.colors` only when the colour means something, for example fixed colours for men and women.
- One chart uses one axis of figures, except Columns and Lines, which compares two units on purpose.

The colour sets (`palette`):

{{palettes}}

## Figures and Data

- No data is not zero. Do not add filters or formulas that turn empty into 0, unless it really means zero.
- The source and the "Data as of" date show by themselves under the dashboard, from the dataset's settings. Do not
  repeat the source or the date in a text, since a text is not updated with the data.
- Every chart has a table behind it (View Table). A `TABLE` chart is for when the exact figures matter.
- Sort categories by figure (`"by": "VALUE"`) when their size is compared; by name or time when the order means
  something, such as months or levels of education.

## Privacy

- Data about people (marked About People in 01-datasets-and-columns.md) is masked: groups of fewer than 10 people show no figure, unless
  an administrator switched on Exact Figures Without Masking for that dataset. Never split groups to make small figures
  appear.
- A detail-row table (`ROWS`) of data about people never goes public. Never set `public_rows: true` for such data.
- Only datasets classified TERBUKA (open) can go public. Dashboards of TERBATAS (limited) or TERTUTUP (closed) data can
  still be made for the members of the workspace.

## Page Layout

- The usual order: filters on top, then Key Figures side by side (3 × 4 each, four in a row), then the main chart, then
  the details and tables.
- Boxes side by side have the same height, and a full row fills 12 columns without gaps.
- One page, one message. When there is a lot, split it over several pages.
