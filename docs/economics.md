# Acquisition economics

Open **Planning → Acquisition economics**. Start with **Example** to evaluate the fictional Delta · 01 acquisition. Change assumptions and choose **Recalculate**. The seven steps share one case for the current field in this browser tab. Export the audit JSON before reloading, signing out or replacing the case. The calculator makes no database changes, sends no offers and connects to no external service.

This is an illustrative, unlevered, pre-income-tax model. A price from this model is a result of the assumptions entered. It is neither investment advice nor a reserves certification. Review ownership, physical limits, data completeness, tax terms and retirement obligations independently.

## 1. Data room

Name the case. Choose **Use field history** to aggregate the daily reports in the visible field period. Check missing wells and partial months before transferring rates. Alternatively, load a production file, or paste monthly totals in the editor. Each file can be up to 12 MiB and each monthly table can contain up to 350,000 characters. Use one row per month, numeric values with decimal points and no thousands separators. Commas or tabs separate columns.

```csv
Month,oil_STB,net_gas_Mscf,water_bbl,days_reported
2025-01,17050,13640,9200,31
2025-02,14840,11872,8600,28
2025-03,15500,12400,9687.5,31
```

Days default to the full calendar month. Two columns for month and oil alone also work, as in [the Texas oil sample](../public/samples/texas-oil.csv). Regional totals illustrate parsing only. The optional lease operating statement (LOS) takes month and gross USD expense, for example `2025-03,71500`. Loading a new production file or field clears the LOS. Match the new source and check any remaining assumptions before proceeding.

- Review missing months, partial days, jumps in daily averages over the selected threshold, oil-only records and missing final LOS. Duplicates, negative values and malformed dates are rejected. Dates must be within 1900–2199.
- **Apply latest rates** divides final oil by reported days and updates produced gas/oil ratio (GOR) and water cut when supplied. A blank gas column means unknown. Any day with missing gas makes the whole monthly gas total unknown. Applying that month or an oil-only month clears the forecast GOR and requires an explicit assumption. Measured zero is retained. Oil-only input keeps the existing water cut. Set well counts separately. Historical rates do not fit the decline model automatically.
- **LAS curve inventory** reads mnemonics, units and duplicate names. Use the log viewer for depth samples and interpretation.
- **Production CSV, TSV or daily JSON** also accepts one field of [Oil Pixels v1 or v2 daily records](osdu.md) with the original data keys, unique well dates and explicit field or metric units. Both mappings require a `GasVolume` key. `MappingVersion` 1 requires a nonnegative number. Version 2 accepts a nonnegative number or JSON `null` for unknown gas. A missing key, numeric string or unsupported mapping version fails validation. A reported zero remains zero. This local file handoff does not validate a tenant schema or call a live OSDU service. Normalize other regulatory histories to the monthly format first.

The editable scalar controls switch field and metric units. File layouts, ledger CSV and calculation snapshots retain their stated units. The kernel uses STB for oil, bbl for water and Mscf for gas. One barrel is 0.158987294928 m³ and one Mscf is 28.316846592 Sm³ at equivalent reference conditions. Check gas reference conditions independently.

## 2. Interests and upside

Divide current gross oil across existing producing wells (PDP). Enter separate per-well rates, start months and success probabilities for developed nonproducing restarts (PDNP) and undeveloped infill (PUD). The base calculation uses successful counts equal to attempts times probability. Every attempt incurs capital cost. Successful infill wells also incur tie-in costs. Unsuccessful restarts incur abandonment at the planned restart month. Dry infill closure is assumed included in drilling cost.

The exploration screen is a separate thought experiment. With success probability *p*, success value *V*, dry-hole loss *D* and test cost *C*, expected monetary value is `pV − (1 − p)D` and expected dry exposure is `(1 − p)D`. The model credits a perfect test with avoiding dry losses. Its incremental appraisal value is `max(0, pV − C) − max(0, EMV)`. The acquisition price excludes exploration.

## 3. Forecast

Set nominal annual decline *D*, exponent *b*, terminal decline *T*, initial water cut and growth in percentage points per year. Enter percentages as 30 for 30%. Equations below use fractions. Time *t* is years from the start of each cohort, evaluated at the midpoint of each month.

- Exponential, *b* = 0, gives `q(t) = qi exp(−Dt)`.
- Hyperbolic, *b* > 0, gives `q(t) = qi (1 + bDt)^(−1/b)`.
- Modified hyperbolic transitions at `tc = (1/T − 1/D)/b` to `q(tc) exp[−T(t − tc)]` for positive terminal decline. Set *T* to zero to keep the hyperbolic curve throughout. See the [EIA-hosted decline model discussion](https://www.eia.gov/outlooks/documentation/workshops/pdf/1_Upstream_Component_Design_Model_Report_Gurcan_Gulen_Bureau__Econ_Geology_Nov_2014.pdf#page=29).

Monthly oil *O* equals rate times 365.25/12. Water cut *w* rises linearly to a maximum of 0.999. Water volume is `O w/(1 − w)` and net produced gas in Mscf is `O × GOR/1000`. Gross boe equals oil plus gas divided by 6. The [6 Mscf per boe convention](https://www.sec.gov/Archives/edgar/data/311337/000110465924037447/tm241253d3_ex99-1.pdf#page=64) is an energy approximation. Oil and gas retain separate prices.

**Use latest nodal cap** limits initial PDP oil per well to the balanced nodal rate. **Compare PTA test** displays the difference from the latest pressure-test oil input without changing deliverability. Confirm field, well, fluid, test conditions and run ID. These explicit transfers use the latest available studies in the session.

## 4. Prices and fiscal assumptions

Enter constant low, base and high prices in USD per STB and per Mscf, each reduced by its basis deduction. Working interest (WI) determines cost share. Net revenue interest (NRI) defaults to `WI × (1 − royalty)`. A positive NRI overrides the royalty assumption. Burden equals gross sales times `WI − NRI` and has already been removed from net revenue. The tax proxy applies the combined severance and ad valorem percentages to positive NRI revenue. The model excludes debt, escalation, income tax and jurisdiction-specific fiscal rules.

To use a partner share, send it from Enterprise and choose **Import partner WI, NRI and ARO**. Confirm the number of contributing wells used for gross average abandonment cost. The original events remain in the source references. The acquisition model recalculates timing and applies WI once.

## 5. Costs and retirement

Enter gross monthly fixed lease operating expense (LOE) per well and variable expenses for total liquid, water disposal and gas. At each month, operating cash equals NRI revenue less production taxes and WI-adjusted LOE. Water disposal appears separately in the ledger as a component of LOE. Compare the last LOS times WI against modeled month 1 LOE. The life operating netback is total operating cash divided by total net boe.

The opening economic limit divides monthly fixed cost by days per month and positive contribution per oil barrel after variable costs. A cohort retires at the first nonpositive operating margin. That month records no production and charges plugging and abandonment (P&A) once. Otherwise P&A occurs after production in the final forecast month. This fixed horizon can materially affect the present cost of the asset retirement obligation (ARO).

An isolated intervention scenario tests a permanent oil uplift and a lower water disposal price when PDP would retire. It charges the intervention immediately before that month only if the new margin becomes positive. Inspect the change in PV before assuming any value from enhanced recovery. This simplified economic comparison requires a separate physical recovery study.

Drilling and completion (D&C) cost per foot divides gross cost by drilled length. Risked finding and development (F&D) cost divides WI-adjusted drilling and tie-in costs by expected NRI infill boe through retirement or horizon. The per-success recovery estimate is gross. The pad comparison tests zero, half rounded down and the full infill count at constant per-well costs. It highlights the highest PV among those choices.

## 6. Valuation

Capital is paid the month before each cohort starts. Production and retirement cash flow occur at month end. All prices and expenses are nominal USD without escalation.

| Result | Convention |
| --- | --- |
| Asset PV | Sum of monthly operating cash less capital and retirement, each discounted by `(1 + annual rate)^(month/12)`. |
| PV-10 | Asset PV using 10%, before income taxes and purchase. This is a scenario metric. See an [SEC-filed explanation of PV-10 limitations](https://www.sec.gov/Archives/edgar/data/1792849/000143774926014210/hpe20260422_ars.pdf#page=15). |
| After-purchase NPV | Asset PV minus the test purchase price at month zero. |
| IRR | Annualized rate giving zero after-purchase NPV. Scan 240 log-spaced intervals from −95% to +1000% and bisect when a single crossing is bracketed. Multiple or missing crossings return a dash. Closely spaced or tangent roots may go undetected. |
| Payout | First month after which cumulative undiscounted net cash stays nonnegative. |
| DPI | Total operating distributions divided by purchase, capital and retirement outlays combined. |
| Price per flowing boe | Purchase price divided by initial capped net PDP boe/day. |
| Breakeven oil | Lowest oil price from 0 to 1,000 USD/STB giving nonnegative after-purchase NPV at base gas price, found by bisection. A dash indicates no solution in range. |

The tornado chart changes one assumption at a time. It compares low/high oil, low/high gas, rate variation, cost variation and zero versus full success for upside. Endpoints show changes from base PV.

## 7. Bid and audit

The model walk-away value is `max(0, risked base PV)`. Model bid equals that value times one minus the bid discount. PDP coverage divides PDP PV by the model bid. This calculation is separate from the price tested for investor returns.

For 100–2,000 Monte Carlo draws, a seeded generator samples triangular oil and gas prices with shared percentile rank and the base prices as modes. Rate and cost multipliers vary independently and uniformly within their half-ranges. Each planned attempt receives an independent success draw. Each trial applies the same bid discount and floor. In the [exceedance convention](https://jpt.spe.org/probabilistic-and-deterministic-methods-applicability-unconventional-reservoirs), P90 is low, P50 central and P10 high. Sorted bid indices are the rounded values of 0.10, 0.50 and 0.90 times the number of intervals. These ranges describe the chosen model assumptions.

**Check the example.** With three PDP wells, one restart, two infill wells, a 120-month horizon and 12% hurdle rate, the default model gives a walk-away value of $27,045,127. A 20% bid discount gives $21,636,101 and roughly 83.13% PDP coverage. The separate $9,250,000 test price reaches sustained payout in month 22.

**Archive and verify.** Use HTTPS or localhost to enable Web Crypto. Download **Audit JSON** for replay, **Cash flows CSV** for a monthly ledger or **Print / PDF** for the tear sheet. The CSV includes a run ID and fixed FIELD/USD quantities. Its revenue is already net of burdens. Positive cost columns are subtracted once in cash. Keep source files and audit exports private.

The run ID is the SHA-256 digest of UTF-8 JSON with sorted object keys and original array order. The snapshot includes engine `oilpixels.acquisition/1.0.0`, asset name, input values, field units, currency, unit basis and source references. The outer digest includes the snapshot, run ID, display units, results and tear sheet, omitting the digest field itself. Return to **Data room → Verify and reopen audit JSON** to check the digest and repeat the calculation. Exact numeric replay may depend on the JavaScript math implementation. Keep the original browser and engine versions for audit purposes. A digest detects differences but cannot establish the identity or authority of a publisher.

Run `node tests/economics.js` to check the synthetic valuation, data quality rules, ownership, decline transitions, economic limits, cash identities, reproducible trials and audit verification.
