from typing import List
from fastapi import APIRouter, HTTPException, Query

from backend.models import (
    InventoryItem,
    OrderStatusUpdate,
    CouponManage,
    FlashSaleCampaignUpdate,
    FlashSaleItemUpsert,
    ProductReview,
    ReviewReply
)
from backend.database import db

router = APIRouter(
    prefix="/api/sales",
    tags=["C) Nhân Viên Bán Hàng (Sales Staff)"]
)


@router.get("/inventory", response_model=List[InventoryItem], summary="Xem danh sách tồn kho từ GiongTrong")
def get_inventory_status():
    return db.get_inventory()


@router.get("/orders", summary="Xem danh sách đơn hàng từ bảng DonHang")
def list_orders_to_process():
    return db.get_all_orders()


@router.put("/orders/{order_id}/status", summary="Cập nhật trạng thái đơn hàng trong DonHang")
def update_order_status(order_id: str, payload: OrderStatusUpdate):
    try:
        updated = db.update_order_status(order_id, payload.trangThai)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng")
    return {
        "success": True,
        "maDonHang": updated["maDonHang"],
        "trangThai": updated["trangThai"],
        "order": updated,
        "message": f"Đã cập nhật đơn hàng #{updated['maDonHang']} sang trạng thái: '{updated['trangThai']}'"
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
        "message": f"Đã lưu thành công thẻ giảm giá: {saved['maGiamGia']}"
    }


@router.put("/coupons/{code}/toggle", summary="Bật hoặc Tắt thẻ giảm giá trong TheGiamGia")
def toggle_coupon(code: str):
    res = db.toggle_coupon(code)
    if not res:
        raise HTTPException(status_code=404, detail="Mã giảm giá không tồn tại")
    state_str = "Kích hoạt" if res["dangHoatDong"] else "Tạm tắt"
    return {
        "success": True,
        "maGiamGia": res["maGiamGia"],
        "dangHoatDong": res["dangHoatDong"],
        "soLuong": res["soLuong"],
        "message": f"Đã {state_str} mã giảm giá {res['maGiamGia']}"
    }


@router.get("/flash-sale", summary="Lấy cấu hình và danh sách sản phẩm Ưu đãi mùa giống")
def get_sales_flash_sale():
    return db.get_flash_sale_campaign(include_inactive=True)


@router.put("/flash-sale", summary="Cập nhật thông tin, khung giờ và trạng thái chương trình Ưu đãi mùa giống")
def update_sales_flash_sale(payload: FlashSaleCampaignUpdate):
    try:
        campaign = db.update_flash_sale_campaign(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "success": True,
        "campaign": campaign,
        "message": "Đã cập nhật cấu hình chương trình Ưu đãi mùa giống!"
    }


@router.post("/flash-sale/items", summary="Thêm hoặc cập nhật cây giống tham gia Ưu đãi mùa giống")
def upsert_sales_flash_sale_item(payload: FlashSaleItemUpsert):
    try:
        campaign = db.upsert_flash_sale_item(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "success": True,
        "campaign": campaign,
        "message": "Đã cập nhật sản phẩm trong chương trình Ưu đãi mùa giống!"
    }


@router.delete("/flash-sale/items/{product_id}", summary="Gỡ cây giống khỏi chương trình Ưu đãi mùa giống")
def delete_sales_flash_sale_item(product_id: int):
    campaign = db.delete_flash_sale_item(product_id)
    return {
        "success": True,
        "campaign": campaign,
        "message": "Đã gỡ cây giống khỏi chương trình Ưu đãi mùa giống!"
    }


@router.get("/reviews", response_model=List[ProductReview], summary="Xem toàn bộ đánh giá từ bảng DanhGia")
def get_customer_reviews():
    return db.get_reviews()


@router.post("/reviews/{review_id}/reply", summary="Gửi câu trả lời cho đánh giá của khách hàng")
def reply_to_review(review_id: int, payload: ReviewReply, staff_name: str = Query("Lê Văn Bán Hàng", description="Tên nhân viên phản hồi")):
    ok = db.reply_review(review_id, payload.phanHoi, staff_name)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá với ID này")
    return {
        "success": True,
        "maDanhGia": review_id,
        "phanHoi": payload.phanHoi,
        "nguoiPhanHoi": staff_name,
        "message": "Đã gửi phản hồi đánh giá thành công!"
    }
