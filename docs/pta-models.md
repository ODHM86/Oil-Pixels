# Automated PTA model reference

Oil Pixels 1.6.0 adds 38 selectable pressure responses for the Automated PTA module. This guide covers the numerical library in [pta-models.js](../public/assets/pta-models.js). The earlier [four-model PTA tool](pta.md) remains available independently. A model count describes the available physical assumptions and boundary conditions. Several responses become indistinguishable over short test windows.

## Start with the field test

Select the gauge reference and fluid properties independently. Start with a homogeneous vertical well and check the pressure and derivative on the same time window. Add storage when the early-time measurements warrant it. Choose geometry and boundary conditions using completion records and geological evidence. Before accepting a model, check residuals, parameters at bounds, alternative fits, support from nearby wells and stability after changing the fit interval.

For example, use a 240 STB/d drawdown with initial pressure 4,500 psia, k = 12 md, h = 60 ft, φ = 0.18, μ = 1.2 cP, total compressibility 0.000012 per psi, B = 1.15 reservoir bbl/STB and well radius 0.3 ft. For **Infinite radial · finite radius**, the expected changes follow.

| Elapsed hours | Pressure drop, psi | Bottomhole pressure, psia |
| ---: | ---: | ---: |
| 0.01 | 186.5287 | 4,313.4713 |
| 1 | 335.3060 | 4,164.6940 |
| 100 | 484.8501 | 4,015.1499 |
| 1,000 | 559.6287 | 3,940.3713 |

The built-in drawdown example supplies a complete series. Starting at 8 md should recover approximately 12 md. This synthetic exercise checks parameter recovery within the generating family. Real tests require independent pressure, rate and fluid-quality checks.

## Response contract

`PTAModels.catalog` contains model identifiers, English and Spanish names, parameter keys, suggested automatic fit keys, equation summaries and guidance. `PTAModels.fields` gives optional input names, internal units, defaults and bounds. `PTAModels.defaults(id)` returns an independent object for one model. `PTAModels.prepare(id,p)` returns an elapsed-hours function that can be reused at many times. `PTAModels.response(id,p,t)` is the equivalent single-call form.

The library returns a positive step response G in psi per 1 STB/d for withdrawal. At exactly zero elapsed hours the convention is G(0) = 0. The caller applies signed rate increments at the start of each interval. For a step history qⱼ at tⱼ, with q₀ = 0 before the test,

**Δp(t) = Σ (qⱼ − qⱼ₋₁) G(t − tⱼ)** for tⱼ < t.

The wellbore pressure equals the reference pressure minus the signed change for a test beginning at equilibrium. For a buildup following a single constant rate q for tₚ hours, recovery relative to the last flowing pressure equals q [G(tₚ) + G(t) − G(tₚ + t)]. Endpoints and pressure direction matter. A pressure change larger than the absolute pressure available flags a physically inadmissible scenario.

| Key | Base unit | Meaning |
| --- | --- | --- |
| k | md | Horizontal permeability in the reference zone, or effective fracture-continuum permeability for dual porosity |
| h | ft | Net thickness |
| phi | fraction | Connected porosity, total effective porosity in the dual-porosity normalization |
| mu | cP | Constant fluid viscosity |
| ct | 1/psi | Total compressibility |
| B | RB/STB | Reservoir volume factor |
| rw, dx, dy, L, length | ft | Radius, boundary distances or widths, fracture half-length and full lateral length as specified by the model |
| skin | dimensionless | Nonnegative thin-skin loss coefficient |
| C | reservoir bbl/psi | Constant wellbore storage |
| omega, lambda | dimensionless | Fracture storage fraction and interporosity transfer parameter |
| fc | dimensionless | Fracture conductivity kf wf / (k L) |
| kr | dimensionless | Vertical divided by horizontal permeability |
| mobility, diffusivity | dimensionless | Outer/inner or second/first ratios |
| fraction, ratio, penetration | dimensionless | First-layer thickness fraction, second/first transfer ratio, open-height fraction |
| stages | integer | Count of equal transverse fractures |
| beta | 1/h | Leakage relaxation rate |

Time remains in hours. Use α = 0.0002637 k/(φ μ ct) in ft²/h, amplitude A = 141.2 B μ/(k h) in psi per STB/d and G(t) = A pD(t). The transformed step is Z(s)/s, with s in inverse hours. Define m = √(s/α), x = rw m, and y = R m. I₀, I₁, K₀ and K₁ are modified Bessel functions. Each formula assumes linear, single-phase, slightly compressible flow with time-independent properties. No multiphase mobility changes, real-gas pseudopressure or pressure-dependent fracture closure are inferred.

The library validates geometry and finite positive fluid inputs. It ignores controls outside the selected model. Where rw and a boundary distance are both supplied each distance must be at least five well radii. The library has no network, file or database writes. Saving data, user permissions and study revisioning are handled by the enclosing application. A run should travel with its well identifier, original gauge and rate files, reference datum, phase basis, field-unit inputs, selected family, fitting window and software version. These results have no tenant-validated OSDU kind. Use [the OSDU guide](osdu.md) for separate daily-production handoffs.

## Vertical wells · 7 responses

| Identifier | Response and interpretation |
| --- | --- |
| radial | The finite-radius, fully penetrating well has Z₀(x) = K₀(x)/(x K₁(x)). |
| linesource | The infinite line-source approximation evaluates P(r) = ½ E₁(r²/(4αt)) at r = rw. E₁ is the exponential integral. Compare with radial only when αt/rw² is large. |
| skin | Use Z = Z₀ + S. A constant skin jump occurs immediately after a rate change. The supported skin interval is 0–50. |
| storage | Z = (Z₀ + S)/[1 + 24s C A (Z₀ + S)/B]. Pure storage initially gives Δp ≈ q B t/(24C). No changing-storage parameter is included. |
| composite | The interface at R = dx maintains pressure and mobility-weighted radial flux. The outer zone extends to infinity. Fit k of the inner zone, interface radius and mobility ratio with independently chosen diffusivity ratio. |
| leaky | Replace s by s + β in m for a distributed linear exchange with a fixed-pressure source. The confining layer contributes zero storage. |
| commingled | Two independent infinite layers at equal well pressure. For thickness fraction f, mobility ratio M and diffusivity ratio D, 1/Z = f/Z₀(x) + (1 − f) M/Z₀(x/√D). Only the well connects them. |

For the composite and finite circular cases use Z = [K₀(x) + a I₀(x)]/[x K₁(x) − a x I₁(x)]. In the composite model let d = M/Z₀(y/√D). Continuity gives a = [y K₁(y) − d K₀(y)]/[y I₁(y) + d I₀(y)]. M = D = 1 recovers the homogeneous solution. At y > 25 the remote interface contribution is negligible in the specified geometry and the infinite solution is used.

## Naturally fractured reservoirs · 8 responses

Define v = s rw²/α, u = (1 − ω)v/λ and replace m by √(s F/α). F = ω + (1 − ω)H. Fractures receive the well flux and exchange fluid with matrix storage. These are dual-porosity responses with no independent matrix flow to the well. The slab and sphere times are normalized so the first-order low-frequency coefficient in H is −u. A published λ should be converted to the shape and length convention used here.

| Identifier | Transfer or coupled condition |
| --- | --- |
| wr | Warren–Root pseudo-steady transfer, H = 1/(1 + u). |
| slab | Transient matrix slabs, H = tanh(z)/z, z = √(3u). |
| sphere | Transient spherical matrix blocks, H = 3(z coth z − 1)/z², z = √(15u). |
| triple | Two independent, equal-storage matrix populations exchanging with fractures. For transfer ratio r, H = ½/(1 + u/2) + ½/(1 + u/(2r)). |
| wr_storage | Apply the storage and skin condition to the Warren–Root response. |
| slab_storage | Apply the storage and skin condition to the transient slab response. |
| wr_fault | Add the sealing image K₀(2 dx m) to the Warren–Root well impedance. The image is a line-source approximation. |
| wr_closed | Use the modified m in the closed-circle response with R = dx. |

Strong storage can conceal matrix exchange. Coincident transfer times, poorly constrained fluid properties and an unresolved radial interval can make ω or λ nonunique.

## Boundaries · 13 responses

For image solutions use the line-source P(r) above. Let Px = P(2 dx), Py = P(2 dy), Pxy = P(2√(dx² + dy²)) and Pw = P(rw). These treat the well as small compared with the distances. The tabulated expressions below give pD unless a transformed condition is shown.

| Identifier | Geometry and solution |
| --- | --- |
| fault | Single sealing plane, Pw + Px. |
| support | Single constant-pressure plane, Pw − Px. |
| corner | Perpendicular sealing planes, Pw + Px + Py + Pxy. |
| mixed_corner | First plane sealed and second supported, Pw + Px − Py − Pxy. |
| open_corner | Two perpendicular supported planes, Pw − Px − Py + Pxy. |
| wedge60 | Well on the bisector of a sealed 60° wedge, distance d = dx normal to both edges. Use Pw + 2P(2d) + 2P(2√3 d) + P(4d). |
| channel | Centered in a sealed strip of half-width dx. |
| mixed_channel | One sealing and one parallel supported wall, distances dx and dy respectively. |
| open_channel | Centered in a supported strip of half-width dx. |
| box | Centered in a closed rectangle with half-widths dx and dy. |
| box_open | Centered in a rectangular constant-pressure boundary with half-widths dx and dy. |
| circle | Finite well at center, sealed outer radius R = dx. Use a = K₁(y)/I₁(y). |
| circle_open | Finite well at center, supported outer radius R = dx. Use a = −K₀(y)/I₀(y). |

For strips and rectangles integrate g₀ = ½ exp(−rw²/(4αt)) times one or two image sums against d ln t. A centered strip of half-width d uses Θσ = Σ σⁿ exp(−n² d²/(αt)) over all integers n. σ = 1 for a sealing wall and −1 for pressure support. The mixed strip uses D = dx + dy and sums (−1)ⁿ [exp(−n²D²/(αt)) + exp(−(nD + dx)²/(αt))]. Separable strip kernels use a common small radial offset for every image. Fourier equivalents replace long image sums at late times. For a closed rectangular area 4 dx dy, dpD/dt approaches 2πα/(4 dx dy).

## Hydraulic fractures · 5 responses

| Identifier | Geometry and solution |
| --- | --- |
| hf | Finite-conductivity vertical fracture, two symmetric wings. FCD = kf wf/(k L). The fracture conductivity in md·ft is FCD k L. |
| combined | The same fracture with Warren–Root exchange. Use L in place of rw when defining v and λ. The default λ is 0.1 in this model. The automated screen keeps ω and λ fixed. |
| ifrac | Infinite-conductivity limit with zero tangential pressure loss. |
| ufrac | Uniform flux along the two wings. At the center, pD = ½ [E₁(a) + √(π/a) erf(√a)], a = L²/(4αt). |
| multihf | Equal-rate, equally spaced, parallel transverse fractures along a lateral. Mean center pressure includes mutual interference. It does not enforce a common pressure along the lateral. |

The finite and infinite conductivity models reuse the [panel solution](pta.md) with 24 panels per wing and a finer 56-panel contribution at low FCD. At very early times a panel of finite width introduces an artificial pressure offset. For dimensionless time τ = αt/L² and frequency σ conjugate to τ, let b = √(2√(σ F)/FCD). The early approximation neglects along-fracture diffusion in the **rock** and retains fracture resistance. Its impedance is π/[FCD b tanh(b)] or π/(2√(σ F)) for infinite conductivity. The solver transitions to the panel solution linearly in log time over effective τ/F(1/τ) from 10⁻⁵ to 10⁻³. A ten-samples-per-decade grid uses local cubic interpolation of log pressure. This is an engineering approximation, particularly at low FCD or when matrix transfer and the early transition overlap.

For a = L²/(4αt), the uniform fracture derivative is ½ U(L), where U(L) = √π erf(√a)/(2√a). For N fractures and spacing d = length/(N − 1), multiply this derivative by [N + 2 Σ (N − j) exp(−j²d²/(4αt))]/N² for j = 1…N − 1. The early response tends to the isolated-fracture solution divided by N.

## Completion geometry · 5 responses

| Identifier | Geometry and solution |
| --- | --- |
| horizontal | Horizontal lateral at mid-depth, uniform flux, sealed top and base. Evaluate at the midpoint offset rw horizontally. |
| horizontal_open | The same lateral between two constant-pressure planes. |
| partial | Centered uniform vertical entry over the fraction f of net thickness. Evaluate at mid-height, with sealed top and base. |
| limited_line | One-dimensional linear reservoir with sealed end at dx and uniform producing face of width dy. Z = 2π coth(m dx)/(m dy). Automatic fit holds width fixed because only dx/√k and dy√k can be distinguished. |
| spherical | Infinite three-dimensional spherical sink. Z = h/[2rw (1 + x)]. Thickness cancels in the field pressure. Apply only before vertical confinement. |

For horizontal wells let X = αt kr/h². Integrate g₀ U(length/2) Θσ(4X)/√(4πX) in log time, using the strip function with argument αt/d² = 4X. For partial penetration the multiplier on g₀ is 1 + 2 Σ sinc(nπf) exp(−4π² n² X) for n ≥ 1 and sinc(z) = sin(z)/z. At small times the equivalent reflected finite-interval integral is used. The lateral and completion responses assume uniform inflow and omit tubing losses and mechanical skin.

## Numerical verification and sources

Run `node tests/pta-models.js`. The suite checks model identities, units, geometry limits, finite outputs, rejection of invalid controls, rate-independent step behavior, early and late slopes, and reduction to simpler solutions. Bessel impedances use 12-term Gaver–Stehfest inversion. The fracture panel solver uses its own ten-term inversion. Image and completion integrals use eight-point Gauss–Legendre quadrature on successive log-time intervals. Small inversion oscillations can appear near pressure plateaus. Derivatives there should be interpreted against gauge resolution.

- Seventeen reference points for radial, storage, Warren–Root, transient sphere and closed circle were computed separately with mpmath 1.3.0, 25 decimal digits, de Hoog inversion of Z(s)/s and degree 18. The relative test tolerance is 0.003%. For example, at τ = 1 the finite-radius homogeneous pD is 0.8021451666033. These check numerical inversion, not independent field performance.
- Twelve published finite-conductivity benchmark pressures use Table 1 of [Cinco-Ley, Samaniego and Dominguez, SPE 6014](https://blasingame.engr.tamu.edu/z_zCourse_Archive/P324_03A/Lecture_Refs_%28pdf%29/P324_Mod4_04_Cinco_et_al_%28SPE_06014%29.pdf#page=7), with 1% relative tolerance. See also [Cinco-Ley and Samaniego on fracture and damage responses](https://blasingame.engr.tamu.edu/z_zCourse_Archive/P324_03A/Lecture_Refs_%28pdf%29/P324_Mod4_04_Cinco_Sameniego_%28SPE_10179%29.pdf#page=4).
- Background for the vertical well and its extensions includes [Stanford SGP-TR-105, finite radius solution](https://es.stanford.edu/ERE/research/geoth/publications/techreports/SGP-TR-105.pdf#page=14), [Agarwal, Al-Hussainy and Ramey on wellbore storage](https://doi.org/10.2118/2466-PA) and [Stanford SGP-TR-117 on composite systems](https://pangea.stanford.edu/ERE/pdf/SGPreports/SGP-TR-117.pdf).
- For matrix transfer and point-source methods, see [Warren and Root](https://doi.org/10.2118/426-PA), [Kazemi](https://doi.org/10.2118/2156-A) and [Ozkan and Raghavan](https://doi.org/10.2118/18616-PA). The finite geometries, two-population transfer and coupled screening assumptions above specify the actual implementation.

No agreement with a proprietary well-test package or independent field calibration is implied. The reference checks cover selected conditions. Complex model combinations require further benchmarking against the relevant completion, fluid, boundary and rate conditions.
