# Production and field models in StrataField 1.3

## Save, undo and delete

Editors can select **Add field**, enter country, region, basin and field, then add a reservoir and well. **Edit field** moves the field and its wells together. **Edit well** changes the assigned reservoir. Save the form to commit its values. Cancel closes an unsaved form.

**Undo** on the overview, asset hierarchy, well directory and production log applies to the latest eligible change by the signed-in account, even across fields or after signing in again. Read the confirmation before proceeding. A second click cannot replay the same undo.

- Eligible changes include creating or editing a field or well, creating a reservoir, deleting an empty asset, saving a daily report and committing a production batch.
- For an import, one undo covers the most recently committed batch with changes. Earlier batches remain saved. Newly inserted reports are removed and updates restore the prior values. Skipped records remain unchanged.
- A conflict with a newer revision, another asset or a newly used date cancels the entire undo. Reload to inspect current values. The activity log retains both the original operation and the reversal.
- Undo does not cover well-log uploads, account changes or engineering cases. The surface network has a separate local edit history.

**Delete** asks for confirmation and removes an empty asset only. Delete from the bottom of the hierarchy upward. Wells with production, logs, telemetry, linked cases or model references are protected. A field with wells, reservoirs or saved projects is protected. Unused basins, regions and countries appear in **Empty branches**. Moving a field or undoing a move can leave an empty branch or reservoir available for reuse. Viewers and demo guests have no write access.

## Import production in thousands

1. Open **Production log → Import data**. Choose an Excel file or CSV, paste cells or edit the browser sheet.
2. Check the destination well, dates, measurements and units. Use one row per well and date. A blank on an update retains the saved value.
3. Select **Volume multiplier → ×1,000 · Thousands** for a sheet whose directly mapped Qo, Qg and Qw columns all use thousands of their selected units. The default is ×1. Use ×1 for a gas column already declared as MMscf/d unless it really contains thousands of MMscf/d. Split sheets whose columns require different multipliers.
4. Preview the converted example, counts and warnings. Resolve all errors, select the desired duplicate policy and save. A change to the multiplier requires a new preview. Each batch supports up to 5,000 production rows.

**Example.** For a report with Qo = 0.100 STB/d, Qg = 0.075 Mscf/d and Qw = 0.025 bbl/d entered as thousands, ×1,000 stores 100 STB, 75 Mscf and 25 bbl. GOR is 750 scf/STB and water cut is 20%. GOR, water cut, pressure, time and notes are never multiplied. Gas or water derived from a ratio uses the already scaled oil once.

## Dates and plots

Choose **Reporting period**. Set both dates or enter a day count through the selected end date. Dates are inclusive. The full range from 1900-01-01 to 2099-12-31 spans 73,049 days. A 20,000-day window ending on 2025-12-31 is supported.

Use **Group by** to choose day, Monday-start week, calendar month or calendar year. Use **Plot type** to choose line, area, bar or scatter. Production log buttons select fluids, individual phases, GOR, water cut, wellhead pressure or cumulative oil. The plot uses the entire filtered selection. Table pages and exports remain daily well records. Overview cards compare the last two selected calendar days.

| Measure | Calculation in field units |
| --- | --- |
| Oil, water, gas | Sum the reported daily volumes in each interval. Weekly and longer bins display period totals in STB, bbl and Mscf. |
| GOR | 1,000 × Σ gas / Σ oil in scf/STB |
| Water cut | 100 × Σ water / (Σ oil + Σ water) in % |
| Mean WHP | Sum of nonblank report pressures divided by the count of those reports in psia |
| Cumulative oil | Running sum from the selected start through the current interval |

The first and last intervals may be partial. Missing reports are excluded. An interval with no reports creates a gap. A ratio with a zero denominator stays blank. For example, two reports of 100 and 300 STB oil with 50 and 450 Mscf gas produce a combined GOR of 1,250 scf/STB.

## Changing units

The workspace selector changes display units. Well and report forms also have an **Entry units** selector that converts the current draft. Daily exports follow the active preset. Input files retain their declared column units. Log depth switches between ft and m while the curve values retain the units originally assigned to them.

| Quantity | Field to metric |
| --- | --- |
| Length and pipe diameter | ft × 0.3048 = m. in × 25.4 = mm. |
| Liquid volume | bbl × 0.158987294928 = m³ |
| Standard gas | Mscf × 28.316846592 = Sm³ |
| GOR | scf/STB × 0.3048³ / 0.158987294928 = Sm³/m³ |
| Absolute pressure | psia × 0.06894757293168 = bar absolute |
| Temperature | (°F − 32) × 5/9 = °C |
| Productivity index | STB/d/psi × 0.158987294928 / 0.06894757293168 = m³/d/bar |

Standard gas volume changes preserve the same reference conditions. No adjustment to local contractual standard conditions is implied.

- **Surface network** converts pending inspector entries, diagram values, results, sweeps and export columns. Changing units does not apply edits or consume an undo step.
- **Geomodeling** keeps imported coordinates in the declared source units. The view converts grid lengths, reservoir volumes, displayed pressure and simulation inputs, plots and CSV exports. Time picks remain in milliseconds. Simulation volumes are reservoir cubic metres or reservoir barrels (rb), without a surface conversion. The solver uses metres, bar, days and reservoir m³. Field compressibility in 1/psi equals the value in 1/bar times 0.06894757293168.
- **Field intelligence** converts predictions, residuals, error scores and evaluation exports from one fitted model. Log targets keep their curve units. Downloaded example datasets keep their source units.

## Verification

Run `node tests/production13.js` for grouping, conversion, export, import and chart checks. Run `php tests/production13.php` with PDO SQLite for a disposable in-memory test of deletion rules, stale revisions, mixed spreadsheet changes and transaction rollback. Existing tests include `node tests/geomodel.js`, `node tests/network.js`, `node tests/ml.js` and `php tests/bulk.php`.

See [Bulk import](bulk.md), [Engineering](engineering.md) and [Geomodeling](geomodel.md) for further workflow and model details.
