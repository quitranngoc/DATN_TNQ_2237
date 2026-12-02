from fastapi import APIRouter, HTTPException, status

from backend.models import (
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


@router.post("/cart/calculate", response_model=CartCalculateResponse, summary="Tính toán chi phí giỏ hàng từ TheGiamGia")
def calculate_cart(payload: CartCalculateRequest):
    items = payload.items
    coupon = payload.couponCode.strip().upper() if payload.couponCode else None

    total_items = sum(item.qty for item in items)
    subtotal = sum(item.price * item.qty for item in items)

    coupon_info = db.calculate_coupon_discount(coupon, subtotal)
    discount = coupon_info["discount"] if coupon_info["valid"] else 0

    threshold = 300000
    is_freeship = subtotal >= threshold or (coupon is not None and "FREESHIP" in coupon) or subtotal == 0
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


@router.post("/coupons/apply", response_model=CouponResponse, summary="Kiểm tra và áp dụng mã khuyến mãi từ bảng TheGiamGia")
def apply_coupon(payload: CouponRequest):
    res = db.calculate_coupon_discount(payload.code, payload.subtotal)
    return CouponResponse(
        valid=res["valid"],
        code=res["code"],
        discount=res["discount"],
        message=res["message"],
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
