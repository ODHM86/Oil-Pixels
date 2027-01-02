# Oil Pixels releases

The first two tags reproduce the previously delivered ZIP files. They record the source at each release, including the bundled bibliography. They contain no site configuration or database records.

## v1.8.0

- Added the real-field practice library and fixed chart drag-and-drop on empty and populated custom dashboards.

## v1.7.0

- Added personal drag-and-drop dashboards and a pressure library of 188 traces. The release includes full-resolution CSVs, source attribution and a signed application upgrade from 1.6.0.

## v1.6.0

- Added [Automated PTA 1.0.0](docs/automated-pta.md) as an opt-in workspace module. Only the original installer can review the approved package, activate it or remove it. Prior cases stay intact during removal.
- Added 38 pressure responses and variants, five test modes, a bounded fitter, corrected AIC ranking, diagnostic and Horner charts, signed rate histories, field cases and CSV, SVG and JSON downloads. See [model checks](docs/pta-models.md).
- Added English and Spanish PTA controls, field and metric views, a standalone catalog for portal hosting and a [requirements audit](docs/requirements-audit.md).
- Updated all six manuals. The [signed update](docs/administration.md#upgrade-oil-pixels-150-to-160) applies to 1.5.0 and retains its schema.

## v1.5.0

- Added optional gas to spreadsheet and single report entry. Preserved unknown readings separately from zeros across storage, undo, charts, exports and GOR. Schema 1.5.0 requires an installer migration.
- Expanded automatic mapping for English and Spanish production data. Added drag and double-click fill, multi-column deletion, range clearing and undo.
- Added English and Spanish controls, fullscreen canvas resizing, three site maps, well log templates, LAS support, bilingual data queries and an in-app alert view.
- Added 69 production exercises, automated PTA, OPM Flow deck generation and a separate simulation worker. Added an optional Python bridge, app catalog, field lab, effective-dated routes, acquisition economics and a versioned operations dashboard.
- Added six manuals. The signed package upgrades 1.4.0 and includes the manuals. See [upgrade instructions](docs/administration.md) and [verification](docs/verification.md).

## v1.4.0

- Renamed the field engineering platform Oil Pixels. Added a pixel-letter wordmark with an oil drop and updated the setup wizard, application, engineering reference, product slides and tutorials.
- Kept schema 1.3.0, existing installation IDs and portable databases. New SQLite installations use `config/oilpixels.sqlite`. The previous private filename remains supported.
- Introduced `.opmodule.json` and `X-OilPixels-Telemetry` while retaining compatibility with previous module packages and telemetry headers.
- Updated the [deployment guide](docs/deployment.md#upgrade-an-existing-deployment) for current and legacy data volumes. The signed runtime accepts 1.1.0 with the administrator bridge, 1.2.0, 1.2.1 and 1.3.0. Extract the separate documentation ZIP when upgrading.

## v1.3.0

- Added portable SQLite installation and recovery, plus isolated guest sessions with synthetic field data. MySQL and MariaDB remain supported.
- Added a section-specific module catalog and installer-managed, versioned formula packages. Publishers handle purchases and licensing.
- Added workspace unit presets, longer reporting windows, multiple plot types and calendar groupings, a volume multiplier, protected asset deletion and conflict-checked undo.
- Added a browser assistant with optional on-device language input, explicit review and deterministic server calculations.
- Added a 3D offshore digital twin and synthetic drilling decisions with a local neural comparison.
- Added a command-line OSDU production exporter, a custom data schema and tenant mapping checks. Live ingestion is a separate tenant operation.
- Published a new [documentation edition](docs/releases.md). The shared signed upgrade accepts 1.1.0 with the bridge, 1.2.0 and 1.2.1. All three paths require the separate documentation ZIP and installer-led schema upgrade to 1.3.0.

## v1.2.1

- Added an online **Documentation** page with PDF, Word and PowerPoint downloads, an [archive](docs/releases.md) by version, and release checks for all six manuals.
- Documented code paths, engineering assumptions and [future contribution requirements](CONTRIBUTING.md).
- Added [recovery for a missing connection file](docs/administration.md#recover-a-connection) with setup token and original installer verification.
- Prevented repeated installation against an existing workspace and replaced a redirect loop for an empty configured database with recovery guidance.
- Separated the application and schema versions. The signed package accepts 1.1.0 and 1.2.0. A 1.2.0 database needs no additional migration.

## v1.2.0

- Restricted administration to the installation creator and introduced signed upgrade packages.
- Added production and drilling twins with signal review, a read-only telemetry gateway and simulated remote controls.
- Added a surface network editor, hydraulic checks and neural rate sweeps.
- Added a seismic-pick and petrophysics wizard with 3D grid inspection, exports and single-phase reservoir pressure simulation.
- Added field-scoped saved projects, neural sensitivity tools in all seven engineering calculators, public EIA and SEG examples, spreadsheet outlier flags and citation similarity.

Read [Administration](docs/administration.md) before updating, especially the one-time bridge for 1.1.0. See the [model scope](docs/product-review.md).

## v1.1.0

- Added a browser upgrade for existing databases and extended fresh setup for the six-level asset hierarchy and well log storage.
- Added an editable spreadsheet with Excel, CSV and paste support, column and unit mapping, validation, duplicate policies, audited updates and a check for changes since preview.
- Added reservoir filters, production plots, GOR and water cut, measured-depth curve tracks, and Excel and CSV exports.
- Added unit presets, custom unit choices, and equations with notes and references across the seven engineering modules.

See the [upgrade instructions](docs/upgrade.md), [spreadsheet guide](docs/import.md) and [verification record](docs/verification.md).

## v1.0.1

This release corrected the original database installer.

- Added support for MySQL 5.7 and MariaDB, including recognition of Percona version strings.
- Updated citation imports and database schema compatibility.
- Added a server version display to the wizard and database version regression tests.

The complete package is available from the `v1.0.1` tag. For installation instructions see [README](README.md).

## v1.0.0

Original StrataField 1.0 release. Includes daily production records, seven engineering calculators, the citation library, the PHP setup wizard, Docker Compose and Kubernetes manifests. The original installer requires MySQL 8.0.19 or newer.
