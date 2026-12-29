# Legacy upgrade to 1.1.0

This intermediate step is for the earliest releases of Oil Pixels. After verifying version 1.1.0, use the [administrator bridge and signed upgrade](administration.md#existing-php-host-running-110) to reach 1.4.0.

Use this procedure for a working installation of 1.0.0 or 1.0.1. For an empty database or a setup that stopped at the MySQL connection test, use the full 1.1.0 package and the [installation instructions](../README.md).

## Before updating

1. Schedule a maintenance window and stop writes on every old application instance. Back up the database, application files, environment and private `config/` directory. Test the restore with a separate database. See [Deployment](deployment.md) for backups and Kubernetes.
2. Keep the same database, login settings, secrets, volume and `data/papers.csv`. Never replace `config/local.php` or regenerate installation secrets during an upgrade.
3. The application account needs `SELECT`, `INSERT`, `UPDATE`, `DELETE` and, during migration, `CREATE` and `REFERENCES` on its own database. The upgrade creates tables without dropping or altering any existing table. A site that revoked creation privileges after setup should grant them for this step only.
4. Before using imports, allow the expected JSON request size through PHP and any proxy or ingress. The application accepts up to 16,000,000 bytes of JSON. The included PHP image allows 18 MiB POSTs. Excel workbooks are parsed in the browser. The server receives the selected rows for preview and save.

## Install the new code

- **PHP host** — Extract `StrataField-1.1.0-upgrade.zip` into the existing application root containing `public/` and `src/`. The upgrade archive starts with those directories. Merge them and overwrite matching files, keeping other files. For a 1.0.0 site, use the full package instead, preserving private configuration. Serve only `public/`. Reload PHP if the site caches old code.
- **Docker Compose** — Use the full source release and the original Compose project name, environment and persistent volume. Rebuild the web image and start it with your existing database. Never use `down -v` for this operation.
- **Kubernetes** — Build the full release image, pin the tag in the existing deployment and keep the same namespace, database and secrets. While ingress is in maintenance mode, stop old replicas and run one new web replica. Access the sign-in page privately, for example by forwarding the deployment port. Restore the normal replica count and traffic after verification.

## Upgrade in the browser

1. Open the regular application URL. Sign in with an existing administrator account. The upgrade screen is shown automatically when the version marker is missing. Select **Upgrade database**. An engineer or viewer cannot run this operation.
2. Check **Asset hierarchy**, **Production log**, **Well logs** and **Saved cases**. Compare the same field and dates before and after migration. The **Activity log** records the upgrade. Reopening the page after success does not reimport data.
3. Remove temporary database permissions and reopen access. Keep the backup until real data and calculations have been verified.

Creation of missing tables can be retried. The asset links, completion marker and upgrade audit entry are committed together. If an error occurs, keep old instances stopped, check database permissions and server logs, and retry with the same release. To roll back, restore the matching pre-upgrade database, files and configuration together. A restore discards later writes, so keep the maintenance window in place until checks pass.

## Asset model and plots

Countries contain regions. Each region has basins, each basin has fields and each field has reservoirs. A well belongs to one field and has one primary reservoir. This release does not apportion production across multiple completions. Existing field names, basin labels and well identifiers remain available. Unknown levels use **Unassigned**. Only the synthetic Cedar Ridge example receives sample region and reservoir assignments. Look up the SQL relationships in [assets.sql](../src/assets.sql) and [logs.sql](../src/logs.sql).

In **Asset hierarchy**, enter or select country, region and basin when creating or editing a field. Add a reservoir there or type its name in the well editor. Use a well's pencil to reassign its primary reservoir. Changing the assignment changes how its entire history is grouped. Use **Production** beside a reservoir to open its filtered log.

In **Production log**, choose the reservoir, well and dates. The plot uses the full filtered period, including all table pages. **Rates** puts gas on the right axis. Qo, Qg and Qw are daily volumes divided by one calendar day. GOR is 1,000 times total gas in Mscf divided by total oil in STB. Water cut is 100 times total water divided by total oil plus water. WHP is the arithmetic mean of reported wellhead pressures. Cumulative oil starts at the beginning of the selected interval. Missing dates and undefined ratios appear as gaps. The date selector accepts up to 20,000 days.

In **Well logs**, select a well, a named log set and a curve. The plot shows up to 5,000 depths per block. The table lists 50 rows per page. Use top and base depth to zoom, switch between feet and metres, and export the selected interval to Excel or CSV. Curve units follow the import mapping. Use a separate named set for a repeat pass. Read [Importing spreadsheets](import.md) before updating a log or report.
