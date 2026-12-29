#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/propertysphere_${TIMESTAMP}.dump"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
pg_dump --format=custom --no-owner --no-privileges --file="${OUT_FILE}" "${DATABASE_URL}"
echo "Backup created: ${OUT_FILE}"
