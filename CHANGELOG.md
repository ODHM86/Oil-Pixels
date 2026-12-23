# StrataField releases

The first two tags reproduce the previously delivered ZIP files. They record the source at each release, including the bundled bibliography. They contain no site configuration or database records.

## v1.0.1

Use this version for the corrected database installer.

- Added support for MySQL 5.7 and MariaDB, including recognition of Percona version strings.
- Updated citation imports and database schema compatibility.
- Added a server version display to the wizard and database version regression tests.

The complete package is available from the `v1.0.1` tag. For installation instructions see [README](README.md).

## v1.0.0

Original StrataField 1.0 release. Includes daily production records, seven engineering calculators, the citation library, the PHP setup wizard, Docker Compose and Kubernetes manifests. The original installer requires MySQL 8.0.19 or newer.
