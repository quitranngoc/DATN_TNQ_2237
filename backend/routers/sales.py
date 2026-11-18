from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, HTTPException, Query, status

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


# ================= 1. XEM CHI TIẾT SẢN PHẨM =================
@router.get("/products/{product_id}", summary="Xem chi tiết sản phẩm & thông số bán hàng")
def get_product_details_for_sales(product_id: int):
    """
    Nhân viên bán hàng tra cứu thông tin chi tiết, quy cách, giá gốc, giá khuyến mãi của sản phẩm.
    """
    product = db.get_product_by_id(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    
    stock = db.inventory.get(product_id, 0)
    return {
        "product": product,
        "currentStock": stock,
        "isAvailable": stock > 0
    }


# ================= 2. XEM SỐ LƯỢNG TỒN KHO =================
@router.get("/inventory", response_model=List[InventoryItem], summary="Xem danh sách tồn kho toàn bộ sản phẩm")
def get_inventory_status():
    """
    Nhân viên bán hàng theo dõi số lượng tồn kho theo thời gian thực và cảnh báo sản phẩm sắp hết hàng.
    """
    result = []
    for p in db.products:
        pid = p["id"]
        stock = db.inventory.get(pid, 0)
        
        status_val = "in_stock"
        if stock <= 0:
            status_val = "out_of_stock"
        elif stock < 20:
            status_val = "low_stock"

        result.append(InventoryItem(
            productId=pid,
            productName=p["name"],
            stock=stock,
            safetyStock=15,
            unit=p["unit"],
            status=status_val
        ))
    return result


@router.put("/inventory/{product_id}", summary="Cập nhật số lượng tồn kho sản phẩm")
def update_stock(product_id: int, payload: InventoryUpdate):
    """
    Điều chỉnh số lượng hàng hóa trong kho khi nhập hàng mới hoặc kiểm kê định kỳ.
    """
    product = db.get_product_by_id(product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm này")
    
    db.inventory[product_id] = payload.stock
    return {
        "success": True,
        "productId": product_id,
        "productName": product["name"],
        "newStock": payload.stock,
        "message": f"Đã cập nhật tồn kho '{product['name']}' thành {payload.stock} {product['unit']}"
    }


# ================= 3. CẬP NHẬT TRẠNG THÁI ĐƠN HÀNG =================
@router.get("/orders", summary="Xem danh sách đơn hàng cần xử lý")
def list_orders_to_process():
    """
    Xem tất cả các đơn hàng trong hệ thống để nhân viên bán hàng tiếp nhận và đổi trạng thái.
    """
    return list(db.orders.values())


@router.put("/orders/{order_id}/status", summary="Cập nhật trạng thái đơn hàng")
def update_order_status(order_id: str, payload: OrderStatusUpdate):
    """
    Nhân viên bán hàng chuyển trạng thái đơn: Chờ xử lý -> Đã xác nhận -> Đang thu hoạch tươi -> Đang vận chuyển -> Giao thành công / Đã hủy.
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng")
    
    order["status"] = payload.status
    return {
        "success": True,
        "orderId": order_id,
        "newStatus": payload.status,
        "message": f"Đã cập nhật đơn hàng #{order_id} sang trạng thái: '{payload.status}'"
    }


# ================= 4. CẬP NHẬT THẺ GIẢM GIÁ (VOUCHERS) =================
@router.get("/coupons", summary="Danh sách các mã giảm giá đang hoạt động")
def list_coupons():
    """
    Xem tất cả các thẻ giảm giá, mức giảm, giá trị tối thiểu và trạng thái kích hoạt.
    """
    return list(db.coupons.values())


@router.post("/coupons", summary="Tạo mới hoặc cập nhật thẻ giảm giá")
def save_coupon(payload: CouponManage):
    """
    Nhân viên bán hàng tạo mới hoặc chỉnh sửa điều kiện áp dụng mã giảm giá / khuyến mãi.
    """
    code_upper = payload.code.strip().upper()
    db.coupons[code_upper] = payload.model_dump()
    return {
        "success": True,
        "coupon": db.coupons[code_upper],
        "message": f"Đã lưu thành công thẻ giảm giá: {code_upper}"
    }


@router.put("/coupons/{code}/toggle", summary="Bật hoặc Tắt thẻ giảm giá")
def toggle_coupon(code: str):
    """
    Tạm dừng hoặc kích hoạt lại một mã giảm giá.
    """
    code_upper = code.strip().upper()
    if code_upper not in db.coupons:
        raise HTTPException(status_code=404, detail="Mã giảm giá không tồn tại")
    
    current_status = db.coupons[code_upper].get("isActive", True)
    db.coupons[code_upper]["isActive"] = not current_status
    state_str = "Kích hoạt" if not current_status else "Tạm tắt"
    return {
        "success": True,
        "code": code_upper,
        "isActive": not current_status,
        "message": f"Đã {state_str} mã giảm giá {code_upper}"
    }


# ================= 5. XEM PHẢN HỒI CỦA KHÁCH HÀNG =================
@router.get("/reviews", response_model=List[ProductReview], summary="Xem toàn bộ đánh giá & phản hồi từ khách hàng")
def get_customer_reviews():
    """
    Nhân viên bán hàng theo dõi đánh giá, chấm sao và phản ánh của người mua về sản phẩm.
    """
    return db.reviews


# ================= 6. PHẢN HỒI ĐÁNH GIÁ =================
@router.post("/reviews/{review_id}/reply", summary="Gửi câu trả lời cho đánh giá của khách hàng")
def reply_to_review(review_id: int, payload: ReviewReply, staff_name: str = Query("Lê Văn Bán Hàng", description="Tên nhân viên phản hồi")):
    """
    Nhân viên bán hàng trả lời chăm sóc khách hàng trực tiếp trên từng đánh giá sản phẩm.
    """
    for rev in db.reviews:
        if rev["id"] == review_id:
            rev["reply"] = payload.reply
            rev["repliedBy"] = staff_name
            rev["repliedAt"] = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
            return {
                "success": True,
                "reviewId": review_id,
                "reply": payload.reply,
                "repliedBy": staff_name,
                "message": "Đã gửi phản hồi đánh giá thành công!"
            }
    raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá với ID này")
