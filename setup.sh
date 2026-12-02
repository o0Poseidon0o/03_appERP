#!/usr/bin/env bash
# =============================================================================
# BỘ CÀI ĐẶT 1-CLICK TỰ ĐỘNG CHO MÁY CHỦ UBUNTU / DEBIAN LINUX
# Chỉ cần máy chủ Ubuntu trắng -> git clone -> sudo bash setup.sh -> XONG!
# Tự động cài Docker, PostgreSQL 15 (trong Docker), Backend, Frontend & Agent động.
# =============================================================================

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

if [ "$EUID" -ne 0 ]; then
    echo -e "${RED}[LỖI] Vui lòng chạy bằng quyền quản trị (sudo):${NC}"
    echo -e "      ${BOLD}sudo bash setup.sh${NC}"
    exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${CYAN}=================================================================${NC}"
echo -e "${BOLD}   CÀI ĐẶT TỰ ĐỘNG HỆ THỐNG ERP & QUẢN LÝ TÀI SẢN IT (1-CLICK)  ${NC}"
echo -e "${CYAN}=================================================================${NC}"
echo ""

# -----------------------------------------------------------------------------
# BƯỚC 1: KIỂM TRA & TỰ CÀI ĐẶT DOCKER + DOCKER COMPOSE (CHO MÁY CHỦ TRẮNG)
# -----------------------------------------------------------------------------
echo -e "${YELLOW}[1/6] Kiểm tra Docker & Docker Compose...${NC}"
if ! command -v docker >/dev/null 2>&1; then
    echo "  -> Máy chủ chưa có Docker. Đang tự động cài đặt Docker (vui lòng đợi 1-2 phút)..."
    apt-get update -qq
    apt-get install -y -qq ca-certificates curl gnupg lsb-release openssl
    if curl -fsSL https://get.docker.com | sh; then
        echo -e "  ${GREEN}-> Đã cài đặt Docker thành công!${NC}"
    else
        echo "  -> Chuyển sang cài docker.io từ kho Ubuntu..."
        apt-get install -y -qq docker.io docker-compose
    fi
    systemctl enable docker >/dev/null 2>&1 || true
    systemctl start docker >/dev/null 2>&1 || true
else
    echo -e "  ${GREEN}-> Docker đã sẵn sàng: $(docker --version)${NC}"
fi

COMPOSE_CMD=""
if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
    # Vá lỗi KeyError: 'ContainerConfig' trên docker-compose 1.29.2 cũ của Ubuntu 22.04
    if [ -f /usr/lib/python3/dist-packages/compose/service.py ]; then
        sed -i "s/container.image_config\['ContainerConfig'\]/container.image_config.get('ContainerConfig', {})/g" /usr/lib/python3/dist-packages/compose/service.py || true
    fi
else
    echo "  -> Đang cài đặt Docker Compose Plugin..."
    apt-get update -qq
    apt-get install -y -qq docker-compose-plugin || apt-get install -y -qq docker-compose
    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD="docker compose"
    else
        COMPOSE_CMD="docker-compose"
    fi
fi
echo -e "  ${GREEN}-> Sử dụng lệnh: $COMPOSE_CMD${NC}"
echo ""

# -----------------------------------------------------------------------------
# BƯỚC 2: THU THẬP THÔNG TIN CẤU HÌNH ĐƠN GIẢN (CHỈ CẦN NHẤN ENTER ĐỂ DÙNG MẶC ĐỊNH)
# -----------------------------------------------------------------------------
gen_secret() {
    if command -v openssl >/dev/null 2>&1; then
        openssl rand -hex 24
    else
        tr -dc 'A-Za-z0-9' </dev/urandom | head -c 36
    fi
}

USE_EXISTING_ENV="n"
if [ -f ".env" ]; then
    echo -e "${YELLOW}[2/6] Phát hiện máy chủ đã có file cấu hình .env trước đó.${NC}"
    read -r -p "  Bạn có muốn GIỮ NGUYÊN cấu hình .env cũ và chỉ build/khởi chạy lại? [Y/n]: " KEEP_OLD
    KEEP_OLD="${KEEP_OLD:-Y}"
    if [[ "$KEEP_OLD" =~ ^[Yy]$ ]]; then
        USE_EXISTING_ENV="y"
        echo -e "  ${GREEN}-> Giữ nguyên file .env hiện tại.${NC}"
    else
        BACKUP_NAME=".env.backup.$(date +%Y%m%d_%H%M%S)"
        cp .env "$BACKUP_NAME"
        echo "  -> Đã sao lưu file .env cũ sang $BACKUP_NAME"
    fi
fi

if [ "$USE_EXISTING_ENV" != "y" ]; then
    echo -e "${YELLOW}[2/6] Nhập thông tin cơ bản cho máy chủ mới (bấm Enter để dùng giá trị mặc định):${NC}"

    AUTO_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
    [ -z "$AUTO_IP" ] && AUTO_IP="127.0.0.1"

    read -r -p "  1. Tên công ty viết tắt (VD: ABC, TOWA) [Mặc định: ERP]: " IN_COMPANY
    COMPANY_NAME="${IN_COMPANY:-ERP}"

    read -r -p "  2. Địa chỉ IP LAN máy chủ này [Tự dò: $AUTO_IP]: " IN_IP
    SERVER_IP="${IN_IP:-$AUTO_IP}"

    read -r -p "  3. Cổng truy cập Web [Mặc định: 90]: " IN_WEB_PORT
    WEB_PORT="${IN_WEB_PORT:-90}"

    API_PORT="3000"
    FRONTEND_URL="http://${SERVER_IP}:${WEB_PORT}"

    echo ""
    echo "  4. Chọn chế độ Database PostgreSQL:"
    echo "     [1] Tự động chạy PostgreSQL 15 bên trong Docker (Khuyên dùng - KHÔNG đụng Postgres cũ trên máy)"
    echo "     [2] Kết nối vào PostgreSQL đã cài sẵn trên máy chủ ngoài"
    read -r -p "     Lựa chọn của bạn [Mặc định: 1]: " IN_DB_CHOICE
    IN_DB_CHOICE="${IN_DB_CHOICE:-1}"

    PG_USER="erp_admin"
    PG_PASS="$(gen_secret | cut -c1-20)"
    PG_DB="erp_itam"

    if [ "$IN_DB_CHOICE" = "2" ]; then
        DB_MODE="external"
        read -r -p "     - IP máy chủ PostgreSQL [Mặc định: $SERVER_IP]: " EXT_PG_HOST
        EXT_PG_HOST="${EXT_PG_HOST:-$SERVER_IP}"
        read -r -p "     - Cổng PostgreSQL [Mặc định: 5432]: " EXT_PG_PORT
        EXT_PG_PORT="${EXT_PG_PORT:-5432}"
        read -r -p "     - Tên Database [Mặc định: erp_itam]: " EXT_PG_DB
        EXT_PG_DB="${EXT_PG_DB:-erp_itam}"
        read -r -p "     - Tên đăng nhập PostgreSQL [Mặc định: postgres]: " EXT_PG_USER
        EXT_PG_USER="${EXT_PG_USER:-postgres}"
        read -r -s -p "     - Mật khẩu PostgreSQL: " EXT_PG_PASS
        echo ""
        DATABASE_URL="postgresql://${EXT_PG_USER}:${EXT_PG_PASS}@${EXT_PG_HOST}:${EXT_PG_PORT}/${EXT_PG_DB}?schema=public"
    else
        DB_MODE="docker"
        DATABASE_URL="postgresql://${PG_USER}:${PG_PASS}@db:5432/${PG_DB}?schema=public"
    fi

    echo ""
    read -r -p "  5. Email tài khoản Admin khởi tạo lần đầu [Mặc định: admin@erp.local]: " IN_ADMIN_EMAIL
    ADMIN_EMAIL="${IN_ADMIN_EMAIL:-admin@erp.local}"

    read -r -p "  6. Mật khẩu Admin khởi tạo lần đầu [Mặc định: Admin@123]: " IN_ADMIN_PASS
    ADMIN_PASSWORD="${IN_ADMIN_PASS:-Admin@123}"

    JWT_SECRET="$(gen_secret)"
    AGENT_SECRET_KEY="Key_$(gen_secret | cut -c1-28)"

    echo ""
    echo -e "${YELLOW}[3/6] Đang tạo file cấu hình .env bảo mật...${NC}"
    cat > .env <<EOF
# Tự động sinh bởi setup.sh lúc $(date '+%Y-%m-%d %H:%M:%S')
COMPANY_NAME=${COMPANY_NAME}
APP_TITLE=${COMPANY_NAME} ERP
QR_LABEL_HEADER=${COMPANY_NAME} IT ASSET
COMPANY_SUBTITLE=Hệ thống Quản trị Doanh nghiệp & Tài sản IT

SERVER_IP=${SERVER_IP}
WEB_PORT=${WEB_PORT}
API_PORT=${API_PORT}
FRONTEND_URL=${FRONTEND_URL}

DB_MODE=${DB_MODE}
POSTGRES_USER=${PG_USER}
POSTGRES_PASSWORD=${PG_PASS}
POSTGRES_DB=${PG_DB}
DATABASE_URL=${DATABASE_URL}

JWT_SECRET=${JWT_SECRET}
JWT_EXPIRES_IN=7d
AGENT_SECRET_KEY=${AGENT_SECRET_KEY}

ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_PASSWORD=${ADMIN_PASSWORD}

MAIL_HOST=
MAIL_PORT=587
MAIL_USER=
MAIL_PASS=
EOF
    chmod 600 .env
    echo -e "  ${GREEN}-> Đã tạo file .env thành công!${NC}"
else
    echo -e "${YELLOW}[3/6] Đang nạp biến môi trường từ .env hiện có...${NC}"
fi

# Nạp biến từ .env để hiển thị & cấu hình tường lửa
set -a
# shellcheck disable=SC1091
source .env
set +a

mkdir -p backend/uploads backups

# -----------------------------------------------------------------------------
# BƯỚC 4: MỞ CỔNG TƯỜNG LỬA (NẾU UFW ĐANG BẬT)
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[4/6] Kiểm tra tường lửa (UFW)...${NC}"
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    ufw allow "${WEB_PORT:-90}/tcp" >/dev/null 2>&1 || true
    ufw allow "${API_PORT:-3000}/tcp" >/dev/null 2>&1 || true
    echo -e "  ${GREEN}-> Đã mở cổng ${WEB_PORT:-90} (Web) và ${API_PORT:-3000} (Agent API) trên UFW.${NC}"
else
    echo "  -> UFW không bật hoặc chưa cài, bỏ qua bước này."
fi

# -----------------------------------------------------------------------------
# BƯỚC 5: DỌN CONTAINER CŨ & BUILD / KHỞI CHẠY DOCKER
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[5/6] Đang build và khởi chạy hệ thống (lần đầu mất khoảng 2-4 phút)...${NC}"
# Xóa container cũ tên cũ nếu đang tồn tại để tránh đụng cổng 90/3000
docker rm -f towa_backend towa_fontend erp_backend erp_frontend 2>/dev/null || true

$COMPOSE_CMD up -d --build

# -----------------------------------------------------------------------------
# BƯỚC 6: KIỂM TRA SỨC KHỎE DỊCH VỤ & HIỂN THỊ KẾT QUẢ
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[6/6] Đang chờ Backend khởi tạo Database và sẵn sàng...${NC}"
READY=0
for i in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:${API_PORT:-3000}/api/system/branding" >/dev/null 2>&1; then
        READY=1
        break
    fi
    printf "."
    sleep 2
done
echo ""

if [ "$READY" -eq 1 ]; then
    echo -e "${GREEN}=================================================================${NC}"
    echo -e "${GREEN}   CÀI ĐẶT THÀNH CÔNG HỆ THỐNG ${COMPANY_NAME:-ERP} ERP & ITAM!${NC}"
    echo -e "${GREEN}=================================================================${NC}"
else
    echo -e "${YELLOW}⚠️  Container đang khởi động (có thể mất thêm vài giây). Kiểm tra log bằng lệnh:${NC}"
    echo "    docker logs -f erp_backend"
fi

echo ""
echo -e "  🌐 Địa chỉ truy cập Web   : ${BOLD}http://${SERVER_IP}:${WEB_PORT:-90}${NC}"
echo -e "  👤 Tài khoản Admin mặc định: ${BOLD}${ADMIN_EMAIL:-admin@erp.local}${NC}"
echo -e "  🔑 Mật khẩu mặc định       : ${BOLD}${ADMIN_PASSWORD:-Admin@123}${NC}"
echo -e "  🗄️  Chế độ Database        : ${BOLD}${DB_MODE:-docker}${NC}"
echo ""
echo -e "${CYAN}📌 BƯỚC TIẾP THEO CHO MÁY TRẠM (WINDOWS / UBUNTU):${NC}"
echo "   1. Đăng nhập vào Web ERP -> Vào mục 'Máy tính & Server'"
echo "   2. Bấm nút 'Bộ cài Agent' -> Tải về chạy trên máy con."
echo "      (Hệ thống đã TỰ ĐỘNG nhúng sẵn IP ${SERVER_IP} và mã bảo mật vào bộ cài!)"
echo ""
echo -e "${CYAN}📌 LỆNH HỮU ÍCH:${NC}"
echo "   - Xem trạng thái : docker ps"
echo "   - Sao lưu DB     : sudo bash backup_db.sh"
echo "   - Khôi phục DB   : sudo bash restore_db.sh backups/<ten_file>.sql"
echo "   - Cập nhật code  : git pull && sudo bash deploy_ubuntu.sh"
echo ""
