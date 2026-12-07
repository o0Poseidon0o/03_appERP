#!/usr/bin/env bash
# =============================================================================
# BO CAI DAT TU DONG TOWA ITAM AGENT CHO UBUNTU / DEBIAN LINUX (LAN & VPS/HTTPS)
# Cach chay:
#   sudo bash cai_dat_tu_dong_ubuntu.sh
#   sudo bash cai_dat_tu_dong_ubuntu.sh --server https://erp.congty.com -y
# Chuc nang:
#   1. Cho phep nhap / doi IP hoac Ten mien VPS ngay trong luc cai (hoac bam Enter dung mac dinh)
#   2. Luu cau hinh ben vung vao /opt/towa-itam/agent.conf (khong mat khi auto-update)
#   3. Dang ky Cronjob (/etc/cron.d/towa-itam) chay ngam voi quyen root (@reboot, 08:45, 14:00)
#   4. Dong bo ngay lap tuc lan dau tien ve may chu
# =============================================================================

DEFAULT_SERVER_URL="http://192.168.20.17:90"
DEFAULT_WEB_PORT="90"
DEFAULT_API_PORT="3000"
DEFAULT_AGENT_SECRET="@Towa2026!#Secure_Agent_998811_AbCdEf"

INSTALL_DIR="/opt/towa-itam"
CONF_FILE="${INSTALL_DIR}/agent.conf"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || pwd)"

if [ "$(id -u)" -ne 0 ]; then
    echo "[!] Vui long chay bang quyen sudo: sudo bash cai_dat_tu_dong_ubuntu.sh"
    exit 1
fi

CLI_SERVER=""
CLI_SECRET=""
SILENT_MODE="0"

while [ "$#" -gt 0 ]; do
    case "$1" in
        --server|-s)
            CLI_SERVER="$2"
            shift 2
            ;;
        --secret|-k)
            CLI_SECRET="$2"
            shift 2
            ;;
        --silent|-y)
            SILENT_MODE="1"
            shift
            ;;
        *)
            if [ -z "$CLI_SERVER" ]; then
                CLI_SERVER="$1"
            fi
            shift
            ;;
    esac
done

echo "====================================================================="
echo "  CAI DAT TU DONG TOWA ITAM AGENT CHO UBUNTU / LINUX (LAN & VPS)     "
echo "====================================================================="

# Doc lai cau hinh cu neu may da tung cai dat
CUR_SERVER_URL="$DEFAULT_SERVER_URL"
CUR_AGENT_SECRET="$DEFAULT_AGENT_SECRET"
if [ -f "$CONF_FILE" ]; then
    while IFS='=' read -r k v; do
        k="$(echo "$k" | tr -d '\r' | xargs)"
        v="$(echo "$v" | tr -d '\r' | xargs)"
        case "$k" in
            SERVER_URL) [ -n "$v" ] && CUR_SERVER_URL="$v" ;;
            AGENT_SECRET_KEY) [ -n "$v" ] && CUR_AGENT_SECRET="$v" ;;
        esac
    done < "$CONF_FILE"
fi

INPUT_SERVER="$CLI_SERVER"
INPUT_SECRET="$CLI_SECRET"

# Cho phep nhap IP / Ten mien VPS ngay trong luc cai (ho tro ca khi chay qua curl | sudo bash nho /dev/tty)
if [ "$SILENT_MODE" = "0" ] && [ -z "$INPUT_SERVER" ] && [ -r /dev/tty ]; then
    echo ""
    echo "[CAU HINH DIA CHI MAY CHU ERP / VPS]"
    echo "  Mac dinh hien tai : ${CUR_SERVER_URL}"
    echo "  - Bam [Enter] de giu nguyen mac dinh"
    echo "  - Hoac nhap IP / IP:Cong / Ten mien VPS moi:"
    echo "    VD LAN : 192.168.1.50  hoac  192.168.1.50:100"
    echo "    VD VPS : https://erp.congty.com  hoac  http://103.x.x.x:90"
    echo ""
    read -r -p "  -> Dia chi may chu [Enter = ${CUR_SERVER_URL}]: " INPUT_SERVER </dev/tty || true
    read -r -p "  -> Ma bao mat Agent [Enter = giu nguyen mac dinh]: " INPUT_SECRET </dev/tty || true
fi

INPUT_SERVER="${INPUT_SERVER:-$CUR_SERVER_URL}"
INPUT_SECRET="${INPUT_SECRET:-$CUR_AGENT_SECRET}"

# Chuan hoa URL / IP / Cong
RAW_CLEAN="$(echo "$INPUT_SERVER" | tr -d ' \r' | sed 's:/*$::')"
PROTO="http"
REST="$RAW_CLEAN"
if [[ "$RAW_CLEAN" =~ ^https:// ]]; then
    PROTO="https"
    REST="${RAW_CLEAN#https://}"
elif [[ "$RAW_CLEAN" =~ ^http:// ]]; then
    PROTO="http"
    REST="${RAW_CLEAN#http://}"
fi
REST="${REST%%/*}"

if [[ "$REST" == *:* ]]; then
    SERVER_IP="${REST%:*}"
    WEB_PORT="${REST##*:}"
else
    SERVER_IP="$REST"
    if [ "$PROTO" = "https" ]; then
        WEB_PORT="443"
    elif [[ "$RAW_CLEAN" =~ ^http:// ]]; then
        WEB_PORT="80"
    else
        WEB_PORT="$DEFAULT_WEB_PORT"
    fi
fi

if { [ "$PROTO" = "https" ] && [ "$WEB_PORT" = "443" ]; } || { [ "$PROTO" = "http" ] && [ "$WEB_PORT" = "80" ]; }; then
    SERVER_URL="${PROTO}://${SERVER_IP}"
else
    SERVER_URL="${PROTO}://${SERVER_IP}:${WEB_PORT}"
fi

if [ "$PROTO" = "https" ]; then
    API_PORT=""
else
    API_PORT="$DEFAULT_API_PORT"
fi

mkdir -p "$INSTALL_DIR"

# Luu cau hinh ben vung vao /opt/towa-itam/agent.conf
cat > "$CONF_FILE" <<EOF
SERVER_URL=${SERVER_URL}
SERVER_IP=${SERVER_IP}
WEB_PORT=${WEB_PORT}
API_PORT=${API_PORT}
AGENT_SECRET_KEY=${INPUT_SECRET}
EOF
chmod 600 "$CONF_FILE"
echo "  -> Da luu cau hinh vao ${CONF_FILE} : ${SERVER_URL}"

# Kiem tra nhanh ket noi toi may chu ERP
if command -v curl >/dev/null 2>&1; then
    if curl -fsS --max-time 5 "${SERVER_URL}/api/system/branding" >/dev/null 2>&1; then
        echo "  -> [OK] Ket noi thu toi may chu ERP thanh cong!"
    else
        echo "  -> [CANH BAO] Chua ket noi duoc toi ${SERVER_URL} (kiem tra IP/cong/tuong lua). Van tiep tuc cai dat..."
    fi
fi

# 1. Sao chep hoac tai ubuntu_agent.sh tu Server
if [ -f "$SCRIPT_DIR/ubuntu_agent.sh" ]; then
    echo "[1/4] Dang sao chep ubuntu_agent.sh vao $INSTALL_DIR..."
    cp "$SCRIPT_DIR/ubuntu_agent.sh" "$INSTALL_DIR/ubuntu_agent.sh"
else
    echo "[1/4] Dang tai ubuntu_agent.sh truc tiep tu ${SERVER_URL}..."
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL "${SERVER_URL}/agent/ubuntu_agent.sh" -o "$INSTALL_DIR/ubuntu_agent.sh" || \
        { [ -n "$API_PORT" ] && curl -fsSL "http://${SERVER_IP}:${API_PORT}/api/agent-files/ubuntu_agent.sh" -o "$INSTALL_DIR/ubuntu_agent.sh"; }
    elif command -v wget >/dev/null 2>&1; then
        wget -qO "$INSTALL_DIR/ubuntu_agent.sh" "${SERVER_URL}/agent/ubuntu_agent.sh" || \
        { [ -n "$API_PORT" ] && wget -qO "$INSTALL_DIR/ubuntu_agent.sh" "http://${SERVER_IP}:${API_PORT}/api/agent-files/ubuntu_agent.sh"; }
    fi
fi

chmod +x "$INSTALL_DIR/ubuntu_agent.sh"

# 2. Tao script auto_runner.sh (doc dong tu /opt/towa-itam/agent.conf - ho tro ca HTTPS VPS & HTTP LAN)
cat << 'EOF' > "$INSTALL_DIR/auto_runner.sh"
#!/usr/bin/env bash
INSTALL_DIR="/opt/towa-itam"
CONF_FILE="$INSTALL_DIR/agent.conf"
LOCAL_SCRIPT="$INSTALL_DIR/ubuntu_agent.sh"
TMP_SCRIPT="$INSTALL_DIR/ubuntu_agent.sh.tmp"

SERVER_URL="http://192.168.20.17:90"
SERVER_IP="192.168.20.17"
API_PORT="3000"

if [ -f "$CONF_FILE" ]; then
    while IFS='=' read -r k v; do
        k="$(echo "$k" | tr -d '\r' | xargs)"
        v="$(echo "$v" | tr -d '\r' | xargs)"
        case "$k" in
            SERVER_URL) [ -n "$v" ] && SERVER_URL="${v%/}" ;;
            SERVER_IP) [ -n "$v" ] && SERVER_IP="$v" ;;
            API_PORT) API_PORT="$v" ;;
        esac
    done < "$CONF_FILE"
fi

if command -v curl >/dev/null 2>&1; then
    if curl -fsSL --max-time 8 "${SERVER_URL}/agent/ubuntu_agent.sh" -o "$TMP_SCRIPT" 2>/dev/null || \
       { [ -n "$API_PORT" ] && [[ "$SERVER_URL" != https://* ]] && curl -fsSL --max-time 8 "http://${SERVER_IP}:${API_PORT}/api/agent-files/ubuntu_agent.sh" -o "$TMP_SCRIPT" 2>/dev/null; }; then
        if grep -q "TOWA ITAM AGENT" "$TMP_SCRIPT" 2>/dev/null; then
            mv "$TMP_SCRIPT" "$LOCAL_SCRIPT"
            chmod +x "$LOCAL_SCRIPT"
        fi
    fi
fi
rm -f "$TMP_SCRIPT"

if [ -x "$LOCAL_SCRIPT" ]; then
    "$LOCAL_SCRIPT" >/var/log/towa-itam-agent.log 2>&1
fi
EOF

chmod +x "$INSTALL_DIR/auto_runner.sh"

# 3. Dang ky Cronjob chay tu dong khi bat may (@reboot) va 08:45, 14:00 hang ngay
echo "[2/4] Dang dang ky Cronjob tu dong tai /etc/cron.d/towa-itam..."
cat << EOF > /etc/cron.d/towa-itam
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
@reboot root sleep 45 && /opt/towa-itam/auto_runner.sh
45 8 * * * root /opt/towa-itam/auto_runner.sh
0 14 * * * root /opt/towa-itam/auto_runner.sh
EOF
chmod 644 /etc/cron.d/towa-itam

echo "[3/4] Da dang ky thanh cong lich tu dong (@reboot, 08:45 & 14:00 hang ngay)"

# 4. Chay dong bo ngay lap tuc
echo "[4/4] Dang chay dong bo du lieu may tinh ve ${SERVER_URL} ngay bay gio..."
"$INSTALL_DIR/ubuntu_agent.sh"

echo ""
echo "====================================================================="
echo "  HOAN TAT! May Ubuntu nay da ket noi toi: ${SERVER_URL}"
echo "  Cau hinh luu tai: ${CONF_FILE}"
echo "  (Muon doi IP/VPS sau nay, chi can chay lai script va nhap IP moi!)"
echo "====================================================================="
