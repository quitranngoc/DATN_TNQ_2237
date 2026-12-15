import os
import uuid
from datetime import datetime
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.db_mysql import test_connection
from backend.database import db
from backend.services.article_rss_service import rss_news_service
from backend.services.cultivation_ai_service import plant_api_service
from backend.services.article_scheduler_service import rss_scheduler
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
)

# Khởi tạo ứng dụng FastAPI đa mô-đun (Modular Architecture)
app = FastAPI(
    title="HOA NÔNG SEEDLINGS API - Hệ Thống Quản Lý Cây Giống Chuẩn F1",
    description="Hệ thống API RESTful phân quyền theo 5 Tác nhân: Quản trị viên, Khách hàng, Nhân viên bán hàng, Nhân viên canh tác và Khách vãng lai.",
    version="2.5.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# Cấu hình CORS để frontend HTML/JS gọi API không bị chặn
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Đăng ký các Router chức năng theo 5 Tác nhân chính (Actors) & Xác thực
app.include_router(auth_router.router)         # Xác thực, OAuth Google, OTP Quên/Đổi mật khẩu
app.include_router(admin_router.router)        # A) Quản trị viên
app.include_router(customer_router.router)     # B) Khách hàng
app.include_router(sales_router.router)        # C) Nhân viên bán hàng
app.include_router(cultivation_router.router)  # D) Nhân viên trồng trọt & cẩm nang
app.include_router(guest_router.router)        # E) Khách vãng lai

# Các router nền tảng cho Gian hàng trực tuyến
app.include_router(plant_router.router)
app.include_router(order_router.router)
app.include_router(payment_router.router)

# Đường dẫn tới thư mục giao diện frontend/ và thư mục ảnh tải lên uploads/
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
INDEX_HTML_PATH = os.path.join(FRONTEND_DIR, "index.html")
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOADS_DIR, exist_ok=True)
os.makedirs(FRONTEND_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")


@app.middleware("http")
async def add_static_no_cache_headers(request: Request, call_next):
    """Đảm bảo trình duyệt luôn kiểm tra lại JS/CSS mới nhất khi tải trang, không bị kẹt cache cũ."""
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.startswith("/static/js/") or path.startswith("/static/css/"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".jfif"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".ogg", ".m4v"}
MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024   # 10 MB
MAX_MEDIA_SIZE_BYTES = 30 * 1024 * 1024   # 30 MB (cho ảnh hoặc video)


@app.post("/api/uploads/image", summary="Tải lên hình ảnh từ máy tính lên máy chủ", tags=["Hệ Thống"])
async def upload_image(file: UploadFile = File(...)):
    """Lưu file ảnh tải từ File Explorer vào thư mục uploads/ và trả về URL truy cập."""
    orig_name = file.filename or "image.jpg"
    ext = os.path.splitext(orig_name)[1].lower()
    content_type = (file.content_type or "").lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        if content_type == "image/png":
            ext = ".png"
        elif content_type == "image/webp":
            ext = ".webp"
        elif content_type == "image/gif":
            ext = ".gif"
        elif content_type.startswith("image/"):
            ext = ".jpg"
        else:
            raise HTTPException(
                status_code=400,
                detail="Định dạng tệp không hợp lệ! Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF.",
            )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Tệp ảnh trống, vui lòng chọn tệp khác!")
    if len(raw_bytes) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="Kích thước ảnh vượt quá 10MB, vui lòng chọn ảnh nhẹ hơn!")

    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    saved_name = f"img_{ts}_{uuid.uuid4().hex[:8]}{ext}"
    save_path = os.path.join(UPLOADS_DIR, saved_name)
    with open(save_path, "wb") as f:
        f.write(raw_bytes)

    return {
        "success": True,
        "filename": saved_name,
        "url": f"/uploads/{saved_name}",
        "mediaType": "image",
        "size": len(raw_bytes),
        "message": "Đã tải hình ảnh lên hệ thống thành công!",
    }


@app.post("/api/uploads/media", summary="Tải lên ảnh hoặc video từ máy tính (dùng cho đánh giá sản phẩm)", tags=["Hệ Thống"])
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
    """Tự động đảm bảo tài khoản nhân viên mặc định, schema tự động hóa và khởi chạy lịch RSS."""
    try:
        db.ensure_default_staff_accounts()
    except Exception as exc:
        print(f"[Startup] Không thể kiểm tra/khởi tạo tài khoản nhân viên bán hàng: {exc}")
    try:
        rss_news_service.ensure_schema()
        plant_api_service.ensure_schema()
        rss_scheduler.start()
    except Exception as exc:
        print(f"[Startup] Không thể khởi tạo dịch vụ tự động hóa: {exc}")


@app.on_event("shutdown")
def on_shutdown_stop_scheduler():
    try:
        rss_scheduler.stop()
    except Exception:
        pass


# ================= ROOT & HEALTH CHECK =================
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
