"""Private PGN rehearsal. Two fictional actors per temporary browser session.
No real credentials, account data, stored originals or production ledger access.
"""
from contextlib import closing, contextmanager
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from secrets import token_urlsafe
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore
from typing import Literal
from uuid import UUID, uuid4
import gzip
import json
import re
import sqlite3
import time

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartParser, MultiPartException

try:
    import pillow_heif
    pillow_heif.register_heif_opener(thumbnails=False, depth_images=False, aux_images=False)
except ImportError:
    pillow_heif = None

START = datetime(2026, 12, 27, tzinfo=UTC)
END = START + timedelta(days=7)
PREFIX, COOKIE = "/pgn/api/v1", "pgn_rehearsal"
NAMES = {"member": "小满", "reviewer": "山野"}
TTL = 3 * 3600
MAX_FILE = 12 * 1024**2
MAX_BODY = MAX_FILE + 64 * 1024
FIELDS = "id,created,status,targets,lon,lat,heading,note,reason,award,version"
FORMATS = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".heic": "HEIF", ".heif": "HEIF"}
SCHEMA = """
CREATE TABLE sessions(token TEXT PRIMARY KEY, role TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE photos(
  sid TEXT REFERENCES sessions(token) ON DELETE CASCADE, id TEXT PRIMARY KEY, created TEXT,
  status TEXT DEFAULT 'pending', targets TEXT, lon REAL, lat REAL, heading REAL,
  note TEXT, reason TEXT DEFAULT '', award INTEGER NOT NULL DEFAULT 0, version INTEGER DEFAULT 1,
  request TEXT, fingerprint TEXT, digest TEXT, preview BLOB, driveId TEXT,
  UNIQUE(sid,request), UNIQUE(sid,digest)
);
-- A session has exactly one fictional submitting member. Keep the daily entitlement
-- after withdrawal, independently of the active map coverage.
CREATE UNIQUE INDEX one_bonus ON photos(sid, substr(created,1,10)) WHERE award=10;
CREATE TABLE attempts(sid TEXT REFERENCES sessions(token) ON DELETE CASCADE, stamp INTEGER);
"""


class Role(BaseModel):
    role: Literal["member", "reviewer"]


class Revision(BaseModel):
    version: int = Field(strict=True, ge=1)


class Review(Revision):
    status: Literal["approved", "retake", "rejected"]
    reason: str = Field(default="", max_length=500)


class MemoryForm(MultiPartParser):
    spool_max_size = MAX_BODY


def require(ok, code=422, msg="请检查提交内容"):
    if not ok:
        raise HTTPException(code, msg)


def inside(lon, lat, ring):
    odd = False
    for (x, y), (a, b) in zip(ring, ring[1:]):
        if (lat < y) != (lat < b) and lon < x + (lat-y)*(a-x)/(b-y):
            odd = not odd
    return odd


def decode(raw, filename, mime):
    fmt = FORMATS.get(Path(filename).suffix.lower())
    allowed = {"JPEG": ("image/jpeg", "image/jpg"), "PNG": ("image/png",), "HEIF": ("image/heic", "image/heif")}
    require(fmt and mime in (*allowed[fmt], "", None, "application/octet-stream"), 415, "请选择 JPEG、PNG 或 HEIC 照片")
    require(fmt != "HEIF" or pillow_heif, 415, "当前服务器无法解码 HEIC，请转为 JPEG")
    require(0 < len(raw) <= MAX_FILE, 413, "照片为空或超过 12 MiB")
    try:
        with Image.open(BytesIO(raw), formats=[fmt]) as src:
            require(src.width * src.height <= 50_000_000, 413, "照片超过 5000 万像素")
            require(getattr(src, "n_frames", 1) == 1, 415, "只接受静态照片")
            src.verify()
        with Image.open(BytesIO(raw), formats=[fmt]) as src:
            src.load()
            ImageOps.exif_transpose(src, in_place=True)
            image = src.convert("RGB")
        digest = sha256(str(image.size).encode())
        for y in range(0, image.height, 256):
            digest.update(image.crop((0, y, image.width, min(y+256, image.height))).tobytes())
        image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        image.info.clear()
        out = BytesIO()
        image.save(out, "JPEG", quality=86)
        return digest.hexdigest(), out.getvalue()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(415, "无法读取这张照片，请转换为 JPEG 或重新选择") from None


def mount(app, *, clock=lambda: datetime.now(UTC), data_dir=None):
    base = Path(data_dir or Path(__file__).resolve().parents[2] / "pgn")
    ring = json.loads((base / "area.json").read_bytes())["boundary"]
    with gzip.open(base / "atlas.geojson.gz", "rt", encoding="utf-8") as f:
        objects = {x["properties"]["id"] for x in json.load(f)["features"] if x["properties"].get("k") in ("b", "r")}
    folder = TemporaryDirectory(dir="/dev/shm", prefix="pgn-rehearsal-")
    decoder = BoundedSemaphore(1)
    router = APIRouter(prefix=PREFIX)

    @contextmanager
    def db():
        with closing(sqlite3.connect(Path(folder.name) / "private.sqlite", timeout=8)) as c, c:
            c.row_factory = sqlite3.Row
            c.execute("PRAGMA foreign_keys=ON")
            c.execute("PRAGMA secure_delete=ON")
            c.execute("PRAGMA temp_store=MEMORY")
            c.execute("BEGIN IMMEDIATE")
            yield c

    with db() as c:
        c.executescript(SCHEMA)

    @app.middleware("http")
    async def protect(request, call_next):
        if not request.url.path.startswith(PREFIX + "/"):
            return await call_next(request)
        if request.method != "GET":
            expected = request.url.scheme + "://" + request.headers.get("host", "")
            if request.headers.get("origin") != expected or request.headers.get("x-pgn") != "1":
                return JSONResponse({"detail": "请从本站发起操作"}, 403)
            limit = MAX_BODY if request.url.path == PREFIX + "/photos" else 8192
            length = request.headers.get("content-length", "")
            if not length.isdecimal() or len(length) > 10 or int(length) > limit:
                return JSONResponse({"detail": "请求大小未知或超出限制"}, 413)
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    def session_id(c, req, role=None):
        sid = req.cookies.get(COOKIE)
        row = c.execute("SELECT role FROM sessions WHERE token=? AND expires>?", (sid, time.time())).fetchone()
        require(row, 401, "预演会话已过期，请刷新")
        require(not role or row[0] == role, 403, "当前身份无权操作")
        return sid

    def info(c, sid):
        role = c.execute("SELECT role FROM sessions WHERE token=?", (sid,)).fetchone()[0]
        points = c.execute("SELECT coalesce(sum(award),0) FROM photos WHERE sid=?", (sid,)).fetchone()[0]
        return dict(role=role, name=NAMES[role], points=points if role == "member" else 0,
                    starts=START.isoformat(), ends=END.isoformat(), active=START <= clock() < END)

    @router.get("/session")
    def session(request: Request, response: Response):
        with db() as c:
            c.execute("DELETE FROM sessions WHERE expires<=?", (time.time(),))
            sid = request.cookies.get(COOKIE)
            if not c.execute("SELECT 1 FROM sessions WHERE token=?", (sid,)).fetchone():
                sid = token_urlsafe(32)
                c.execute("INSERT INTO sessions VALUES(?, 'member', ?)", (sid, time.time()+TTL))
                response.set_cookie(COOKIE, sid, max_age=TTL, path=PREFIX, httponly=True,
                                    secure=request.url.scheme=="https", samesite="strict")
            return info(c, sid)

    @router.post("/role")
    def switch(request: Request, body: Role):
        with db() as c:
            sid = session_id(c, request)
            c.execute("UPDATE sessions SET role=? WHERE token=?", (body.role, sid))
            return info(c, sid)

    @router.get("/state")
    def state(request: Request):
        with db() as c:
            rows = c.execute("""SELECT targets FROM photos JOIN sessions ON token=sid
                WHERE token=? AND expires>? AND status='approved'""", (request.cookies.get(COOKIE), time.time()))
            return dict(photos=sorted({x for r in rows for x in json.loads(r[0])}), restored=[], needs=[])

    def public(row):
        require(row, 404, "投稿不可用")
        return dict(dict(row), name=NAMES["member"], targets=json.loads(row["targets"]))

    def one(c, sid, key):
        return public(c.execute(f"SELECT {FIELDS} FROM photos WHERE sid=? AND id=?", (sid, key)).fetchone())

    @router.get("/photos")
    def photos(request: Request):
        with db() as c:
            sid = session_id(c, request)
            role = c.execute("SELECT role FROM sessions WHERE token=?", (sid,)).fetchone()[0]
            columns = FIELDS + (",driveId" if role == "member" else "")
            return {"rows": [public(r) for r in c.execute(
                f"SELECT {columns} FROM photos WHERE sid=? ORDER BY created DESC,rowid DESC", (sid,))]}

    @router.get("/photos/{key}/preview")
    def preview(request: Request, key: str):
        with db() as c:
            sid = session_id(c, request)
            row = c.execute("SELECT preview FROM photos WHERE sid=? AND id=?", (sid, key)).fetchone()
            require(row and row[0], 404, "照片不可用")
            return Response(row[0], media_type="image/jpeg")

    @router.post("/photos")
    async def submit(request: Request, response: Response):
        with db() as c:
            sid = session_id(c, request, "member")
            c.execute("DELETE FROM attempts WHERE stamp<?", (time.time()-60,))
            require(c.execute("SELECT count(*) FROM attempts WHERE sid=?", (sid,)).fetchone()[0] < 24,
                    429, "提交过于频繁，请稍后再试")
            c.execute("INSERT INTO attempts VALUES(?,?)", (sid, time.time()))
        try:
            req = str(UUID(request.headers.get("idempotency-key", "")))
            form = await MemoryForm(request.headers, request.stream(), max_files=1,
                                    max_fields=8, max_part_size=8192).parse()
        except (ValueError, KeyError, MultiPartException):
            raise HTTPException(400, "请检查照片表单和请求编号") from None
        try:
            f = form.get("file")
            require(isinstance(f, UploadFile) and len(form) == len(form.multi_items()), 400, "每次提交一张照片")
            require(form.get("rightsAccepted") == "true", 422, "请先阅读并同意投稿授权")
            note = form.get("note", "").strip()
            require(len(note) <= 500)
            drive_id = form.get("driveId") or None
            require(drive_id is None or re.fullmatch(r"[A-Za-z0-9_-]{10,180}", drive_id),
                    422, "请仅填写有效的 Drive 文件编号")
            try:
                lon, lat = float(form["lon"]), float(form["lat"])
                heading = float(form["heading"]) if form.get("heading") else None
                targets = json.loads(form["targets"])
            except (ValueError, KeyError, RecursionError):
                raise HTTPException(422, "请检查站位和拍摄对象") from None
            require(-180 <= lon <= 180 and -90 <= lat <= 90 and inside(lon, lat, ring), 422, "站位超出项目范围")
            require(heading is None or 0 <= heading < 360, 422, "请检查拍摄方位")
            require(isinstance(targets, list) and 1 <= len(targets) <= 80
                    and all(isinstance(t, str) and t in objects for t in targets)
                    and len(set(targets)) == len(targets), 422, "请选择有效的建筑或路段")
            raw = await f.read(MAX_FILE+1)
            require(decoder.acquire(blocking=False), 429, "正在处理其他照片，请稍后重试")
            try:
                digest, jpeg = await run_in_threadpool(decode, raw, f.filename or "", f.content_type)
            finally:
                decoder.release()
        finally:
            await form.close()
        details = (lon, lat, heading, note, json.dumps(targets), drive_id)
        fingerprint = sha256(json.dumps((digest, details)).encode()).hexdigest()
        with db() as c:
            require(sid == session_id(c, request, "member"), 401)
            existing = c.execute("SELECT id,fingerprint FROM photos WHERE sid=? AND request=?", (sid, req)).fetchone()
            if existing:
                require(existing[1] == fingerprint, 409, "同一请求编号不能提交不同内容")
                return one(c, sid, existing[0])
            require(not c.execute("SELECT 1 FROM photos WHERE sid=? AND digest=?", (sid, digest)).fetchone(),
                    409, "照片已提交，请查看上传记录")
            require(c.execute("SELECT count(*) FROM photos WHERE sid=?", (sid,)).fetchone()[0] < 100
                    and c.execute("SELECT coalesce(sum(length(preview)),0) FROM photos").fetchone()[0]+len(jpeg)
                    <= 128 * 1024**2, 429, "演示容量已满")
            key = str(uuid4())
            c.execute("""INSERT INTO photos(sid,id,created,lon,lat,heading,note,targets,driveId,request,fingerprint,digest,preview)
                      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                      (sid, key, clock().astimezone(UTC).isoformat(), *details, req, fingerprint, digest, jpeg))
            response.status_code = 201
            return one(c, sid, key)

    @router.post("/photos/{key}/review")
    def review(request: Request, key: str, body: Review):
        with db() as c:
            sid = session_id(c, request, "reviewer")
            row = one(c, sid, key)
            require(row["version"] == body.version and row["status"] == "pending", 409, "记录已变化，请刷新")
            require(body.status == "approved" or body.reason.strip(), 422, "请填写补拍或驳回原因")
            submitted = datetime.fromisoformat(row["created"])
            eligible = body.status == "approved" and START <= submitted < END
            paid = c.execute("SELECT 1 FROM photos WHERE sid=? AND substr(created,1,10)=? AND award=10",
                             (sid, row["created"][:10])).fetchone()
            c.execute("UPDATE photos SET status=?, reason=?,award=?,version=version+1 WHERE sid=? AND id=?",
                      (body.status, body.reason.strip(), 10 if eligible and not paid else 0, sid, key))
            return one(c, sid, key)

    @router.post("/photos/{key}/withdraw")
    def withdraw(request: Request, key: str, body: Revision):
        with db() as c:
            sid = session_id(c, request, "member")
            row = one(c, sid, key)
            if row["status"] != "withdrawn":
                require(row["version"] == body.version, 409, "记录已变化，请刷新")
                c.execute("""UPDATE photos SET status='withdrawn',targets='[]',lon=NULL,lat=NULL,heading=NULL,
                             note='',reason='',preview=NULL,driveId=NULL,version=version+1 WHERE sid=? AND id=?""", (sid, key))
            return one(c, sid, key)

    app.include_router(router)
