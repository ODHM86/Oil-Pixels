# Administration and upgrade packages

## Who can administer this installation

When the wizard creates the first account, StrataField stores its ID separately from the account role. Only that enabled installer account, with the admin role, can use **Administration**, **Team access**, **Activity log**, the package screen and the database upgrade endpoint. The checks run on the server. A legacy second admin retains ordinary engineering access. The installer can create viewers and engineers.

For upgrades from 1.1.0 the application identifies the creator from the original **Installation** audit entry. Before scheduling an update, verify that the event exists and that the creator can sign in. Without that evidence the updater denies access. Restore access through your established database and identity recovery process. Do not substitute the lowest-numbered account or grant another user the admin role to bypass recovery.

## Existing PHP host running 1.1.0

1. Test the upgrade on a restored staging copy. Back up all files, private configuration, environment secrets and MySQL. Stop writes and take the site out of service for other users, including telemetry ingestion. Use one web instance. Keep the original database and the entire `config/` directory. Verify the files against the checksums on your private release page.
2. Enable PHP 8.2–8.4 with PDO MySQL, mbstring, zip and sodium. Use HTTPS. The signed package is under 1 MB. Allow at least its size through the web server, PHP upload and POST limits. The package verifier accepts a compressed file up to 16,000,000 bytes. The database user needs `CREATE` and `REFERENCES` for the migration in addition to normal read and write access.
3. **One time for 1.1.0 only** — this version predates package uploads. Extract `StrataField-1.1.0-admin-bridge.zip` into the existing application root containing `public/` and `src/`. It supplies only `public/upgrade.php`, `public/assets/upgrade.js` and `src/Updates.php`. Ensure PHP can read them. Do not extract the signed package. Use the full installer for a fresh database.
4. Sign in at the existing site as the original installer, then open `upgrade.php` beside `index.php`. Select `StrataField-1.2.0-upgrade.zip`. Choose **Verify package**. Check the displayed source, target and file count. A standard release includes 49 runtime files. The full installation archive and the GitHub-generated source ZIP are not upgrade packages.
5. On a conventional PHP host, grant temporary write access only to the required application directories under `src/` and `public/` during maintenance. Avoid world-writable permissions. Verify again if needed. Confirm the backup, reenter the installer password and choose **Install version 1.2.0**. The site configuration, field data and citation catalog remain separate. The ZIP supplies runtime files only. The full release also includes documentation, deployment files and tests.
6. Choose **Continue to database upgrade** and **Upgrade database**. Sign in again if prompted. Verify fields, wells, reports, cases, the installer ID and the 1.2.0 entry under **Administration → Database migrations**. Check the gateway configuration before enabling its service. Remove temporary write and creation permissions and resume traffic.
7. For a later compatible signed upgrade use **Administration → Package upgrade** directly. The shield in the header also opens Administration.

If an existing site is below 1.1.0, first follow the [earlier upgrade procedure](upgrade.md) using its corresponding release archive. If a trusted site uses read-only application files, deploy a new release from the full archive in maintenance mode, preserving configuration, then complete the installer-only database step.

## Containers and Kubernetes

The bundled containers deliberately use a read-only application filesystem. Replace the web image via [Deployment](deployment.md) and run the database step privately as the original installer. The package screen can verify signatures on an installation with PHP zip and sodium. It cannot publish a container image, modify read-only layers or distribute files across pods. Keep the database, volumes, configuration and secrets. During migration keep the ingress in maintenance mode and run a single instance of the new release, with all old writers stopped. The readiness endpoint checks initial installation. It does not authorize reopening traffic before the new migration finishes.

## Trust and recovery

The verifier uses [PHP sodium detached signature verification](https://www.php.net/manual/en/function.sodium-crypto-sign-verify-detached.php). Its trusted Ed25519 public key is shipped in `src/Updates.php`. Before each application it verifies the signed manifest, expected source version, strictly newer target, allowed runtime paths, file count, size limits and SHA-256 of every payload. No installation script is accepted from the ZIP. Normal PHP code from the signed release runs on subsequent requests. The account and CSRF checks are repeated on upload.

Each replacement is written to a temporary file and renamed. The updater attempts to undo completed file writes if an ordinary write fails. This is not an atomic filesystem and database operation. Power loss, process termination, concurrent traffic or insufficient resources can leave a partial update. Keep the maintenance window in place. For recovery restore the matching old application files, configuration and database together. Database changes made after that backup will be lost.

## Creating future release packages

Only the release maintainer needs the private key. Store it outside the web root and repository with owner-only permissions and a secure offline backup. Never upload it to the PHP server. Keep the trusted public key in place across updates. If the key is lost, distribution of a new trust anchor requires an independently authenticated deployment.

Use a clean checkout with reviewed, tracked `src/` and `public/` files. Update the version, schema migration and test coverage for the supported starting version before signing. For 1.2.0 built from the reviewed checkout, the commands are

~~~sh
php tools/package.php 1.1.0 "$HOME/.config/stratafield/releases.ed25519" ../StrataField-1.2.0-upgrade.zip
php tests/release.php ../StrataField-1.2.0-upgrade.zip
~~~

The builder requires Git, sodium and zip. The tests compare all archived files with this checkout and reject modified contents and incompatible versions.
