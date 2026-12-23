#!/bin/sh
# Usage from the root of a StrataField release: sh deploy/init-env.sh [kubernetes]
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
    printf 'STRATA_DB_PASSWORD=%s\n' "$db_password"
    printf 'STRATA_ROOT_PASSWORD=%s\n' "$root_password"
    printf 'STRATA_INSTALL_TOKEN=%s\n' "$install_token"
} > "$env_file"
printf 'Created %s. Keep it private. To display only the setup token, run\n' "$env_file"
printf "  sed -n 's/^STRATA_INSTALL_TOKEN=//p' %s\n" "$env_file"
