# Pressure transient analysis

For the optional 38-model library, see [Automated PTA](automated-pta.md). The guide below describes the original four-family tool.

Use **Engineering → Pressure transients** for constant-rate drawdown or a single buildup following a constant-rate period. Select a model family, check the units and run the synthetic example before loading measurements. Review the pressure change and its log-time derivative together. Compare alternatives even when a curve looks convincing.

## Input and interpretation

Supply 5–5,000 increasing positive elapsed times in hours and positive absolute bottomhole pressures in the selected unit. Paste two columns or choose CSV or TSV. Use decimal points. Accepted time headings include `time` and `hours`. For drawdown set producing time to zero and enter the initial pressure as reference. For buildup use positive prior producing time and pressure at shut-in as reference. Each pressure change must be positive. Check gauge datum, rate history, shut-in timing and clock synchronization separately.

Use q in STB/d, B in reservoir barrels per stock-tank barrel, μ in cP, h and L in ft, total compressibility cₜ in 1/psi, k in md and total porosity φ as a fraction. L denotes fracture half-length for fractured solutions and well radius for the radial solution. The solver uses

- tD = 0.0002637 kt / (φ μ cₜ L²)
- Δp = 141.2 q B μ pD / (k h) in psi
- FCD = kf wf / (k L), with conductivity kf wf in md·ft
- Buildup response = drawdown(tp) + drawdown(Δt) − drawdown(tp + Δt)

## Numerical method and model choice

The finite-conductivity vertical fracture uses 20 equal panels per symmetric wing. In Laplace space the matrix combines the panel integral of the modified Bessel K₀ kernel and its mirror with fracture resistance proportional to π min(x,ξ)/FCD. The source singularity is integrated analytically. A normalized influx solution gives well pressure, inverted using ten Stehfest terms. The radial line-source solution uses K₀ directly.

The matrix transfer changes the kernel argument to √(s f). Define u = (1 − ω)s/λ. For Warren–Root exchange, f = ω + (1 − ω)/(1 + u). For layered transient exchange use f = ω + (1 − ω)tanh(√(3u))/√(3u). The combined fracture and dual-porosity model holds ω and λ fixed. Reference λ to the selected L, particularly when comparing radial and fractured cases.

The automated search covers 0.01 to 100 times the initial k. Fractured solutions also cover 0.1 to 10 times the input half-length. Candidate conductivities include the initial value and 0.2π, π, 2π, 10π, 20π and 100π. Radial models scan storage and transfer choices at fixed well radius. Manual mode uses the given parameters. Tables use ten samples per decade with log interpolation and no extrapolation. The usable tD interval is [10⁻⁴, 10⁹) for fractures and [0.1, 10¹⁵) for radial models.

Rank is based on RMS log error in positive pressure changes on up to 121 samples. Reported pressure RMSE uses all samples. Derivatives use adjacent slopes against ln(t) with unequal time spacing and omit endpoints. The derivative is diagnostic. The search does not fit it independently. An edge result means the input scale deserves review. Neither the best rank nor a small residual establishes uniqueness.

## Checks and limits

Run `node tests/studies.js`. The test checks 12 dimensionless well pressures against Table 1 of [Cinco-Ley, Samaniego and Dominguez, SPE 6014](https://blasingame.engr.tamu.edu/z_zCourse_Archive/P324_03A/Lecture_Refs_%28pdf%29/P324_Mod4_04_Cinco_et_al_%28SPE_06014%29.pdf#page=7) to within 1%. At tD = 0.001 and FCD = π, pD is about 0.2443. Synthetic matches recover 5 md and, where applicable, a 150 ft half-length within 1%. The synthetic tests establish recovery within the model family, without independent validation of the NFR solutions.

See also [Cinco-Ley and Samaniego on fractured reservoirs](https://doi.org/10.2118/10179-MS) and [Warren and Root](https://doi.org/10.2118/426-PA). This is single-phase, constant-property screening in an infinite reservoir. Wellbore storage, skin, boundaries, changing rates, interference and multiphase behavior can all change the interpretation. Export the CSV and JSON with the original gauge file and assumptions before leaving.
