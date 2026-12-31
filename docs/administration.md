# Administration and upgrade packages

## Who can administer this installation

When the wizard creates the first account, Oil Pixels stores its ID separately from the account role. Only that enabled installer account, with the admin role, can use **Administration**, **Team access**, **Activity log**, the package screen and the database upgrade endpoint. The checks run on the server. A legacy second admin retains ordinary engineering access. The installer can create viewers and engineers.

For upgrades from 1.1.0 the application identifies the creator from the original **Installation** audit entry. Before scheduling an update, verify that the event exists and that the creator can sign in. Without that evidence the updater denies access. Restore access through your established database and identity recovery process. Do not substitute the lowest-numbered account or grant another user the admin role to bypass recovery.

## Recover a connection

**Installation already complete** means the wizard found an existing Oil Pixels user in the selected database. The old wizard stops before creating any accounts or tables. Open the normal site address without `install.php` and sign in. If you can sign in, skip recovery.

1. If the wizard opens again, back up the database and site files. Check that you are opening the correct site and database. On a PHP host, restore the original `config/local.php` alongside `public/` in the private `config/` directory. Open the normal site address again. For Compose and Kubernetes, restore the original database environment settings and secrets.
2. If you have lost the connection file on a PHP host, use the 1.2.1 or later wizard. For a site with **1.2.0 application files** that cannot reach Administration, extract `StrataField-1.2.0-reconnect.zip` in the application root containing `public/` and `src/` during maintenance. This three-file repair adds only the recovery wizard. It leaves the version at 1.2.0. It is for 1.2.0 files only. For earlier files, restore the configuration from backup or deploy the complete 1.4.0 release to a separate directory in maintenance mode.
3. Serve only `public/` over HTTPS. Temporarily allow PHP to write to the private `config/` directory. Open `install.php`, read the new token privately from `config/install.key` (or use the configured `INSTALL_TOKEN`), enter the **existing** MySQL or MariaDB connection, or choose **Portable · SQLite** with the original database file in place. Oil Pixels 1.4.0 recognizes both `config/oilpixels.sqlite` and the previous `config/stratafield.sqlite`. Version 1.3.0 uses the previous filename. Then select **Test connection & continue**. If the wizard offers to create a new administrator, stop and check the database settings.
4. Confirm the database name and host or the local SQLite file. Under **Reconnect your workspace** enter the original installer account's email and current password. Choose **Reconnect workspace**. The installer must still be enabled and have the admin role. After five failed checks, wait 15 minutes. The wizard saves only the database connection, removes the local setup key and returns you to sign-in. It does not reset passwords, grant roles, import data or apply migrations.
5. For a database server, revoke temporary write access to `config/`. Keep the connection file private. For SQLite, PHP needs continuing write access to the private directory and database. Sign in. If the schema predates the installed version’s required migration, follow **Upgrade database** only after backing up and stopping other writers. Verify fields, wells and production totals. Deny public access to `install.php` once the connection works.

If a local connection file already points to an empty database, correct its settings from backup. The wizard refuses to replace an existing file. Never delete `sf_users` or drop tables to rerun setup.

## Upgrade Oil Pixels 1.5.0 to 1.6.0

The signed update starts at **application 1.5.0** and keeps **schema 1.5.0**. If the site still runs 1.4.0, complete the [previous upgrade](#upgrade-oil-pixels-140-to-150) first, including its database step. For Compose and Kubernetes use a [replacement web image](deployment.md#upgrade-an-existing-deployment).

1. Verify both the application version and the latest entry under **Administration → Database migrations**. Record field, well and report counts and production totals. Back up the database, private configuration and files and test restoration. Stop all writers, including telemetry, and keep one instance in maintenance mode.
2. On a writable PHP host, verify sodium and ZIP support. Allow at least 16M for `upload_max_filesize` and 20M for `post_max_size`, check proxy limits and allow temporary write access to application files. Preserve the database, configuration and installer identity.
3. As the original installer, select the unopened `Oil-Pixels-1.6.0-upgrade.zip` in **Administration → Package upgrade**. Choose **Verify package**. Check that the signature is valid and the displayed change is **1.5.0 → 1.6.0**. Confirm the backup, enter the installer password and choose **Install version 1.6.0**. The signed update includes all six current manuals. Use the full release for external workers and deployment tools.
4. Refresh cached PHP workers and reopen the workspace. Verify application **1.6.0**, schema **1.5.0**, the previous counts and totals, **Documentation** and **Engineering → Pressure transients**. No database upgrade is required on this path. If a migration prompt appears, check the selected database and previous migration history before proceeding.
5. Remove temporary write permissions and restore traffic and telemetry after verification. To roll back, stop writes and restore the matching application, configuration and database backups together.

### Optional Automated PTA installation

The application update leaves Automated PTA off by default. In **Administration → Automated PTA**, the original installer can choose **Review bundled package**, verify the 38 models and checksum, then select **Install module → Open module**. The [installation guide](installation-pta.md) also covers file review, team permissions and removal. Removing the module suspends access to saved studies and preserves the studies themselves.

## Upgrade Oil Pixels 1.4.0 to 1.5.0

1. Confirm the source is 1.4.0 and record field, well and report counts and production totals. Back up and test restoration of the database, private configuration and files. Stop writes and telemetry ingestion. Use one instance in maintenance mode. An older installation must complete its documented upgrade to 1.4.0 first.
2. Check available space, PHP sodium and ZIP support, upload limits and temporary write access to the application files. Set `upload_max_filesize` to at least 16M and `post_max_size` to at least 20M. Check proxy limits. For a database server, arrange temporary ALTER privileges for the gas column. For SQLite, keep the private database directory writable and allow space for a transactional table copy.
3. Sign in as the original installer. In **Administration → Package upgrade**, select the unopened `Oil-Pixels-1.5.0-upgrade.zip`, choose **Verify package** and check the source and target. Confirm your backup and enter the installer password. Install. This signed package includes all six manuals. The documentation ZIP is an optional separate copy. External workers and deployment tools are in the full release.
4. Refresh PHP workers if your host caches old code. Continue to **Upgrade database**. The installer-only migration makes daily gas nullable and records schema 1.5.0. MySQL DDL may commit separately. The upgrade checks the column on retry. It leaves measured zeros intact. Do not run a fresh installation over this database.
5. Check both version numbers, report totals, login, **Documentation** and one imported report without gas. Restore file and database permissions before resuming traffic. In case of failure restore the matching database, configuration and application backup together.

## Historical instructions for reaching 1.4.0

### Install the manuals with a signed upgrade

The original 1.1.0 bridge and 1.2.0 updater only accept executable code and web assets. The common 1.4.0 runtime package therefore excludes the manuals for every supported source, including 1.2.1 and 1.3.0. Download and verify both the signed runtime ZIP and `Oil-Pixels-1.4.0-documentation.zip`. Extract only the documentation ZIP at the root containing `public/` and `src/`. It places the six files under `public/documentation/1.4.0/`. Give the web process read access and keep the directory read-only. Upload the unopened runtime ZIP through the administrator page. Open **Documentation** at sign-in and check the version and links after the update. A full installation already contains the manuals.

## Existing PHP host running 1.2.0, 1.2.1 or 1.3.0

Back up your database, files and configuration. Pause other writers and use one instance. Sign in as the original installer, open **Administration → Package upgrade**, upload `Oil-Pixels-1.4.0-upgrade.zip` unopened and choose **Verify package**. Confirm the versions, grant temporary write access to the application files if required, confirm the backup and enter the installer password. Install the update and follow the link back to the workspace. The updater may label this link **Continue to database upgrade**. When upgrading a database older than 1.3.0, grant the database account `CREATE` and `REFERENCES` for the migration and have the original installer choose **Upgrade database**. The 1.3.0 schema already contains the module store. Confirm application version 1.4.0 and **Database migrations** entry 1.3.0, verify the installer and production totals, restore permissions and resume traffic.

The signed ZIP only replaces runtime files in `src/` and `public/`. To use the [OSDU exporter](osdu.md), take the matching `tools/` files from the full archive and keep them outside the public directory. Run them from the application root. Consumers of guest mode need PDO SQLite enabled. Disable guest mode using `SF_GUEST=0` if desired.

## Existing PHP host running 1.1.0

1. Test the upgrade on a restored staging copy. Back up all files, private configuration, environment secrets and MySQL. Stop writes and take the site out of service for other users, including telemetry ingestion. Use one web instance. Keep the original database and the entire `config/` directory. Verify the files against the checksums on your private release page.
2. Enable PHP 8.2–8.4 with PDO MySQL, mbstring, zip and sodium. Use HTTPS. Allow at least its size through the web server, PHP upload and POST limits. The package verifier accepts a compressed file up to 16,000,000 bytes. The database user needs `CREATE` and `REFERENCES` for the migration in addition to normal read and write access.
3. **One time for 1.1.0 only** — this version predates package uploads. Extract `StrataField-1.1.0-admin-bridge.zip` into the existing application root containing `public/` and `src/`. It supplies only `public/upgrade.php`, `public/assets/upgrade.js` and `src/Updates.php`. Ensure PHP can read them. Do not extract the signed package. Use the full installer for a fresh database.
4. Sign in at the existing site as the original installer, then open `upgrade.php` beside `index.php`. Select `Oil-Pixels-1.4.0-upgrade.zip`. Choose **Verify package**. Check the displayed source, target and file count. The full installation archive and the GitHub-generated source ZIP are not upgrade packages.
5. On a conventional PHP host, grant temporary write access only to the required application directories under `src/` and `public/` during maintenance. Avoid world-writable permissions. Verify again if needed. Confirm the backup, reenter the installer password and choose **Install version 1.4.0**. The site configuration, field data and citation catalog remain separate. The ZIP supplies runtime files only. The full release also includes documentation, deployment files and tests.
6. Choose **Continue to database upgrade** and **Upgrade database**. Sign in again if prompted. Verify fields, wells, reports, cases, the installer ID and the 1.3.0 schema entry under **Administration → Database migrations**. Check the gateway configuration before enabling its service. Remove temporary write and creation permissions and resume traffic.
7. For a later compatible signed upgrade use **Administration → Package upgrade** directly. The shield in the header also opens Administration.

If an existing site is below 1.1.0, first follow the [earlier upgrade procedure](upgrade.md) using its corresponding release archive. If a trusted site uses read-only application files, deploy a new release from the full archive in maintenance mode, preserving configuration, then complete the installer-only database step.

## Containers and Kubernetes

The bundled containers deliberately use a read-only application filesystem. Replace the web image via [Deployment](deployment.md) and run the database step privately as the original installer if the current schema predates 1.5.0. The package screen can verify signatures on an installation with PHP zip and sodium. It cannot publish a container image, modify read-only layers or distribute files across pods. Keep the database, volumes, configuration and secrets. During migration keep the ingress in maintenance mode and run a single instance of the new release, with all old writers stopped. The readiness endpoint checks initial installation. It does not authorize reopening traffic before the new migration finishes.

## Trust and recovery

The upgrade manifest retains the legacy product identifier for earlier signature verifiers. The root of trust and private signing key location are unchanged. The verifier uses [PHP sodium detached signature verification](https://www.php.net/manual/en/function.sodium-crypto-sign-verify-detached.php). Its trusted Ed25519 public key is shipped in `src/Updates.php`. Before each application it verifies the signed manifest, expected source version, strictly newer target, allowed runtime paths, file count, size limits and SHA-256 of every payload. No installation script is accepted from the ZIP. Normal PHP code from the signed release runs on subsequent requests. The account and CSRF checks are repeated on upload.

Each replacement is written to a temporary file and renamed. The updater attempts to undo completed file writes if an ordinary write fails. This is not an atomic filesystem and database operation. Power loss, process termination, concurrent traffic or insufficient resources can leave a partial update. Keep the maintenance window in place. For recovery restore the matching old application files, configuration and database together. Database changes made after that backup will be lost.

## Creating future release packages

Only the release maintainer needs the private key. Store it outside the web root and repository with owner-only permissions and a secure offline backup. Never upload it to the PHP server. Keep the trusted public key in place across updates. If the key is lost, distribution of a new trust anchor requires an independently authenticated deployment.

Use a clean checkout with reviewed, tracked `src/` and `public/` files. Update the application version, any necessary schema migration and test coverage for the supported starting version before signing. For 1.6.0 built from the reviewed checkout, run

~~~sh
php tools/documentation.php ../Oil-Pixels-1.6.0-documentation.zip
php tools/package.php 1.5.0 "$HOME/.config/stratafield/releases.ed25519" ../Oil-Pixels-1.6.0-upgrade.zip
php tests/release.php ../Oil-Pixels-1.6.0-upgrade.zip
~~~

The builder requires Git, sodium and zip. The tests compare all archived files with this checkout and reject modified contents and incompatible versions.
