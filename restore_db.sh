#!/usr/bin/env bash
# =============================================================================
# KHOI PHUC DATABASE POSTGRESQL TU FILE BACKUP (.sql)
# Cach dung: sudo bash restore_db.sh backups/erp_backup_YYYYMMDD_HHMMSS.sql
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

BACKUP_FILE="$1"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
    echo "[LOI] Vui long chi dinh file .sql can khoi phuc!"
    echo "Cach dung: sudo bash restore_db.sh backups/<ten_file>.sql"
    echo ""
    echo "Cac file backup hien co trong backups/:"
    ls -lh backups/*.sql 2>/dev/null || echo "  (Chua co file backup nao)"
    exit 1
fi

if [ ! -f ".env" ]; then
    echo "[LOI] Khong tim thay file .env!"
    exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

echo "[CANH BAO] Du lieu hien tai se bi ghi de boi file: ${BACKUP_FILE}"
read -r -p "Nhap 'YES' de xac nhan khoi phuc: " CONFIRM
if [ "$CONFIRM" != "YES" ]; then
    echo "Da huy thao tac."
    exit 0
fi

echo ">>> Dang khoi phuc Database (${DB_MODE:-docker})..."

if [ "${DB_MODE:-docker}" = "docker" ]; then
    docker exec -i erp_db psql -U "${POSTGRES_USER:-erp_admin}" -d "${POSTGRES_DB:-erp_itam}" < "$BACKUP_FILE"
else
    if command -v psql >/dev/null 2>&1; then
        psql "${DATABASE_URL}" < "$BACKUP_FILE"
    else
        docker run --rm -i postgres:15-alpine psql "${DATABASE_URL}" < "$BACKUP_FILE"
    fi
fi

echo "[OK] Khoi phuc du lieu thanh cong! Dang khoi dong lai backend..."
docker restart erp_backend >/dev/null 2>&1 || true
echo "[OK] Hoan tat!"
