from typing import List
from fastapi import APIRouter, HTTPException, Query

from backend.models import (
    InventoryItem,
    InventoryUpdate,
    OrderStatusUpdate,
    CouponManage,
    ProductReview,
    ReviewReply
)
from backend.database import db

router = APIRouter(
    prefix="/api/sales",
    tags=["C) Nhân Viên Bán Hàng (Sales Staff)"]
)


@router.get("/products/{product_id}", summary="Xem chi tiết sản phẩm & tồn kho từ GiongCayTrong")
def get_product_details_for_sales(product_id: int):
    product = db.get_product_by_id(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    stock = int(product.get("stock") or 0)
    return {
        "product": product,
        "currentStock": stock,
        "isAvailable": stock > 0
    }


@router.get("/inventory", response_model=List[InventoryItem], summary="Xem danh sách tồn kho từ GiongCayTrong")
def get_inventory_status():
    return db.get_inventory()


@router.put("/inventory/{product_id}", summary="Cập nhật số lượng tồn kho vào GiongCayTrong")
def update_stock(product_id: int, payload: InventoryUpdate):
    updated = db.update_stock(product_id, payload.stock)
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm này")
    return {
        "success": True,
        "productId": product_id,
        "productName": updated["name"],
        "newStock": payload.stock,
        "message": f"Đã cập nhật tồn kho '{updated['name']}' thành {payload.stock}"
    }


@router.get("/orders", summary="Xem danh sách đơn hàng từ bảng DonHang")
def list_orders_to_process():
    return db.get_all_orders()


@router.put("/orders/{order_id}/status", summary="Cập nhật trạng thái đơn hàng trong DonHang")
def update_order_status(order_id: str, payload: OrderStatusUpdate):
    try:
        updated = db.update_order_status(order_id, payload.status)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng")
    return {
        "success": True,
        "orderId": updated["orderId"],
        "newStatus": updated["status"],
        "order": updated,
        "message": f"Đã cập nhật đơn hàng #{updated['orderId']} sang trạng thái: '{updated['status']}'"
    }


@router.get("/coupons", summary="Danh sách mã giảm giá từ bảng TheGiamGia")
def list_coupons():
    return db.get_coupons()


@router.post("/coupons", summary="Tạo mới hoặc cập nhật thẻ giảm giá trong TheGiamGia")
def save_coupon(payload: CouponManage):
    saved = db.save_coupon(payload)
    return {
        "success": True,
        "coupon": saved,
        "message": f"Đã lưu thành công thẻ giảm giá: {saved['code']}"
    }


@router.put("/coupons/{code}/toggle", summary="Bật hoặc Tắt thẻ giảm giá trong TheGiamGia")
def toggle_coupon(code: str):
    res = db.toggle_coupon(code)
    if not res:
        raise HTTPException(status_code=404, detail="Mã giảm giá không tồn tại")
    state_str = "Kích hoạt" if res["isActive"] else "Tạm tắt"
    return {
        "success": True,
        "code": res["code"],
        "isActive": res["isActive"],
        "quantity": res["quantity"],
        "message": f"Đã {state_str} mã giảm giá {res['code']}"
    }


@router.get("/reviews", response_model=List[ProductReview], summary="Xem toàn bộ đánh giá từ bảng DanhGia")
def get_customer_reviews():
    return db.get_reviews()


@router.post("/reviews/{review_id}/reply", summary="Gửi câu trả lời cho đánh giá của khách hàng")
def reply_to_review(review_id: int, payload: ReviewReply, staff_name: str = Query("Lê Văn Bán Hàng", description="Tên nhân viên phản hồi")):
    ok = db.reply_review(review_id, payload.reply, staff_name)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá với ID này")
    return {
        "success": True,
        "reviewId": review_id,
        "reply": payload.reply,
        "repliedBy": staff_name,
        "message": "Đã gửi phản hồi đánh giá thành công!"
    }
