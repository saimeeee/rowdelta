# RowDelta

Compare two CSV snapshots by invoice ID, SKU, or a composite key. Review added and removed records, see the old and new value of each changed field, and find the source lines behind duplicate IDs. The browser workspace and CLI use the same comparison engine.

[Open the workspace](https://saimeeee.github.io/rowdelta/) · [Download the offline ZIP](https://github.com/saimeeee/rowdelta/releases/latest/download/rowdelta.zip) · [简体中文](README.zh-CN.md)

![RowDelta comparing two inventory snapshots, with key selection, counts and cell-level differences](docs/workspace.png)

## Review a recurring export

1. Open the workspace in a current desktop or mobile browser. For a fully offline copy, extract the ZIP and open `rowdelta/index.html` directly.
2. Explore the preloaded inventory example. Click **Reset** to start with empty slots, then select or drop your earlier and later exports. Each slot has its own delimiter setting.
3. Choose the column that uniquely identifies a row in both snapshots. Select multiple columns for identities such as `store_id` + `sku`. Ignore housekeeping columns such as `exported_at` if they change on every run.
4. Open a record for the before and after values. Use the status counts, search and **All records** to narrow your review. **Export report** saves the full comparison in JSON or CSV, including records outside the current view.

The sample has 2 additions, 1 removal, 3 updated SKUs and 6 unchanged SKUs. For `00124`, quantity moves from `17` to `0` and status from `Active` to `Backordered`. Sorting the source sheets differently has no effect.

## Run the same check from a terminal

Node.js 18 or newer runs the CLI directly. No dependency installation is required.

```sh
node cli.js examples/inventory-before.csv examples/inventory-after.csv --key sku
node cli.js examples/audit-before.csv examples/audit-after.csv --key id --format json --output audit.json
node cli.js last-week.tsv this-week.csv --key store_id --key sku --ignore exported_at --changes-only --format csv --output changes.csv
```

| Option | Effect |
| --- | --- |
| `--key NAME` | Required. Repeat to use a composite key. |
| `--ignore NAME` | Repeat to exclude volatile non-key columns from data and schema comparisons. The name must occur in at least one file. |
| `--before-delimiter KIND`, `--after-delimiter KIND` | `auto`, `comma`, `tab`, `semicolon`, or `pipe`. The two files may use different delimiters. |
| `--format summary\|json\|csv` | Prints a summary by default. JSON and CSV are machine-readable exports. |
| `--output FILE` | Create a new UTF-8 file. An existing path produces an error. Defaults to standard output. |
| `--changes-only` | Omit unchanged groups from JSON and CSV. JSON summary totals cover the original full comparison. |
| `--check` | Exit 1 for changes to data or schema, or for unresolved keys. Exit 0 for a clean comparison. Invalid input and I/O errors exit 2. Without this flag, a successful comparison exits 0 even when differences exist. |

## Blank cells, new fields and ambiguous IDs

The small [earlier](examples/audit-before.csv) and [later](examples/audit-after.csv) audit files cover these cases in one run.

| ID | Before | After | Report |
| --- | --- | --- | --- |
| `001` | Quantity `8`, no `note` column | Quantity `9`, empty note | Updated. JSON changes contain `"8" → "9"` and `null → ""`. |
| `1` | Quantity `11`, no `note` column | Quantity `11`, empty note | A separate ID. Adding the empty field counts as a schema and cell change. |
| `004` | Two rows, lines 4 and 5 | One row, line 4 | One duplicate-key conflict retains all three source rows. |
| Empty | One row, line 6 | One row, line 5 | One blank-key conflict retains both rows without matching them. |

Key and cell comparisons use exact strings, including leading zeros, whitespace, case and decimal formatting. A whitespace-only key component is incomplete. Changing an identifier yields a removal and an addition. Each conflict count represents one exact key tuple. Every involved row on both sides remains available for review. Source row references are 1-based physical start lines, including the header.

Column order and row order do not affect matching. Added or removed columns appear in the schema summary and in matched rows, including a missing column becoming an empty cell. Ignored columns stay in the JSON source snapshots for context and are excluded from change lists, schema counts and the review CSV.

## Report formats and scope

- **JSON** includes the keys, ignored column names, both source filenames and headers, schema changes, totals and grouped source records. It preserves exact cell strings. In field changes, `null` means the column was absent and `""` is a present empty cell.
- **CSV** is a field-level review report. Updated groups have one line per changed field. Added, removed and unchanged groups include every compared field. Each row in a conflict is exported separately on its original side. The presence flags distinguish missing and empty values. Formula-like cell prefixes receive a leading apostrophe. Spreadsheet software may still infer numeric types when opening CSV. Use JSON for exact identifiers and values. Schema changes in header-only snapshots appear in JSON and the CLI summary.
- Input is UTF-8 with an optional BOM. Comma, tab, semicolon and pipe delimited files support quoted multiline fields, doubled quotes and CR/LF/CRLF line endings. Auto detection uses the first nonempty header record. Select the delimiter manually if more than one is plausible.
- Each file needs a named, unique header for every field. Records must have the same width as the header. Physically empty lines are skipped. A quoted empty field is retained. A header-only snapshot is valid.
- Files and results are held in memory. The browser stores no uploaded rows between sessions and makes no upload request. Use this tool for snapshots that fit comfortably in available memory. Export Excel or Google Sheets tabs to UTF-8 CSV first.

## Development

Open `index.html` to work on the browser interface. Run `node --test` for the shared engine, sample fixtures and CLI. Build the self-contained download with `python scripts/package.py` (Python 3). Pass an output path to write the ZIP elsewhere.

[MIT license](LICENSE)
