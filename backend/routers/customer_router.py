from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.models import (
    UserProfileUpdate,
    UserResponse,
    OrderReturnRequest,
    ProductReview,
    ReviewCreate
)
from backend.database import db
from backend.dependencies import get_current_user

router = APIRouter(
    prefix="/api/customer",
    tags=["B) Khách Hàng (Customer)"]
)


def _resolve_self_or_admin_id(current_user: dict, requested_id: Optional[int]) -> int:
    auth_id = int(current_user["maNguoiDung"])
    if requested_id is not None and int(requested_id) != auth_id and current_user.get("vaiTro") != "admin":
        raise HTTPException(status_code=403, detail="Bạn chỉ có thể thao tác trên tài khoản và đơn hàng của chính mình!")
    return int(requested_id) if (requested_id is not None and current_user.get("vaiTro") == "admin") else auth_id


@router.put("/profile", response_model=UserResponse, summary="Cập nhật thông tin cá nhân vào bảng NguoiDung")
def update_customer_profile(
    payload: UserProfileUpdate,
    customer_id: Optional[int] = Query(None, description="ID tài khoản (mặc định lấy từ JWT)"),
    current_user: dict = Depends(get_current_user),
):
    target_id = _resolve_self_or_admin_id(current_user, customer_id)
    try:
        user = db.update_user_profile(target_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy khách hàng để cập nhật")
    return user


@router.post("/reviews", response_model=ProductReview, status_code=status.HTTP_201_CREATED, summary="Gửi đánh giá vào bảng DanhGia (1 lượt mua đã nhận hàng = 1 lượt đánh giá)")
def create_review(
    payload: ReviewCreate,
    customer_id: Optional[int] = Query(None, description="ID tài khoản đánh giá (mặc định lấy từ JWT)"),
    current_user: dict = Depends(get_current_user),
):
    target_id = _resolve_self_or_admin_id(current_user, customer_id)
    product = db.get_product_by_id(payload.maGiongCay)
    if not product:
        raise HTTPException(status_code=404, detail="Sản phẩm đánh giá không tồn tại")
    quota = db.get_customer_review_quota(target_id, payload.maGiongCay)
    if quota["soLuotDaMua"] <= 0:
        raise HTTPException(
            status_code=403,
            detail="Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng được giao thành công và bạn đã bấm 'Xác nhận đã nhận hàng'!",
        )
    if quota["soLuotConLai"] <= 0:
        raise HTTPException(
            status_code=400,
            detail=f"Mỗi lượt mua chỉ được đánh giá 1 lần! Bạn đã đánh giá đủ {quota['soLuotDaDanhGia']}/{quota['soLuotDaMua']} lượt mua cho giống cây này.",
        )
    return db.create_review(payload, customer_id=target_id)


@router.put("/orders/{order_id}/confirm-received", summary="Khách hàng xác nhận đã nhận hàng để mở khóa cẩm nang gieo trồng và đánh giá")
def confirm_order_received(
    order_id: str,
    customer_id: Optional[int] = Query(None, description="ID tài khoản khách hàng (mặc định lấy từ JWT)"),
    current_user: dict = Depends(get_current_user),
):
    target_id = _resolve_self_or_admin_id(current_user, customer_id)
    result = db.confirm_order_received(order_id, customer_id=target_id)
    if not result.get("ok"):
        raise HTTPException(status_code=result.get("code", 400), detail=result.get("error", "Không thể xác nhận đã nhận hàng"))
    order = result["order"]
    return {
        "success": True,
        "message": f"Đã xác nhận nhận hàng cho đơn #{order['maDonHang']}! Cẩm nang gieo trồng và chức năng đánh giá sản phẩm đã được mở khóa.",
        "order": order,
    }


@router.put("/orders/{order_id}/cancel", summary="Khách hàng hủy đơn hàng trong bảng DonHang")
def cancel_customer_order(
    order_id: str,
    customer_id: Optional[int] = Query(None, description="ID khách hàng (mặc định lấy từ JWT)"),
    current_user: dict = Depends(get_current_user),
):
    target_id = _resolve_self_or_admin_id(current_user, customer_id)
    order = db.get_order(order_id)
    if not order or int(order.get("maNguoiDung") or 0) != int(target_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng này trong tài khoản của bạn")
    if order.get("trangThai") == "Giao thành công":
        raise HTTPException(status_code=400, detail="Đơn hàng đã giao thành công, không thể hủy đơn")
    if order.get("trangThai") == "Đang vận chuyển":
        raise HTTPException(status_code=400, detail="Đơn hàng đang được vận chuyển, không thể tự hủy. Vui lòng liên hệ nhân viên bán hàng để được hỗ trợ!")
    if order.get("trangThai") == "Đã hủy":
        raise HTTPException(status_code=400, detail="Đơn hàng này đã được hủy trước đó")
    cancelled = db.cancel_order(order_id)
    return {"message": f"Đơn hàng #{order['maDonHang']} đã được hủy thành công. Cẩm nang gieo trồng đã tạm khóa.", "order": cancelled}


@router.post("/orders/{order_id}/return-request", summary="Khách hàng yêu cầu trả hàng / hoàn tiền sau khi đã nhận hàng")
def request_customer_order_return(
    order_id: str,
    payload: OrderReturnRequest,
    customer_id: Optional[int] = Query(None, description="ID tài khoản khách hàng (mặc định lấy từ JWT)"),
    current_user: dict = Depends(get_current_user),
):
    target_id = _resolve_self_or_admin_id(current_user, customer_id)
    result = db.request_order_return(order_id, customer_id=target_id, ly_do=payload.lyDoTraHang)
    if not result.get("ok"):
        raise HTTPException(status_code=result.get("code", 400), detail=result.get("error", "Không thể gửi yêu cầu trả hàng"))
    order = result["order"]
    return {
        "success": True,
        "message": f"Đã gửi yêu cầu trả hàng / hoàn tiền cho đơn #{order['maDonHang']}! Nhân viên bán hàng sẽ kiểm tra và hỗ trợ bạn.",
        "order": order,
    }
