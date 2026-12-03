import os
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode


def sanitize_pg_dsn(raw_url: str) -> str:
    """Loại bỏ query param Prisma (?schema=public) để psycopg2 kết nối trực tiếp PostgreSQL."""
    if not raw_url:
        return "postgresql://erp_admin:ErpStrongPass2026@db:5432/erp_itam"
    parts = urlsplit(raw_url.strip())
    q = [(k, v) for k, v in parse_qsl(parts.query) if k.lower() != "schema"]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(q), parts.fragment))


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
