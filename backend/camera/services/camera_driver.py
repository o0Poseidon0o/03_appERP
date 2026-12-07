from typing import Dict, List, Optional, Tuple
from urllib.parse import quote
import httpx

from services.dahua_service import DahuaService
from services.hikvision_service import HikvisionService
from services.rtsp_service import RtspService


class CameraDriver:
    """Lớp điều phối đa hãng Camera (Dahua/KBVision, Hikvision/HiLook, RTSP/ONVIF phổ quát)."""

    @staticmethod
    def normalize_brand(brand: Optional[str]) -> str:
        b = (brand or "dahua").strip().lower()
        if b in ("hikvision", "hilook", "hik"):
            return "hikvision"
        if b in ("rtsp", "onvif", "imou", "ezviz", "tapo", "uniview", "generic", "other"):
            return "rtsp"
        return "dahua"

    @staticmethod
    async def test_connection(
        brand: str,
        ip: str,
        port: int = 80,
        rtsp_port: int = 554,
        username: str = "admin",
        password: str = "",
        rtsp_url: Optional[str] = None,
        is_mock: bool = False,
    ) -> Dict:
        b = CameraDriver.normalize_brand(brand)
        if b == "hikvision":
            return await HikvisionService.test_connection(ip, port, username, password, is_mock)
        if b == "rtsp":
            return await RtspService.test_connection(ip, rtsp_port, username, password, rtsp_url, is_mock)
        return await DahuaService.test_connection(ip, port, username, password, is_mock)

    @staticmethod
    async def detect_channel_count(
        brand: str, ip: str, port: int, username: str, password: str
    ) -> int:
        b = CameraDriver.normalize_brand(brand)
        if b == "hikvision":
            return await HikvisionService.detect_channel_count(ip, port, username, password)
        if b == "rtsp":
            return 1
        return await DahuaService.detect_channel_count(ip, port, username, password)

    @staticmethod
    async def get_channel_titles(
        brand: str,
        ip: str,
        port: int,
        username: str,
        password: str,
        total_channels: int = 8,
        is_mock: bool = False,
    ) -> Dict[int, str]:
        b = CameraDriver.normalize_brand(brand)
        if b == "hikvision":
            return await HikvisionService.get_channel_titles(ip, port, username, password, total_channels, is_mock)
        if b == "rtsp":
            return {i + 1: f"Camera {i + 1}" for i in range(max(1, total_channels))}
        return await DahuaService.get_channel_titles(ip, port, username, password, total_channels, is_mock)

    @staticmethod
    async def get_channel_statuses(
        brand: str,
        ip: str,
        port: int,
        rtsp_port: int,
        username: str,
        password: str,
        total_channels: int = 8,
        is_mock: bool = False,
        mock_loss_channels: Optional[List[int]] = None,
        mock_unconnected_channels: Optional[List[int]] = None,
    ) -> Tuple[bool, Dict[int, str]]:
        b = CameraDriver.normalize_brand(brand)
        if b == "hikvision":
            return await HikvisionService.get_channel_statuses(
                ip, port, username, password, total_channels, is_mock, mock_loss_channels, mock_unconnected_channels
            )
        if b == "rtsp":
            return await RtspService.get_channel_statuses(
                ip, rtsp_port, total_channels, is_mock, mock_loss_channels, mock_unconnected_channels
            )
        return await DahuaService.get_channel_statuses(
            ip, port, username, password, total_channels, is_mock, mock_loss_channels, mock_unconnected_channels
        )

    @staticmethod
    async def get_storage_info(
        brand: str,
        ip: str,
        port: int,
        username: str,
        password: str,
        is_mock: bool = False,
        mock_storage_status: str = "normal",
    ) -> Dict:
        b = CameraDriver.normalize_brand(brand)
        if b == "hikvision":
            return await HikvisionService.get_storage_info(
                ip, port, username, password, is_mock, mock_storage_status
            )
        if b == "rtsp":
            return await RtspService.get_storage_info()
        return await DahuaService.get_storage_info(
            ip, port, username, password, is_mock, mock_storage_status
        )

    @staticmethod
    def build_rtsp_url(dev: dict, channel_no: int = 1, quality: str = "sub") -> str:
        """Sinh chuỗi RTSP chuẩn theo từng hãng (tự động URL-encode mật khẩu chứa ký tự đặc biệt @, #, !)."""
        b = CameraDriver.normalize_brand(dev.get("brand"))
        ip = str(dev.get("ip") or "127.0.0.1").strip()
        rtsp_port = int(dev.get("rtsp_port") or 554)
        username = str(dev.get("username") or "admin")
        password = str(dev.get("password") or "")
        u_enc = quote(username, safe="")
        p_enc = quote(password, safe="")
        creds = f"{u_enc}:{p_enc}@" if username else ""

        # Nếu người dùng đã nhập sẵn link RTSP tùy chỉnh trên đầu thu -> ưu tiên dùng
        custom_main = (dev.get("rtsp_url") or "").strip()
        custom_sub = (dev.get("rtsp_sub_url") or "").strip()
        if b == "rtsp" or custom_main or custom_sub:
            return RtspService.build_url(
                ip=ip,
                rtsp_port=rtsp_port,
                username=username,
                password=password,
                channel_no=channel_no,
                quality=quality,
                rtsp_preset=str(dev.get("rtsp_preset") or "imou"),
                custom_main_url=custom_main or None,
                custom_sub_url=custom_sub or None,
            )

        if b == "hikvision":
            # Hikvision ISAPI RTSP: kênh ch, 01 = Main Stream (HD), 02 = Sub Stream (SD nhẹ)
            suffix = "02" if quality == "sub" else "01"
            return f"rtsp://{creds}{ip}:{rtsp_port}/Streaming/Channels/{channel_no}{suffix}"

        # Dahua / KBVision: subtype=1 (Sub-stream nhẹ), subtype=0 (Main-stream HD)
        subtype = 1 if quality == "sub" else 0
        return f"rtsp://{creds}{ip}:{rtsp_port}/cam/realmonitor?channel={channel_no}&subtype={subtype}"

    @staticmethod
    async def get_http_snapshot(dev: dict, channel_no: int = 1) -> Optional[bytes]:
        """Lấy ảnh chụp nhanh trực tiếp qua HTTP CGI/ISAPI (nhanh nhất cho Dahua & Hikvision)."""
        b = CameraDriver.normalize_brand(dev.get("brand"))
        ip = str(dev.get("ip") or "")
        port = int(dev.get("port") or 80)
        username = str(dev.get("username") or "admin")
        password = str(dev.get("password") or "")

        if b == "hikvision":
            return await HikvisionService.get_snapshot_bytes(ip, port, username, password, channel_no)

        if b == "dahua":
            url = f"http://{ip}:{port}/cgi-bin/snapshot.cgi?channel={channel_no}"
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.get(url, auth=httpx.DigestAuth(username, password))
                    if resp.status_code == 200 and len(resp.content) > 500:
                        return resp.content
            except Exception:
                return None

        return None
