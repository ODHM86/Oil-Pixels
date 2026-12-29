#!/bin/sh
# Usage from the root of an Oil Pixels release: sh deploy/init-env.sh [kubernetes]
set -eu
umask 077
cd "$(dirname "$0")/.."

case "${1:-compose}" in
  compose) env_file=.env ;;
  kubernetes) env_file=.env.kubernetes ;;
  *) echo 'Usage: sh deploy/init-env.sh [compose|kubernetes]' >&2; exit 2 ;;
esac

if [ -e "$env_file" ] || [ -L "$env_file" ]; then
    printf '%s already exists. Existing secrets have been preserved.\n' "$env_file" >&2
    exit 1
fi
command -v openssl >/dev/null || { echo 'OpenSSL is required.' >&2; exit 1; }
db_password=$(openssl rand -hex 32)
root_password=$(openssl rand -hex 32)
install_token=$(openssl rand -hex 32)
set -C
{
    if [ "$env_file" = .env ]; then
        # Explicit settings distinguish a new database from pre-1.4 Compose volumes.
        printf 'OILPIXELS_DB_NAME=oilpixels\nOILPIXELS_DB_USER=oilpixels\n'
    fi
    printf 'OILPIXELS_DB_PASSWORD=%s\n' "$db_password"
    printf 'OILPIXELS_ROOT_PASSWORD=%s\n' "$root_password"
    printf 'OILPIXELS_INSTALL_TOKEN=%s\n' "$install_token"
} > "$env_file"
printf 'Created %s. Keep it private. To display only the setup token, run\n' "$env_file"
printf "  sed -n 's/^OILPIXELS_INSTALL_TOKEN=//p' %s\n" "$env_file"
