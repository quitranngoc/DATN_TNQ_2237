from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    UserResponse,
    UserStatusUpdate,
    UserRoleUpdate,
    CategoryCreate,
    CategoryUpdate,
    Article,
    ArticleCreate,
    ArticleUpdate,
    ArticleStatusUpdate,
    RssSourceCreate,
    RssSourceToggle,
    RssConfigUpdate,
    RssRunRequest,
    RevenueReport,
)
from backend.database import db
from backend.services.rss_news_service import rss_news_service

router = APIRouter(
    prefix="/api/admin",
    tags=["A) Quản Trị Viên (Admin)"]
)


@router.get("/users", response_model=List[UserResponse], summary="Xem danh sách tài khoản từ bảng NguoiDung")
def get_all_users(role: Optional[str] = Query(None, description="Lọc theo vai trò: admin, customer, sales, guide")):
    return db.get_all_users(role=role)


@router.put("/users/{user_id}/status", summary="Khóa hoặc mở khóa tài khoản người dùng")
def update_user_status(user_id: int, payload: UserStatusUpdate):
    try:
        ok = db.update_user_status(user_id, payload.status)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng với ID này")
    label = "Đã khóa" if payload.status in ("blocked", "BiKhoa") else "Đã mở khóa"
    return {"success": True, "message": f"{label} tài khoản người dùng #{user_id} thành công!"}


@router.put("/users/{user_id}/role", summary="Phân quyền vai trò cho người dùng (customer, sales, guide)")
def update_user_role(user_id: int, payload: UserRoleUpdate):
    try:
        updated = db.update_user_role(user_id, payload.role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng để phân quyền")
    role_names = {
        "customer": "Khách hàng",
        "sales": "Nhân viên bán hàng",
        "guide": "Nhân viên canh tác",
    }
    return {
        "success": True,
        "message": f"Đã phân quyền '{updated['fullName']}' sang vai trò {role_names.get(updated['role'], updated['role'])}!",
        "user": updated,
    }


@router.delete("/users/{user_id}", summary="Xóa tài khoản người dùng khỏi bảng NguoiDung")
def delete_user(user_id: int):
    try:
        deleted_name = db.delete_user(user_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if deleted_name is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản người dùng để xóa")
    return {"success": True, "message": f"Đã xóa tài khoản '{deleted_name}' thành công!"}


@router.post("/categories", status_code=status.HTTP_201_CREATED, summary="Thêm mới danh mục vào bảng DanhMucGiongCay")
def create_category(
    name: Optional[str] = Query(None),
    id: Optional[str] = Query(None),
    icon: str = Query("fa-seedling"),
    payload: Optional[CategoryCreate] = None,
):
    cat_name = payload.name if payload is not None else (name or "")
    sub_name = payload.subName if payload is not None else None
    description = payload.description if payload is not None else None
    try:
        new_cat = db.create_category(name=cat_name, sub_name=sub_name, description=description)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if icon:
        new_cat["icon"] = icon
    return {"success": True, "category": new_cat, "message": f"Đã thêm danh mục '{new_cat['name']}' thành công!"}


@router.put("/categories/{category_id}", summary="Cập nhật danh mục trong DanhMucGiongCay")
def update_category(
    category_id: str,
    name: Optional[str] = Query(None),
    icon: Optional[str] = Query(None),
    payload: Optional[CategoryUpdate] = None,
):
    cat_name = payload.name if payload is not None else (name or "")
    sub_name = payload.subName if payload is not None else None
    description = payload.description if payload is not None else None
    try:
        updated = db.update_category(category_id, name=cat_name, sub_name=sub_name, description=description)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục để cập nhật")
    return {
        "success": True,
        "category": updated,
        "categoryId": category_id,
        "newName": updated["name"],
        "icon": icon or updated.get("icon", "fa-leaf"),
        "message": f"Đã cập nhật danh mục #{category_id} thành '{updated['name']}'!",
    }


@router.delete("/categories/{category_id}", summary="Xóa danh mục khỏi bảng DanhMucGiongCay")
def delete_category(category_id: str):
    try:
        deleted_name = db.delete_category(category_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if deleted_name is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục để xóa")
    return {"success": True, "message": f"Đã xóa danh mục '{deleted_name}' thành công!"}


@router.get("/articles", response_model=List[Article], summary="Danh sách toàn bộ bài viết cho Admin (gồm cả Chờ duyệt / Công khai / Từ chối)")
def list_admin_articles(
    status_filter: str = Query("all", description="all, HienThi, ChoDuyet, TuChoi"),
    category: Optional[str] = Query(None),
):
    return db.get_articles(category=category, status_filter=status_filter)


@router.post("/articles", response_model=Article, status_code=status.HTTP_201_CREATED, summary="Đăng tin tức / bài viết vào bảng BaiViet")
def post_article(payload: ArticleCreate):
    return db.create_article(payload, author_id=1)


@router.put("/articles/{article_id}", response_model=Article, summary="Chỉnh sửa bài viết tin tức trong bảng BaiViet")
def edit_article(article_id: int, payload: ArticleUpdate):
    updated = db.update_article(article_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết để chỉnh sửa")
    return updated


@router.put("/articles/{article_id}/status", summary="Duyệt công khai / Từ chối / Chuyển chờ duyệt bài viết")
def change_article_status(article_id: int, payload: ArticleStatusUpdate):
    try:
        updated = db.update_article_status(article_id, payload.status)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết")
    labels = {"HienThi": "đã duyệt công khai", "ChoDuyet": "chuyển về chờ duyệt", "TuChoi": "đã từ chối"}
    return {
        "success": True,
        "message": f"Bài viết '{updated['title']}' {labels.get(payload.status, payload.status)}!",
        "article": updated,
    }


@router.delete("/articles/{article_id}", summary="Xóa bài viết khỏi bảng BaiViet")
def delete_article(article_id: int):
    title = db.delete_article(article_id)
    if title is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết với ID này")
    return {"success": True, "message": f"Đã xóa bài viết '{title}' thành công"}


# ================= LUỒNG 1: TỰ ĐỘNG CẬP NHẬT TIN TỨC RSS + AI =================
@router.get("/automation/rss/config", summary="Xem cấu hình lịch tự động & chế độ duyệt bài RSS")
def get_rss_config():
    return rss_news_service.get_config()


@router.put("/automation/rss/config", summary="Cập nhật cấu hình tự động quét RSS & chế độ Tự động / Chờ duyệt")
def update_rss_config(payload: RssConfigUpdate):
    try:
        cfg = rss_news_service.update_config(
            auto_enabled=payload.autoEnabled,
            schedule_hours=payload.scheduleHours,
            publish_mode=payload.publishMode,
            max_per_run=payload.maxPerRun,
        )
        return {"success": True, "config": cfg, "message": "Đã lưu cấu hình tự động hóa tin tức RSS!"}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/automation/rss/sources", summary="Danh sách các nguồn RSS nông nghiệp")
def list_rss_sources():
    return rss_news_service.get_sources()


@router.post("/automation/rss/sources", status_code=status.HTTP_201_CREATED, summary="Thêm nguồn RSS mới")
def create_rss_source(payload: RssSourceCreate):
    try:
        src = rss_news_service.create_source(
            name=payload.name,
            url=payload.url,
            category=payload.category,
            enabled=payload.enabled,
        )
        return {"success": True, "source": src, "message": f"Đã thêm nguồn RSS '{src['name']}'!"}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/automation/rss/sources/{source_id}/toggle", summary="Bật / tắt một nguồn RSS")
def toggle_rss_source(source_id: int, payload: RssSourceToggle):
    updated = rss_news_service.toggle_source(source_id, payload.enabled)
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy nguồn RSS")
    return {
        "success": True,
        "source": updated,
        "message": f"Đã {'bật' if payload.enabled else 'tắt'} nguồn '{updated['name']}'",
    }


@router.delete("/automation/rss/sources/{source_id}", summary="Xóa nguồn RSS")
def delete_rss_source(source_id: int):
    ok = rss_news_service.delete_source(source_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy nguồn RSS để xóa")
    return {"success": True, "message": "Đã xóa nguồn RSS thành công!"}


@router.post("/automation/rss/run", summary="Chạy quét tin tức RSS + Gemini AI ngay lập tức")
def run_rss_now(payload: Optional[RssRunRequest] = None):
    return rss_news_service.run_rss_pipeline(
        trigger="manual",
        publish_mode_override=payload.publishMode if payload else None,
        max_articles_override=payload.maxArticles if payload else None,
        source_id_filter=payload.sourceId if payload else None,
    )


@router.get("/automation/logs", summary="Xem lịch sử chạy tự động hóa (AutomationLog)")
def list_automation_logs(limit: int = Query(20, ge=1, le=100)):
    return rss_news_service.get_logs(limit=limit)


@router.get("/reports/revenue", response_model=RevenueReport, summary="Báo cáo tài chính & doanh thu chuẩn xác từ MySQL")
def get_revenue_report():
    return RevenueReport(**db.get_revenue_report())
