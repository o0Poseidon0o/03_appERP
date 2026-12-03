#!/usr/bin/env bash
# =============================================================================
# SCRIPT CAP NHAT / KHOI DONG LAI DOCKER TREN UBUNTU SERVER
# Cach dung: sudo bash scripts/deploy.sh
# =============================================================================

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

if [ ! -f ".env" ]; then
    echo ">>> Chua co file .env o thu muc goc -> Chay setup.sh (se tu dong ke thua backend/.env neu la may chu cu)..."
    exec bash setup.sh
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

echo "=== [1/5] Va loi KeyError: ContainerConfig & mo cong tuong lua (${WEB_PORT:-90}, ${API_PORT:-3000}) ==="
if [ -f /usr/lib/python3/dist-packages/compose/service.py ]; then
    sed -i "s/container.image_config\['ContainerConfig'\]/container.image_config.get('ContainerConfig', {})/g" /usr/lib/python3/dist-packages/compose/service.py || true
fi

if command -v ufw >/dev/null 2>&1; then
    ufw allow "${WEB_PORT:-90}/tcp" comment "ERP Web" >/dev/null 2>&1 || ufw allow "${WEB_PORT:-90}/tcp" >/dev/null 2>&1 || true
    ufw allow "${API_PORT:-3000}/tcp" comment "ERP Agent API" >/dev/null 2>&1 || ufw allow "${API_PORT:-3000}/tcp" >/dev/null 2>&1 || true
    if ufw status 2>/dev/null | grep -q "Status: active"; then
        ufw reload >/dev/null 2>&1 || true
    fi
elif command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld 2>/dev/null; then
    firewall-cmd --permanent --add-port="${WEB_PORT:-90}/tcp" >/dev/null 2>&1 || true
    firewall-cmd --permanent --add-port="${API_PORT:-3000}/tcp" >/dev/null 2>&1 || true
    firewall-cmd --reload >/dev/null 2>&1 || true
fi

echo "=== [2/5] Don dep container cu & dam bao thu muc du lieu ==="
mkdir -p backend/uploads backups
docker container prune -f
docker rm -f towa_backend towa_fontend erp_backend erp_frontend erp_camera 2>/dev/null || true

echo "=== [3/5] Build va khoi chay lai he thong ==="
if docker compose version >/dev/null 2>&1; then
    docker compose up -d --build
else
    docker-compose up -d --build
fi

echo "=== [4/5] Tu dong don image cu (<none>) & build cache du thua (KHONG cham vao Database) ==="
docker image prune -f >/dev/null 2>&1 || true
docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true
if [ -f "scripts/cleanup_disk.sh" ]; then
    bash scripts/cleanup_disk.sh --install-cron >/dev/null 2>&1 || true
fi

echo "=== [5/5] Kiem tra trang thai cac Container & dung luong Docker ==="
docker ps
docker system df
