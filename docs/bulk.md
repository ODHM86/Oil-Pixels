# Import production and well logs

Engineers and administrators can import a worksheet. Viewers can inspect the resulting data. Each import applies to one selected field. Add any missing wells before you start.

## Review a spreadsheet before saving

1. Open **Production log** or **Well logs**, then open the import screen. Download an **Excel template** or **CSV template** if you need sample headers. Replace the example records with your own.
2. Choose or drop an Excel workbook (`.xlsx` or `.xls`), CSV or TSV file. Select the worksheet if needed. You can also copy cells from Excel and paste them into **Paste a spreadsheet** or directly into the grid.
3. Check **First row has headers**. Match each source column to its destination and select the source unit. Set any unwanted columns to **Ignore**. Use a well name or ID column, or select a single well under **Well source** and ignore the well column. Well names are matched within the selected field, ignoring case.
4. Edit incorrect values in the grid. Tab moves across, Enter moves down, and Delete clears a cell. Use a decimal point without thousands separators. Use `YYYY-MM-DD` for dates or select the matching source format. Dates must fall between 1900 and 2099.
5. Select a policy for existing reports or depths. Click **Validate & preview**, correct any highlighted errors and review the field name and row counts. Editing the sheet requires a new preview.
6. Save the reviewed changes. The server checks the data again. If another user changed a destination record, review the latest values before previewing again. An error cancels the entire batch. Earlier batches remain saved.

| Existing records | What happens |
| --- | --- |
| Stop on duplicates | Any existing record prevents the batch from saving. |
| Skip existing | Validate every row and save new records only. For logs, this skips the entire existing depth, including any new curves. |
| Update existing and add new | Merge supplied measurements into existing records and insert complete new ones. Blank or ignored cells preserve existing data. A numeric zero replaces a saved measurement. |

All policies reject duplicate records within the sheet. Combine duplicate rows before saving. **Activity log** records a batch summary and the before and after values for each changed row, linked by a batch ID.

## Daily production

Use one row for each well and reporting date. The application records the actual volumes produced during that calendar day. Do not scale a partial day to 24 hours before import.

```csv
Well,Date,Qo (STB/d),Qg (Mscf/d),Qw (bbl/d),GOR (scf/STB),Wcut (%),Hours,WHP (psia),Notes
CR-101H,2026-01-05,100,,,750,20,18,210,Partial day
CR-101H,2026-01-06,105,84,35,800,25,24,215,Measured
CR-101H,2026-01-07,0,0,0,,,0,,Shut in
```

The first row yields 75 Mscf of gas and 25 bbl of water. The second row supplies both measured volumes and ratios for a consistency check.

| Destination | How to populate a new report |
| --- | --- |
| Qo | Nonnegative stock tank oil volume, stored in STB. |
| Qg or GOR | Gas in Mscf, or gas–oil ratio in scf/STB with positive oil. |
| Qw or water cut | Water in bbl, or water cut as a percent below 100 with positive oil. Select **fraction** for a decimal fraction such as 0.2. |
| Hours | From 0 to 24, default 24. Nonzero production requires positive hours. |
| WHP | Optional absolute wellhead pressure, stored in psia. |
| Notes | Optional text, up to 500 characters. |

With the units above, gas is `Qo × GOR / 1000` and water is `Qo × Wcut / (100 − Wcut)`. During a correction, a ratio can use the saved oil volume if Qo is blank. A supplied ratio recalculates its corresponding blank volume. To keep an existing volume unchanged, leave both the volume and its ratio blank.

When the corresponding volumes are present, the server checks GOR against `1000 × Qg / Qo` and water cut against `100 × Qw / (Qo + Qw)`. The import allows a GOR difference of 1 scf/STB or 0.5% of the calculated GOR, whichever is larger, and a water cut difference of 0.1 percentage point. These tolerances allow for rounding. Production volumes, hours and pressures are stored to three decimal places.

Leave GOR blank when oil is zero and report gas directly. For 100% water cut, enter zero oil and the measured water volume. Leave water cut blank when oil and water are both zero. To correct only gas, supply the well, date and Qg, then choose **Update existing and add new**. A new date still requires a complete report.

## Depth-indexed well logs

Enter one **Log name** for this worksheet, such as `Open hole` or `Repeat pass`. Each record is identified by its well, case-sensitive log name and measured depth. An import may contain multiple wells. Use separate names for overlapping passes.

```csv
Well,Depth (ft),GR (API),RHOB (g/cm3),NPHI (v/v),RT (ohm.m)
CR-101H,5000,65,2.42,0.16,17
CR-101H,5000.5,61,2.38,0.18,18
CR-101H,5001,54,2.35,0.21,23
```

- Select measured depth in feet or metres. Depth is stored in feet from 0 to 1,000,000, rounded to 0.001 ft. Depths that round to the same value for the same well and log conflict.
- Map each curve to a mnemonic and a unit. Use up to 32 characters starting with a letter, followed by letters, digits, periods, underscores or hyphens. Mnemonics are stored in uppercase. Use `1` for a dimensionless unit. Each named log can have up to 100 curves.
- Curve values retain their source units. A unit must match the existing curve exactly. Convert the values before importing if necessary. Enter a numeric **Null value** such as `-999.25` if that number represents missing measurements. Without this setting, a negative number is treated as a measurement.
- To add a density curve to a gamma ray log, select the same log name, import well, depth and RHOB, and choose **Update existing and add new**. Existing GR measurements remain in place. Each submitted depth needs at least one measurement.

## Limits and verification

Keep each batch within 5,000 data rows, 50,000 supplied curve measurements and a 16,000,000-byte JSON request. Long notes or many columns may require smaller batches. Split by well, reporting period or depth interval. If splitting by curves at the same depths, use the update policy to merge subsequent sheets.

Run `php tests/bulk.php` for validation and SQL generation checks. On a **disposable loopback installation only**, run `python3 -B tests/bulk.py --disposable --port 8080 --admin test@example.org --large` with the correct administrator email and port. The test prompts for a password and retains its own field, wells, records and audit entries. The large test inserts and updates 5,000 reports and 50,000 curve measurements.

See [the spreadsheet guide](import.md) for file formats and mapping. The `logSamples` endpoint accepts optional `from_depth` and `to_depth` in feet. Both limits are inclusive and apply before pagination and counting.
