#!/usr/bin/env bash
# =============================================================================
# BO CAI DAT 1-CLICK TU DONG CHO MAY CHU UBUNTU / DEBIAN LINUX
# - May chu CU (da co .env hoac backend/.env): Tu dong ke thua cau hinh, KHONG hoi lai!
# - May chu MOI (Ubuntu trang): Tu cai Docker, PostgreSQL 15, Backend, Frontend & Agent.
# =============================================================================

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

if [ "$EUID" -ne 0 ]; then
    echo -e "${RED}[LOI] Vui long chay bang quyen quan tri (sudo):${NC}"
    echo -e "      ${BOLD}sudo bash setup.sh${NC}"
    exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${CYAN}=================================================================${NC}"
echo -e "${BOLD}   CAI DAT TU DONG HE THONG ERP & QUAN LY TAI SAN IT (1-CLICK)   ${NC}"
echo -e "${CYAN}=================================================================${NC}"
echo ""

# -----------------------------------------------------------------------------
# BUOC 1: KIEM TRA & TU CAI DAT DOCKER + DOCKER COMPOSE (CHO MAY CHU TRANG)
# -----------------------------------------------------------------------------
echo -e "${YELLOW}[1/6] Kiem tra Docker & Docker Compose...${NC}"
if ! command -v docker >/dev/null 2>&1; then
    echo "  -> May chu chua co Docker. Dang tu dong cai dat Docker (vui long doi 1-2 phut)..."
    apt-get update -qq
    apt-get install -y -qq ca-certificates curl gnupg lsb-release openssl
    if curl -fsSL https://get.docker.com | sh; then
        echo -e "  ${GREEN}-> Da cai dat Docker thanh cong!${NC}"
    else
        echo "  -> Chuyen sang cai docker.io tu kho Ubuntu..."
        apt-get install -y -qq docker.io docker-compose
    fi
    systemctl enable docker >/dev/null 2>&1 || true
    systemctl start docker >/dev/null 2>&1 || true
else
    echo -e "  ${GREEN}-> Docker da san sang: $(docker --version)${NC}"
fi

COMPOSE_CMD=""
if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
    if [ -f /usr/lib/python3/dist-packages/compose/service.py ]; then
        sed -i "s/container.image_config\['ContainerConfig'\]/container.image_config.get('ContainerConfig', {})/g" /usr/lib/python3/dist-packages/compose/service.py || true
    fi
else
    echo "  -> Dang cai dat Docker Compose Plugin..."
    apt-get update -qq
    apt-get install -y -qq docker-compose-plugin || apt-get install -y -qq docker-compose
    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD="docker compose"
    else
        COMPOSE_CMD="docker-compose"
    fi
fi
echo -e "  ${GREEN}-> Su dung lenh: $COMPOSE_CMD${NC}"
echo ""

gen_secret() {
    if command -v openssl >/dev/null 2>&1; then
        openssl rand -hex 24
    else
        tr -dc 'A-Za-z0-9' </dev/urandom | head -c 36
    fi
}

read_env_val() {
    local file="$1"
    local key="$2"
    local val=""
    if [ -f "$file" ]; then
        val="$(grep -E "^${key}=" "$file" | tail -n 1 | cut -d'=' -f2- | tr -d '\r')"
        val="${val#\"}"
        val="${val%\"}"
        val="${val#\'}"
        val="${val%\'}"
    fi
    echo "$val"
}

AUTO_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
[ -z "$AUTO_IP" ] && AUTO_IP="127.0.0.1"

# -----------------------------------------------------------------------------
# BUOC 2: PHAT HIEN MAY CHU CU (DA CO .env HOAC backend/.env) HAY MAY CHU MOI
# -----------------------------------------------------------------------------
NEED_WIZARD="y"

if [ -f ".env" ]; then
    echo -e "${GREEN}[2/6] Phat hien file cau hinh .env co san -> Giu nguyen, KHONG can khai bao lai!${NC}"
    echo "      (Neu muon cau hinh lai tu dau, hay xoa file .env roi chay lai setup.sh)"
    NEED_WIZARD="n"
elif [ -f "backend/.env" ]; then
    echo -e "${GREEN}[2/6] Phat hien may chu CU da co backend/.env -> Tu dong ke thua toan bo cau hinh!${NC}"

    OLD_DB_URL="$(read_env_val backend/.env DATABASE_URL)"
    OLD_JWT_SECRET="$(read_env_val backend/.env JWT_SECRET)"
    OLD_JWT_EXP="$(read_env_val backend/.env JWT_EXPIRES_IN)"
    OLD_FRONTEND_URL="$(read_env_val backend/.env FRONTEND_URL)"
    OLD_MAIL_HOST="$(read_env_val backend/.env MAIL_HOST)"
    OLD_MAIL_PORT="$(read_env_val backend/.env MAIL_PORT)"
    OLD_MAIL_USER="$(read_env_val backend/.env MAIL_USER)"
    OLD_MAIL_PASS="$(read_env_val backend/.env MAIL_PASS)"
    OLD_AGENT_KEY="$(read_env_val backend/.env AGENT_SECRET_KEY)"
    [ -z "$OLD_AGENT_KEY" ] && OLD_AGENT_KEY="$(read_env_val backend/.env AGENT_API_KEY)"
    [ -z "$OLD_AGENT_KEY" ] && OLD_AGENT_KEY="@Towa2026!#Secure_Agent_998811_AbCdEf"

    # Neu backend/.env dung localhost/127.0.0.1, doi sang IP LAN cua may chu de container Docker ket noi duoc Postgres ngoai
    if echo "$OLD_DB_URL" | grep -qE "@(localhost|127\.0\.0\.1):"; then
        OLD_DB_URL="$(echo "$OLD_DB_URL" | sed -E "s/@(localhost|127\.0\.0\.1):/@${AUTO_IP}:/g")"
    fi

    OLD_DB_MODE="external"
    if echo "$OLD_DB_URL" | grep -q "@db:"; then
        OLD_DB_MODE="docker"
    fi

    [ -z "$OLD_JWT_SECRET" ] && OLD_JWT_SECRET="$(gen_secret)"
    [ -z "$OLD_JWT_EXP" ] && OLD_JWT_EXP="7d"
    [ -z "$OLD_FRONTEND_URL" ] && OLD_FRONTEND_URL="http://${AUTO_IP}:90"
    [ -z "$OLD_MAIL_PORT" ] && OLD_MAIL_PORT="587"

    cat > .env <<EOF
# Tu dong ke thua tu backend/.env luc $(date '+%Y-%m-%d %H:%M:%S')
COMPANY_NAME=TOWA
APP_TITLE=TOWA ERP
QR_LABEL_HEADER=TOWA IT ASSET
COMPANY_SUBTITLE=He thong Quan tri Doanh nghiep & Tai san IT

SERVER_IP=${AUTO_IP}
WEB_PORT=90
API_PORT=3000
FRONTEND_URL=${OLD_FRONTEND_URL}

DB_MODE=${OLD_DB_MODE}
POSTGRES_USER=erp_admin
POSTGRES_PASSWORD=$(gen_secret | cut -c1-20)
POSTGRES_DB=erp_itam
DATABASE_URL=${OLD_DB_URL}

JWT_SECRET=${OLD_JWT_SECRET}
JWT_EXPIRES_IN=${OLD_JWT_EXP}
AGENT_SECRET_KEY=${OLD_AGENT_KEY}

ADMIN_EMAIL=admin@erp.local
ADMIN_PASSWORD=Admin@123

MAIL_HOST=${OLD_MAIL_HOST}
MAIL_PORT=${OLD_MAIL_PORT}
MAIL_USER=${OLD_MAIL_USER}
MAIL_PASS=${OLD_MAIL_PASS}
EOF
    chmod 600 .env
    echo -e "  ${GREEN}-> Da tu dong tao .env tu backend/.env (IP: ${AUTO_IP}, DB: ${OLD_DB_MODE})!${NC}"
    NEED_WIZARD="n"
fi

if [ "$NEED_WIZARD" = "y" ]; then
    echo -e "${YELLOW}[2/6] Nhap thong tin co ban cho may chu MOI (bam Enter de dung gia tri mac dinh):${NC}"

    read -r -p "  1. Ten cong ty viet tat (VD: ABC, TOWA) [Mac dinh: ERP]: " IN_COMPANY
    COMPANY_NAME="${IN_COMPANY:-ERP}"

    read -r -p "  2. Dia chi IP LAN may chu nay [Tu do: $AUTO_IP]: " IN_IP
    SERVER_IP="${IN_IP:-$AUTO_IP}"

    read -r -p "  3. Cong truy cap Web [Mac dinh: 90]: " IN_WEB_PORT
    WEB_PORT="${IN_WEB_PORT:-90}"

    API_PORT="3000"
    FRONTEND_URL="http://${SERVER_IP}:${WEB_PORT}"

    echo ""
    echo "  4. Chon che do Database PostgreSQL:"
    echo "     [1] Tu dong chay PostgreSQL 15 trong Docker (Khuyen dung - Khong dung Postgres cu)"
    echo "     [2] Ket noi vao PostgreSQL da cai san tren may chu ngoai"
    read -r -p "     Lua chon cua ban [Mac dinh: 1]: " IN_DB_CHOICE
    IN_DB_CHOICE="${IN_DB_CHOICE:-1}"

    PG_USER="erp_admin"
    PG_PASS="$(gen_secret | cut -c1-20)"
    PG_DB="erp_itam"

    if [ "$IN_DB_CHOICE" = "2" ]; then
        DB_MODE="external"
        read -r -p "     - IP may chu PostgreSQL [Mac dinh: $SERVER_IP]: " EXT_PG_HOST
        EXT_PG_HOST="${EXT_PG_HOST:-$SERVER_IP}"
        read -r -p "     - Cong PostgreSQL [Mac dinh: 5432]: " EXT_PG_PORT
        EXT_PG_PORT="${EXT_PG_PORT:-5432}"
        read -r -p "     - Ten Database [Mac dinh: erp_itam]: " EXT_PG_DB
        EXT_PG_DB="${EXT_PG_DB:-erp_itam}"
        read -r -p "     - User PostgreSQL [Mac dinh: postgres]: " EXT_PG_USER
        EXT_PG_USER="${EXT_PG_USER:-postgres}"
        read -r -s -p "     - Mat khau PostgreSQL: " EXT_PG_PASS
        echo ""
        DATABASE_URL="postgresql://${EXT_PG_USER}:${EXT_PG_PASS}@${EXT_PG_HOST}:${EXT_PG_PORT}/${EXT_PG_DB}?schema=public"
    else
        DB_MODE="docker"
        DATABASE_URL="postgresql://${PG_USER}:${PG_PASS}@db:5432/${PG_DB}?schema=public"
    fi

    echo ""
    read -r -p "  5. Email tai khoan Admin khoi tao lan dau [Mac dinh: admin@erp.local]: " IN_ADMIN_EMAIL
    ADMIN_EMAIL="${IN_ADMIN_EMAIL:-admin@erp.local}"

    read -r -p "  6. Mat khau Admin khoi tao lan dau [Mac dinh: Admin@123]: " IN_ADMIN_PASS
    ADMIN_PASSWORD="${IN_ADMIN_PASS:-Admin@123}"

    JWT_SECRET="$(gen_secret)"
    AGENT_SECRET_KEY="Key_$(gen_secret | cut -c1-28)"

    echo ""
    echo -e "${YELLOW}[3/6] Dang tao file cau hinh .env bao mat...${NC}"
    cat > .env <<EOF
# Tu dong sinh boi setup.sh luc $(date '+%Y-%m-%d %H:%M:%S')
COMPANY_NAME=${COMPANY_NAME}
APP_TITLE=${COMPANY_NAME} ERP
QR_LABEL_HEADER=${COMPANY_NAME} IT ASSET
COMPANY_SUBTITLE=He thong Quan tri Doanh nghiep & Tai san IT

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
    echo -e "  ${GREEN}-> Da tao file .env thanh cong!${NC}"
else
    echo -e "${YELLOW}[3/6] Dang nap bien moi truong tu .env...${NC}"
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

mkdir -p backend/uploads backups

# -----------------------------------------------------------------------------
# BUOC 4: MO CONG TUONG LUA (NEU UFW DANG BAT)
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[4/6] Kiem tra tuong lua (UFW)...${NC}"
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    ufw allow "${WEB_PORT:-90}/tcp" >/dev/null 2>&1 || true
    ufw allow "${API_PORT:-3000}/tcp" >/dev/null 2>&1 || true
    echo -e "  ${GREEN}-> Da mo cong ${WEB_PORT:-90} (Web) va ${API_PORT:-3000} (Agent API) tren UFW.${NC}"
else
    echo "  -> UFW khong bat hoac chua cai, bo qua buoc nay."
fi

# -----------------------------------------------------------------------------
# BUOC 5: DON CONTAINER CU & BUILD / KHOI CHAY DOCKER
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[5/6] Dang build va khoi chay he thong (lan dau mat khoang 2-4 phut)...${NC}"
docker rm -f towa_backend towa_fontend erp_backend erp_frontend 2>/dev/null || true

$COMPOSE_CMD up -d --build

# -----------------------------------------------------------------------------
# BUOC 6: KIEM TRA SUC KHOE DICH VU & HIEN THI KET QUA
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[6/6] Dang cho Backend ket noi Database va san sang...${NC}"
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
    echo -e "${GREEN}   CAI DAT THANH CONG HE THONG ${COMPANY_NAME:-ERP} ERP & ITAM!${NC}"
    echo -e "${GREEN}=================================================================${NC}"
else
    echo -e "${YELLOW}[!] Container dang khoi dong (co the mat them vai giay). Xem log:${NC}"
    echo "    docker logs -f erp_backend"
fi

echo ""
echo -e "  - Dia chi truy cap Web : ${BOLD}http://${SERVER_IP}:${WEB_PORT:-90}${NC}"
echo -e "  - Che do Database      : ${BOLD}${DB_MODE:-docker}${NC}"
if [ "$NEED_WIZARD" = "y" ]; then
    echo -e "  - Tai khoan Admin      : ${BOLD}${ADMIN_EMAIL:-admin@erp.local}${NC}"
    echo -e "  - Mat khau mac dinh    : ${BOLD}${ADMIN_PASSWORD:-Admin@123}${NC}"
fi
echo ""
echo -e "${CYAN}BUOC TIEP THEO CHO MAY TRAM (WINDOWS / UBUNTU):${NC}"
echo "  1. Dang nhap Web ERP -> Vao muc 'May tinh & Server'"
echo "  2. Bam nut 'Bo cai Agent' -> Tai ve chay tren may con."
echo "     (He thong da TU DONG nhung san IP ${SERVER_IP} va ma bao mat!)"
echo ""
echo -e "${CYAN}LENH HUU ICH:${NC}"
echo "  - Cap nhat code : git pull && sudo bash deploy_ubuntu.sh"
echo "  - Sao luu DB    : sudo bash backup_db.sh"
echo "  - Khoi phuc DB  : sudo bash restore_db.sh backups/<ten_file>.sql"
echo ""
