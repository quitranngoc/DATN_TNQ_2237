from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query

from backend.models import (
    Article,
    ProductReview,
)
from backend.database import db

router = APIRouter(
    prefix="/api/guest",
    tags=["E) Khách Vãng Lai (Tin Tức & Đánh Giá Công Khai)"]
)


@router.get("/articles", response_model=List[Article], summary="Xem danh sách bài viết từ bảng BaiViet")
def get_articles(category: Optional[str] = Query(None, description="Lọc theo loại bài viết")):
    return db.get_articles(category=category)


@router.get("/articles/{article_id}", response_model=Article, summary="Xem chi tiết nội dung một bài viết công khai")
def get_article_detail(article_id: int):
    article = db.get_article_by_id(article_id, public_only=True)
    if not article:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết công khai này")
    return article


@router.get("/reviews", response_model=List[ProductReview], summary="Xem đánh giá công khai từ bảng DanhGia")
def get_public_reviews(productId: Optional[int] = Query(None, description="Lọc đánh giá theo mã giống")):
    return db.get_reviews(product_id=productId)
