from fastapi import APIRouter, HTTPException, status

from backend.models import (
    CouponRequest,
    CouponResponse,
    OrderCreate,
    OrderResponse
)
from backend.database import db

router = APIRouter(
    prefix="/api",
    tags=["Đơn Hàng & Mã Giảm Giá"]
)


@router.post("/coupons/apply", response_model=CouponResponse, summary="Kiểm tra và áp dụng mã khuyến mãi từ bảng TheGiamGia")
def apply_coupon(payload: CouponRequest):
    res = db.calculate_coupon_discount(payload.maGiamGia, payload.tamTinh)
    return CouponResponse(
        hopLe=res["hopLe"],
        maGiamGia=res["maGiamGia"],
        soTienGiam=res["soTienGiam"],
        thongBao=res["thongBao"],
    )


@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED, summary="Tạo đơn hàng mới lưu vào MySQL")
def create_order(order_data: OrderCreate):
    try:
        return db.create_order(order_data)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không thể tạo đơn hàng: {str(e)}")


@router.get("/orders", summary="Danh sách tất cả đơn hàng từ MySQL")
def list_orders():
    return db.get_all_orders()


@router.get("/orders/{order_id}", response_model=OrderResponse, summary="Tra cứu trạng thái đơn hàng")
def get_order_status(order_id: str):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng với mã này")
    return order
