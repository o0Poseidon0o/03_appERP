import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, HTTPException, Query, Response, Depends, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import settings
from database import (
    connect_to_db,
    close_db_connection,
    reconnect_loop,
    try_connect_once,
    get_db,
    get_last_db_error,
    get_vn_now,
    VN_TZ,
    to_aware_vn,
)
from services.camera_driver import CameraDriver
from services.stream_service import StreamService
from services.monitor_service import MonitorService
from services.report_service import ReportService
from services.email_service import EmailService
from services.auth_service import AuthService

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("camera_manager.api")


# --- PYDANTIC SCHEMAS ---
class EmailConfigSchema(BaseModel):
    enabled: bool = False
    smtp_host: str = Field("smtp.gmail.com", examples=["smtp.gmail.com"])
    smtp_port: int = Field(587, examples=[587])
    smtp_user: str = Field("", examples=["your_email@gmail.com"])
    smtp_password: str = Field("", examples=["app_password"])
    sender_email: str = Field("", examples=["your_email@gmail.com"])
    recipient_emails: str = Field("", examples=["admin@gmail.com, it@gmail.com"])
    use_tls: bool = True


class DeviceCreate(BaseModel):
    name: str = Field(..., examples=["Đầu thu NVR Kho Nội Bộ"])
    brand: str = Field("dahua", description="dahua | hikvision | rtsp")
    ip: str = Field(..., examples=["192.168.1.100"])
    port: int = Field(80, examples=[80])
    rtsp_port: int = Field(554, examples=[554])
    rtsp_preset: Optional[str] = Field("imou", description="imou | ezviz | tapo | uniview | custom")
    rtsp_url: Optional[str] = None
    rtsp_sub_url: Optional[str] = None
    username: str = Field("admin", examples=["admin"])
    password: str = Field("", examples=["Admin@123"])
    location: str = Field("Nội bộ (LAN)", examples=["Nội bộ (LAN) hoặc VPN Tỉnh"])
    channel_count: int = Field(8, examples=[8])
    serial_no: Optional[str] = None
    is_mock: bool = Field(False, description="Bật chế độ mô phỏng để test khi chưa có IP thật")
    mock_storage_status: Optional[str] = Field("normal", description="normal, error, no_disk")


class DeviceUpdate(BaseModel):
    name: Optional[str] = None
    brand: Optional[str] = None
    ip: Optional[str] = None
    port: Optional[int] = None
    rtsp_port: Optional[int] = None
    rtsp_preset: Optional[str] = None
    rtsp_url: Optional[str] = None
    rtsp_sub_url: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    location: Optional[str] = None
    channel_count: Optional[int] = None
    serial_no: Optional[str] = None
    is_mock: Optional[bool] = None
    mock_storage_status: Optional[str] = None


class TestConnectionRequest(BaseModel):
    brand: str = "dahua"
    ip: str
    port: int = 80
    rtsp_port: int = 554
    rtsp_preset: Optional[str] = "imou"
    rtsp_url: Optional[str] = None
    username: str = "admin"
    password: str = ""
    is_mock: bool = False
    mock_storage_status: Optional[str] = "normal"


class ChannelUpdate(BaseModel):
    name: Optional[str] = None
    enabled: Optional[bool] = None
    serial_no: Optional[str] = None
    zone: Optional[str] = None


class EventNoteUpdate(BaseModel):
    note: str


# --- ERP UNIFIED AUTH & RBAC DEPENDENCIES ---
security = HTTPBearer(auto_error=False)


async def _require_db():
    db = get_db()
    if db is None:
        await try_connect_once()
        db = get_db()
    if db is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Dịch vụ Camera chưa kết nối được PostgreSQL: {get_last_db_error() or 'Đang thử kết nối lại...'}",
        )
    return db


async def _resolve_erp_user(
    credentials: Optional[HTTPAuthorizationCredentials],
    token_query: Optional[str] = None,
) -> dict:
    await _require_db()
    raw_token = (credentials.credentials if credentials and credentials.credentials else None) or token_query
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Vui lòng đăng nhập hệ thống ERP để truy cập giám sát Camera.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = AuthService.verify_erp_token(raw_token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên đăng nhập ERP đã hết hạn hoặc không hợp lệ.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = await AuthService.get_erp_user_with_permissions(str(payload["id"]))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tài khoản không tồn tại hoặc đã bị khóa.",
        )
    return user


async def get_current_viewer(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    token: Optional[str] = Query(default=None),
):
    user = await _resolve_erp_user(credentials, token)
    if not user.get("canView"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chưa được cấp quyền xem phân hệ Camera (CAMERA_VIEW).",
        )
    return user


async def get_current_manager(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
):
    user = await _resolve_erp_user(credentials)
    if not user.get("canManage"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chức năng này yêu cầu quyền Quản trị Camera (CAMERA_MANAGE hoặc Super Admin).",
        )
    return user


# --- LIFESPAN ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    connected = await connect_to_db(max_attempts=3, delay_seconds=2.0)
    reconnect_task = None
    if not connected:
        reconnect_task = asyncio.create_task(reconnect_loop(5))
    else:
        asyncio.create_task(MonitorService.run_single_scan())
    monitor_task = asyncio.create_task(
        MonitorService.start_background_loop(settings.scan_interval_seconds)
    )
    yield
    MonitorService.stop_background_loop()
    monitor_task.cancel()
    if reconnect_task:
        reconnect_task.cancel()
    await close_db_connection()


app = FastAPI(
    title="ERP Integrated Camera & NVR Management Service",
    description="Hệ thống giám sát & xem trực tiếp Camera đa hãng (Dahua/KBVision, Hikvision/HiLook, RTSP/ONVIF) lưu chung PostgreSQL ERP",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def serialize_doc(doc):
    if not doc:
        return None
    out = dict(doc)
    out["id"] = str(out.pop("_id", out.get("id", "")))
    for key, val in list(out.items()):
        if isinstance(val, datetime):
            if val.tzinfo is not None:
                out[key] = val.astimezone(VN_TZ).isoformat()
            else:
                out[key] = val.replace(tzinfo=timezone.utc).astimezone(VN_TZ).isoformat()
    return out


# --- HEALTH & PERMISSION CHECK ---
@app.get("/api/health")
async def health_check():
    db_ok = get_db() is not None
    go2rtc_ok = await StreamService.check_go2rtc_health()
    return {
        "status": "ok" if db_ok else "degraded",
        "db_connected": db_ok,
        "db_error": get_last_db_error(),
        "go2rtc_ready": go2rtc_ok,
        "storage": "postgresql:public.camera_*",
        "time": get_vn_now().isoformat(),
    }


@app.get("/api/auth/me")
async def get_camera_me(user: dict = Depends(get_current_viewer)):
    return user


# --- 1. DEVICE ENDPOINTS ---
@app.get("/api/devices")
async def list_devices(_user: dict = Depends(get_current_viewer)):
    db = get_db()
    devices = await db.devices.find().sort("created_at", 1).to_list(200)
    out = []
    for d in devices:
        item = serialize_doc(d)
        item.setdefault("brand", "dahua")
        item.setdefault("rtsp_port", 554)
        out.append(item)
    return out


@app.post("/api/devices")
async def create_device(payload: DeviceCreate, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    now = get_vn_now()
    new_dev = payload.model_dump()
    new_dev["brand"] = CameraDriver.normalize_brand(payload.brand)
    new_dev["rtsp_port"] = int(payload.rtsp_port or 554)

    if (not new_dev.get("channel_count") or new_dev["channel_count"] <= 0) and not new_dev.get("is_mock"):
        detected_count = await CameraDriver.detect_channel_count(
            new_dev["brand"], payload.ip, payload.port, payload.username, payload.password
        )
        new_dev["channel_count"] = detected_count

    new_dev.update({
        "status": "unknown",
        "created_at": now,
        "last_seen": None,
        "last_check": None,
        "mock_loss_channels": [],
    })
    res = await db.devices.insert_one(new_dev)
    new_dev["_id"] = res.inserted_id

    asyncio.create_task(MonitorService.run_single_scan())
    return serialize_doc(new_dev)


@app.put("/api/devices/{device_id}")
async def update_device(device_id: str, payload: DeviceUpdate, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="Không có dữ liệu cập nhật")
    if "brand" in update_data:
        update_data["brand"] = CameraDriver.normalize_brand(update_data["brand"])

    res = await db.devices.update_one({"_id": device_id}, {"$set": update_data})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy đầu thu")

    asyncio.create_task(StreamService.invalidate_device(device_id))
    asyncio.create_task(MonitorService.run_single_scan())
    updated = await db.devices.find_one({"_id": device_id})
    return serialize_doc(updated)


@app.delete("/api/devices/{device_id}")
async def delete_device(device_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    await db.devices.delete_one({"_id": device_id})
    await db.channels.delete_many({"device_id": device_id})
    await db.events.delete_many({"device_id": device_id})
    asyncio.create_task(StreamService.invalidate_device(device_id))
    return {"success": True, "message": "Đã xóa đầu thu và các dữ liệu liên quan"}


@app.post("/api/devices/test-connect")
async def test_device_connection(payload: TestConnectionRequest, _mgr: dict = Depends(get_current_manager)):
    brand = CameraDriver.normalize_brand(payload.brand)
    result = await CameraDriver.test_connection(
        brand=brand,
        ip=payload.ip,
        port=payload.port,
        rtsp_port=payload.rtsp_port,
        username=payload.username,
        password=payload.password,
        rtsp_url=payload.rtsp_url,
        is_mock=payload.is_mock,
    )
    try:
        storage = await CameraDriver.get_storage_info(
            brand=brand,
            ip=payload.ip,
            port=payload.port,
            username=payload.username,
            password=payload.password,
            is_mock=payload.is_mock,
            mock_storage_status=payload.mock_storage_status or "normal",
        )
        result["storage"] = storage
    except Exception as e:
        logger.warning(f"Error getting storage info during test-connect: {e}")
    return result


@app.post("/api/devices/{device_id}/check-storage")
async def check_device_storage(device_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    dev = await db.devices.find_one({"_id": device_id})
    if not dev:
        raise HTTPException(status_code=404, detail="Không tìm thấy đầu thu")

    brand = CameraDriver.normalize_brand(dev.get("brand"))
    storage_info = await CameraDriver.get_storage_info(
        brand=brand,
        ip=dev.get("ip", "127.0.0.1"),
        port=dev.get("port", 80),
        username=dev.get("username", "admin"),
        password=dev.get("password", ""),
        is_mock=dev.get("is_mock", False),
        mock_storage_status=dev.get("mock_storage_status", "normal"),
    )

    await db.devices.update_one(
        {"_id": device_id},
        {"$set": {"storage": storage_info, "storage_status": storage_info.get("status", "normal")}},
    )

    return {
        "success": True,
        "message": f"Đã kiểm tra ổ cứng {dev.get('name')}: {storage_info.get('message')}",
        "storage": storage_info,
    }


@app.post("/api/devices/{device_id}/sync-channels")
async def sync_device_channels(device_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    dev = await db.devices.find_one({"_id": device_id})
    if not dev:
        raise HTTPException(status_code=404, detail="Đầu thu không tồn tại")

    brand = CameraDriver.normalize_brand(dev.get("brand"))
    ip = dev.get("ip")
    port = dev.get("port", 80)
    rtsp_port = int(dev.get("rtsp_port") or 554)
    username = dev.get("username", "admin")
    password = dev.get("password", "")
    channel_count = dev.get("channel_count", 8)
    is_mock = dev.get("is_mock", False)

    titles = await CameraDriver.get_channel_titles(brand, ip, port, username, password, channel_count, is_mock)
    _, ch_status_map = await CameraDriver.get_channel_statuses(
        brand, ip, port, rtsp_port, username, password, channel_count, is_mock, dev.get("mock_loss_channels", [])
    )

    await db.channels.delete_many({"device_id": device_id})

    now = get_vn_now()
    for ch_num in range(1, channel_count + 1):
        st = ch_status_map.get(ch_num, "unconnected")
        await db.channels.insert_one({
            "device_id": device_id,
            "device_name": dev.get("name", "NVR"),
            "channel_no": ch_num,
            "name": titles.get(ch_num, f"Camera {ch_num}"),
            "status": st,
            "enabled": True,
            "last_seen": now if st == "online" else None,
            "last_check": now,
        })

    return {"success": True, "message": f"Đã đồng bộ {channel_count} kênh từ thiết bị {dev.get('name', '')} thành công!"}


@app.post("/api/devices/{device_id}/toggle-maintenance")
async def toggle_device_maintenance(device_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    device = await db.devices.find_one({"_id": device_id})
    if not device:
        raise HTTPException(status_code=404, detail="Đầu thu không tồn tại")

    current_status = device.get("status", "online")
    is_maintenance = current_status == "maintenance"
    now = get_vn_now()

    if is_maintenance:
        new_status = "online"
        msg = f"Đã kết thúc bảo trì cho đầu thu {device.get('name', 'NVR')}. Tiếp tục giám sát tự động."
        open_event = await db.events.find_one(
            {"target_type": "device", "target_id": device_id, "resolved_at": None},
            sort=[("timestamp", -1)],
        )
        if open_event:
            ev_time = to_aware_vn(open_event.get("timestamp")) or now
            dur = max(0, int((now - ev_time).total_seconds()))
            curr_note = open_event.get("note") or ""
            updated_note = f"{curr_note} [Đã hoàn tất bảo trì lúc {now.strftime('%H:%M:%S %d/%m/%Y')}]".strip()
            await db.events.update_one(
                {"_id": open_event["_id"]},
                {"$set": {"resolved_at": now, "duration_seconds": dur, "note": updated_note}},
            )
    else:
        new_status = "maintenance"
        msg = f"Đã chuyển đầu thu {device.get('name', 'NVR')} sang Chế độ Bảo trì."
        open_event = await db.events.find_one(
            {"target_type": "device", "target_id": device_id, "resolved_at": None},
            sort=[("timestamp", -1)],
        )
        if open_event:
            curr_note = open_event.get("note") or ""
            updated_note = f"{curr_note} [Chuyển sang chế độ bảo trì lúc {now.strftime('%H:%M:%S %d/%m/%Y')}]".strip()
            await db.events.update_one(
                {"_id": open_event["_id"]},
                {"$set": {"is_maintenance": True, "note": updated_note}},
            )
        else:
            dev_name = device.get("name", "NVR")
            dev_ip = device.get("ip", "")
            await db.events.insert_one({
                "target_type": "device",
                "target_id": device_id,
                "target_name": dev_name,
                "device_id": device_id,
                "device_name": dev_name,
                "event": "maintenance",
                "timestamp": now,
                "resolved_at": None,
                "duration_seconds": None,
                "is_maintenance": True,
                "alert_sent": True,
                "note": f"Bảo trì đầu thu {dev_name} ({dev_ip}) [Bắt đầu bảo trì lúc {now.strftime('%H:%M:%S %d/%m/%Y')}]",
            })

    await db.devices.update_one({"_id": device_id}, {"$set": {"status": new_status}})
    return {"success": True, "status": new_status, "is_maintenance": not is_maintenance, "message": msg}


# --- 2. CHANNEL ENDPOINTS ---
@app.get("/api/channels")
async def list_channels(device_id: Optional[str] = None, _user: dict = Depends(get_current_viewer)):
    db = get_db()
    query = {"device_id": device_id} if device_id else {}
    channels = await db.channels.find(query).sort([("device_id", 1), ("channel_no", 1)]).to_list(1000)
    return [serialize_doc(c) for c in channels]


@app.put("/api/channels/{channel_id}")
async def update_channel(channel_id: str, payload: ChannelUpdate, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="Không có dữ liệu cập nhật")

    res = await db.channels.update_one({"_id": channel_id}, {"$set": update_data})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy camera")

    updated = await db.channels.find_one({"_id": channel_id})
    return serialize_doc(updated)


@app.post("/api/channels/{channel_id}/toggle-simulation")
async def toggle_mock_channel_loss(channel_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    channel = await db.channels.find_one({"_id": channel_id})
    if not channel:
        raise HTTPException(status_code=404, detail="Camera không tồn tại")

    dev_id = str(channel["device_id"])
    dev = await db.devices.find_one({"_id": dev_id})
    if not dev:
        raise HTTPException(status_code=404, detail="Đầu thu không tồn tại")

    ch_num = channel["channel_no"]
    loss_list = list(dev.get("mock_loss_channels", []))
    if ch_num in loss_list:
        loss_list.remove(ch_num)
        action = "phục hồi"
    else:
        loss_list.append(ch_num)
        action = "mất tín hiệu"

    await db.devices.update_one({"_id": dev_id}, {"$set": {"mock_loss_channels": loss_list, "is_mock": True}})
    await MonitorService.run_single_scan()
    return {"success": True, "message": f"Đã giả lập {action} cho Camera số {ch_num}"}


@app.post("/api/channels/{channel_id}/toggle-enable")
async def toggle_channel_enable(channel_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    channel = await db.channels.find_one({"_id": channel_id})
    if not channel:
        raise HTTPException(status_code=404, detail="Camera không tồn tại")

    current_enabled = channel.get("enabled", True)
    new_enabled = not current_enabled
    new_status = "unconnected" if not new_enabled else "online"

    await db.channels.update_one(
        {"_id": channel_id},
        {"$set": {"enabled": new_enabled, "status": new_status}},
    )
    asyncio.create_task(MonitorService.run_single_scan())
    return {"success": True, "enabled": new_enabled, "message": "Đã cập nhật trạng thái theo dõi kênh"}


@app.post("/api/channels/{channel_id}/toggle-maintenance")
async def toggle_channel_maintenance(channel_id: str, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    channel = await db.channels.find_one({"_id": channel_id})
    if not channel:
        raise HTTPException(status_code=404, detail="Camera không tồn tại")

    current_status = channel.get("status", "online")
    is_maintenance = current_status == "maintenance"
    now = get_vn_now()

    if is_maintenance:
        new_status = "online"
        new_enabled = True
        msg = f"Đã kết thúc bảo trì cho {channel.get('name', 'Camera')}. Tiếp tục giám sát tự động."
        open_event = await db.events.find_one(
            {
                "target_type": "channel",
                "$or": [
                    {"target_id": channel_id},
                    {"device_id": str(channel.get("device_id")), "channel_no": channel.get("channel_no")},
                ],
                "resolved_at": None,
            },
            sort=[("timestamp", -1)],
        )
        if open_event:
            ev_time = to_aware_vn(open_event.get("timestamp")) or now
            dur = max(0, int((now - ev_time).total_seconds()))
            curr_note = open_event.get("note") or ""
            updated_note = f"{curr_note} [Đã hoàn tất bảo trì lúc {now.strftime('%H:%M:%S %d/%m/%Y')}]".strip()
            await db.events.update_one(
                {"_id": open_event["_id"]},
                {"$set": {"resolved_at": now, "duration_seconds": dur, "note": updated_note}},
            )
    else:
        new_status = "maintenance"
        new_enabled = channel.get("enabled", True)
        msg = f"Đã chuyển {channel.get('name', 'Camera')} sang Chế độ Bảo trì."
        open_event = await db.events.find_one(
            {
                "target_type": "channel",
                "$or": [
                    {"target_id": channel_id},
                    {"device_id": str(channel.get("device_id")), "channel_no": channel.get("channel_no")},
                ],
                "resolved_at": None,
            },
            sort=[("timestamp", -1)],
        )
        if open_event:
            curr_note = open_event.get("note") or ""
            updated_note = f"{curr_note} [Chuyển sang chế độ bảo trì lúc {now.strftime('%H:%M:%S %d/%m/%Y')}]".strip()
            await db.events.update_one(
                {"_id": open_event["_id"]},
                {"$set": {"is_maintenance": True, "note": updated_note}},
            )
        else:
            dev_id = str(channel.get("device_id", ""))
            dev = await db.devices.find_one({"_id": dev_id}) if dev_id else None
            dev_name = dev.get("name", "NVR") if dev else channel.get("device_name", "NVR")
            ch_name = channel.get("name", f"Camera {channel.get('channel_no')}")
            ch_num = channel.get("channel_no")
            await db.events.insert_one({
                "target_type": "channel",
                "target_id": channel_id,
                "target_name": f"{dev_name} - {ch_name} (Kênh {ch_num})",
                "device_id": dev_id,
                "device_name": dev_name,
                "channel_no": ch_num,
                "event": "maintenance",
                "timestamp": now,
                "resolved_at": None,
                "duration_seconds": None,
                "is_maintenance": True,
                "alert_sent": True,
                "note": f"Bảo trì camera {ch_name} (Kênh {ch_num}) [Bắt đầu bảo trì lúc {now.strftime('%H:%M:%S %d/%m/%Y')}]",
            })

    await db.channels.update_one(
        {"_id": channel_id},
        {"$set": {"status": new_status, "enabled": new_enabled}},
    )
    return {"success": True, "status": new_status, "is_maintenance": not is_maintenance, "message": msg}


# --- 3. MONITOR CONTROL ---
@app.post("/api/monitor/scan-now")
async def trigger_scan(_mgr: dict = Depends(get_current_manager)):
    await MonitorService.run_single_scan()
    return {"success": True, "message": "Đã hoàn thành quét hệ thống"}


# --- 4. EVENTS ---
@app.get("/api/events")
async def list_events(limit: int = Query(100, ge=1, le=500), _user: dict = Depends(get_current_viewer)):
    db = get_db()
    events = await db.events.find().sort("timestamp", -1).limit(limit).to_list(limit)
    return [serialize_doc(e) for e in events]


@app.put("/api/events/{event_id}/note")
async def update_event_note(event_id: str, payload: EventNoteUpdate, _mgr: dict = Depends(get_current_manager)):
    db = get_db()
    res = await db.events.update_one(
        {"_id": event_id},
        {"$set": {"note": payload.note, "manual_note": True}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự cố")
    updated = await db.events.find_one({"_id": event_id})
    return serialize_doc(updated)


# --- 5. REPORTS & CUSTOMS EXCEL ---
@app.get("/api/reports/monthly")
async def get_monthly_report(
    year: Optional[int] = Query(default=None),
    month: Optional[int] = Query(default=None),
    _user: dict = Depends(get_current_viewer),
):
    vn_now = get_vn_now()
    y = year if year is not None else vn_now.year
    m = month if month is not None else vn_now.month
    return await ReportService.get_monthly_summary(y, m)


@app.get("/api/reports/export-excel")
async def export_monthly_report_excel(
    year: Optional[int] = Query(default=None),
    month: Optional[int] = Query(default=None),
    _user: dict = Depends(get_current_viewer),
):
    vn_now = get_vn_now()
    y = year if year is not None else vn_now.year
    m = month if month is not None else vn_now.month
    excel_stream = await ReportService.export_excel_report(y, m)
    filename = f"BaoCao_HoatDong_Camera_Thang_{m:02d}_{y}.xlsx"
    return Response(
        content=excel_stream.read(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@app.get("/api/reports/export-haiquan-excel")
async def export_haiquan_excel(
    year: Optional[int] = Query(default=None),
    month: Optional[int] = Query(default=None),
    reporter: Optional[str] = Query(default=""),
    _user: dict = Depends(get_current_viewer),
):
    vn_now = get_vn_now()
    y = year if year is not None else vn_now.year
    m = month if month is not None else vn_now.month
    excel_stream = await ReportService.export_haiquan_daily_excel(y, m, reporter or "")
    filename = f"KiemTra_Camera_HaiQuan_Thang_{m:02d}_{y}.xlsx"
    return Response(
        content=excel_stream.read(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@app.get("/api/data/retention-stats")
async def get_retention_stats(
    year: Optional[int] = Query(None, ge=2020, le=2100),
    _user: dict = Depends(get_current_viewer),
):
    return await ReportService.get_data_retention_stats(year)


@app.delete("/api/data/cleanup-month")
async def cleanup_month_data(
    year: int = Query(..., ge=2020, le=2100),
    month: int = Query(..., ge=1, le=12),
    _mgr: dict = Depends(get_current_manager),
):
    return await ReportService.delete_monthly_events(year, month)


@app.delete("/api/data/cleanup-year")
async def cleanup_year_data(
    year: int = Query(..., ge=2020, le=2100),
    _mgr: dict = Depends(get_current_manager),
):
    return await ReportService.delete_yearly_events(year)


# --- 6. EMAIL SETTINGS ---
@app.get("/api/settings/email")
async def get_email_settings(_user: dict = Depends(get_current_viewer)):
    cfg = await EmailService.get_email_config()
    return serialize_doc(cfg) if cfg else {}


@app.post("/api/settings/email")
async def update_email_settings(payload: EmailConfigSchema, _mgr: dict = Depends(get_current_manager)):
    await EmailService.save_email_config(payload.model_dump())
    return {"success": True, "message": "Đã lưu cấu hình email cảnh báo thành công!"}


@app.post("/api/settings/email/test")
async def test_email_alert(_mgr: dict = Depends(get_current_manager)):
    now_str = get_vn_now().strftime("%H:%M:%S ngày %d/%m/%Y")
    html = EmailService.build_incident_html(
        "HỆ THỐNG THỬ NGHIỆM",
        "Toàn bộ camera & đầu thu",
        "online",
        now_str,
        f"Đây là email kiểm tra chức năng thông báo sự cố từ Hệ Thống {settings.company_name} ERP - Quản Lý & Giám Sát Camera.",
    )
    return await EmailService.send_alert(f"🔔 [TEST] Kiểm tra Email cảnh báo Camera ({settings.company_name})", html)


# --- 7. LIVE VIEW & SNAPSHOT STREAMING (go2rtc nội bộ 127.0.0.1:1984) ---
@app.get("/api/stream/status")
async def get_stream_engine_status(_user: dict = Depends(get_current_viewer)):
    ready = await StreamService.check_go2rtc_health()
    return {"go2rtc_ready": ready}


@app.get("/api/stream/mp4/{device_id}/{channel_no}")
async def stream_camera_mp4(
    device_id: str,
    channel_no: int,
    quality: str = Query(default="sub", pattern="^(sub|main)$"),
    _user: dict = Depends(get_current_viewer),
):
    db = get_db()
    dev = await db.devices.find_one({"_id": device_id})
    if not dev:
        raise HTTPException(status_code=404, detail="Không tìm thấy thiết bị Camera")
    if dev.get("is_mock"):
        raise HTTPException(status_code=400, detail="Thiết bị đang ở chế độ mô phỏng — không có luồng RTSP thật")

    try:
        stream_key, _ = await StreamService.ensure_stream(dev, channel_no, quality)
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Không thể khởi tạo luồng Live View (go2rtc): {e}",
        )

    return StreamingResponse(
        StreamService.stream_proxy_generator(stream_key, mode="mp4"),
        media_type="video/mp4",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/stream/mjpeg/{device_id}/{channel_no}")
async def stream_camera_mjpeg(
    device_id: str,
    channel_no: int,
    quality: str = Query(default="sub", pattern="^(sub|main)$"),
    _user: dict = Depends(get_current_viewer),
):
    db = get_db()
    dev = await db.devices.find_one({"_id": device_id})
    if not dev:
        raise HTTPException(status_code=404, detail="Không tìm thấy thiết bị Camera")
    if dev.get("is_mock"):
        raise HTTPException(status_code=400, detail="Thiết bị đang ở chế độ mô phỏng — không có luồng RTSP thật")

    try:
        stream_key, _ = await StreamService.ensure_stream(dev, channel_no, quality)
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Không thể khởi tạo luồng MJPEG (go2rtc): {e}",
        )

    return StreamingResponse(
        StreamService.stream_proxy_generator(stream_key, mode="mjpeg"),
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/stream/snapshot/{device_id}/{channel_no}")
async def stream_camera_snapshot(
    device_id: str,
    channel_no: int,
    _user: dict = Depends(get_current_viewer),
):
    db = get_db()
    dev = await db.devices.find_one({"_id": device_id})
    if not dev:
        raise HTTPException(status_code=404, detail="Không tìm thấy thiết bị Camera")

    try:
        img_bytes, media_type = await StreamService.get_snapshot(dev, channel_no)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Không thể chụp ảnh từ Camera: {e}")

    return Response(
        content=img_bytes,
        media_type=media_type,
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
        },
    )
