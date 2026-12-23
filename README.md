# StrataField 1.1.0

A PHP and MySQL workspace for field production, well performance and reservoir screening. The interface is in English. Consulte [Inicio rápido](docs/inicio.md) para leer las instrucciones de instalación en español.

[Release history](CHANGELOG.md) · [Branches, changes and releases](docs/version-control.md)

## New in 1.1.0

- Organize wells by country, region, basin, field and primary reservoir.
- Edit and map Excel, CSV or pasted data in a browser spreadsheet. Preview inserts, updates and skips for production reports and measured-depth well logs.
- Plot daily production, water cut, GOR, pressure and cumulative oil. View well log curves against depth and export the selected interval.
- Change field, metric or individual units and inspect the equations in all seven engineering modules.

[Upgrade an existing installation](docs/upgrade.md) · [Import spreadsheets](docs/import.md) · [Validation rules](docs/bulk.md) · [Units and equations](docs/units.md)

**Existing sites** should back up files and MySQL, stop old instances, install the new code, then sign in as administrator and select **Upgrade database**. Keep `config/local.php`, secrets and your database. The upgrade archive overlays a working 1.0.1 installation. New sites and sites that stopped at the original connection test should use the full package and the installer below.

The version check accepts MySQL 5.7.8+, including the [Percona Server 5.7.44-48](https://docs.percona.com/percona-server/5.7/release-notes/5.7.44-48.html) version format, and MariaDB 10.2.7+. Use a maintained database release for new deployments. MySQL versions before 8.0.16 [do not enforce CHECK constraints](https://dev.mysql.com/doc/refman/8.0/en/create-table-check-constraints.html). Enter and import field records through the application so its validation runs. The importer uses the [older VALUES syntax](https://dev.mysql.com/doc/refman/8.0/en/insert-on-duplicate.html) on MySQL before 8.0.19 and on MariaDB.

## Start locally with Docker Compose

In the extracted StrataField directory, run the following from a terminal with Docker Compose v2, OpenSSL and a POSIX shell. A new installation creates fresh credentials and a persistent MySQL volume.

```sh
sh deploy/init-env.sh
docker compose up --build -d --wait
sed -n 's/^STRATA_INSTALL_TOKEN=//p' .env
```

Open [the installation wizard](http://127.0.0.1:8080/install.php). Enter the setup token printed by the last command, test MySQL and choose an administrator email and password. The optional Cedar Ridge field contains 12 synthetic wells with 90 days of production. Clear its checkbox for a clean workspace. The wizard loads 64,074 public citation records and locks after setup. Sign in at [the local application](http://127.0.0.1:8080/). To restart after stopping, reuse the existing directory and run `docker compose up -d --wait`.

For private cluster installation, TLS, backups and recovery see [Deployment](docs/deployment.md). Kubernetes manifests are in [deploy/kubernetes](deploy/kubernetes/kustomization.yaml). Configure your image registry, namespace, secrets, storage and ingress for the target cluster. Before installation use port forwarding to the Deployment because readiness requires setup.

## Alternative installation on a PHP host

1. Use PHP 8.2–8.4 with PDO MySQL and mbstring, and a compatible MySQL or MariaDB server. Check [tested versions](docs/verification.md). Serve only the `public/` directory. Keep `config/`, `data/` and `src/` as siblings outside the document root. No package managers, external fonts or CDN are required.
2. Provision an empty UTF-8 database and a dedicated account. Use a generated password in place of the placeholder and restrict the database account host to the actual web server. For a same-machine example an administrator can run

```sql
CREATE DATABASE stratafield CHARACTER SET utf8mb4;
CREATE USER 'stratafield'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_RANDOM_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES
    ON stratafield.* TO 'stratafield'@'127.0.0.1';
```

3. Give the PHP process temporary write access to the private `config/` directory. Keep the installer local or behind HTTPS. For a development preview, run `php -S 127.0.0.1:8080 -t public` from the extracted folder. Open `/install.php` through that server. Opening the PHP file from disk cannot execute it.
4. The first visit generates `config/install.key`. Read the token privately on the server and paste it into the wizard. Enter the MySQL host, port, database name, username and password, then create the application administrator. The local wizard removes the temporary key and writes `config/local.php` with the database credentials. Restrict the file to the PHP service account. Revoke directory write access and database CREATE and REFERENCES privileges after setup.
5. If using environment variables, supply DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD and a random INSTALL_TOKEN of at least 16 characters. The wizard uses these settings instead of local files. Set APP_HTTPS=1 behind a TLS gateway. Keep the database on a private network. Deny public access to install.php after setup.

## First field to first calculation

1. In **Asset hierarchy**, add a field, its reservoir and a well. Record the true vertical and measured depths, tubing, pressure, liquid productivity and fluid properties. The well status is maintained manually. Keep sample and operating assets in separate fields.
2. In **Production log**, record a daily report. Enter oil and water in surface barrels, gas in thousands of standard cubic feet and time on stream in hours. Enter wellhead pressure in **psia**. All timestamps use UTC. Use your agreed field accounting date for the day column.
3. Choose **Import data** for Excel, CSV or pasted cells. Match source columns to Qo, Qg, Qw, GOR, Wcut, WHP, date, well, hours and notes. Validate and save each batch. Use the plot buttons above the table to explore the selected period. **Well logs** uses the same spreadsheet workflow for measured depth and named curves.
4. **Overview** shows the last selected calendar day, its percentage change from the prior day, and daily history. Missing reports are excluded. A partial total can change with reporting coverage. The well table shows each well’s latest report through the selected end date. Check the report dates before comparing.
5. Choose **Nodal analysis**, **Black-oil PVT**, **Vertical lift**, **Horizontal flow**, **Artificial lift**, **Decline forecast** or **Oil in place**. Start with the illustrative inputs or load an available well. Check every assumption. The well rate is scaled to 24 producing hours and produced GOR uses gross recorded gas divided by oil. Remove any recycled gas before modeling. Volumetrics requires reservoir-specific inputs.
6. Choose a unit preset or individual units and review the displayed equation. Run a calculation, inspect warnings and export the detailed series. Save a case, change one input, rerun and use **Compare results** to see differences. Saved cases retain a snapshot of numeric inputs, methods, warnings and output data. Use the case name to record the test date and interpretation.
7. **Paper library** supports topics, title fragments, author, publication and DOI searches. Bookmarks are private per account. See [Literature guide](docs/literature.md) for coverage, reading paths, supplementary DOI or RIS imports and the Crossref scripts. The bundled [CSV](data/papers.csv) holds metadata and links. [OnePetro](https://onepetro.org/pages/terms) controls access and permissions for full texts.

## Scope and access

One installation is one shared organization. Viewers can see and export field records, cases and audit information, calculate scenarios and bookmark articles. Engineers can also edit field data and save cases. Administrators can add or disable accounts in **Team access**. Select your name to change your password. Sessions are stored in MySQL, expire after eight hours and are revoked when access is disabled. Share initial passwords through a secure channel. Use separate installations for teams requiring data isolation.

Read [Engineering calculations and validation](docs/engineering.md) before using results. Models are deterministic screening tools for conventional oil wells. Match PVT, flow gradients and performance to measured data. Artificial lift provides preliminary ESP duty and continuous gas lift sensitivities. Equipment selection, operating limits, unloading valves, electrical systems and field safety require independent design and review. Decline is a scenario based on entered parameters. This release has no compositional simulator, 3D geological modeling, log interpretation, live SCADA integration, OSDU connector or independent commercial benchmark.

## Tests

Node.js 20+ is only needed for the JavaScript tests. Spreadsheet features use the bundled [SheetJS Community Edition 0.20.3](https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz) with the [Apache 2.0 license](public/assets/vendor/LICENSE-SheetJS.txt). The application loads it from your own web server.

```sh
php tests/engineering.php
php tests/database-version.php
php tests/bulk.php
node tests/sheets.js
node tests/importer.js
node tests/units.js
python3 -B tools/test_catalog.py
sh deploy/check.sh http://127.0.0.1:8080
```

For an isolated installed **test database only**, run `python3 tests/http.py --disposable --port 8080 --admin test@example.org` and supply that test administrator’s password when prompted. This creates QA records and disabled accounts. Use the actual test email. See [verification](docs/verification.md) for coverage and outstanding deployment tests.
