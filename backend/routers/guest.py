from typing import List, Optional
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
from backend.services.auth_security import create_access_token

router = APIRouter(
    prefix="/api/guest",
    tags=["E) Khách Vãng Lai & Xác Thực Đăng Nhập"]
)


@router.post("/login", response_model=LoginResponse, summary="Đăng nhập tài khoản từ bảng NguoiDung (MySQL)")
def login_user(payload: UserLogin):
    user = db.authenticate_user(payload.username, payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="Email/số điện thoại hoặc mật khẩu không chính xác")

    if user.get("status") == "blocked":
        raise HTTPException(status_code=403, detail="Tài khoản này đã bị khóa bởi Quản trị viên")

    token_info = create_access_token(user["id"], user["role"], remember_me=payload.rememberMe)
    return LoginResponse(
        success=True,
        message=f"Đăng nhập thành công với vai trò: {user['role'].upper()}",
        user=UserResponse(**user),
        role=user["role"],
        accessToken=token_info["accessToken"],
        expiresAt=token_info["expiresAt"],
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED, summary="Đăng ký tài khoản mới vào bảng NguoiDung")
def register_account(payload: UserRegister):
    try:
        return db.register_user(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/articles", response_model=List[Article], summary="Xem danh sách bài viết từ bảng BaiViet")
def get_articles(category: Optional[str] = Query(None, description="Lọc theo loại bài viết")):
    return db.get_articles(category=category)


@router.get("/articles/{article_id}", response_model=Article, summary="Xem chi tiết nội dung một bài viết")
def get_article_detail(article_id: int):
    article = db.get_article_by_id(article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết này")
    return article


@router.get("/reviews", response_model=List[ProductReview], summary="Xem đánh giá công khai từ bảng DanhGia")
def get_public_reviews(productId: Optional[int] = Query(None, description="Lọc đánh giá theo mã giống")):
    return db.get_reviews(product_id=productId)


@router.get("/plant-varieties", response_model=List[PlantGuide], summary="Xem danh mục và thông tin giống cây trồng")
def get_plant_varieties(search: Optional[str] = Query(None, description="Tìm kiếm theo tên giống cây")):
    return db.get_guides(search=search)
