# Deploy Oil Pixels

Choose Compose for a single host or Kubernetes for a cluster. Both use PHP 8.4 with Apache on port 8080, MySQL 8.4 and the same browser installer. The packaged CSV is included in the web image. Only `public/` is served. The application receives a dedicated database account and runs without root privileges.

Run the commands from the unpacked project root. The examples use a POSIX shell, OpenSSL and curl. Save the project in a private location. The generated files contain secrets and belong outside source control, web roots and support bundles.

The **1.6.0** image includes the six current manuals. Its build checks the application version, edition labels and file formats. Use the full release checkout as your build context. The signed PHP update ZIP is for writable installations. Compose and Kubernetes keep the application read-only, so upgrades use a replacement web image. A site already on schema 1.5.0 needs no database migration for 1.6.0.

## Request sizes

The JSON import limit is **16,000,000 bytes per batch**. The signed upgrade file limit is **16,000,000 compressed bytes**, including the manuals in the 1.5.0 → 1.6.0 package. The verifier separately limits individual unpacked files to 6,000,000 bytes and their combined size to 24,000,000 bytes. PHP allows a 16 MiB file and a 20 MiB POST in `deploy/php.ini`. Apache accepts a 20 MiB request. Set the reverse proxy and ingress body limits to **20 MiB (20,971,520 bytes)** on the import and administrative routes to allow for multipart form fields. These infrastructure limits leave the application checks in place. A controller that rejects a request before forwarding it can return HTTP 413. Split large imports into smaller batches and keep signed ZIP files intact.

## Upgrade an existing deployment

The examples below use new resource names for **fresh installations**. Before updating an existing site, back up the database and secrets, record the original service and storage identities, and test restoration. Stop all writers, including incoming telemetry, for the maintenance window.

- **Compose.** Keep the original project name, `.env` and `mysql-data` volume. If the extracted directory name changes, pass `-p <existing-project>` to every Compose command, using the exact project name shown by `docker compose ls`. Confirm the expected volume with `docker volume ls`. The new file accepts older `STRATA_*` credentials, port and HTTPS settings. Older generated files omit the database and user names, so the Compose fallback stays `stratafield`. The current generator explicitly sets `OILPIXELS_DB_NAME=oilpixels` and `OILPIXELS_DB_USER=oilpixels`. When providing a new environment manually, include both values. For a custom existing database, set them to its actual name and user. Preserve the existing passwords. Never regenerate the environment for an upgrade.
- **Kubernetes.** Keep the original namespace, StatefulSet, volume claim, Service, selectors, database ConfigMap, Secret names and keys, and ingress configuration. Build the new web image, change the web image reference in your existing manifests and review the rendered diff before applying. Applying the fresh manifests to an older cluster could create a second database with a different claim. Keep the original database workload in place. Stop the old web replicas before starting a single updated replica in maintenance mode.

### Replace the 1.5.0 web image with 1.6.0

1. Verify that the running application and latest database migration both show **1.5.0**. Retain the previous image. Record field, well and report counts and production totals. For earlier versions, complete the corresponding upgrade below first.
2. With traffic and telemetry paused, replace the web image only. For Compose, run `docker compose up -d --build --no-deps web` from the 1.6.0 release with the original project and environment. For Kubernetes, start one updated replica after the old replicas have stopped. Keep the existing database running.
3. Sign in privately. Check application **1.6.0**, **Administration → Database migrations** at **1.5.0**, the six current manuals and the recorded field totals. Run `sh deploy/check.sh` against the updated site. No schema change is required. If a setup wizard appears, check the existing database volume and credentials before proceeding.
4. To enable the optional module, follow [Install Automated PTA](installation-pta.md) in **Administration**. Activation lives in the shared database. One installation serves all web replicas without changing the read-only image.
5. Restore normal capacity, traffic and telemetry after verification. If recovery is needed, keep writes stopped and restore the matching previous image, configuration and database backup together.

### Upgrade a 1.4.0 database to 1.5.0

1. Retain the previous image and a tested pre-upgrade backup. Record the numbers of wells, reports and zero-gas entries and the oil, gas and water totals. Keep traffic paused until the checks below pass.
2. Start one **1.5.0** web instance. For Compose, use `docker compose up -d --build --no-deps web` with the original project and the existing database running. For Kubernetes, the supplied Deployment uses `Recreate`. With an older manifest, first scale the old web service to zero and wait for all old pods to exit. Apply the new web image with one replica. Keep the database running.
3. Using the maintenance endpoint, sign in as the original installer and choose **Upgrade database**. If setup offers to create an administrator, stop and verify the existing volume and credentials. The MySQL account needs permission to create missing tables, create references and alter `sf_production`. The schema change allows unknown gas volumes. A previously reported zero stays zero. MySQL can commit the column change separately, so a failed upgrade needs investigation before a retry.
4. Confirm **1.5.0** under **Administration → Database migrations** and verify the previous field totals, report counts, zero-gas entries and well assignments. Check **Documentation**, run `sh deploy/check.sh` against the updated site and test a representative import preview. The readiness probe checks initial installation and database access. A successful probe alone cannot confirm this migration.
5. Restore normal permissions, web capacity and traffic. Restart telemetry after confirming the receiving field. If recovery is needed, keep writes stopped and restore the matching database backup, configuration and previous image together.

For earlier deployments, review [Administration](administration.md) for version-specific prerequisites. Adapt all resource names in the backup examples to the running installation.

## Guest access and calculator downloads

The Compose web service reads `SF_GUEST` and `OILPIXELS_MODULE_CATALOG` from the private environment. Set `SF_GUEST=0` to turn off guest access. To list publisher downloads, follow the [catalog format](modules.md#publisher-catalog-for-a-deployment) and provide the JSON array as a single-quoted value in `.env`. Recreate the web service after changing the values. The previous `STRATA_MODULE_CATALOG` variable remains a fallback.

For Kubernetes, configure these optional environment variables on the web Deployment only. Keep credentials out of publisher URLs and package manifests.

## Optional telemetry

The read-only gateway is disabled by default. On Compose set `TELEMETRY_FIELD_ID` and `TELEMETRY_TOKEN` in the private environment, then recreate the web service. In Kubernetes provision the optional secret `oilpixels-telemetry` with those keys in the web namespace and restart the Deployment. Keep tokens out of Git and request logs. Use an authenticated, approved historian gateway on a protected connection. Confirm TLS termination, set `APP_HTTPS=1` only when appropriate and review the [gateway contract](twin.md). No PLC credentials are required by Oil Pixels.

## Docker Compose

Install Docker with Compose v2 and start its engine. On a new installation run

```sh
sh deploy/init-env.sh
docker compose config --quiet
docker compose up --build -d --wait
sh deploy/check.sh --preinstall
sed -n 's/^OILPIXELS_INSTALL_TOKEN=//p' .env
```

Open [the browser installer](http://127.0.0.1:8080/install.php), paste the displayed setup token, and create the administrator account. Use a unique password, separate from the token. Compose supplies the database settings. Clear the synthetic field checkbox to start without sample records. Once installed, open [Oil Pixels](http://127.0.0.1:8080/) and run

```sh
sh deploy/check.sh
```

The scripts check the health endpoints, installer state, home page, documentation page, six release files and HTTP restrictions on configuration, SQL and CSV paths. A 503 readiness result is expected before setup and a 200 afterward. The web port binds only to loopback. If 8080 is in use, add `OILPIXELS_PORT=8090` to `.env` before starting, then use port 8090 in the URL and pass `http://127.0.0.1:8090` as the check script's last argument.

Compose [waits for the database check](https://docs.docker.com/compose/how-tos/startup-order/) before starting Apache. To investigate a failure use `docker compose ps` and `docker compose logs --tail=100 db web`. To stop and start again, use `docker compose stop` followed by `docker compose up -d --wait` in the same directory. Preserve the project name, the `mysql-data` volume and `.env`. The `-v` option to `docker compose down` deletes the volume.

## Kubernetes

You need a configured kubectl context, permission to deploy in a dedicated namespace, a default storage class supporting group-writable persistent volumes and an image registry accessible by the nodes. The supplied resources request one 20 GiB ReadWriteOnce volume. Set `storageClassName` in the claim template in `deploy/kubernetes/mysql.yaml` before deployment if needed. The database process runs as UID and GID 999.

### 1. Build the web image

Replace the example registry with your own and choose a new tag for every release. Build for the architecture of the cluster. For example, on an ARM laptop deploying to x86 nodes, use `docker buildx build --platform linux/amd64 --push -t "$IMAGE" .` in place of the two Docker commands below.

```sh
IMAGE=registry.example.com/engineering/oilpixels:1.6.0
docker build -t "$IMAGE" .
docker push "$IMAGE"
```

In `deploy/kubernetes/kustomization.yaml`, set `newName` to the repository (for example `registry.example.com/engineering/oilpixels`) and `newTag` to the matching tag (for example `"1.6.0"`). If the registry needs authentication, configure an image pull secret in the target namespace and reference it under `spec.template.spec.imagePullSecrets` in the Deployment. For a local cluster with a preloaded `localhost/oilpixels:1.6.0` image, the supplied image settings can be used unchanged.

### 2. Provision a fresh namespace

Confirm the active context before creating resources. Use these commands for a fresh installation only. If your organization manages secrets, supply the same three keys through its secret manager.

```sh
kubectl config current-context
kubectl create namespace oilpixels
sh deploy/init-env.sh kubernetes
kubectl -n oilpixels create secret generic oilpixels-secrets --from-env-file=.env.kubernetes
sed -n 's/^OILPIXELS_INSTALL_TOKEN=//p' .env.kubernetes
kubectl kustomize deploy/kubernetes
kubectl -n oilpixels apply --dry-run=server -k deploy/kubernetes
kubectl -n oilpixels apply -k deploy/kubernetes
kubectl -n oilpixels rollout status statefulset/oilpixels-mysql --timeout=10m
kubectl -n oilpixels get pods,pvc
```

The [Kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/) configuration creates two ConfigMaps, two internal Services, a web Deployment, a MySQL StatefulSet and an ingress NetworkPolicy for MySQL. The policy allows database traffic from the web pods. Enforcement depends on the [cluster network plugin](https://kubernetes.io/docs/concepts/services-networking/network-policies/). The web workload receives only the application password and setup token from the Secret. The MySQL root password stays out of the web container.

### 3. Run the wizard through a private tunnel

A fresh web pod should show `Running` and `0/1` ready. Its [readiness probe](https://kubernetes.io/docs/concepts/workloads/pods/probes/) returns 503 until the schema and administrator exist. Once MySQL is ready, [forward to the Deployment](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/) to reach the pod before the web Service has a ready endpoint. Keep this terminal open.

```sh
kubectl -n oilpixels port-forward deployment/oilpixels 8080:8080
```

Open [the installer](http://127.0.0.1:8080/install.php) and complete setup with the token from `.env.kubernetes`. In a second terminal, verify the installation.

```sh
kubectl -n oilpixels rollout status deployment/oilpixels --timeout=3m
sh deploy/check.sh
```

Stop the tunnel with Ctrl+C when finished. The pod's startup and liveness checks call `/health.php`. The readiness check calls `/health.php?ready=1` and tests database connectivity and installation. A database outage removes the web pod from service while the PHP process stays alive.

If a pod is pending, inspect `kubectl -n oilpixels describe pod POD_NAME` and `kubectl -n oilpixels get events --sort-by=.metadata.creationTimestamp`. Check the volume binding, registry credentials and Secret keys. A healthy database with a web readiness failure after installation warrants checking `kubectl -n oilpixels logs deployment/oilpixels` and `kubectl -n oilpixels logs statefulset/oilpixels-mysql`.

### 4. Enable HTTPS for shared use

Both defaults keep the browser installer private to the operator's tunnel or local machine. For shared access, put Oil Pixels behind an authenticated, HTTPS-only access boundary. Block external access to `/install.php` after bootstrap. The server uses `APP_HTTPS=1` to mark its session cookie secure behind TLS termination.

* **Compose** — Configure the reverse proxy on the host, set `OILPIXELS_HTTPS=1` in `.env`, then run `docker compose up -d --wait`.
* **Kubernetes** — Change `APP_HTTPS=0` to `APP_HTTPS=1` in the Kustomization and reapply it. If using [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/), edit both hostnames and the class in `deploy/ingress.example.yaml`. Provision a matching TLS Secret called `oilpixels-tls` in the same namespace, configure your controller's HTTPS redirect or HTTP denial and apply `kubectl -n oilpixels apply -f deploy/ingress.example.yaml`. Point DNS at the controller. The sample is excluded from the default deployment.

After the switch, sign in over HTTPS. Secure cookies require HTTPS. Establish encryption for internal traffic according to your infrastructure policy. The supplied manifests do not provision a service mesh or database certificate authority.

## Operational limits and recovery

- One MySQL server is provisioned. Schedule encrypted off-host backups, monitor disk consumption and test restoration before trusting field records to the installation. Use a managed database or an operator with tested failover if downtime is unacceptable. Increasing the MySQL replica count creates independent data sets.
- Installed application sessions live in MySQL. For a standard MySQL installation, increase the web Deployment's `replicas` after setup if needed. The optional [OPM Flow worker](opm.md#enable-the-optional-worker) uses a local queue and requires one web replica and a co-located worker. The supplied manifests support deck export without a worker. Benchmark your production history and concurrent calculation load before setting resource limits for real traffic.
- The generated files have mode 0600. Restrict Docker access, Kubernetes RBAC, access to logs and permission to create workloads. Enable [encryption at rest for Secrets](https://kubernetes.io/docs/concepts/security/secrets-good-practices/). Avoid printing the full interpolated Compose configuration in logs.
- [MySQL image initialization](https://hub.docker.com/_/mysql) uses the environment on the first start with a fresh data directory. For password rotation, coordinate the MySQL account change, matching environment or Secret update and workload restart. Preserve working credentials until the new connection has been tested.
- Before an upgrade, capture a backup, review any schema changes and validate a restored staging copy. Pin reviewed image digests in controlled production environments. Rebuild the web image for code or packaged CSV changes. An existing database retains its imported bibliography until an explicit data update.

### Example logical backup

Run one of these alternatives from a private working directory with the project unpacked. Use a fresh file name for every backup. Store the result outside the project and encrypt it. [MySQL's logical dump](https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html) includes account hashes, sessions, production and engineering records. Avoid schema modifications during the dump.

```sh
umask 077
backup="../oilpixels-$(date -u +%Y%m%dT%H%M%SZ).sql"
dump='MYSQL_PWD="$MYSQL_PASSWORD" mysqldump --user="$MYSQL_USER" --single-transaction --no-tablespaces --set-gtid-purged=OFF "$MYSQL_DATABASE"'

# Compose
docker compose exec -T db sh -ec "$dump" > "$backup"

# Kubernetes alternative
# kubectl -n oilpixels exec oilpixels-mysql-0 -- sh -ec "$dump" > "$backup"
```

Check the command's exit status. To [test recovery](https://dev.mysql.com/doc/refman/8.4/en/reloading-sql-format-dumps.html) use a separate, empty Compose project with new secrets and a new volume. In that fresh directory, set `backup` to the full path of the trusted dump. Restoring onto an existing database can overwrite tables. This example starts only MySQL until the import and session cleanup succeed.

```sh
set -e
sh deploy/init-env.sh
docker compose -p oilpixels-restore up -d --wait db
docker compose -p oilpixels-restore exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql --user="$MYSQL_USER" "$MYSQL_DATABASE"' < "$backup"
docker compose -p oilpixels-restore exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql --user="$MYSQL_USER" "$MYSQL_DATABASE" -e "DELETE FROM sf_sessions"'
OILPIXELS_PORT=8090 docker compose -p oilpixels-restore up --build -d --wait
sh deploy/check.sh http://127.0.0.1:8090
```

Sign in using the original installer account from the backup. If the backup predates schema 1.5.0, complete the database upgrade privately. Verify field, well and production counts and reconcile totals against a known report before returning a restored system to service.
