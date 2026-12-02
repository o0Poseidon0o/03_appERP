#!/usr/bin/env bash
# =============================================================================
# SAO LƯU DATABASE POSTGRESQL (1-CLICK BACKUP)
# Tự động nhận diện DB chạy trong Docker hay Postgres cài ngoài theo file .env
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [ ! -f ".env" ]; then
    echo "[LỖI] Không tìm thấy file .env! Hãy chạy setup.sh trước."
    exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

mkdir -p backups
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="backups/erp_backup_${TIMESTAMP}.sql"

echo ">>> Đang sao lưu Database (${DB_MODE:-docker}) ra file: ${OUT_FILE}..."

if [ "${DB_MODE:-docker}" = "docker" ]; then
    docker exec erp_db pg_dump -U "${POSTGRES_USER:-erp_admin}" -d "${POSTGRES_DB:-erp_itam}" --clean --if-exists > "$OUT_FILE"
else
    if command -v pg_dump >/dev/null 2>&1; then
        pg_dump "${DATABASE_URL}" --clean --if-exists > "$OUT_FILE"
    else
        docker run --rm postgres:15-alpine pg_dump "${DATABASE_URL}" --clean --if-exists > "$OUT_FILE"
    fi
fi

SIZE="$(du -h "$OUT_FILE" | awk '{print $1}')"
echo "✅ Sao lưu thành công! File: ${OUT_FILE} (${SIZE})"
