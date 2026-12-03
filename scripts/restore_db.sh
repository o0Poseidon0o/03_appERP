#!/usr/bin/env bash
# =============================================================================
# KHOI PHUC DATABASE POSTGRESQL TU FILE BACKUP (.sql)
# Cach dung: sudo bash scripts/restore_db.sh backups/erp_backup_YYYYMMDD_HHMMSS.sql
# =============================================================================

set -e

ORIG_PWD="$(pwd)"
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

BACKUP_FILE="$1"
if [ -n "$BACKUP_FILE" ] && [ ! -f "$BACKUP_FILE" ] && [ -f "${ORIG_PWD}/${BACKUP_FILE}" ]; then
    BACKUP_FILE="${ORIG_PWD}/${BACKUP_FILE}"
fi

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
    echo "[LOI] Vui long chi dinh file .sql can khoi phuc!"
    echo "Cach dung: sudo bash scripts/restore_db.sh backups/<ten_file>.sql"
    echo ""
    echo "Cac file backup hien co trong backups/:"
    ls -lh backups/*.sql 2>/dev/null || echo "  (Chua co file backup nao)"
    exit 1
fi

if [ ! -f ".env" ]; then
    echo "[LOI] Khong tim thay file .env!"
    exit 1
fi

load_env_file() {
    local env_file="$1"
    while IFS= read -r line || [ -n "$line" ]; do
        line="${line%$'\r'}"
        case "$line" in
            ""|\#*) continue ;;
        esac
        if [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]]; then
            local key="${line%%=*}"
            local val="${line#*=}"
            if [[ "$val" =~ ^\".*\"$ ]]; then
                val="${val:1:${#val}-2}"
            elif [[ "$val" =~ ^\'.*\'$ ]]; then
                val="${val:1:${#val}-2}"
            fi
            export "${key}=${val}"
        fi
    done < "$env_file"
}

load_env_file ".env"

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
