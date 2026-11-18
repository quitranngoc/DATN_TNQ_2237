from typing import List, Optional
from datetime import datetime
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


# ================= 1. CẬP NHẬT THÔNG TIN CÁ NHÂN =================
@router.get("/profile", response_model=UserResponse, summary="Xem thông tin cá nhân của khách hàng")
def get_customer_profile(customer_id: int = Query(2, description="ID của khách hàng")):
    """
    Khách hàng xem thông tin tài khoản, họ tên, email, số điện thoại và địa chỉ giao hàng.
    """
    for user in db.users:
        if user["id"] == customer_id and user["role"] == "customer":
            return user
    raise HTTPException(status_code=404, detail="Không tìm thấy thông tin khách hàng")


@router.put("/profile", response_model=UserResponse, summary="Cập nhật thông tin cá nhân")
def update_customer_profile(payload: UserProfileUpdate, customer_id: int = Query(2, description="ID của khách hàng")):
    """
    Khách hàng cập nhật họ tên, số điện thoại, email hoặc địa chỉ giao hàng mặc định.
    """
    for user in db.users:
        if user["id"] == customer_id:
            if payload.fullName:
                user["fullName"] = payload.fullName
            if payload.email:
                user["email"] = payload.email
            if payload.phone:
                user["phone"] = payload.phone
            if payload.address:
                user["address"] = payload.address
            return user
    raise HTTPException(status_code=404, detail="Không tìm thấy khách hàng để cập nhật")


# ================= 2. XEM THÔNG TIN SẢN PHẨM =================
@router.get("/products", summary="Xem danh sách giống cây trồng & nông sản sạch")
def browse_products(category: Optional[str] = None, search: Optional[str] = None):
    """
    Khách hàng xem thông tin, giá, đặc tính dinh dưỡng của các sản phẩm tại trang trại.
    """
    return db.get_all_products(category=category, search=search)


@router.get("/products/{product_id}", summary="Xem thông tin chi tiết một sản phẩm")
def get_product_detail(product_id: int):
    """
    Xem chi tiết giá, hình ảnh, nguồn gốc trang trại và hướng dẫn bảo quản của sản phẩm.
    """
    prod = db.get_product_by_id(product_id)
    if not prod:
        raise HTTPException(status_code=404, detail="Sản phẩm không tồn tại")
    return prod


# ================= 3. ĐẶT HÀNG =================
@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED, summary="Đặt hàng mới")
def place_order(order_data: OrderCreate, customer_id: int = Query(2, description="ID khách hàng đặt đơn")):
    """
    Khách hàng tiến hành đặt mua các sản phẩm nông sản từ giỏ hàng (chọn COD hoặc VietQR).
    """
    try:
        new_order = db.create_order(order_data)
        # Gán mã khách hàng vào đơn
        db.orders[new_order.orderId]["customerId"] = customer_id
        return new_order
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không thể đặt hàng: {str(e)}")


# ================= 4. XEM LỊCH SỬ MUA HÀNG =================
@router.get("/orders", response_model=List[OrderResponse], summary="Xem lịch sử các đơn hàng đã mua")
def get_order_history(customer_id: int = Query(2, description="ID của khách hàng")):
    """
    Khách hàng xem lại danh sách tất cả các đơn hàng mình đã từng đặt trong quá khứ.
    """
    history = [order for order in db.orders.values() if order.get("customerId") == customer_id]
    return history


# ================= 5. XEM TRẠNG THÁI ĐƠN HÀNG =================
@router.get("/orders/{order_id}/status", summary="Xem tiến trình & trạng thái đơn hàng")
def track_order_status(order_id: str):
    """
    Khách hàng theo dõi đơn hàng theo thời gian thực (Chờ xác nhận, Đang thu hoạch, Đang giao, Đã giao).
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng này")
    return {
        "orderId": order["orderId"],
        "status": order.get("status", "Đang xử lý"),
        "customerName": order["customerName"],
        "customerAddress": order["customerAddress"],
        "createdAt": order["createdAt"],
        "finalTotal": order["finalTotal"],
        "paymentMethod": order["paymentMethod"],
        "items": order["items"]
    }


# ================= 6. ĐÁNH GIÁ VÀ PHẢN HỒI =================
@router.post("/reviews", response_model=ProductReview, status_code=status.HTTP_201_CREATED, summary="Gửi đánh giá và phản hồi sản phẩm")
def create_review(payload: ReviewCreate, customer_id: int = Query(2, description="ID khách hàng đánh giá")):
    """
    Khách hàng gửi nhận xét, phản hồi chất lượng và chấm điểm sao (1 - 5 sao) cho nông sản đã mua.
    """
    product = db.get_product_by_id(payload.productId)
    if not product:
        raise HTTPException(status_code=404, detail="Sản phẩm đánh giá không tồn tại")
    
    # Tìm tên khách hàng
    customer_name = "Khách hàng"
    for u in db.users:
        if u["id"] == customer_id:
            customer_name = u["fullName"]
            break

    new_review = {
        "id": len(db.reviews) + 1,
        "productId": payload.productId,
        "productName": product["name"],
        "customerId": customer_id,
        "customerName": customer_name,
        "rating": payload.rating,
        "comment": payload.comment,
        "createdAt": datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
        "reply": None,
        "repliedBy": None,
        "repliedAt": None
    }
    db.reviews.append(new_review)
    return new_review


# ================= 7. HỦY ĐƠN HÀNG (KHÁCH HÀNG) =================
@router.put("/orders/{order_id}/cancel", summary="Khách hàng hủy đơn hàng")
def cancel_customer_order(order_id: str, customer_id: int = Query(2, description="ID khách hàng")):
    """
    Khách hàng yêu cầu hủy đơn hàng. Sau khi hủy, cẩm nang gieo trồng của các giống cây trong đơn sẽ bị khóa.
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng")
    if order.get("status") == "Giao thành công":
        raise HTTPException(status_code=400, detail="Đơn hàng đã giao thành công, không thể hủy đơn")
    order["status"] = "Đã hủy"
    return {"message": f"Đơn hàng #{order_id} đã được hủy thành công. Cẩm nang gieo trồng đã tạm khóa.", "order": order}


# ================= 8. XEM CẨM NANG GIEO TRỒNG TỪ ĐƠN HÀNG =================
@router.get("/orders/{order_id}/guide/{product_id}", summary="Xem cẩm nang gieo trồng cây giống trong đơn hàng")
def get_order_plant_guide(order_id: str, product_id: int):
    """
    Xem cẩm nang gieo trồng của giống cây đã mua trong đơn hàng:
    - Nếu đơn hàng Đang vận chuyển hoặc Giao thành công: Cho phép xem.
    - Nếu đơn hàng Đã hủy: Bị khóa không được xem.
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    
    if order.get("status") == "Đã hủy":
        raise HTTPException(status_code=403, detail="Đơn hàng này đã bị hủy nên không thể xem cẩm nang gieo trồng của giống cây này!")
        
    has_item = any(item["id"] == product_id for item in order.get("items", []))
    if not has_item:
        raise HTTPException(status_code=404, detail="Giống cây này không nằm trong đơn hàng đã chọn")
        
    guide = next((g for g in db.guides if g.get("productId") == product_id or g.get("id") == product_id), None)
    if not guide:
        raise HTTPException(status_code=404, detail="Chưa có cẩm nang cho giống cây này")
        
    return guide

