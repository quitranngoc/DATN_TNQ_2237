from typing import List, Optional
from fastapi import APIRouter, HTTPException, status

from backend.models import (
    OrderItem,
    CartCalculateRequest,
    CartCalculateResponse,
    CouponRequest,
    CouponResponse,
    OrderCreate,
    OrderResponse
)
from backend.database import db

router = APIRouter(
    prefix="/api",
    tags=["Giỏ Hàng & Đơn Hàng"]
)


# ================= XỬ LÝ TÍNH TOÁN GIỎ HÀNG =================
@router.post("/cart/calculate", response_model=CartCalculateResponse, summary="Tính toán chi phí giỏ hàng tự động")
def calculate_cart(payload: CartCalculateRequest):
    """
    Tính toán chi phí tạm tính, mức giảm giá voucher, phí ship và tiến trình đạt Freeship:
    - Miễn phí vận chuyển khi đơn từ 300.000đ trở lên hoặc có voucher FREESHIP.
    - Áp dụng giảm 10% với voucher NGOCQUI10.
    """
    items = payload.items
    coupon = payload.couponCode.strip().upper() if payload.couponCode else None

    total_items = sum(item.qty for item in items)
    subtotal = sum(item.price * item.qty for item in items)

    discount = 0
    if coupon in ["HOANONG10", "NGOCQUI10"]:
        discount = int(subtotal * 0.1)
    elif coupon == "FREESHIP":
        discount = 30000

    threshold = 300000
    is_freeship = subtotal >= threshold or coupon == "FREESHIP" or subtotal == 0
    shipping_fee = 0 if is_freeship else 30000

    final_total = max(0, subtotal - discount + shipping_fee)
    remaining_for_freeship = max(0, threshold - subtotal)
    freeship_percent = 100 if subtotal >= threshold else min(100, int((subtotal / threshold) * 100))

    return CartCalculateResponse(
        totalItems=total_items,
        subtotal=subtotal,
        discount=discount,
        shippingFee=shipping_fee,
        finalTotal=final_total,
        isFreeShipping=is_freeship,
        freeShippingThreshold=threshold,
        remainingForFreeShipping=remaining_for_freeship,
        freeShippingPercent=freeship_percent
    )


# ================= ÁP DỤNG VOUCHER KHUYẾN MÃI =================
@router.post("/coupons/apply", response_model=CouponResponse, summary="Kiểm tra và áp dụng mã khuyến mãi")
def apply_coupon(payload: CouponRequest):
    """
    Kiểm tra tính hợp lệ của mã giảm giá:
    - `HOANONG10`: Giảm 10% tổng tiền hàng
    - `FREESHIP`: Miễn phí giao hàng (30.000đ)
    """
    code = payload.code.strip().upper()
    subtotal = payload.subtotal

    if code in ["HOANONG10", "NGOCQUI10"]:
        discount = int(subtotal * 0.1)
        return CouponResponse(
            valid=True,
            code="HOANONG10",
            discount=discount,
            message="Áp dụng mã HOANONG10 thành công! Giảm 10% tổng đơn hàng."
        )
    elif code == "FREESHIP":
        return CouponResponse(
            valid=True,
            code=code,
            discount=30000,
            message="Áp dụng voucher FREESHIP thành công! Miễn phí tiền vận chuyển 30.000đ."
        )
    else:
        return CouponResponse(
            valid=False,
            code=code,
            discount=0,
            message="Mã giảm giá không tồn tại hoặc đã hết hạn. Hãy thử mã: HOANONG10"
        )


# ================= XỬ LÝ ĐẶT HÀNG =================
@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED, summary="Tạo đơn hàng từ giỏ hàng")
def create_order(order_data: OrderCreate):
    """
    Nhận thông tin người nhận, danh sách nông sản trong giỏ và phương thức thanh toán (COD hoặc VietQR):
    - Tính toán chiết khấu, phí ship
    - Tạo mã đơn hàng duy nhất dạng HN-xxxxx
    - Lưu vào hệ thống quản lý đơn của trang trại
    """
    try:
        new_order = db.create_order(order_data)
        return new_order
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không thể tạo đơn hàng: {str(e)}")


@router.get("/orders", summary="Danh sách tất cả đơn hàng (Dành cho Quản lý)")
def list_orders():
    """
    Trả về danh sách tất cả các đơn hàng đã đặt trong hệ thống.
    """
    return list(db.orders.values())


@router.get("/orders/{order_id}", response_model=OrderResponse, summary="Tra cứu trạng thái đơn hàng")
def get_order_status(order_id: str):
    """
    Tra cứu thông tin chi tiết và tiến trình xử lý đơn hàng theo mã đơn (ví dụ: NQ-89421)
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng với mã này")
    return order
