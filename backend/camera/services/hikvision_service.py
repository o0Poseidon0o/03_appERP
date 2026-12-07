import asyncio
import logging
import xml.etree.ElementTree as ET
from typing import Dict, List, Optional, Tuple
import httpx

from services.dahua_service import DahuaService

logger = logging.getLogger("camera_manager.hikvision")


def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _find_text(elem: ET.Element, target_tag: str, default: str = "") -> str:
    target_low = target_tag.lower()
    for child in elem.iter():
        if _strip_ns(child.tag).lower() == target_low and child.text:
            return child.text.strip()
    return default


def _find_direct_text(elem: ET.Element, target_tag: str, default: str = "") -> str:
    target_low = target_tag.lower()
    for child in list(elem):
        if _strip_ns(child.tag).lower() == target_low and child.text:
            return child.text.strip()
    return default


class HikvisionService:
    """Driver chuẩn ISAPI cho đầu thu NVR / DVR / Camera IP Hikvision & HiLook."""

    @staticmethod
    async def _isapi_get(
        client: httpx.AsyncClient,
        url: str,
        username: str,
        password: str,
    ) -> Optional[httpx.Response]:
        """Gọi ISAPI hỗ trợ tự động DigestAuth -> BasicAuth fallback."""
        try:
            r = await client.get(url, auth=httpx.DigestAuth(username, password))
            if r.status_code == 401:
                r = await client.get(url, auth=httpx.BasicAuth(username, password))
            return r
        except Exception as e:
            logger.debug(f"Hikvision ISAPI error {url}: {e}")
            return None

    @staticmethod
    async def detect_channel_count(
        ip: str,
        port: int,
        username: str,
        password: str,
        timeout: float = 4.5,
    ) -> int:
        detected = 0
        async with httpx.AsyncClient(timeout=timeout) as client:
            for path in (
                "/ISAPI/ContentMgmt/InputProxy/channels",
                "/ISAPI/System/Video/inputs/channels",
            ):
                resp = await HikvisionService._isapi_get(
                    client, f"http://{ip}:{port}{path}", username, password
                )
                if resp is not None and resp.status_code == 200 and "<" in resp.text:
                    try:
                        root = ET.fromstring(resp.text)
                        ids = []
                        for node in list(root):
                            cid = _find_direct_text(node, "id")
                            if cid.isdigit():
                                ids.append(int(cid))
                        if ids:
                            detected = max(detected, max(ids), len(ids))
                    except Exception:
                        pass

        if detected <= 0:
            return 8
        if detected == 1:
            return 1
        if detected <= 4:
            return 4
        if detected <= 8:
            return 8
        if detected <= 16:
            return 16
        if detected <= 32:
            return 32
        return 64

    @staticmethod
    async def test_connection(
        ip: str,
        port: int = 80,
        username: str = "admin",
        password: str = "",
        is_mock: bool = False,
    ) -> Dict:
        if is_mock:
            return {
                "success": True,
                "message": "Kết nối thành công (Chế độ mô phỏng Hikvision / HiLook)",
                "details": {
                    "serial": "DS-7608NI-K2-SIM001",
                    "channels": 8,
                    "model": "DS-7608NI-K2 (Hikvision)",
                    "device_type": "NVR",
                },
            }

        port_open = await DahuaService.check_tcp_port(ip, port)
        if not port_open:
            return {
                "success": False,
                "message": f"Không thể kết nối TCP đến {ip}:{port}. Kiểm tra nguồn đầu thu hoặc mạng LAN/VPN.",
                "details": None,
            }

        url = f"http://{ip}:{port}/ISAPI/System/deviceInfo"
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await HikvisionService._isapi_get(client, url, username, password)
            if resp is None:
                return {
                    "success": False,
                    "message": f"Không nhận được phản hồi ISAPI từ Hikvision {ip}:{port}.",
                    "details": None,
                }
            if resp.status_code == 200:
                serial = "Unknown"
                model = "Hikvision NVR"
                dev_type = "NVR"
                try:
                    root = ET.fromstring(resp.text)
                    serial = _find_text(root, "serialNumber", "Unknown")
                    model = _find_text(root, "model", "Hikvision NVR")
                    dev_type = _find_text(root, "deviceType", "NVR")
                except Exception:
                    pass

                ch_count = await HikvisionService.detect_channel_count(ip, port, username, password)
                return {
                    "success": True,
                    "message": f"Kết nối Hikvision / HiLook thành công! ({model} - phát hiện {ch_count} kênh)",
                    "details": {
                        "serial": serial,
                        "model": model,
                        "channels": ch_count,
                        "device_type": dev_type,
                    },
                }
            if resp.status_code == 401:
                return {
                    "success": False,
                    "message": "Sai tài khoản/mật khẩu Hikvision hoặc chưa bật ISAPI/Digest Auth trên đầu thu (401).",
                    "details": None,
                }
            return {
                "success": False,
                "message": f"Đầu thu Hikvision phản hồi lỗi HTTP {resp.status_code}.",
                "details": None,
            }

    @staticmethod
    async def get_channel_titles(
        ip: str,
        port: int,
        username: str,
        password: str,
        total_channels: int = 8,
        is_mock: bool = False,
    ) -> Dict[int, str]:
        titles = {i + 1: f"Camera {i + 1}" for i in range(total_channels)}
        if is_mock:
            mock_names = ["Cổng chính", "Bãi xe", "Kho A", "Hành lang", "Khu đóng gói", "Kho B", "Cửa sau", "Lễ tân"]
            for i in range(min(total_channels, len(mock_names))):
                titles[i + 1] = mock_names[i]
            return titles

        async with httpx.AsyncClient(timeout=5.0) as client:
            for path in (
                "/ISAPI/ContentMgmt/InputProxy/channels",
                "/ISAPI/System/Video/inputs/channels",
            ):
                resp = await HikvisionService._isapi_get(
                    client, f"http://{ip}:{port}{path}", username, password
                )
                if resp is not None and resp.status_code == 200 and "<" in resp.text:
                    try:
                        root = ET.fromstring(resp.text)
                        for node in list(root):
                            cid = _find_direct_text(node, "id")
                            name = _find_direct_text(node, "name")
                            if cid.isdigit() and name:
                                titles[int(cid)] = name
                        if any(titles[k] != f"Camera {k}" for k in titles):
                            break
                    except Exception as e:
                        logger.warning(f"Error parsing Hikvision channel titles {ip}: {e}")
        return titles

    @staticmethod
    async def get_channel_statuses(
        ip: str,
        port: int,
        username: str,
        password: str,
        total_channels: int = 8,
        is_mock: bool = False,
        mock_loss_channels: Optional[List[int]] = None,
        mock_unconnected_channels: Optional[List[int]] = None,
    ) -> Tuple[bool, Dict[int, str]]:
        if is_mock:
            return await DahuaService.get_channel_statuses(
                ip, port, username, password, total_channels, True, mock_loss_channels, mock_unconnected_channels
            )

        is_up = await DahuaService.check_tcp_port(ip, port)
        if not is_up:
            return False, {}

        channel_status = {i + 1: "online" for i in range(total_channels)}
        async with httpx.AsyncClient(timeout=8.0) as client:
            # 1. NVR IP channels status (chuẩn nhất cho đầu thu NVR Hikvision/HiLook)
            resp = await HikvisionService._isapi_get(
                client, f"http://{ip}:{port}/ISAPI/ContentMgmt/InputProxy/channels/status", username, password
            )
            if resp is not None and resp.status_code == 200 and "<" in resp.text:
                try:
                    root = ET.fromstring(resp.text)
                    seen_ids = set()
                    for node in list(root):
                        cid = _find_direct_text(node, "id")
                        if not cid.isdigit():
                            continue
                        ch_num = int(cid)
                        seen_ids.add(ch_num)
                        online_txt = _find_direct_text(node, "online").lower()
                        src_ip = _find_text(node, "ipAddress", "")
                        if online_txt == "true":
                            channel_status[ch_num] = "online"
                        elif not src_ip or src_ip in ("0.0.0.0", ""):
                            channel_status[ch_num] = "unconnected"
                        else:
                            channel_status[ch_num] = "video_loss"
                    if seen_ids:
                        for ch_num in range(1, total_channels + 1):
                            if ch_num not in seen_ids:
                                channel_status[ch_num] = "unconnected"
                        return True, channel_status
                except Exception as e:
                    logger.warning(f"Error parsing Hikvision InputProxy status {ip}: {e}")

            # 2. DVR / Analog / Standalone IPC fallback
            resp_v = await HikvisionService._isapi_get(
                client, f"http://{ip}:{port}/ISAPI/System/Video/inputs/channels", username, password
            )
            if resp_v is not None and resp_v.status_code == 200 and "<" in resp_v.text:
                try:
                    root = ET.fromstring(resp_v.text)
                    for node in list(root):
                        cid = _find_direct_text(node, "id")
                        if not cid.isdigit():
                            continue
                        ch_num = int(cid)
                        res_desc = _find_direct_text(node, "resDesc").upper()
                        if "NO VIDEO" in res_desc or "LOSS" in res_desc:
                            channel_status[ch_num] = "video_loss"
                        else:
                            channel_status[ch_num] = "online"
                except Exception:
                    pass

        return True, channel_status

    @staticmethod
    async def get_storage_info(
        ip: str,
        port: int = 80,
        username: str = "admin",
        password: str = "",
        is_mock: bool = False,
        mock_storage_status: str = "normal",
    ) -> Dict:
        if is_mock:
            return await DahuaService.get_storage_info(ip, port, username, password, True, mock_storage_status)

        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await HikvisionService._isapi_get(
                client, f"http://{ip}:{port}/ISAPI/ContentMgmt/Storage/hdd", username, password
            )
            if resp is None or resp.status_code != 200 or "<" not in resp.text:
                return {
                    "total_disks": 0,
                    "disks": [],
                    "status": "normal",
                    "total_capacity_gb": 0,
                    "used_capacity_gb": 0,
                    "free_capacity_gb": 0,
                    "percent_used": 0,
                    "message": "Không đọc được thông tin ổ cứng (Camera lẻ hoặc đầu thu chưa hỗ trợ ISAPI HDD)",
                }

            try:
                root = ET.fromstring(resp.text)
                disks = []
                overall_status = "normal"
                tot_mb_all = 0.0
                used_mb_all = 0.0

                for node in list(root):
                    if _strip_ns(node.tag).lower() != "hdd":
                        continue
                    hdd_id = _find_direct_text(node, "id", str(len(disks) + 1))
                    hdd_name = _find_direct_text(node, "hddName") or f"HDD {hdd_id}"
                    status_str = _find_direct_text(node, "status", "ok").lower()
                    cap_mb = float(_find_direct_text(node, "capacity", "0") or 0)
                    free_mb = float(_find_direct_text(node, "freeSpace", "0") or 0)
                    used_mb = max(0.0, cap_mb - free_mb)

                    is_err = status_str not in ("ok", "normal", "idle", "sleeping", "writing", "reading", "rw")
                    if is_err:
                        overall_status = "error"

                    tot_gb = round(cap_mb / 1024.0, 1)
                    used_gb = round(used_mb / 1024.0, 1)
                    free_gb = round(free_mb / 1024.0, 1)
                    pct = round((used_mb / cap_mb) * 100.0, 1) if cap_mb > 0 else 0.0

                    tot_mb_all += cap_mb
                    used_mb_all += used_mb

                    disks.append({
                        "name": f"Ổ cứng {hdd_id} ({hdd_name})",
                        "path": f"/hdd/{hdd_id}",
                        "type": _find_direct_text(node, "hddType", "HDD"),
                        "total_gb": tot_gb,
                        "used_gb": used_gb,
                        "free_gb": free_gb,
                        "percent_used": pct,
                        "is_error": is_err,
                        "status": "error" if is_err else "normal",
                        "state": status_str,
                    })

                if not disks or tot_mb_all <= 0:
                    return {
                        "total_disks": 0,
                        "disks": [],
                        "status": "no_disk",
                        "total_capacity_gb": 0,
                        "used_capacity_gb": 0,
                        "free_capacity_gb": 0,
                        "percent_used": 0,
                        "message": "Không phát hiện ổ cứng gắn trong đầu thu Hikvision",
                    }

                total_cap_gb = round(tot_mb_all / 1024.0, 1)
                used_cap_gb = round(used_mb_all / 1024.0, 1)
                free_cap_gb = round(max(0.0, tot_mb_all - used_mb_all) / 1024.0, 1)
                overall_pct = round((used_mb_all / tot_mb_all) * 100.0, 1) if tot_mb_all > 0 else 0.0
                msg = (
                    f"Cảnh báo: Phát hiện lỗi ổ cứng Hikvision ({len(disks)} ổ)!"
                    if overall_status == "error"
                    else f"Tất cả {len(disks)} ổ cứng Hikvision hoạt động bình thường"
                )
                return {
                    "total_disks": len(disks),
                    "disks": disks,
                    "status": overall_status,
                    "total_capacity_gb": total_cap_gb,
                    "used_capacity_gb": used_cap_gb,
                    "free_capacity_gb": free_cap_gb,
                    "percent_used": overall_pct,
                    "message": msg,
                }
            except Exception as e:
                logger.warning(f"Error parsing Hikvision HDD XML {ip}: {e}")
                return {
                    "total_disks": 0,
                    "disks": [],
                    "status": "normal",
                    "total_capacity_gb": 0,
                    "used_capacity_gb": 0,
                    "free_capacity_gb": 0,
                    "percent_used": 0,
                    "message": "Không phân tích được thông tin HDD Hikvision",
                }

    @staticmethod
    async def get_snapshot_bytes(
        ip: str,
        port: int,
        username: str,
        password: str,
        channel_no: int = 1,
    ) -> Optional[bytes]:
        async with httpx.AsyncClient(timeout=5.0) as client:
            for stream_suffix in ("02", "01"):
                url = f"http://{ip}:{port}/ISAPI/Streaming/channels/{channel_no}{stream_suffix}/picture"
                resp = await HikvisionService._isapi_get(client, url, username, password)
                if resp is not None and resp.status_code == 200 and len(resp.content) > 500:
                    return resp.content
        return None
