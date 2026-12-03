import os
import re
from pathlib import Path
from typing import Any, Dict
from urllib.parse import unquote


def _load_fallback_dotenv() -> None:
    """Đọc fallback file .env (backend/.env) cho các biến chưa được đặt trong môi trường container."""
    candidates = [
        Path(__file__).resolve().parent.parent / ".env",
        Path("/app/.env"),
    ]
    for env_path in candidates:
        if not env_path.is_file():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip()
                if len(val) >= 2 and ((val[0] == '"' and val[-1] == '"') or (val[0] == "'" and val[-1] == "'")):
                    val = val[1:-1]
                if key and key not in os.environ:
                    os.environ[key] = val
        except Exception:
            pass
        break


_load_fallback_dotenv()


def _safe_unquote(val: str) -> str:
    """Giải mã %XX nếu người dùng đã URL-encode mật khẩu, giữ nguyên nếu là ký tự gốc."""
    if "%" not in val:
        return val
    return unquote(val)


def parse_pg_connect_kwargs(raw_url: str) -> Dict[str, Any]:
    """
    Phân tích DATABASE_URL kiểu Prisma thành tham số rời (host, port, dbname, user, password) cho psycopg2.
    Xử lý chuẩn cả trường hợp mật khẩu chứa ký tự đặc biệt chưa URL-encode như '@', '#', ':', '/', '?'.
    """
    cleaned = (raw_url or "").strip()
    if len(cleaned) >= 2 and ((cleaned[0] == '"' and cleaned[-1] == '"') or (cleaned[0] == "'" and cleaned[-1] == "'")):
        cleaned = cleaned[1:-1].strip()

    if not cleaned:
        cleaned = "postgresql://erp_admin:ErpStrongPass2026@db:5432/erp_itam"

    body = re.sub(r"^postgres(?:ql)?://", "", cleaned, flags=re.IGNORECASE)

    # Tách từ bên PHẢI để dấu '@' nằm trong mật khẩu (VD: P@ssw0rd@192.168.20.17) không bao giờ bị nhầm thành hostname
    m = re.match(r"^(?:(.+)@)?([^/@:?#]+)(?::(\d+))?/([^?#]+)(?:\?(.*))?$", body)
    if not m:
        # Fallback nếu chuỗi đã là dạng key=value libpq
        return {"dsn": cleaned}

    userinfo, host, port_str, dbname, query = m.groups()
    kwargs: Dict[str, Any] = {
        "host": host,
        "port": int(port_str) if port_str else 5432,
        "dbname": _safe_unquote(dbname),
    }

    if userinfo:
        if ":" in userinfo:
            raw_user, raw_pass = userinfo.split(":", 1)
            kwargs["user"] = _safe_unquote(raw_user)
            kwargs["password"] = _safe_unquote(raw_pass)
        else:
            kwargs["user"] = _safe_unquote(userinfo)

    if query:
        for part in query.split("&"):
            if not part or "=" not in part:
                continue
            k, v = part.split("=", 1)
            k_low = k.strip().lower()
            # Bỏ qua các tham số riêng của Prisma mà libpq không hỗ trợ
            if k_low in ("schema", "connection_limit", "pool_timeout", "pgbouncer", "statement_cache_size"):
                continue
            if k_low in ("sslmode", "connect_timeout", "application_name", "options"):
                kwargs[k_low] = _safe_unquote(v.strip())

    return kwargs


class Settings:
    def __init__(self) -> None:
        self.database_url: str = os.getenv(
            "DATABASE_URL",
            "postgresql://erp_admin:ErpStrongPass2026@db:5432/erp_itam?schema=public",
        )
        self.jwt_secret: str = os.getenv("JWT_SECRET", "default_dev_jwt_secret_please_change")
        self.company_name: str = os.getenv("COMPANY_NAME", "ERP")
        self.scan_interval_seconds: int = int(
            os.getenv("CAMERA_SCAN_INTERVAL", os.getenv("SCAN_INTERVAL_SECONDS", "60")) or "60"
        )
        self.min_incident_seconds: int = int(
            os.getenv("CAMERA_MIN_INCIDENT", os.getenv("MIN_INCIDENT_SECONDS", "1800")) or "1800"
        )

        # Kế thừa mặc định SMTP của ERP (nếu người dùng chưa cấu hình riêng cho Camera)
        self.default_mail_host: str = os.getenv("MAIL_HOST", "")
        self.default_mail_port: int = int(os.getenv("MAIL_PORT", "587") or "587")
        self.default_mail_user: str = os.getenv("MAIL_USER", "")
        self.default_mail_pass: str = os.getenv("MAIL_PASS", "")

        self.host: str = os.getenv("CAMERA_HOST", "0.0.0.0")
        self.port: int = int(os.getenv("CAMERA_PORT", "8000") or "8000")

    @property
    def pg_connect_kwargs(self) -> Dict[str, Any]:
        return parse_pg_connect_kwargs(self.database_url)


settings = Settings()
