# Automated PTA · interpreting a well test

After [activation](installation-pta.md), open **Engineering → Automated PTA**. Use a calibrated bottomhole gauge and a rate history on the same clock. Verify absolute versus gauge pressure, depth datum, rate signs, time origin and fluid properties before interpreting results. Use the [model reference](pta-models.md) for the 38 responses and their limits. **Pressure transients** remains a [separate four-family tool](pta.md).

## First match

1. Select **Drawdown → Load example**. This synthetic test has 61 readings between 0.01 and 1,000 hours. The example automatically fits a 12 md, 60 ft homogeneous reservoir from an initial estimate of 8 md.
2. Change permeability to 8 md again, choose **All models** and select **Screen models**. The reference match should give approximately **12 md** and **720 md·ft**. Review the comparison table below the chart. Selecting another row updates the charts and the fitted parameter values in the editor.
3. Review **Diagnostic** for pressure change and its derivative, **Semilog** for pressure on a logarithmic time axis, **History** for the pressure and rate schedule and **Residuals** for measured minus predicted pressure. In recovery modes Semilog uses the Horner ratio (tₚ + Δt) / Δt.
4. Open **Model parameters** and choose alternatives justified by the completion and offset wells. A conductive hydraulic fracture, natural fracture storage and an external boundary can affect different portions of a test. Check distance, fracture length, permeability and interporosity parameters independently.
5. **Evaluate** holds parameter values fixed. **Refine fit** adjusts one to six checked continuous parameters. Set **Fit window and derivative** to test sensitivity to startup effects, late gauge drift or a nearby rate change. A change to test inputs clears the previous fit. Use **Cancel** to stop an expensive search.
6. Export the full **JSON** and the **Ranking CSV** before starting another comparison. **CSV** includes measured and modeled pressure, changes, derivatives, residuals, units and window membership. **SVG** exports the current chart.

## Pressure and rate inputs

Paste or load CSV, TSV or plain text using two numeric columns, decimal points and no thousands separators. Use one optional header, for example `elapsed_h,pressure_psia`. Each file can contain up to 500 kB. Choose the display system first. The importer reads the printed units above each box and does not infer units from the header.

- Pressure samples use increasing elapsed hours and positive absolute bottomhole pressures. Use psia in Field and absolute bar in Metric. Supply 8–5,000 rows with at least eight positive times in the selected interval. A time-zero sample is for context only.
- The rate history accepts 1–100 steps. Enter **total** rates at step starts in STB/d or m³/d. The first step starts at zero and the last must precede the final pressure. Include a zero rate for a shut-in. Leave the time column in hours when changing display units.
- In a single-rate test, enter a positive rate magnitude. Supply total compressibility in the displayed reciprocal pressure units, porosity as a fraction and volume factor on a consistent reservoir-to-stock-tank basis.

| Test | Time origin | Reference pressure | Expected change |
| --- | --- | --- | --- |
| Drawdown | Start of production | Initial reservoir pressure | Decline |
| Injection | Start of injection | Initial reservoir pressure | Increase |
| Buildup | Shut-in following production | Last flowing pressure | Recovery upward |
| Falloff | Shut-in following injection | Last injection pressure | Recovery downward |
| Rate history | First step at equilibrium | Initial reservoir pressure | Signed withdrawal positive, injection negative |

For buildup or falloff, enter the preceding constant-rate duration tₚ in hours. If the preceding period included other rate changes, use **Rate history** for the entire sequence.

## A rate change followed by shut-in

Use **Field → Rate history** and select **Infinite radial · finite radius**. Import [pressure.csv](../examples/pta/pressure.csv) and [rates.csv](../examples/pta/rates.csv) into their corresponding boxes. Set 4,500 psia initial pressure, 12 md permeability, 0.3 ft radius, 60 ft net pay, porosity 0.18, total compressibility 0.000012 psi⁻¹, viscosity 1.2 cP and volume factor 1.15 RB/STB. Choose **Evaluate**.

The synthetic well produced 240 STB/d, increased to 360 at hour 12 and shut in at hour 24. The three increments are +240, +120 and −360. If G is the pressure response per unit withdrawal rate, the predicted drawdown at hour 30 is

**240 G(30) + 120 G(18) − 360 G(6) = 70.1045 psi**.

The predicted bottomhole pressure is 4,429.8955 psia to four decimals. The eight rounded readings give an RMSE below 0.001 psi. The small residual reflects rounding in a synthetic teaching example. Field gauges and uncertain histories require separate error estimates.

## How the comparison works

The browser worker uses linear rate superposition with the [unit-rate response](pta-models.md). Contributions begin after each rate change. Recovery uses q [G(tₚ) + G(Δt) − G(tₚ + Δt)]. Its derivative is computed against the logarithm of equivalent time tₚ Δt / (tₚ + Δt). Other modes use elapsed time. The centered derivative weights the two slopes on the natural-log axis by the opposite interval width. The spacing control is in decades. Log plots omit nonpositive values. Endpoints without a two-sided estimate stay blank.

Screening uses the shared test inputs, including radius for applicable models, and the defaults and suggested free parameters for each candidate. Use Refine fit for custom settings. The solver tries multiple permeability seeds and applies bounded, damped least squares to unweighted pressure errors. Permeability can explore 0.01–100 times the starting value within physical input limits. Other variables use bounded log or inverse hyperbolic sine coordinates. Discrete fracture count stays fixed.

The solver may optimize on a subset of times, with smaller subsets for long rate schedules. It scores every in-window observation. For n observations and m fitted parameters including one variance parameter, the comparison uses

**AICc = n ln(max(RSS / n, 10⁻¹²)) + 2m + 2m(m + 1) / (n − m − 1)**

with pressure residual sum of squares RSS in psi². Compare scores only on the same observations and reference. The derivative helps interpret flow regimes and contributes no additional observations to this score. A low score can reflect nonunique parameter combinations, correlated errors or an insensitive time window. Inspect candidates near the search bounds and check the residuals at alternative starting values. Unavailable models are listed separately.

## Saving, provenance and limits

Data stay in the browser until an authorized writer chooses **Save case**. Select a field and optionally a well in that field. A saved case holds the selected fitted parameters, sample pairs, rate schedule, units, version and test settings. **Open case** recalculates the selected response at fixed values. Save the exported comparison JSON separately for the complete ranking, starting values, run identifier and package digest. Changing a case name creates a separate case. Concurrent edits require a fresh copy. Review the [data exchange boundary](osdu.md#automated-pta-cases) before sharing.

The responses assume single-phase, slightly compressible flow at constant properties. The workflow does not solve multiphase or gas pseudopressure PTA, automatically correct gauges, identify all possible test intervals, deconvolve an unknown rate history or quantify parameter uncertainty. It has no commercial project-file reader or independent field calibration. See [verification](verification.md) for the synthetic and published checks.
