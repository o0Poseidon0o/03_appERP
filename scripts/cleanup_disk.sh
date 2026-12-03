#!/usr/bin/env bash
# =============================================================================
# SCRIPT DON DEP RAC DOCKER & HE DIEU HANH UBUNTU AN TOAN 100%
# (KHONG bao gio xoa Docker Volumes, Database PostgreSQL, uploads/ hay backups/)
#
# Cach dung:
#   sudo bash scripts/cleanup_disk.sh                # Don ngay + tu dong cai lich Chu nhat 03:00
#   sudo bash scripts/cleanup_disk.sh --install-cron # Chi cai/cap nhat lich Chu nhat 03:00
#   sudo bash scripts/cleanup_disk.sh --remove-cron  # Go bo lich tu dong don rac
#   sudo bash scripts/cleanup_disk.sh --quiet        # Che do chay ngam cho Cron
# =============================================================================

set -e

if [ "$EUID" -ne 0 ]; then
    echo "[LOI] Vui long chay bang quyen quan tri (sudo): sudo bash scripts/cleanup_disk.sh"
    exit 1
fi

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRIPT_PATH="${PROJECT_ROOT}/scripts/cleanup_disk.sh"
CRON_FILE="/etc/cron.d/erp-disk-cleanup"
LOG_FILE="/var/log/erp_disk_cleanup.log"
MODE="${1:-run}"

install_sunday_cron() {
    if [ ! -d "/etc/cron.d" ]; then
        echo "[CANH BAO] Khong tim thay /etc/cron.d (may chua cai cron)."
        return 0
    fi

    chmod +x "$SCRIPT_PATH" 2>/dev/null || true

    cat > "$CRON_FILE" <<EOF
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin

# Tu dong don dep rac Docker (image cu, build cache) & log Ubuntu moi Chu nhat luc 03:00 sang
# AN TOAN TUYET DOI: Khong cham vao Volume Database, uploads/ hay backups/
0 3 * * 0 root /bin/bash "${SCRIPT_PATH}" --quiet >> "${LOG_FILE}" 2>&1
EOF
    chmod 644 "$CRON_FILE"
    chown root:root "$CRON_FILE" 2>/dev/null || true

    if [ "$MODE" != "--quiet" ]; then
        echo "[OK] Da cai dat lich tu dong don rac moi Chu nhat luc 03:00 sang -> ${CRON_FILE}"
        echo "     (Xem nhat ky don rac: tail -n 50 ${LOG_FILE})"
    fi
}

remove_sunday_cron() {
    if [ -f "$CRON_FILE" ]; then
        rm -f "$CRON_FILE"
        echo "[OK] Da go bo lich tu dong don rac (${CRON_FILE})."
    else
        echo "[INFO] Hien chua co lich tu dong don rac nao duoc cai."
    fi
}

if [ "$MODE" = "--install-cron" ]; then
    install_sunday_cron
    exit 0
fi

if [ "$MODE" = "--remove-cron" ]; then
    remove_sunday_cron
    exit 0
fi

# Gioi han kich thuoc file log don rac tranh phinh to theo nam thang
if [ -f "$LOG_FILE" ]; then
    LOG_SIZE_KB="$(du -k "$LOG_FILE" 2>/dev/null | awk '{print $1}')"
    if [ "${LOG_SIZE_KB:-0}" -gt 2048 ]; then
        tail -n 200 "$LOG_FILE" > "${LOG_FILE}.tmp" && mv "${LOG_FILE}.tmp" "$LOG_FILE"
    fi
fi

get_avail_kb() {
    df -Pk / | awk 'NR==2 {print $4}'
}

BEFORE_KB="$(get_avail_kb)"
NOW_STR="$(date '+%Y-%m-%d %H:%M:%S')"

if [ "$MODE" != "--quiet" ]; then
    echo "================================================================="
    echo "   DON DEP RAC DOCKER & UBUNTU AN TOAN (KHONG CHAM DATABASE)     "
    echo "================================================================="
    echo ""
    echo ">>> [Truoc khi don] Dung luong o dia:"
    df -h /
    echo ""
    if command -v docker >/dev/null 2>&1; then
        docker system df || true
    fi
    echo ""
    echo ">>> [1/3] Dang don container da tat, image cu khong dung & build cache..."
else
    echo "=== [${NOW_STR}] Bat dau tu dong don rac Chu nhat ==="
fi

# 1. Don dep Docker AN TOAN (TUYET DOI KHONG dung --volumes / volume prune)
if command -v docker >/dev/null 2>&1; then
    docker container prune -f >/dev/null 2>&1 || true
    docker image prune -a -f >/dev/null 2>&1 || true
    docker builder prune -a -f >/dev/null 2>&1 || true
fi

# 2. Don dep cache goi apt cua Ubuntu
if [ "$MODE" != "--quiet" ]; then
    echo ">>> [2/3] Dang don cache goi apt & goi thua Ubuntu..."
fi
if command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get autoremove -y -qq >/dev/null 2>&1 || true
    apt-get clean >/dev/null 2>&1 || true
fi

# 3. Gioi han log systemd journald toi da 200MB
if [ "$MODE" != "--quiet" ]; then
    echo ">>> [3/3] Dang gioi han log systemd journald toi da 200MB..."
fi
if command -v journalctl >/dev/null 2>&1; then
    journalctl --vacuum-size=200M >/dev/null 2>&1 || true
fi

AFTER_KB="$(get_avail_kb)"
FREED_KB=$((AFTER_KB - BEFORE_KB))
if [ "$FREED_KB" -lt 0 ]; then
    FREED_KB=0
fi
FREED_MB=$((FREED_KB / 1024))

if [ "$MODE" != "--quiet" ]; then
    echo ""
    echo ">>> [Sau khi don] Dung luong o dia (da giai phong them ~${FREED_MB} MB):"
    df -h /
    echo ""
    if command -v docker >/dev/null 2>&1; then
        docker system df || true
    fi
    echo ""
    # Tu dong dam bao lich Chu nhat 03:00 luon duoc bat khi chay thu cong
    install_sunday_cron
    echo ""
    echo "[OK] Hoan tat don dep an toan!"
else
    AVAIL_HUMAN="$(df -h / | awk 'NR==2 {print $4}')"
    USED_PCT="$(df -h / | awk 'NR==2 {print $5}')"
    echo "[OK] Hoan tat (${NOW_STR}): giai phong ~${FREED_MB} MB | O dia hien tai: da dung ${USED_PCT}, con trong ${AVAIL_HUMAN}."
fi
