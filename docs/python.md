# Python engineering bridge

The [bridge](../tools/python/oil_pixels_bridge.py) takes one JSON request from standard input or runs as a local notebook import. It is a separate, optional worker for `python-flow-geophysics-bridge`. No web request can execute a Python script. Install packages on an approved workstation or isolated worker. All examples here use synthetic data.

## Try a calculation

Use Python 3.11 or newer. The reference environment used 3.13.5. In `tools/python`, run these commands with a private output directory. The first call works without external libraries and returns the fallback record when the optional backend is missing.

```sh
python3 -B oil_pixels_bridge.py < hydrate.json
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python oil_pixels_bridge.py --output hydrate-run.json < hydrate.json
.venv/bin/python oil_pixels_bridge.py --output wax-run.json < wax.json
```

NeqSim requires a compatible Java runtime and a valid `JAVA_HOME`. To use the [notebook](../tools/python/flow_assurance_demo.ipynb), open it in Jupyter with the same Python environment and use `tools/python` as the working directory. It compares two gas pressures and plots a separate liquid cooling case. Re-run from the first cell after changing the composition. The notebook creates a file only when `save_records` is enabled.

The optional [container recipe](../tools/python/Dockerfile) is designed for one invocation at a time. Build from a clean copy of `tools/python`. Mount only trusted, read-only inputs. For example, run a hydrate request with `docker build -t oilpixels-bridge .` followed by `docker run --rm -i --read-only --tmpfs /tmp --network none --memory 2g oilpixels-bridge < hydrate.json`. This recipe has not been built in the Mac test environment.

## Interpret the record

Every completed invocation includes `run_id`, UTC time, module and version, request snapshot, SHA-256 and direct package versions. File operations add a file SHA-256. Store these private records alongside the exact source files, dependency lock, system details, well and field references, unit basis, asset revision and any interpretation. Request hashes identify content and run IDs distinguish invocations.

- `computed` contains numerical results from the specified backend.
- `fallback-contract` contains a reason and `result: null`. Install missing libraries or repair the native environment before attempting interpretation.
- Invalid input and failed calculations exit nonzero. The CLI emits an error to standard error and creates no successful run. Existing output files are protected.

The worker accepts a JSON object with exactly `operation` and `inputs`, up to 64 KiB. Select the operation directly. Module manifests, notebooks and user scripts are never executed from a request. Do not send a module bundle as a calculation.

## Calculations and limitations

| Operation | Method and units | Check |
| --- | --- | --- |
| `hydrate` | NeqSim SRK-CPA, mixing rule 10. Gas composition in mole fractions, temperature in K and pressure in bar absolute. Require methane and water. | The supplied 100 bara feed gives equilibrium onset near 288.877 K and a bulk temperature minus onset of −8.877 K. This check omits kinetics, brine and inhibitors. |
| `flash` | Use the same gas input with a TP flash. The result gives phase mole fractions and compressibility factors. | The reference feed at 280 K splits into gas and aqueous phases. Verify closure and applicable component range. |
| `pipeline` | Use the wax input without `measured_WAT_K`. The thermo package supplies n-decane liquid density, viscosity and heat capacity. The fluids package provides Reynolds number and Darcy friction factor. | A 40-segment horizontal liquid example leaves the 5 km line near 294.32 K and 49.06 bara. No gas, elevation or phase slip is modeled. |
| `wax` | Apply a measured WAT in kelvin to the preceding profile. The reported position is the first sampled point at or below that temperature. | With 303 K WAT, expect about 3,125 m. The interval is 125 m. No deposition rate, wax fraction, wall-temperature calculation or equilibrium WAT prediction is implied. |

The thermal model updates bulk temperature with `T₂ = Ta + (T₁ − Ta) exp(−U π D Δx / (ṁ Cp))`. The Darcy pressure drop is `Δp = f (Δx / D) ρ v² / 2` in Pa with `v = 4ṁ / (ρ π D²)`, all dimensions in SI. Properties are evaluated at each segment inlet. Use an operator-approved fluid model and measured wax data before considering field applications.

## Local file checks

Use `--trusted-dir /private/case` with the CLI or supply a directory as the second argument to `run`. Only simple regular filenames with a permitted extension are accepted. No remote URLs, symbolic links, directory traversal or external grid includes are supported. Only use files already approved for the native library in an isolated environment. The size ceiling is 128 MiB for SEG-Y and 32 MiB for other formats.

```json
{"operation":"grid","inputs":{"file":"OILPIX.GRDECL","length_unit":"m"}}
```

- **Grid** uses XTGeo on a metric GRDECL or EGRID. Confirm all three axes are in metres. The output includes active cell count, first active centre and bulk volume. The synthetic [OPM case](opm.md) gives 100 cells, centre (25, 25, 2005) m and 2,500,000 m³ of bulk rock.
- **Summary** uses `{"operation":"summary","inputs":{"file":"case.csv"}}` with the original OPM Results CSV. Field and metric vectors are normalized to bar absolute, surface m³ and surface m³/day. The final values and record count are returned. The native OPM worker reads SMSPEC and UNSMRY separately.
- **Seismic** uses `{"operation":"segy","inputs":{"file":"line.sgy"}}`. It samples up to 64 evenly spaced traces with segyio and returns the binary interval in microseconds, inline and crossline headers and RMS in the source amplitude units. This provides sample QC only.
- **Well logs** use one LAS file per call. For multiple wells, run the same input contract separately for each well and keep each run ID. Recognized mnemonics include GR/GAM/CGR, PHIE/PHIT/PHI and RT/RDEP/ILD. Confirm source mnemonics and units against the log headers before accepting a mapping.

```json
{"operation":"las","inputs":{"file":"well.las","clean_API":20,"shale_API":120,"Rw_ohm_m":0.1,"a":1,"m":2,"n":2}}
```

Depth in feet is converted to metres, percent porosity to fraction. The gamma shale estimate is `Vsh = (GR − GRclean) / (GRshale − GRclean)` clipped to [0, 1]. For clean, water-wet rock, `Sw = (a Rw / (φᵐ Rt))^(1/n)`. Use formation-water resistivity at formation temperature in Ω·m. Missing inputs, invalid porosity and nonpositive Rt are excluded. Saturation above one is counted and retained for QC. At 20% porosity, Rw 0.1 and Rt 10 Ω·m the example Archie parameters give Sw 0.5. Shaly sands and complex pore networks require separate interpretation.

## Validation and sources

From the project root run `python3 -B tests/python_bridge.py`. With the reference environment, add `--native` to exercise NeqSim, thermo, fluids, SEG-Y, LAS and XTGeo on synthetic cases. The notebook also runs without optional numerical packages and reports their availability. No worker sends data to OSDU. The existing daily-production handoff excludes calculations and simulation results. A target tenant must approve separate kinds, reference data, access settings, legal tags and revision semantics before ingestion.

Library methods follow [NeqSim hydrate operations](https://github.com/equinor/neqsim/blob/master/docs/thermodynamicoperations/hydrate_flash_operations.md), [thermo](https://thermo.readthedocs.io/), [fluids](https://fluids.readthedocs.io/), [XTGeo](https://xtgeo.readthedocs.io/en/stable/api-grids.html), [segyio](https://segyio.readthedocs.io/en/latest/segyio.html) and [lasio](https://lasio.readthedocs.io/). See also [Archie (1942)](https://doi.org/10.2118/942054-G). Third-party libraries and Java remain separate installations with their respective licenses. The example notebook is original and contains no third-party data.
