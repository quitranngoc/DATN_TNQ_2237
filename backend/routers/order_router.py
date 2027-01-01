from fastapi import APIRouter, Depends, HTTPException, status

from backend.models import (
    CouponRequest,
    CouponResponse,
    OrderCreate,
    OrderResponse
)
from backend.database import db
from backend.dependencies import get_current_user

router = APIRouter(
    prefix="/api/orders",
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


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED, summary="Tạo đơn hàng mới lưu vào MySQL")
def create_order(order_data: OrderCreate, current_user: dict = Depends(get_current_user)):
    try:
        return db.create_order(order_data, customer_id=int(current_user["maNguoiDung"]))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không thể tạo đơn hàng: {str(e)}")


@router.get("", summary="Danh sách đơn hàng (Admin/NV Bán hàng xem tất cả; Khách hàng chỉ xem đơn của chính mình)")
def list_orders(current_user: dict = Depends(get_current_user)):
    if current_user.get("vaiTro") in ("admin", "sales"):
        return db.get_all_orders()
    return db.get_orders_by_customer(int(current_user["maNguoiDung"]))


@router.get("/{order_id}", response_model=OrderResponse, summary="Tra cứu trạng thái đơn hàng")
def get_order_status(order_id: str, current_user: dict = Depends(get_current_user)):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng với mã này")
    if current_user.get("vaiTro") not in ("admin", "sales") and int(order.get("maNguoiDung") or 0) != int(current_user["maNguoiDung"]):
        raise HTTPException(status_code=403, detail="Bạn không có quyền xem đơn hàng của người khác!")
    return order
