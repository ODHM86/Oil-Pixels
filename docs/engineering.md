# Engineering calculations

Use these deterministic estimates to screen cases, identify missing data and plan a review with a qualified engineer. A matched well test, measured PVT, equipment curves, pressure ratings and operating constraints are essential before field use. The examples supplied with the application are synthetic.

## Input conventions

The table lists native calculation units. Use the [display unit controls](units.md) to convert inputs and results in the browser.

| Quantity | Basis |
| --- | --- |
| Pressure | Absolute psia. Convert a gauge reading using local atmospheric pressure. A pressure difference is in psi. |
| Temperatures | °F. Gas calculations convert to °R by adding 459.67. |
| Oil and water | Stock-tank barrels, STB. A liquid rate combines both at surface conditions. |
| Gas | Standard conditions of 60 °F and 14.7 psia. Mscf means 1,000 scf. |
| GOR | Produced gas or dissolved gas per stock-tank barrel of **oil**. Lift gas is entered separately. |
| Water cut | Water as a percentage of total surface liquid. Enter 30 for 30%. |
| Well path | Measured depth in ft runs from wellhead to sandface. The modeled angle above horizontal is asin(TVD/MD). Equipment positions use measured depth. |
| Pipe dimensions | Internal diameter and absolute roughness in inches. Use the actual bore. |
| Productivity | Total liquid STB/d per psi drawdown. Use a stabilized test under similar conditions. |

For a well with measured volumes, divide oil and water volumes by hours on stream and multiply by 24 to estimate an on-stream daily rate. Confirm whether the gas meter includes recycled lift gas, which must be removed before calculating formation GOR. Check date alignment between pressures and rate tests.

## Black-oil PVT

The model is for conventional black oil with sweet hydrocarbon gas. It omits acid gas, nitrogen correction, near-critical effects, compositional changes, volatile oil and condensate dropout. At fixed temperature the oil sweep includes the selected pressure and, when within the supported interval, the bubble point.

* **Standing.** With oil gravity API, gas gravity g, temperature T and bubble-point solution ratio Rsb, compute Pb = 18.2 × [(Rsb/g)^0.83 × 10^(0.00091T − 0.0125API) − 1.4]. Below Pb, invert this expression for Rs. Above Pb, keep Rs at Rsb. Use stock-tank oil specific gravity 141.5/(131.5 + API). For saturated oil, Bo = 0.972 + 0.000147 × [Rs × √(g/SG_o) + 1.25T]^1.175. See [Standing’s 1947 work summarized by Texas A&M](https://blasingame.engr.tamu.edu/z_zCourse_Archive/P663_14B/P663_14B_Lectures/P663_14B_Mod_01c_RESENG_%28Reservoir_Fluids%29_%5Bv20140727%5D_%28pdf%29.pdf#page=47) and the [1.25T equation variant](https://petroleumengineers.net/formula/oil-formation-volume-factor-beggs-standing-correlation-1-ppb/).
* **Undersaturated oil.** [Vasquez and Beggs](https://onepetro.org/JPT/article-abstract/32/06/968/121824/Correlations-for-Fluid-Physical-Property) provide the pressure-dependent compressibility. This implementation integrates Co = C/P at constant composition so Bo(P) = Bob × (Pb/P)^C. C = (5Rsb + 17.2T − 1180g + 12.61API − 1433)/100000. Use a representative gas gravity. No correction for separator pressure and temperature is applied. A nonpositive C causes a validation error.
* **Oil viscosity.** The [Beggs and Robinson](https://onepetro.org/JPT/article-abstract/27/09/1140/164958/Estimating-the-Viscosity-of-Crude-Oil-Systems) dead and live oil correlations apply through Pb, followed by the Vasquez–Beggs pressure correction. See the [USGS calculation notes](https://pubs.usgs.gov/tm/07/c16/tm7c16.pdf#page=36) for the temperature and gravity terms. Oil density follows a mass balance including solution gas.
* **Gas.** Use Standing's hydrocarbon pseudocritical temperature 168 + 325g − 12.5g² °R and pressure 677 + 15g − 37.5g² psia. Compute Z by bracketing reduced density in the [Dranchuk–Abou-Kassem equation](https://doi.org/10.2118/75-03-03). Check the residual before accepting the result. Gas volume follows the real gas law with Z at standard conditions taken as one. Gas viscosity uses [Lee, Gonzalez and Eakin](https://doi.org/10.2118/1340-PA). Reference air and water densities are 1.223 and 999.016 kg/m³.

The input bounds are software guards. Empirical limits vary by correlation. Standing's original data covered approximately 100–258 °F, 130–7,000 psia bubble point, 20–1,425 scf/STB, 16.5–63.8 °API and gas gravity 0.59–0.95. Low-pressure Rs, near-surface temperature and high-pressure viscosity values may be extrapolations. Gas Z estimates below reduced pressure 0.2 need additional scrutiny. The solver limits traverses to 14.7–8,000 psia. Compare predicted Pb, Rs, Bo, viscosity and density against laboratory data before using a case.

## Inflow, vertical lift and horizontal transport

For reservoir pressure Pr and productivity J, define Ps = min(Pr, Pb) and Qs = J(Pr − Ps). The upper branch is linear in pressure drawdown. Below Ps the total liquid rate is

    Q = Qs + (J Ps / 1.8) × [1 − 0.2(Pwf/Ps) − 0.8(Pwf/Ps)²].

The solver inverts this relationship at each requested rate. The zero-pressure extrapolation gives theoretical open flow. This adapts [Vogel's solution-gas-drive IPR](https://doi.org/10.2118/1476-PA) to total liquids by assuming fixed water cut. At 100% water the model uses linear inflow. High or changing water cut can require independent oil and water inflow models. See [the composite IPR discussion](https://manual.whitson.com/modules/well-performance/nodal-analysis/index.html).

The [Beggs–Brill model](https://onepetro.org/JPT/article-abstract/25/05/607/165212/A-Study-of-Two-Phase-Flow-in-Inclined-Pipes) estimates liquid holdup and friction for a two-phase mixture. The implementation uses the [updated regime map](https://wiki.whitson.com/pipeflow/correlations/beggs_brill/index.html), uphill correction with [sin(1.8θ)](https://ctes.nov.com/documentation/technotes/Tech%20Note%20Basic%20Hydraulics.pdf#page=21), and the following assumptions.

1. Combine oil and water into one liquid phase. Use local PVT, a water volume factor of one, constant water viscosity of 0.6 cP and volume-weighted liquid viscosity. Use the entered surface tension. Ignore emulsions and gas solubility in water.
2. Free gas at each station equals oil rate times produced GOR less dissolved GOR, plus any injected gas above the valve. Use the entered gas gravity for both gases.
3. Compute phase velocities in SI units. Limit liquid holdup between the no-slip liquid fraction and one. Interpolate segregated and intermittent holdups in the transition regime. Use [Colebrook](https://doi.org/10.1680/ijoti.1939.13150) for a turbulent Darcy friction factor, 64/Re below Re 2,000 and a linear interpolation up to Re 4,000. Apply the Beggs–Brill two-phase friction multiplier.
4. Divide the sum of slip-density gravity and no-slip-density friction gradients by 1 − Ek, where Ek = slip density × mixture velocity × superficial gas velocity / absolute pressure, all in SI. A conservative numerical guard stops the calculation at Ek ≥ 0.5. This guard has no equipment-rating significance.
5. Integrate with a midpoint step from a known downstream boundary. Use 24–360 segments per section, nominally 75 ft. Temperature varies linearly along tubing and is constant in a level pipe. The horizontal profile is reported from inlet to outlet. Rate sweeps use up to 24 flow rates, reaching twice the target where possible.

The original air–water experiments used 1 and 1.5 in pipes at low pressures. Field use extrapolates those data. Calibrate against measured pressure gradients. The model omits trajectory changes, fittings, chokes, thermal simulation, transient flow and slug tracking.

**Nodal analysis.** The scan samples 64 positive liquid rates up to theoretical open flow. Each sign change in the difference between available and required bottomhole pressure is refined by bisection. Accepted intersections must balance to 0.05 psi or better within the numerical model. The largest accepted rate is displayed. The solver can miss tangencies, narrow branches and roots outside the supported range. A missing root leaves the balance fields empty. Review multiple intersections and stability independently.

## Artificial lift

Both options use the same fixed liquid target and inflow relationship. Compare alternatives separately.

**Electrical submersible pump.** Integrate upward from flowing sandface pressure to find intake pressure. Integrate downward from wellhead pressure to find required discharge. Positive pressure difference gives the pump duty. Estimate head as ΔP/(ρg), round up head divided by assumed stage head, and compute shaft kW from ΔP × local liquid flow / pump efficiency in SI. Use the head and efficiency from the proposed manufacturer's curve at expected downhole rate and speed. The estimate uses intake liquid density and excludes gas compression, gas interference, viscosity derating, stage-by-stage behavior, motor and cable losses, cooling, thrust, startup and operating limits. Check free gas volume and any separator or gas handler. See the [Baker Hughes submersible pump handbook](https://dam.bakerhughes.com/m/4e3805415bea2412/original/Baker-Hughes-submersible-pump-handbook-Version-13.pdf) and [SPE's study of gas effects in ESP stages](https://doi.org/10.2118/173969-PA).

**Continuous gas lift.** The model tries 31 equally spaced rates from zero through the maximum. It adds gas to the tubing above the injection depth. The first sufficient rate is the first sampled rate at which required bottomhole pressure is no higher than inflow pressure. The lowest BHP case minimizes required pressure among the sampled points. Either can occur at a sweep endpoint. The pressure at the valve refers to the tubing side. Surface injection pressure, valve differential, annular pressure, capacity, unloading, compressor power, availability and economics require a separate [gas lift design](https://onepetro.org/spe/general-information/1639/Gas-lift-system-design).

## Oil in place and decline

**Volumetrics.** Compute initial stock-tank oil as 7,758.36735 × acreage × net pay × effective porosity × (1 − Swi − Sgi) / Boi with saturations and porosity converted to fractions. This is the exact acre-foot conversion to the indicated precision. Apply an assumed recovery fraction and subtract cumulative oil within the same boundary, flooring remaining recoverable oil at zero. The sensitivity varies the assumed recovery factor by up to 15 percentage points either way. See [University of Mosul reservoir engineering notes](https://uomosul.edu.iq/en/petroleumengineering/wp-content/uploads/sites/8/2023/09/Applied-Petroleum-Reservoir-Engineering.pdf#page=46) and [SPE's resources and reserves models](https://onepetro.org/spe/general-information/2082/Resources-and-reserves-models). The result is a single-zone scenario. It carries no reserves classification.

**Decline.** [Arps](https://doi.org/10.2118/945228-G) uses q = qi(1 + b Di t)^(−1/b) for b > 0, with the exponential limit for b = 0. Use annual nominal Di as a fraction, time in years and qi in STB/day. Integrate analytically using 365.25 days/year, including the logarithmic case b = 1 and flat production when Di = 0. The first economic limit or horizon ends the forecast. The final period can be fractional. Entering zero as the limit disables the rate cutoff. This is an assumed trend without history matching, workovers, interference or shut-ins. Confirm boundary-dominated flow and stable operations before forecasting.

## Verification

From the application root run `php tests/engineering.php`. PHP 8.2 or newer and the library file are sufficient. No database or network is used. The tests include the following independent numerical comparisons.

| Check | Expected result |
| --- | --- |
| [DAK, reduced pressure 1.5 and reduced temperature 1.1](https://f0nzie.github.io/zFactor/articles/Dranchuk-AbouKassem.html) | Z = 0.4463987 |
| DAK, reduced pressure 1.5 and reduced temperature 2.0 | Z = 0.9551087 |
| DAK, reduced pressure 3.5 and reduced temperature 1.7 | Z = 0.8619509 |
| [Fluids horizontal Beggs–Brill example](https://fluids.readthedocs.io/fluids.two_phase.html#fluids.two_phase.Beggs_Brill) with 0.6 kg/s and mass quality 0.1 | 686.97245068 Pa/m |
| Laminar vertical water, 20 mm bore, velocity 0.01 m/s, viscosity 0.001 Pa·s, density 1,000 kg/m³ | 9,807.45 Pa/m |

The suite also checks saturation behavior, nodal pressure balance, pressure boundaries, ESP stage rounding, gas injection selection, cumulative volume, fractional economic cutoffs and invalid inputs. These comparisons verify software behavior. Field accuracy remains unverified.
