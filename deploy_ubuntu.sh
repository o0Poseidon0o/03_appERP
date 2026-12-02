#!/usr/bin/env bash
# =============================================================================
# SCRIPT CẬP NHẬT / KHỞI ĐỘNG LẠI DOCKER TRÊN UBUNTU SERVER
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [ ! -f ".env" ]; then
    echo "⚠️  Chưa có file cấu hình .env -> Chuyển sang chạy trình cài đặt setup.sh..."
    exec bash setup.sh
fi

echo "=== [1/4] Vá lỗi KeyError: 'ContainerConfig' (nếu dùng docker-compose 1.29.2) ==="
if [ -f /usr/lib/python3/dist-packages/compose/service.py ]; then
    sed -i "s/container.image_config\['ContainerConfig'\]/container.image_config.get('ContainerConfig', {})/g" /usr/lib/python3/dist-packages/compose/service.py || true
fi

echo "=== [2/4] Dọn dẹp container bị kẹt ==="
docker container prune -f
docker rm -f towa_backend towa_fontend erp_backend erp_frontend 2>/dev/null || true

echo "=== [3/4] Build và khởi chạy lại hệ thống ==="
if docker compose version >/dev/null 2>&1; then
    docker compose up -d --build
else
    docker-compose up -d --build
fi

echo "=== [4/4] Kiểm tra trạng thái các Container ==="
docker ps
