#!/usr/bin/env bash
# =============================================================================
# KHÔI PHỤC DATABASE POSTGRESQL TỪ FILE BACKUP (.sql)
# Cách dùng: sudo bash restore_db.sh backups/erp_backup_YYYYMMDD_HHMMSS.sql
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

BACKUP_FILE="$1"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
    echo "[LỖI] Vui lòng chỉ định file .sql cần khôi phục!"
    echo "Cách dùng: sudo bash restore_db.sh backups/<ten_file>.sql"
    echo ""
    echo "Các file backup hiện có trong thư mục backups/:"
    ls -lh backups/*.sql 2>/dev/null || echo "  (Chưa có file backup nào)"
    exit 1
fi

if [ ! -f ".env" ]; then
    echo "[LỖI] Không tìm thấy file .env!"
    exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

echo "⚠️  CẢNH BÁO: Dữ liệu hiện tại sẽ bị ghi đè bởi file: ${BACKUP_FILE}"
read -r -p "Nhập 'YES' để xác nhận khôi phục: " CONFIRM
if [ "$CONFIRM" != "YES" ]; then
    echo "Đã hủy thao tác."
    exit 0
fi

echo ">>> Đang khôi phục Database (${DB_MODE:-docker})..."

if [ "${DB_MODE:-docker}" = "docker" ]; then
    docker exec -i erp_db psql -U "${POSTGRES_USER:-erp_admin}" -d "${POSTGRES_DB:-erp_itam}" < "$BACKUP_FILE"
else
    if command -v psql >/dev/null 2>&1; then
        psql "${DATABASE_URL}" < "$BACKUP_FILE"
    else
        docker run --rm -i postgres:15-alpine psql "${DATABASE_URL}" < "$BACKUP_FILE"
    fi
fi

echo "✅ Khôi phục dữ liệu thành công! Đang khởi động lại backend..."
docker restart erp_backend >/dev/null 2>&1 || true
echo "✅ Hoàn tất!"
