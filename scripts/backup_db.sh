#!/usr/bin/env bash
# =============================================================================
# SAO LUU DATABASE POSTGRESQL (1-CLICK BACKUP)
# Cach dung: sudo bash scripts/backup_db.sh
# =============================================================================

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if [ ! -f ".env" ]; then
    echo "[LOI] Khong tim thay file .env! Hay chay sudo bash setup.sh truoc."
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

mkdir -p backups
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="backups/erp_backup_${TIMESTAMP}.sql"

echo ">>> Dang sao luu Database (${DB_MODE:-docker}) ra file: ${OUT_FILE}..."

parse_pg_env_from_url() {
    local raw="$1"
    local body="${raw#*://}"
    local no_query="${body%%\?*}"
    local auth_host="${no_query%%/*}"
    export PGDATABASE="${no_query#*/}"
    local host_port="${auth_host##*@}"
    local user_pass=""
    if [ "$host_port" != "$auth_host" ]; then
        user_pass="${auth_host%@*}"
    fi
    if [[ "$host_port" == *:* ]]; then
        export PGHOST="${host_port%:*}"
        export PGPORT="${host_port##*:}"
    else
        export PGHOST="$host_port"
        export PGPORT="5432"
    fi
    if [ -n "$user_pass" ]; then
        export PGUSER="${user_pass%%:*}"
        if [[ "$user_pass" == *:* ]]; then
            export PGPASSWORD="${user_pass#*:}"
        fi
    fi
}

if [ "${DB_MODE:-docker}" = "docker" ]; then
    docker exec erp_db pg_dump -U "${POSTGRES_USER:-erp_admin}" -d "${POSTGRES_DB:-erp_itam}" --no-owner --no-privileges --clean --if-exists > "$OUT_FILE"
else
    parse_pg_env_from_url "${DATABASE_URL:-}"
    if command -v pg_dump >/dev/null 2>&1; then
        pg_dump --no-owner --no-privileges --clean --if-exists > "$OUT_FILE"
    else
        docker run --rm -e PGHOST -e PGPORT -e PGDATABASE -e PGUSER -e PGPASSWORD postgres:15-alpine pg_dump --no-owner --no-privileges --clean --if-exists > "$OUT_FILE"
    fi
fi

SIZE="$(du -h "$OUT_FILE" | awk '{print $1}')"
echo "[OK] Sao luu thanh cong! File: ${OUT_FILE} (${SIZE})"
