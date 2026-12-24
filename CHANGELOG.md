# StrataField releases

The first two tags reproduce the previously delivered ZIP files. They record the source at each release, including the bundled bibliography. They contain no site configuration or database records.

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
