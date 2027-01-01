from typing import List, Optional
from pydantic import BaseModel, Field

class Product(BaseModel):
    maGiongCay: int
    tenGiongCay: str
    maDanhMuc: str
    tenDanhMuc: str
    donGia: int
    giaGoc: int
    donVi: str
    soSaoTrungBinh: float = 0.0
    soLuotDanhGia: int = 0
    soLuongDaBan: int = 0
    hinhAnh: str
    nhanHienThi: Optional[str] = None
    mauNhan: Optional[str] = "bg-brand-600"
    dangUuDai: bool = False
    phanTramGiam: Optional[int] = 0
    soLuongUuDaiDaBan: Optional[int] = 0
    soLuongUuDai: Optional[int] = 0
    ngayKetThucUuDai: Optional[str] = None
    xuatXu: str
    moTa: str
    dinhDuong: str
    soLuongTon: Optional[int] = 0
    trangThai: Optional[str] = "ConHang"
    thoiGianTieuThu: Optional[str] = None
    thoiGianSinhTruong: Optional[int] = None
    muaVuTrong: Optional[str] = None
    loaiDatPhuHop: Optional[str] = None
    nhietDoPhuHop: Optional[str] = None
    tenTiengAnh: Optional[str] = ""
    tenKhoaHoc: Optional[str] = ""
    nguonDuLieu: Optional[str] = ""
    maNguonDuLieu: Optional[str] = ""
    trangThaiDongBo: Optional[str] = "ChuaDongBo"
    chuKySong: Optional[str] = ""
    anhSang: Optional[str] = ""
    nhuCauNuoc: Optional[str] = ""
    doPhDat: Optional[str] = ""
    luuYDocTinh: Optional[str] = ""
    duongDanThongSo: Optional[str] = ""
    duongDanCamNang: Optional[str] = ""
    duongDanSauBenh: Optional[str] = ""


class OrderItem(BaseModel):
    maGiongCay: int
    maGiongTrong: Optional[int] = None
    tenGiongCay: str
    donGia: int
    donVi: str
    soLuong: int = Field(gt=0, description="Số lượng phải lớn hơn 0")
    hinhAnh: Optional[str] = None


class CouponRequest(BaseModel):
    maGiamGia: str
    tamTinh: int


class CouponResponse(BaseModel):
    hopLe: bool
    maGiamGia: str
    soTienGiam: int
    thongBao: str


class OrderCreate(BaseModel):
    maNguoiDung: Optional[int] = None
    tenNguoiNhan: str = Field(..., min_length=2, description="Họ và tên người nhận (DiaChiGiaoHang.tenNguoiNhan)")
    soDienThoai: str = Field(..., min_length=9, max_length=15, description="Số điện thoại (DiaChiGiaoHang.soDienThoai)")
    diaChi: str = Field(..., min_length=5, description="Địa chỉ nhận hàng (DiaChiGiaoHang.diaChi)")
    ghiChu: Optional[str] = None
    phuongThucThanhToan: str = Field(..., description="COD hoặc BANK_QR / ChuyenKhoan")
    maGiamGia: Optional[str] = None
    chiTietDonHang: List[OrderItem] = Field(..., min_items=1, description="Danh sách sản phẩm trong đơn")


class OrderResponse(BaseModel):
    maDonHang: str
    maDonHangSo: Optional[int] = None
    maNguoiDung: Optional[int] = None
    tenNguoiNhan: str
    soDienThoai: str
    diaChi: str
    ghiChu: Optional[str] = None
    phuongThucThanhToan: str
    tamTinh: int
    soTienGiam: int
    phiVanChuyen: int
    tongTien: int
    trangThai: str = "Chờ xử lý"
    daXacNhanThanhToan: bool = False
    daThanhToan: bool = False
    daThuTienCod: bool = False
    khachDaXacNhanNhanHang: bool = False
    trangThaiTraHang: str = "Khong"
    trangThaiHoanTien: str = "ChuaHoan"
    lyDoTraHang: Optional[str] = None
    ngayDat: str
    ngayDatGoc: Optional[str] = None
    chiTietDonHang: List[OrderItem]


class UserRegister(BaseModel):
    hoTen: str = Field(..., min_length=2, description="Họ và tên (NguoiDung.hoTen)")
    email: str = Field(..., description="Địa chỉ email (NguoiDung.email)")
    matKhau: str = Field(..., min_length=6, description="Mật khẩu tối thiểu 6 ký tự (NguoiDung.matKhau)")
    soDienThoai: Optional[str] = Field("", description="Số điện thoại (NguoiDung.soDienThoai)")
    diaChi: Optional[str] = Field("", description="Địa chỉ (NguoiDung.diaChi)")


class UserResponse(BaseModel):
    maNguoiDung: int
    tenDangNhap: str
    hoTen: str
    email: str
    soDienThoai: str
    diaChi: str
    vaiTro: str
    vaiTroDb: Optional[str] = None
    trangThai: str = "HoatDong"
    ngaySinh: str = ""


class UserLogin(BaseModel):
    taiKhoan: str = Field(..., description="Email hoặc số điện thoại đăng nhập")
    matKhau: str = Field(..., description="Mật khẩu")
    ghiNhoDangNhap: bool = Field(default=False, description="Ghi nhớ phiên đăng nhập 7 ngày")


class LoginResponse(BaseModel):
    success: bool
    message: str
    user: Optional[UserResponse] = None
    vaiTro: str = "guest"
    accessToken: Optional[str] = None
    expiresAt: Optional[int] = None


class GoogleLoginRequest(BaseModel):
    idToken: str = Field(..., min_length=20, description="Google Identity Services ID Token (credential)")
    ghiNhoDangNhap: bool = True


class ChangePasswordRequest(BaseModel):
    matKhauHienTai: str = Field(..., min_length=1, description="Mật khẩu hiện tại")
    matKhauMoi: str = Field(..., min_length=6, description="Mật khẩu mới tối thiểu 6 ký tự")


class ForgotPasswordRequest(BaseModel):
    taiKhoan: str = Field(..., min_length=3, description="Email hoặc số điện thoại đã đăng ký")


class ResetPasswordRequest(BaseModel):
    email: str = Field(..., description="Email tài khoản cần đặt lại mật khẩu")
    otp: str = Field(..., min_length=6, max_length=6, description="Mã OTP 6 chữ số")
    matKhauMoi: str = Field(..., min_length=6, description="Mật khẩu mới tối thiểu 6 ký tự")


class UserProfileUpdate(BaseModel):
    hoTen: Optional[str] = None
    email: Optional[str] = None
    soDienThoai: Optional[str] = None
    diaChi: Optional[str] = None


class UserStatusUpdate(BaseModel):
    trangThai: str = Field(..., description="'HoatDong' hoặc 'BiKhoa'")


class UserRoleUpdate(BaseModel):
    vaiTro: str = Field(..., description="'customer', 'sales', hoặc 'guide'")


class AdminUserCreate(BaseModel):
    hoTen: str = Field(..., min_length=2, max_length=150)
    email: str = Field(..., min_length=5, max_length=150)
    matKhau: str = Field(..., min_length=6, max_length=100)
    soDienThoai: Optional[str] = ""
    diaChi: Optional[str] = ""
    vaiTro: str = Field(default="sales", description="'customer', 'sales', 'guide', hoặc 'admin'")


class CategoryCreate(BaseModel):
    tenDanhMuc: str = Field(..., min_length=2, max_length=150)
    tenDanhMucCayGiong: Optional[str] = Field(None, max_length=150)
    moTa: Optional[str] = ""


class CategoryUpdate(BaseModel):
    tenDanhMuc: str = Field(..., min_length=2, max_length=150)
    tenDanhMucCayGiong: Optional[str] = Field(None, max_length=150)
    moTa: Optional[str] = None


class Article(BaseModel):
    maBaiViet: int
    tieuDe: str
    loaiBaiViet: str
    moTaTomTat: str
    noiDung: str
    tacGia: str
    hinhAnh: str
    ngayDang: str
    luotXem: int = 0
    trangThai: str = "HienThi"
    duongDanNguon: Optional[str] = None
    tenNguonTin: Optional[str] = None
    danhSachMaGiong: List[int] = []
    giongLienQuan: List[dict] = []


class ArticleCreate(BaseModel):
    tieuDe: str
    loaiBaiViet: str
    moTaTomTat: str
    noiDung: str
    hinhAnh: Optional[str] = None


class ArticleUpdate(BaseModel):
    tieuDe: Optional[str] = None
    loaiBaiViet: Optional[str] = None
    moTaTomTat: Optional[str] = None
    noiDung: Optional[str] = None
    hinhAnh: Optional[str] = None
    trangThai: Optional[str] = None


class ArticleStatusUpdate(BaseModel):
    trangThai: str = Field(..., description="'HienThi', 'ChoDuyet', hoặc 'TuChoi'")


class RssSourceCreate(BaseModel):
    tenNguon: str = Field(..., min_length=2, max_length=150)
    duongDanRss: str = Field(..., min_length=8, max_length=500)
    chuyenMuc: str = Field("Kỹ thuật canh tác", max_length=100)
    dangBat: bool = True


class RssSourceToggle(BaseModel):
    dangBat: bool


class RssConfigUpdate(BaseModel):
    tuDongQuetTin: Optional[bool] = None
    gioQuetTuDong: Optional[List[int]] = None
    cheDoXuatBanTin: Optional[str] = None  # "ChoDuyet" hoặc "HienThi"
    soBaiToiDaMoiLuot: Optional[int] = Field(None, ge=1, le=15)


class RssRunRequest(BaseModel):
    cheDoXuatBan: Optional[str] = None  # override tạm thời cho lần chạy này
    soBaiToiDa: Optional[int] = Field(None, ge=1, le=15)
    maNguon: Optional[int] = None


class GuideStep(BaseModel):
    maChiTietCN: Optional[int] = None
    thuTuBuoc: int
    tenBuoc: str
    noiDungBuoc: str
    hinhAnhBuoc: Optional[str] = None


class PlantGuide(BaseModel):
    maCamNang: int
    maGiongCay: Optional[int] = None
    tieuDe: Optional[str] = None
    tenGiongCay: str
    tenTiengAnh: Optional[str] = None
    tenKhoaHoc: Optional[str] = None
    tenKhoaHocHienThi: str
    maDanhMuc: str
    tenDanhMuc: Optional[str] = None
    xuatXu: Optional[str] = None
    thoiGianSinhTruongHienThi: str
    chuKySong: Optional[str] = None
    loaiDatPhuHop: str
    doPhDat: Optional[str] = None
    nhietDoPhuHop: str
    anhSang: Optional[str] = None
    nhuCauNuoc: str
    dacDiem: Optional[str] = None
    luuYDocTinh: Optional[str] = None
    duongDanThongSo: Optional[str] = None
    duongDanCamNang: Optional[str] = None
    duongDanSauBenh: Optional[str] = None
    moTaNgan: str
    noiDungChiTiet: str
    noiDung: str
    tacGia: str
    ngayDang: str
    cacBuoc: Optional[List[GuideStep]] = []


class PlantVarietyCreate(BaseModel):
    maDanhMuc: Optional[int] = Field(None, gt=0, description="Mã danh mục (DanhMucGiongCay.maDanhMuc); bỏ trống nếu tạo kèm danh mục mới")
    tenDanhMucMoi: Optional[str] = Field(None, max_length=100, description="Tên danh mục chuẩn nông nghiệp cần tự tạo kèm khi lưu")
    moTaDanhMucMoi: Optional[str] = Field(None, max_length=255, description="Mô tả danh mục mới")
    tenGiongCay: str = Field(..., min_length=2, max_length=200, description="Tên cây giống (GiongCay.tenGiongCay)")
    donGia: int = Field(30000, ge=0, description="Đơn giá bán chuẩn của giống cây (GiongCay.donGia)")
    tenTiengAnh: Optional[str] = Field(None, max_length=200)
    tenKhoaHoc: Optional[str] = Field(None, max_length=200)
    xuatXu: Optional[str] = Field("Nông trại Hoa Nông", max_length=255)
    dacDiem: Optional[str] = Field("")
    thoiGianSinhTruong: Optional[int] = Field(45, gt=0)
    muaVuTrong: Optional[str] = Field("Quanh năm", max_length=255)
    loaiDatPhuHop: Optional[str] = Field("Đất tơi xốp, giàu mùn", max_length=255)
    nhietDoPhuHop: Optional[str] = Field("20°C - 30°C", max_length=100)
    moTa: Optional[str] = Field("")
    hinhAnh: Optional[str] = Field(None, max_length=2000000)
    chuKySong: Optional[str] = Field(None, max_length=120)
    anhSang: Optional[str] = Field(None, max_length=255)
    nhuCauNuoc: Optional[str] = Field(None, max_length=255)
    doPhDat: Optional[str] = Field(None, max_length=100)
    luuYDocTinh: Optional[str] = None
    nguonDuLieu: Optional[str] = Field(None, max_length=30)
    maNguonDuLieu: Optional[str] = Field(None, max_length=64)
    trangThaiDongBo: Optional[str] = Field(None, max_length=30)
    duongDanThongSo: Optional[str] = Field(None, max_length=500)
    duongDanCamNang: Optional[str] = Field(None, max_length=500)
    duongDanSauBenh: Optional[str] = Field(None, max_length=500)
    tieuDeCamNang: Optional[str] = Field(None, max_length=255)
    moTaNganCamNang: Optional[str] = None
    noiDungChiTietCamNang: Optional[str] = None
    noiDungSauBenh: Optional[str] = None


class PlantVarietyUpdate(BaseModel):
    maDanhMuc: Optional[int] = Field(None, gt=0)
    tenDanhMucMoi: Optional[str] = Field(None, max_length=100)
    moTaDanhMucMoi: Optional[str] = Field(None, max_length=255)
    tenGiongCay: Optional[str] = Field(None, min_length=2, max_length=200)
    donGia: Optional[int] = Field(None, ge=0, description="Đơn giá bán chuẩn của giống cây (GiongCay.donGia)")
    tenTiengAnh: Optional[str] = Field(None, max_length=200)
    tenKhoaHoc: Optional[str] = Field(None, max_length=200)
    xuatXu: Optional[str] = Field(None, max_length=255)
    dacDiem: Optional[str] = None
    thoiGianSinhTruong: Optional[int] = Field(None, gt=0)
    muaVuTrong: Optional[str] = Field(None, max_length=255)
    loaiDatPhuHop: Optional[str] = Field(None, max_length=255)
    nhietDoPhuHop: Optional[str] = Field(None, max_length=100)
    moTa: Optional[str] = None
    hinhAnh: Optional[str] = Field(None, max_length=2000000)
    chuKySong: Optional[str] = Field(None, max_length=120)
    anhSang: Optional[str] = Field(None, max_length=255)
    nhuCauNuoc: Optional[str] = Field(None, max_length=255)
    doPhDat: Optional[str] = Field(None, max_length=100)
    luuYDocTinh: Optional[str] = None
    nguonDuLieu: Optional[str] = Field(None, max_length=30)
    maNguonDuLieu: Optional[str] = Field(None, max_length=64)
    trangThaiDongBo: Optional[str] = Field(None, max_length=30)
    duongDanThongSo: Optional[str] = Field(None, max_length=500)
    duongDanCamNang: Optional[str] = Field(None, max_length=500)
    duongDanSauBenh: Optional[str] = Field(None, max_length=500)
    tieuDeCamNang: Optional[str] = Field(None, max_length=255)
    moTaNganCamNang: Optional[str] = None
    noiDungChiTietCamNang: Optional[str] = None
    noiDungSauBenh: Optional[str] = None


class PlantPreviewRequest(BaseModel):
    tenGiongCay: str = Field(..., min_length=1, max_length=200)
    tenTiengAnh: Optional[str] = None
    tenKhoaHoc: Optional[str] = None


class PlantImageImportRequest(BaseModel):
    imageUrl: str = Field(..., min_length=4, max_length=2000000)
    fallbackUrl: Optional[str] = Field(None, max_length=2000000)


class CultivationBatchCreate(BaseModel):
    maGiongCay: int = Field(..., gt=0, description="Mã giống cây (GiongCay.maGiongCay)")
    khuVucTrong: str = Field(..., min_length=2, max_length=100, description="Khu vực trồng (GiongTrong.khuVucTrong)")
    ngayGieo: str = Field(..., description="Ngày gieo dạng YYYY-MM-DD (GiongTrong.ngayGieo)")
    ngayThuHoach: Optional[str] = Field(None, description="Ngày thu hoạch dạng YYYY-MM-DD")
    thoiGianTieuThu: Optional[str] = Field(None, description="Hạn tiêu thụ = ngayThuHoach + 1 tháng")
    soLuongGieo: int = Field(..., gt=0, description="Số lượng gieo (> 0)")
    soLuongThuHoach: int = Field(0, ge=0, description="Số lượng thu hoạch / số lượng bán (>= 0)")
    donGia: Optional[int] = Field(None, ge=0, description="Đơn giá bán (GiongTrong.donGia)")
    hinhAnh: Optional[str] = Field(None, max_length=1000, description="Ảnh đợt giống trồng (GiongTrong.hinhAnh)")
    trangThai: str = Field("DangGieo", description="DangGieo, DangBan, HetHang, HetHan")


class CultivationBatchUpdate(BaseModel):
    maGiongCay: Optional[int] = Field(None, gt=0)
    khuVucTrong: Optional[str] = Field(None, min_length=2, max_length=100)
    ngayGieo: Optional[str] = None
    ngayThuHoach: Optional[str] = None
    thoiGianTieuThu: Optional[str] = None
    soLuongGieo: Optional[int] = Field(None, gt=0)
    soLuongThuHoach: Optional[int] = Field(None, ge=0)
    donGia: Optional[int] = Field(None, ge=0)
    hinhAnh: Optional[str] = Field(None, max_length=1000)
    trangThai: Optional[str] = None


class ReviewMediaItem(BaseModel):
    url: str
    type: str = "image"  # "image" hoặc "video"


class ProductReview(BaseModel):
    maDanhGia: int
    maGiongCay: int
    maGiongTrong: Optional[int] = None
    tenGiongCay: str
    maNguoiDung: int
    hoTen: str
    soSao: int = Field(..., ge=1, le=5)
    noiDung: str
    hinhAnhVideo: List[ReviewMediaItem] = []
    ngayDanhGia: str
    phanHoi: Optional[str] = None
    nguoiPhanHoi: Optional[str] = None
    ngayPhanHoi: Optional[str] = None


class ReviewCreate(BaseModel):
    maGiongCay: int
    soSao: int = Field(..., ge=1, le=5)
    noiDung: str
    hinhAnhVideo: Optional[List[ReviewMediaItem]] = []


class ReviewReply(BaseModel):
    phanHoi: str


class InventoryItem(BaseModel):
    maGiongCay: int
    tenGiongCay: str
    soLuongTon: int
    tonKhoAnToan: int = 15
    donVi: str
    trangThai: str = "ConHang"  # ConHang, SapHet, HetHang


class OrderStatusUpdate(BaseModel):
    trangThai: str = Field(..., description="Chờ xử lý, Đang vận chuyển, Giao thành công, Đã hủy")


class OrderReturnRequest(BaseModel):
    lyDoTraHang: str = Field(..., min_length=3, max_length=500, description="Lý do khách yêu cầu trả hàng / hoàn tiền")


class OrderReturnStatusUpdate(BaseModel):
    trangThaiTraHang: Optional[str] = Field(None, description="'YeuCauTraHang' hoặc 'DaNhanHangHoan'")
    trangThaiHoanTien: Optional[str] = Field(None, description="'ChuaHoan' hoặc 'DaHoan'")


class ChatMessageCreate(BaseModel):
    maKhachHang: int = Field(..., gt=0, description="Mã tài khoản khách hàng sở hữu hội thoại")
    maNguoiGui: int = Field(..., gt=0, description="Mã tài khoản người gửi tin nhắn")
    vaiTroGui: str = Field(..., description="'KhachHang', 'NhanVienBanHang' hoặc 'QuanTriVien'")
    maDonHang: Optional[str] = Field(None, max_length=30, description="Mã đơn hàng đính kèm (VD: DH-12)")
    noiDung: str = Field(..., min_length=1, max_length=2000, description="Nội dung tin nhắn")


class CouponManage(BaseModel):
    maGiamGia: str
    phanTramGiam: int = Field(default=10, ge=0, le=100)
    giamToiDa: int = Field(default=10000, ge=0)
    donToiThieu: int = Field(default=0, ge=0)
    soLuong: int = Field(default=50, ge=0)
    dangHoatDong: bool = True
    moTa: str


class FlashSaleCampaignUpdate(BaseModel):
    tenChuongTrinh: str = Field(..., min_length=2, max_length=150)
    moTa: Optional[str] = Field(default="", max_length=300)
    ngayBatDau: str = Field(..., description="YYYY-MM-DD HH:MM:SS hoặc YYYY-MM-DDTHH:MM")
    ngayKetThuc: str = Field(..., description="YYYY-MM-DD HH:MM:SS hoặc YYYY-MM-DDTHH:MM")
    trangThai: str = Field(default="DangDienRa", description="DangDienRa hoặc TamDung")


class FlashSaleItemUpsert(BaseModel):
    maGiongCay: int = Field(..., ge=1)
    phanTramGiam: int = Field(..., ge=5, le=80)
    soLuongUuDai: int = Field(default=50, ge=1, le=10000)


class RevenueReport(BaseModel):
    tongDoanhThu: int
    doanhThuThucNhan: int = 0
    doanhThuChoThu: int = 0
    doanhThuDaHuy: int = 0
    tongDonHang: int
    donHoanThanh: int
    donDangXuLy: int = 0
    donDaHuy: int = 0
    tongKhachHang: int
    tongNguoiDung: int = 0
    tongSoLuongDaBan: int = 0
    sanPhamBanChay: List[dict]
    thongKeTrangThai: List[dict] = []
    thongKeThanhToan: List[dict] = []
    donHangGanDay: List[dict]
