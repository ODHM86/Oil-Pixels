#!/bin/sh
# Read-only checks. Pass --preinstall before the URL for a fresh installation.
set -eu
state=installed
if [ "${1:-}" = --preinstall ]; then
    state=setup
    shift
fi
base=${1:-http://127.0.0.1:8080}
base=${base%/}
check_status() {
    path=$1
    shift
    status=$(curl --silent --show-error --path-as-is --max-time 15 \
        --output /dev/null --write-out '%{http_code}' "$base$path")
    for code do
        if [ "$status" = "$code" ]; then
            printf '%s  %s\n' "$status" "$path"
            return
        fi
    done
    printf 'Unexpected HTTP %s at %s (expected %s)\n' "$status" "$path" "$*" >&2
    exit 1
}

check_status /health.php 200
check_status /documentation.php 200
for manual in Product-Overview.pdf Product-Overview.pptx Workflow-Tutorials.pdf Workflow-Tutorials.pptx Engineering-Reference.pdf Engineering-Reference.docx; do
    check_status "/documentation/1.7.0/$manual" 200
done
if [ "$state" = setup ]; then
    check_status '/health.php?ready=1' 503
    check_status /install.php 200
    check_status / 302 303
else
    check_status '/health.php?ready=1' 200
    check_status /install.php 302 303 403 404
    check_status / 200
fi
check_status /.env 403 404
check_status /config/local.php 403 404
check_status /config/install.key 403 404
check_status /src/schema.sql 403 404
check_status /data/papers.csv 403 404
echo 'HTTP smoke checks passed.'
