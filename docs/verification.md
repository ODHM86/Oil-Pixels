# Verification record

## Oil Pixels 1.8.0

The browser test selected Volve and verified its three published drill-stem test entries. It dropped a chart on an empty dashboard using native drag, mapped a custom table, reordered populated tiles and reopened the saved dashboard. The regulator snapshot was checked for wellbore ID consistency. The Norne benchmark accompanies the release for external use.

## Oil Pixels 1.6.0

The local checks used PHP 8.4.23, PDO SQLite, Node.js 24 and Playwright Chromium. The full ZIP passed a fresh SQLite installation, including all 64,074 catalog entries and direct HTTP retrieval of the six matching manuals. The 163 HTTP checks passed, followed by the bulk data and platform suites for gas handling, logs, permissions and project isolation. The original installer applied the signed 114-file package over an isolated 1.5.0 installation via the HTTP upgrade endpoints. All 1,080 production records, session, installer access, existing calculator and dashboard totals survived. The six manuals matched their source files. The new extension was initially inactive. Activating it exposed all 38 model IDs. No migration was requested. The verifier rejected invalid versions, altered payloads, extra files and changed signatures.

- `php tests/pta-addon.php` checks package format, pinned digest, model identity and separation from formula packages. `node tests/pta-addon.cjs` covers bundled and uploaded activation, access roles, CSRF, stale review, data isolation, revision checks, removal and recovery. Browser checks include field and metric units, a 390-pixel Spanish view, five modes, 38 ranked responses, CSV validation and chart exports.
- `node tests/pta-models.js` checks 38 kernels, 17 independent numerical inversion points and 12 published fracture points from SPE 6014. See the [model guide](pta-models.md) for tolerances. `node tests/pta-fit.js` checks test signs, time superposition, shared well radius, a centered log derivative, fit intervals, synthetic k recovery, AICc and the [two-file rate example](automated-pta.md#a-rate-change-followed-by-shut-in).
- `node tests/spreadsheet.cjs` saved 64 reports with unknown gas after mapping and editing the worksheet. `node tests/twin-fullscreen.cjs` passed eight viewport sizes. At 1654 × 1035 the canvas grew from 460 to 878 pixels and returned to 460.
- The PHP and JavaScript suites passed, including 1,148 engineering checks and defaults for 69 teaching exercises. The Python catalog tests passed. Two optional native-library checks were skipped in the dependency-free Python run.
- `node portal/build-store.mjs --check` verifies the standalone App Store. `node tests/portal.cjs` runs offline Chromium checks. Tests at 1330, 375 and 320 pixels exercised search, languages, filters, manifests, bundle export and byte-for-byte downloads of all four installable packages.

These results cover local synthetic tests and selected reference values. There was no new field validation, live MySQL or MariaDB upgrade, container rollout, customer site change, commercial simulator comparison or OSDU tenant ingestion in this release. The [audit](requirements-audit.md) separates remaining requirements from these checks.

## Oil Pixels 1.5.0

The signed package installed over a disposable 1.4.0 SQLite workspace using the browser HTTP endpoints. All 1,080 sample reports, the session, the installer, a calculation module and dashboard totals survived the schema upgrade. All six embedded manuals matched their originals. The verifier rejected modified files, changed signatures and incompatible source versions. A separate MySQL 8.4.0 socket-only instance retained 1,080 reports through migration. The portable tests cover rollback, row ID sequences, repeated migration and undo. Percona 5.7.44-48 version parsing is covered. No live Percona or MariaDB upgrade was performed.

Run `node tests/spreadsheet.cjs` with Playwright Chromium, PHP and PDO SQLite for an isolated test installation. Run `node tests/twin-fullscreen.cjs` to measure canvas geometry. The UI test imported 64 Spanish-header CSV rows without gas across two pages. It exercised fill by drag and double-click, noncontiguous column selection, clearing, undo and saving. Each report retained null gas. A LAS import retained edits through a language switch. The 3D viewport test covered eight sizes. At 1654 × 1035 the canvas grew from 460 to 878 pixels high and returned to 460 on exit. Queries and planning views used synthetic cases. The optional browser model adapter used a stub.

The test suites include 1,148 engineering checks, 12 published dimensionless pressure checks, four synthetic PTA families and defaults for all 69 workflows in both display systems. The Android and iOS native apps are outside this release. The [OPM reference](opm.md) was run on Linux. Native Python libraries were tested in an isolated environment. The dependency-free run skips the two optional native-library cases. The 44-page engineering guide includes all 69 examples. Both slide decks have matching PDFs.

The deployment review covered Apache configuration, shell syntax, PHP lint, YAML, image tags and a local HTTP smoke test. No container image or Kubernetes cluster was available. No live field, ERP system, hosted language model or OSDU tenant was used.

## Oil Pixels 1.4.0

The PHP 8.4.23 checks covered module packages, calculator examples, the SQLite module lifecycle, hierarchy protection, undo, long periods, production imports and log updates. The database version parser passed 18 checks. A separate path test selected `oilpixels.sqlite` for a new site, recognized an existing `stratafield.sqlite` and stopped when both were present without changing either file.

The deployment checks parsed Compose and Kubernetes YAML, matched Service selectors to pod labels, checked the MySQL network policy selector, and checked the ingress backend and secret references. Both setup modes generated private environment files with the expected keys and rejected a second attempt to overwrite them. These checks did not launch containers or deploy to a live cluster.

## StrataField 1.2.1

The recovery test used PHP 8.4.23 and disposable installations. It checked missing credentials, detection of an existing workspace, rejection of a new installation against populated tables, a wrong installer password, restoration of a private connection, stale setup requests and sign-in access. It passed on MySQL 5.7.24 and 8.4.0. The exact Percona 5.7.44-48 server was unavailable.

For a repeatable check use `python3 -B tests/reconnect.py --disposable --database TEST_DB --mysql-port 3306 --user TEST_USER --admin test@example.org` with a previously installed test database on loopback. Supply different application and database passwords at the two prompts. The test launches a separate temporary PHP site and changes only its private files and the database retry counters.

On MySQL 5.7.24, the recovery build passed fresh installation, two signed HTTP upgrades from 1.1.0 and 1.2.0 and 163 integration checks. Each upgrade preserved 1,080 sample production rows, the connection, account details and the citation count. The 1.2.0 database required no additional migration. Browser interaction for the recovery wizard remains unverified.

The final release adds the documentation page and a 50-file signed payload. The original verifier accepted it for both source releases. Signature and content tests rejected tampered payloads. The full upgrade exercise preceded the documentation addition. An HTTP check fetched all six current manuals from the catalogue and compared the downloads byte for byte with their originals. Each historical edition includes the same six formats, with content based on that release. LibreOffice rendered the local Word and PowerPoint files. No live server or production database was used.

## StrataField 1.2.0

QA used disposable databases, synthetic operations and two public examples. No live field or control system was connected.

| Area | Result |
| --- | --- |
| Installation and compatibility | PHP 8.4.23 with MySQL 8.4.0 and 5.7.24. Fresh installations and 1.1.0 upgrades passed. The 5.7.24 test retained all 12 wells and 90 daily totals and denied the other legacy admin account. The exact Percona 5.7.44-48 build was not available. |
| Package | Applied the three-file bridge and signed ZIP through Firefox. Verified 49 runtime files against source and tested rejection of altered files, signature, manifest, extra paths and incompatible versions. Checked signed package inspection under a 32 MB PHP limit. |
| Storage and access | 163 standard HTTP checks and separate project role, authorization, size, stale revision and field isolation tests passed. The bulk suite covered 5,000 production rows and 50,000 curve values. |
| Digital twin | Local HTTP fixtures exercised gateway authorization, timestamps, scope, units, quality flags, deduplication and history. Browser QA covered historical production, drilling simulation, gateway status and saving and reopening a scenario. Hardware commissioning, high-frequency load and remote actuation were excluded. |
| Models | 1,148 engineering checks, 75 network checks, gridding and material balance tests, unit conversions, neural holdout tests and public examples passed. Browser QA ran all seven sensitivity sweeps in metric units with solver verification. |
| User interface | Firefox ran the network sweep, reopened a network, completed a 768-cell grid and simulation, displayed the pressure slice and 3D block, and saved and loaded the project. Checked administration, title similarity and the public examples. |
| Deployment limits | No Docker image build, Kubernetes cluster, MariaDB server or live plant connection was tested for this release. These results do not establish calibration or commercial equivalence. |

Run the Node and PHP checks from [README](../README.md). For an installed disposable workspace the test clients `tests/http.py`, `tests/bulk.py`, `tests/platform.py` and `tests/twin.py` accept `--disposable --port 8080 --admin test@example.org`. Use the test installer's actual email. The twin test also needs `--token-file` with the dedicated test gateway token and field 1, well 1 enabled. The bulk test accepts `--large`. Never run these write tests on production.

## StrataField 1.1.0

The release checks used disposable loopback databases and synthetic data on 23 December 2026. No field records or database credentials are packaged.

| Scope | Result |
| --- | --- |
| Server | Fresh install and 1.0.1 upgrade passed with PHP 8.4.23 on MySQL 5.7.24 and 8.4.0. Checked 90 daily totals before and after upgrade. Checked the Percona 5.7.44-48 version string only. |
| Database and engineering | 18 version checks, 60 bulk validation and SQL checks, 1,148 engineering checks and all seven unit conversion suites passed. |
| Access and data | 163 HTTP checks passed on 8.4, including access restrictions on schema updates, reservoir filtering and stale edits. The earlier 140-check suite passed on both database versions. |
| Scale | Inserted and updated 5,000 daily reports and 50,000 curve values per batch. Checked stale previews, cross-field rejection, sparse changes, log unit consistency and interval reads. |
| Browser | Headless Firefox displayed the hierarchy, production charts, editable spreadsheet, all seven equation panels and both unit presets. Imported an XLSX with formatted dates and percentages, simulated a clipboard paste, loaded XLS and CSV logs, exported workbooks, changed depth units and reviewed 5,001 log samples across two saves. Checked production and logs at phone width. |
| Files | The SheetJS CE 0.20.3 browser bundle comes from the [upstream archive](https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz). Its SHA-256 is `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41`. |
| Limitations | No live Percona, MariaDB, Docker or Kubernetes deployment was exercised in this release. Application tests do not establish field calibration or performance on a production database. |

See [Upgrade instructions](upgrade.md), [Spreadsheet import](import.md) and [validation checks](bulk.md).

## StrataField 1.0 baseline

Tests ran against isolated data on 22 December 2026 using PHP 8.4.23, MySQL 8.4.0 and headless Chromium. The checks used a separate local MySQL instance and the PHP development server. No production records or real credentials are included.

| Scope | Outcome |
| --- | --- |
| Wizard with server-supplied database credentials | Passed with 12 synthetic wells, 1,080 daily reports and 64,074 unique citation DOIs |
| Wizard with manually entered database settings | Passed without sample fields. Verified private configuration permissions and removal of the temporary setup key |
| HTTP smoke tests | Nine pre-install and nine post-install checks passed. Setup redirects after installation and readiness changes to HTTP 200 |
| Engineering | 1,148 checks passed in `tests/engineering.php`. Includes numerical benchmarks, range checks, data shape and repeatability |
| API with MySQL | 140 checks passed in `tests/http.py`. Includes access roles, CSRF, revoked sessions, invalid dates, optimistic locking, atomic imports, calculated values, saved case round trips, bookmarks and audit entries |
| Browser workflows | Passed sign-in, field selection, a well-linked calculation, all seven default modules, saving and comparing results, bibliography search, bookmarks, data entry, edits, CSV import and export, activity log, team list and sign-out |
| Citation file | Four offline test groups passed. The installed database contained 64,074 distinct DOIs, including 1,770 records in the two PVT groups |
| Interface review | Overview checked at 1440 × 1000 and 390 × 844. Offline HTML checked for sample data, scenario changes and DOI lookup |
| Deployment files | Compose interpolation and schema checks passed. Kustomize rendered seven resources. Kubernetes schema checks, key references, service selectors and ports passed |
| Pending infrastructure tests | No Docker engine or live Kubernetes cluster was available. Build and run the images, test a volume restart, restore a backup, verify TLS, check network policies and load-test the intended infrastructure before shared operation |

The automated numerical examples cover a limited set of correlations and conditions. They do not establish accuracy for any producing asset. No vendor comparison, field calibration, regulatory assessment or independent security audit has been performed.

## Installer update 1.0.1

Fresh setups passed on three isolated servers using PHP 8.4.23. Each server imported and re-imported all 64,074 records without duplicates and passed the 140 HTTP integration checks.

| Live server | Citation updates | SQL CHECK enforcement |
| --- | --- | --- |
| MySQL 5.7.24 | VALUES(column) | Application validation only |
| MySQL 8.4.0 | Row alias | Enabled |
| MariaDB 11.4.5 | VALUES(column) | Enabled |

We also applied the four-file patch to the original 1.0 archive, verified the updated runtime files against 1.0.1 and installed it with manually supplied MySQL 5.7 credentials. The 140 HTTP checks passed again. The 18 version fixtures in `tests/database-version.php` include Percona's 5.7.44-48, MariaDB's 5.5.5 compatibility prefix and the 8.0.19 MySQL syntax change. The exact Percona build was tested as a version string only.
