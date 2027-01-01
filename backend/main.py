import asyncio
import os
import uuid
from datetime import datetime
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from backend.db_mysql import test_connection
from backend.database import db
from backend.dependencies import get_current_user, save_uploaded_image
from backend.services.realtime_bus import realtime_bus
from backend.routers import (
    auth_router,
    plant_router,
    order_router,
    payment_router,
    guest_router,
    customer_router,
    sales_router,
    cultivation_router,
    admin_router,
    chat_router,
)

app = FastAPI(
    title="HOA NÔNG SEEDLINGS API - Hệ Thống Quản Lý Cây Giống Chuẩn F1",
    description="Hệ thống API RESTful phân quyền theo 5 Tác nhân: Quản trị viên, Khách hàng, Nhân viên bán hàng, Nhân viên canh tác và Khách vãng lai.",
    version="2.5.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)         # Xác thực, OAuth Google, OTP Quên/Đổi mật khẩu
app.include_router(admin_router.router)        # A) Quản trị viên
app.include_router(customer_router.router)     # B) Khách hàng
app.include_router(sales_router.router)        # C) Nhân viên bán hàng
app.include_router(cultivation_router.router)  # D) Nhân viên trồng trọt & cẩm nang
app.include_router(guest_router.router)        # E) Khách vãng lai

app.include_router(plant_router.router)
app.include_router(order_router.router)
app.include_router(payment_router.router)
app.include_router(chat_router.router)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
INDEX_HTML_PATH = os.path.join(FRONTEND_DIR, "index.html")
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOADS_DIR, exist_ok=True)
os.makedirs(FRONTEND_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")


def _resolve_realtime_topics(path: str, method: str) -> list:
    if method not in ("POST", "PUT", "PATCH", "DELETE"):
        return []
    if (
        not path.startswith("/api/")
        or path.startswith("/api/auth/")
        or path.startswith("/api/uploads/")
        or path.startswith("/api/guides/upload-image")
        or path.startswith("/api/guides/import-image-url")
        or path.startswith("/api/guides/plant-api/")
        or path == "/api/orders/coupons/apply"
    ):
        return []
    if path.startswith("/api/guides/varieties") or path.startswith("/api/guides/batches"):
        return ["plants", "guides", "inventory", "analytics"]
    if path.startswith("/api/admin/categories"):
        return ["categories", "plants", "guides"]
    if path.startswith("/api/admin/articles") or path.startswith("/api/admin/automation/rss"):
        return ["articles"]
    if path.startswith("/api/admin/users") or path.startswith("/api/customer/profile"):
        return ["users"]
    if path.startswith("/api/sales/coupons") or path.startswith("/api/sales/flash-sale"):
        return ["promotions", "plants"]
    if path.startswith("/api/customer/reviews") or path.startswith("/api/sales/reviews"):
        return ["reviews", "plants", "analytics"]
    if path.startswith("/api/chat/"):
        return ["chat"]
    if (
        path.startswith("/api/orders")
        or path.startswith("/api/payments")
        or path.startswith("/api/sales/orders")
        or path.startswith("/api/customer/orders")
    ):
        return ["orders", "plants", "inventory", "analytics"]
    return ["all"]


@app.middleware("http")
async def add_static_no_cache_headers(request: Request, call_next):
    """Đảm bảo trình duyệt luôn kiểm tra JS/CSS mới nhất và tự động phát sự kiện SSE khi dữ liệu thay đổi."""
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.startswith("/static/js/") or path.startswith("/static/css/"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    elif 200 <= response.status_code < 300:
        topics = _resolve_realtime_topics(path, request.method.upper())
        if topics:
            realtime_bus.publish(topics, source=f"{request.method.upper()} {path}")
    return response

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".jfif"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".ogg", ".m4v"}
MAX_MEDIA_SIZE_BYTES = 30 * 1024 * 1024


@app.post("/api/uploads/image", dependencies=[Depends(get_current_user)], summary="Tải lên hình ảnh từ máy tính lên máy chủ", tags=["Hệ Thống"])
async def upload_image(file: UploadFile = File(...)):
    return await save_uploaded_image(file, subdir="", filename_prefix="img")


@app.post("/api/uploads/media", dependencies=[Depends(get_current_user)], summary="Tải lên ảnh hoặc video từ máy tính (dùng cho đánh giá sản phẩm)", tags=["Hệ Thống"])
async def upload_media(file: UploadFile = File(...)):
    """Lưu file ảnh hoặc video tải từ File Explorer vào uploads/ và trả về URL + loại media."""
    orig_name = file.filename or "media"
    ext = os.path.splitext(orig_name)[1].lower()
    content_type = (file.content_type or "").lower()

    media_type = None
    if ext in ALLOWED_IMAGE_EXTENSIONS or content_type.startswith("image/"):
        media_type = "image"
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            ext = ".png" if "png" in content_type else (".webp" if "webp" in content_type else ".jpg")
    elif ext in ALLOWED_VIDEO_EXTENSIONS or content_type.startswith("video/"):
        media_type = "video"
        if ext not in ALLOWED_VIDEO_EXTENSIONS:
            ext = ".webm" if "webm" in content_type else (".mov" if "quicktime" in content_type else ".mp4")
    else:
        raise HTTPException(
            status_code=400,
            detail="Định dạng tệp không được hỗ trợ! Chỉ chấp nhận ảnh (JPG, PNG, WEBP, GIF) hoặc video (MP4, WEBM, MOV).",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Tệp trống, vui lòng chọn tệp khác!")
    if len(raw_bytes) > MAX_MEDIA_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="Dung lượng tệp vượt quá 30MB, vui lòng chọn tệp nhẹ hơn!")

    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    prefix = "vid" if media_type == "video" else "img"
    saved_name = f"{prefix}_{ts}_{uuid.uuid4().hex[:8]}{ext}"
    save_path = os.path.join(UPLOADS_DIR, saved_name)
    with open(save_path, "wb") as f:
        f.write(raw_bytes)

    return {
        "success": True,
        "filename": saved_name,
        "url": f"/uploads/{saved_name}",
        "mediaType": media_type,
        "size": len(raw_bytes),
        "message": f"Đã tải {'video' if media_type == 'video' else 'hình ảnh'} lên thành công!",
    }


@app.on_event("startup")
def on_startup_seed_accounts():
    """Tự động đảm bảo tài khoản nhân viên mặc định."""
    try:
        db.ensure_default_staff_accounts()
    except Exception as exc:
        print(f"[Startup] Không thể kiểm tra/khởi tạo tài khoản nhân viên bán hàng: {exc}")


@app.on_event("shutdown")
def on_shutdown_realtime_bus():
    realtime_bus.shutdown()


@app.get("/api/events/stream", summary="Luồng sự kiện thời gian thực (Server-Sent Events) tự động đồng bộ dữ liệu", tags=["Hệ Thống"])
async def stream_realtime_events(request: Request):
    sub = realtime_bus.subscribe()
    _, queue = sub

    async def event_generator():
        try:
            yield 'event: ready\ndata: {"ok":true}\n\n'
            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=20.0)
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
                    continue
                if payload is None:
                    break
                yield f"event: sync\ndata: {payload}\n\n"
        except asyncio.CancelledError:
            pass
        finally:
            realtime_bus.unsubscribe(sub)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/", summary="Trang chủ hoặc Giao diện Web", tags=["Hệ Thống"])
def read_root():
    """Phục vụ file index.html nếu mở qua trình duyệt"""
    if os.path.exists(INDEX_HTML_PATH):
        return FileResponse(INDEX_HTML_PATH)
    return {
        "message": "Chào mừng đến với API Trung Tâm Giống Cây Trồng HOA NÔNG SEEDLINGS",
        "docs": "/docs",
        "version": "2.5.0"
    }


@app.get("/api/health", summary="Kiểm tra trạng thái máy chủ & kết nối MySQL", tags=["Hệ Thống"])
def health_check():
    """Kiểm tra tình trạng sức khỏe hệ thống API và kết nối MySQL"""
    mysql_status = test_connection()
    return {
        "status": "healthy" if mysql_status.get("connected") else "degraded",
        "service": "HOANONG Seedlings Variety & Agriculture Management System",
        "database": mysql_status,
        "actors": [
            "A) Quản trị viên (Admin): Quản lý người dùng, danh mục giống cây, đăng tin, báo cáo doanh thu",
            "B) Khách hàng (Customer): Thông tin cá nhân, xem sản phẩm, đặt hàng, lịch sử, trạng thái đơn, đánh giá",
            "C) Nhân viên bán hàng (Sales Staff): Chi tiết sản phẩm, tồn kho, cập nhật đơn hàng, thẻ giảm giá, phản hồi đánh giá",
            "D) Nhân viên canh tác (Cultivation Staff): Thông tin giống cây trồng, cẩm nang canh tác, chi tiết cẩm nang, quản lý & cập nhật lô canh tác",
            "E) Khách vãng lai (Guest): Đăng ký tài khoản, xem bài viết, xem đánh giá, xem giống cây trồng"
        ],
        "version": "3.0.0-mysql"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
