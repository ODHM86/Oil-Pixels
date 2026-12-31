# Oil Pixels code guide

This guide follows requests through Oil Pixels 1.6.0. It is for maintainers changing a calculation, adding a field workflow or preparing a release. Read [Contributing](../CONTRIBUTING.md) for the documentation expected with changes.

## Release 1.6.0

The optional [Automated PTA module](installation-pta.md) uses the existing module and project tables. The core [pressure-transient tool](pta.md) has its own route and remains available when the module is absent.

1. The Administration panel in [pta-admin.js](../public/assets/pta-admin.js) calls `ptaAddon` in [api.php](../public/api.php). [PtaAddon.php](../src/PtaAddon.php) checks installer identity and the approved package digest. Install and remove operations lock the workspace and audit changes to the reserved `@automated-pta` entry. `init` exposes activation as `user.automatedPTA`.
2. [auto-pta.js](../public/assets/auto-pta.js) coordinates the study. [pta-models.js](../public/assets/pta-models.js) defines the [38 pressure responses](pta-models.md). [pta-worker.js](../public/assets/pta-worker.js) runs fitting with [pta-fit.js](../public/assets/pta-fit.js). [pta-charts.js](../public/assets/pta-charts.js) renders diagnostics. When changing the model catalog, check the package IDs, digest and release compatibility together.
3. [Platform.php](../src/Platform.php) guards `auto_pta` projects on the server. Validate model, field, well, units, writer permissions and revision before saving. Removal preserves saved studies and suspends access until reinstallation.
4. Run `php tests/pta-addon.php` and `node tests/pta-addon.cjs` to verify the package, permissions, saved cases and both installation paths. See the [test prerequisites](installation-pta.md#verification).

## Release 1.5.0

- `importer.js` holds source rows, mappings, bounded undo and page-spanning selection in memory. `Bulk.php` resolves optional gas before write. `operations.php` uses the same rule for single reports. `Platform.php` and `Portable.php` migrate existing data. [Import semantics](import.md) and [OSDU mapping](osdu.md) document null handling.
- `language.js` translates known UI text, preserving the underlying values and English source nodes. Use `translate="no"` on user content. `Study.t` selects bilingual labels in generated study views. Respond to `op-language` and unregister handlers when the view closes.
- `studies.js` provides display conversions, controls and exports for `course-*.js`. [PTA](pta.md) separates the kernel from presentation. [OPM](opm.md) runs outside the web request. [Python](python.md) uses a separate command line.
- `Links.php` stores append-only completion routing. `hub.js` builds the catalog and downloadable run records. [Blueprint](blueprint.md) describes interfaces and limits.
- [Queries](queries.md) and [alerts](alerts.md) read existing API actions. [Operations](enterprise.md) uses the authenticated project store with revision checks. [Economics](economics.md) keeps cases in the tab and exports a replayable file.

## Application boundaries

Only `public/` is served by the web server. PHP code in `src/` loads the database connection from the server environment or private `config/local.php`. The setup wizard can import `data/papers.csv`. These private directories stay outside the web root.

| Entry point | Main responsibility | Related implementation |
| --- | --- | --- |
| [index.php](../public/index.php) | Check the configured connection and load the application shell. | [app.js](../public/assets/app.js) manages sign-in, navigation, filters and API requests. Deferred scripts share helpers in load order. |
| [install.php](../public/install.php) | Test the connection, create a new workspace or reconnect an existing one. | [setup.php](../src/setup.php) verifies the setup token and handles the private connection file. |
| [api.php](../public/api.php) | Authenticate browser requests, check session and access, dispatch actions and return JSON. | [base.php](../src/base.php) owns database helpers, input checks, session cookies and error handling. |
| [upgrade.php](../public/upgrade.php) | Inspect and apply a signed runtime package. | [Updates.php](../src/Updates.php) checks installer identity, source versions, manifest, file paths and release signature. |
| [telemetry.php](../public/telemetry.php) | Accept one JSON observation from the configured gateway. | [Telemetry.php](../src/Telemetry.php) validates units, quality, time and field membership. |
| [documentation.php](../public/documentation.php) | Offer the current manuals before or after sign-in. | [version.php](../src/version.php) selects the directory. The catalogue checks the six expected local files without connecting to MySQL. |

## Trace a request

The browser’s `api()` helper posts JSON to `api.php` with `X-OilPixels: 1`. Earlier clients can keep their `X-StrataField: 1` header during the transition. The action identifies the operation. After `login`, `init` returns the signed-in account, a session-specific CSRF value, the engineering schema, the application version and whether a database migration is required. Later requests use the session cookie and the `X-CSRF` header. An expired session takes the user back to sign-in.

The API permits viewers to run calculations and inspect shared data. It handles personal bookmarks and password changes before restricting engineering writes to engineers and administrators. Administration, user management, audit access, upgrades and migrations require the original installer. The server checks the installer identifier against the enabled account. Hiding a button is only a presentation choice.

When adding an action, place its access check before the write, validate identifiers and dimensions on the server and decide which layer owns the transaction. The API starts the transaction for ordinary field and production writes. Batch imports and project saves manage their own transactions. Keep the associated audit entry in the same transaction as the data change.

## Portable storage and guest access

[Portable.php](../src/Portable.php) uses a fixed private path for the portable database and a separate in-memory database for guest requests. The default database server path remains available. Keep [portable.sql](../src/portable.sql) synchronized with the MySQL schema, including foreign keys, uniqueness and update behavior. Use bound parameters in both paths. Verify writes, rollback and migration on both engines when changing storage.

The `guestLogin` action creates a guest cookie. For each subsequent guest request the API checks the allowed actions and creates a synthetic workspace. A guest ID may have the same numeric value as a real account in a different database. Keep these sessions and all saved UI preferences separate. Verify guests cannot read private fields, change records or use installer actions.

## Follow a field record

[Assets.php](../src/Assets.php) groups wells by country, region, basin, field and reservoir. [operations.php](../src/operations.php) handles well details, production and dashboard queries. One production row represents one well and one accounting day. The date range is inclusive. The dashboard returns both actual daily totals and the latest report for each well through the end date. A missing day contributes no report. Carrying forward the last daily volume would overstate production.

For Excel and CSV imports, [sheets.js](../public/assets/sheets.js) and [workbook.js](../public/assets/workbook.js) handle spreadsheet data. [importer.js](../public/assets/importer.js) maps source columns into normalized records. [Bulk.php](../src/Bulk.php) validates those records twice.

1. `bulkPreview` resolves the well and row key, checks values and duplicate policy and returns counts, errors and a token for a valid batch.
2. `bulkCommit` rechecks the payload and stored versions under database locks. If either changed, the API returns HTTP 409. Review the changes and generate another preview.
3. The transaction saves all accepted rows and the audit record together. Production keys use a well and day. Log samples use a well, log name and measured depth rounded to 0.001 ft.

**Example check.** For a test well, map oil of 600 STB, GOR of 800 scf/STB and water cut of 25%. With gas and water omitted, the server derives 480 Mscf of gas and 200 bbl of water. The calculation is `600 × 800 / 1,000` for gas and `600 × 25 / (100 − 25)` for water. A conflicting supplied volume should yield a validation error. See [import rules](bulk.md) for allowed tolerances and update behavior.

[History.php](../src/History.php) records the reversible part of supported changes. Keep each action and its inverse in the same transaction as its audit record. Verify newer edits and dependencies block a stale undo. The [production guide](production13.md) explains volume scaling and aggregation rules.

## Application extensions

- [assistant.js](../public/assets/assistant.js) dispatches the `sf-units` event and parses named values or a proposal from the browser model. Validate the proposal against the selected engineering schema, show the complete input set and require review before calling `compute`. Keep calculation and access decisions on the server.
- [Modules.php](../src/Modules.php) validates versioned manifests and evaluates bounded expressions. [modules.js](../public/assets/modules.js) provides the catalog, review and development interface. Test the installer checks directly against the API. Follow [package rules](modules.md) for variable units, identifier limits and publisher checks.
- [osdu.php](../tools/osdu.php) exports daily production to files through an explicit, versioned mapping. See the [tenant handoff](osdu.md) and [compatibility checklist](../CONTRIBUTING.md#osdu-compatibility). Keep exports, mappings and credentials out of source control.
- [showcase.php](../tools/showcase.php) produces public sample grids for the standalone portfolio. It uses only the engineering library and application version. Rebuild and compare the sample cases after equation changes.

## Change an engineering method

[Engineering.php](../src/Engineering.php) defines the seven calculator schemas and contains the deterministic calculations. [engineering.js](../public/assets/engineering.js) handles alternative display units, equations and results. Follow the [engineering guide](engineering.md) and [unit conventions](units.md) when changing either.

1. Define the input key, label, canonical unit, default and numeric bounds in `Engineering::schema()`. Validate relationships between inputs in `Engineering::run()`. A missing key receives a default. An unknown key fails validation.
2. Convert displayed inputs back to the canonical units before calling `compute`. Use absolute pressure for pressure states. Keep pressure differences distinct from absolute pressure in the user interface and exports.
3. Return the normalized inputs, metrics, series and warnings. Check undefined results separately from zero. Nodal analysis, for instance, rejects pressure jumps that only resemble a balanced rate.
4. Verify the conversion in both directions. Confirm that charts, exported series, warnings and the displayed equation agree. The `saveCase` action recalculates from the submitted inputs on the server before storing the result.
5. Add numerical regression cases to [engineering.php](../tests/engineering.php) and conversion checks to [units.js](../tests/units.js). Include one input near a validity boundary and one invalid example.

## Models and telemetry

The browser runs [network](../public/assets/network.js), [geomodel](../public/assets/geomodel.js), [digital twin](../public/assets/twin.js) and [machine learning](../public/assets/ml.js) calculations. [Platform.php](../src/Platform.php) stores a saved project as a field-scoped JSON snapshot. A write to an existing project must match its field, model kind and last revision. Handle a conflict by reloading and reviewing the stored revision.

[twin3d.js](../public/assets/twin3d.js) renders the offshore viewer. The cutaway remains available without WebGL. For decision replay, restrict the exercise and model training to data available at the checkpoint before showing future samples.

The gateway uses a separate credential and a fixed destination field. A browser session cannot write observations through the gateway. The history response includes timestamps and quality indicators. A poor-quality reading yields a null measurement. Never substitute zero or label a simulated value as measured. Remote controls in this release affect simulations only. See [Digital twin](twin.md) for the observation contract.

## Version and migration boundaries

The application version comes from `OILPIXELS_VERSION`. The latest required database migration is `OILPIXELS_SCHEMA_VERSION` in [Platform.php](../src/Platform.php). Version 1.2.1 used the 1.2.0 schema. Versions 1.3.0 and 1.4.0 both use migration 1.3.0 for the module store. The Oil Pixels name change keeps existing installation IDs and schema intact. Versions 1.5.0 and 1.6.0 share schema 1.5.0. The [1.5.0 to 1.6.0 upgrade](administration.md#upgrade-oil-pixels-150-to-160) updates application files and manuals without running a migration. A documentation or interface patch can advance the application version without adding a database migration. For schema changes, define the migration, test each supported starting version, and verify that a second invocation preserves the original installer and data.

Before releasing, follow the [documentation checklist](../CONTRIBUTING.md#prepare-the-documentation-for-each-version) and record the results in [verification](verification.md).
