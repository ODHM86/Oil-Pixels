# StrataField release documentation

For each code change, document the affected interfaces, units, assumptions, access checks and side effects where relevant. Update the corresponding tests and guides as described in [CONTRIBUTING.md](CONTRIBUTING.md).

Design modules and data changes for OSDU interoperability. Follow the [compatibility checklist](CONTRIBUTING.md#osdu-compatibility), document and test the mapping boundary, and state which records have tenant validation.

For each release, maintain the online **Documentation** link and add the six version-specific files in `public/documentation/<version>/`. These are the product presentation and workflow tutorials in PowerPoint and PDF, plus the engineering reference in Word and PDF. Include worked examples, units, equations, limitations and bibliography. Retain the older editions and update [the archive](docs/releases.md). Run `php tools/documentation.php` and verify the files on the application page before packaging.
