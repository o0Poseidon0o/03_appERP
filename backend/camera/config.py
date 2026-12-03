import os
import re
from pathlib import Path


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


def sanitize_pg_dsn(raw_url: str) -> str:
    """Loại bỏ query param Prisma (?schema=public) mà KHÔNG làm hỏng ký tự đặc biệt trong mật khẩu."""
    if not raw_url:
        return "postgresql://erp_admin:ErpStrongPass2026@db:5432/erp_itam"
    cleaned = raw_url.strip()
    if len(cleaned) >= 2 and ((cleaned[0] == '"' and cleaned[-1] == '"') or (cleaned[0] == "'" and cleaned[-1] == "'")):
        cleaned = cleaned[1:-1].strip()
    if "?" not in cleaned:
        return cleaned
    base, query = cleaned.split("?", 1)
    kept_params = [
        part for part in query.split("&")
        if part and not re.match(r"^schema=", part, flags=re.IGNORECASE)
    ]
    return f"{base}?{'&'.join(kept_params)}" if kept_params else base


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
    def pg_dsn(self) -> str:
        return sanitize_pg_dsn(self.database_url)


settings = Settings()
