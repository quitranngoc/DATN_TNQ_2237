from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query

from backend.models import (
    InventoryItem,
    OrderStatusUpdate,
    OrderReturnStatusUpdate,
    CouponManage,
    FlashSaleCampaignUpdate,
    FlashSaleItemUpsert,
    ReviewReply
)
from backend.database import db
from backend.dependencies import get_current_user, require_roles

router = APIRouter(
    prefix="/api/sales",
    tags=["C) Nhân Viên Bán Hàng (Sales Staff)"]
)

_sales_guard = Depends(require_roles("sales", "admin"))


@router.get("/inventory", response_model=List[InventoryItem], dependencies=[_sales_guard], summary="Xem danh sách tồn kho từ GiongTrong")
def get_inventory_status():
    return db.get_inventory()


@router.put("/orders/{order_id}/status", dependencies=[_sales_guard], summary="Cập nhật trạng thái đơn hàng trong DonHang")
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


@router.put("/orders/{order_id}/return-status", dependencies=[_sales_guard], summary="NV Bán hàng xác nhận đã nhận đơn hoàn trả & chọn trạng thái hoàn tiền")
def update_sales_order_return_status(order_id: str, payload: OrderReturnStatusUpdate):
    result = db.update_order_return_status(
        order_id,
        trang_thai_tra_hang=payload.trangThaiTraHang,
        trang_thai_hoan_tien=payload.trangThaiHoanTien,
    )
    if not result.get("ok"):
        raise HTTPException(status_code=result.get("code", 400), detail=result.get("error", "Không thể cập nhật trạng thái trả hàng"))
    order = result["order"]
    ret_label = "Đã nhận được đơn hoàn trả" if order.get("trangThaiTraHang") == "DaNhanHangHoan" else "Đang yêu cầu trả hàng"
    ref_label = "Đã hoàn tiền" if order.get("trangThaiHoanTien") == "DaHoan" else "Chưa hoàn tiền"
    extra = " — Đã tự động hủy đơn và hoàn trả số lượng giống về kho!" if result.get("daHoanKho") else ""
    return {
        "success": True,
        "order": order,
        "daHoanKho": bool(result.get("daHoanKho")),
        "message": f"Đã cập nhật đơn #{order['maDonHang']}: {ret_label} • {ref_label}{extra}",
    }


@router.get("/coupons", summary="Danh sách mã giảm giá từ bảng TheGiamGia")
def list_coupons():
    return db.get_coupons()


@router.post("/coupons", dependencies=[_sales_guard], summary="Tạo mới hoặc cập nhật thẻ giảm giá trong TheGiamGia")
def save_coupon(payload: CouponManage):
    saved = db.save_coupon(payload)
    return {
        "success": True,
        "coupon": saved,
        "message": f"Đã lưu thành công thẻ giảm giá: {saved['maGiamGia']}"
    }


@router.put("/coupons/{code}/toggle", dependencies=[_sales_guard], summary="Bật hoặc Tắt thẻ giảm giá trong TheGiamGia")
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


@router.delete("/coupons/{code}", dependencies=[_sales_guard], summary="Xóa vĩnh viễn thẻ giảm giá khỏi bảng TheGiamGia")
def delete_coupon(code: str):
    res = db.delete_coupon(code)
    if not res:
        raise HTTPException(status_code=404, detail="Mã giảm giá không tồn tại để xóa")
    extra = f" (đã gỡ liên kết khỏi {res['soDonHangDaGoLienKet']} đơn lịch sử)" if res.get("soDonHangDaGoLienKet") else ""
    return {
        "success": True,
        "maGiamGia": res["maGiamGia"],
        "message": f"Đã xóa thẻ giảm giá {res['maGiamGia']}{extra}!",
    }


@router.get("/flash-sale", dependencies=[_sales_guard], summary="Lấy cấu hình và danh sách sản phẩm Ưu đãi mùa giống")
def get_sales_flash_sale():
    return db.get_flash_sale_campaign(include_inactive=True)


@router.put("/flash-sale", dependencies=[_sales_guard], summary="Cập nhật thông tin, khung giờ và trạng thái chương trình Ưu đãi mùa giống")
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


@router.post("/flash-sale/items", dependencies=[_sales_guard], summary="Thêm hoặc cập nhật cây giống tham gia Ưu đãi mùa giống")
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


@router.delete("/flash-sale/items/{product_id}", dependencies=[_sales_guard], summary="Gỡ cây giống khỏi chương trình Ưu đãi mùa giống")
def delete_sales_flash_sale_item(product_id: int):
    campaign = db.delete_flash_sale_item(product_id)
    return {
        "success": True,
        "campaign": campaign,
        "message": "Đã gỡ cây giống khỏi chương trình Ưu đãi mùa giống!"
    }


@router.post("/reviews/{review_id}/reply", dependencies=[_sales_guard], summary="Gửi hoặc cập nhật câu trả lời cho đánh giá của khách hàng")
def reply_to_review(
    review_id: int,
    payload: ReviewReply,
    staff_name: Optional[str] = Query(None, description="Tên nhân viên phản hồi (mặc định lấy từ JWT)"),
    current_user: dict = Depends(get_current_user),
):
    resolved_staff = (staff_name or "").strip() or (current_user.get("hoTen") or "Nhân viên bán hàng")
    ok = db.reply_review(review_id, payload.phanHoi, resolved_staff)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá với ID này")
    return {
        "success": True,
        "maDanhGia": review_id,
        "phanHoi": payload.phanHoi,
        "nguoiPhanHoi": resolved_staff,
        "message": "Đã lưu phản hồi đánh giá thành công!"
    }
