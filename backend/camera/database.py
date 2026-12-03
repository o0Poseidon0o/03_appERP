import asyncio
import json
import logging
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional, Tuple, Union

from psycopg2.pool import ThreadedConnectionPool
from config import settings

# Múi giờ Việt Nam (UTC+7)
VN_TZ = timezone(timedelta(hours=7))

logger = logging.getLogger("camera_manager.db")


def get_vn_now() -> datetime:
    """Trả về thời gian hiện tại chuẩn múi giờ Việt Nam (UTC+7)."""
    return datetime.now(VN_TZ)


def to_aware_vn(dt: Any) -> Optional[datetime]:
    """Chuyển đổi datetime/ISO string sang UTC+7 đảm bảo có timezone."""
    if dt is None:
        return None
    if isinstance(dt, str):
        try:
            dt = datetime.fromisoformat(dt.replace("Z", "+00:00"))
        except Exception:
            return None
    if isinstance(dt, datetime):
        if dt.tzinfo is not None:
            return dt.astimezone(VN_TZ)
        return dt.replace(tzinfo=timezone.utc).astimezone(VN_TZ)
    return None


def _encode_doc(obj: Any) -> Any:
    """Mã hóa đệ quy dict/list sang JSON-safe, giữ nguyên kiểu datetime bằng tag __dt__."""
    if isinstance(obj, datetime):
        return {"__dt__": to_aware_vn(obj).isoformat()}
    if isinstance(obj, dict):
        return {k: _encode_doc(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_encode_doc(v) for v in obj]
    return obj


def _decode_doc(obj: Any) -> Any:
    """Giải mã JSONB từ PostgreSQL, khôi phục lại datetime có timezone VN_TZ."""
    if isinstance(obj, dict):
        if len(obj) == 1 and "__dt__" in obj and isinstance(obj["__dt__"], str):
            return to_aware_vn(obj["__dt__"])
        return {k: _decode_doc(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_decode_doc(v) for v in obj]
    return obj


def _normalize_comparable(val: Any) -> Any:
    if isinstance(val, datetime):
        return to_aware_vn(val)
    return val


def _match_condition(doc: Dict[str, Any], key: str, cond: Any) -> bool:
    if key == "$or":
        return any(_match_query(doc, sub) for sub in cond)
    if key == "$and":
        return all(_match_query(doc, sub) for sub in cond)

    val = doc.get(key)

    if isinstance(cond, dict):
        for op, expected in cond.items():
            if op == "$in":
                if val not in expected:
                    return False
            elif op == "$nin":
                if val in expected:
                    return False
            elif op == "$ne":
                if _normalize_comparable(val) == _normalize_comparable(expected):
                    return False
            elif op == "$gte":
                if val is None or _normalize_comparable(val) < _normalize_comparable(expected):
                    return False
            elif op == "$lte":
                if val is None or _normalize_comparable(val) > _normalize_comparable(expected):
                    return False
            elif op == "$gt":
                if val is None or _normalize_comparable(val) <= _normalize_comparable(expected):
                    return False
            elif op == "$lt":
                if val is None or _normalize_comparable(val) >= _normalize_comparable(expected):
                    return False
            else:
                if val != cond:
                    return False
        return True

    return _normalize_comparable(val) == _normalize_comparable(cond)


def _match_query(doc: Dict[str, Any], query: Optional[Dict[str, Any]]) -> bool:
    if not query:
        return True
    for k, v in query.items():
        if not _match_condition(doc, k, v):
            return False
    return True


def _sort_docs(docs: List[Dict[str, Any]], sort_spec: List[Tuple[str, int]]) -> List[Dict[str, Any]]:
    result = list(docs)
    for field, direction in reversed(sort_spec):
        reverse = direction < 0

        def _key(item: Dict[str, Any]):
            v = _normalize_comparable(item.get(field))
            if v is None:
                return (1, "")
            if isinstance(v, datetime):
                return (0, v.timestamp())
            if isinstance(v, (int, float)):
                return (0, float(v))
            return (0, str(v).lower())

        try:
            result.sort(key=_key, reverse=reverse)
        except TypeError:
            result.sort(key=lambda item: str(item.get(field) or ""), reverse=reverse)
    return result


class InsertOneResult:
    def __init__(self, inserted_id: str):
        self.inserted_id = inserted_id


class InsertManyResult:
    def __init__(self, inserted_ids: List[str]):
        self.inserted_ids = inserted_ids


class UpdateResult:
    def __init__(self, matched_count: int, modified_count: int):
        self.matched_count = matched_count
        self.modified_count = modified_count


class DeleteResult:
    def __init__(self, deleted_count: int):
        self.deleted_count = deleted_count


@contextmanager
def acquire_conn(pool: ThreadedConnectionPool):
    conn = pool.getconn()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        pool.putconn(conn)


class PgCursor:
    def __init__(self, collection: "PgCollection", query: Optional[Dict[str, Any]] = None):
        self._collection = collection
        self._query = query or {}
        self._sort_spec: List[Tuple[str, int]] = []
        self._limit_val: Optional[int] = None

    def sort(self, key_or_list: Union[str, List[Tuple[str, int]]], direction: int = 1) -> "PgCursor":
        if isinstance(key_or_list, str):
            self._sort_spec = [(key_or_list, direction)]
        else:
            self._sort_spec = list(key_or_list)
        return self

    def limit(self, n: int) -> "PgCursor":
        self._limit_val = n
        return self

    async def to_list(self, length: Optional[int] = None) -> List[Dict[str, Any]]:
        docs = await self._collection._fetch_all_matching(self._query)
        if self._sort_spec:
            docs = _sort_docs(docs, self._sort_spec)
        cap = self._limit_val if self._limit_val is not None else length
        if cap is not None:
            docs = docs[:cap]
        return docs


class PgCollection:
    """Lớp lưu trữ Document trên bảng JSONB trong PostgreSQL public."camera_*" (đã khai báo chuẩn trong Prisma)."""

    def __init__(self, pool: ThreadedConnectionPool, table_name: str):
        self._pool = pool
        self._table = f'public."{table_name}"'

    def _fetch_all_sync(self, query: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        with acquire_conn(self._pool) as conn:
            with conn.cursor() as cur:
                if query and list(query.keys()) == ["_id"] and not isinstance(query["_id"], dict):
                    cur.execute(f"SELECT id, doc::text FROM {self._table} WHERE id = %s", (str(query["_id"]),))
                    row = cur.fetchone()
                    if not row:
                        return []
                    doc = _decode_doc(json.loads(row[1]))
                    doc["_id"] = row[0]
                    return [doc]

                cur.execute(f"SELECT id, doc::text FROM {self._table} ORDER BY created_at ASC")
                rows = cur.fetchall()
                matched: List[Dict[str, Any]] = []
                for row in rows:
                    doc = _decode_doc(json.loads(row[1]))
                    doc["_id"] = row[0]
                    if _match_query(doc, query):
                        matched.append(doc)
                return matched

    async def _fetch_all_matching(self, query: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        return await asyncio.to_thread(self._fetch_all_sync, query)

    def find(self, query: Optional[Dict[str, Any]] = None) -> PgCursor:
        return PgCursor(self, query)

    async def find_one(
        self,
        query: Optional[Dict[str, Any]] = None,
        sort: Optional[List[Tuple[str, int]]] = None,
    ) -> Optional[Dict[str, Any]]:
        docs = await self._fetch_all_matching(query)
        if not docs:
            return None
        if sort:
            docs = _sort_docs(docs, sort)
        return docs[0]

    async def count_documents(self, query: Optional[Dict[str, Any]] = None) -> int:
        if not query:
            def _count():
                with acquire_conn(self._pool) as conn:
                    with conn.cursor() as cur:
                        cur.execute(f"SELECT COUNT(*) FROM {self._table}")
                        return int(cur.fetchone()[0] or 0)
            return await asyncio.to_thread(_count)
        docs = await self._fetch_all_matching(query)
        return len(docs)

    async def insert_one(self, doc: Dict[str, Any]) -> InsertOneResult:
        copy = dict(doc)
        doc_id = str(copy.get("_id") or uuid.uuid4().hex[:24])
        copy["_id"] = doc_id
        encoded = json.dumps(_encode_doc(copy), ensure_ascii=False)

        def _ins():
            with acquire_conn(self._pool) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"INSERT INTO {self._table} (id, doc) VALUES (%s, %s::jsonb)",
                        (doc_id, encoded),
                    )

        await asyncio.to_thread(_ins)
        doc["_id"] = doc_id
        return InsertOneResult(doc_id)

    async def insert_many(self, docs: List[Dict[str, Any]]) -> InsertManyResult:
        prepared: List[Tuple[str, str]] = []
        ids: List[str] = []
        for doc in docs:
            copy = dict(doc)
            doc_id = str(copy.get("_id") or uuid.uuid4().hex[:24])
            copy["_id"] = doc_id
            doc["_id"] = doc_id
            prepared.append((doc_id, json.dumps(_encode_doc(copy), ensure_ascii=False)))
            ids.append(doc_id)

        def _ins_many():
            with acquire_conn(self._pool) as conn:
                with conn.cursor() as cur:
                    for doc_id, encoded in prepared:
                        cur.execute(
                            f"INSERT INTO {self._table} (id, doc) VALUES (%s, %s::jsonb)",
                            (doc_id, encoded),
                        )

        await asyncio.to_thread(_ins_many)
        return InsertManyResult(ids)

    async def update_one(
        self,
        query: Dict[str, Any],
        update: Dict[str, Any],
        upsert: bool = False,
    ) -> UpdateResult:
        existing = await self.find_one(query)
        set_fields = update.get("$set", update)
        if not existing:
            if not upsert:
                return UpdateResult(0, 0)
            new_doc: Dict[str, Any] = {}
            for k, v in query.items():
                if not k.startswith("$") and not isinstance(v, dict):
                    new_doc[k] = v
            new_doc.update(set_fields)
            await self.insert_one(new_doc)
            return UpdateResult(0, 1)

        existing.update(set_fields)
        doc_id = str(existing["_id"])
        encoded = json.dumps(_encode_doc(existing), ensure_ascii=False)

        def _upd():
            with acquire_conn(self._pool) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"UPDATE {self._table} SET doc = %s::jsonb WHERE id = %s",
                        (encoded, doc_id),
                    )

        await asyncio.to_thread(_upd)
        return UpdateResult(1, 1)

    async def update_many(self, query: Dict[str, Any], update: Dict[str, Any]) -> UpdateResult:
        docs = await self._fetch_all_matching(query)
        if not docs:
            return UpdateResult(0, 0)
        set_fields = update.get("$set", update)

        def _upd_many():
            with acquire_conn(self._pool) as conn:
                with conn.cursor() as cur:
                    for doc in docs:
                        doc.update(set_fields)
                        doc_id = str(doc["_id"])
                        encoded = json.dumps(_encode_doc(doc), ensure_ascii=False)
                        cur.execute(
                            f"UPDATE {self._table} SET doc = %s::jsonb WHERE id = %s",
                            (encoded, doc_id),
                        )

        await asyncio.to_thread(_upd_many)
        return UpdateResult(len(docs), len(docs))

    async def delete_one(self, query: Dict[str, Any]) -> DeleteResult:
        existing = await self.find_one(query)
        if not existing:
            return DeleteResult(0)
        doc_id = str(existing["_id"])

        def _del():
            with acquire_conn(self._pool) as conn:
                with conn.cursor() as cur:
                    cur.execute(f"DELETE FROM {self._table} WHERE id = %s", (doc_id,))

        await asyncio.to_thread(_del)
        return DeleteResult(1)

    async def delete_many(self, query: Dict[str, Any]) -> DeleteResult:
        docs = await self._fetch_all_matching(query)
        if not docs:
            return DeleteResult(0)
        ids = [str(d["_id"]) for d in docs]

        def _del_many():
            with acquire_conn(self._pool) as conn:
                with conn.cursor() as cur:
                    cur.execute(f"DELETE FROM {self._table} WHERE id = ANY(%s)", (ids,))

        await asyncio.to_thread(_del_many)
        return DeleteResult(len(ids))


class PgDatabase:
    def __init__(self, pool: ThreadedConnectionPool):
        self.pool = pool
        self.devices = PgCollection(pool, "camera_devices")
        self.channels = PgCollection(pool, "camera_channels")
        self.events = PgCollection(pool, "camera_events")
        self.settings = PgCollection(pool, "camera_settings")


class DatabaseState:
    pool: Optional[ThreadedConnectionPool] = None
    db: Optional[PgDatabase] = None
    last_error: Optional[str] = None


db_state = DatabaseState()


def _init_pool_sync(connect_kwargs: Dict[str, Any]) -> ThreadedConnectionPool:
    params = dict(connect_kwargs)
    params.setdefault("connect_timeout", 10)
    pool = ThreadedConnectionPool(minconn=1, maxconn=8, **params)
    with acquire_conn(pool) as conn:
        with conn.cursor() as cur:
            for tbl in ("camera_devices", "camera_channels", "camera_events", "camera_settings"):
                cur.execute(
                    f"""
                    CREATE TABLE IF NOT EXISTS public."{tbl}" (
                        id TEXT PRIMARY KEY,
                        doc JSONB NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                    """
                )
    return pool


async def try_connect_once() -> bool:
    """Thử kết nối PostgreSQL 1 lần; không ném lỗi chết tiến trình FastAPI."""
    if db_state.db is not None and db_state.pool is not None:
        return True
    connect_kwargs = settings.pg_connect_kwargs
    try:
        pool = await asyncio.to_thread(_init_pool_sync, connect_kwargs)
        db_state.pool = pool
        db_state.db = PgDatabase(pool)
        db_state.last_error = None
        logger.info(
            f"✅ Camera module connected to ERP PostgreSQL "
            f"({connect_kwargs.get('host', 'db')}:{connect_kwargs.get('port', 5432)}/{connect_kwargs.get('dbname', '')})!"
        )
        return True
    except Exception as e:
        db_state.last_error = str(e)
        logger.warning(f"Camera PostgreSQL connection failed: {e}")
        return False


async def connect_to_db(max_attempts: int = 3, delay_seconds: float = 2.0) -> bool:
    """Kết nối chung PostgreSQL của ERP (không crash uvicorn nếu DB tạm chưa sẵn sàng)."""
    for attempt in range(1, max_attempts + 1):
        logger.info(f"Connecting Camera module to ERP PostgreSQL (attempt {attempt}/{max_attempts})...")
        if await try_connect_once():
            return True
        if attempt < max_attempts:
            await asyncio.sleep(delay_seconds)
    logger.error(f"Camera DB not ready after {max_attempts} initial attempts: {db_state.last_error}. Will keep retrying in background.")
    return False


async def reconnect_loop(interval_seconds: int = 5):
    """Tự động thử kết nối lại PostgreSQL định kỳ nếu lúc khởi động chưa kết nối được."""
    while db_state.db is None:
        await asyncio.sleep(interval_seconds)
        if await try_connect_once():
            break


async def close_db_connection():
    if db_state.pool:
        db_state.pool.closeall()
        db_state.pool = None
        db_state.db = None
        logger.info("PostgreSQL connection pool closed.")


def get_db() -> Optional[PgDatabase]:
    return db_state.db


def get_pool() -> Optional[ThreadedConnectionPool]:
    return db_state.pool


def get_last_db_error() -> Optional[str]:
    return db_state.last_error
