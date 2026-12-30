# OPM Flow waterflood

Open **Modeling → OPM Flow**. The synthetic model works without field records. Select a completed, saved geomodel in the current field to substitute its grid, porosity, horizontal permeability and initial water saturation. Input coordinates use local Cartesian metres with increasing depth. The new case always has one water injector in column (1, 1) and one producer in column (NX, NY), completed across all layers. Set the well pressures and fluid properties independently. The geomodel's earlier single-phase forecast and well location are excluded.

## Reproduce the reference case

1. Choose **Synthetic waterflood** and **Metric**. Check 10 × 10 × 1 cells, 100 mD permeability and 500,000 m³ pore volume. Export **.DATA** for Flow or **GRDECL** for the corner-point geometry. The latter uses local XY coordinates starting at zero and contains no rock properties or geographic projection.
2. Review 250 bar initial pressure, 200 bar producer BHP, 300 bar injector BHP, 2 cP oil, 0.5 cP water, Kv/Kh 0.1 and 365 days with 24 report steps. Initial pressure must lie strictly between the well controls.
3. Select **Run OPM Flow** if the site worker is online. Another option is to use `flow OILPIX.DATA` on an approved host. Each deck is self-contained. The worker uses only the generated numerical case and accepts no arbitrary decks or commands.
4. The app displays a saved **Synthetic reference** if you have no recent run. It is the actual output of Flow 2024.10 on the original example. Changing the controls leaves the plotted result unchanged until a new run finishes. The latest run is private to the submitting account and field for an hour. Save both the deck and **Results CSV** for a durable record.
5. Under **Result vector**, select oil rate. In metric units open **Compare observations** and paste `100,80` and `365,88` on separate lines. Select **Compare**. Green shows the simulation and orange the observations. The mean absolute error is the average absolute difference from the linearly interpolated simulation at the supplied elapsed days. No extrapolation or parameter fitting takes place. Up to 1,000 increasing day/value pairs per vector remain in this tab until a new run or navigation.

On Debian 13 ARM64 the reference run completed with 27 internal time steps. At day 365, field pressure was 256.867 bar absolute, cumulative oil 29,080.51 Sm³, cumulative water 1,509.47 Sm³ and water injected 33,976.76 Sm³. The final oil rate was 85.925 Sm³/d. These synthetic values describe this deck alone. Differences across solver versions and adaptive stepping are possible. The shipped [reference](../public/samples/opm-waterflood.json) includes the SHA-256 digest of the input.

## Model and units

Flow solves coupled oil and water conservation. For phase α, accumulation of φ Sα / Bα equals net inflow plus sources per bulk volume. Darcy flux uses permeability times relative permeability divided by viscosity and a pressure gradient corrected for gravity. A uniform initial pressure may redistribute fluid under gravity on sloping grids. Initial hydrostatic equilibrium is not imposed. Boundary flux is zero except at wells.

- Pore volume is Σ Δx Δy Δz φ. In the synthetic case, 100 cells measure 50 × 50 × 10 m, porosity is 0.20, Sw is 0.25 and the top is 2,000 m. Horizontal permeability is isotropic. The vertical value is Kh × Kv/Kh.
- The generated deck uses METRIC units. Dead oil and water densities at surface conditions are 850 and 1,000 kg/m³. At initial pressure, Bo is 1.1 and Bw is 1.0 reservoir m³ per standard m³. Oil, water and rock compressibilities are 0.0001, 0.00004 and 0.00004 per bar. Tabulated SWOF curves and zero capillary pressure are hypothetical. There is no gas, fault interpretation, active-cell mask, history calibration or inherited well schedule.
- The index map colors the top layer by log permeability. It shows well positions by index without geographic scale. GRDECL preserves individual column thicknesses and vertical offsets on vertical pillars.
- FPR is field pressure, FOPR and FWPR are surface production rates, FWIR is water injection rate and FOPT, FWPT and FWIT are their respective totals. One psi is 0.06894757293168 bar. One surface barrel is 0.158987294928 m³. Pressure inputs and results are absolute. Times are elapsed days from a synthetic start on January 1, 2025.
- Up to 24 × 24 × 8 cells are accepted, subject to a 4,096-cell total. Maximum duration is 36,500 days with up to 120 report steps. Flow may subdivide them. A failed job produces no numerical output. Retain and review the exact deck before using a result for decisions.

## Enable the optional worker

Use a dedicated, unprivileged Linux account and a private **local** directory outside the public document root. The application and worker must have access to that directory under the same UID. Give each installation its own empty directory. Never share it across tenants. Use a single worker process per directory. The producer and worker use SQLite for the queue even with a MySQL application database. The SQLite locking protocol requires local storage. For Kubernetes use a single web replica with a sidecar and a shared private local volume.

The tested Linux environment used Debian 13, libopm-simulators-bin 2024.10, GNU coreutils and PHP CLI 8.4 with PDO SQLite. For another distribution see the [OPM installation guide](https://opm-project.org/?page_id=245). Configure the environment variable `OILPIXELS_OPM_DIR` in the web service as well as the worker. The CLI worker additionally needs `proc_open`. Run the commands below from the application root under the worker's unprivileged UID.

```sh
export OILPIXELS_OPM_DIR="$HOME/private-opm"
install -d -m 700 "$OILPIXELS_OPM_DIR"
export OILPIXELS_FLOW=/usr/bin/flow
php src/OPMWorker.php
```

The worker needs read access to only the OPM PHP files, plus writable temporary space and the queue. Run under a service manager with memory, CPU and disk limits. Disable outbound network access. The job runs with a fixed command, C locale and a disposable home and working directory. GNU timeout allows 90 seconds followed by a five-second shutdown period. Only the stdout-independent binary summary data return to the application. Logs identify failed job IDs. Inspect the exported deck separately to diagnose solver errors.

The authenticated API action `opm` requires CSRF. Tasks `deck` and `grid` validate numerical values and return text without launching a process. `info` reports capability. `run` queues a model for an engineer or installation administrator. `status` accepts a job ID and checks account and field. At most eight unfinished jobs are allowed, one per account, with a one-hour retention window and 128-record ceiling. A stalled worker is marked offline after 120 seconds. On restart, interrupted jobs are marked failed. Run summaries never change production, wells, logs or project data.

## Verification and provenance

Run `php tests/opm.php` and `node tests/opm.js`. On a configured Linux host, `php tests/opm.php --flow` uses a disposable queue and executes Flow. The reader checks named vectors, units, finite values and completion time in SMSPEC and UNSMRY. The tests include cross-user and cross-field access, invalid control values, reference digest, unit conversion, missing output duration and grid projection. Additional checks used the [OPM test repository](https://github.com/OPM/opm-tests/tree/master/aquifer-oilwater) for summary decoding, OPM Common 2026.04 to parse the deck and XTGeo to confirm 2,500,000 m³ of grid bulk volume. No external examples or solver binaries are bundled.

For OSDU handoff, keep the field reference, source project ID and revision, generated deck and digest, solver version, job ID, control schedule and unit-explicit output together. Treat this as a simulated scenario. Exclude the synthetic well names and schedule from measured daily-production exports. No OSDU simulation kind is registered or tenant-validated. Failed runs remain missing.

The original synthetic case uses the [OPM Flow reference manual](https://opm-project.org/?page_id=955) keyword conventions. See also [Rasmussen et al., The Open Porous Media Flow reservoir simulator](https://doi.org/10.1016/j.camwa.2020.05.014). OPM remains a separately installed project under [its own license](https://github.com/OPM/opm-simulators).
