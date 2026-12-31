# Oil Pixels 1.6.0 implementation guide

The 1.6.0 application retains database schema 1.5.0. See the [requirements audit](requirements-audit.md) for checks and remaining work. The number 2.0.0 identifies selected interfaces proposed for the next platform generation. It does not identify a server release. The [core license](../LICENSE) is Apache-2.0. [NOTICE](../NOTICE) distinguishes the original core from separately held features, datasets, manuals and dependencies. The repository remains private.

## Try a field review

1. Choose **Español** or **English** at sign-in and explore the sample field as a guest. The browser remembers the language where local storage is available. The choice does not change stored data, equation units, curve codes or file headers. The manuals, external publications and some technical messages remain in English.
2. In **Field lab**, change one inflow or outflow assumption and check the updated intersection. Compare the national and Texas monthly series separately. The [Texas Railroad Commission](https://www.rrc.texas.gov/oil-and-gas/research-and-statistics/production-data/texas-monthly-oil-gas-production/) series excludes condensate. Monthly volumes reconstructed from daily average rates depend on the number of calendar days. These are dated local series.
3. In **App Store**, inspect a calculation's declared inputs, outputs and engine. Save the selection and review the [module installation boundaries](modules.md) before adding any package.
4. On a disposable writable field, [import reports](import.md), inspect gaps and [ask a production question](queries.md). Review the filters before running the plot. Open **Alert center** and use **Open twin** to inspect the selected well.
5. Evaluate a [fracture interpretation](pta.md) or a [multi-rate test](automated-pta.md), a nodal case and a [waterflood](opm.md). Check the relationship between the completion and surface route. Save runs and use a reviewed production series in [acquisition economics](economics.md). Reconcile costs and responsibilities in the [operations dashboard](enterprise.md).

## Engineering data and portability

| Area | Included in this build | Remaining work |
| --- | --- | --- |
| Asset identity | Existing hierarchy and stable well IDs with effective-dated pad, completion, node and flowline records. The authenticated `assetLinks` list is readable by viewers. Only writers append. The server checks field ownership of the well, date, uniqueness and audit history. | Full relational migration for multi-bore and multi-completion allocation. The current well ID stands for one wellbore. A new disconnected revision ends the route. |
| Run history | Participating engineering, course, exchange and PTA views export a JSON snapshot with run ID, version, time, unit context, inputs and results. The optional SHA-256 covers the serialized snapshot before the digest field. Recent runs are scoped to the active field in the tab. | Durable cross-service lineage, signature verification for run files, automatic recomputation across every module and canonical SI storage. Keep exported files with the original records. |
| Data exchange | Unwrapped LAS 2.0 measured depth, table checks, survey, pressure, fluid, petrophysical and thermal screens. OPM exports a generated deck and grid. The [Python bridge](python.md) runs separately. | Vendor project synchronization, unrestricted DLIS or RESQML ingestion, full compositional stability and history matching. Check survey reference, datum and fluid basis separately. |
| OSDU | [Daily production export](osdu.md) supports versioned mappings with explicit gas nulls. Well, date, field, unit basis and source version accompany the handoff. | No configured tenant acceptance. Logs, completion routing, forecasts, alerts and simulations still need versioned tenant kinds, reference data, permissions and legal tags. |
| Delivery | Full archive with offline catalog, prior manuals and container manifests. The signed update includes only runtime files and the current manuals. | Object storage for archives, isolated compute services for every browser solver and a tested live cluster rollout. |
| Commercial features | Operations and valuation exercises, formula downloads, staging and restricted installer review. | Purchase processing, commercial entitlement servers, accounting posting and live ERP connectors. |

## Living roadmap

- **Environment presets.** The [digital twin](twin.md) combines the resizable 3D offshore platform with selectable 2D onshore, shallow water and deepwater maps. Equipment markers reference the selected well and its work records. They have no surveyed mesh coordinates or dedicated device telemetry.
- **Read-only questions.** [Ask your data](queries.md) prepares English or Spanish filter proposals, displays reviewable JSON and plots supported production and drilling series. A compatible local model can propose settings. The normal interpreter works offline. This version has no hosted model credentials, arbitrary SQL or access to alert history.
- **Surveillance.** [Alert center](alerts.md) evaluates available daily and recent gateway measurements while the view is open. It has no background notification service, remote actions, email delivery, escalation, voice navigation or shared alarm register.
