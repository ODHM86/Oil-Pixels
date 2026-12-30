# Completion and surface workflow guide

The 23 browser calculations below correspond to PETR 5316, days 8–13. Page numbers refer to PDF pages in the supplied 2026 lecture handouts. All examples use editable assumptions. No slide images or course files ship with Oil Pixels. These are preliminary engineering exercises. They cannot certify equipment, select safe working pressures or control a well.

Open the course exercises, choose the day and select the workflow. Replace the example values and calculate. Scalar inputs and outputs use the selected display units. Paste numeric tables without headers, one row per line, separated by commas, tabs or semicolons, with a decimal point. Table units stay as labeled. Missing cells and negative readings are rejected. An em dash denotes an undefined result. Plots use the same calculation as the results. Exported CSV rows carry their displayed units.

## Day 8 · Fracturing and rock mechanics

| PDF pages | Calculation and checks |
| --- | --- |
| 3–11 | A uniaxial core test gives E = stress / axial strain, ν = lateral expansion / axial shortening, G = E/[2(1+ν)]. Use positive microstrain magnitudes. Opening is normal to the minimum compressive principal stress. Equal minima leave the plane unresolved. |
| 9–12 | Enter matched P and S slowness logs in μs/ft, density in lb/ft³, pressure above atmosphere and TVD. With R = Δts/Δtp, ν = (R²−2)/(2R²−2), G = ρVs², E = 2G(1+ν). For zero tectonic stress and Biot coefficient 1, σh = Pp + ν(σv−Pp)/(1−ν). Dynamic elastic properties require local static calibration. See [SLB on Poisson ratio](https://glossary.slb.com/en/terms/p/poissons_ratio.aspx). |
| 12–14 | Supply six or more increasing rate steps and stabilized bottomhole pressures. Fit two lines at each candidate split with at least three points per side. Minimize total squared residuals among nonnegative decreasing slopes whose intersection lies in the break interval. The synthetic example breaks at 4 bbl/min and 5,450 psig. Closure and ISIP are independent user picks. |
| 15–17 | Hydraulic hp ≈ Q (bbl/min) × ΔP (psi) / 40.8. Divide by fractional efficiency for shaft power. Compare average velocity and split rate with user-entered data. No equipment ratings are inferred. |
| 18–26 | Cumulative passing percentage excludes material retained on the named sieve. The accepted fraction passes the coarse sieve and is retained by the fine sieve. D50 interpolates in log opening. Generated fines are divided by original crush sample mass. No standards certification is implied. |

## Day 9 · Fluids and fracture geometry

| PDF pages | Calculation and checks |
| --- | --- |
| 3–9 | Fit τ = Kγⁿ to two measured shear stress and rate pairs. Evaluate 1,000Kγⁿ⁻¹ in cP with τ in Pa. Compare gas mass quality ρgQg/ΣρQ with volumetric gas share Qg/ΣQ at actual conditions. |
| 11–17 | For N symmetric fractures of half-length x, contact area is 4Nxh and proppant mass is 2Nxh times projected loading. Interpolate pack permeability between two measured stress points at the same loading. Fcd = kf w/(kx) with w in ft. The single-fracture limiting skin is ln(2rw/x). With u = ln(Fcd), finite skin is ln(rw/x) + (1.65 − 0.328u + 0.11u²)/(1 + 0.18u + 0.064u² + 0.005u³), following [AGH Drilling, Oil, Gas, Eq. 9](https://journals.bg.agh.edu.pl/DRILLING/2017.34.1/drill.2017.34.1.157.pdf#page=4). This implementation restricts that fit to 0.1–100. Skin is per fracture. Fracture propagation, interacting wells and pressure-dependent fracture geometry require a separate model. |
| 15–17 | Solve buoyant weight versus drag by bisection in particle Reynolds number with Cd = max(24(1 + 0.15Re^0.687)/Re, 0.44), a continuous approximation to [Schiller–Naumann](https://doc.comsol.com/6.3/doc/com.comsol.help.cfd/CFDModuleUsersGuide.pdf#page=650). SI dimensions internally. Compare horizontal slot gradient with buoyancy via Nc = 12μQ/(h Δρ g w³). Project fall over one wing only. No wall, bridging or hindered-settling correction. |
| 18–28 | Per clean gallon with C lb of sand, yield = 1 + C/ρs. Divide total mass by yield. At 8 lb/gal added, 8.43 lb/gal carrier and 22.1 lb/gal grains give 12.06 lb/gal slurry. Compare inside and outside columns using ΔP = ΔPsurface + 0.052 TVD Δρ in psi, ft and lb/gal. |

## Day 10 · Diversion and completion inflow

For pages 1–11 add the static head of the average gas and liquid columns to the measured wellhead gauge pressure. A separate observed seating fraction summarizes a bench test. Neither result predicts ball integrity or fracture placement.

For pages 12–14 and 22–23 the two single-phase workflows solve D = Aq + Bq² with the positive root 2D/(A+√(A²+4BD)). Oil uses D = Pr − Pwf in psi and q in STB/d. Gas uses D = Pr² − Pwf² with absolute pressures in psia and q in Mscf/d. Convert all radii and lengths to feet. Use mD, cP, lb/ft³ and absolute °R.

- Formation skin Sd = ln(rd/rw)(k/kd−1). Partial penetration adds Sp = (h/hp−1)[ln(h√(k/kv)/rw)−2]. Compaction adds Sc = h(k/kc−k/kd)ln(rc/rp)/(Lp N).
- Multiply ln(re/rw) − 0.75 + Sd, Sp + Sc and 2Lghk/(kg N rp²) by the same coefficient to get each linear resistance. For oil this coefficient is 141.2μBo/(kh). For gas it is 1422μZT/(kh).
- The reservoir and tunnel inertial terms are F β(k)/(h²rw) and F β(kc)/(rp Lp² N²). Oil uses F = 2.3×10⁻¹⁴ Bo²ρ. Gas uses F = 3.161×10⁻¹² γgZT. The reservoir β constant uses **positive** 10¹⁰ as in [Tek, summarized in Table 2.1](https://recherche-expertise.asnr.fr/sites/default/files/documents/larecherche/formation_recherche/theses/theses-soutenues/psn-res/2018-These-SWAIDAN.pdf#page=56) and the tunnel slide. This resolves the conflicting exponent in the formation slide. β(k) = 2.33×10¹⁰/k^1.2.
- Gravel adds Fg × (1.47×10⁷/kg^0.55) Lg/(N² rp⁴) with Fg = 9.20×10⁻¹⁴ Bo²ρ or 1.263×10⁻¹¹ γgZT. Setting packed length to zero reproduces the perforated rate. Validate empirical inertial coefficients with flow tests. No sand-failure or multiphase prediction is made.

## Days 11–13 · Measurement and boosting

| Day / PDF pages | Calculation and checks |
| --- | --- |
| 11 / 2–5 | Multiply each test rate by producing hours/24, apply stock-tank shrinkage to oil, and subtract lift gas from gross gas before integration. Multiply each phase by its independent measured/theoretical allocation factor. The sample converts 1,000 STB to 830 STB across four wells, yielding 332, 249, 166 and 83 STB. No production is posted. |
| 11 / 2–3, 30–32 | For independent uncertainties and exact sales, distribute the mismatch in proportion to each variance. Reject negative allocations. |
| 11 / 6–9, 19–20 | Multiply phase velocity by occupied pipe area. Use gas P/T/Z conversion with 14.7 psia, 60 °F, Zstd = 1. Exclude additional dissolved gas release. |
| 11 / 10–17 | Ideal tangential inlet v = Q/A, acceleration in g = v²/(rg), residence = V/Q. The cyclone calculation uses actual volumes. |
| 11 / 28–32 | For gas-free liquid, fw = (SGmix−SGo)/(SGw−SGo). Recompute with the specified SG bias and compare net oil. Avoid interpreting gas carry-under as water. |
| 11 / 21–26, 33–37 | Pair simultaneous readings with positive references. Report signed bias, mean absolute percentage error, root mean square relative error and exceedances. |
| 12 / 1–6, 21, 44–45 | Interpolate intersections of available and required pressure curves with and without pump differential. Only a unique intersection for each curve allows an incremental-rate comparison. |
| 12 / 11–12, 30–32, 41–47 | For dry gas, use T₂/T₁ = (P₂/P₁)^((n−1)/n). For an ideal isentropic comparison set n = k. Divide the ideal rise by isentropic efficiency. Gas power = mass rate × cp × actual rise. Subtract cooler duty from the heat rate. See [NASA Glenn compressor thermodynamics](https://www.grc.nasa.gov/www/k-12/VirtualAero/BottleRocket/airplane/compth508.html). This does not model wet-gas heat transfer. |
| 12 / 13–26, 35–37 | Displacement × rpm minus measured delivery gives internal slip. Subtract external bypass and line outflow, then divide by line volume times effective compressibility to estimate the instantaneous liquid pressure derivative. |
| 13 / 2–13, 17–24 | Convert standard free gas to actual suction conditions. Split total flow across identical units. Estimate input power as [Ql ΔP + Ps Qg ln(Pd/Ps)]/η in consistent units. Compare entered capacity and power limits. No bypass logic or shutdown settings are generated. |
| 13 / 12–18, 25–27 | Historical operating days divided by repairs estimates time between repairs. Adjust incremental oil by availability and calculate simple undiscounted payback from daily contribution. Negative or zero contribution has no payout. |

Conceptual slides on field layouts, vendors, videos and hardware remain context. The implementation does not reproduce vendor curves or proprietary simulators. Computation stays in the current tab with no asset writes, tenant records or equipment access. An external handoff needs source asset IDs, sample times, reference conditions, input units and method revision. No OSDU tenant has validated these calculations. Run `node tests/course-surface.js` for the synthetic examples, unit identities and failure cases.
