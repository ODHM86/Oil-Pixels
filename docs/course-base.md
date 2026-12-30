# Production workflow guide

Open **Engineering → Production workflows**. The 69 exercises cover topics in the supplied PETR 5316 handouts for days 1–17, 19 and 20 and the separate plunger training. The two copies of day 6 count once. No day 18 source was supplied. Page references use PDF page numbers. The [engineering reference](../public/documentation/1.5.0/Engineering-Reference.pdf) contains example inputs, equations and numerical checks for each exercise.

Choose a day, select a workflow and review its example. Replace assumptions, then calculate. Read the source table units before pasting rows. The unit switch converts scalar values and results. Column units in pasted test and chart tables remain as printed. Save numerical results as CSV and the run as JSON. Changing a measurement requires a new calculation.

## Days 1–7

| Day | PDF pages | Calculation | Method |
| --- | --- | --- | --- |
| 1 | 9–13 | Gas expansion and phase split | Bg = 0.02827 Z T(R)/p, qgf = qo max(GOR − Rs, 0), GVF = Vg/(Vg + VL) |
| 1 | 14–18, 25–31 | Radial oil inflow and damage | Sd = (k/kd − 1) ln(rd/rw), J = 0.00708 kh/[μ B (ln(re/rw) − 0.75 + S + Sd)] |
| 1 | 19–21, 31–35 | Gas deliverability from a multi-rate test | log q = log C + n log(pr² − pw²), Δp²/q = A + Dq |
| 1 | 19–21 | Gas pseudopressure and rate-dependent skin | Δm = ∫2p/(μZ) dp, q (ln(re/rw) − 0.75 + S + Dq) = kh Δm / (1422 T(R)) |
| 1 | 22–24 | Vogel and Fetkovich depletion | V(r) = 1 − 0.2r − 0.8r², qV = qt V(pw/pf) (pf/pr)²/V(pt/pr), qF = qt (pf² − pw²)/(pr² − pt²) |
| 2 | 2–6 | Gas wellhead to sandface | dp/dz = [ρ + f ρ v²/(2 gc D)]/144, v = qsc Bg/A |
| 2 | 8–12 | Dry gas depletion and rate forecast | p/Z = (pi/Zi)(1 − Gp/G), q = qi [(p² − pw²)/(pi² − pw²)]ⁿ |
| 2 | 13–14 | Relative permeability and water fraction | s = (Sw − Swi)/(1 − Swi − Sor), krw = kw sⁿ, kro = ko (1−s)ᵐ, fw = λw/(λw+λo) |
| 2 | 15–18 | Superficial velocities and slip | js = Q/A, vL = jL/HL, vG = jG/(1 − HL), slip = vG − vL |
| 3 | 2–7 | Single-phase liquid traverse | Re = ρvD/μ, Δp = ρ(Δz + f L v²/(2 gc D))/144 |
| 3 | 8–14, 21–24 | Gas linepack and inventory balance | pavg = 2(p1²+p1 p2+p2²)/[3(p1+p2)], Vsc = AL pavg/(0.02827 Z T), residual = in − out − ΔVsc |
| 3 | 15–20 | Critical gas flow and velocity screen | r* = [2/(γ+1)]^(γ/(γ−1)), G² = 2ρpγ(r^(2/γ)−r^((γ+1)/γ))/(γ−1), ve = C/√ρ |
| 3 | 25–39 | Partial blockage and location | R = Δp/Δp₀ = 1 + x[(D/d)⁵ − 1], X/L = (pavg − p2 − Δp₀/2)/(Δp − Δp₀) |
| 4 | 1–8 | Steady gas loss reconciliation | p₁² − p₂² = R [x qi² + (1−x) qo²], Qloss = qi−qo |
| 4 | 9–16 | Zero net liquid flow and bottomhole pressure | α = jg/(C₀ jg + vd), ρm = α ρg + (1−α) ρL, dp/dz = ρm/144 |
| 4 | 17–21 | Stratified flow equilibrium | AL = R²(θ − sinθ cosθ), τ = f ρ v |
| 5 | 3–12 | Slug length and film balance | ln Ls = −2.663 + 5.441 √ln d + 0.059 ln vm, Hs = 1/[1+(vm/8.66)¹·³⁹], vf = [Hs vm − vt(Hs−Hf)]/Hf |
| 5 | 13–22 | Pigging surge and riser inventory | V = AL(H₁−H₂), t = L/v, Δp = ρg Δz(1−H₁)/gc |
| 5 | 23–29 | Holdup and pressure gradient | ρm = HL ρL + (1−HL) ρG, G = jL ρL + jG ρG, Δp = L[ρm + f G²/(2 gc Dρm)]/144 |
| 6 | 1–10, 12–18 | Nodal match from gradient charts | R(q) = Pwf,IPR + ΔPpump − ΔPtubing − ΔPline − Psep |
| 6 | 11–12 | Annular flow and suspended weight | A = π(ID² − OD²)/4, Dh = ID − OD, tension = wL + F |
| 7 | 2–8, 10–14 | Well test normalization and meter factor | QL = 24 N/(K t), qo = QL (1−fw) SF, GOR = 1000 qg/qo |
| 7 | 15–18 | Orifice and Venturi metering | Q = Cd Y A₂ √[2 gc Δp/(ρ (1−β⁴))] |
| 7 | 19–32 | Meter cross-check | QC = ṁ/ρ, vUS = L(1/td−1/tu)/(2 cos θ), QV = f/K |

## Interpretation

Use measured holdup or a separately reviewed correlation where a chart value is requested. The gradient-chart exercise interpolates the table you supply. It cannot recover a vendor chart or a missing test point. The exercises simplify field conditions, and the supplied vendor training and course materials stay separate. Coverage is by quantitative workflow. Equipment-specific curves, detailed field procedures and discussion prompts still require the applicable instructor or vendor source.

See [completion and surface problems](course-surface.md) and [artificial lift and plunger exercises](course-lift.md). `node tests/studies.js` checks every default and scalar unit round trip. `node tests/course-surface.js` and `node tests/course-lift.js` include further numerical and rejection checks.
