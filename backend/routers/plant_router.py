from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query

from backend.models import Product
from backend.database import db

router = APIRouter(
    prefix="/api/plants",
    tags=["Sản Phẩm & Giống Cây Trồng"]
)


@router.get("", response_model=List[Product], summary="Lấy danh sách giống cây trồng từ MySQL")
def get_products(
    category: Optional[str] = Query(None, description="Mã danh mục (all hoặc maDanhMuc)"),
    search: Optional[str] = Query(None, description="Từ khóa tìm kiếm theo tên hoặc mô tả"),
    sort: Optional[str] = Query("featured", description="Kiểu sắp xếp: featured, price-asc, price-desc, name")
):
    return db.get_all_products(category=category, search=search, sort_by=sort)


@router.get("/categories", summary="Danh sách danh mục giống cây từ MySQL")
def get_categories():
    return db.get_categories()


@router.get("/flash-sale", summary="Chương trình Ưu đãi mùa giống đang hiệu lực từ MySQL")
def get_flash_sale():
    return db.get_flash_sale_campaign(include_inactive=False)


@router.get("/{product_id}", response_model=Product, summary="Xem chi tiết 1 giống cây trồng")
def get_product_detail(product_id: int):
    product = db.get_product_by_id(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm với ID này")
    return product
