# Ask your data

Open **Operations → Ask your data** to explore measured production and drilling history. The module uses existing Oil Pixels read endpoints and runs the analysis in the browser. It does not change a report, control equipment or infer missing readings. The guest workspace uses synthetic data.

## First query

1. Select a field and check its reporting end date. Choose **All wells** or a single well. The selector controls scope. The interpreter does not resolve a field or well name written in the question.
2. Try **WOR increase**. The sample asks for up to five wells with the largest increase in water/oil ratio over 90 days and a scatter plot of oil versus water rate.
3. Enter a different question in English or Spanish and select **Prepare query**. Verify the ranking, signal, plot, interval and end date. Use **View query** to inspect the settings and fixed API filters. To adjust the settings directly, edit the first JSON box and choose **Validate settings**.
4. Select **Run query**. Hover over the plot for the well, date and values. Select a well in the legend to hide or restore its series. The table retains the comparison for all returned wells.
5. Switch display units on the toolbar to redraw the chart and table without fetching the data again. Download the JSON for the calculation record, the CSV for the plotted measurements or the PNG for the current visible plot.
6. To reuse settings, select **View query → Save template**. Later, use **Open template** and verify the field and date range again. Templates are local JSON files containing only the six analytical settings.

### Examples

| English | Español | Result |
| --- | --- | --- |
| Show the top 5 wells with the highest WOR increase over the last 90 days and plot oil vs. water rate. | Muestre los 5 pozos con mayor aumento de RAA en los últimos 90 días y grafique el caudal de aceite contra el de agua. | Ranked scatter plot |
| Plot monthly GOR over 365 days. | Grafique la RGA mensual de los últimos 365 días. | Monthly gas/oil ratio |
| Show the top 3 wells with the highest water cut over 30 days. | Muestre los 3 pozos con mayor corte de agua en los últimos 30 días. | Daily trends ranked by final water cut |
| Plot oil decline for 90 days. | Grafique la declinación de aceite de los últimos 90 días. | Observed rates on a logarithmic vertical axis |
| Plot drilling ROP for 7 days. | Grafique la ROP de perforación de los últimos 7 días. | Rate of penetration versus measured depth for one selected well |

The built-in rules recognize a limited vocabulary. Use explicit day counts to avoid ambiguity. A week means 7 days, a month 30 days and a year 365 days in a duration. Monthly aggregation uses calendar months. If an unsupported phrase is ignored or the preview differs from your intent, adjust the JSON settings before running. No model is required for these examples.

**Local AI** uses a compatible browser's language model to draft settings. The browser may need to download a model. Only the question, available settings and interpretation instructions enter that request. The application has no external AI provider credentials and supplies no field records to the model. Model proposals pass through the same validation and review as manual settings. If this feature is unavailable, choose **Built-in rules**.

## Settings and access

The following settings produce the first example.

```json
{
  "metric": "wor",
  "view": "scatter",
  "rank": "rise",
  "limit": 5,
  "days": 90,
  "cadence": "day"
}
```

| Setting | Allowed values |
| --- | --- |
| `metric` | Production uses `oil`, `water`, `gas`, `wor`, `gor`, `wcut`, `whp`. Drilling uses `rop`, `wob`, `torque`, `rpm`. |
| `view` | `trend` for time series, `scatter` for oil versus water with the chosen ranking metric, `decline` for semilog oil, water or gas, `track` for drilling. |
| `rank` | `field` combines reported volumes in scope. `rise` and `fall` select only positive or negative changes. `highest` and `lowest` compare final measurements. |
| `limit` | Integer from 1 to 12 for ranked wells. A combined query returns one series. |
| `days` | Integer from 1 to 3,653, ending on the selected production date, inclusive. A drilling query uses the latest 1–7 days relative to the telemetry server clock. |
| `cadence` | `day` or `month`. Drilling uses `day` with `field` mode and one well. It preserves the timestamps of individual samples. |

Unknown keys, unsupported combinations, noninteger limits, commands and SQL are rejected. The browser constructs one of two fixed requests to `api.php` with the signed-in session and CSRF token. The `production` request uses export pages of at most 1,000 existing reports. The `telemetry` request uses drilling mode, the active field and a well from that field. The API handles session access. The module cannot supply a raw database query, choose a destination or perform a write. It does not create a separate SQL user or change the privileges of the application's database connection.

The reader rejects more than 20,000 production reports. It aborts browser requests after a combined 20 seconds. The timeout does not configure a database statement timeout. Changes to reported counts or duplicate well dates detected between pages cause an error. The pages do not form a transactional snapshot. For a closing or audit period, ensure imports are complete before running.

## Calculation and units

Daily reports are stock-tank volumes without adjustment for on-stream hours. For each period, sum reported volumes first, then divide by the number of distinct dates with reports to obtain average daily rates. In combined mode the denominator counts a shared calendar date once. Entirely absent days contribute neither production nor time. Missing wells can still bias a field trend. The first and last calendar months may be partial.

Let *O*, *W* and *G* be the period totals in STB, bbl and Mscf. Ratios use totals. If any included report lacks gas, the period gas rate and GOR are unknown. Zero gas remains a valid measurement. Undefined ratios and missing data leave gaps.

| Signal | Calculation | Field → metric |
| --- | --- | --- |
| Oil and water rates | Volume divided by reported days | STB/d or bbl/d × 0.158987294928 → m³/d |
| Gas rate | Gas divided by reported days | Mscf/d × 28.316846592 → Sm³/d |
| WOR | *W / O* for positive oil | bbl/STB → m³/m³, unchanged |
| GOR | *1,000 G / O* for positive oil and known gas | scf/STB × 0.028316846592 / 0.158987294928 → Sm³/m³ |
| Water cut | *100 W / (O + W)* for positive liquid | % |
| Wellhead pressure | Arithmetic mean of available report pressures | psia × 0.06894757293168 → bar(a) |
| Drilling depth and ROP | Good telemetry samples | ft and ft/h × 0.3048 → m and m/h |
| Weight on bit | Good telemetry samples | klbf × 4.4482216152605 → kN |
| Torque | Good telemetry samples | lb·ft × 1.3558179483314 → N·m |
| Rotary speed | Good telemetry samples | rpm |

Standard gas conversion assumes equivalent reference conditions. See the [Oil Pixels daily record conventions](osdu.md) and [engineering units guide](units.md).

**Ranking example.** Well A reports 10 STB and 5 bbl water on its first day, then 10 STB and 10 bbl water on its last day. WOR rises from 0.5 to 1.0, a change of +0.5. Well B moves from 20 STB and 5 bbl water to 10 STB and 30 bbl water. Its WOR rises from 0.25 to 3.0, a change of +2.75. The first example ranks B above A. A well ending with zero oil has no defined final WOR and cannot enter the increasing-WOR ranking.

Change means the final value minus the first value in **each well's own reported periods**. A change requires two distinct periods and finite endpoints. A highest/lowest ranking requires a defined last value. Ties use ascending well ID. Inspect the dates because wells may have different reporting windows. The semilog view omits nonpositive observations and does not fit a decline model.

The drilling track reads up to 120 samples returned by the telemetry endpoint for the chosen well, keeps their UTC timestamps, and plots only good samples with depth increasing downward. If the chosen period has no telemetry, no synthetic substitute is generated. This module has no alert-history query endpoint.

## Files and provenance

The JSON run includes a unique `run_id`, application version, UTC generation time, field ID, interpreter choice, validated settings, fixed filters and resulting series in field units. When Web Crypto is available, the shared export helper adds a SHA-256 digest of the snapshot. This can detect changes but does not authenticate the author. The question text is excluded. CSV uses the displayed units, includes the run ID and retains all returned series even if hidden in the chart. PNG includes visible series and a short run identifier. Store downloaded data privately.

These files use Oil Pixels identifiers and have no tenant validation. Use the [OSDU handoff](osdu.md) to prepare governed daily records separately. Query settings cannot change metadata, tenant identifiers, ownership, access rights or legal attributes.

Run `node tests/queries.js` to verify both languages, fixed requests, pagination, invalid settings, ranking, null gas, reported-day aggregation and drilling quality filtering on synthetic fixtures.
