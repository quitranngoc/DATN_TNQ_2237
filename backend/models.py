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
    soldCount: int = 0
    image: str
    badge: Optional[str] = None
    badgeColor: Optional[str] = "bg-brand-600"
    isFlashSale: bool = False
    flashSaleDiscountPercent: Optional[int] = 0
    flashSaleSold: Optional[int] = 0
    flashSaleTotal: Optional[int] = 0
    flashSaleEndAt: Optional[str] = None
    origin: str
    description: str
    nutrition: str
    stock: Optional[int] = 0
    trangThai: Optional[str] = "ConHang"
    consumeDate: Optional[str] = None
    thoiGianSinhTruong: Optional[int] = None
    muaVuTrong: Optional[str] = None
    loaiDatPhuHop: Optional[str] = None
    nhietDoPhuHop: Optional[str] = None
    englishName: Optional[str] = ""
    scientificName: Optional[str] = ""
    plantApiSource: Optional[str] = ""
    plantApiId: Optional[str] = ""
    plantSyncStatus: Optional[str] = "ChuaDongBo"
    lifeCycle: Optional[str] = ""
    sunlight: Optional[str] = ""
    watering: Optional[str] = ""
    soilPh: Optional[str] = ""
    toxicityNote: Optional[str] = ""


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
    customerId: Optional[int] = None
    customerName: str = Field(..., min_length=2, description="Họ và tên người nhận")
    customerPhone: str = Field(..., min_length=9, max_length=15, description="Số điện thoại")
    customerAddress: str = Field(..., min_length=5, description="Địa chỉ nhận hàng")
    deliveryNote: Optional[str] = None
    paymentMethod: str = Field(..., description="COD hoặc BANK_QR")
    couponCode: Optional[str] = None
    items: List[OrderItem] = Field(..., min_items=1, description="Danh sách sản phẩm trong giỏ")


class OrderResponse(BaseModel):
    orderId: str
    customerId: Optional[int] = None
    customerName: str
    customerPhone: str
    customerAddress: str
    deliveryNote: Optional[str] = None
    paymentMethod: str
    subtotal: int
    discount: int
    shippingFee: int
    finalTotal: int
    status: str = "Chờ xác nhận"
    paymentConfirmed: bool = False
    codPaidConfirmed: bool = False
    customerConfirmedReceived: bool = False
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
    username: Optional[str] = Field(None, description="Tên đăng nhập (tùy chọn, tự lấy theo email nếu bỏ trống)")
    password: str = Field(..., min_length=6, description="Mật khẩu tối thiểu 6 ký tự")
    fullName: str = Field(..., min_length=2, description="Họ và tên")
    email: str = Field(..., description="Địa chỉ email")
    phone: Optional[str] = Field("", description="Số điện thoại")
    address: Optional[str] = ""


class UserResponse(BaseModel):
    id: int
    username: str
    fullName: str
    email: str
    phone: str
    address: str
    role: str
    dbRole: Optional[str] = None
    status: str = "active"
    createdAt: str


class UserLogin(BaseModel):
    username: str = Field(..., description="Email hoặc số điện thoại đăng nhập")
    password: str = Field(..., description="Mật khẩu")
    rememberMe: bool = Field(default=False, description="Ghi nhớ phiên đăng nhập 7 ngày")


class LoginResponse(BaseModel):
    success: bool
    message: str
    user: Optional[UserResponse] = None
    role: str = "guest"
    accessToken: Optional[str] = None
    expiresAt: Optional[int] = None


class GoogleLoginRequest(BaseModel):
    idToken: str = Field(..., min_length=20, description="Google Identity Services ID Token (credential)")
    rememberMe: bool = True


class ChangePasswordRequest(BaseModel):
    currentPassword: str = Field(..., min_length=1, description="Mật khẩu hiện tại")
    newPassword: str = Field(..., min_length=6, description="Mật khẩu mới tối thiểu 6 ký tự")


class ForgotPasswordRequest(BaseModel):
    identifier: str = Field(..., min_length=3, description="Email hoặc số điện thoại đã đăng ký")


class ResetPasswordRequest(BaseModel):
    email: str = Field(..., description="Email tài khoản cần đặt lại mật khẩu")
    otp: str = Field(..., min_length=6, max_length=6, description="Mã OTP 6 chữ số")
    newPassword: str = Field(..., min_length=6, description="Mật khẩu mới tối thiểu 6 ký tự")


class UserProfileUpdate(BaseModel):
    fullName: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    avatar: Optional[str] = None


class UserStatusUpdate(BaseModel):
    status: str = Field(..., description="'active' hoặc 'blocked'")


class UserRoleUpdate(BaseModel):
    role: str = Field(..., description="'customer', 'sales', hoặc 'guide'")


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    subName: Optional[str] = Field(None, max_length=150)
    description: Optional[str] = ""


class CategoryUpdate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    subName: Optional[str] = Field(None, max_length=150)
    description: Optional[str] = None
    image: Optional[str] = Field(None, max_length=500)


# ================= BÀI VIẾT & TIN TỨC =================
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
    status: str = "HienThi"
    sourceUrl: Optional[str] = None
    sourceName: Optional[str] = None
    metaDescription: Optional[str] = None
    relatedProductIds: List[int] = []
    relatedProducts: List[dict] = []


class ArticleCreate(BaseModel):
    title: str
    category: str
    summary: str
    content: str
    thumbnail: Optional[str] = None


class ArticleUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    summary: Optional[str] = None
    content: Optional[str] = None
    thumbnail: Optional[str] = None
    status: Optional[str] = None


class ArticleStatusUpdate(BaseModel):
    status: str = Field(..., description="'HienThi', 'ChoDuyet', hoặc 'TuChoi'")


class RssSourceCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    url: str = Field(..., min_length=8, max_length=500)
    category: str = Field("Kỹ thuật canh tác", max_length=100)
    enabled: bool = True


class RssSourceToggle(BaseModel):
    enabled: bool


class RssConfigUpdate(BaseModel):
    autoEnabled: Optional[bool] = None
    scheduleHours: Optional[List[int]] = None
    publishMode: Optional[str] = None  # "ChoDuyet" hoặc "HienThi"
    maxPerRun: Optional[int] = Field(None, ge=1, le=15)


class RssRunRequest(BaseModel):
    publishMode: Optional[str] = None  # override tạm thời cho lần chạy này
    maxArticles: Optional[int] = Field(None, ge=1, le=15)
    sourceId: Optional[int] = None


# ================= CẨM NANG & GIỐNG CÂY TRỒNG =================
class GuideStep(BaseModel):
    id: Optional[int] = None
    stepOrder: int
    title: str
    content: str
    image: Optional[str] = None


class PlantGuide(BaseModel):
    id: int
    productId: Optional[int] = None
    title: Optional[str] = None
    plantName: str
    englishName: Optional[str] = None
    scientificName: str
    scientificNameRaw: Optional[str] = None
    category: str
    categoryName: Optional[str] = None
    origin: Optional[str] = None
    growingPeriod: str
    lifeCycle: Optional[str] = None
    soilType: str
    soilPh: Optional[str] = None
    climate: str
    sunlight: Optional[str] = None
    watering: str
    characteristics: Optional[str] = None
    toxicityNote: Optional[str] = None
    guideSummary: str
    guideDetail: str
    pestManagement: str
    updatedBy: str
    updatedAt: str
    steps: Optional[List[GuideStep]] = []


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


class PlantVarietyCreate(BaseModel):
    categoryId: int = Field(..., gt=0, description="Mã danh mục (maDanhMuc)")
    name: str = Field(..., min_length=2, max_length=200, description="Tên cây giống (tenGiongCay)")
    englishName: Optional[str] = Field(None, max_length=200, description="Tên tiếng Anh (tenTiengAnh)")
    scientificName: Optional[str] = Field(None, max_length=200, description="Tên khoa học (tenKhoaHoc)")
    origin: Optional[str] = Field("Nông trại Hoa Nông", max_length=255)
    characteristics: Optional[str] = Field("", description="Đặc điểm (dacDiem)")
    growingDays: Optional[int] = Field(45, gt=0, description="Thời gian sinh trưởng (ngày)")
    season: Optional[str] = Field("Quanh năm", max_length=255)
    soilType: Optional[str] = Field("Đất tơi xốp, giàu mùn", max_length=255)
    temperature: Optional[str] = Field("20°C - 30°C", max_length=100)
    description: Optional[str] = Field("", description="Mô tả ngắn (moTa)")
    image: Optional[str] = Field(None, max_length=500, description="Ảnh đại diện cây giống (GiongCay.hinhAnh)")
    lifeCycle: Optional[str] = Field(None, max_length=120)
    sunlight: Optional[str] = Field(None, max_length=255)
    watering: Optional[str] = Field(None, max_length=255)
    soilPh: Optional[str] = Field(None, max_length=100)
    toxicityNote: Optional[str] = None
    plantApiSource: Optional[str] = Field(None, max_length=30)
    plantApiId: Optional[str] = Field(None, max_length=64)
    plantSyncStatus: Optional[str] = Field(None, max_length=30)
    guideTitle: Optional[str] = Field(None, max_length=255)
    guideSummary: Optional[str] = None
    guideDetail: Optional[str] = None
    guidePestManagement: Optional[str] = None
    autoSyncPlant: bool = Field(False, description="Tự động đồng bộ thông số & cẩm nang từ Plant API ngay sau khi thêm")


class PlantVarietyUpdate(BaseModel):
    categoryId: Optional[int] = Field(None, gt=0)
    name: Optional[str] = Field(None, min_length=2, max_length=200)
    englishName: Optional[str] = Field(None, max_length=200)
    scientificName: Optional[str] = Field(None, max_length=200)
    origin: Optional[str] = Field(None, max_length=255)
    characteristics: Optional[str] = None
    growingDays: Optional[int] = Field(None, gt=0)
    season: Optional[str] = Field(None, max_length=255)
    soilType: Optional[str] = Field(None, max_length=255)
    temperature: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None
    image: Optional[str] = Field(None, max_length=500)
    lifeCycle: Optional[str] = Field(None, max_length=120)
    sunlight: Optional[str] = Field(None, max_length=255)
    watering: Optional[str] = Field(None, max_length=255)
    soilPh: Optional[str] = Field(None, max_length=100)
    toxicityNote: Optional[str] = None
    plantApiSource: Optional[str] = Field(None, max_length=30)
    plantApiId: Optional[str] = Field(None, max_length=64)
    plantSyncStatus: Optional[str] = Field(None, max_length=30)
    guideTitle: Optional[str] = Field(None, max_length=255)
    guideSummary: Optional[str] = None
    guideDetail: Optional[str] = None
    guidePestManagement: Optional[str] = None


class PlantPreviewRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    englishName: Optional[str] = None
    scientificName: Optional[str] = None
    query: Optional[str] = None
    selectedApiId: Optional[str] = None
    selectedSource: Optional[str] = None


class PlantAutoSyncRequest(BaseModel):
    query: Optional[str] = None
    selectedApiId: Optional[str] = None
    selectedSource: Optional[str] = None
    selectedScientificName: Optional[str] = None
    selectedEnglishName: Optional[str] = None
    force: bool = False


class GuideFullUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=255)
    guideSummary: Optional[str] = Field(None, max_length=500)
    guideDetail: str = Field(..., min_length=1)
    pestManagement: Optional[str] = None
    staffName: Optional[str] = "Kỹ sư Trần Thị Bích"


# ================= LÔ SẢN PHẨM (LoSanPham) =================
class CultivationBatchCreate(BaseModel):
    productId: int = Field(..., gt=0, description="Mã giống cây trồng (maGiong)")
    area: str = Field(..., min_length=2, max_length=100, description="Khu vực trồng (khuVucTrong)")
    sownDate: str = Field(..., description="Ngày gieo dạng YYYY-MM-DD")
    harvestDate: Optional[str] = Field(None, description="Ngày thu hoạch dạng YYYY-MM-DD")
    consumeDate: Optional[str] = Field(None, description="Hạn tiêu thụ tự động = ngayThuHoach + 1 tháng (thoiGianTieuThu)")
    sownQty: int = Field(..., gt=0, description="Số lượng gieo (> 0)")
    harvestQty: int = Field(0, ge=0, description="Số lượng thu hoạch / số lượng bán (>= 0)")
    price: Optional[int] = Field(None, ge=0, description="Đơn giá bán của lô (donGia)")
    image: Optional[str] = Field(None, max_length=1000, description="URL hình ảnh lô sản phẩm (hinhAnh)")
    note: Optional[str] = ""
    status: str = Field("DangGieo", description="DangGieo, DangChamSoc, DaThuHoach, DangBan, HetHang, HetHan, DaHuy")
    syncStock: bool = Field(True, description="Tương thích ngược; số lượng thu hoạch ở lô DangBan/DaThuHoach là tồn kho bán trực tiếp")


class CultivationBatchUpdate(BaseModel):
    productId: Optional[int] = Field(None, gt=0)
    area: Optional[str] = Field(None, min_length=2, max_length=100)
    sownDate: Optional[str] = None
    harvestDate: Optional[str] = None
    consumeDate: Optional[str] = None
    sownQty: Optional[int] = Field(None, gt=0)
    harvestQty: Optional[int] = Field(None, ge=0)
    price: Optional[int] = Field(None, ge=0)
    image: Optional[str] = Field(None, max_length=1000)
    note: Optional[str] = None
    status: Optional[str] = None
    syncStock: bool = Field(True, description="Tương thích ngược; tồn kho tính trực tiếp từ LoSanPham.soLuongThuHoach")


# ================= ĐÁNH GIÁ & PHẢN HỒI =================
class ReviewMediaItem(BaseModel):
    url: str
    type: str = "image"  # "image" hoặc "video"


class ProductReview(BaseModel):
    id: int
    productId: int
    productName: str
    customerId: int
    customerName: str
    rating: int = Field(..., ge=1, le=5)
    comment: str
    media: List[ReviewMediaItem] = []
    createdAt: str
    reply: Optional[str] = None
    repliedBy: Optional[str] = None
    repliedAt: Optional[str] = None


class ReviewCreate(BaseModel):
    productId: int
    rating: int = Field(..., ge=1, le=5)
    comment: str
    media: Optional[List[ReviewMediaItem]] = []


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
    discountPercent: int = Field(default=10, ge=0, le=100)
    maxDiscount: int = Field(default=10000, ge=0)
    minOrderValue: int = Field(default=0, ge=0)
    quantity: int = Field(default=50, ge=0)
    isActive: bool = True
    description: str


class FlashSaleCampaignUpdate(BaseModel):
    title: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = Field(default="", max_length=300)
    startAt: str = Field(..., description="YYYY-MM-DD HH:MM:SS hoặc YYYY-MM-DDTHH:MM")
    endAt: str = Field(..., description="YYYY-MM-DD HH:MM:SS hoặc YYYY-MM-DDTHH:MM")
    status: str = Field(default="DangDienRa", description="DangDienRa hoặc TamDung")


class FlashSaleItemUpsert(BaseModel):
    productId: int = Field(..., ge=1)
    discountPercent: int = Field(..., ge=5, le=80)
    quota: int = Field(default=50, ge=1, le=10000)


# ================= BÁO CÁO DOANH THU =================
class RevenueReport(BaseModel):
    totalRevenue: int
    confirmedRevenue: int = 0
    pendingRevenue: int = 0
    cancelledRevenue: int = 0
    totalOrders: int
    completedOrders: int
    processingOrders: int = 0
    cancelledOrders: int = 0
    totalCustomers: int
    totalUsers: int = 0
    totalSoldQuantity: int = 0
    topSellingProducts: List[dict]
    statusBreakdown: List[dict] = []
    paymentBreakdown: List[dict] = []
    recentOrders: List[dict]

class NewsletterRequest(BaseModel):
    email: str
