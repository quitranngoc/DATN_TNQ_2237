import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.routers import (
    products,
    cart,
    contact,
    admin,
    customer,
    sales,
    guides,
    guest
)

# Khởi tạo ứng dụng FastAPI đa mô-đun (Modular Architecture)
app = FastAPI(
    title="HOA NÔNG SEEDLINGS API - Hệ Thống Quản Lý Cây Giống Chuẩn F1",
    description="Hệ thống API RESTful phân quyền theo 5 Tác nhân: Quản trị viên, Khách hàng, Nhân viên bán hàng, Nhân viên hướng dẫn và Khách vãng lai.",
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

# Đăng ký các Router chức năng theo 5 Tác nhân chính (Actors)
app.include_router(admin.router)       # A) Quản trị viên
app.include_router(customer.router)    # B) Khách hàng
app.include_router(sales.router)       # C) Nhân viên bán hàng
app.include_router(guides.router)      # D) Nhân viên hướng dẫn
app.include_router(guest.router)       # E) Khách vãng lai

# Các router nền tảng cho Gian hàng trực tuyến
app.include_router(products.router)
app.include_router(cart.router)
app.include_router(contact.router)

# Đường dẫn tới thư mục gốc chứa file index.html
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX_HTML_PATH = os.path.join(BASE_DIR, "index.html")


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


@app.get("/api/health", summary="Kiểm tra trạng thái máy chủ", tags=["Hệ Thống"])
def health_check():
    """Kiểm tra tình trạng sức khỏe hệ thống API và các tác nhân"""
    return {
        "status": "healthy",
        "service": "HOANONG Seedlings Variety & Agriculture Management System",
        "actors": [
            "A) Quản trị viên (Admin): Quản lý người dùng, danh mục giống cây, đăng tin, báo cáo doanh thu",
            "B) Khách hàng (Customer): Thông tin cá nhân, xem sản phẩm, đặt hàng, lịch sử, trạng thái đơn, đánh giá",
            "C) Nhân viên bán hàng (Sales Staff): Chi tiết sản phẩm, tồn kho, cập nhật đơn hàng, thẻ giảm giá, phản hồi đánh giá",
            "D) Nhân viên hướng dẫn (Guide Staff): Thông tin giống cây trồng, cẩm nang canh tác, chi tiết cẩm nang",
            "E) Khách vãng lai (Guest): Đăng ký tài khoản, xem bài viết, xem đánh giá, xem giống cây trồng"
        ],
        "version": "2.5.0"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
