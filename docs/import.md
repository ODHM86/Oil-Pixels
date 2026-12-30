# Import Excel, CSV or pasted cells

Use **Production log → Import data** for daily reports or **Well logs → Import logs** for depth samples. Start with the correct field selected. An engineer or administrator can save imports. Create any missing wells in the field first.

## Load the worksheet

1. Choose **Excel template** or **CSV template** for sample headers. Replace the example records with your own. Each import uses one field and, for well logs, one log name.
2. Drag a file onto the editor or select **Choose file**. If there are several visible Excel sheets, use **Worksheet** to select one. To copy from Excel, select the rectangular range including headers, copy it, then paste into **Paste a spreadsheet** with Ctrl+V or ⌘V. This replaces the current sheet. To paste into an existing grid, select the upper-left destination cell first.
3. Verify **First row has headers** before adjusting mappings. Changing the setting rebuilds the mappings. Map each column once, choose the source unit or date format and set unused columns to **Ignore**. A column with a green header is included. Check any automatic choices, including names that look like log mnemonics.
4. Under **Well source**, use **From well column** for several wells, or choose one well for the whole sheet. Choosing one well ignores all well columns. When switching back, map the identifying column again. **Well name** matches the name within the selected field, ignoring case. **Well ID** means the Oil Pixels database ID. If both are supplied they must agree. Keep leading zeros in well names by formatting them as text.
5. Edit cells directly. Tab moves across, Enter moves down and Delete clears a cell. Add or remove rows and columns before the first save. Use **Previous** and **Next** to view pages of 50 rows. **Clear** resets the editor and leaves saved data intact.

## Automatic mapping and sheet edits

Production files, clipboard tables and worksheet changes run automatic mapping. Select **Auto-map** to rebuild the matches from source headings after changing them by hand. Oil Pixels recognizes English and Spanish labels, including Pozo, Fecha de producción, Aceite, Gas, Agua, RGA and Corte de agua. Headings with recognized units set the conversion. Unlabeled physical quantities still need a manual choice. Up to 100 populated rows help identify unlabeled well names and year-first dates. A day above 12 distinguishes day-first from month-first dates. Select the format yourself for ambiguous dates. Review excluded columns and resolve duplicates before validation.

- Click a cell and drag the lower-right square down or up to copy its exact value. Double-click the square or use **Fill down** to overwrite all lower rows in this column, including other pages. An empty source clears the destination. The value stays literal, including leading zeros.
- Click one cell and Shift-click another to select a rectangle. Select column letters for whole columns. Shift-click extends the range. Ctrl-click or ⌘-click selects separate columns.
- **Clear cells** empties a range without moving adjacent values. **Delete columns** removes the selected columns and their mappings from the worksheet after confirmation. Keep at least one column. **Undo edit** reverses the most recent range operation before further edits.
- After a batch is saved, structure and mapping lock. Fill and clear stay within the active unsaved batch. These operations only edit the import draft. Validate again before saving.

## Example without gas

```csv
Pozo,Fecha,Petroleo (BPD),Agua (bbl/d)
CR-101H,2026-01-08,800,200
```

This creates 800 STB of oil, 200 bbl of water and 20% water cut. Both Qg and GOR are unknown. Supplying GOR of 900 scf/STB would instead give 720 Mscf. A reported zero gas volume gives GOR of zero for positive oil. In an update, leave both gas and GOR blank to preserve the previous volume. A missing gas report leaves the corresponding summed gas volume and GOR blank. Oil and water totals remain available.

## Daily reports

Use the actual calendar-day volumes for each well. For example, paste these lines into the production editor after replacing the example well name.

```csv
Well,Date,Qo (STB/d),Qg (Mscf/d),Qw (bbl/d),GOR (scf/STB),Wcut (%),Hours,WHP (psia)
CR-101H,2026-01-05,800,720,200,900,20,24,345
CR-101H,2026-01-06,400,,,900,20,12,340
```

The second day supplies only oil and ratios. Oil Pixels calculates 360 Mscf of gas and 100 bbl of water. Hours describe time on stream. They default to 24 for a new report and do not rescale the volumes.

- A new report needs a well, date, oil and either water or water cut. Gas is optional. With zero oil, enter water directly and leave GOR blank. If both liquids are zero, leave water cut blank. When ratios and corresponding volumes are supplied together, they must agree.
- Select **%** for water cut entered as `20` or **fraction** for `0.2`. A value written as `20%` always means twenty percent. Select absolute pressure for WHP. Check the gas scale carefully, especially scf/d, Mscf/d and MMscf/d.
- Use dates from 1900 through 2099. Prefer `YYYY-MM-DD`, or select **MM/DD/YYYY** or **DD/MM/YYYY**. Excel date cells are converted automatically. Plain numeric date serials use the Excel 1900 system. Use formatted date cells for a 1904 workbook.

## Well logs

Select a well and enter the **Log name**, such as `Open hole`. To add measurements to an existing log, use the same spelling and capitalization. Use a distinct name for a repeat pass. Multiple wells can share the same log name in one sheet.

```csv
Well,MD (m),GR (API),RHOB (g/cm3),NPHI (v/v)
CR-101H,1524,65,2.42,0.16
CR-101H,1524.1524,61,-999.25,0.18
```

Choose metres for MD and set **Null value** to `-999.25` for this file. The second depth has no density reading. A null marker leaves an existing reading unchanged. A row containing only null markers for the curves is skipped. Without a null setting, negative readings are imported as numbers.

- Each sample is identified by well, log name and measured depth, stored in feet to three decimal places. Map depth once and each measurement column to **Log curve**. Enter the mnemonic and unit above the values. For example, use `GR` and `API`. A unit of `1` denotes a dimensionless curve.
- Numeric curve values retain the specified units. Existing units must match exactly. A value with a percent sign becomes `20` in a percent curve or `0.2` in a fraction curve for `20%`. No other automatic curve conversions apply.
- To add a curve at existing depths, select **Update existing and add new**. Unmapped curves stay unchanged. Each submitted depth requires at least one reading.

## Preview and save

| Existing reports or depths | Behavior |
| --- | --- |
| Stop on duplicates | The default. An existing record blocks the batch. |
| Skip existing | Validate all rows and insert new records only. An existing depth is skipped as a whole. |
| Update existing and add new | Correct mapped values and add complete new records. Blank or ignored values preserve saved data. An explicit zero replaces the saved value. GOR or water cut can recalculate a blank gas or water volume. |

To correct only gas on existing dates, map well, date and Qg. Ignore the ratio columns. Select the update policy.

Choose **Validate & preview**. Click a highlighted row or cell reference to correct an issue. Check the field and the counts of new, updated and skipped records. Select **Save** with the displayed change count. An edit invalidates the preview. If another user changed a destination, preview again. See [validation rules and audit records](bulk.md) for formulas and tolerances.

For large sheets, use **Import batch** to select a range. Each preview covers the entire selected batch, including pages outside the current view. A successful save advances to the next unreviewed batch. Mapping, well source and sheet structure lock after the first save. You can still correct individual cells in unreviewed batches. Each batch is saved independently. An error leaves that batch unsaved and earlier saves in place. Merge duplicate well/date or well/log/depth rows before loading. If you leave partway through, reload the file and use **Skip existing** when the remaining work consists only of new records.

## Formats and limits

- Excel `.xlsx` and `.xls` files must be unencrypted. Save recalculated formulas or paste values. The browser reads cached values from visible worksheets and does not run macros. Resolve spreadsheet errors before importing.
- Use UTF-8 text or UTF-16 with a byte order mark. Files may use `.csv`, `.tsv` or `.txt`. Commas, tabs and semicolons are recognized as separators. Quote text containing a separator and double any embedded quote. Enter numbers with a decimal point and no thousands separators.
- Open files up to 15 MiB, with up to 50,000 data rows per worksheet, 256 columns and 1,000,000 cells across the workbook. Remove unused formatted ranges if a workbook exceeds these limits.
- Each save covers up to 5,000 data rows and 50,000 supplied curve measurements. Wide logs use smaller batches automatically. A named log supports up to 100 curves. The server accepts up to 16,000,000 bytes of JSON per request. If a hosting limit is lower, split the source file by date, well or depth interval.

For source codes that differ by service company, choose **Main log** for each curve and preserve the exact unit and mnemonic. The [plotting guide](bulk.md#main-log-mapping-and-plot-templates) shows how to correct a mapping without importing again, overlay resistivity curves, reverse an axis and reuse a template on another well.
