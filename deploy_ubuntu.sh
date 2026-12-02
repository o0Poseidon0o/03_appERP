#!/usr/bin/env bash
# =============================================================================
# SCRIPT CAP NHAT / KHOI DONG LAI DOCKER TREN UBUNTU SERVER
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [ ! -f ".env" ]; then
    echo ">>> Chua co file .env o thu muc goc -> Chay setup.sh (se tu dong ke thua backend/.env neu la may chu cu)..."
    exec bash setup.sh
fi

echo "=== [1/5] Va loi KeyError: ContainerConfig (neu dung docker-compose 1.29.2) ==="
if [ -f /usr/lib/python3/dist-packages/compose/service.py ]; then
    sed -i "s/container.image_config\['ContainerConfig'\]/container.image_config.get('ContainerConfig', {})/g" /usr/lib/python3/dist-packages/compose/service.py || true
fi

echo "=== [2/5] Don dep container cu ==="
docker container prune -f
docker rm -f towa_backend towa_fontend erp_backend erp_frontend 2>/dev/null || true

echo "=== [3/5] Build va khoi chay lai he thong ==="
if docker compose version >/dev/null 2>&1; then
    docker compose up -d --build
else
    docker-compose up -d --build
fi

echo "=== [4/5] Tu dong don image cu (<none>) & build cache du thua (KHONG cham vao Database) ==="
docker image prune -f >/dev/null 2>&1 || true
docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true

echo "=== [5/5] Kiem tra trang thai cac Container & dung luong Docker ==="
docker ps
docker system df
