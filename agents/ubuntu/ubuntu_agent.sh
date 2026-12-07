#!/usr/bin/env bash
# =============================================================================
# TOWA ITAM AGENT FOR UBUNTU / DEBIAN LINUX (V3.20)
# Hỗ trợ: Ubuntu 16.04 / 18.04 / 20.04 / 22.04 / 24.04 & Debian (Desktop & Server)
# Cách chạy:
#   chmod +x ubuntu_agent.sh
#   sudo ./ubuntu_agent.sh   (Khuyên dùng sudo để lấy được Serial BIOS & chi tiết khe RAM)
# =============================================================================

export SERVER_URL="http://192.168.20.17:90"
export SERVER_IP="192.168.20.17"
export SERVER_PORT="3000"
export WEB_PORT="90"
export IS_DEV_MODE="false"
export AGENT_SECRET_KEY="@Towa2026!#Secure_Agent_998811_AbCdEf"

# Doc cau hinh dong tu /opt/towa-itam/agent.conf (hoac ./agent.conf) - khong mat khi auto-update
for _cf in "/opt/towa-itam/agent.conf" "$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd)/agent.conf"; do
    if [ -f "$_cf" ]; then
        while IFS='=' read -r _k _v; do
            _k="$(echo "$_k" | tr -d '\r' | xargs)"
            _v="$(echo "$_v" | tr -d '\r' | xargs)"
            case "$_k" in
                SERVER_URL) [ -n "$_v" ] && export SERVER_URL="${_v%/}" ;;
                SERVER_IP) [ -n "$_v" ] && export SERVER_IP="$_v" ;;
                API_PORT) export SERVER_PORT="$_v" ;;
                WEB_PORT) [ -n "$_v" ] && export WEB_PORT="$_v" ;;
                AGENT_SECRET_KEY) [ -n "$_v" ] && export AGENT_SECRET_KEY="$_v" ;;
            esac
        done < "$_cf"
        break
    fi
done

if ! command -v python3 >/dev/null 2>&1; then
    echo "[ERROR] May chua cai python3. Vui long chay: sudo apt-get update && sudo apt-get install -y python3"
    exit 1
fi

python3 - << 'EOF'
import os
import re
import sys
import glob
import json
import time
import math
import socket
import struct
import random
import subprocess
import urllib.request
import urllib.error
from datetime import datetime

SERVER_URL = os.environ.get("SERVER_URL", "http://192.168.20.17:90").rstrip("/")
SERVER_IP = os.environ.get("SERVER_IP", "192.168.20.17")
SERVER_PORT = os.environ.get("SERVER_PORT", "3000").strip()
WEB_PORT = os.environ.get("WEB_PORT", "90").strip()
IS_DEV_MODE = os.environ.get("IS_DEV_MODE", "false").lower() == "true"
AGENT_SECRET_KEY = os.environ.get("AGENT_SECRET_KEY", "@Towa2026!#Secure_Agent_998811_AbCdEf")

if IS_DEV_MODE:
    BASE_URL = "http://127.0.0.1:3000"
    CANDIDATE_URLS = [f"{BASE_URL}/api/assets/sync"]
else:
    BASE_URL = SERVER_URL or f"http://{SERVER_IP}:{WEB_PORT}"
    CANDIDATE_URLS = [f"{BASE_URL}/api/assets/sync"]
    if not BASE_URL.lower().startswith("https://") and SERVER_IP:
        if SERVER_PORT:
            u_api = f"http://{SERVER_IP}:{SERVER_PORT}/api/assets/sync"
            if u_api not in CANDIDATE_URLS:
                CANDIDATE_URLS.append(u_api)
        if WEB_PORT:
            u_web = f"http://{SERVER_IP}:{WEB_PORT}/api/assets/sync"
            if u_web not in CANDIDATE_URLS:
                CANDIDATE_URLS.append(u_web)
API_URL = CANDIDATE_URLS[0]

VENDOR_LOOKUP = {
    "046D": "Logitech", "413C": "Dell", "03F0": "HP", "17EF": "Lenovo",
    "045E": "Microsoft", "1532": "Razer", "1B1C": "Corsair", "1038": "SteelSeries",
    "0B05": "ASUS", "093A": "Pixart", "05AC": "Apple", "258A": "Sino wealth",
    "18F8": "Rapoo", "09DA": "A4Tech", "24AE": "Rapoo", "04F2": "Chicony",
    "0461": "Primax", "04CA": "Lite-On"
}

def run_cmd(cmd):
    try:
        out = subprocess.check_output(cmd, shell=True, stderr=subprocess.DEVNULL, timeout=15)
        return out.decode("utf-8", errors="ignore").strip()
    except Exception:
        return ""

def read_file(path):
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            return f.read().strip()
    except Exception:
        return ""

print("--- KHOI DONG TOWA UBUNTU/LINUX AGENT V3.20 ---")

# 1. He thong co ban (DMI / BIOS / OS / CPU)
print("[1/7] Quet thong tin he thong co ban...", end="", flush=True)
hostname = socket.gethostname().upper().strip()

serial_number = read_file("/sys/class/dmi/id/product_serial")
if not serial_number or serial_number.lower() in ("none", "to be filled by o.e.m.", "default string"):
    dm_serial = run_cmd("dmidecode -s system-serial-number")
    if dm_serial and "permission denied" not in dm_serial.lower():
        serial_number = dm_serial.splitlines()[0].strip()
if not serial_number:
    serial_number = "N/A"

manufacturer = read_file("/sys/class/dmi/id/sys_vendor") or "Linux PC"
model = read_file("/sys/class/dmi/id/product_name") or "Ubuntu Workstation"

# Phan loai PC / LAPTOP / SERVER
chassis_type = read_file("/sys/class/dmi/id/chassis_type")
device_type = "PC"
if chassis_type in ("8", "9", "10", "11", "14", "30", "31", "32"):
    device_type = "LAPTOP"
elif chassis_type in ("17", "23", "28", "29"):
    device_type = "SERVER"

# OS Info
os_name = "Ubuntu Linux"
os_version = ""
os_release = read_file("/etc/os-release")
for line in os_release.splitlines():
    if line.startswith("PRETTY_NAME="):
        os_name = line.split("=", 1)[1].strip('"')
    elif line.startswith("VERSION_ID="):
        os_version = line.split("=", 1)[1].strip('"')
if not os_version:
    os_version = run_cmd("uname -r")

# Current User
current_user = os.environ.get("SUDO_USER") or run_cmd("logname")
if not current_user:
    who_out = run_cmd("who | head -n 1 | awk '{print $1}'")
    current_user = who_out or os.environ.get("USER") or "root"

# CPU Info
cpu_name = ""
cpuinfo = read_file("/proc/cpuinfo")
for line in cpuinfo.splitlines():
    if "model name" in line.lower():
        cpu_name = line.split(":", 1)[1].strip()
        break
if not cpu_name:
    cpu_name = run_cmd("lscpu | grep 'Model name' | cut -d ':' -f2").strip() or "Linux CPU"
print(" OK")

# 2. Mang (Active IP & MAC)
print("[2/7] Quet card mang Active...", end="", flush=True)
final_ip = "127.0.0.1"
final_mac = ""
route_out = run_cmd("ip route get 8.8.8.8 2>/dev/null || ip route show default 2>/dev/null")
iface_match = re.search(r"\bdev\s+(\S+)", route_out)
src_match = re.search(r"\bsrc\s+(\d+\.\d+\.\d+\.\d+)", route_out)

if iface_match:
    iface = iface_match.group(1)
    final_mac = read_file(f"/sys/class/net/{iface}/address").upper()
    if src_match:
        final_ip = src_match.group(1)
    else:
        ip_out = run_cmd(f"ip -4 addr show dev {iface}")
        m_ip = re.search(r"inet\s+(\d+\.\d+\.\d+\.\d+)", ip_out)
        if m_ip:
            final_ip = m_ip.group(1)
print(f" OK ({final_ip})")

# 3. RAM
print("[3/7] Quet RAM...", end="", flush=True)
ram_gb = 0
meminfo = read_file("/proc/meminfo")
for line in meminfo.splitlines():
    if line.startswith("MemTotal:"):
        kb = int(re.findall(r"\d+", line)[0])
        ram_gb = round(kb / (1024 * 1024))
        break

ram_details = []
detected_ram_type = ""
sum_stick_gb = 0
dmi_mem = run_cmd("dmidecode -t memory")
if dmi_mem and "Memory Device" in dmi_mem:
    for block in dmi_mem.split("Memory Device")[1:]:
        size_m = re.search(r"^\s*Size:\s*(.+)$", block, re.M)
        if not size_m:
            continue
        size_val = size_m.group(1).strip()
        if "No Module" in size_val or "Not Installed" in size_val:
            continue
        # Chuyen MB -> GB neu can
        cap_str = size_val
        stick_gb = 0
        m_mb = re.match(r"^(\d+)\s*MB", size_val, re.I)
        if m_mb:
            stick_gb = round(int(m_mb.group(1)) / 1024)
            cap_str = f"{stick_gb}GB"
        else:
            m_gb = re.match(r"^(\d+)\s*GB", size_val, re.I)
            if m_gb:
                stick_gb = int(m_gb.group(1))
                cap_str = f"{stick_gb}GB"
        sum_stick_gb += stick_gb

        slot_m = re.search(r"^\s*Locator:\s*(.+)$", block, re.M)
        type_m = re.search(r"^\s*Type:\s*(.+)$", block, re.M)
        speed_m = re.search(r"^\s*Configured Memory Speed:\s*(\d+\s*(?:MT/s|MHz))", block, re.M) or re.search(r"^\s*Speed:\s*(\d+\s*(?:MT/s|MHz))", block, re.M)
        mfg_m = re.search(r"^\s*Manufacturer:\s*(.+)$", block, re.M)
        part_m = re.search(r"^\s*Part Number:\s*(.+)$", block, re.M)

        ddr_t = type_m.group(1).strip() if type_m else ""
        if ddr_t.lower() in ("unknown", "other", "ram"):
            ddr_t = ""
        if ddr_t and not detected_ram_type:
            detected_ram_type = ddr_t

        spd_raw = speed_m.group(1).strip().replace(" ", "").replace("MT/s", "MHz") if speed_m else ""
        spd_display = f"{ddr_t} {spd_raw}".strip() if (ddr_t or spd_raw) else "Unknown"
        mfg_str = mfg_m.group(1).strip() if mfg_m else "Generic RAM"
        part_str = part_m.group(1).strip() if part_m else ""
        if part_str and part_str.lower() not in ("unknown", "not specified", "none"):
            mfg_str = f"{mfg_str} ({part_str})"

        ram_details.append({
            "Slot": slot_m.group(1).strip() if slot_m else "Slot",
            "Capacity": cap_str,
            "Type": ddr_t or "DDR",
            "Speed": spd_display,
            "Manufacturer": mfg_str,
            "PartNumber": part_str
        })

if sum_stick_gb > 0:
    ram_gb = sum_stick_gb
print(f" OK ({ram_gb}GB {detected_ram_type})".rstrip())

# 4. GPU
print("[4/7] Quet GPU...", end="", flush=True)
gpu_list = []
lspci_out = run_cmd("lspci | grep -iE 'vga|3d|display'")
for line in lspci_out.splitlines():
    parts = line.split(":", 2)
    gpu_name = parts[2].strip() if len(parts) >= 3 else line.strip()
    gpu_list.append({
        "Name": gpu_name,
        "VRAM": "N/A",
        "DriverVersion": "Linux Kernel Driver"
    })
print(" OK")

# 5. Ngoai vi (Chuot / Phim USB)
print("[5/7] Quet Chuot / Ban phim...", end="", flush=True)
peripheral_list = []
input_devs = read_file("/proc/bus/input/devices")
for block in input_devs.split("\n\n"):
    name_m = re.search(r'N: Name="([^"]+)"', block)
    phys_m = re.search(r'P: Phys=([^\s]+)', block)
    vendor_m = re.search(r'I: Bus=[0-9a-fA-F]+ Vendor=([0-9a-fA-F]{4}) Product=([0-9a-fA-F]{4})', block)
    handlers_m = re.search(r'H: Handlers=(.+)', block)
    if not name_m or not handlers_m:
        continue
    dev_name = name_m.group(1).strip()
    handlers = handlers_m.group(1)

    if any(ignore in dev_name.lower() for ignore in ("power button", "sleep button", "video bus", "lid switch", "hda ", "virtual", "acpi", "wmi", "touchpad")):
        continue

    dev_type = None
    if "mouse" in handlers or "mouse" in dev_name.lower():
        dev_type = "Mouse"
    elif "kbd" in handlers and ("keyboard" in dev_name.lower() or (phys_m and "usb" in phys_m.group(1).lower())):
        dev_type = "Keyboard"

    if dev_type:
        vid = vendor_m.group(1).upper() if vendor_m else ""
        pid = vendor_m.group(2).upper() if vendor_m else ""
        brand = VENDOR_LOOKUP.get(vid, "Unknown")
        conn = "USB" if (phys_m and "usb" in phys_m.group(1).lower()) else "Built-in/Other"
        dev_id = f"USB\\VID_{vid}&PID_{pid}" if vid else dev_name
        if not any(p["Id"] == dev_id and p["Type"] == dev_type for p in peripheral_list):
            peripheral_list.append({
                "Name": dev_name,
                "Type": dev_type,
                "Brand": brand,
                "Connection": conn,
                "Id": dev_id
            })
print(" OK")

# 6. O cung & Man hinh (Chan doan 100% phan cung S.M.A.R.T qua smartctl - khong dung Kernel Log)
print("[6/7] Quet O cung & Man hinh...", end="", flush=True)
disk_list = []
disk_smart_alerts = []
any_disk_critical = False
any_disk_smart_warn = False

lsblk_json = run_cmd("lsblk -J -b -d -o NAME,MODEL,SIZE,ROTA,TRAN,SERIAL,TYPE")
if lsblk_json:
    try:
        parsed_blk = json.loads(lsblk_json)
        idx = 0
        for d in parsed_blk.get("blockdevices", []):
            dev_name = str(d.get("name", ""))
            if d.get("type") != "disk" or dev_name.startswith(("loop", "ram", "sr", "zram")):
                continue
            size_bytes = int(d.get("size") or 0)
            size_gb = round(size_bytes / (1024 ** 3))
            if size_gb <= 0:
                continue
            rota = d.get("rota")
            is_ssd = (rota is False or str(rota) == "0" or "nvme" in dev_name)
            d_model = (d.get("model") or dev_name or "Linux Disk").strip()

            # Chan doan S.M.A.R.T phan cung qua smartctl (neu co cai smartmontools)
            temp_c = None
            wear_pct = None
            life_pct = None
            poh = None
            power_cycles = None
            realloc_cnt = 0
            pending_cnt = 0
            uncorr_cnt = 0
            rep_uncorr_cnt = 0
            crc_cnt = 0
            spin_retry_cnt = 0
            predict_fail = False
            smart_supported = False
            smart_source = "lsblk-Basic"
            d_issues = []
            d_status = "GOOD"

            smart_raw = run_cmd(f"smartctl -A -H -j /dev/{dev_name} 2>/dev/null")
            if smart_raw:
                try:
                    sj = json.loads(smart_raw)
                    if sj.get("smart_status") or sj.get("ata_smart_attributes") or sj.get("nvme_smart_health_information_log"):
                        smart_supported = True
                        smart_source = "smartctl"
                    if sj.get("smart_status", {}).get("passed") is False:
                        predict_fail = True
                        d_status = "CRITICAL"
                        d_issues.append("Firmware S.M.A.R.T bao FAILED - O cung sap hong, can sao luu du lieu ngay!")
                    if isinstance(sj.get("temperature", {}).get("current"), (int, float)):
                        temp_c = int(sj["temperature"]["current"])
                    if isinstance(sj.get("power_on_time", {}).get("hours"), (int, float)):
                        poh = int(sj["power_on_time"]["hours"])
                    if isinstance(sj.get("power_cycle_count"), int):
                        power_cycles = int(sj["power_cycle_count"])

                    # NVMe SMART log
                    nvme_log = sj.get("nvme_smart_health_information_log")
                    if isinstance(nvme_log, dict):
                        if "percentage_used" in nvme_log:
                            wear_pct = int(nvme_log["percentage_used"])
                            life_pct = max(0, 100 - wear_pct)
                        if "media_errors" in nvme_log:
                            uncorr_cnt = int(nvme_log["media_errors"])
                        if power_cycles is None and isinstance(nvme_log.get("power_cycles"), int):
                            power_cycles = int(nvme_log["power_cycles"])
                        if temp_c is None and isinstance(nvme_log.get("temperature"), (int, float)):
                            temp_c = int(nvme_log["temperature"])

                    # SATA/ATA SMART attributes
                    ata_table = sj.get("ata_smart_attributes", {}).get("table", [])
                    for attr in ata_table:
                        aid = attr.get("id")
                        aval = attr.get("value")
                        araw = attr.get("raw", {}).get("value")
                        if aid == 5 and isinstance(araw, int):
                            realloc_cnt = araw
                        elif aid == 10 and isinstance(araw, int):
                            spin_retry_cnt = araw
                        elif aid == 12 and power_cycles is None and isinstance(araw, int):
                            power_cycles = araw
                        elif aid == 187 and isinstance(araw, int):
                            rep_uncorr_cnt = araw
                        elif aid == 197 and isinstance(araw, int):
                            pending_cnt = araw
                        elif aid == 198 and isinstance(araw, int):
                            uncorr_cnt = araw
                        elif aid == 199 and isinstance(araw, int):
                            crc_cnt = araw
                        elif aid == 9 and poh is None and isinstance(araw, int):
                            poh = araw
                        elif aid in (194, 190) and temp_c is None and isinstance(araw, int):
                            t_lo = araw & 0xFF
                            if 5 < t_lo < 110:
                                temp_c = t_lo
                        elif aid in (231, 233, 202, 169) and life_pct is None and isinstance(aval, int) and 0 < aval <= 100:
                            life_pct = aval
                            wear_pct = 100 - aval
                except Exception:
                    pass

            total_uncorr = uncorr_cnt + rep_uncorr_cnt

            # Danh gia 100% theo chi so phan cung S.M.A.R.T
            if realloc_cnt > 0:
                d_status = "CRITICAL" if realloc_cnt >= 10 else ("WARNING" if d_status != "CRITICAL" else d_status)
                d_issues.append(f"Phat hien {realloc_cnt} Bad Sector vat ly da thay the (S.M.A.R.T ID 05)")
            if pending_cnt > 0:
                d_status = "CRITICAL"
                d_issues.append(f"Co {pending_cnt} Sector loi doc dang cho xu ly (Pending Sector ID C5)")
            if total_uncorr > 0:
                d_status = "CRITICAL"
                d_issues.append(f"Co {total_uncorr} loi Sector khong the phuc hoi (Uncorrectable / Media Errors)")
            if spin_retry_cnt > 0:
                if d_status != "CRITICAL":
                    d_status = "WARNING"
                d_issues.append(f"Mo-to quay dia co {spin_retry_cnt} lan thu lai khoi dong (Spin Retry ID 0A)")
            if crc_cnt >= 10:
                if d_status != "CRITICAL":
                    d_status = "WARNING"
                d_issues.append(f"Loi cap SATA / cong Mainboard (CRC ID C7: {crc_cnt} lan)")
            if life_pct is not None and life_pct <= 20:
                d_status = "CRITICAL"
                d_issues.append(f"SSD sap het tuoi tho NAND (Con {life_pct}%, hao mon {wear_pct}%) - Can thay o moi!")
            elif life_pct is not None and life_pct <= 50:
                if d_status != "CRITICAL":
                    d_status = "WARNING"
                d_issues.append(f"SSD da hao mon {wear_pct}% (Tuoi tho NAND con {life_pct}%)")
            if temp_c is not None and temp_c >= 65:
                d_status = "CRITICAL"
                d_issues.append(f"Nhiet do o cung qua cao ({temp_c}C) - Kiem tra tan nhiet ngay!")
            elif temp_c is not None and temp_c >= 55:
                if d_status != "CRITICAL":
                    d_status = "WARNING"
                d_issues.append(f"Nhiet do o cung cao ({temp_c}C)")
            if poh is not None and poh >= 40000:
                if d_status != "CRITICAL":
                    d_status = "WARNING"
                d_issues.append(f"O cung da chay {poh} gio (~{round(poh / 8760.0, 1)} nam lien tuc)")

            health_pct = None
            if smart_supported:
                score = 100
                if life_pct is not None and life_pct < score:
                    score = life_pct
                if predict_fail and score > 10:
                    score = 10
                if total_uncorr > 0:
                    score -= min(70, 20 + total_uncorr * 5)
                if pending_cnt > 0:
                    score -= min(60, 15 + pending_cnt * 5)
                if realloc_cnt > 0:
                    score -= min(50, realloc_cnt * 3)
                if spin_retry_cnt > 0:
                    score -= min(25, spin_retry_cnt * 5)
                if crc_cnt >= 10:
                    score -= 5
                health_pct = max(0, min(100, int(score)))

            if d_status == "CRITICAL":
                any_disk_critical = True
                d_text = f"NGUY HIEM: {d_issues[0]}" if d_issues else "NGUY HIEM: Loi o cung (S.M.A.R.T)"
                disk_smart_alerts.append(f"O /dev/{dev_name} ({d_model}): {d_issues[0]}" if d_issues else f"O /dev/{dev_name} ({d_model}) loi S.M.A.R.T")
            elif d_status == "WARNING":
                any_disk_smart_warn = True
                d_text = f"Canh bao: {d_issues[0]}" if d_issues else "Canh bao S.M.A.R.T"
                disk_smart_alerts.append(f"O /dev/{dev_name} ({d_model}): {d_issues[0]}" if d_issues else f"O /dev/{dev_name} ({d_model}) canh bao S.M.A.R.T")
            else:
                if smart_supported and health_pct is not None:
                    d_text = f"Tot (Suc khoe {health_pct}% - 0 Bad Sector)"
                else:
                    d_text = "Tot (Can cai smartmontools & chay sudo de doc S.M.A.R.T)"

            disk_list.append({
                "Index": idx,
                "Model": d_model,
                "MediaType": "SSD" if is_ssd else "HDD",
                "SizeGB": size_gb,
                "Interface": (d.get("tran") or "SATA/NVMe").upper(),
                "SerialNumber": (d.get("serial") or "N/A").strip(),
                "HealthStatus": d_status,
                "HealthText": d_text,
                "HealthPercent": health_pct,
                "SmartSupported": smart_supported,
                "SmartSource": smart_source,
                "TemperatureC": temp_c,
                "WearPercent": wear_pct,
                "LifeRemainingPercent": life_pct,
                "PowerOnHours": poh,
                "PowerCycleCount": power_cycles,
                "ReadErrors": 0,
                "WriteErrors": 0,
                "ReallocatedSectors": realloc_cnt,
                "PendingSectors": pending_cnt,
                "UncorrectableSectors": total_uncorr,
                "CrcErrors": crc_cnt,
                "SpinRetryCount": spin_retry_cnt,
                "HealthIssues": d_issues
            })
            idx += 1
    except Exception:
        pass

monitor_list = []
for edid_path in glob.glob("/sys/class/drm/card*-*/edid"):
    status_path = os.path.join(os.path.dirname(edid_path), "status")
    if read_file(status_path) != "connected":
        continue
    try:
        with open(edid_path, "rb") as f:
            edid = f.read()
        if len(edid) < 128 or edid[:8] != b'\x00\xff\xff\xff\xff\xff\xff\x00':
            continue
        # Manufacturer 3-letter code
        mfg_word = struct.unpack(">H", edid[8:10])[0]
        c1 = chr(((mfg_word >> 10) & 0x1F) + 64)
        c2 = chr(((mfg_word >> 5) & 0x1F) + 64)
        c3 = chr((mfg_word & 0x1F) + 64)
        mfg_code = f"{c1}{c2}{c3}"

        width_cm = edid[21]
        height_cm = edid[22]
        screen_size = "N/A"
        if width_cm > 0 and height_cm > 0:
            diag_inch = round(math.sqrt(width_cm ** 2 + height_cm ** 2) / 2.54, 1)
            screen_size = f"{diag_inch} inch"

        mon_name = "Generic Monitor"
        mon_serial = "N/A"
        for offset in (54, 72, 90, 108):
            desc = edid[offset:offset + 18]
            if len(desc) == 18 and desc[0:3] == b'\x00\x00\x00':
                dtype = desc[3]
                text = desc[5:18].decode("ascii", errors="ignore").strip()
                if dtype == 0xFC and text:
                    mon_name = text
                elif dtype == 0xFF and text:
                    mon_serial = text

        monitor_list.append({
            "Manufacturer": mfg_code,
            "Model": mon_name,
            "SerialNumber": mon_serial,
            "ManufacturedDate": "",
            "ScreenSize": screen_size
        })
    except Exception:
        pass
print(" OK")

# 7. Phan mem cai dat (Loc ung dung nguoi dung & server chinh, bo qua 2000 goi lib* he thong)
print("[7/7] Quet phan mem cai dat...", end="", flush=True)
software_map = {}

# A. Quet cac goi Snap
snap_out = run_cmd("snap list")
if snap_out:
    for line in snap_out.splitlines()[1:]:
        parts = line.split()
        if len(parts) >= 2:
            sname, sver = parts[0], parts[1]
            if sname in ("bare", "core", "core18", "core20", "core22", "core24", "snapd", "gtk-common-themes") or sname.startswith("gnome-"):
                continue
            software_map[sname.upper()] = {
                "Name": sname.replace("-", " ").title(),
                "Version": sver,
                "Publisher": parts[3] if len(parts) >= 4 else "Snapcraft"
            }

# B. Quet cac ung dung Desktop & phan mem chinh tu dpkg
important_pkgs = {
    "google-chrome-stable": ("Google Chrome", "Google LLC"),
    "firefox": ("Mozilla Firefox", "Mozilla"),
    "code": ("Visual Studio Code", "Microsoft Corporation"),
    "libreoffice-core": ("LibreOffice", "The Document Foundation"),
    "thunderbird": ("Mozilla Thunderbird", "Mozilla"),
    "vlc": ("VLC Media Player", "VideoLAN"),
    "gimp": ("GIMP Image Editor", "GIMP Team"),
    "inkscape": ("Inkscape", "Inkscape Project"),
    "blender": ("Blender", "Blender Foundation"),
    "remmina": ("Remmina Remote Desktop", "Remmina"),
    "teamviewer": ("TeamViewer", "TeamViewer"),
    "anydesk": ("AnyDesk", "AnyDesk Software"),
    "kesl": ("Kaspersky Endpoint Security", "Kaspersky"),
    "kesl-gui": ("Kaspersky Endpoint Security", "Kaspersky"),
    "docker-ce": ("Docker Engine", "Docker Inc."),
    "docker.io": ("Docker Engine", "Ubuntu"),
    "nodejs": ("Node.js", "Node.js Foundation"),
    "git": ("Git", "Software Freedom Conservancy"),
    "nginx": ("Nginx Web Server", "Nginx"),
    "apache2": ("Apache HTTP Server", "Apache"),
    "postgresql": ("PostgreSQL", "PostgreSQL Global Development Group"),
    "mysql-server": ("MySQL Server", "Oracle"),
    "redis-server": ("Redis Server", "Redis"),
    "openssh-server": ("OpenSSH Server", "OpenBSD"),
    "wireshark": ("Wireshark", "Wireshark Foundation"),
    "virtualbox": ("Oracle VM VirtualBox", "Oracle"),
    "qbittorrent": ("qBittorrent", "qBittorrent Project"),
    "transmission-gtk": ("Transmission BitTorrent", "Transmission Project"),
    "utorrent": ("uTorrent", "BitTorrent Inc."),
}

dpkg_out = run_cmd("dpkg-query -W -f='${Package}\\t${Version}\\t${Maintainer}\\n'")
for line in dpkg_out.splitlines():
    cols = line.split("\t")
    if len(cols) < 2:
        continue
    pkg, ver = cols[0].strip(), cols[1].strip()
    maint = cols[2].strip() if len(cols) >= 3 else "Ubuntu"
    if pkg in important_pkgs:
        display_name, pub = important_pkgs[pkg]
        software_map[display_name.upper()] = {
            "Name": display_name,
            "Version": ver,
            "Publisher": pub
        }

software_list = sorted(software_map.values(), key=lambda x: x["Name"])
print(f" OK ({len(software_list)} apps)")

# 8. Chan doan Suc khoe CPU / RAM / O cung tren Linux
logical_volumes = []
hw_alerts = []
any_disk_warn = False
try:
    st_vfs = os.statvfs("/")
    total_root_gb = round((st_vfs.f_blocks * st_vfs.f_frsize) / (1024**3), 1)
    free_root_gb = round((st_vfs.f_bavail * st_vfs.f_frsize) / (1024**3), 1)
    used_root_pct = int(round(((total_root_gb - free_root_gb) / total_root_gb) * 100)) if total_root_gb > 0 else 0
    v_status = "GOOD"
    if used_root_pct >= 95 or free_root_gb < 3:
        v_status = "CRITICAL"
        any_disk_warn = True
        hw_alerts.append(f"Phan vung / sap day (Con trong {free_root_gb} GB / {total_root_gb} GB - {used_root_pct}%)")
    elif used_root_pct >= 88:
        v_status = "WARNING"
        any_disk_warn = True
    logical_volumes.append({
        "drive": "/",
        "label": "Root Filesystem",
        "totalGB": total_root_gb,
        "freeGB": free_root_gb,
        "usedPercent": used_root_pct,
        "status": v_status
    })
except Exception:
    pass

# RAM usage
mem_avail_kb = 0
for line in meminfo.splitlines():
    if line.startswith("MemAvailable:"):
        mem_avail_kb = int(re.findall(r"\d+", line)[0])
        break
free_ram_gb = round(mem_avail_kb / (1024 * 1024), 1) if mem_avail_kb > 0 else round(ram_gb * 0.4, 1)
used_ram_gb = max(0.0, round(ram_gb - free_ram_gb, 1))
ram_usage_pct = int(round((used_ram_gb / ram_gb) * 100)) if ram_gb > 0 else 50
ram_status = "WARNING" if ram_usage_pct >= 88 else "GOOD"

# CPU load
try:
    load1, _, _ = os.getloadavg()
    cpu_cores = os.cpu_count() or 1
    cpu_load_pct = min(100, int(round((load1 / cpu_cores) * 100)))
except Exception:
    cpu_load_pct = 10
    cpu_cores = 1

# Battery health (Laptop Ubuntu)
battery_health = None
try:
    ps_dir = "/sys/class/power_supply"
    if os.path.isdir(ps_dir):
        bat_dirs = sorted([d for d in os.listdir(ps_dir) if d.startswith("BAT")])
        if bat_dirs:
            bp = os.path.join(ps_dir, bat_dirs[0])
            if device_type == "PC":
                device_type = "LAPTOP"
            def read_int(fname):
                val = read_file(os.path.join(bp, fname))
                try:
                    return int(val)
                except Exception:
                    return 0
            e_design = read_int("energy_full_design") or read_int("charge_full_design")
            e_full = read_int("energy_full") or read_int("charge_full")
            design_mwh = int(round(e_design / 1000)) if e_design > 100000 else e_design
            full_mwh = int(round(e_full / 1000)) if e_full > 100000 else e_full
            cycle_cnt = read_int("cycle_count")
            cap_now = read_int("capacity")
            bat_st_raw = read_file(os.path.join(bp, "status"))
            is_charging = bat_st_raw.lower() in ("charging", "full")
            bat_mfg = read_file(os.path.join(bp, "manufacturer"))
            bat_model = read_file(os.path.join(bp, "model_name")) or bat_dirs[0]
            bat_sn = read_file(os.path.join(bp, "serial_number"))

            health_pct = None
            wear_pct = None
            if e_design > 0 and e_full > 0:
                health_pct = max(0, min(100, int(round((e_full / e_design) * 100))))
                wear_pct = 100 - health_pct

            b_status = "GOOD"
            b_text = f"Pin Tot (Tuoi tho {health_pct}%)" if health_pct is not None else "Pin Tot"
            if (health_pct is not None and health_pct < 50) or cycle_cnt >= 800:
                b_status = "CRITICAL"
                b_text = f"Can thay pin (Chai {wear_pct}%)" if wear_pct is not None else f"Can thay pin ({cycle_cnt} lan sac)"
                hw_alerts.append(f"Pin Laptop chai nang (Tuoi tho con {health_pct}%, chai {wear_pct}%) - Can thay pin!")
            elif (health_pct is not None and health_pct < 75) or cycle_cnt >= 500:
                b_status = "WARNING"
                b_text = f"Pin da chai {wear_pct}% (Can chu y)" if wear_pct is not None else f"So lan sac cao ({cycle_cnt} lan)"
                hw_alerts.append(f"Pin Laptop da chai {wear_pct}% (Tuoi tho con {health_pct}%)")

            battery_health = {
                "hasBattery": True,
                "name": bat_model,
                "manufacturer": bat_mfg,
                "serialNumber": bat_sn,
                "designCapacityMWh": design_mwh,
                "fullChargeCapacityMWh": full_mwh,
                "healthPercent": health_pct,
                "wearLevelPercent": wear_pct,
                "cycleCount": cycle_cnt if cycle_cnt > 0 else None,
                "chargePercent": cap_now if cap_now >= 0 else None,
                "isCharging": is_charging,
                "status": b_status,
                "statusText": b_text
            }
except Exception:
    pass

hw_alerts = disk_smart_alerts + hw_alerts

if any_disk_critical:
    overall_status = "CRITICAL"
    overall_text = "NGUY HIEM: Phat hien loi o cung (S.M.A.R.T)!"
elif battery_health and battery_health["status"] == "CRITICAL":
    overall_status = "CRITICAL"
    overall_text = "CAN THAY PIN: Pin Laptop da chai nang!"
elif any_disk_warn or any_disk_smart_warn or ram_status == "WARNING" or cpu_load_pct >= 90 or (battery_health and battery_health["status"] == "WARNING"):
    overall_status = "WARNING"
    overall_text = "Can chu y (O dia / RAM / Pin Laptop)"
else:
    overall_status = "GOOD"
    overall_text = "Phan cung hoat dong Tot"

disk_overall_status = "CRITICAL" if any_disk_critical else ("WARNING" if (any_disk_warn or any_disk_smart_warn) else "GOOD")
disk_overall_text = (
    "NGUY HIEM: Phat hien loi o cung!"
    if any_disk_critical
    else ("Canh bao: O cung co dau hieu bat thuong / sap day" if (any_disk_warn or any_disk_smart_warn) else "Tot (S.M.A.R.T OK)")
)

hardware_health = {
    "overallStatus": overall_status,
    "overallText": overall_text,
    "cpu": {
        "status": "WARNING" if cpu_load_pct >= 90 else "GOOD",
        "statusText": f"Tai {cpu_load_pct}%",
        "loadPercent": cpu_load_pct,
        "cores": cpu_cores,
        "threads": cpu_cores,
        "clockSpeedMHz": 0,
        "temperatureC": None
    },
    "ram": {
        "status": ram_status,
        "statusText": f"Con trong {free_ram_gb} GB ({ram_usage_pct}%)",
        "totalGB": ram_gb,
        "usedGB": used_ram_gb,
        "freeGB": free_ram_gb,
        "usagePercent": ram_usage_pct,
        "slotsUsed": len(ram_details)
    },
    "battery": battery_health,
    "diskStatus": disk_overall_status,
    "diskText": disk_overall_text,
    "logicalVolumes": logical_volumes,
    "alerts": hw_alerts,
    "checkedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
}

payload = {
    "serialNumber": serial_number,
    "hostname": hostname,
    "username": current_user,
    "model": model,
    "manufacturer": manufacturer,
    "osName": os_name,
    "osVersion": os_version,
    "cpuName": cpu_name,
    "ramGB": ram_gb,
    "ramType": detected_ram_type,
    "ramDetails": ram_details,
    "gpus": gpu_list,
    "peripherals": peripheral_list,
    "hardwareHealth": hardware_health,
    "disks": disk_list,
    "monitors": monitor_list,
    "software": software_list,
    "ipAddress": final_ip,
    "macAddress": final_mac,
    "deviceType": device_type,
    "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
}

json_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
print(f"\n>>> GUI DU LIEU VE SERVER ({API_URL})...")

sent_ok = False
for attempt in range(1, 4):
    last_err = ""
    for target_url in CANDIDATE_URLS:
        try:
            req = urllib.request.Request(
                target_url,
                data=json_bytes,
                headers={
                    "Content-Type": "application/json; charset=utf-8",
                    "X-Agent-Secret-Key": AGENT_SECRET_KEY,
                    "x-api-key": AGENT_SECRET_KEY
                },
                method="POST"
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                resp_body = resp.read().decode("utf-8", errors="ignore")
                print(f" SUCCESS: Dong bo thanh cong ({hostname} -> {target_url})! Response: {resp_body}")
                sent_ok = True
                break
        except Exception as e:
            last_err = str(e)
    if sent_ok:
        break
    print(f" FAILED ({attempt}/3): {last_err}")
    if attempt < 3:
        time.sleep(5 * attempt)
EOF

