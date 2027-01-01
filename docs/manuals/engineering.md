## Choosing a calculation and a unit basis

A well currently flows under its own pressure. Could it support 1,550 stock-tank barrels of liquid per day? Follow the worked example from fluid properties through inflow, tubing loss and artificial lift. The reservoir, pipeline and monitoring examples address separate questions. The pressure library also includes field observations.

### Using Oil Pixels 1.7.0

Choose **Field** or **Metric** before reviewing a case. Use **Modules** to run a custom calculation and **Engineering assistant** to prepare inputs. Try the synthetic examples in guest mode. To save changes, sign in to a training installation.

### Units at a glance

| Quantity | Field | Metric |
| --- | --- | --- |
| Absolute pressure | psia | bara |
| Pressure difference | psi | bar |
| Temperature | °F | °C |
| Liquid rate | STB/d | m³/d |
| Standard gas rate | Mscf/d | Sm³/d |
| Gas–oil ratio | scf/STB | Sm³/m³ |
| Length and bore | ft and in | m and mm |
| Viscosity and density | cP and kg/m³ | mPa·s and kg/m³ |

Add local atmospheric pressure to a gauge reading before entering absolute pressure. One psi equals 0.0689476 bar. One barrel equals 0.1589873 m³. One Mscf equals 1,000 scf or 28.31685 standard m³. The gas reference remains 60 °F and 14.7 psia across displays.

### Reproduce a case

Choose **Field** and **Reset** in each calculator, then **Run calculation**. Retain defaults unless a change is specified. Use **Customize units** for mixed displays. The coefficients below use the stated native units. A display change converts the values. Editing an input requires another run. Save the inputs and export results with any warnings.

<!-- page -->

## Production reports and depth-indexed logs

### A low daily volume can reflect downtime

A well reported 800 STB of oil in 24 hours yesterday and 400 STB in 12 hours today. Both days have 900 scf/STB produced gas–oil ratio (GOR) and 20% water cut. Check the on-stream oil rate before attributing the difference to depletion.

| Quantity | Calculation for today | Result |
| --- | --- | --- |
| Gas volume | 400 × 900 / 1,000 | 360 Mscf |
| Water volume | 400 × 20 / (100 − 20) | 100 bbl |
| Oil while producing | 400 × 24 / 12 | 800 STB/d |
| Total liquid while producing | (400 + 100) × 24 / 12 | 1,000 STB/d |

**Finding.** The measured oil volume halved. The average oil rate during producing hours stayed constant. Review the downtime record and meter coverage.

### Check ratios before saving

For daily volumes Qo in STB, Qg in Mscf and Qw in bbl, GOR = 1,000 Qg / Qo and water cut (%) = 100 Qw / (Qo + Qw). A zero denominator leaves a ratio undefined. Without Qg or GOR, new gas stays unknown and updates retain saved gas. One missing gas value leaves field gas and GOR unknown. A measured zero counts.

Import actual calendar-day volumes. Hours do not rescale them. **Load well** in engineering converts applicable positive-hour reports to on-stream rates. The network uses the calendar-day values. Check for recycled lift gas before estimating formation GOR.

### Keep depth and curve units separate

Measured depth (MD) follows the borehole. Imported MD of 1,524 m becomes 5,000.000 ft in storage. Curve values retain their named units. For example, a density of 2.42 g/cm³ stays in g/cm³. Set the file's null marker explicitly. A blank preserves an existing measurement during updates, while zero replaces it.

<!-- page -->

## Import scale and production history

### A source reports thousands of barrels

A spreadsheet lists oil as 0.400, gas as 0.360 and water as 0.100. The headings say thousands of STB, thousands of Mscf and thousands of bbl. In **Import production**, map each column to its phase and select the base unit. Choose **Volume multiplier → ×1,000** once. Confirm the converted quantities in the preview before saving.

| Source column | Raw value | Stored daily value |
| --- | --- | --- |
| Oil, thousands of STB | 0.400 | 400 STB |
| Gas, thousands of Mscf | 0.360 | 360 Mscf |
| Water, thousands of bbl | 0.100 | 100 bbl |
| GOR, scf/STB | 900 | 900 scf/STB |
| Water cut, % | 20 | 20% |
| Producing hours | 12 | 12 h |

Only explicitly mapped oil, gas and water volumes receive this multiplier. If the source already gives 360 Mscf, use ×1 for that file. Normalize mixed scales before import. Ratios alone cannot reveal a common factor of 1,000. Compare an absolute volume with a meter ticket.

### Plot the reporting interval

Choose 1 to 73,049 days through the end date. The range includes both endpoints and stays within 1900–2099. For a 20,000-day review, start with **Group by → Year**, then move to month, week or day around any break in the trend. Weeks begin on Monday. **Plot type** switches between line, area, bar and scatter.

Each period sums reported volumes. A gap means missing reports. The first and last periods can be partial. Compare their coverage before interpreting a fall in oil. The cumulative oil curve starts at the beginning of the selected window. Wellhead pressure averages available readings.

### Two-day check

Day one yields 400 STB oil and 360 Mscf gas. Day two yields 100 STB and 30 Mscf. Together they produce 500 STB and 390 Mscf. The combined GOR is 1,000 × 390 / 500 = **780 scf/STB**. The arithmetic mean of the two daily ratios gives 600 scf/STB because it gives both days the same weight.

<!-- page -->

## Black-oil PVT and bubble point

**Question.** At what pressure should the fluid model begin releasing dissolved gas as pressure falls? In **Black-oil PVT**, use 35 °API oil, gas gravity g = 0.72 relative to air, temperature T = 180 °F and bubble-point solution ratio Rsb = 450 scf/STB. Evaluate at P = 3,200 psia.

### Standing correlation and pressure correction [1, 2]

Use absolute pressures in psia. Stock-tank oil specific gravity is s = 141.5 / (131.5 + API). In these formulas ^ means exponentiation.

Pb = 18.2 × [(Rsb/g)^0.83 × 10^(0.00091T − 0.0125API) − 1.4]

Below the bubble point Pb, use Rs = Rsb × [(P + 25.48)/(Pb + 25.48)]^(1/0.83). At and above Pb, Rs = Rsb.

For saturated oil, the formation volume factor is the reservoir oil volume per unit stock-tank oil volume.

Bo = 0.972 + 0.000147 × [Rs × √(g/s) + 1.25T]^1.175

Above Pb, let Bob denote Bo at Pb. Calculate C = (5Rsb + 17.2T − 1,180g + 12.61API − 1,433)/100,000. The model integrates compressibility C/P to give Bo = Bob × (Pb/P)^C. Nonpositive C is rejected.

### Expected results

| Output | Default case | Change only oil gravity to 30 °API |
| --- | --- | --- |
| Bubble point | 2,001.98 psia | 2,315.79 psia |
| Rs at 3,200 psia | 450 scf/STB | 450 scf/STB |
| Bo at 3,200 psia | 1.24244 rb/STB | 1.24574 rb/STB |

Both cases remain above Pb at the evaluation pressure. The numerical Bo ratio is unchanged in reservoir m³ per stock-tank m³. Compare Pb and Bo with laboratory measurements. This model assumes conventional black oil and sweet hydrocarbon gas.

<!-- page -->

## Viscosity and gas properties

Use the 35 °API default PVT case. Temperature T is in °F, absolute temperature Tr = T + 459.67 in °R and pressure P is in psia. Viscosity is in cP, numerically equal to mPa·s.

### Oil viscosity [2, 3]

The Beggs–Robinson dead-oil viscosity is μd = 10^X − 1 where X = 10^(3.0324 − 0.02023API) / T^1.163.

Live-oil viscosity is μo = 10.715 × (Rs + 100)^(−0.515) × μd^B, where B = 5.44 × (Rs + 150)^(−0.338). Above Pb multiply the bubble-point value by (P/Pb)^m, with m = 2.6 P^1.187 exp(−11.513 − 0.0000898P).

### Gas compressibility and transport [4, 5]

Reduced pressure is P / (677 + 15g − 37.5g²). Reduced temperature is Tr / (168 + 325g − 12.5g²). The Dranchuk–Abou-Kassem solver brackets reduced density r until rZ = 0.27 × reduced pressure / reduced temperature.

Bg = Z × (Tr/519.67) × (14.7/P) in reservoir m³/Sm³. Multiply by 178.108 to express Bg in rb/Mscf. Gas density is ρg = 1.223g/Bg in kg/m³ using the metric ratio.

The Lee–Gonzalez–Eakin correlation uses gas molecular weight M = 28.97g and Xg = 3.448 + 986.4/Tr + 0.01009M.

K = (9.379 + 0.01607M) × Tr^1.5 / (209.2 + 19.26M + Tr)

μg = 0.0001 K exp[Xg × (ρg/1,000)^(2.447 − 0.2224Xg)]

### Check at 3,200 psia

Expect μo = 0.77359 cP, μg = 0.02251 cP, Z = 0.84903 and Bg = 0.85507 rb/Mscf. Assess acid gases, near-critical conditions and condensate behavior separately.

<!-- page -->

## Nodal analysis and natural flow

**Question.** Can the reservoir and tubing sustain the same liquid rate at a common flowing bottomhole pressure? The inflow performance relationship (IPR) gives the pressure available at the sandface. Vertical lift performance (VLP) gives the pressure required to reach the wellhead.

### Composite inflow [6]

Use reservoir pressure Pr = 3,400 psia and liquid productivity J = 1.2 STB/d/psi. Let Ps = min(Pr, Pb) and Qs = J(Pr − Ps). Pwf denotes flowing bottomhole pressure.

- Above Ps, Q = J(Pr − Pwf).
- Below Ps, set x = Pwf/Ps and Q = Qs + (J Ps/1.8) × (1 − 0.2x − 0.8x²).
- The model assumes constant water cut. At 100% water it uses linear inflow throughout.

The solver checks 64 positive liquid rates and refines sign changes in IPR pressure minus VLP pressure. It displays the highest accepted crossing. A residual of 0.05 psi or less checks numerical agreement. Tangencies or narrow branches can be missed.

### Case study in wellhead backpressure

Use **Nodal analysis** defaults. Keep the tubing and fluid settings on the next page. Change only flowing wellhead pressure (WHP).

| Output | WHP 250 psia | WHP 375 psia |
| --- | --- | --- |
| Liquid rate, STB/d | 1,050.13 | 787.92 |
| Oil rate, STB/d | 735.09 | 551.55 |
| Pwf, psia | 2,524.89 | 2,743.40 |

At 30% water cut the higher WHP reduces modeled oil by 183.54 STB/d. Verify the pressure trend and test-derived productivity before assigning a field cause. Theoretical open flow of 3,012.28 STB/d extrapolates to zero absolute Pwf. It does not establish a sustainable rate.

Metric displays use bara, m³/d and m³/d/bar. Convert J by multiplying by 0.1589873 / 0.0689476.

<!-- page -->

## Vertical lift and the pressure deficit

### Reproduce the tubing traverse

Select **Vertical lift** and retain the 35 °API fluid case. Use 450 scf/STB produced GOR, 30% water cut, water gravity 1.03 and gas–liquid tension 30 dyn/cm, equivalent to 30 mN/m. Specify 7,800 ft MD and 7,500 ft true vertical depth (TVD), a 2.441 in bore and 0.0018 in roughness. WHP is 250 psia. Temperature increases linearly from 110 °F to 180 °F.

### Beggs–Brill pressure gradient [7, 8]

The traverse starts at the wellhead. For a uniform inclination θ = asin(TVD/MD), the pressure increase per metre toward the sandface is

G = [ρs g sin(θ) + ρn f v² / (2D)] / (1 − Ek)

Here g = 9.80665 m/s², D is bore in m, v is mixture speed in m/s and f is the Darcy factor with a two-phase correction. Slip density ρs uses liquid holdup. No-slip density ρn uses the liquid share of local volumetric flow. Both densities are in kg/m³.

Ek = ρs v vsg / P, with superficial gas speed vsg and absolute pressure P in Pa. The solver stops at Ek ≥ 0.5. This is a numerical guard. The model represents oil and water as one liquid phase.

### Is the target feasible under natural flow?

At 1,550 STB/d the required bottomhole pressure is 2,576.87 psia. The drop is 2,326.87 psi over 7,800 ft, or 0.29832 psi/ft. The inflow model supplies 3,400 − 1,550/1.2 = 2,108.33 psia. **The target has a 468.54 psi shortfall.**

In metric units use m, mm, m³/d, bara, bar/m and m/s. Check the measured pressure profile and actual trajectory before comparing lift options.

<!-- page -->

## Horizontal flow and the inlet boundary

**Question.** Can an inlet at 250 psia deliver 1,550 STB/d through a level flowline ending at 150 psia? Treat this as a separate, isothermal line calculation. Its default 180 °F fluid temperature differs from the tubing model's 110 °F wellhead condition.

### Flow and friction [7, 8]

Use **Horizontal flow** defaults. The bore is 3.068 in and absolute roughness is 0.0018 in. The solver works back from the outlet using the vertical lift gradient with θ = 0. Gravity along a level pipe contributes zero.

- Area A = πD²/4. Mixture velocity v = (QL + Qg)/A using local volumes in m³/s.
- Reynolds number Re = ρn vD/μn uses no-slip density and viscosity in kg/m³ and Pa·s.
- For Re ≤ 2,000, Darcy f = 64/Re. For Re ≥ 4,000, the Colebrook equation is 1/√f = −2 log10[ε/(3.7D) + 2.51/(Re√f)]. The transition interpolates between endpoint factors. ε is roughness.
- The two-phase multiplier adjusts f using liquid fraction and holdup. Required inlet pressure equals outlet pressure plus the integrated gradient.

### Compare route lengths

| Result | 10,000 ft | 8,000 ft |
| --- | --- | --- |
| Required inlet, psia | 295.04 | 271.35 |
| Pressure loss, psi | 145.04 | 121.35 |
| Shortfall at 250 psia, psi | 45.04 | 21.35 |

Shortening the line alone leaves a deficit. Recheck the temperature, free gas, elevation and actual inside diameter. Fittings, chokes, heat loss and transient slugs need separate treatment.

Metric displays use m for length, mm for dimensions, bara for inlet and outlet, bar for loss, m³/d for liquid and m/s for velocity.

<!-- page -->

## Artificial lift at a fixed target rate

The well lacks about 469 psi at the 1,550 STB/d target. **Artificial lift** evaluates an electric submersible pump (ESP) and continuous gas lift as independent alternatives. Both use the same reservoir pressure, productivity and tubing case.

### Pump duty [6, 7]

Set the pump at 7,500 ft MD. Model pressure from the sandface to pump intake and from the wellhead to pump discharge. The required rise is ΔP = max(0, Pdischarge − Pintake).

| Check | Calculation | Result |
| --- | --- | --- |
| Differential | 2,473.29 − 2,005.29 psia | 468.00 psi |
| Liquid head | H = ΔP / (ρL g) | 1,340.48 ft |
| Ideal stages | Round up H / 20 ft | 68 |
| Liquid shaft power | ΔP QL / (1,000 η) | 18.14 kW |

For head in metres and power in kW, use Pa, kg/m³, local intake liquid flow QL in m³/s and efficiency η = 0.60. The assumed 20 ft head per stage must correspond to the expected rate and speed. The estimate excludes gas interference, compression, motor losses and cable losses.

### Gas-lift comparison

At 6,500 ft MD injection depth, test 31 evenly spaced gas rates from zero to 1,500 Mscf/d. Pressure margin equals available BHP minus required BHP. At 600 Mscf/d it is −13.28 psi. At **650 Mscf/d** it is +0.76 psi, the first nonnegative sample. This narrow margin warrants checking input uncertainty.

Increase only the target to 1,800 STB/d. No sampled gas rate closes the gap. Check valve and compressor constraints independently. A sampled threshold cannot establish equipment suitability. Metric displays use m, bar, bara, Sm³/d, m³/d and kW.

<!-- page -->

## Original oil in place and recovery

**Question.** How much does the remaining scenario volume change if average porosity falls by two percentage points? Open **Oil in place**. The illustrated zone spans 640 acres with 45 ft net pay. Use 25% initial water saturation, zero initial gas saturation, initial oil formation volume factor Boi = 1.24 rb/STB, 35% assumed recovery and cumulative production Np = 2,150,000 STB.

### Single-zone volumetrics

Enter percentages in the default form. Use fractions in the equations. Let A be area in acres, h net pay in ft, φ effective porosity and RF the assumed recovery fraction. One acre-foot contains 7,758.36735 barrels.

- Pore volume PV = 7,758.36735 × A × h × φ in reservoir barrels.
- Initial oil saturation Soi = 1 − Swi − Sgi, where Swi and Sgi are initial water and free gas saturations.
- Original oil N = PV × Soi / Boi in STB.
- Scenario remaining = max(0, N × RF − Np). Recovery to date (%) = 100 Np/N.

For metric inputs, PV in reservoir m³ = 10,000 × hectares × net pay in m × φ. Boi is reservoir m³ per stock-tank m³.

### Sensitivity to porosity

| Quantity | 20% porosity | 18% porosity |
| --- | --- | --- |
| Pore volume, million rb | 44.688 | 40.219 |
| Original oil, million STB | 27.029 | 24.326 |
| Remaining, million STB | 7.310 | 6.364 |

The smaller porosity estimate reduces remaining volume by about 946,000 STB at the same recovery factor. Check net-pay cutoffs and whether cumulative production covers the same zone. A commingled production total can distort the comparison.

The chart varies recovery by up to 15 percentage points either side of the input. The values describe scenarios without economic or reserves classification.

<!-- page -->

## Decline forecast and rate cutoff

**Question.** How sensitive is a five-year oil forecast to the assumed initial decline? Use **Decline forecast** and set initial oil rate qi = 1,100 STB/d, Arps exponent b = 0.6, horizon = 60 months and economic limit = 100 STB/d.

### Arps decline [9]

Use time t in years and initial nominal decline D as a fraction per year. For example, 35%/yr becomes 0.35 per year. A nominal decline and an effective annual percentage loss have different meanings.

- For b = 0, q(t) = qi exp(−Dt).
- For 0 < b ≤ 1, q(t) = qi (1 + bDt)^(−1/b).
- For 0 ≤ b < 1 and D > 0, cumulative oil N = 365.25 qi [1 − (q/qi)^(1−b)] / [(1−b)D].
- For b = 1, N = 365.25 qi ln(1 + Dt) / D. If D = 0, N = 365.25 qi t.

The calculation stops at the first of the requested horizon and the economic rate limit. A cutoff of zero disables rate truncation. A partial final month is included. Metric rates use m³/d and cumulative volume uses m³.

### Five-year results

| Assumption or result | Base | Higher decline |
| --- | --- | --- |
| Initial nominal decline | 35%/yr | 45%/yr |
| Final oil rate, STB/d | 332.51 | 264.82 |
| Forecast oil, STB | 1,091,464 | 969,291 |

Neither case reaches 100 STB/d. The higher assumed decline reduces the forecast by about 122,173 STB. As a cutoff check, raise the base case limit to 400 STB/d and verify an earlier endpoint.

Review the operating history for downtime, changing lift and workovers. The model projects user-supplied parameters without fitting a historical trend or evaluating costs.

<!-- page -->

## Surface network and separator capacity

**Question.** Is separator capacity sufficient for a 1% increase across all wells? In **Surface network**, choose **New** and **Example with manual sources**. Keep the default fluid properties and pipe geometry. Set separator liquid capacity to 3,360 bbl/d and apply the edit.

### Phase balance and hydraulics [10]

Standard phase rates sum at each junction. Separator gas removal is η times incoming gas, where η is a fraction. For a flowing pipe, actual Qg = Qg,std × Z × (Pstd/P) × (T/Tstd), using absolute pressure and temperature. Standard gas uses 14.7 psia and 60 °F.

The solver works upstream. Local volume Q = Qo + Qw + Qg, mixture velocity v = 4Q/(πD²) and density ρ = mass rate / Q.

ΔP = (f ΔL/D + ΔK) × ρv²/2 + ρg Δz

Here g is gravity, uphill Δz is positive and ΔK represents distributed local losses. In SI, pressure is Pa, length m and velocity m/s. Above Re = 4,000 the Darcy approximation uses f = 0.25 / [log10(ε/(3.7D) + 5.74/Re^0.9)]².

### Test the limit

| Quantity | Base | At 101% |
| --- | --- | --- |
| Liquid, bbl/d | 3,360 | 3,393.6 |
| Gas entering, Mscf/d | 1,800 | 1,818 |
| Gas after 94% removal, Mscf/d | 108 | 109.08 |

**Rate sweep** reports 100% as the highest tested passing scale. At 101% liquid exceeds capacity by 33.6 bbl/d. The interface also supports m³/d, Sm³/d, bara, bar, m, mm, m/s and °C.

Use free gas entering each pipe. The network assumes common phase velocity and fixed source rates. It excludes loops, split flows, flashing, slugging and feedback to well deliverability.

<!-- page -->

## Digital twin for production and drilling

**PLC gateway** displays observations forwarded with the **X-OilPixels-Telemetry** header. **Daily reports** show field history. **Simulator** controls affect synthetic scenarios only. Oil Pixels cannot send commands to equipment.

Select **Overview**, **On deck**, **Drill floor** or **Separation**. Drag to look around. Move with W/A/S/D and descend or ascend with Q/E. The scene illustrates equipment. **Cutaway** also works without WebGL.

### Production step response

At minute 15, the simulator sets a drawdown target d in percent. With liquid productivity J and reservoir pressure Pr, the target rate is Q* = J Pr d / 100. After t minutes, with time constant τ in minutes,

QL = Q* + (Q0 − Q*) exp(−t/τ) and Pwf = Pr − QL/J.

For J = 1.2 STB/d/psi, Pr = 3,400 psia and d = 30%, Q* is 1,224 STB/d. At 20% water cut and 800 scf/STB GOR, the limiting rates are 979.2 STB/d oil, 244.8 bbl/d water and 783.36 Mscf/d gas. The limiting Pwf is 2,380 psia. The displayed series approaches the target from its starting rate. Gateway pressure represents WHP, a different location.

### Drilling example [11]

Use the default bit diameter D = 8.5 in, weight W = 18 klbf, rotary speed N = 95 rpm and torque T = 6,000 lbf·ft. Penetration R ramps from 42 to 54 ft/h between minutes 15 and 25. Area A = πD²/4.

Mechanical specific energy in psi = (1,000W + 120πNT/R) / A.

The result falls from 90,480 to 70,444 psi with all other inputs fixed. Each 30-second depth increment uses average R divided by 120. At zero penetration, energy per rock volume is undefined. Surface torque can include string friction.

Metric channels use m, mm, kN, kN·m, rpm, m/h, MPa, bara, m³/d and Sm³/d. Review signal quality and timestamps before interpreting a trend.

In **Drilling → Decision replay**, the synthetic feed advances every three seconds. At both pauses, predict the direction of the next minute’s penetration rate. Compare your answer with the simulated readings and the local neural network’s forecast.

<!-- page -->

## Geomodeling from horizons and rock data

**Question.** Do the interpreted horizons and rock controls yield plausible pore volumes? Use **Geomodeling** to build a flat, uniform test model before introducing relief or variable properties.

### Interpret the survey units

Supply projected X and Y plus interpreted top and base depths in metres or feet. For two-way time (TWT), depth in metres = velocity in m/s × TWT in ms / 2,000. At 2,500 m/s, top and base times of 800 and 808 ms give depths of 1,000 and 1,010 m.

Source units define the meaning of uploaded numbers. Choose **Metric** to reproduce the example. Changing display units converts results while preserving the declared source units. Check the coordinate system and vertical datum first. Convert deviated measured depths to surveyed positions and true vertical depths before import. The wizard starts with interpreted picks and does not process raw seismic traces.

### Four-cell benchmark

| Input | Values | Units |
| --- | --- | --- |
| Four corner pairs | (0,0), (100,0), (0,100), (100,100) | m |
| Top and base at each corner | 1,000 and 1,010 | m |
| Rock control X, Y, depth | 50, 50, 1,005 | m |
| Porosity, permeability, Sw | 0.20, 100, 0.25 | fraction, mD, fraction |
| Cells in X, Y and depth | 2 × 2 × 1 | cells |

Top and base use inverse squared distance weights in XY. Rock interpolation uses normalized XY and relative depth (z − top)/(base − top). Permeability is interpolated in log10 space.

Each cell has PV = 50 × 50 × 10 × 0.20 = 5,000 reservoir m³. The four cells contain **20,000 reservoir m³** of pore volume. Hydrocarbon pore volume HCPV = PV × (1 − Sw) totals **15,000 reservoir m³**.

Use **Grid CSV** to check geometry. Do not treat HCPV as stock-tank oil. The wizard extrapolates across the full coordinate rectangle, including poorly sampled corners.

<!-- page -->

## Reservoir pressure and material balance

Use the preceding four-cell model in **Metric** units. Select the first cell in each direction as the producer. The solver estimates single-phase pressure change with closed external boundaries and one fixed flowing bottomhole pressure (BHP).

### One-day benchmark [12]

| Parameter | Value | Unit |
| --- | --- | --- |
| Initial pressure and BHP | 200 and 100 | bar absolute |
| Productivity index PI | 3 | reservoir m³/day/bar |
| Fluid viscosity | 1 | cP |
| Total compressibility ct | 0.0002 | per bar |
| Duration and steps | 1 day, 1 step | day |

The pressure balance for cell i uses end-of-step pressures. Let pi be the new pressure and pold the previous pressure. Tij is transmissibility to neighbor j in reservoir m³/day/bar.

PV_i ct (pi − pold) / Δt = Σ Tij (pj − pi) − qi

For the producer, qi = PI × (pi − BHP). All other cell withdrawals are zero. Each connection combines two half-cell Darcy resistances in series. Vertical permeability equals horizontal permeability times the Kv/Kh ratio.

### Check the result independently

The end-of-day rate is 161.77 reservoir m³/d. One backward Euler step therefore withdraws 161.77 reservoir m³. Mean pressure is weighted by pore volume.

Switching to field units displays reservoir barrels (rb) and rb/d. No surface shrinkage applies.

Mean pressure = 200 − 161.77 / (20,000 × 0.0002) = **159.56 bar absolute**.

Compare summed storage release Σ PV_i ct (pinitial − pi) with cumulative withdrawal. The residual should be close to zero. Repeat with more time steps and a finer grid to check numerical sensitivity. Different resolutions can change the rate.

Water saturation enters the volume calculation only. The model omits phase changes, gravity, faults, aquifer support and saturation transport. Withdrawn reservoir volume cannot establish an oil forecast, water breakthrough or reserves.

<!-- page -->

## Field intelligence and model evaluation

**Question.** Does a neural estimate beat repeating the preceding observation? Open **Field intelligence**, select each public example and compare the two errors. Both examples run separately from the selected field.

### Read the holdout correctly [13]

Production time series use three consecutive observations to estimate the following period. Missing dates break the sequence. A well-log target uses other curves at the same depth. The first 80% of complete pairs train the model. Later pairs test it in time or depth order.

Each standardized input x contributes linear terms and fixed nonlinear features h = tanh(Wx + b). A regularized least-squares fit estimates the output weights. Predictions return to the target units. Mean absolute error (MAE) is the sum of absolute prediction errors divided by the number of withheld observations.

| Bundled example | Neural MAE | Previous-value MAE |
| --- | --- | --- |
| EIA oil, 256 withheld months | 179.59 | 162.18 |
| SEG porosity, 95 withheld depths | 1.990 | 0.644 |

The first row uses thousand bbl/d. The second uses porosity percentage points. **The previous value wins both comparisons.** Compare like units within each row. A one-step evaluation uses known prior observations. It cannot validate a long-range forecast.

### Other automated checks

- **Neural sensitivity analysis** trains on seven solver results, withholds two and checks the suggested candidate with the engineering solver. Rerun any copied input.
- **Spreadsheet preview** flags a modified score above 4.5 when at least 12 samples have nonzero median absolute deviation (MAD). Score = 0.67449 × absolute deviation from median / MAD. Investigate metering changes before correcting data.
- **Digital twin** requires at least 32 consecutive usable points. The model compares eight recent predictions with the previous-value baseline. An alert calls for review.
- **Geomodeling** can estimate blank permeability in mD from at least 12 measured values. Check estimates against withheld measurements.

<!-- page -->

## Engineering assistant and input review

Use **Engineering assistant** to prepare a case. Select the calculator and unit basis before entering a request. The assistant proposes inputs. The server runs the selected engineering equations after your review. This workflow cannot issue equipment commands.

### Estimate oil in place at a lower porosity

Choose **Oil in place** and **Field** units. If Chrome supports the on-device language model, select **Local AI**. Try “Use 640 acres, 45 ft of net pay and 18 percent effective porosity.” The model uses the browser’s Prompt API. Availability depends on the browser and device. To enter the same assumptions directly, select **Named inputs**.

**area=640, net_pay=45, porosity=18**

Select **Read inputs**. Verify each proposed number and every remaining default. Enter 18 when the label shows %. A fractional value of 0.18 in a percent field would reduce pore volume by a factor of 100.

| Parameter | Reviewed value | Source |
| --- | --- | --- |
| Area and net pay | 640 acres and 45 ft | User input |
| Effective porosity | 18% | User input |
| Water and free gas | 25% and 0% | Example defaults |
| Initial oil FVF | 1.24 rb/STB | Example default |
| Recovery factor | 35% | Scenario assumption |
| Oil produced | 2,150,000 STB | Example default |

### Verify the result

Choose **Run calculation**. The volumetric equation gives **24,326,236 STB** of original oil. At 35% recovery, 8,514,182 STB could be recovered under the stated assumptions. Subtracting historical production leaves **6,364,182 STB** in this scenario.

Reproduce the same case in **Oil in place**. A mismatch calls for a check of the area basis, porosity scale, initial saturations and formation volume factor. A matching answer verifies the inputs and calculation. Independent measurements are still needed to support the selected values.

<!-- page -->

## Testing and sharing custom calculators

Open **Modules** in any section. **My modules** lists installed calculators for that section. **Show all sections** expands the list. Choose **Downloads** to try examples without installing them.

### Reconcile an oil test with the gas meter

Select **Daily production check → Try example**. A full-day test gives 400 STB/d of oil, 100 STB/d of water and a produced gas–oil ratio of 900 scf/STB. Exclude recycled lift gas. Select **Calculate**, then switch **Display units** to Metric.

| Output | Field calculation | Metric check |
| --- | --- | --- |
| Gas rate, Mscf/d | 400 × 900 / 1,000 = 360 | 10,194 Sm³/d |
| Liquid rate, STB/d | 400 + 100 = 500 | 79.494 m³/d |
| Water cut, % | 100 × 100 / 500 = 20 | 20% |

The package keeps a fixed unit basis. The display converts values before and after the calculation. Other examples check a well’s drawdown and productivity index or estimate reservoir pore volume.

### Write and test an expression

The installation administrator can open **Own modules development**. Give the template a unique ID and choose its sections. Each input needs a name, unit, default and valid range. Define outputs in calculation order. For gas in Mscf/d use **qo * gor / 1000**. For total liquid use **qo + qw**. If the liquid output key is **ql**, the next output may use **100 * qw / ql**.

Choose **Test and review**. Compare the results with an independent case before selecting **Export package** or **Install module**. The interpreter accepts arithmetic and selected numerical functions. It checks limits and unit names. Verify that the equations themselves use consistent dimensions.

### Review a publisher update

Obtain an **.opmodule.json** file in the **oilpixels.formula/1** format. Export a backup of your current version. Choose **Install or update**, verify the publisher’s SHA-256 checksum and review the formulas. Updates require the same ID and a higher version. The publisher handles purchases and licensing.

<!-- page -->

## Workspaces, corrections and data exchange

### Choose where reports will live

| Workspace | Typical use | Data behavior |
| --- | --- | --- |
| Guest | Demonstrate calculations | Synthetic records in isolated, temporary SQLite storage |
| Portable SQLite | Work on one host | One private database file on that host |
| MySQL | Share an installation | Server database shared by authorized accounts |

Guests have read-only access. Practice edits on a training installation. New portable workspaces store data in **config/oilpixels.sqlite**, outside the public web directory. Existing databases keep their original filename. Before moving a workspace, stop writes and copy the database and private configuration together. Verify the restored reports before resuming work.

### Correct an allocation

In **Asset hierarchy**, check the path from country through region, basin and field to reservoir and well. Check the well identifier and date before adjusting production. **Save** commits one form or reviewed production batch.

**Undo** acts once on your most recent supported hierarchy or production change, even after a reload or a switch to another field. Read the description before confirming. If an affected report has changed since the save, the application rejects the batch reversal. Compare the latest values with the original report before entering a correction.

**Delete** applies only to empty assets. Linked records prevent deletion. Verify the correct assignments before removing an unused branch.

### Prepare daily reports for OSDU

The command-line exporter prepares daily production records for a custom OSDU Storage schema. Obtain the target tenant’s mappings before export. The receiving team handles schema registration, permissions and ingestion. Oil Pixels provides an outbound file only.

For a handoff, reconcile the well identifiers, reporting dates, original units and totals. For example, 400 STB and 100 STB on consecutive days must give 500 STB after import into the receiving system. Check the gas scale independently. A 360 Mscf report represents 360,000 scf.

<!-- page -->

## Curve mapping and petrophysical checks

### Prepare the depth index

In **Well logs**, choose the well and select **Import logs**. Use an Excel worksheet, delimited text, pasted cells or an unwrapped LAS 2.0 file. MD must be in feet or metres. Review the well and depth column even when the source supplies a well name. The LAS importer uses the file’s NULL marker and the first depth curve. A unitless curve needs unit 1.

### A three-track example

A contractor supplies GRC, ILD, LLD, RHOB and NPHI. Assign GRC to gamma ray, ILD and LLD to deep resistivity, RHOB to bulk density and NPHI to neutron porosity. Keep the two resistivity codes distinct. After saving, choose **Triple combo**. Depth increases down all tracks. Nonpositive resistivities cannot be placed on a logarithmic axis. Check gaps against the source.

Use **Map curves** to correct a type after import. The assignment belongs to the saved curve. Choose **Customize tracks** to change limits, direction or scale. **Save template** stores the layout in this browser for reuse on matching curves. Review units and unmatched curves before comparing wells.

### Independent checks

In **Data exchange**, choose **Petrophysics QC**. For GR = 45 API and clean and shale endpoints of 20 and 120 API, Vsh = (45 − 20)/(120 − 20) = 0.25. The result is bounded between zero and one.

For a bulk density of 2.38 g/cm³, matrix density 2.65 g/cm³ and fluid density 1.00 g/cm³, density porosity is (2.65 − 2.38)/(2.65 − 1.00) = 0.1636. The clean-rock Archie case assumes a = 1 and m = n = 2. At Rt = 12 Ω·m and Rw = 0.08 Ω·m, Sw = √(Rw/Rt)/φ = 0.499. Values above one signal a consistency problem. Conductive shale can invalidate this estimate.

See the [USGS LAS format guide](https://www.usgs.gov/programs/national-geological-and-geophysical-data-preservation-program/las-format) and the [AAPG Archie equation](https://wiki.aapg.org/Archie_equation).

<!-- page -->

## Pressure transients and fracture conductivity

### Prepare a constant-rate oil test

Open **Pressure transients**. Paste increasing elapsed hours and absolute bottomhole pressures. Use 5 to 5,000 rows. For drawdown enter initial pressure and zero prior hours. For buildup enter the final flowing pressure and the preceding flow duration tp. With a unit step response D, pressure recovery follows D(tp) + D(t) − D(tp + t).

### Dimensionless model

Use k in md, h and L in ft, time in h, viscosity μ in cP, porosity as a fraction, total compressibility ct in 1/psi, oil rate q in STB/d and B in rb/STB. L is fracture half-length xf for a vertical hydraulic fracture and well radius for the radial dual-porosity solutions.

tD = 0.0002637 kt/(φ μ ct L²). The pressure change in psi is 141.2 q B μ pD/(k h). Dimensionless fracture conductivity is FCD = kf wf/(k xf). The model combines distributed formation inflow with fracture pressure loss. Twenty panels per wing and a ten-term numerical Laplace inversion approximate the response.

**Check.** At tD = 0.001 and FCD = π the computed pD is about 0.2454. Table 1 in Cinco-Ley, Samaniego and Dominguez reports 0.2443. The difference is about 0.44%. The test suite compares several conductivities. Early bilinear flow can approach a quarter slope. A slope alone does not identify a fracture.

### Test the recovery of a known model

The default example has 45 synthetic readings. The best match gives k = 5 md, xf = 150 ft and FCD = π. The implied fracture conductivity is π × 5 × 150 = 2,356.2 md·ft. Compare the next matches and their errors before accepting an interpretation. The example tests inversion consistency and cannot establish field accuracy.

Sources include [SPE 6014](https://doi.org/10.2118/6014-PA) and [SPE 10179](https://doi.org/10.2118/10179-MS).

<!-- page -->

## Natural fractures and model uncertainty

### Select the transfer mechanism

**Warren–Root** represents matrix and fracture storage with pseudosteady exchange. For Laplace variable s, fracture storage fraction ω and transfer coefficient λ, set u = (1 − ω)s/λ. The effective storage function is f = ω + (1 − ω)/(1 + u).

**Transient slabs** replace 1/(1+u) with tanh(√(3u))/√(3u). This convention matches the leading small-s expansion. The radial line-source response uses K₀(√(sf))/s. **Coupled** uses the Warren–Root storage function in the hydraulic fracture solution. Enter λ at the model’s reference length. A coefficient defined at the well radius must be multiplied by (xf/rw)² when changing to the half-length basis.

### Read the diagnostic

Orange points estimate dΔp/d ln t with a weighted three-point difference. Endpoints have no derivative. Nonpositive derivatives are omitted from the log plot and retained in the CSV. Short intervals amplify gauge noise. Green points represent pressure changes. Gray lines give alternative fits.

The search ranks root mean square differences in natural log pressure change for positive measurements. It samples about 120 points on long tests and reports pressure RMSE on the full series. Hydraulic cases search conductivity and refine k and xf. Radial cases search ω and λ and refine k at fixed radius. The coupled search holds ω and λ fixed.

### Check a candidate

Select the radial Warren–Root example. With a 0.30 ft radius, the reference has ω = 0.05 and λ = 0.00001. Compare the trough with the transient slab result. A weak transition can leave both parameters poorly constrained. A boundary warning calls for a different search range or a model review.

The model assumes a slightly compressible single phase, a constant rate before shut-in and no outer boundary. Exclude intervals dominated by storage, skin or changing rates. See [Warren and Root, SPE 426](https://doi.org/10.2118/426-PA) and [Stehfest, Algorithm 368](https://doi.org/10.1145/361953.361969).

<!-- page -->

## Automated PTA setup and test history

### Activate the module

Back up a 1.6.0 site. As the original installer, apply the signed 1.7.0 upgrade in **Administration**. The schema stays at 1.5.0. If Automated PTA 1.0.0 is already active, keep it. Otherwise, follow these steps. In **Automated PTA**, select **Review bundled package** or **Choose package** for automated-pta.opmodule.json. Verify the version, model list and SHA-256 digest. Choose **Install module**.

Members can open **Engineering → Automated PTA**. Guests retain the core tool. **Remove module** and **Confirm removal** disable the extension and preserve saved cases.

### Prepare a pressure series

Paste or import 8 to 5,000 pairs of increasing elapsed hours and absolute bottomhole pressure in psia at one datum. Include eight positive times in the fit interval.

| Test | Reference pressure | Rate input |
|---|---|---|
| Drawdown or injection | Before the rate change | Positive magnitude |
| Buildup or falloff | Just before shut-in | Prior rate and hours |
| Rate history | Before the first step | Signed schedule |

### Reproduce a change in production

In **Rate history**, enter up to 100 start times in hours and total rates in STB/d. Start at hour zero. Production is positive, injection negative and shut-in zero. The last pressure reading must follow the final rate change.

Enter 240 STB/d at hour 0, 360 at hour 12 and zero at hour 24. For unit step response G(t), the drop at hour 30 is 240 G(30) + 120 G(18) − 360 G(6). Copy the eight pairs below. At 12 md and 4,500 psia in the radial well on page 26, **Evaluate** should give a 70.105 psi drop.

| Time, h | Bottomhole pressure, psia |
|---|---|
| 1 | 4164.694 |
| 3 | 4129.024 |
| 6 | 4106.516 |
| 12 | 4084.006 |
| 14 | 3900.095 |
| 20 | 3866.004 |
| 24 | 3853.500 |
| 30 | 4429.895 |

<!-- page -->

## Automated PTA model selection

Choose models that reflect the completion, fluid and well history. The 38 models use single-phase, slightly compressible flow. Keep rates, reference pressure and fluid properties consistent across candidates. Treat simplified fracture and boundary models as alternative explanations for the observed response.

| Family | What to compare |
|---|---|
| Vertical wells | Finite radius, line source, storage, skin, zones and layers |
| Naturally fractured | Warren–Root exchange, transient slabs or spheres and multiple storage regions |
| Reservoir boundaries | Sealing faults, pressure support, channels, corners and closed drainage areas |
| Hydraulic fractures | Cinco-Ley and Samaniego finite conductivity, infinite conductivity and uniform flux |
| Completion geometry | Horizontal wells, partial penetration, finite lines and spherical flow |

### Check a finite-radius vertical well

Let k be permeability in md, φ porosity as a fraction, μ viscosity in cP, ct total compressibility in 1/psi and h net pay in ft. With hours as the time unit, hydraulic diffusivity in ft²/h is

α = 0.0002637 k / (φ μ ct)

For well radius rw in ft and Laplace variable s in 1/h, set x = rw √(s/α). The radial response uses the modified Bessel functions K₀ and K₁. Define Z = K₀(x) / [x K₁(x)]. Inverting Z/s gives the dimensionless pressure pD(t). The pressure drop at rate q in STB/d is 141.2 q B μ pD(t) / (k h) psi, where B is in RB/STB.

### Check wellbore storage

With dimensionless skin S and storage C in reservoir bbl/psi, replace Z with (Z + S) / [1 + 24 s C (141.2 μ / (k h)) (Z + S)]. Setting C and S to zero recovers the finite-radius response. See [Agarwal, Al-Hussainy and Ramey, SPE 2466](https://doi.org/10.2118/2466-PA) and [Cinco-Ley and colleagues, SPE 6014](https://doi.org/10.2118/6014-PA).

<!-- page -->

## Automated PTA fit and verification

### Recover a known permeability

Start with the synthetic radial **Drawdown**. The well produces 240 STB/d from 60 ft of pay at an initial pressure of 4,500 psia. The readings span 0.01 to 1,000 h. Use rw = 0.30 ft, φ = 0.18, ct = 0.000012/psi, μ = 1.2 cP and B = 1.15 RB/STB.

Start at k = 8 md. Run **Screen models**, select **Infinite radial · finite radius** and use **Refine fit** with only k free. Expect about **12 md** and kh = **720 md·ft**. Use **Evaluate** to compare a fixed parameter set. At 12 md the diffusivity is 1,221 ft²/h. The late radial derivative approaches 141.2 × 240 × 1.15 × 1.2 / (2 × 720) = **32.48 psi** per unit of natural log time.

### Compare models on the same interval

The screen adjusts each model’s default parameters. Refinement adjusts the parameters you select. The fit uses measured pressures. Let RSS be the sum of squared pressure residuals in psi² over n readings, and m the number of free parameters plus one for the noise variance. The pressure error in psi and corrected Akaike information criterion are

RMSE = √(RSS / n)

AICc = n ln[max(RSS / n, 10^(-12))] + 2m + 2m(m + 1) / (n − m − 1)

A lower AICc favors the model for the same data when n exceeds m + 1. Compare nearby results. A similar fit from a different model can leave the geometry uncertain.

### Review the evidence

Use **History** to check rate changes, **Semilog** to inspect the pressure trend and **Residuals** to find systematic departures. **Diagnostic** shows pressure change and its weighted derivative with respect to ln t. A wider spacing reduces noise but can conceal short transitions. Check geology and completion records before accepting a match.

Export CSV and run JSON. Users with field write access can **Save case** for later review in **Open case**. See [Bourdet, Ayoub and Pirard](https://doi.org/10.2118/12777-PA) for pressure derivatives and [Hurvich and Tsai](https://doi.org/10.1093/biomet/76.2.297) for small-sample model selection.

<!-- page -->

## Pressure library and rate checks

### Inspect a record before using it

Open **Engineering → Automated PTA → Pressure library**. Select a curve and review the source, units, time origin and quality flags. Download the CSV to compare the exported values with the source record. Keep the original file and the assumptions used to interpret it.

A bottomhole gauge, an acoustic fluid level and a surface pressure sensor measure different quantities. Check which instrument produced each curve. Gauge pressure requires a known atmospheric reference. A change in hydraulic head alone cannot establish absolute bottomhole pressure.

### Permian Basin buildup, series 11

Open the record for **Permian 012**. At shut-in the reported bottomhole pressure was 994.48 psia. After 98.6356 h it was 1,480.34 psia. The investigators calculated the pressures from acoustic fluid levels. The net recovery over the interval was

ΔP = 1,480.34 − 994.48 = 485.86 psi

The original study reports oil at 30 bbl/d and water at 300 bbl/d. At the same surface volume basis these sum to **330 bbl/d of liquid**. Selecting oil alone understates that sum by a factor of eleven. Gas was also present. Neither figure alone defines a valid single-phase test rate for this well.

The workbook and the study disagree on oil viscosity and formation volume factor. Check the fluid measurements and nearby well activity before interpreting the curve. The late pressure trend includes interference from offset production.

### Transfer an eligible record

For an eligible record choose **Use in test**. Verify the test type, rate basis, reference pressure, prior flow duration, well dimensions and fluid properties. Supply missing inputs from independent records. Only then choose **Evaluate**. Reference records remain available for quality checks and CSV review.

**Sources.** [Mejia-Riquer and colleagues, Mendeley Data, series 11](https://doi.org/10.17632/prpx7bh97z.1), CC BY 4.0. The library converts the workbook to CSV. [Stephen Cassel, Southwestern Petroleum Short Course, 1998, tables 7–8](https://www.swpshortcourse.org/sites/default/files/papers/1998027.pdf) describes the measurements and rates.

<!-- page -->

## Waterflood simulation with OPM Flow

### Set up the deck

Open **OPM Flow**. Use the synthetic case or a saved geomodel with a completed grid. The waterflood places an injector in the first column and a producer in the opposite corner across all layers. Inspect the local coordinates, permeability, porosity, saturation and pressure controls before interpreting a run.

For the reference grid there are 100 cells measuring 50 m by 50 m by 10 m. At 20% porosity, PV = 100 × 50 × 50 × 10 × 0.20 = 500,000 m³. Initial water saturation is 0.25. The rock has 100 md horizontal permeability and a vertical to horizontal ratio of 0.1.

### Conservation and controls

For phase α the stored surface volume per bulk volume is φ Sα/Bα. Its rate of change equals net inward phase flux per bulk volume plus sources. Mobility is relative permeability divided by viscosity. Flow solves the pressure and saturation system with the deck’s relative permeability and fluid tables.

Use **Metric**. Start at 250 bar absolute with a 300 bar injection control and a 200 bar production control. Choose 2 cP oil and 0.5 cP water. Use 365 days with 24 report steps.

### Compare the result

An isolated Debian run with Flow 2024.10 reached 256.867 bar field pressure and 29,080.51 standard m³ cumulative oil. Produced water was 1,509.47 standard m³. Injected water was 33,976.76 standard m³. The final oil rate was 85.925 standard m³/d. Numerical tolerances and solver versions can affect the result.

The included reference retains the original settings. A changed case needs a new run. Export the DATA deck, or ask the installer to configure the separate Linux worker. Engineers can submit cases to the worker. Compare observations at matching elapsed days and review mean absolute error before tuning the model. GRDECL export covers geometry. See the [OPM Flow manuals](https://opm-project.org/?page_id=955).

<!-- page -->

## Fluid and thermal exchange

### Validate a table

Open **Data exchange** and inspect the column order. The table interface retains explicit source units. An IPR and VLP comparison requires ascending liquid rates and positive absolute pressures. Compute R = PIPR − PVLP. Between two rates, estimate a crossing by q₁ − R₁(q₂ − q₁)/(R₂ − R₁). For 600 and 1,000 STB/d with residuals of 300 and −470 psi, the crossing is 755.84 STB/d.

**Boundary history** reports measured minus simulated pressure in psi. **Black oil PVT** validates ascending pressures, positive volume factor and viscosity, and nonnegative solution GOR. Export the exact input and output tables with their run identifier.

### Fluid characterization

Enter component mole percent, critical temperature in K, critical pressure in bar absolute, acentric factor, mixture temperature and pressure. Use one state for all rows. Mole percentages must sum to 100. The Peng–Robinson screen uses zero binary interaction and returns real roots with Z greater than the reduced covolume B.

Z³ + (B − 1) Z² + (A − 3B² − 2B) Z − (AB − B² − B³) = 0.

The separate Wilson estimate solves the Rachford–Rice material balance for a vapor fraction. For 80 mol% methane and 20 mol% normal butane at 300 K and 40 bar, the demonstration gives Z = 0.7952 and an estimated vapor fraction of 0.828. Use a calibrated equilibrium model to establish stable phases. See the [IDAES cubic equation guide](https://idaes-pse.readthedocs.io/en/2.11.0rc1/explanations/components/property_package/general/eos/cubic.html).

### Steam delivery

Heat loss in kW is U π D L ΔT / 1,000 for U in W/(m² K) and lengths in m. Subtract loss divided by mass rate and latent heat from inlet quality. At 3 kg/s, inlet quality 0.8 and latent heat 1,900 kJ/kg, a 509 kW loss reduces quality to 0.711. This steady screen holds pressure constant. It cannot resolve subcooling or transient heat storage.

<!-- page -->

## Field planning and acquisition economics

### Reconcile operations

Choose a field, then open **Operations dashboard**. Separate budget authorizations from actual spending. Record a work order and review the cost variance. A planned expense and the posted cost for that same job must appear only once in a valuation. Record partner interests and abandonment timing. Check whether the input is gross or net before transferring a scenario.

**Example.** A facility produces 1,000 bbl/d of liquid at 60% water cut. Gross oil is 400 STB/d. A disposal rate of USD 2 per barrel of water costs USD 1,200 per day. At 75% working interest the expense share is USD 900 per day. An NRI of 60% assigns 240 STB/d of revenue before taxes. Do not deduct the same royalty twice.

### Build an acquisition case

In **Acquisition economics**, review the history and identify gaps before choosing a decline model. Separate developed production from risked upside. Check whether the rate stays below the latest tested deliverability. Use independent prices, basis adjustments, working interest, net revenue interest, taxes and operating costs.

For end-of-month net cash flow CFm and an effective annual discount rate r, the present value is the sum of CFm/(1+r)^(m/12). PV-10 uses r = 0.10. IRR solves the zero-NPV equation for the specified cash flows. Cash flows with repeated sign changes may have multiple roots. Review the convention used for initial capital and the proposed purchase price.

### Challenge the result

Change oil price, water cost and decline one at a time. Check the economic limit date and the discounted retirement cost. Compare the developed base against the proposed price. Inspect the percentile convention before using a Monte Carlo range. A scenario haircut is a user assumption. The tear sheet records a screening result for review by the responsible team.

Export the cash flow and the JSON evidence. Record the run ID, input basis and version. The engineering and economic examples are educational and use synthetic assumptions. Independent reserves, fiscal and commercial reviews remain essential.

<!-- page -->

## Verification and portable records

### Choose a source

In **Field lab**, change reservoir pressure, productivity index, wellhead pressure and water cut. The default sample well gives 1,050.13 STB/d liquid and 735.09 STB/d oil at 2,524.89 psia flowing bottomhole pressure. At a reservoir pressure of 3,400 psia, drawdown is 875.11 psi. The green marker locates the operating point. If no verified intersection exists, examine the curves before assuming a feasible rate.

Select **Texas statewide**. Monthly crude volumes from the [Railroad Commission of Texas](https://www.rrc.texas.gov/oil-and-gas/research-and-statistics/production-data/texas-monthly-oil-gas-production/) exclude condensate. Divide by the calendar days in the month for the mean daily rate. For the EIA national series, multiply the published thousand bbl/d by 1,000 and then by days for the monthly volume. These two series have different geographical and reporting bases.

### Preserve a study

**App Store** displays the available tools. Inspect a manifest and check the engine, units, versions and tolerance. Select the entries for a study and export a bundle. Only the original installation administrator can install a formula in the workspace. A catalog description for an external worker does not install that worker.

**Data exchange** records each route by field, pad, wellbore, completion, surface node, flowline and effective date. A later record changes the route as of that date. Select the report date to reconstruct connectivity. Export all revisions before handing the data to another team.

### Reproduce a production workflow

The appendix lists the 69 interactive examples in **Production workflows**. For each example, choose the PDF day and workflow, check the units, then select **Reset example**. The result updates automatically for the example. Change one input and select **Calculate**. Compare the result against the stated model and its limits. Input tables retain their explicit column units. The original course documents remain separate.

<!-- page -->


## Bibliography and verification

These sources describe the underlying methods. The equations and worked examples in this guide follow the Oil Pixels implementation. Publisher access conditions apply to individual papers.

### Fluid properties

- [1] Standing, M. B. (1947). Pressure–volume–temperature correlation for California oils and gases. API Drilling and Production Practice, 275–287. [Texas A&M lecture notes](https://blasingame.engr.tamu.edu/z_zCourse_Archive/P663_20B/P663_20B_Lectures_%28web%29/P663_20B_Lec_01_RESENG_%28v20200718%29_%28pdf%29.pdf#page=69).
- [2] Vasquez, M. and Beggs, H. D. (1980). [Correlations for fluid physical property prediction](https://doi.org/10.2118/6719-PA).
- [3] Beggs, H. D. and Robinson, J. R. (1975). [Estimating the viscosity of crude oil systems](https://doi.org/10.2118/5434-PA).
- [4] Dranchuk, P. M. and Abou-Kassem, H. (1975). [Calculation of Z factors for natural gases using equations of state](https://doi.org/10.2118/75-03-03).
- [5] Lee, A. L., Gonzalez, M. H. and Eakin, B. E. (1966). [The viscosity of natural gases](https://doi.org/10.2118/1340-PA).

### Production, drilling and reservoirs

- [6] Vogel, J. V. (1968). [Inflow performance relationships for solution-gas drive wells](https://doi.org/10.2118/1476-PA).
- [7] Beggs, D. H. and Brill, J. P. (1973). [A study of two-phase flow in inclined pipes](https://doi.org/10.2118/4007-PA).
- [8] Colebrook, C. F. (1939). [Turbulent flow in pipes](https://doi.org/10.1680/ijoti.1939.13150).
- [9] Arps, J. J. (1945). [Analysis of decline curves](https://doi.org/10.2118/945228-G).
- [10] Swamee, P. K. and Jain, A. K. (1976). [Explicit equations for pipe-flow problems](https://doi.org/10.1061/JYCEAJ.0004542).
- [11] Teale, R. (1965). [The concept of specific energy in rock drilling](https://www.sciencedirect.com/science/article/pii/0148906265900227).
- [12] Lie, K.-A. (2019). [An introduction to reservoir simulation using MATLAB/GNU Octave](https://doi.org/10.1017/9781108591416).

### Data and numerical checks

- [13] Huang, G.-B., Zhu, Q.-Y. and Siew, C.-K. (2006). [Extreme learning machine theory and applications](https://doi.org/10.1016/j.neucom.2005.12.126).
- Public examples use [EIA monthly oil data](https://www.eia.gov/dnav/pet/hist_xls/MCRFPUS2m.xls) and [SEG tutorial logs](https://github.com/seg/tutorials-2016/tree/master/1610_Facies_classification). Source notes accompany the sample CSV files.
- Reproduce the checks with tests/engineering.php, tests/units.js, tests/network.js, tests/geomodel.js, tests/twin.js, tests/ml.js, tests/modules.js and tests/modules.php in the corresponding release. Software checks establish reproducibility. Field calibration requires measured data.

## Custom dashboards

Under Planning, add or drag a tile onto a new dashboard. Map X and Y to daily field values or paste your own table with named columns and units. Reorder by dragging the handle or using arrows. Save dashboards retains the layout and any pasted table for this browser, account and field.
