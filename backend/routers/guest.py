from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    UserRegister,
    UserLogin,
    LoginResponse,
    UserResponse,
    Article,
    ProductReview,
    PlantGuide
)
from backend.database import db

router = APIRouter(
    prefix="/api/guest",
    tags=["E) Khách Vãng Lai & Xác Thực Đăng Nhập"]
)


# ================= XÁC THỰC ĐĂNG NHẬP (4 TÀI KHOẢN PHÂN QUYỀN) =================
@router.post("/login", response_model=LoginResponse, summary="Đăng nhập tài khoản (Admin, Khách hàng, NV Bán hàng, NV Hướng dẫn)")
def login_user(payload: UserLogin):
    """
    Xác thực tài khoản và trả về vai trò tương ứng để kích hoạt chức năng trên website:
    - `admin` / `123`: Quản trị viên
    - `khachhang01` / `123`: Khách hàng
    - `banhang01` / `123`: Nhân viên bán hàng
    - `huongdan01` / `123`: Nhân viên hướng dẫn
    """
    user = db.authenticate_user(payload.username, payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="Tên đăng nhập hoặc mật khẩu không chính xác")
    
    if user.get("status") == "blocked":
        raise HTTPException(status_code=403, detail="Tài khoản này đã bị khóa bởi Quản trị viên")

    return LoginResponse(
        success=True,
        message=f"Đăng nhập thành công với vai trò: {user['role'].upper()}",
        user=UserResponse(**user),
        role=user["role"]
    )


# ================= 1. ĐĂNG KÝ TÀI KHOẢN =================
@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED, summary="Đăng ký tài khoản mới")
def register_account(payload: UserRegister):
    """
    Khách vãng lai đăng ký tài khoản thành viên để mua hàng và hưởng ưu đãi tích điểm.
    """
    # Kiểm tra trùng username hoặc email
    for u in db.users:
        if u["username"].lower() == payload.username.lower():
            raise HTTPException(status_code=400, detail="Tên đăng nhập đã tồn tại, vui lòng chọn tên khác")
        if u["email"].lower() == payload.email.lower():
            raise HTTPException(status_code=400, detail="Địa chỉ email đã được sử dụng")

    new_user = {
        "id": len(db.users) + 1,
        "username": payload.username,
        "password": payload.password,
        "fullName": payload.fullName,
        "email": payload.email,
        "phone": payload.phone,
        "address": payload.address or "",
        "role": "customer",
        "status": "active",
        "createdAt": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    }
    db.users.append(new_user)
    return new_user


# ================= 2. XEM BÀI VIẾT (TIN TỨC TRANG TRẠI) =================
@router.get("/articles", response_model=List[Article], summary="Xem danh sách bài viết & tin tức")
def get_articles(category: Optional[str] = Query(None, description="Lọc theo chuyên mục tin")):
    """
    Khách vãng lai đọc các bài viết chia sẻ kinh nghiệm nông nghiệp, tin tức trang trại công khai.
    """
    articles = db.articles
    if category:
        articles = [a for a in articles if a.get("category") == category]
    return articles


@router.get("/articles/{article_id}", response_model=Article, summary="Xem chi tiết nội dung một bài viết")
def get_article_detail(article_id: int):
    """
    Đọc nội dung bài viết và tăng lượt xem (views).
    """
    for a in db.articles:
        if a["id"] == article_id:
            a["views"] = a.get("views", 0) + 1
            return a
    raise HTTPException(status_code=404, detail="Không tìm thấy bài viết này")


# ================= 3. XEM ĐÁNH GIÁ CỦA KHÁCH HÀNG =================
@router.get("/reviews", response_model=List[ProductReview], summary="Xem tất cả đánh giá công khai từ khách hàng")
def get_public_reviews(productId: Optional[int] = Query(None, description="Lọc đánh giá theo sản phẩm")):
    """
    Khách vãng lai tham khảo phản hồi, cảm nhận thực tế và số sao của khách hàng đã mua trước đó.
    """
    reviews = db.reviews
    if productId:
        reviews = [r for r in reviews if r.get("productId") == productId]
    return reviews


# ================= 4. XEM GIỐNG CÂY TRỒNG =================
@router.get("/plant-varieties", response_model=List[PlantGuide], summary="Xem danh mục và thông tin giống cây trồng")
def get_plant_varieties(search: Optional[str] = Query(None, description="Tìm kiếm theo tên giống cây")):
    """
    Khách vãng lai xem thông tin giới thiệu, xuất xứ và đặc tính các giống cây trồng hữu cơ của nông trại.
    """
    guides = db.guides
    if search:
        s = search.lower()
        guides = [g for g in guides if s in g.get("plantName", "").lower() or s in g.get("category", "").lower()]
    return guides
