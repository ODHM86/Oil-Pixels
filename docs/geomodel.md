# Geomodeling and reservoir simulation

Choose a field and open **Modeling → Geomodeling**. The wizard builds a layered model from interpreted seismic horizons and rock measurements. Its reservoir calculation estimates pressure depletion and reservoir-volume withdrawal for one producing cell. Treat all results as screening estimates, including the neural permeability estimates.

## Try the example

1. Select **New example**. The synthetic dome has 30 interpreted horizon picks. Use **Plan view** to see their distribution. Point to a cell to read its coordinates and thickness.
2. Select **Next**. Review the 36 synthetic rock observations. A property preview uses the current grid resolution.
3. Select **Next** again, then **Build grid**. The default 16 × 12 × 4 model contains 768 cells. Expect about 15.15 million m³ of pore volume and 10.82 million m³ of hydrocarbon pore volume.
4. Choose **Simulation** and **Run simulation**. The example starts at 248 bar absolute and uses a constant 165 bar producer bottomhole pressure. At day 365 the mean pressure is about 181.07 bar and the simulated cumulative withdrawal is about 141,922 reservoir m³.
5. Switch **Time**, **Top layer** and **Property** to inspect the pressure response. The red dot marks the producer when its layer is selected. **Grid CSV** includes the pressure for the selected time across all cells. **History CSV** exports the entire time series and material-balance residuals.

Engineers and the installer can save projects in the current field, update a saved version or save a copy. The project stores the source tables and settings. Reopening a saved simulation recomputes the grid and pressures. Export CSVs to preserve the exact outputs of a run. Save before navigating away.

## Supply your own data

Each table accepts pasted data or a CSV, TSV, XLS or XLSX file. Select a visible worksheet when prompted. Use a single header row, decimal points, no thousands separators, and at most 2,000 data rows and 480,000 characters per input. The units in the selectors describe the values you supply. Changing a selector reinterprets the numbers. Use one projected coordinate system and one vertical reference throughout.

### 1. Seismic horizons

Import interpreted top and base picks with common XY locations. Here is a small rectangular survey in metres.

~~~csv
x,y,top,base
0,0,1000,1010
100,0,1000,1010
0,100,1000,1010
100,100,1000,1010
~~~

Select metres or feet for XY coordinates and depth values. Depth increases downward. For two-way time, supply top and base times in milliseconds and a constant average velocity from 100 to 12,000 m/s. The time-to-depth approximation is **z(m) = v(m/s) × TWT(ms) / 2,000**. This assumes vertical travel and a shared zero-time reference. The [SEG time-to-depth definition](https://wiki.seg.org/wiki/Dictionary%3ATime-to-depth_conversion) describes the underlying approximation.

The wizard needs at least three non-collinear, distinct pick locations. Both horizontal spans must be between 1 m and 200 km. The top must be nonnegative, the base no deeper than 30,000 m and the thickness at least 0.1 m. The grid covers the full coordinate rectangle, including areas outside the control-point polygon. Check coverage in plan view. Prepare horizon interpretations from traces or SEG-Y volumes in advance. This wizard has no seismic picking, migration or spatial velocity model.

### 2. Petrophysics

The following controls match the rectangular example above.

~~~csv
x,y,depth,phi,k,sw
10,10,1002,0.19,120,0.25
10,10,1008,0.14,35,0.35
90,90,1005,0.22,190,0.20
~~~

Supply true vertical depths in the chosen length units, even when the seismic picks use time. Every control must lie within the survey rectangle and between the interpolated horizons at its location. Combine repeated locations before importing. A column called MD is treated as depth relative to the survey datum. Convert deviated trajectories to XY and true vertical depth first.

- **phi** is porosity between 0.001 and 0.8 as a fraction. **sw** is water saturation between 0 and 1. Choose fractions or percentages independently. Explicit percent signs, including Excel percentages, override the selector for that cell.
- **k** is horizontal permeability in mD between 0.001 and 100,000. **Neural gap filling** estimates only blank K cells. At least 12 measured K values must be present. The local model fits log₁₀(K) against porosity, water saturation and relative depth, then clips predictions to the training range. The grid reports the estimated count. The fit does not establish accuracy on unseen wells. Check predictions independently against withheld measurements.
- **Use well logs** reads a saved log interval in measured feet. For a vertical well, enter XY, the signed depth offset in the survey length unit, and map distinct porosity, saturation and permeability curves. The wizard converts MD into the survey unit before adding the offset. Confirm source units, particularly D versus mD. Only depths with paired porosity and saturation are included. A missing permeability curve requires neural mode and **Append** to measured controls. **Replace** discards the current input table. Both choices copy data into the project without changing the original well log.

### 3. Grid construction

Choose 2–24 cells on each horizontal axis and 1–8 layers, with at most 4,096 total cells. Cell indices start at 1. I increases with X, J with Y and K downward. The structure preview uses 16 × 12 columns. The grid step uses the requested resolution.

The top and base at each column centre use inverse-distance weights proportional to 1/d² in projected XY. An exact match uses the observation itself. Relative depth is **f = (z − top) / (base − top)**. Each column is divided into equal thicknesses. Rock interpolation uses the same weighting rule in the three coordinates X/spanX, Y/spanY and f. The algorithm interpolates porosity, saturation and log₁₀(K), then transforms K back to mD. The [Esri explanation of inverse-distance weighting](https://pro.arcgis.com/en/pro-app/3.6/help/analysis/geostatistical-analyst/how-inverse-distance-weighted-interpolation-works.htm) discusses sensitivity to the sampling pattern.

For each cell, **PV = Δx Δy Δz φ** and **HCPV = PV (1 − Sw)**. Sums are in reservoir m³. These volumes do not account for net-to-gross, fluid expansion to surface conditions, contacts or recovery efficiency. The 3D view scales each axis separately and smooths corners for display. Grid CSV gives the actual cell-centre geometry.

### 4. Single-phase pressure calculation

Set the completed cell, initial pressure and flowing bottomhole pressure (BHP). All external boundaries have zero flux. The backward Euler balance for cell i uses

~~~text
PVᵢ cₜ (pᵢⁿ⁺¹ − pᵢⁿ) / Δt = Σⱼ Tᵢⱼ (pⱼⁿ⁺¹ − pᵢⁿ⁺¹) − qᵢⁿ⁺¹
qproducer = PI (pproducer − BHP)
qother = 0
~~~

Each internal connection combines two half-cell Darcy resistances in series. The horizontal permeability is isotropic. Vertical permeability equals Kh × (Kv/Kh). A zero ratio isolates the layers. The solver applies diagonally preconditioned conjugate gradients to the linear system. See [SINTEF's finite-volume introduction, section 3.2](https://www.sintef.no/globalassets/project/geoscale/papers/ressimmatlab.pdf#page=12) and [the MRST book, chapter 12](https://www.sintef.no/contentassets/8af8db2e42614f7fb94fb0c68f5bc256/mrst-book-2015.pdf) for background.

| Parameter | Accepted range |
| --- | --- |
| Initial pressure | 1–2,000 bar absolute |
| BHP | 0.1 bar absolute to initial pressure |
| Productivity index (PI) | 0–100,000 reservoir m³/day/bar |
| Viscosity | 0.01–10,000 cP |
| Total compressibility | 10⁻⁷–0.02 per bar |
| Kv/Kh | 0–10 |
| Duration and time steps | 0.1–36,500 days in 1–72 equal steps |

Mean pressure is pore-volume weighted. Cumulative production sums end-of-step rates times step length. The residual subtracts cumulative withdrawal from the pressure-storage release, **Σ PVᵢ cₜ (p₀ − pᵢ)**. A failed balance check, invalid pressure bounds or failure to converge stops the calculation. Repeat the run at different time steps and grid resolutions before interpreting trends.

The solver assumes slightly compressible single-phase flow, constant viscosity and compressibility, aligned cells and a user-supplied PI. It approximates lateral connections by corresponding layers, even on sloping surfaces. It omits gravity, faults, saturation transport, phase changes, aquifer support and well scheduling. Water saturation affects volume only. Treat production as reservoir fluid withdrawal. Do not interpret it as stock-tank oil, water cut, reserves or a calibrated forecast.

Run `node tests/geomodel.js` to check the uniform-grid analytical benchmark, material balance, zero flow, isolated layers, interpolation, neural gap handling and unit conversions.
