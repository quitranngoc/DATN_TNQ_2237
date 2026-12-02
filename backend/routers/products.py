from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import Product
from backend.database import db

router = APIRouter(
    prefix="/api",
    tags=["Sản Phẩm & Giống Cây Trồng"]
)


@router.get("/products", response_model=List[Product], summary="Lấy danh sách giống cây trồng từ MySQL")
def get_products(
    category: Optional[str] = Query(None, description="Mã danh mục (all hoặc maDanhMuc)"),
    search: Optional[str] = Query(None, description="Từ khóa tìm kiếm theo tên hoặc mô tả"),
    sort: Optional[str] = Query("featured", description="Kiểu sắp xếp: featured, price-asc, price-desc, name")
):
    return db.get_all_products(category=category, search=search, sort_by=sort)


@router.get("/products/{product_id}", response_model=Product, summary="Xem chi tiết 1 giống cây trồng")
def get_product_detail(product_id: int):
    product = db.get_product_by_id(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm với ID này")
    return product


@router.get("/categories", summary="Danh sách danh mục giống cây từ MySQL")
def get_categories():
    return db.get_categories()


@router.get("/flash-sale", summary="Danh sách giống cây nổi bật (Flash Sale)")
def get_flash_sale():
    flash_items = db.get_flash_sale_products()
    return {
        "title": "GIỜ VÀNG GIỐNG CÂY CHUẨN F1",
        "remainingSeconds": 16365,
        "items": flash_items
    }


@router.post("/products", response_model=Product, status_code=status.HTTP_201_CREATED, summary="Thêm giống cây trồng mới vào MySQL")
def add_new_product(product: Product):
    return db.add_product(product)
