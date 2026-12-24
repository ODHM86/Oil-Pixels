# Surface network

Open **Modeling → Surface network** with a field selected. Use this model to ask what wellhead pressure would be needed to carry specified rates through a gathering system to an outlet at a known pressure. Treat the result as an engineering screening case. It never changes production reports or issues commands to a controller.

## Build and inspect a case

1. The initial model copies up to three producing wells with nonzero reports, then connects them to a manifold, separator and outlet with illustrative geometry. If no qualifying reports exist, the example uses manual sources. Choose **New** to start with an empty canvas, current field snapshots or the manual example.
2. Use **Well**, **Junction**, **Separator** and **Outlet** to add elements. Choose **Pipe**, then the upstream and downstream nodes. Pipes point toward the receiving outlet. Each well and each intermediate node needs one outgoing pipe. Multiple incoming pipes may combine. Separate gathering trees may use different receiving pressures.
3. Drag a node to change the drawing. **Arrange** places nodes in flow order. Neither action changes physical line lengths or elevations. Use **Inspect element** or select a symbol, pipe or result row. Set the physical values and click **Apply edits**. Use **Remove** to delete an element and any attached pipes. **Undo** keeps up to 24 edits.
4. On a well, **Load well** copies the latest report through the selected dashboard end date. Calendar-day volumes are treated as daily rates, without an on-stream correction. The gas column initially uses reported gas. Replace it with free gas entering the pipe, on a consistent standard basis. Verify dates and the pressure budget. A zero WHP budget means unknown and prevents the rate sweep. Reopen **Load well** to refresh the source or detach it for a manual case.
5. Set receiving pressure on each outlet. Set diameter, length, rise, roughness, local loss coefficient, speed and absolute pressure limits for each pipe. Positive rise means uphill in the direction of flow. Set separator liquid capacity, gas removal percentage and pressure loss. **Fluid** edits shared properties across all branches.
6. Compare diagram labels for pressure, liquid and free gas. Node pressures refer to the inlet, including the upstream side of a separator. The node table reports inlet and discharge, separated gas and wellhead pressure margin. The pipe table lists friction, static pressure, peak velocity, peak pressure and maximum in-situ gas volume percentage. Review any messages for missing data, idle sections and limit violations. **CSV** downloads the active table in the selected units.
7. **Save network** persists the model in the current field. **Save as** creates an independent copy. **Open** restores a saved snapshot and recalculates. A draft survives navigation in the current tab for the same user and field, but a reload or sign-out clears unsaved work. Viewers can inspect, experiment locally and export. Only writers can save. Concurrent updates to an older revision are rejected.

## Rate scenarios and machine learning

**Rate scale** multiplies every source phase rate by the chosen percentage of the original source values. The manual range is 1–300%. **Rate sweep** evaluates 146 distinct scales, 5–150% inclusive, at one percentage point increments. The closest constraint is the largest ratio of calculated load to supplied limit across separator liquid capacity, pipe speed, pipe absolute pressure and source WHP. Out-of-range calculations are excluded. A scale meeting these modeled limits does not establish operational feasibility.

The highest tested scale passing the hydraulic checks is shown. **Use … in model** changes the local scale, leaving measured rates unchanged. Each scale has a solver result or an error in the scenario CSV.

With at least six successful training cases, the browser fits a small neural regression to the required peak WHP at 5% and multiples of 10%. It uses fixed nonlinear features and a regularized least-squares output layer. The overlay reports mean absolute error against the other successful solver cases in the displayed pressure units. This measures interpolation on a synthetic sweep. It gives no estimate of agreement with field data. Hydraulic calculations alone determine the passing scale. High error warrants checking the hydraulic curve and its limits directly.

## Equations and assumptions

For each phase, the downstream standard rate is the sum of incoming standard rates. At a separator, an efficiency η removes η times the entering gas through a side stream. Liquids and (1 − η) times the gas continue to the outlet. The model rejects removal of the entire flowing stream, since a dry downstream branch would leave the gas pressure boundary unspecified.

Pressure is integrated upstream from each receiving pressure using SI units and explicit midpoint steps. The equations in a flowing segment are

- Qg = Qg,std × Z × (pstd / p) × (T / Tstd), with absolute temperature, absolute pressure, standard Z = 1 and a constant working Z.
- Q = Qo + Qw + Qg, A = πD² / 4 and v = Q / A.
- ρ = mass rate / Q. Specific gravities use 1,000 kg/m³ as the water reference and 1.225 kg/m³ as the standard air reference. Viscosity is the local volume-weighted average. Re = ρvD / μ.
- Each pressure increment is (f ΔL / D + ΔK) × ρv² / 2 + ρgΔz. The elevation change and local loss K are distributed along the pipe. The solver adds the specified pressure loss across each flowing separator. Zero-flow lines are omitted from the hydraulic checks.
- Darcy f = 64 / Re at Re ≤ 2,000. At Re ≥ 4,000, f = 0.25 / [log₁₀(ε / (3.7D) + 5.74 / Re⁰·⁹)]². This implementation uses a linear interpolation between the endpoint factors. The [EPA EPANET 2.2 User Manual, pipe friction section](https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.TXT) provides the laminar and turbulent formulas and describes its own cubic transition.

Stored units are ft, in, psia, psi, bbl/d, Mscf/d, °F, cP and ft/s. The metric selector displays m, mm, bara, bar, m³/d, Sm³/d, °C, mPa·s and m/s. Both gas rate units refer to 14.7 psia and 60 °F.

The [homogeneous model discussion in Fluids](https://www.mdpi.com/2311-5521/9/3/67) describes the equal-velocity assumption and compares pressure loss predictions with experiments. Here all phases share one velocity. Liquid volume factors are unity. Temperature, Z and individual phase viscosities are constant. This excludes flashing, slip, heat transfer, acceleration, transient behavior, slugging, feedback to well deliverability, split flows and loops. A separate calibration is especially important at high gas fractions. The editor accepts up to 48 nodes and 48 pipes. Validate geometry, phase rates and pressure loss against measured operating data and equipment ratings with a qualified engineer before field decisions.

## Verification

Run `node tests/network.js` from the project root. Checks include closed-form laminar flow, isothermal gas pressure, uphill and downhill flow, separator conservation, unit round trips, topology, limits, the withheld-case neural error and solver selection even when neural predictions are intentionally wrong.
