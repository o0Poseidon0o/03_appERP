#!/usr/bin/env bash
# =============================================================================
# BO CAI DAT 1-CLICK TU DONG CHO MAY CHU UBUNTU / DEBIAN LINUX
# - May chu MOI (Ubuntu trang): sudo bash setup.sh
# - Doi / dat IP tinh Ubuntu (Netplan) + .env: sudo bash setup.sh --ip
# - Cau hinh / doi Gmail SMTP sau khi cai: sudo bash setup.sh --email
# - Cau hinh lai toan bo file .env: sudo bash setup.sh --reconfig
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

MODE="${1:-normal}"

upsert_env_key() {
    local file="$1"
    local key="$2"
    local val="$3"
    if grep -qE "^${key}=" "$file" 2>/dev/null; then
        # Thay the an toan bang awk de tranh loi ky tu dac biet (&, /, \)
        awk -v k="$key" -v v="$val" 'BEGIN{FS=OFS="="} $1==k{$0=k"="v} {print}' "$file" > "${file}.tmp" && mv "${file}.tmp" "$file"
    else
        echo "${key}=${val}" >> "$file"
    fi
}

read_env_val() {
    local file="$1"
    local key="$2"
    local val=""
    if [ -f "$file" ]; then
        val="$(grep -E "^${key}=" "$file" 2>/dev/null | tail -n 1 | cut -d'=' -f2- | tr -d '\r' || true)"
        val="${val#\"}"
        val="${val%\"}"
        val="${val#\'}"
        val="${val%\'}"
    fi
    echo "$val"
}

is_valid_ipv4() {
    local ip="$1"
    if [[ ! "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
        return 1
    fi
    local IFS='.'
    local o1 o2 o3 o4
    read -r o1 o2 o3 o4 <<< "$ip"
    for o in "$o1" "$o2" "$o3" "$o4"; do
        [ "$o" -ge 0 ] && [ "$o" -le 255 ] || return 1
    done
    return 0
}

detect_network_defaults() {
    NET_IFACE="$(ip route show default 2>/dev/null | awk '/default/ {print $5; exit}')"
    if [ -z "$NET_IFACE" ]; then
        NET_IFACE="$(ip -o link show up 2>/dev/null | awk -F': ' '$2 !~ /^(lo|docker|br-|veth|virbr)/ {print $2; exit}' | cut -d'@' -f1)"
    fi

    NET_CUR_CIDR=""
    NET_CUR_IP=""
    NET_CUR_PREFIX="24"
    NET_IS_DHCP="n"
    if [ -n "$NET_IFACE" ]; then
        NET_CUR_CIDR="$(ip -4 -o addr show dev "$NET_IFACE" 2>/dev/null | awk '{print $4; exit}')"
        NET_CUR_IP="${NET_CUR_CIDR%%/*}"
        if [ -n "$NET_CUR_CIDR" ] && [ "$NET_CUR_CIDR" != "$NET_CUR_IP" ]; then
            NET_CUR_PREFIX="${NET_CUR_CIDR##*/}"
        fi
        if ip -4 -o addr show dev "$NET_IFACE" 2>/dev/null | grep -q "dynamic"; then
            NET_IS_DHCP="y"
        fi
    fi

    NET_CUR_GW="$(ip route show default 2>/dev/null | awk '/default/ {print $3; exit}')"
    if [ -z "$NET_CUR_GW" ] && [ -n "$NET_CUR_IP" ]; then
        NET_CUR_GW="${NET_CUR_IP%.*}.1"
    fi

    NET_CUR_DNS=""
    for rfile in /run/systemd/resolve/resolv.conf /etc/resolv.conf; do
        if [ -f "$rfile" ]; then
            NET_CUR_DNS="$(awk '/^nameserver[[:space:]]+/ && $2 !~ /^127\./ && $2 ~ /^[0-9]+\./ {print $2}' "$rfile" | head -n 2 | paste -sd ',' -)"
            if [ -n "$NET_CUR_DNS" ]; then
                break
            fi
        fi
    done
    if [ -z "$NET_CUR_DNS" ]; then
        NET_CUR_DNS="8.8.8.8,1.1.1.1"
    fi
    return 0
}

write_netplan_yaml() {
    local np_file="$1"
    local renderer="$2"
    local iface="$3"
    local target_ip="$4"
    local prefix="$5"
    local gateway="$6"
    local dns_yaml="$7"
    local route_to="$8"
    local bak_dir="$9"

    {
        echo "# Tu dong sinh boi ERP setup.sh luc $(date '+%Y-%m-%d %H:%M:%S')"
        echo "# Ban sao luu netplan cu luu tai: ${bak_dir}"
        echo "network:"
        echo "  version: 2"
        echo "  renderer: ${renderer}"
        echo "  ethernets:"
        echo "    ${iface}:"
        echo "      dhcp4: false"
        echo "      dhcp6: false"
        echo "      addresses:"
        echo "        - ${target_ip}/${prefix}"
        if [ -n "$gateway" ] && is_valid_ipv4 "$gateway"; then
            echo "      routes:"
            echo "        - to: ${route_to}"
            echo "          via: ${gateway}"
        fi
        echo "      nameservers:"
        echo "        addresses:"
        printf "%b" "$dns_yaml"
    } > "$np_file"
    chmod 600 "$np_file"
}

apply_ubuntu_static_ip() {
    local iface="$1"
    local target_ip="$2"
    local prefix="$3"
    local gateway="$4"
    local dns_csv="$5"
    local web_port="${6:-90}"

    if [ -z "$iface" ]; then
        echo -e "${RED}[LOI] Khong tim thay card mang chinh de cau hinh IP tinh.${NC}"
        return 1
    fi

    if ! is_valid_ipv4 "$target_ip"; then
        echo -e "${RED}[LOI] Dia chi IP '${target_ip}' khong hop le.${NC}"
        return 1
    fi

    if ! command -v netplan >/dev/null 2>&1; then
        echo -e "${YELLOW}[CANH BAO] He dieu hanh khong co 'netplan' (co the la Debian cu).${NC}"
        echo "  -> Vui long doi IP tinh thu cong trong /etc/network/interfaces hoac nmtui."
        return 1
    fi

    local renderer="networkd"
    if systemctl is-active --quiet NetworkManager 2>/dev/null || grep -rqs "NetworkManager" /etc/netplan/ 2>/dev/null; then
        renderer="NetworkManager"
    fi

    # 1. Sao luu toan bo cau hinh netplan cu ra NGOAI /etc/netplan/ (tranh xung dot voi file dhcp4: true cu)
    local bak_dir="/root/netplan-backup-$(date +%Y%m%d_%H%M%S)"
    mkdir -p "$bak_dir"
    if ls /etc/netplan/*.yaml /etc/netplan/*.yml >/dev/null 2>&1; then
        cp -a /etc/netplan/*.yaml /etc/netplan/*.yml "$bak_dir/" 2>/dev/null || true
        rm -f /etc/netplan/*.yaml /etc/netplan/*.yml
    fi

    # 2. Chan cloud-init ghi de lai DHCP khi khoi dong lai may (Proxmox / Ubuntu Cloud)
    if [ -d "/etc/cloud/cloud.cfg.d" ]; then
        echo "network: {config: disabled}" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg
    fi

    # 3. Sinh danh sach DNS chuan YAML
    local dns_yaml=""
    local cleaned_dns
    cleaned_dns="$(echo "$dns_csv" | tr ',' ' ')"
    for d in $cleaned_dns; do
        if is_valid_ipv4 "$d"; then
            dns_yaml="${dns_yaml}          - ${d}\n"
        fi
    done
    if [ -z "$dns_yaml" ]; then
        dns_yaml="          - 8.8.8.8\n          - 1.1.1.1\n"
    fi

    # 4. Ghi file Netplan & kiem tra cu phap (ho tro ca Ubuntu 20.04, 22.04 va 24.04)
    local np_file="/etc/netplan/01-erp-static.yaml"
    write_netplan_yaml "$np_file" "$renderer" "$iface" "$target_ip" "$prefix" "$gateway" "$dns_yaml" "default" "$bak_dir"

    if ! netplan generate >/dev/null 2>&1; then
        # Du phong cu phap to: 0.0.0.0/0 cho Netplan cu tren Ubuntu 20.04
        write_netplan_yaml "$np_file" "$renderer" "$iface" "$target_ip" "$prefix" "$gateway" "$dns_yaml" "0.0.0.0/0" "$bak_dir"
    fi

    if ! netplan generate >/dev/null 2>&1; then
        echo -e "${RED}[LOI] Cu phap Netplan khong hop le! Dang tu dong khoi phuc cau hinh mang cu...${NC}"
        rm -f "$np_file"
        cp -a "$bak_dir"/* /etc/netplan/ 2>/dev/null || true
        netplan generate >/dev/null 2>&1 || true
        return 1
    fi

    echo ""
    echo -e "${GREEN}[OK] Da luu cau hinh IP tinh Ubuntu: ${np_file}${NC}"
    echo -e "     Card mang : ${BOLD}${iface}${NC} | IP: ${BOLD}${target_ip}/${prefix}${NC} | Gateway: ${BOLD}${gateway}${NC}"
    echo -e "     Sao luu cu: ${bak_dir}"

    local netplan_bin
    netplan_bin="$(command -v netplan)"
    if [ -n "${SSH_CONNECTION:-}" ]; then
        echo -e "${YELLOW}[LUU Y SSH] Dang ap dung IP moi sau 2 giay -> Phien SSH hien tai (${NET_CUR_IP}) se ngat ket noi!${NC}"
        echo -e "${CYAN}  -> Ket noi lai SSH tai : ssh root@${target_ip}${NC}"
        echo -e "${CYAN}  -> Truy cap Web ERP tai: http://${target_ip}:${web_port}${NC}"
        if command -v systemd-run >/dev/null 2>&1; then
            systemd-run --unit="erp-static-ip-$(date +%s)" --on-active=2s "$netplan_bin" apply >/dev/null 2>&1 || \
                nohup bash -c "sleep 2; '$netplan_bin' apply >/tmp/erp_netplan_apply.log 2>&1" </dev/null >/dev/null 2>&1 &
        else
            nohup bash -c "sleep 2; '$netplan_bin' apply >/tmp/erp_netplan_apply.log 2>&1" </dev/null >/dev/null 2>&1 &
        fi
    else
        echo -e "${YELLOW}>>> Dang ap dung Netplan ngay (KHONG can khoi dong lai may)...${NC}"
        "$netplan_bin" apply
        echo -e "${GREEN}[OK] Da chuyen card mang ${iface} sang IP tinh ${target_ip}/${prefix} thanh cong!${NC}"
        ip -4 -o addr show dev "$iface" 2>/dev/null | awk '{print "     Hien tai: " $2 " -> " $4}'
        echo -e "${CYAN}  -> Truy cap Web ERP ngay tai: http://${target_ip}:${web_port}${NC}"
    fi
    return 0
}

prompt_static_ip_details() {
    local suggested_ip="$1"
    local cur_ip="$2"

    # Kiem tra nhanh xem IP dich co dang bi may khac chiem dung tren mang LAN khong
    if [ "$suggested_ip" != "$cur_ip" ] && command -v ping >/dev/null 2>&1; then
        if ping -c 1 -W 1 "$suggested_ip" >/dev/null 2>&1; then
            echo -e "  ${RED}[CANH BAO TRUNG IP] Dia chi ${suggested_ip} dang co thiet bi khac phan hoi tren mang!${NC}"
            read -r -p "     Ban van chac chan muon dung IP ${suggested_ip} khong? [y/N]: " FORCE_DUP_IP
            if [[ ! "$FORCE_DUP_IP" =~ ^[Yy]$ ]]; then
                return 1
            fi
        fi
    fi

    read -r -p "     - Subnet Prefix [Mac dinh: ${NET_CUR_PREFIX}] (24 = 255.255.255.0): " IN_PREFIX
    IN_PREFIX="${IN_PREFIX:-$NET_CUR_PREFIX}"
    if ! [[ "$IN_PREFIX" =~ ^[0-9]+$ ]] || [ "$IN_PREFIX" -lt 8 ] || [ "$IN_PREFIX" -gt 32 ]; then
        IN_PREFIX="$NET_CUR_PREFIX"
    fi

    read -r -p "     - Default Gateway (Router) [Mac dinh: ${NET_CUR_GW}]: " IN_GW
    IN_GW="${IN_GW:-$NET_CUR_GW}"

    read -r -p "     - DNS Server [Mac dinh: ${NET_CUR_DNS}]: " IN_DNS
    IN_DNS="${IN_DNS:-$NET_CUR_DNS}"

    STATIC_TARGET_IP="$suggested_ip"
    STATIC_PREFIX="$IN_PREFIX"
    STATIC_GW="$IN_GW"
    STATIC_DNS="$IN_DNS"
    return 0
}

# -----------------------------------------------------------------------------
# CHE DO NHANH: DOI / DAT IP TINH CHO MAY CHU UBUNTU (NETPLAN) + CAP NHAT .env
# Cach dung: sudo bash setup.sh --ip
# -----------------------------------------------------------------------------
if [ "$MODE" = "--ip" ]; then
    echo -e "${CYAN}=================================================================${NC}"
    echo -e "${BOLD}      CAU HINH / DOI IP TINH (STATIC IP) CHO MAY CHU UBUNTU      ${NC}"
    echo -e "${CYAN}=================================================================${NC}"
    echo ""
    detect_network_defaults

    ENV_IP=""
    ENV_WEB_PORT="90"
    if [ -f ".env" ]; then
        ENV_IP="$(read_env_val .env SERVER_IP)"
        ENV_WEB_PORT="$(read_env_val .env WEB_PORT)"
        if [ -z "$ENV_WEB_PORT" ]; then
            ENV_WEB_PORT="90"
        fi
    fi

    echo -e "  Card mang chinh   : ${BOLD}${NET_IFACE:-khong tim thay}${NC}"
    if [ "$NET_IS_DHCP" = "y" ]; then
        echo -e "  IP Ubuntu hien tai: ${YELLOW}${NET_CUR_CIDR:-chua co} (DHCP - IP dong)${NC}"
    else
        echo -e "  IP Ubuntu hien tai: ${GREEN}${NET_CUR_CIDR:-chua co} (Static)${NC}"
    fi
    if [ -n "$ENV_IP" ]; then
        echo -e "  IP trong file .env: ${CYAN}${ENV_IP}${NC} (Cong Web: ${ENV_WEB_PORT})"
    fi
    echo -e "  Gateway hien tai  : ${NET_CUR_GW:-khong ro}"
    echo ""

    DEFAULT_TARGET_IP="$NET_CUR_IP"
    if is_valid_ipv4 "$ENV_IP"; then
        DEFAULT_TARGET_IP="$ENV_IP"
    fi

    read -r -p "  1. Nhap IP tinh moi cho Ubuntu [Mac dinh: ${DEFAULT_TARGET_IP}]: " IN_NEW_IP
    IN_NEW_IP="${IN_NEW_IP// /}"
    IN_NEW_IP="${IN_NEW_IP:-$DEFAULT_TARGET_IP}"
    if ! is_valid_ipv4 "$IN_NEW_IP"; then
        echo -e "${RED}[LOI] '${IN_NEW_IP}' khong phai dia chi IPv4 hop le (VD: 192.168.20.241).${NC}"
        exit 1
    fi

    if ! prompt_static_ip_details "$IN_NEW_IP" "$NET_CUR_IP"; then
        echo -e "${YELLOW}-> Da huy doi IP theo yeu cau.${NC}"
        exit 0
    fi

    # Cap nhat file .env neu co & restart nhe erp_backend neu SERVER_IP thay doi
    if [ -f ".env" ]; then
        if [ "$ENV_IP" != "$STATIC_TARGET_IP" ]; then
            upsert_env_key ".env" "SERVER_IP" "$STATIC_TARGET_IP"
            if [ "$ENV_WEB_PORT" = "80" ]; then
                upsert_env_key ".env" "FRONTEND_URL" "http://${STATIC_TARGET_IP}"
            else
                upsert_env_key ".env" "FRONTEND_URL" "http://${STATIC_TARGET_IP}:${ENV_WEB_PORT}"
            fi
            chmod 600 .env
            echo -e "${GREEN}  -> Da cap nhat SERVER_IP=${STATIC_TARGET_IP} trong file .env.${NC}"
            if docker compose version >/dev/null 2>&1; then
                docker compose up -d backend >/dev/null 2>&1 || true
            elif command -v docker-compose >/dev/null 2>&1; then
                docker-compose up -d backend >/dev/null 2>&1 || true
            fi
        fi
    fi

    apply_ubuntu_static_ip "$NET_IFACE" "$STATIC_TARGET_IP" "$STATIC_PREFIX" "$STATIC_GW" "$STATIC_DNS" "$ENV_WEB_PORT"
    exit $?
fi

# -----------------------------------------------------------------------------
# CHE DO NHANH: CAU HINH / CAP NHAT GMAIL SMTP KHONG CAN MO FILE .env
# Cach dung: sudo bash setup.sh --email
# -----------------------------------------------------------------------------
if [ "$MODE" = "--email" ]; then
    echo -e "${CYAN}=================================================================${NC}"
    echo -e "${BOLD}      CAU HINH EMAIL / GMAIL SMTP GUI THONG BAO TU DONG          ${NC}"
    echo -e "${CYAN}=================================================================${NC}"
    echo ""
    if [ ! -f ".env" ]; then
        echo -e "${RED}[LOI] Chua co file .env! Hay chay 'sudo bash setup.sh' truoc.${NC}"
        exit 1
    fi

    echo "  Luu y neu dung Gmail:"
    echo "   - Can bat Xac minh 2 buoc tren tai khoan Google"
    echo "   - Tao 'Mat khau ung dung' (App Password 16 ky tu) thay vi mat khau Gmail thuong."
    echo "   - De trong 'Email gui di' va bam Enter neu muon TAT tinh nang gui mail."
    echo ""

    read -r -p "  1. May chu SMTP Host [Mac dinh: smtp.gmail.com]: " IN_MAIL_HOST
    IN_MAIL_HOST="${IN_MAIL_HOST:-smtp.gmail.com}"

    read -r -p "  2. Cong SMTP Port [Mac dinh: 587]: " IN_MAIL_PORT
    IN_MAIL_PORT="${IN_MAIL_PORT:-587}"

    read -r -p "  3. Email gui di (VD: it.congty@gmail.com) [Bo trong de TAT]: " IN_MAIL_USER
    IN_MAIL_PASS=""
    if [ -n "$IN_MAIL_USER" ]; then
        read -r -s -p "  4. Mat khau ung dung (App Password 16 ky tu, khong hien khi go): " IN_MAIL_PASS
        echo ""
        # Bo khoang trang neu nguoi dung copy dang 'abcd efgh ijkl mnop'
        IN_MAIL_PASS="${IN_MAIL_PASS// /}"
    else
        IN_MAIL_HOST=""
    fi

    upsert_env_key ".env" "MAIL_HOST" "$IN_MAIL_HOST"
    upsert_env_key ".env" "MAIL_PORT" "$IN_MAIL_PORT"
    upsert_env_key ".env" "MAIL_USER" "$IN_MAIL_USER"
    upsert_env_key ".env" "MAIL_PASS" "$IN_MAIL_PASS"
    chmod 600 .env

    echo ""
    echo -e "${YELLOW}>>> Dang ap dung cau hinh Email moi vao Backend...${NC}"
    if docker compose version >/dev/null 2>&1; then
        docker compose up -d backend
    elif command -v docker-compose >/dev/null 2>&1; then
        docker-compose up -d backend
    else
        docker restart erp_backend >/dev/null 2>&1 || true
    fi

    if [ -n "$IN_MAIL_USER" ]; then
        echo -e "${GREEN}[OK] Da BAT gui Email bang tai khoan: ${IN_MAIL_USER} (${IN_MAIL_HOST}:${IN_MAIL_PORT})${NC}"
    else
        echo -e "${GREEN}[OK] Da TAT tinh nang gui Email tu dong.${NC}"
    fi
    exit 0
fi

echo -e "${CYAN}=================================================================${NC}"
echo -e "${BOLD}   CAI DAT TU DONG HE THONG ERP & QUAN LY TAI SAN IT (1-CLICK)   ${NC}"
echo -e "${CYAN}=================================================================${NC}"
echo ""

# Tu dong xu ly khoa apt/dpkg tren may chu Ubuntu moi cai (unattended-upgrades)
wait_for_apt_lock() {
    local lock_pids=""
    if command -v fuser >/dev/null 2>&1; then
        lock_pids="$(fuser /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/lib/apt/lists/lock 2>/dev/null | tr -s ' ' | xargs || true)"
    fi

    if [ -z "$lock_pids" ]; then
        return 0
    fi

    local holder_info
    holder_info="$(ps -o pid=,comm= -p $lock_pids 2>/dev/null | tr '\n' '; ' || echo "$lock_pids")"
    echo -e "  ${YELLOW}-> Phat hien apt dang bi khoa boi: ${holder_info}${NC}"

    # Neu la tien trinh cap nhat nen tu dong (unattended-upgrade) cua Ubuntu moi cai -> dung mem (SIGTERM) de no xong goi hien tai va nha khoa ngay
    if echo "$holder_info" | grep -q "unattended-upgr"; then
        echo "  -> Dang tam dung cap nhat nen Ubuntu (unattended-upgrades) de cai Docker ngay..."
        systemctl stop apt-daily.timer apt-daily-upgrade.timer 2>/dev/null || true
        systemctl stop unattended-upgrades apt-daily.service apt-daily-upgrade.service 2>/dev/null || true
    fi

    local waited=0
    while command -v fuser >/dev/null 2>&1 && fuser /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/lib/apt/lists/lock >/dev/null 2>&1; do
        printf "."
        sleep 2
        waited=$((waited + 2))
        if [ "$waited" -ge 45 ]; then
            echo ""
            echo -e "  ${YELLOW}-> Tien trinh nen van chua nha khoa sau 45s. Kiem tra bang: ps -fp ${lock_pids}${NC}"
            break
        fi
    done
    if [ "$waited" -gt 0 ]; then
        echo ""
    fi
    return 0
}

# -----------------------------------------------------------------------------
# BUOC 1: KIEM TRA & TU CAI DAT DOCKER + DOCKER COMPOSE (CHO MAY CHU TRANG)
# -----------------------------------------------------------------------------
echo -e "${YELLOW}[1/6] Kiem tra Docker & Docker Compose...${NC}"
if ! command -v docker >/dev/null 2>&1; then
    echo "  -> May chu chua co Docker. Dang tu dong cai dat Docker (vui long doi 1-2 phut)..."
    wait_for_apt_lock
    DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 update -qq
    DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 install -y -qq ca-certificates curl gnupg lsb-release openssl
    wait_for_apt_lock
    if curl -fsSL https://get.docker.com | sh; then
        echo -e "  ${GREEN}-> Da cai dat Docker thanh cong!${NC}"
    else
        echo "  -> Chuyen sang cai docker.io tu kho Ubuntu..."
        wait_for_apt_lock
        DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 install -y -qq docker.io docker-compose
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
    wait_for_apt_lock
    DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 update -qq
    DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 install -y -qq docker-compose-plugin || \
    DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 install -y -qq docker-compose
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

# Doc file .env an toan theo tung dong (KHONG dung 'source .env' de tranh loi khoang trang nhu APP_TITLE=tech ERP hoac ky tu dac biet &, $, !)
load_env_file() {
    local env_file="$1"
    [ -f "$env_file" ] || return 0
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

detect_network_defaults
AUTO_IP="${NET_CUR_IP:-$(hostname -I 2>/dev/null | awk '{print $1}')}"
[ -z "$AUTO_IP" ] && AUTO_IP="127.0.0.1"
AUTO_PUBLIC_IP=""
if command -v curl >/dev/null 2>&1; then
    AUTO_PUBLIC_IP="$(curl -4 -fsS --max-time 3 https://api.ipify.org 2>/dev/null || true)"
fi

WANT_STATIC_IP="n"
STATIC_TARGET_IP=""
STATIC_PREFIX="${NET_CUR_PREFIX:-24}"
STATIC_GW="${NET_CUR_GW:-}"
STATIC_DNS="${NET_CUR_DNS:-8.8.8.8,1.1.1.1}"

# -----------------------------------------------------------------------------
# BUOC 2: PHAT HIEN MAY CHU CU (DA CO .env HOAC backend/.env) HAY MAY CHU MOI
# -----------------------------------------------------------------------------
NEED_WIZARD="y"

if [ "$MODE" = "--reconfig" ]; then
    if [ -f ".env" ]; then
        BACKUP_NAME=".env.backup.$(date +%Y%m%d_%H%M%S)"
        cp .env "$BACKUP_NAME"
        echo -e "${YELLOW}[2/6] Che do cau hinh lai (--reconfig). Da sao luu .env cu -> ${BACKUP_NAME}${NC}"
    fi
    NEED_WIZARD="y"
elif [ -f ".env" ]; then
    echo -e "${GREEN}[2/6] Phat hien file cau hinh .env co san -> Giu nguyen, KHONG can khai bao lai!${NC}"
    echo "      (Neu muon cau hinh Gmail: sudo bash setup.sh --email | Cau hinh lai het: sudo bash setup.sh --reconfig)"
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

    read -r -p "  2. Dia chi IP may chu (hoac ten mien neu co) [Tu do: $AUTO_IP]: " IN_IP
    IN_IP="${IN_IP// /}"
    IN_IP="${IN_IP:-$AUTO_IP}"

    read -r -p "  3. Cong truy cap Web [Mac dinh: 90]: " IN_WEB_PORT
    IN_WEB_PORT="${IN_WEB_PORT// /}"
    if [[ "$IN_WEB_PORT" =~ ^[0-9]+$ ]] && [ "$IN_WEB_PORT" -ge 1 ] && [ "$IN_WEB_PORT" -le 65535 ]; then
        WEB_PORT="$IN_WEB_PORT"
    else
        WEB_PORT="90"
    fi

    API_PORT="3000"
    DEPLOYMENT_MODE="lan"
    if [[ "$IN_IP" =~ ^https?:// ]]; then
        FRONTEND_URL="${IN_IP%/}"
        SERVER_IP="$(echo "$FRONTEND_URL" | sed -E 's#^https?://##; s#/.*$##; s#:[0-9]+$##')"
        [[ "$FRONTEND_URL" =~ ^https:// ]] && DEPLOYMENT_MODE="vps"
    else
        SERVER_IP="${IN_IP%%:*}"
        if [ "$WEB_PORT" = "80" ]; then
            FRONTEND_URL="http://${SERVER_IP}"
        else
            FRONTEND_URL="http://${SERVER_IP}:${WEB_PORT}"
        fi
    fi

    # Neu nguoi dung nhap IPv4 tinh (khac IP hien tai hoac may dang dung DHCP) -> hoi tu dong cau hinh Netplan cho Ubuntu
    if [ -n "$NET_IFACE" ] && is_valid_ipv4 "$SERVER_IP" && [ "$SERVER_IP" != "127.0.0.1" ] && [ "$SERVER_IP" != "$AUTO_PUBLIC_IP" ]; then
        if [ "$SERVER_IP" != "$NET_CUR_IP" ]; then
            echo ""
            echo -e "  ${YELLOW}-> Phat hien IP ban nhap (${SERVER_IP}) KHAC IP hien tai cua card mang ${NET_IFACE} (${NET_CUR_IP:-chua co}).${NC}"
            read -r -p "     Ban co muon TU DONG doi IP tinh Ubuntu (${NET_IFACE}) sang ${SERVER_IP} sau khi cai xong khong? [Y/n]: " ASK_SET_STATIC
            ASK_SET_STATIC="${ASK_SET_STATIC:-Y}"
            if [[ "$ASK_SET_STATIC" =~ ^[Yy]$ ]]; then
                if prompt_static_ip_details "$SERVER_IP" "$NET_CUR_IP"; then
                    WANT_STATIC_IP="y"
                    echo -e "     ${GREEN}-> Da ghi nhan! Se tu dong ap dung IP tinh ${STATIC_TARGET_IP}/${STATIC_PREFIX} ngay sau khi Docker chay xong.${NC}"
                fi
            fi
        elif [ "$NET_IS_DHCP" = "y" ]; then
            echo ""
            echo -e "  ${YELLOW}-> Card mang ${NET_IFACE} dang dung IP dong (DHCP: ${NET_CUR_IP}).${NC}"
            read -r -p "     Ban co muon CO DINH thanh IP tinh ${NET_CUR_IP} de tranh bi doi IP khi mat dien khong? [y/N]: " ASK_LOCK_STATIC
            if [[ "$ASK_LOCK_STATIC" =~ ^[Yy]$ ]]; then
                if prompt_static_ip_details "$NET_CUR_IP" "$NET_CUR_IP"; then
                    WANT_STATIC_IP="y"
                    echo -e "     ${GREEN}-> Da ghi nhan! Se tu dong co dinh IP tinh ${STATIC_TARGET_IP}/${STATIC_PREFIX} sau khi cai xong.${NC}"
                fi
            fi
        fi
    fi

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

    echo ""
    MAIL_HOST=""
    MAIL_PORT="587"
    MAIL_USER=""
    MAIL_PASS=""
    read -r -p "  7. Ban co muon cau hinh Gmail/SMTP gui thong bao ngay bay gio khong? [y/N]: " SETUP_MAIL
    if [[ "$SETUP_MAIL" =~ ^[Yy]$ ]]; then
        echo "     (Luu y: Neu dung Gmail, hay nhap 'Mat khau ung dung' 16 ky tu cua Google)"
        read -r -p "     - SMTP Host [Mac dinh: smtp.gmail.com]: " IN_MAIL_HOST
        MAIL_HOST="${IN_MAIL_HOST:-smtp.gmail.com}"
        read -r -p "     - SMTP Port [Mac dinh: 587]: " IN_MAIL_PORT
        MAIL_PORT="${IN_MAIL_PORT:-587}"
        read -r -p "     - Email gui di (VD: it.congty@gmail.com): " MAIL_USER
        if [ -n "$MAIL_USER" ]; then
            read -r -s -p "     - Mat khau ung dung (App Password, khong hien khi go): " MAIL_PASS
            echo ""
            MAIL_PASS="${MAIL_PASS// /}"
        fi
    else
        echo "     -> Bo qua cau hinh Email (co the bat bat cu luc nao bang: sudo bash setup.sh --email)"
    fi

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

DEPLOYMENT_MODE=${DEPLOYMENT_MODE}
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

MAIL_HOST=${MAIL_HOST}
MAIL_PORT=${MAIL_PORT}
MAIL_USER=${MAIL_USER}
MAIL_PASS=${MAIL_PASS}
EOF
    chmod 600 .env
    echo -e "  ${GREEN}-> Da tao file .env thanh cong!${NC}"
else
    echo -e "${YELLOW}[3/6] Dang nap bien moi truong tu .env...${NC}"
fi

load_env_file ".env"

mkdir -p backend/uploads backups

# -----------------------------------------------------------------------------
# BUOC 4: TU DONG MO CONG TUONG LUA (UFW / FIREWALLD / IPTABLES) THEO CONG DA CHON
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[4/6] Tu dong mo cong tuong lua Ubuntu (${WEB_PORT:-90} & ${API_PORT:-3000})...${NC}"
open_firewall_ports() {
    local web_port="${1:-90}"
    local api_port="${2:-3000}"

    if command -v ufw >/dev/null 2>&1; then
        local ssh_port=""
        if [ -n "${SSH_CONNECTION:-}" ]; then
            ssh_port="$(echo "$SSH_CONNECTION" | awk '{print $4}')"
        fi
        [ -z "$ssh_port" ] && ssh_port="$(grep -E '^[[:space:]]*Port[[:space:]]+[0-9]+' /etc/ssh/sshd_config 2>/dev/null | awk '{print $2}' | tail -n 1)"
        [ -z "$ssh_port" ] && ssh_port="22"

        ufw allow "${ssh_port}/tcp" >/dev/null 2>&1 || true
        ufw allow "${web_port}/tcp" comment "ERP Web" >/dev/null 2>&1 || ufw allow "${web_port}/tcp" >/dev/null 2>&1 || true
        ufw allow "${api_port}/tcp" comment "ERP Agent API" >/dev/null 2>&1 || ufw allow "${api_port}/tcp" >/dev/null 2>&1 || true

        if ufw status 2>/dev/null | grep -q "Status: active"; then
            ufw reload >/dev/null 2>&1 || true
            echo -e "  ${GREEN}-> [UFW] Da tu dong mo cong ${web_port}/tcp (Web) va ${api_port}/tcp (Agent API)!${NC}"
        else
            echo -e "  ${GREEN}-> [UFW] Da khai bao san quy tac mo cong ${web_port}/tcp (Web), ${api_port}/tcp (API) va SSH ${ssh_port}/tcp.${NC}"
            echo "     (UFW hien dang tat nen LAN truy cap duoc ngay; neu sau nay bat UFW, cong nay da duoc mo san.)"
        fi
        return 0
    fi

    if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld 2>/dev/null; then
        firewall-cmd --permanent --add-port="${web_port}/tcp" >/dev/null 2>&1 || true
        firewall-cmd --permanent --add-port="${api_port}/tcp" >/dev/null 2>&1 || true
        firewall-cmd --reload >/dev/null 2>&1 || true
        echo -e "  ${GREEN}-> [firewalld] Da tu dong mo cong ${web_port}/tcp (Web) va ${api_port}/tcp (Agent API)!${NC}"
        return 0
    fi

    if command -v iptables >/dev/null 2>&1; then
        iptables -C INPUT -p tcp --dport "$web_port" -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport "$web_port" -j ACCEPT 2>/dev/null || true
        iptables -C INPUT -p tcp --dport "$api_port" -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport "$api_port" -j ACCEPT 2>/dev/null || true
        echo -e "  ${GREEN}-> [iptables] Da tu dong mo cong ${web_port}/tcp (Web) va ${api_port}/tcp (Agent API)!${NC}"
        return 0
    fi

    echo "  -> Khong phat hien tuong lua chan cong, he thong san sang truy cap."
}

open_firewall_ports "${WEB_PORT:-90}" "${API_PORT:-3000}"

# -----------------------------------------------------------------------------
# BUOC 5: DON CONTAINER CU & BUILD / KHOI CHAY DOCKER
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[5/6] Dang build va khoi chay he thong (lan dau mat khoang 2-4 phut)...${NC}"
docker rm -f towa_backend towa_fontend erp_backend erp_frontend erp_camera 2>/dev/null || true

$COMPOSE_CMD up -d --build

# Tu dong don image cu (<none>) va build cache qua 7 ngay de tranh day o dia (KHONG xoa volume DB)
docker image prune -f >/dev/null 2>&1 || true
docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true

# Tu dong cai lich don rac Docker + Ubuntu moi Chu nhat luc 03:00 sang (khong cham vao DB/uploads/backups)
if [ -f "scripts/cleanup_disk.sh" ]; then
    bash scripts/cleanup_disk.sh --install-cron || true
fi

# -----------------------------------------------------------------------------
# BUOC 6: KIEM TRA SUC KHOE DICH VU & HIEN THI KET QUA
# -----------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[6/6] Dang cho Backend ket noi Database va san sang...${NC}"
READY=0
for i in $(seq 1 30); do
    if command -v curl >/dev/null 2>&1; then
        if curl -fsS "http://127.0.0.1:${API_PORT:-3000}/api/system/branding" >/dev/null 2>&1; then
            READY=1
            break
        fi
    elif command -v wget >/dev/null 2>&1; then
        if wget -qO- "http://127.0.0.1:${API_PORT:-3000}/api/system/branding" >/dev/null 2>&1; then
            READY=1
            break
        fi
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
if [ -n "${MAIL_USER:-}" ]; then
    echo -e "  - Email gui thong bao  : ${BOLD}${MAIL_USER} (${MAIL_HOST})${NC}"
else
    echo -e "  - Email gui thong bao  : Chua bat (chay 'sudo bash setup.sh --email' de bat sau)"
fi
if [ "$NEED_WIZARD" = "y" ]; then
    echo -e "  - Tai khoan Admin      : ${BOLD}${ADMIN_EMAIL:-admin@erp.local}${NC} (hoac Ma NV: ${BOLD}ADMIN-01${NC})"
    echo -e "  - Mat khau mac dinh    : ${BOLD}${ADMIN_PASSWORD:-Admin@123}${NC}"
fi
echo ""
echo -e "${CYAN}BUOC TIEP THEO CHO MAY TRAM (WINDOWS / UBUNTU):${NC}"
echo "  1. Dang nhap Web ERP -> Vao muc 'May tinh & Server'"
echo "  2. Bam nut 'Bo cai Agent' -> Tai ve chay tren may con."
echo "     (He thong da TU DONG nhung san IP ${SERVER_IP} va ma bao mat!)"
echo ""
echo -e "${CYAN}LENH HUU ICH:${NC}"
echo "  - Cap nhat code : git pull && sudo bash scripts/deploy.sh"
echo "  - Doi IP tinh   : sudo bash setup.sh --ip"
echo "  - Cau hinh Mail : sudo bash setup.sh --email"
echo "  - Sao luu DB    : sudo bash scripts/backup_db.sh"
echo "  - Khoi phuc DB  : sudo bash scripts/restore_db.sh backups/<ten_file>.sql"
echo "  - Don rac o dia : sudo bash scripts/cleanup_disk.sh (tu dong chay Chu nhat 03:00)"
echo "  - Huong dan     : HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md"
echo ""

# Ap dung IP tinh Ubuntu (Netplan) O BUOC CUOI CUNG sau khi Docker da tai & chay xong (khong lam ngat SSH giua chung!)
if [ "$WANT_STATIC_IP" = "y" ] && [ -n "$STATIC_TARGET_IP" ]; then
    echo -e "${CYAN}=================================================================${NC}"
    echo -e "${BOLD}   AP DUNG IP TINH UBUNTU (NETPLAN): ${STATIC_TARGET_IP}/${STATIC_PREFIX}${NC}"
    echo -e "${CYAN}=================================================================${NC}"
    apply_ubuntu_static_ip "$NET_IFACE" "$STATIC_TARGET_IP" "$STATIC_PREFIX" "$STATIC_GW" "$STATIC_DNS" "${WEB_PORT:-90}" || true
    echo ""
fi
