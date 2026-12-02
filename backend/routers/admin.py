from typing import List, Optional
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


@router.get("/users", response_model=List[UserResponse], summary="Xem danh sách tài khoản từ bảng NguoiDung")
def get_all_users(role: Optional[str] = Query(None, description="Lọc theo vai trò: admin, customer, sales, guide")):
    return db.get_all_users(role=role)


@router.put("/users/{user_id}/status", summary="Khóa hoặc kích hoạt lại tài khoản người dùng")
def update_user_status(user_id: int, payload: UserStatusUpdate):
    ok = db.update_user_status(user_id, payload.status)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng với ID này")
    return {"success": True, "message": f"Đã cập nhật trạng thái người dùng #{user_id} thành {payload.status}"}


@router.post("/categories", summary="Thêm mới danh mục vào bảng DanhMucGiongCay")
def create_category(name: str, id: Optional[str] = None, icon: str = "fa-seedling"):
    new_cat = db.create_category(name=name)
    new_cat["icon"] = icon
    return {"success": True, "category": new_cat, "message": f"Đã thêm danh mục giống cây trồng '{name}' thành công"}


@router.put("/categories/{category_id}", summary="Cập nhật danh mục trong DanhMucGiongCay")
def update_category(category_id: str, name: str, icon: Optional[str] = None):
    updated = db.update_category(category_id, name)
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục để cập nhật")
    return {
        "success": True,
        "categoryId": category_id,
        "newName": name,
        "icon": icon or "fa-leaf",
        "message": f"Đã cập nhật danh mục {category_id} thành '{name}'"
    }


@router.post("/articles", response_model=Article, status_code=status.HTTP_201_CREATED, summary="Đăng tin tức / bài viết vào bảng BaiViet")
def post_article(payload: ArticleCreate):
    return db.create_article(payload, author_id=1)


@router.delete("/articles/{article_id}", summary="Xóa bài viết khỏi bảng BaiViet")
def delete_article(article_id: int):
    title = db.delete_article(article_id)
    if title is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết với ID này")
    return {"success": True, "message": f"Đã xóa bài viết '{title}' thành công"}


@router.get("/reports/revenue", response_model=RevenueReport, summary="Báo cáo tài chính & doanh thu từ MySQL")
def get_revenue_report():
    return RevenueReport(**db.get_revenue_report())
