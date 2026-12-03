import os
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from pydantic_settings import BaseSettings
from dotenv import load_dotenv

load_dotenv()


def sanitize_pg_dsn(raw_url: str) -> str:
    """Loại bỏ query param Prisma (?schema=public) để asyncpg kết nối trực tiếp PostgreSQL."""
    if not raw_url:
        return "postgresql://erp_admin:ErpStrongPass2026@db:5432/erp_itam"
    parts = urlsplit(raw_url.strip())
    q = [(k, v) for k, v in parse_qsl(parts.query) if k.lower() != "schema"]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(q), parts.fragment))


class Settings(BaseSettings):
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql://erp_admin:ErpStrongPass2026@db:5432/erp_itam?schema=public",
    )
    jwt_secret: str = os.getenv("JWT_SECRET", "default_dev_jwt_secret_please_change")
    company_name: str = os.getenv("COMPANY_NAME", "ERP")
    scan_interval_seconds: int = int(os.getenv("SCAN_INTERVAL_SECONDS", "60"))
    min_incident_seconds: int = int(os.getenv("MIN_INCIDENT_SECONDS", "1800"))

    # Kế thừa mặc định SMTP của ERP (nếu người dùng chưa cấu hình riêng cho Camera)
    default_mail_host: str = os.getenv("MAIL_HOST", "")
    default_mail_port: int = int(os.getenv("MAIL_PORT", "587") or "587")
    default_mail_user: str = os.getenv("MAIL_USER", "")
    default_mail_pass: str = os.getenv("MAIL_PASS", "")

    host: str = os.getenv("HOST", "0.0.0.0")
    port: int = int(os.getenv("PORT", "8000"))

    @property
    def pg_dsn(self) -> str:
        return sanitize_pg_dsn(self.database_url)


settings = Settings()
