from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    UserProfileUpdate,
    UserResponse,
    OrderResponse,
    OrderCreate,
    ProductReview,
    ReviewCreate
)
from backend.database import db

router = APIRouter(
    prefix="/api/customer",
    tags=["B) Khách Hàng (Customer)"]
)


@router.get("/profile", response_model=UserResponse, summary="Xem thông tin cá nhân từ bảng NguoiDung")
def get_customer_profile(customer_id: int = Query(3, description="ID của khách hàng")):
    user = db.get_user_by_id(customer_id)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin khách hàng")
    return user


@router.put("/profile", response_model=UserResponse, summary="Cập nhật thông tin cá nhân vào bảng NguoiDung")
def update_customer_profile(payload: UserProfileUpdate, customer_id: int = Query(3, description="ID của khách hàng")):
    user = db.update_user_profile(customer_id, payload)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy khách hàng để cập nhật")
    return user


@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED, summary="Đặt hàng mới vào MySQL")
def place_order(order_data: OrderCreate, customer_id: int = Query(3, description="ID khách hàng đặt đơn")):
    try:
        return db.create_order(order_data, customer_id=customer_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không thể đặt hàng: {str(e)}")


@router.get("/orders", response_model=List[OrderResponse], summary="Xem lịch sử đơn hàng của khách từ bảng DonHang")
def get_order_history(customer_id: int = Query(3, description="ID của khách hàng")):
    return db.get_orders_by_customer(customer_id)


@router.get("/orders/{order_id}/status", summary="Xem tiến trình & trạng thái đơn hàng của chính khách hàng")
def track_order_status(order_id: str, customer_id: int = Query(..., description="ID của khách hàng đang đăng nhập")):
    order = db.get_order(order_id)
    if not order or int(order.get("maNguoiDung") or 0) != int(customer_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng này trong tài khoản của bạn")
    return {
        "maDonHang": order["maDonHang"],
        "maNguoiDung": order["maNguoiDung"],
        "trangThai": order.get("trangThai", "Chờ xử lý"),
        "tenNguoiNhan": order["tenNguoiNhan"],
        "soDienThoai": order.get("soDienThoai", ""),
        "diaChi": order["diaChi"],
        "ngayDat": order["ngayDat"],
        "tongTien": order["tongTien"],
        "phuongThucThanhToan": order["phuongThucThanhToan"],
        "daXacNhanThanhToan": bool(order.get("daXacNhanThanhToan")),
        "khachDaXacNhanNhanHang": bool(order.get("khachDaXacNhanNhanHang")),
        "chiTietDonHang": order["chiTietDonHang"]
    }


@router.post("/reviews", response_model=ProductReview, status_code=status.HTTP_201_CREATED, summary="Gửi đánh giá vào bảng DanhGia (1 lượt mua đã nhận hàng = 1 lượt đánh giá)")
def create_review(payload: ReviewCreate, customer_id: int = Query(3, description="ID tài khoản đánh giá")):
    product = db.get_product_by_id(payload.maGiongCay)
    if not product:
        raise HTTPException(status_code=404, detail="Sản phẩm đánh giá không tồn tại")
    quota = db.get_customer_review_quota(customer_id, payload.maGiongCay)
    if quota["purchasedCount"] <= 0:
        raise HTTPException(
            status_code=403,
            detail="Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng được giao thành công và bạn đã bấm 'Xác nhận đã nhận hàng'!",
        )
    if quota["remainingCount"] <= 0:
        raise HTTPException(
            status_code=400,
            detail=f"Mỗi lượt mua chỉ được đánh giá 1 lần! Bạn đã đánh giá đủ {quota['reviewedCount']}/{quota['purchasedCount']} lượt mua cho giống cây này.",
        )
    return db.create_review(payload, customer_id=customer_id)


@router.put("/orders/{order_id}/confirm-received", summary="Khách hàng xác nhận đã nhận hàng để mở khóa cẩm nang gieo trồng và đánh giá")
def confirm_order_received(order_id: str, customer_id: int = Query(3, description="ID tài khoản khách hàng")):
    result = db.confirm_order_received(order_id, customer_id=customer_id)
    if not result.get("ok"):
        raise HTTPException(status_code=result.get("code", 400), detail=result.get("error", "Không thể xác nhận đã nhận hàng"))
    order = result["order"]
    return {
        "success": True,
        "message": f"Đã xác nhận nhận hàng cho đơn #{order['maDonHang']}! Cẩm nang gieo trồng và chức năng đánh giá sản phẩm đã được mở khóa.",
        "order": order,
    }


@router.put("/orders/{order_id}/cancel", summary="Khách hàng hủy đơn hàng trong bảng DonHang")
def cancel_customer_order(order_id: str, customer_id: int = Query(..., description="ID khách hàng")):
    order = db.get_order(order_id)
    if not order or int(order.get("maNguoiDung") or 0) != int(customer_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng này trong tài khoản của bạn")
    if order.get("trangThai") == "Giao thành công":
        raise HTTPException(status_code=400, detail="Đơn hàng đã giao thành công, không thể hủy đơn")
    cancelled = db.cancel_order(order_id)
    return {"message": f"Đơn hàng #{order['maDonHang']} đã được hủy thành công. Cẩm nang gieo trồng đã tạm khóa.", "order": cancelled}


@router.get("/orders/{order_id}/guide/{product_id}", summary="Xem cẩm nang gieo trồng từ đơn hàng đã giao thành công & khách đã xác nhận nhận hàng")
def get_order_plant_guide(order_id: str, product_id: int):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    if order.get("trangThai") == "Đã hủy":
        raise HTTPException(status_code=403, detail="Đơn hàng này đã bị hủy nên không thể xem cẩm nang gieo trồng!")
    if not db.is_order_paid_for_guide(order):
        if order.get("trangThai") == "Giao thành công":
            raise HTTPException(
                status_code=403,
                detail="Vui lòng bấm 'Xác nhận đã nhận hàng' trước khi mở khóa cẩm nang gieo trồng!",
            )
        raise HTTPException(
            status_code=403,
            detail="Cẩm nang gieo trồng chỉ mở khóa sau khi đơn hàng được giao thành công và bạn đã bấm 'Xác nhận đã nhận hàng'!",
        )
    has_item = any(item["maGiongCay"] == product_id for item in order.get("chiTietDonHang", []))
    if not has_item:
        raise HTTPException(status_code=404, detail="Giống cây này không nằm trong đơn hàng đã chọn")
    guide = db.get_guide_by_product_id(product_id) or db.get_guide_by_id(product_id)
    if not guide:
        raise HTTPException(status_code=404, detail="Chưa có cẩm nang cho giống cây này")
    return guide
