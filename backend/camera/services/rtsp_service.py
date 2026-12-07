import asyncio
import logging
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote, urlsplit

from services.dahua_service import DahuaService

logger = logging.getLogger("camera_manager.rtsp")

# Mẫu đường dẫn RTSP chuẩn cho các hãng phổ biến (Imou, Ezviz, Tapo, Uniview, ONVIF)
RTSP_PRESETS = {
    "imou": {
        "main": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/cam/realmonitor?channel={ch}&subtype=0",
        "sub": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/cam/realmonitor?channel={ch}&subtype=1",
    },
    "ezviz": {
        "main": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/h264/ch{ch}/main/av_stream",
        "sub": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/h264/ch{ch}/sub/av_stream",
    },
    "tapo": {
        "main": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/stream1",
        "sub": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/stream2",
    },
    "uniview": {
        "main": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/unicast/c{ch}/s0/live",
        "sub": "rtsp://{user}:{pass}@{ip}:{rtsp_port}/unicast/c{ch}/s1/live",
    },
}


class RtspService:
    """Driver chuẩn RTSP / ONVIF phổ quát cho mọi hãng Camera IP (Imou, Ezviz, Tapo, Uniview, Tiandy, v.v.)."""

    @staticmethod
    def build_url(
        ip: str,
        rtsp_port: int = 554,
        username: str = "admin",
        password: str = "",
        channel_no: int = 1,
        quality: str = "sub",
        rtsp_preset: str = "custom",
        custom_main_url: Optional[str] = None,
        custom_sub_url: Optional[str] = None,
    ) -> str:
        u_enc = quote(username or "", safe="")
        p_enc = quote(password or "", safe="")

        raw_tpl = (custom_sub_url if quality == "sub" and custom_sub_url else custom_main_url) or ""
        if raw_tpl.strip():
            url = raw_tpl.strip()
            # Cho phép người dùng nhập placeholder {ip}, {port}, {rtsp_port}, {user}, {pass}, {ch}
            url = (
                url.replace("{ip}", ip)
                .replace("{port}", str(rtsp_port or 554))
                .replace("{rtsp_port}", str(rtsp_port or 554))
                .replace("{user}", u_enc)
                .replace("{pass}", p_enc)
                .replace("{ch}", str(channel_no))
            )
            # Nếu link rtsp:// chưa có user:pass mà người dùng có nhập username/password -> tự gắn vào
            if url.lower().startswith("rtsp://") and "@" not in url.split("/", 3)[2] and username:
                creds = f"{u_enc}:{p_enc}@" if password else f"{u_enc}@"
                url = "rtsp://" + creds + url[7:]
            return url

        preset = RTSP_PRESETS.get((rtsp_preset or "").lower(), RTSP_PRESETS["imou"])
        tpl = preset["sub"] if quality == "sub" else preset["main"]
        return (
            tpl.replace("{ip}", ip)
            .replace("{rtsp_port}", str(rtsp_port or 554))
            .replace("{user}", u_enc)
            .replace("{pass}", p_enc)
            .replace("{ch}", str(channel_no))
        )

    @staticmethod
    async def probe_rtsp_options(ip: str, rtsp_port: int = 554, timeout: float = 4.0) -> Tuple[bool, str]:
        """Gửi gói RTSP OPTIONS nhẹ kiểm tra thiết bị có mở dịch vụ RTSP hay không."""
        try:
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(ip, rtsp_port), timeout=timeout
            )
            req = (
                f"OPTIONS rtsp://{ip}:{rtsp_port}/ RTSP/1.0\r\n"
                f"CSeq: 1\r\n"
                f"User-Agent: ERP-Camera-Monitor\r\n\r\n"
            ).encode("ascii")
            writer.write(req)
            await writer.drain()
            data = await asyncio.wait_for(reader.read(512), timeout=timeout)
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass
            first_line = data.decode("utf-8", errors="ignore").splitlines()[0] if data else ""
            if "RTSP/" in first_line:
                return True, first_line
            return True, "TCP Port mở (RTSP)"
        except Exception as e:
            return False, str(e)

    @staticmethod
    async def test_connection(
        ip: str,
        rtsp_port: int = 554,
        username: str = "admin",
        password: str = "",
        rtsp_url: Optional[str] = None,
        is_mock: bool = False,
    ) -> Dict:
        if is_mock:
            return {
                "success": True,
                "message": "Kết nối thành công (Chế độ mô phỏng Camera RTSP / ONVIF)",
                "details": {
                    "serial": "RTSP-ONVIF-SIM01",
                    "channels": 1,
                    "model": "Generic IP Camera (RTSP)",
                    "device_type": "IPC",
                },
            }

        target_ip = ip
        target_port = rtsp_port or 554
        if rtsp_url and rtsp_url.lower().startswith("rtsp://"):
            try:
                parsed = urlsplit(rtsp_url)
                if parsed.hostname:
                    target_ip = parsed.hostname
                if parsed.port:
                    target_port = parsed.port
            except Exception:
                pass

        ok, info = await RtspService.probe_rtsp_options(target_ip, target_port)
        if not ok:
            return {
                "success": False,
                "message": f"Không kết nối được cổng RTSP {target_ip}:{target_port}. Hãy bật RTSP/ONVIF trên Camera hoặc kiểm tra mạng LAN/VPN.",
                "details": None,
            }

        return {
            "success": True,
            "message": f"Kết nối RTSP thành công tới {target_ip}:{target_port}! ({info})",
            "details": {
                "serial": f"RTSP-{target_ip}",
                "model": "IP Camera / NVR (RTSP/ONVIF)",
                "channels": 1,
                "device_type": "IPC",
            },
        }

    @staticmethod
    async def get_channel_statuses(
        ip: str,
        rtsp_port: int = 554,
        total_channels: int = 1,
        is_mock: bool = False,
        mock_loss_channels: Optional[List[int]] = None,
        mock_unconnected_channels: Optional[List[int]] = None,
    ) -> Tuple[bool, Dict[int, str]]:
        if is_mock:
            return await DahuaService.get_channel_statuses(
                ip, rtsp_port, "", "", total_channels, True, mock_loss_channels, mock_unconnected_channels
            )

        is_up = await DahuaService.check_tcp_port(ip, rtsp_port or 554, timeout=4.5, retries=1)
        if not is_up:
            return False, {}
        return True, {i + 1: "online" for i in range(max(1, total_channels))}

    @staticmethod
    async def get_storage_info() -> Dict:
        return {
            "total_disks": 0,
            "disks": [],
            "status": "normal",
            "total_capacity_gb": 0,
            "used_capacity_gb": 0,
            "free_capacity_gb": 0,
            "percent_used": 0,
            "message": "Camera IP / RTSP chuẩn chung (không đọc ổ cứng NVR)",
        }
