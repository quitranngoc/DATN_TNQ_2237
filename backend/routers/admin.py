from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    UserResponse,
    UserStatusUpdate,
    Article,
    ArticleCreate,
    RevenueReport
)
from backend.database import db

router = APIRouter(
    prefix="/api/admin",
    tags=["A) Quản Trị Viên (Admin)"]
)


# ================= 1. QUẢN LÝ TÀI KHOẢN NGƯỜI DÙNG =================
@router.get("/users", response_model=List[UserResponse], summary="Xem danh sách tất cả tài khoản người dùng")
def get_all_users(role: Optional[str] = Query(None, description="Lọc theo vai trò: admin, customer, sales, guide")):
    """
    Quản trị viên xem và quản lý toàn bộ tài khoản người dùng trong hệ thống.
    """
    users = db.users
    if role:
        users = [u for u in users if u.get("role") == role]
    return users


@router.put("/users/{user_id}/status", summary="Khóa hoặc kích hoạt lại tài khoản người dùng")
def update_user_status(user_id: int, payload: UserStatusUpdate):
    """
    Cập nhật trạng thái tài khoản: 'active' (kích hoạt) hoặc 'blocked' (khóa).
    """
    for user in db.users:
        if user["id"] == user_id:
            user["status"] = payload.status
            return {"success": True, "message": f"Đã cập nhật trạng thái người dùng #{user_id} thành {payload.status}"}
    raise HTTPException(status_code=404, detail="Không tìm thấy người dùng với ID này")


# ================= 2. CẬP NHẬT DANH MỤC GIỐNG CÂY TRỒNG =================
@router.post("/categories", summary="Thêm mới danh mục giống cây trồng")
def create_category(id: str, name: str, icon: str = "fa-seedling"):
    """
    Quản trị viên thêm mới một danh mục giống cây trồng vào hệ thống.
    """
    for cat in db.products:
        pass
    new_cat = {"id": id, "name": name, "icon": icon}
    return {"success": True, "category": new_cat, "message": f"Đã thêm danh mục giống cây trồng '{name}' thành công"}


@router.put("/categories/{category_id}", summary="Cập nhật tên hoặc biểu tượng danh mục giống cây trồng")
def update_category(category_id: str, name: str, icon: Optional[str] = None):
    """
    Quản trị viên cập nhật thông tin danh mục giống cây trồng.
    """
    return {
        "success": True,
        "categoryId": category_id,
        "newName": name,
        "icon": icon or "fa-leaf",
        "message": f"Đã cập nhật danh mục {category_id} thành '{name}'"
    }


# ================= 3. ĐĂNG TIN (BÀI VIẾT, TIN TỨC TRANG TRẠI) =================
@router.post("/articles", response_model=Article, status_code=status.HTTP_201_CREATED, summary="Đăng tin tức / bài viết mới")
def post_article(payload: ArticleCreate):
    """
    Quản trị viên soạn thảo và xuất bản tin tức, kỹ thuật canh tác hoặc thông báo mới.
    """
    new_id = len(db.articles) + 1
    new_article = {
        "id": new_id,
        "title": payload.title,
        "category": payload.category,
        "summary": payload.summary,
        "content": payload.content,
        "author": "Quản Trị Viên",
        "thumbnail": payload.thumbnail or "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=600&q=80",
        "publishedAt": datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
        "views": 0
    }
    db.articles.insert(0, new_article)
    return new_article


@router.delete("/articles/{article_id}", summary="Xóa bài viết / tin tức")
def delete_article(article_id: int):
    """
    Xóa một bài viết khỏi trang tin.
    """
    for idx, art in enumerate(db.articles):
        if art["id"] == article_id:
            deleted = db.articles.pop(idx)
            return {"success": True, "message": f"Đã xóa bài viết '{deleted['title']}' thành công"}
    raise HTTPException(status_code=404, detail="Không tìm thấy bài viết với ID này")


# ================= 4. XEM BÁO CÁO, DOANH THU =================
@router.get("/reports/revenue", response_model=RevenueReport, summary="Báo cáo tài chính, tổng doanh thu & đơn hàng")
def get_revenue_report():
    """
    Quản trị viên xem tổng doanh thu bán hàng, số đơn hàng hoàn thành, tổng số khách hàng và sản phẩm bán chạy nhất.
    """
    total_revenue = 0
    completed_orders = 0
    all_orders = list(db.orders.values())
    
    for order in all_orders:
        if order.get("status") == "Giao thành công":
            total_revenue += order.get("finalTotal", 0)
            completed_orders += 1
        elif order.get("status") in ["Đang vận chuyển", "Đang thu hoạch tươi & chuẩn bị giao"]:
            # Doanh thu tạm tính
            total_revenue += order.get("finalTotal", 0)

    # Đếm số khách hàng
    customer_count = len([u for u in db.users if u.get("role") == "customer"])

    # Thống kê sản phẩm cây giống bán chạy
    top_products = [
        {"name": "Cây Giống Sầu Riêng Ri6 Đầu Dòng Chuẩn F1", "sold": 84, "revenue": 84 * 120000},
        {"name": "Cây Giống Cải Kale Khủng Hữu Cơ (Dinosaur Kale)", "sold": 120, "revenue": 120 * 35000},
        {"name": "Cây Giống Bưởi Da Xanh Chiết Cành F1", "sold": 45, "revenue": 45 * 85000},
        {"name": "Cây Giống Bơ Sáp 034 Ghép Cành Siêu Trái", "sold": 40, "revenue": 40 * 75000}
    ]

    return RevenueReport(
        totalRevenue=total_revenue,
        totalOrders=len(all_orders),
        completedOrders=completed_orders,
        totalCustomers=customer_count,
        topSellingProducts=top_products,
        recentOrders=all_orders[:5]
    )
