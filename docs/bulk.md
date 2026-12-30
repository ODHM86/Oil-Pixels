# Import production and well logs

Engineers and administrators can import a worksheet. Viewers can inspect the resulting data. Each import applies to one selected field. Add any missing wells before you start.

See [automatic mapping, multi-cell edits and an example without gas](import.md#automatic-mapping-and-sheet-edits).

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
| Qg or GOR | Optional. Gas in Mscf, or gas–oil ratio in scf/STB with positive oil. If neither is supplied, new gas is null and existing gas is preserved. |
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

## Main log mapping and plot templates

A **Log curve** has a unique mnemonic, an exact unit and a **Main log**. Choose the type by the measurement. Two tools can measure the same quantity. Keep their codes distinct so neither overwrites the other. Select **Auto** to retain the existing explicit assignment or infer a default from common mnemonics. Review guesses, especially for local abbreviations. The fixed choices include spectral and conventional gamma, SP, hole geometry, four resistivity depths, conductivity, sonic, density, porosity, photoelectric factor, saturation, shale, permeability, pressure, temperature and a generic curve.

1. Import the following synthetic example into **Open hole** with **Update existing and add new**. Check the active field and well first.
2. Assign **Gamma ray** to GRA, **Deep resistivity** to both R1 and R2, **Bulk density** to DEN, and **Neutron porosity** to NPHI. Preview and save. All written depths for a named curve share its mapping, even when a batch corrects one reading. Blank, ignored, skipped and null cells leave the mapping unchanged unless that curve has a written measurement elsewhere in this batch for that well.
3. Select **Triple combo** in **Plot template**. GRA appears in the first track, R1 and R2 in the second, DEN and NPHI in the third. **Map curves → Apply mappings** changes existing assignments across the entire log set without writing samples. An editor can switch a type back to **Auto** here. Changes are audited. Viewers cannot change shared metadata.
4. Try **Customize tracks**. Check the curves to include and assign track numbers from 1 to 100. Overlay up to four curves per track. Set the two horizontal limits or clear both for automatic bounds. A larger left value reverses an axis. Use **Preview tracks** to check, then **Customize tracks → Template name → Save template**. The menu also offers All curves, Resistivity, Porosity, Petrophysics and Single curve. The **Delete template** button only removes the selected local template.

```csv
Well,MD (ft),GRA (API),R1 (ohm.m),R2 (ohm.m),DEN (g/cm3),NPHI (%)
CR-101H,5010,63,1,2,2.42,17
CR-101H,5011,58,10,20,2.38,19
CR-101H,5012,54,100,200,2.36,21
```

**Reading the plot.** Measured depth increases downward. Labels give each curve's unit, color, left and right limits and scale. Linear position is `(v − L)/(R − L)`. Logarithmic position replaces each operand v, L and R with its base-10 logarithm. The values 1, 10 and 100 are equally spaced in this second track. Nonpositive log readings and missing readings interrupt the curve. Counts of nonpositive values and points outside manual limits appear in the header. Points without a recorded depth row are unknown. Automatic ranges include all plottable measurements of the current 5,000-depth block. Examples are 0–150 API, 0.2–2,000 ohm.m on log scale, 1.95–2.95 g/cm³ and 45 to −15% neutron porosity. Unrecognized units use the observed range on a linear scale. These are display conventions. No petrophysical interpretation or conversion of curve units takes place. Use fixed limits to compare blocks. Large layouts page six tracks at a time.

**Saving and reuse.** Up to 50 named templates, each up to 60 characters, are local to this browser, application directory and account. They contain codes, main log types, units, tracks, scale and limits. Anyone with access to this browser's local storage could read these labels. Clearing browser storage removes them. When reused, a template matches by code and type first, then by remaining curves with that type in list order. Generic curves require an exact code. Missing curves are reported and skipped. Changed unit strings reset the affected axis to its current defaults. Check matches before interpreting a new well.

**Interface and compatibility.** In `bulkPreview` and `bulkCommit`, optional `types` maps a subset of unit keys to IDs in `LOG_TYPES`. An empty map preserves prior explicit assignments. The signed-in engineer or administrator must submit matching preview and commit payloads. `wellLogs` returns the mapping and integer log-header version. `mapLogTypes` takes field, well_id, log_name, version and the complete replacement types. A stale header rejects the operation. The local JSON object `sf_well_logs.curve_units` reserves `@types` for explicit classifications alongside the existing mnemonic keys. Old unit-only headers work unchanged. The server strips the reserved key from units, sample responses and spreadsheet exports. Direct SQL consumers should skip this key. Use the same application version on all nodes once mappings have been written.

OSDU daily production export remains unchanged. This is a local mapping, with no tenant-validated well log kind or ingestion. A future tenant mapping would need field, well and wellbore references, named pass, source mnemonic, unit, approved quantity ID, depth datum, depth in feet, missing-value convention, tool provenance and the revisions of both samples and header. Local display types and inferred aliases are not controlled tenant identifiers. Run `node tests/logs.js` and the disposable bulk suite for mapping, unit preservation, optimistic concurrency and plot checks.
