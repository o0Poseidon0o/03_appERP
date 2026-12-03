import logging
from typing import Any, Dict, Optional

import jwt
from config import settings
from database import get_pool

logger = logging.getLogger("camera_manager.auth")


class AuthService:
    """Xác thực trực tiếp bằng JWT Token & phân quyền RBAC của hệ thống ERP (chung 1 lần đăng nhập)."""

    @staticmethod
    def verify_erp_token(token: str) -> Optional[Dict[str, Any]]:
        if not token:
            return None
        try:
            payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
            if not payload or not payload.get("id"):
                return None
            return payload
        except jwt.ExpiredSignatureError:
            logger.info("ERP JWT token expired")
            return None
        except Exception as e:
            logger.warning(f"Invalid ERP JWT token: {e}")
            return None

    @staticmethod
    async def get_erp_user_with_permissions(user_id: str) -> Optional[Dict[str, Any]]:
        pool = get_pool()
        if not pool:
            return None

        try:
            async with pool.acquire() as conn:
                user_row = await conn.fetchrow(
                    """
                    SELECT id, email, "fullName", "isActive", "roleId"
                    FROM public."User"
                    WHERE id = $1
                    """,
                    user_id,
                )
                if not user_row or not user_row["isActive"]:
                    return None

                role_id = user_row["roleId"]
                role_perms = await conn.fetch(
                    """
                    SELECT "permissionId" FROM public."RolePermission" WHERE "roleId" = $1
                    """,
                    role_id,
                )
                user_perms = await conn.fetch(
                    """
                    SELECT "permissionId" FROM public."UserPermission" WHERE "userId" = $1
                    """,
                    user_id,
                )

                perms = {r["permissionId"] for r in role_perms} | {r["permissionId"] for r in user_perms}
                is_admin = role_id == "ROLE-ADMIN"
                can_manage = is_admin or ("CAMERA_MANAGE" in perms)
                can_view = can_manage or ("CAMERA_VIEW" in perms) or ("ITAM_ASSET_VIEW" in perms)

                return {
                    "id": user_row["id"],
                    "email": user_row["email"],
                    "fullName": user_row["fullName"],
                    "roleId": role_id,
                    "permissions": sorted(perms),
                    "isAdmin": is_admin,
                    "canManage": can_manage,
                    "canView": can_view,
                }
        except Exception as e:
            logger.error(f"Error querying ERP user permissions for {user_id}: {e}")
            return None
