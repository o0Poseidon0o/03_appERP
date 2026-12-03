import asyncio
import logging
from typing import Any, Dict, Optional

import jwt
from config import settings
from database import get_pool, acquire_conn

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
    def _query_user_sync(user_id: str) -> Optional[Dict[str, Any]]:
        pool = get_pool()
        if not pool:
            return None
        with acquire_conn(pool) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, email, "fullName", "isActive", "roleId"
                    FROM public."User"
                    WHERE id = %s
                    """,
                    (user_id,),
                )
                user_row = cur.fetchone()
                if not user_row or not user_row[3]:
                    return None

                uid, email, full_name, _is_active, role_id = user_row

                cur.execute(
                    'SELECT "permissionId" FROM public."RolePermission" WHERE "roleId" = %s',
                    (role_id,),
                )
                role_perms = {r[0] for r in cur.fetchall()}

                cur.execute(
                    'SELECT "permissionId" FROM public."UserPermission" WHERE "userId" = %s',
                    (uid,),
                )
                user_perms = {r[0] for r in cur.fetchall()}

                perms = role_perms | user_perms
                is_admin = role_id == "ROLE-ADMIN"
                can_manage = is_admin or ("CAMERA_MANAGE" in perms)
                can_view = can_manage or ("CAMERA_VIEW" in perms) or ("ITAM_ASSET_VIEW" in perms)

                return {
                    "id": uid,
                    "email": email,
                    "fullName": full_name,
                    "roleId": role_id,
                    "permissions": sorted(perms),
                    "isAdmin": is_admin,
                    "canManage": can_manage,
                    "canView": can_view,
                }

    @staticmethod
    async def get_erp_user_with_permissions(user_id: str) -> Optional[Dict[str, Any]]:
        try:
            return await asyncio.to_thread(AuthService._query_user_sync, user_id)
        except Exception as e:
            logger.error(f"Error querying ERP user permissions for {user_id}: {e}")
            return None
