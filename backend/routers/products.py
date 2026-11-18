from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import Product
from backend.database import db

router = APIRouter(
    prefix="/api",
    tags=["Sản Phẩm & Nông Sản"]
)


@router.get("/products", response_model=List[Product], summary="Lấy danh sách sản phẩm nông sản")
def get_products(
    category: Optional[str] = Query(None, description="Mã danh mục: all, rau-la, cu-qua, trai-cay, combo, dac-san"),
    search: Optional[str] = Query(None, description="Từ khóa tìm kiếm theo tên hoặc mô tả"),
    sort: Optional[str] = Query("featured", description="Kiểu sắp xếp: featured, price-asc, price-desc, name")
):
    """
    Trả về danh sách sản phẩm cây giống chuẩn F1 của HOA NÔNG SEEDLINGS:
    - Hỗ trợ lọc theo danh mục
    - Tìm kiếm theo từ khóa
    - Sắp xếp theo giá tăng/giảm dần hoặc theo tên
    """
    return db.get_all_products(category=category, search=search, sort_by=sort)


@router.get("/products/{product_id}", response_model=Product, summary="Xem chi tiết 1 sản phẩm")
def get_product_detail(product_id: int):
    """
    Lấy thông tin chi tiết của 1 sản phẩm bao gồm:
    - Giá bán, đơn vị tính, quy cách
    - Quy cách cây giống
    - Vườn ươm & tiêu chuẩn xuất vườn
    """
    product = db.get_product_by_id(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm với ID này")
    return product


@router.get("/categories", summary="Danh sách danh mục cây giống F1")
def get_categories():
    """
    Trả về danh sách các nhóm cây giống tại Trung Tâm Cây Giống Hoa Nông.
    """
    categories = [
        {"id": "all", "name": "Tất cả cây giống", "icon": "fa-layer-group"},
        {"id": "giong-an-qua", "name": "Cây giống ăn quả", "icon": "fa-tree"},
        {"id": "cay-giong-rau", "name": "Cây giống rau màu", "icon": "fa-seedling"},
        {"id": "giong-day-leo", "name": "Cây giống dây leo", "icon": "fa-leaf"},
        {"id": "giong-hoa-canh", "name": "Cây giống hoa & cảnh", "icon": "fa-fan"},
        {"id": "giong-duoc-lieu", "name": "Cây giống dược liệu", "icon": "fa-mortar-pestle"}
    ]
    return categories


@router.get("/flash-sale", summary="Danh sách sản phẩm Giờ Vàng (Flash Sale)")
def get_flash_sale():
    """
    Trả về các sản phẩm đang áp dụng giảm giá giờ vàng cùng số lượng đã bán và thời gian còn lại.
    """
    flash_items = db.get_flash_sale_products()
    return {
        "title": "GIỜ VÀNG NÔNG SẢN TƯƠI SẠCH",
        "remainingSeconds": 16365,
        "items": flash_items
    }


@router.post("/products", response_model=Product, status_code=status.HTTP_201_CREATED, summary="Thêm sản phẩm mới (Dành cho Quản trị viên)")
def add_new_product(product: Product):
    """
    Thêm một sản phẩm mới vào danh mục của trang trại.
    """
    existing = db.get_product_by_id(product.id)
    if existing:
        raise HTTPException(status_code=400, detail="Mã sản phẩm đã tồn tại trong hệ thống")
    
    db.products.append(product.model_dump())
    return product
