# Alert center

Open **Operations → Alert center**. Select one well and set the review limits in the current unit system. Zero disables the corresponding adjustable rule. Click **Apply limits**. Choose a severity, acknowledge an item for this visit, or use **Open twin** to review the same well. Acknowledgments apply only to the exact event and reading in this open view.

The view polls the authenticated production and telemetry APIs every 15 seconds. It reads up to 31 calendar days ending on the selected dashboard date, plus the latest 120 samples per gateway stream within seven days. The last report date is shown. Daily and gateway time bases differ. Gateway data use UTC. Missing gas is informational and never trips the high GOR rule. Bad or stale gateway observations produce an availability notice. Users without a gateway still have daily checks.

| Review | Trigger used for this prototype |
| --- | --- |
| Oil | Each of three consecutive reported calendar days is below 80% of the chosen daily target. |
| Water/oil ratio | Qw/Qo exceeds the chosen limit, or increases by more than 20% against a positive observation exactly 30 calendar days earlier. |
| Gas/oil ratio | 1,000 Qg/Qo exceeds 125% of the entered baseline, with gas in Mscf, oil in STB and positive oil. |
| Production stream | Zero oil and positive choke opening, or wellhead pressure change above the selected absolute percentage versus the recent median. |
| Drilling stream | Changes in pit volume, return flow, H₂S concentration and standpipe pressure according to the example rules below. |

The optional production channel is `choke_pct`. Optional drilling channels are `pit_bbl`, `h2s_ppm`, `standpipe_psia`, `flow_in_gpm` and `flow_out_gpm`. Existing required good-quality channels remain required. The gateway validates numeric values and rejects unknown channels. No credentials or controller commands enter this module.

The supplied draft roadmap uses illustrative thresholds of 10 and 20 ppm for the H₂S display, an absolute pit change above 10 bbl within five minutes and sustained excess return above a chosen tolerance for at least 60 seconds. Pressure checks compare the latest reading against the upper median of at least five prior readings within five minutes. Gaps over 30 seconds or bad quality break the history window. The latest gateway sample expires after 120 seconds. Run `node tests/alerts.js` to reproduce the checks.

These examples are for reviewing data. They do not establish site alarm limits or provide protective functions. There is no unattended processing, persistent acknowledgment, email or escalation. Use independent site instrumentation and approved procedures for safety decisions.
