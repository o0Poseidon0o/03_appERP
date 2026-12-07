import logging
from typing import AsyncGenerator, Dict, Optional, Tuple
import httpx

from database import get_vn_now
from services.camera_driver import CameraDriver

logger = logging.getLogger("camera_manager.stream")

GO2RTC_API = "http://127.0.0.1:1984"


class StreamService:
    """Quản lý luồng Xem trực tiếp (Live View) & Ảnh chụp nhanh qua go2rtc nội bộ (127.0.0.1:1984)."""

    _registered: Dict[str, str] = {}

    @staticmethod
    async def check_go2rtc_health() -> bool:
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                r = await client.get(f"{GO2RTC_API}/api")
                return r.status_code == 200
        except Exception:
            return False

    @staticmethod
    def build_stream_key(device_id: str, channel_no: int, quality: str = "sub") -> str:
        q = "main" if quality == "main" else "sub"
        safe_id = "".join(c for c in str(device_id) if c.isalnum() or c in ("_", "-"))
        return f"cam_{safe_id}_ch{int(channel_no)}_{q}"

    @classmethod
    async def ensure_stream(cls, dev: dict, channel_no: int, quality: str = "sub") -> Tuple[str, str]:
        """Đăng ký động luồng RTSP vào go2rtc nội bộ (không lưu mật khẩu ra trình duyệt)."""
        device_id = str(dev.get("_id") or dev.get("id") or "dev")
        q = "main" if quality == "main" else "sub"
        stream_key = cls.build_stream_key(device_id, channel_no, q)
        rtsp_url = CameraDriver.build_rtsp_url(dev, channel_no, q)

        prev_url = cls._registered.get(stream_key)
        if prev_url == rtsp_url:
            # Xác nhận nhanh stream vẫn còn trong go2rtc (phòng trường hợp go2rtc vừa restart)
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    chk = await client.get(f"{GO2RTC_API}/api/streams")
                    if chk.status_code == 200 and stream_key in (chk.json() or {}):
                        return stream_key, rtsp_url
            except Exception:
                pass

        async with httpx.AsyncClient(timeout=5.0) as client:
            if prev_url and prev_url != rtsp_url:
                try:
                    await client.delete(f"{GO2RTC_API}/api/streams", params={"src": stream_key})
                except Exception:
                    pass
            resp = await client.put(
                f"{GO2RTC_API}/api/streams",
                params={"name": stream_key, "src": rtsp_url},
            )
            if resp.status_code not in (200, 201, 204):
                raise RuntimeError(f"go2rtc từ chối đăng ký luồng (HTTP {resp.status_code}): {resp.text[:200]}")

        cls._registered[stream_key] = rtsp_url
        return stream_key, rtsp_url

    @classmethod
    async def invalidate_device(cls, device_id: str) -> None:
        """Xóa các luồng đã đăng ký trong go2rtc khi đầu thu bị xóa hoặc đổi cấu hình."""
        safe_id = "".join(c for c in str(device_id) if c.isalnum() or c in ("_", "-"))
        prefix = f"cam_{safe_id}_"
        keys = [k for k in list(cls._registered.keys()) if k.startswith(prefix)]
        if not keys:
            return
        async with httpx.AsyncClient(timeout=3.0) as client:
            for k in keys:
                cls._registered.pop(k, None)
                try:
                    await client.delete(f"{GO2RTC_API}/api/streams", params={"src": k})
                except Exception:
                    pass

    @staticmethod
    def build_mock_svg_snapshot(dev: dict, channel_no: int) -> bytes:
        now_str = get_vn_now().strftime("%H:%M:%S  %d/%m/%Y")
        dev_name = (
            str(dev.get("name") or "Demo NVR")
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
        )
        brand = str(dev.get("brand") or "dahua").upper()
        svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect x="20" y="20" width="760" height="410" rx="12" fill="none" stroke="#334155" stroke-width="2" stroke-dasharray="8 6"/>
  <circle cx="48" cy="48" r="7" fill="#22c55e"/>
  <text x="64" y="53" fill="#e2e8f0" font-family="Segoe UI, Arial" font-size="16" font-weight="bold">LIVE DEMO • {dev_name} — CH {channel_no} ({brand})</text>
  <text x="760" y="53" text-anchor="end" fill="#94a3b8" font-family="Consolas, monospace" font-size="15">{now_str}</text>
  <text x="400" y="220" text-anchor="middle" fill="#38bdf8" font-family="Segoe UI, Arial" font-size="24" font-weight="bold">CHẾ ĐỘ MÔ PHỎNG LIVE VIEW</text>
  <text x="400" y="255" text-anchor="middle" fill="#94a3b8" font-family="Segoe UI, Arial" font-size="15">Tắt chế độ Mô phỏng &amp; nhập IP đầu thu thật (cổng RTSP 554) để phát video trực tiếp</text>
</svg>"""
        return svg.encode("utf-8")

    @classmethod
    async def get_snapshot(cls, dev: dict, channel_no: int) -> Tuple[bytes, str]:
        if dev.get("is_mock"):
            return cls.build_mock_svg_snapshot(dev, channel_no), "image/svg+xml"

        # 1. Thử lấy ảnh trực tiếp qua CGI/ISAPI (siêu nhanh cho Dahua & Hikvision)
        direct_img = await CameraDriver.get_http_snapshot(dev, channel_no)
        if direct_img:
            return direct_img, "image/jpeg"

        # 2. Dự phòng qua go2rtc /api/frame.jpeg (hỗ trợ mọi camera RTSP: Imou, Ezviz, Tapo, Uniview...)
        stream_key, _ = await cls.ensure_stream(dev, channel_no, "sub")
        async with httpx.AsyncClient(timeout=12.0) as client:
            r = await client.get(f"{GO2RTC_API}/api/frame.jpeg", params={"src": stream_key})
            if r.status_code == 200 and len(r.content) > 300:
                return r.content, "image/jpeg"
            raise RuntimeError(f"Không chụp được khung hình từ Camera (HTTP {r.status_code})")

    @staticmethod
    async def stream_proxy_generator(stream_key: str, mode: str = "mp4") -> AsyncGenerator[bytes, None]:
        """Stream fMP4 (hoặc MJPEG) liên tục từ go2rtc về trình duyệt."""
        if mode == "mjpeg":
            url = f"{GO2RTC_API}/api/stream.mjpeg"
            params = {"src": stream_key}
        else:
            url = f"{GO2RTC_API}/api/stream.mp4"
            params = {"src": stream_key, "mp4": "all"}

        timeout = httpx.Timeout(connect=10.0, read=None, write=15.0, pool=10.0)
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                async with client.stream("GET", url, params=params) as resp:
                    if resp.status_code != 200:
                        logger.warning(f"go2rtc stream {stream_key} ({mode}) returned HTTP {resp.status_code}")
                        return
                    async for chunk in resp.aiter_bytes(chunk_size=16384):
                        if chunk:
                            yield chunk
        except (httpx.HTTPError, OSError) as e:
            logger.debug(f"Stream {stream_key} ({mode}) ended: {e}")
