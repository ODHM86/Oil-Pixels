# Digital twin for production and drilling

Open **Digital twin** and select a well. Pick **Production** or **Drilling**, then choose a data source. Use **Field** or **Metric** to switch the form, trend, review ranges and CSV export. Click a tile, reading or cutaway label to select a signal. Choose **Line**, **Area**, **Bar** or **Scatter** above the trend. Switching units also converts pending edits, review bounds and the diagram. The units selector follows the workspace setting.

| Source | Data and controls |
| --- | --- |
| Daily reports | Production only. Review up to 120 recorded days through the workspace end date. Replay or drag the slider. The rates reflect calendar-day volumes. Missing dates break the line. |
| Simulator | Recalculate an illustrative hour at 30-second intervals. Change inputs under **Remote operations** and select **Run scenario**. Review results with the slider. |
| Decision replay | Drilling only. Predict penetration rate from synthetic three-second samples. A checkpoint blocks further samples until you submit a prediction. |
| PLC gateway | Inspect observations forwarded by a site gateway. While the tab is visible the browser polls every five seconds after the preceding request finishes. Only the newest 120 points within seven days are shown. |

**Remote operations are simulated.** The application cannot change PLC settings or move equipment. Production reports, gateway data and simulations are separate. Selecting **Open simulator** uses the well record and model defaults. It does not fit controls to live measurements. **CSV** exports the loaded series in the selected units, including source and quality. During a decision replay the download ends at the current cursor.

Engineers and the installation administrator can save simulation inputs, simulated stop, selected units, plot type, signal, well and applied review bands under a new scenario name. Other users can load these shared scenarios within the same field. Loading recalculates using the current well properties. To preserve an exact output series, export the CSV as well. Viewer changes remain local.

## Explore the wellsite

1. **Overview** opens an offshore platform. Choose **On deck** for a first-person view, **Drill floor** for the derrick or **Separation** for the process equipment.
2. Drag or swipe the scene to look around. Click inside the 3D view to activate W/A/S/D movement. Q lowers the camera and E raises it. Use **+** and **−** to move closer or farther away. Select a camera preset to reset the view. The fullscreen button appears on supported devices.
3. Select **Cutaway** to inspect the wellbore, separator and phase paths or drillstring. Devices without WebGL start in this view. The signal buttons remain available on narrow screens.
4. Use the timeline arrows for one sample, **Replay** to play from the beginning, or the slider for a specific observation. The multiplier sets playback speed. **Latest** returns to the last sample. Measurements change only at sample times.

The offshore model and the wellbore are schematic. Their coordinates, depths, fluid colors, tank levels, pipe sizes, valve positions and ocean waves do not represent measured site geometry or operating conditions. Green indicates positive oil rate, amber indicates positive gas rate, and blue indicates positive water rate. The shared production path highlights if any phase is positive. The drillstring highlights for positive RPM. These effects indicate presence, not magnitude. During a gateway outage or stale or poor-quality sample, indicators stop while readings retain their source and time. Reduced-motion preferences disable animation. The model renders locally without external assets.

## Switch operating environments

**Site map** opens on **Offshore rig · 3D** where WebGL is available. The other three choices are interactive 2D sections. Switching the map preserves the selected well, source, timestamp, playback, inputs and review limits. The maps run in a browser without a 3D context.

| Site map | Equipment in the illustration |
| --- | --- |
| Onshore pad | Land rig, mud tanks, wellhead tree, three-phase separator, tank battery and injection pump |
| Shallow water | Jack-up, conductors, riser clamps, three-phase separator, export pump and flare boom |
| Deepwater | Drillship, marine riser, subsea BOP, subsea tree, export manifold and production vessel |

1. Choose a field, a well and **Daily reports**. Pick **Deepwater**. Select the subsea tree in the diagram or the numbered list. The reading and history display the selected well’s water cut at the playback cursor. Use the keyboard with Tab and Enter or Space. Open **Facility** or **Component** to zoom around the selection. **Overview** restores the complete section.
2. In **Signal review** below the trend, enter a review range and choose **Apply range**. Open **Signal review** in the diagram for the most recent checks on the selected channel. Green means a reading is available, amber means it falls outside an applied range, red identifies a bad-quality sample and slate means missing or unavailable. A stale sample may remain visible with its previous time. These colors indicate availability and review status only. Equipment condition and site alarms require independent verification.
3. Expand **Completed work for this well** to read the five most recent completed, well-specific orders from the field’s most recently saved Operations dashboard. The displayed board and version identify the source. This view excludes field-level orders, does not merge boards and is independent of the playback date. Reopen to refresh.
4. Switch to **Drilling → Simulator** to see drilling channels in the same geography. In **Decision replay**, the training stream is independent of the chosen well and the work history is hidden. Saving a simulation includes its site map. Older scenarios open with the offshore rig.

Each numbered marker links an illustrative component to one existing **well-level** channel. The field and well are real database references for ordinary sources. Marker numbers are local to the drawing. The maps provide no surveyed coordinates, per-device instrument bindings, tank volumes, subsea sensor data, equipment history or actuator access. A selected channel with no assigned marker appears as **Well signal**. The scene does not infer asset locations or determine whether a well actually operates in that environment.

Missing gas on a daily report leaves both gas rate and GOR blank in the twin. A measured zero remains zero if oil is positive. With zero oil, GOR is undefined. The independent production simulator uses an initial GOR assumption of 800 scf/STB when gas or a usable oil rate is missing. Review or replace that input before interpreting the model.

Run `node tests/twin.js` for the channel, quality, focus and missing-value checks. The optional Playwright check `node tests/twin-fullscreen.cjs` verifies that both the viewport and WebGL buffer resize.

## Practice a drilling decision

Choose **Drilling → Data source → Decision replay**. The training rig is independent of your selected well. This six-minute exercise uses generated samples at three-second intervals, starting at 8,460 ft (2,578.608 m) measured depth. Torque and penetration rate vary while rotary speed, weight on bit and diameter are fixed. The exercise does not load a field archive, WITSML stream, drilling program or directional survey.

1. At two minutes, inspect **Torque** and **Penetration rate**. Predict whether ROP one minute later will be **Lower**, **Steady** (within ±5%) or **Higher**. Your choice reveals the next minute without changing the underlying observations.
2. Compare your prediction with **Local network** and the revealed change. A local model uses current ROP and torque and their changes over twelve seconds to estimate ROP one minute ahead. Its training pairs end at or before the checkpoint. This small synthetic case cannot establish field performance. The separate estimate under **Signal review** covers one three-second step.
3. Play or select **Checkpoint** to reach four minutes, make the second prediction and review the remaining observations. **Restart case** clears the predictions and starts at zero. Decisions are private to this tab. Re-entering this source starts a fresh attempt.

Only observations through the cursor enter charts, review and export. This is a forecasting exercise. It supplies no operating recommendations.

## Test a simulated stop

For **Production → Simulator**, select **Simulate shut-in at 15 min**. Use **15 min** and step backward once to compare the last flowing interval with the first zero-rate sample. This idealization instantly sets all surface rates to zero and bottomhole pressure to reservoir pressure. It omits pressure buildup. Water cut and gas/oil ratio become undefined.

For **Drilling → Simulator**, use **Simulate drilling stop at 15 min**. The model includes the full interval ending at minute 15, holds the reached depth and sets ROP, RPM, torque and weight on bit to zero. Mechanical specific energy becomes undefined.

Removing the stop recalculates the original ramp from the starting point. **Undo** first discards unsubmitted edits, then restores up to 20 earlier input and review-band changes during this simulation. Switching wells, modes or sources resets this history. Undo leaves saved records unchanged. **Save** stores a new named scenario for authorized accounts.

## Read-only PLC integration

A plant historian or an approved site gateway pushes JSON snapshots to Oil Pixels over HTTPS. The gateway performs equipment-specific protocol translation, tag mapping, scaling, time alignment and quality assessment. There is no embedded Modbus, OPC UA or vendor PLC driver. The application keeps no controller credentials. A validated gateway connection, clock synchronization and protection of the operational network remain site responsibilities. Refer to [NIST SP 800-82 Rev. 3](https://csrc.nist.gov/pubs/sp/800/82/r3/final) when planning the industrial network boundary. Use the site’s alarm and safety systems for actual operations.

1. In **Gateway guide**, read the site's numeric field ID and well ID. The server accepts one configured field per installation. The credential can submit samples for wells in that field.
2. In the PHP environment set `TELEMETRY_FIELD_ID` to the positive field ID and `TELEMETRY_TOKEN` to a dedicated random 32–512 byte secret. Keep the token out of JavaScript, URLs, logs and Git. The Compose web service reads these two environment variables. Kubernetes can supply the same keys from the optional `oilpixels-telemetry` Secret in the application namespace. Recreate or restart web instances when changing credentials. Leaving either setting unset disables ingestion.
3. Restrict access to the endpoint to the authorized gateway. Use HTTPS. If TLS terminates at a trusted reverse proxy, set `APP_HTTPS=1` only behind the TLS boundary. The development server also accepts loopback. The endpoint requires a server-to-server request without an `Origin` header.
4. Send `POST` to `telemetry.php` relative to the installation URL. Use `Content-Type: application/json` and `X-OilPixels-Telemetry` with the dedicated token. Existing gateways can keep the `X-StrataField-Telemetry` header during migration. Do not use an administrator password or a browser cookie. Keep each request within 4,096 bytes. A single request represents one well and one stream at one UTC second.

The following two synthetic payloads illustrate the shape. Replace the well ID and timestamp for each request. The wire contract always uses field units, regardless of the selected display units.

```json
{
  "mode": "production",
  "well_id": 1,
  "sampled_at": "2026-01-01T00:00:00Z",
  "quality": "good",
  "readings": {
    "oil_stbd": 800,
    "water_bbld": 200,
    "gas_mscfd": 720,
    "whp_psia": 345
  }
}
```

```json
{
  "mode": "drilling",
  "well_id": 1,
  "sampled_at": "2026-01-01T00:00:00Z",
  "quality": "good",
  "readings": {
    "md_ft": 8400,
    "wob_klbf": 22,
    "rpm": 90,
    "torque_lbft": 6200,
    "rop_ft_h": 42,
    "bit_in": 8.5
  }
}
```

- Production requires stock-tank oil in STB/d, water in bbl/d, gas in thousands of standard cubic feet per day and absolute wellhead pressure in psia. Drilling requires measured depth in ft, weight on bit in klbf, rotary speed in rpm, torque in lbf·ft, penetration rate in ft/h and diameter in inches. Use JSON numbers. Unknown channels and extra top-level properties are rejected.
- A `good` snapshot requires all listed measurements. A snapshot marked `uncertain` or `bad` may use an empty `readings` object. The interface hides unreliable measurements, displays quality and breaks the trend. The server rejects samples older than 600 seconds or more than five seconds ahead of server UTC. Data older than 30 seconds are marked stale. A failed poll retains the last observations with a connection warning.
- A successful insert returns HTTP 201. Duplicate well, stream and sample time returns 409 without replacing the earlier sample. Disabled ingestion returns 404. Check credentials or request origin on 401, HTTPS on 403, body size on 413, content type on 415 and sample validation on 422.
- Each accepted insert removes at most 100 expired samples from that same well and stream. Dormant streams may retain older rows in storage. Use a site-managed retention policy for physical deletion and the historian for archival storage.

## Models and units

**Production** uses constant liquid [productivity index](https://glossary.slb.com/terms/p/productivity_index_pi) `J` in STB/d/psi, reservoir pressure `Pr` in psia and drawdown `d` as a percentage. The starting rate `q₀` is the latest reported liquid scaled to 24 producing hours when it lies between zero and `J Pr` and the report has positive producing hours. Otherwise the starting rate is `0.2 J Pr`. The default water cut and GOR use reported ratios where available, otherwise 20% and 800 scf/STB. The model caps default GOR at 100,000 scf/STB.

At minute 15 a prescribed target is applied. For elapsed time `t` in minutes following that step and positive time constant `τ` in minutes, the simulator uses a [first-order response](https://ctms.engin.umich.edu/CTMS/index.php?example=Introduction&section=SystemAnalysis).

```text
q* = J Pr d / 100
qL = q* + (q₀ − q*) exp(−t / τ)
Pwf = Pr − qL / J
qo = qL (1 − Wcut / 100)
qw = qL − qo
qg = qo GOR / 1000
```

Liquid and oil use surface barrels per day. Gas is in Mscf/d. For measured data, water cut is `100 qw / (qo + qw)` and GOR is `1000 qg / qo`. A zero denominator produces a blank value. The simulated pressure is flowing bottomhole pressure. The gateway reports absolute wellhead pressure. This approximation omits multiphase tubing hydraulics, pressure transient modeling, lift response and field calibration.

**Drilling** starts at the selected well's measured depth. The prescribed rate of penetration ramps linearly from initial to final between minutes 15 and 25, then stays constant. Each 30-second interval advances measured depth by `(R₁ + R₂) Δt / 2` with time in hours. Weight, speed, diameter and torque remain fixed in the simulation.

Mechanical specific energy estimates work per removed rock volume following [Teale's specific-energy concept](https://www.sciencedirect.com/science/article/pii/0148906265900227) and the [review of drilling energy models](https://www.mdpi.com/1996-1073/15/9/3162).

```text
A = π D² / 4
MSE = (1000 W + 120 π N T / R) / A
```

With `D` in inches, `W` in klbf, `N` in rpm, `T` in lbf·ft and `R` in ft/h, MSE is in psi. A zero penetration rate leaves MSE undefined. Surface torque may include string friction. The model does not infer rock strength, predict well control or recommend drilling settings.

## Signal review

Use **Review below** and **Review above** to apply optional advisory bands to the selected channel. The latest five flags are displayed. The local model requires at least 32 consecutive usable samples. Missing or poor-quality values break the window, as do intervals greater than a day for daily reports or 30 seconds for gateway data.

The neural estimator uses the preceding three values. Training excludes the final point and the preceding eight comparison targets. On those eight one-step predictions the application compares mean absolute error against persistence, which repeats the prior value. The neural estimate is used only if its error is lower. Constant histories use a constant baseline. The latest reading is flagged when its absolute residual exceeds the largest of four times the selected model's comparison error, 2% of the expected magnitude, or a floor of 0.000001 native units. This heuristic can miss faults or flag normal changes. It provides no independent safety assurance.

Run `node tests/twin.js` for deterministic model checks. The optional `tests/twin.py` loopback integration test writes synthetic readings and requires a disposable sample installation. Run `python3 -B tests/twin.py --help` for the test options.

### Fullscreen checks

The WebGL view fills the available space between the camera controls and the zoom controls, including when you enter or leave fullscreen. In portrait fullscreen, swipe the row beneath the scene to reach other readings. On short landscape screens, scroll the readings independently. The WebGL buffer tracks the displayed size at up to 1.5 device pixels per CSS pixel. Fullscreen does not reset the camera, units or report selection.

With Playwright and its Chromium headless browser installed, run `node tests/twin-fullscreen.cjs` to compare the camera area and actual WebGL buffer before, during and after fullscreen at eight viewport sizes. The test uses a local synthetic scene and no field data.
