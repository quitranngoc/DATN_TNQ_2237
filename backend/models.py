from __future__ import annotations
from typing import List, Optional
from pydantic import BaseModel, Field


# ================= SẢN PHẨM =================
class Product(BaseModel):
    id: int
    name: str
    category: str
    categoryLabel: str
    price: int
    originalPrice: int
    unit: str
    rating: float = 5.0
    reviewsCount: int = 0
    image: str
    badge: Optional[str] = None
    badgeColor: Optional[str] = "bg-brand-600"
    isFlashSale: bool = False
    flashSaleSold: Optional[int] = 0
    flashSaleTotal: Optional[int] = 0
    origin: str
    description: str
    nutrition: str


# ================= GIỎ HÀNG & MÃ KHUYẾN MÃI =================
class OrderItem(BaseModel):
    id: int
    name: str
    price: int
    unit: str
    qty: int = Field(gt=0, description="Số lượng phải lớn hơn 0")
    image: Optional[str] = None


class CartCalculateRequest(BaseModel):
    items: List[OrderItem] = Field(..., description="Danh sách món hàng trong giỏ")
    couponCode: Optional[str] = None


class CartCalculateResponse(BaseModel):
    totalItems: int
    subtotal: int
    discount: int
    shippingFee: int
    finalTotal: int
    isFreeShipping: bool
    freeShippingThreshold: int = 300000
    remainingForFreeShipping: int
    freeShippingPercent: int


class CouponRequest(BaseModel):
    code: str
    subtotal: int


class CouponResponse(BaseModel):
    valid: bool
    code: str
    discount: int
    message: str


# ================= ĐƠN HÀNG =================
class OrderCreate(BaseModel):
    customerName: str = Field(..., min_length=2, description="Họ và tên người nhận")
    customerPhone: str = Field(..., min_length=9, max_length=15, description="Số điện thoại")
    customerAddress: str = Field(..., min_length=5, description="Địa chỉ nhận hàng")
    deliveryNote: Optional[str] = None
    paymentMethod: str = Field(..., description="COD hoặc BANK_QR")
    couponCode: Optional[str] = None
    items: List[OrderItem] = Field(..., min_items=1, description="Danh sách sản phẩm trong giỏ")


class OrderResponse(BaseModel):
    orderId: str
    customerName: str
    customerPhone: str
    customerAddress: str
    deliveryNote: Optional[str] = None
    paymentMethod: str
    subtotal: int
    discount: int
    shippingFee: int
    finalTotal: int
    status: str = "Đang chuẩn bị thu hoạch"
    createdAt: str
    items: List[OrderItem]


# ================= LIÊN HỆ & BẢN TIN =================
class ContactRequest(BaseModel):
    name: str
    phone: str
    needType: str
    message: Optional[str] = None


class NewsletterRequest(BaseModel):
    email: str


# ================= NGƯỜI DÙNG & TÁC NHÂN (ROLES) =================
class UserRole:
    ADMIN = "admin"            # A) Quản trị viên
    CUSTOMER = "customer"      # B) Khách hàng
    SALES = "sales"            # C) Nhân viên bán hàng
    GUIDE = "guide"            # D) Nhân viên hướng dẫn
    GUEST = "guest"            # E) Khách vãng lai


class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, description="Tên đăng nhập")
    password: str = Field(..., min_length=6, description="Mật khẩu")
    fullName: str = Field(..., description="Họ và tên")
    email: str
    phone: str
    address: Optional[str] = ""


class UserResponse(BaseModel):
    id: int
    username: str
    fullName: str
    email: str
    phone: str
    address: str
    role: str
    status: str = "active"
    createdAt: str


class UserLogin(BaseModel):
    username: str = Field(..., description="Tên đăng nhập: admin, khachhang01, banhang01, huongdan01")
    password: str = Field(..., description="Mật khẩu: 123")


class LoginResponse(BaseModel):
    success: bool
    message: str
    user: Optional[UserResponse] = None
    role: str = "guest"


class UserProfileUpdate(BaseModel):
    fullName: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    avatar: Optional[str] = None


class UserStatusUpdate(BaseModel):
    status: str = Field(..., description="'active' hoặc 'blocked'")


# ================= BÀI VIẾN & TIN TỨC =================
class Article(BaseModel):
    id: int
    title: str
    category: str
    summary: str
    content: str
    author: str
    thumbnail: str
    publishedAt: str
    views: int = 0


class ArticleCreate(BaseModel):
    title: str
    category: str
    summary: str
    content: str
    thumbnail: Optional[str] = None


# ================= CẨM NANG & GIỐNG CÂY TRỒNG =================
class PlantGuide(BaseModel):
    id: int
    productId: Optional[int] = None
    plantName: str
    scientificName: str
    category: str
    growingPeriod: str
    soilType: str
    climate: str
    watering: str
    guideSummary: str
    guideDetail: str
    pestManagement: str
    updatedBy: str
    updatedAt: str


class PlantGuideCreate(BaseModel):
    productId: Optional[int] = None
    plantName: str
    scientificName: str
    category: str
    growingPeriod: str
    soilType: str
    climate: str
    watering: str
    guideSummary: str
    guideDetail: str
    pestManagement: str


# ================= ĐÁNH GIÁ & PHẢN HỒI =================
class ProductReview(BaseModel):
    id: int
    productId: int
    productName: str
    customerId: int
    customerName: str
    rating: int = Field(..., ge=1, le=5)
    comment: str
    createdAt: str
    reply: Optional[str] = None
    repliedBy: Optional[str] = None
    repliedAt: Optional[str] = None


class ReviewCreate(BaseModel):
    productId: int
    rating: int = Field(..., ge=1, le=5)
    comment: str


class ReviewReply(BaseModel):
    reply: str


# ================= TỒN KHO & ĐƠN HÀNG =================
class InventoryItem(BaseModel):
    productId: int
    productName: str
    stock: int
    safetyStock: int = 10
    unit: str
    status: str = "in_stock"  # in_stock, low_stock, out_of_stock


class InventoryUpdate(BaseModel):
    stock: int


class OrderStatusUpdate(BaseModel):
    status: str = Field(..., description="Chờ xử lý, Đã xác nhận, Đang thu hoạch tươi & chuẩn bị giao, Đang vận chuyển, Giao thành công, Đã hủy")


class CouponManage(BaseModel):
    code: str
    discountPercent: int = Field(..., ge=1, le=100)
    maxDiscount: int
    minOrderValue: int
    isActive: bool = True
    description: str


# ================= BÁO CÁO DOANH THU =================
class RevenueReport(BaseModel):
    totalRevenue: int
    totalOrders: int
    completedOrders: int
    totalCustomers: int
    topSellingProducts: List[dict]
    recentOrders: List[dict]

class NewsletterRequest(BaseModel):
    email: str
