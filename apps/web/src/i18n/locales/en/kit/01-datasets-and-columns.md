# Datasets of the Workspace {{workspace}}

This list was made by the application on {{date}} WIB. Only datasets ready for use (Ready) are listed. The data itself
is not included; only names, columns and their rules.

How to use it in a file:

- Write every dataset used under `datasets` with the suggested key, and fill in `name` exactly as the dataset's name.
  That name is how the dataset is matched on import.
- Columns are written by their key (the Key column of the tables). A column of another, linked dataset is written
  `dataset-key.column-key`.
- Columns with the role Category go in `dims`, `series` and filters. Columns with the role Figure go in `measures`.
- Calculated columns already exist in the dataset; their formula is written only as information. New calculated columns
  are made by an editor on the dataset page, not in the file.

{{datasets}}
