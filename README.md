<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/assets/oil-pixels-dark.svg">
  <img alt="Oil Pixels" width="340" src="public/assets/oil-pixels-light.svg">
</picture>

# Oil Pixels 1.8.0

[Logo files and colors](docs/branding.md) · [Download the logo kit](https://github.com/ODHM86/Oil-Pixels/releases/download/v1.4.0/Oil-Pixels-Logo.zip)

A PHP workspace with MySQL, MariaDB and portable SQLite storage for field production, well performance and reservoir screening. Choose English or Spanish at sign-in or in the workspace. Consulte [Inicio rápido](docs/inicio.md) para leer las instrucciones de instalación en español.

[Oil Pixels on GitHub](https://github.com/ODHM86/Oil-Pixels) · [Release history](CHANGELOG.md) · [Branches, changes and releases](docs/version-control.md)

## Documentation

Use **Documentation** on the sign-in page or in the workspace to read the PDFs online. On a deployed site, open `documentation.php` beside `index.php`. The public manuals contain synthetic and public examples only.

| Guide for 1.8.0 | Read | Edit |
| --- | --- | --- |
| Product overview and pilot proposal | [PDF](public/documentation/1.8.0/Product-Overview.pdf) | [PowerPoint](public/documentation/1.8.0/Product-Overview.pptx) |
| Workflow tutorials | [PDF](public/documentation/1.8.0/Workflow-Tutorials.pdf) | [PowerPoint](public/documentation/1.8.0/Workflow-Tutorials.pptx) |
| Engineering equations, units, cases and references | [PDF](public/documentation/1.8.0/Engineering-Reference.pdf) | [Word](public/documentation/1.8.0/Engineering-Reference.docx) |

[All editions](docs/releases.md) / [Code guide](docs/code-guide.md) / [Contribution and release requirements](CONTRIBUTING.md)

## New in 1.8.0

[Practice fields](docs/practice-fields.md) adds three real-field datasets. Custom dashboards have an explicit drop target for new charts. The signed upgrade starts at 1.7.0 and retains schema 1.5.0.

## New in 1.7.0

Install the signed upgrade over 1.6.0. Open **Planning → Custom dashboards** to build and save layouts. Open **Engineering → Automated PTA → Pressure library** to review the public records. The full-resolution CSV collection is a separate release download. See the [workflow guide](docs/dashboard-library.md).

## New in 1.6.0

[Automated PTA](docs/automated-pta.md) screens 38 single-phase models and variants against drawdown, buildup, injection, falloff or a signed rate history. Compare pressure, derivatives and residuals, then refine a model and save a field case. The [model reference](docs/pta-models.md) covers assumptions and published checks. The original four-family tool remains available.

1. On an existing 1.5.0 server, back up the database, configuration and application files. Pause writes and use **Administration → Package upgrade** with `Oil-Pixels-1.6.0-upgrade.zip`. The [signed update](docs/administration.md#upgrade-oil-pixels-150-to-160) keeps schema 1.5.0 and includes this edition of all six manuals. Containers use a [replacement image](docs/deployment.md). Earlier versions must first reach 1.5.0.
2. As the original installer, open **Administration → Automated PTA → Review bundled package → Install module**. Alternatively choose the [approved JSON package](public/samples/automated-pta.opmodule.json) in that panel. Read the [installation and removal guide](docs/installation-pta.md).
3. Open **Engineering → Automated PTA**, set the example permeability to 8 md and choose **Screen models**. The synthetic drawdown should recover approximately 12 md and 720 md·ft. Verify competing explanations before using a fit.

The [standalone App Store](portal/README.md) is an optional static page for the public site. It works offline and ships in the full archive.

See the [requirements audit](docs/requirements-audit.md) for outstanding work, including the limits of the engineering models, public portal, OSDU exchange and well surveillance.

## Features introduced in 1.5.0

- [Import a production table](docs/import.md) without gas, match English and Spanish headers, fill a column by dragging or double-clicking, clear ranges, delete columns and undo a range operation. Blank gas is unknown on a new report. Blank gas and GOR retain a prior reading during an update.
- Investigate production with [Ask your data](docs/queries.md), [Alert center](docs/alerts.md) and [twin site maps](docs/twin.md). The offshore 3D canvas resizes in fullscreen. Well log imports support curve families, plot templates and unwrapped LAS 2.0.
- Run [pressure transient matching](docs/pta.md), [69 production workflows](docs/course-base.md), [OPM Flow](docs/opm.md) and [Python studies](docs/python.md). External simulations require the relevant worker.
- Connect [planning](docs/enterprise.md) and [acquisition economics](docs/economics.md) to reviewed field records. See the [prototype and roadmap](docs/blueprint.md) for the scope of each integration.
- The original core uses [Apache-2.0](LICENSE). Read [NOTICE](NOTICE) before distributing any component.

### Upgrading from 1.4.0 to 1.5.0

For 1.4.0, back up files and the database, stop writers, then use the [installer procedure](docs/administration.md#upgrade-oil-pixels-140-to-150). Upload the unopened `Oil-Pixels-1.5.0-upgrade.zip` in **Administration → Package upgrade**. Continue to **Upgrade database** and check for schema 1.5.0. The signed ZIP includes all six new manuals. Containers use a [replacement image](docs/deployment.md). Older installations must reach 1.4.0 first.

## Features introduced in 1.4.0

Oil Pixels is the new name of this field engineering platform. The pixel wordmark and oil drop appear in the application, setup wizard and current manuals. Existing projects, accounts and field data stay in the same database. Version 1.4.0 used schema 1.3.0. The separate Oil Pixels mobile alpha uses a different database and cannot accept this upgrade package.

## Features introduced in 1.3.0

- **Explore as guest** opens an isolated, read-only sample workspace. This option requires PDO SQLite, even when the main installation uses MySQL. Set `SF_GUEST=0` to disable it.
- **[Production history](docs/production13.md)** supports 1 to 73,049 days within 1900–2099. Group plots by day, week, month or year. Choose line, area, bar or scatter. Use ×1,000 on imported volumes reported in thousands. Review **Undo** before reversing a change. **Delete** protects linked assets.
- Use **Field** or **Metric** in the header to convert display units. Confirm source units independently when importing spreadsheets. **[Modules](docs/modules.md)** opens the calculator catalog for the current section. The original installer can develop formulas or install approved packages, including files obtained from publishers.
- **Engineering assistant** accepts named values or uses a compatible browser’s local language model to suggest inputs. Choose **Oil in place**, set field units, enter `area=640, net_pay=45, porosity=18` and select **Read inputs**. Check all proposed values and remaining defaults, then **Run calculation**. The server calculates about 24.33 million STB of original oil in place. Local AI may require an initial model download. Named inputs work without it.
- **Digital twin** offers a 3D offshore platform, a cutaway and a synthetic **Drilling → Decision replay** exercise. Predict the next minute from visible samples, then reveal the outcome. This exercise sends no equipment commands.
- The **[OSDU export](docs/osdu.md)** prepares daily production records and a custom data schema for tenant review. The receiving team supplies mappings, access groups and legal tags, registers the schema and validates ingestion.

## Upgrade or recover a site

The setup wizard can reconnect an existing database when a PHP installation has lost its private connection file. If you see **Installation already complete**, open the normal site address first. If setup opens again, follow [Recover a connection](docs/administration.md#recover-a-connection). Keep your existing database and accounts.

To reach 1.4.0 from 1.2.0, 1.2.1 or 1.3.0, back up the database, configuration and application files, stop other writers and follow [the signed upgrade procedure](docs/administration.md). Use **Administration → Package upgrade** with `Oil-Pixels-1.4.0-upgrade.zip`. For versions earlier than 1.3.0 the original installer must also complete **Upgrade database**. A working 1.3.0 database needs no new migration. Check for schema 1.3.0 and verify production totals. For 1.1.0 use the bridge described below.

## Features introduced in 1.2.0

- **[Installer administration](docs/administration.md)** manages user access, migration history, audit information and signed package upgrades. Only the original installer can enter this section.
- **[Digital twin](docs/twin.md)** covers drilling and production scenarios, historical replay, authenticated read-only telemetry ingestion and signal quality. Remote operations are simulations only. Plant control requires a separately commissioned control system.
- **[Surface network](docs/network.md)** connects well snapshots, pipes, junctions, separators and outlets. Review steady-state hydraulics and compare rate scenarios with a local neural surrogate.
- **[Geomodeling](docs/geomodel.md)** turns interpreted seismic horizons and petrophysical controls into a 3D grid and a single-phase pressure simulation with one producer.
- **[Field intelligence](docs/intelligence.md)** evaluates local neural models on field data and two public examples. Use sensitivity analysis in each engineering module and inspect solver checks before copying a candidate.
- **[Product workflow review](docs/product-review.md)** explains what can be done in this release and which commercial capabilities are still outside its scope.

**Existing 1.1.0 sites** should follow the [one-time admin bridge and package procedure](docs/administration.md) before deploying. Back up files and MySQL, keep your configuration and stop older instances. The installation package, bridge ZIP and signed update serve different purposes. For immutable deployments use the new web image and the installer-only schema migration. For a fresh site use the full package and the setup wizard.

[Spreadsheet imports](docs/import.md) · [Validation rules](docs/bulk.md) · [Units and equations](docs/units.md) · [Earlier upgrades](docs/upgrade.md)

The version check accepts MySQL 5.7.8+, including the [Percona Server 5.7.44-48](https://docs.percona.com/percona-server/5.7/release-notes/5.7.44-48.html) version format, and MariaDB 10.2.7+. Use a maintained database release for new deployments. MySQL versions before 8.0.16 [do not enforce CHECK constraints](https://dev.mysql.com/doc/refman/8.0/en/create-table-check-constraints.html). Enter and import field records through the application so its validation runs. The importer uses the [older VALUES syntax](https://dev.mysql.com/doc/refman/8.0/en/insert-on-duplicate.html) on MySQL before 8.0.19 and on MariaDB.

## Start locally with Docker Compose

For existing installations, first check the [deployment identities and storage](docs/deployment.md#upgrade-an-existing-deployment). For a fresh installation in the extracted `Oil-Pixels` directory, run the following from a terminal with Docker Compose v2, OpenSSL and a POSIX shell. A new installation creates fresh credentials and a persistent MySQL volume.

```sh
sh deploy/init-env.sh
docker compose up --build -d --wait
sed -n 's/^OILPIXELS_INSTALL_TOKEN=//p' .env
```

Open [the installation wizard](http://127.0.0.1:8080/install.php). Enter the setup token printed by the last command, test MySQL and choose an administrator email and password. The optional Cedar Ridge field contains 12 synthetic wells with 90 days of production. Clear its checkbox for a clean workspace. The wizard loads 64,074 public citation records and locks after setup. Sign in at [the local application](http://127.0.0.1:8080/). To restart after stopping, reuse the existing directory and run `docker compose up -d --wait`.

For private cluster installation, TLS, backups and recovery see [Deployment](docs/deployment.md). Kubernetes manifests are in [deploy/kubernetes](deploy/kubernetes/kustomization.yaml). Configure your image registry, namespace, secrets, storage and ingress for the target cluster. Before installation use port forwarding to the Deployment because readiness requires setup.

## Portable installation on a PHP host

Use PHP 8.2–8.4 with mbstring and PDO SQLite (SQLite 3.38+ with JSON support) on one server. Use a private, persistent local directory writable by the PHP process for `config/`. Serve only `public/`. The supplied Compose and Kubernetes deployments use a database server.

1. On a development machine, start `php -S 127.0.0.1:8080 -t public` from the extracted application directory. Open the site and read the setup token privately from `config/install.key`.
2. Select **Portable · SQLite**, enter the token, test the connection and create the original administrator. Choose sample data only for training. Keep the resulting database and connection file outside the web root.
3. To move the installation, stop all writers and the server first. Copy the entire private `config/` directory, including `oilpixels.sqlite` (or the automatically recognized legacy `stratafield.sqlite`) and `local.php`, alongside the corresponding application version. Protect the copy like a backup containing field and account data. Restore private access for PHP, start one instance and verify the installer login and totals. Keep the source copy offline until verification succeeds.

If both database filenames exist, Oil Pixels stops before opening either file. Keep both copies safe, verify which database belongs to the installation and restore only the correct file in the private configuration directory.

Selecting portable storage on a new site creates a separate database. To retain an existing MySQL workspace, upgrade it in place using the original connection.

## MySQL or MariaDB installation on a PHP host

1. Use PHP 8.2–8.4 with PDO MySQL and mbstring (plus zip and sodium for signed package upgrades), and a compatible MySQL or MariaDB server. Check [tested versions](docs/verification.md). Serve only the `public/` directory. Keep `config/`, `data/` and `src/` as siblings outside the document root. No package managers, external fonts or CDN are required.
2. Provision an empty UTF-8 database and a dedicated account. Use a generated password in place of the placeholder and restrict the database account host to the actual web server. For a same-machine example an administrator can run

```sql
CREATE DATABASE oilpixels CHARACTER SET utf8mb4;
CREATE USER 'oilpixels'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_RANDOM_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES
    ON oilpixels.* TO 'oilpixels'@'127.0.0.1';
```

3. Give the PHP process temporary write access to the private `config/` directory. Keep the installer local or behind HTTPS. For a development preview, run `php -S 127.0.0.1:8080 -t public` from the extracted folder. Open `/install.php` through that server. Opening the PHP file from disk cannot execute it.
4. The first visit generates `config/install.key`. Read the token privately on the server and paste it into the wizard. Enter the MySQL host, port, database name, username and password, then create the application administrator. The local wizard removes the temporary key and writes `config/local.php` with the database credentials. Restrict the file to the PHP service account. Revoke directory write access and database CREATE and REFERENCES privileges after setup.
5. If using environment variables, supply DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD and a random INSTALL_TOKEN of at least 16 characters. The wizard uses these settings instead of local files. Set APP_HTTPS=1 behind a TLS gateway. Keep the database on a private network. Deny public access to install.php after setup.

## First field to first calculation

1. In **Asset hierarchy**, add a field, its reservoir and a well. Record the true vertical and measured depths, tubing, pressure, liquid productivity and fluid properties. The well status is maintained manually. Keep sample and operating assets in separate fields.
2. In **Production log**, record a daily report. In field units, enter oil and water in surface barrels, gas in thousands of standard cubic feet and time on stream in hours. Enter wellhead pressure in **psia**. All timestamps use UTC. Use your agreed field accounting date for the day column.
3. Choose **Import data** for Excel, CSV or pasted cells. Match source columns to Qo, Qg, Qw, GOR, Wcut, WHP, date, well, hours and notes. Validate and save each batch. Use the plot buttons above the table to explore the selected period. **Well logs** uses the same spreadsheet workflow for measured depth and named curves.
4. **Overview** shows the last selected calendar day, its percentage change from the prior day, and daily history. Missing reports are excluded. A partial total can change with reporting coverage. The well table shows each well’s latest report through the selected end date. Check the report dates before comparing.
5. Choose **Nodal analysis**, **Black-oil PVT**, **Vertical lift**, **Horizontal flow**, **Artificial lift**, **Decline forecast** or **Oil in place**. Start with the illustrative inputs or load an available well. Check every assumption. The well rate is scaled to 24 producing hours and produced GOR uses gross recorded gas divided by oil. Remove any recycled gas before modeling. Volumetrics requires reservoir-specific inputs.
6. Choose a unit preset or individual units and review the displayed equation. Run a calculation, inspect warnings and export the detailed series. Save a case, change one input, rerun and use **Compare results** to see differences. Saved cases retain a snapshot of numeric inputs, methods, warnings and output data. Use the case name to record the test date and interpretation.
7. **Paper library** supports topics, title fragments, author, publication and DOI searches. Bookmarks are private per account. See [Literature guide](docs/literature.md) for coverage, reading paths, supplementary DOI or RIS imports and the Crossref scripts. The bundled [CSV](data/papers.csv) holds metadata and links. [OnePetro](https://onepetro.org/pages/terms) controls access and permissions for full texts.

## Scope and access

One installation is one shared organization. Viewers can inspect and export shared records, calculate scenarios and bookmark articles. Engineers can edit field data and save cases and projects. Only the original installer can view audit information, apply upgrades or manage accounts under **Administration**. Select your name to change your password. Sessions are stored in MySQL, expire after eight hours and are revoked when access is disabled. Share initial passwords through a secure channel. Use separate installations for teams requiring data isolation.

Read [Engineering calculations and validation](docs/engineering.md) before using results. Models are deterministic screening tools for conventional oil wells. Match PVT, flow gradients and performance to measured data. Artificial lift provides preliminary ESP duty and continuous gas lift sensitivities. Equipment selection, operating limits, unloading valves, electrical systems and field safety require independent design and review. Decline is a scenario based on entered parameters. This release has no compositional or coupled multiphase reservoir simulator, direct equipment control, OSDU connector or independent commercial benchmark.

## Tests

Node.js 20+ is only needed for the JavaScript tests. Spreadsheet features use the bundled [SheetJS Community Edition 0.20.3](https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz) with the [Apache 2.0 license](public/assets/vendor/LICENSE-SheetJS.txt). The application loads it from your own web server.

```sh
php tests/pta-addon.php
node portal/build-store.mjs --check
node tests/pta-models.js
node tests/pta-fit.js
# Playwright Chromium, PHP and PDO SQLite required for the next test.
node tests/pta-addon.cjs
node tests/portal.cjs
php tests/gas.php
php tests/opm.php
node tests/alerts.js
node tests/queries.js
node tests/logs.js
node tests/studies.js
node tests/course-surface.js
node tests/course-lift.js
node tests/economics.js
node tests/enterprise.js
node tests/opm.js
python3 -B tests/python_bridge.py
php tests/engineering.php
php tests/database-version.php
php tests/bulk.php
php tests/production13.php
php tests/modules.php
php tests/osdu.php
php tools/documentation.php
node tests/modules.js
node tests/production13.js
node tests/sheets.js
node tests/importer.js
node tests/units.js
node tests/assistant.js
node tests/ml.js
node tests/twin.js
node tests/network.js
node tests/geomodel.js
python3 -B tools/test_catalog.py
sh deploy/check.sh http://127.0.0.1:8080
```

For an isolated installed **test database only**, run `python3 tests/http.py --disposable --port 8080 --admin test@example.org` and supply that test administrator’s password when prompted. This creates QA records and disabled accounts. Use the actual test email. See [verification](docs/verification.md) for coverage and outstanding deployment tests.
