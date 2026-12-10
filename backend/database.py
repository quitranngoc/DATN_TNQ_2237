import calendar
import json
import re
from typing import List, Dict, Optional, Any
from datetime import datetime, date, timedelta
import pymysql
from backend.db_mysql import db_cursor
from backend.models import Product, OrderResponse, OrderCreate, OrderItem

# Ảnh logo đại diện tạm của HOA NÔNG SEEDLINGS khi giống cây / đợt trồng chưa có ảnh thật
DEFAULT_PLANT_PLACEHOLDER = "/static/images/hoanong-placeholder.svg"

# Ảnh minh họa dự phòng (chỉ dùng cho bài viết/tin tức nếu thiếu thumbnail)
FALLBACK_PRODUCT_IMAGES: Dict[int, str] = {
    1: "https://images.unsplash.com/photo-1606585333304-a7fa1ca4376c?auto=format&fit=crop&w=600&q=80",  # Cải ngọt
    2: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80",  # Cà chua bi
    3: "https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80",  # Hoa hướng dương
    4: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=600&q=80",  # Hoa dạ yến thảo
    5: "https://images.unsplash.com/photo-1571575173700-afb9492e6a50?auto=format&fit=crop&w=600&q=80",  # Dưa lưới
    6: "https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?auto=format&fit=crop&w=600&q=80",  # Xà lách mỡ
    7: "https://images.unsplash.com/photo-1604977042946-1eecc30f269e?auto=format&fit=crop&w=600&q=80",  # Dưa leo baby
    8: "https://images.unsplash.com/photo-1508610048659-a06b669e3321?auto=format&fit=crop&w=600&q=80",  # Hoa cúc mâm xôi
    9: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80",  # Hoa hồng leo
    10: "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=600&q=80", # Dâu tây chịu nhiệt
}

FALLBACK_CATEGORY_IMAGES: Dict[int, str] = {
    1: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80", # 1. Rau ăn lá
    2: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80", # 2. Rau ăn quả
    3: "https://images.unsplash.com/photo-1604977042946-1eecc30f269e?auto=format&fit=crop&w=600&q=80", # 3. Cây dây leo & Bầu bí dưa
    4: "https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=600&q=80", # 4. Rau ăn củ
    5: "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=600&q=80", # 5. Cây ăn trái
    6: "https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80", # 6. Hoa & Cây cảnh
    7: "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=600&q=80", # 7. Gia vị & Thảo mộc
}

FALLBACK_ARTICLE_IMAGES: List[str] = [
    "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=600&q=80",
    "https://images.unsplash.com/photo-1524179091875-bf99a9a6fa57?auto=format&fit=crop&w=600&q=80",
    "https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&w=600&q=80",
    "https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80",
    "https://images.unsplash.com/photo-1466692476868-aef1dfb1e735?auto=format&fit=crop&w=600&q=80",
]

CATEGORY_ICONS: Dict[int, str] = {
    1: "fa-seedling",
    2: "fa-pepper-hot",
    3: "fa-sun",
    4: "fa-fan",
    5: "fa-apple-whole",
    6: "fa-leaf",
    7: "fa-carrot",
    8: "fa-bahai",
    9: "fa-spa",
    10: "fa-heart",
}

SELLABLE_BATCH_STATUSES = ("DangBan", "DaThuHoach")
ALLOWED_BATCH_STATUSES = {"DangGieo", "DangBan", "HetHang", "HetHan", "DangChamSoc", "DaThuHoach", "DaHuy"}
BATCH_STATUS_NORMALIZE_MAP: Dict[str, str] = {
    "DangGieo": "DangGieo",
    "DangChamSoc": "DangGieo",
    "DaThuHoach": "DangBan",
    "DangBan": "DangBan",
    "HetHang": "HetHang",
    "HetHan": "HetHan",
    "DaHuy": "HetHan",
}


def _normalize_batch_status(status: Optional[str]) -> str:
    return BATCH_STATUS_NORMALIZE_MAP.get(str(status or "").strip(), "DangGieo")

BADGE_COLORS: List[str] = [
    "bg-emerald-600",
    "bg-rose-500",
    "bg-amber-600",
    "bg-pink-600",
    "bg-brand-600",
]

DB_TO_UI_ORDER_STATUS: Dict[str, str] = {
    "ChoThanhToan": "Chờ xử lý",
    "ChoXacNhan": "Chờ xử lý",
    "DaXacNhan": "Chờ xử lý",
    "DangGiao": "Đang vận chuyển",
    "HoanThanh": "Giao thành công",
    "DaHuy": "Đã hủy",
}

UI_TO_DB_ORDER_STATUS: Dict[str, str] = {
    "Chờ xử lý": "ChoXacNhan",
    "Chờ thanh toán": "ChoXacNhan",
    "Chờ xác nhận": "ChoXacNhan",
    "Đã xác nhận": "ChoXacNhan",
    "Đang thu hoạch tươi & chuẩn bị giao": "ChoXacNhan",
    "Đang chuẩn bị thu hoạch": "ChoXacNhan",
    "Đang vận chuyển": "DangGiao",
    "Giao thành công": "HoanThanh",
    "Hoàn thành": "HoanThanh",
    "Đã hủy": "DaHuy",
    "ChoThanhToan": "ChoXacNhan",
    "ChoXacNhan": "ChoXacNhan",
    "DaXacNhan": "ChoXacNhan",
    "DangGiao": "DangGiao",
    "HoanThanh": "HoanThanh",
    "DaHuy": "DaHuy",
}

LARAVEL_DEMO_BCRYPT = "$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi"


def _resolve_image(url: Optional[str], fallback: str) -> str:
    if not url or "hoanongfarm.vn" in url:
        return fallback
    return url


def _format_dt(val: Any) -> str:
    if val is None:
        return ""
    if hasattr(val, "strftime"):
        return val.strftime("%d/%m/%Y %H:%M:%S")
    return str(val)


def _map_db_role_to_app(vai_tro: str, email: str = "") -> str:
    if vai_tro == "QuanTriVien":
        return "admin"
    if vai_tro == "NhanVienBanHang":
        return "sales"
    if vai_tro == "NhanVienCanhTac":
        return "guide"
    if vai_tro == "NhanVien":
        em = (email or "").lower()
        if "canhtac" in em or "huongdan" in em or "guide" in em:
            return "guide"
        return "sales"
    return "customer"


def _map_db_status_to_app(trang_thai: str) -> str:
    t = (trang_thai or "").lower()
    if t in ("bikhoa", "blocked", "khoa", "inactive"):
        return "blocked"
    return "active"


def _parse_order_id(order_id: str) -> Optional[int]:
    s = str(order_id).strip().upper()
    for prefix in ("DH-", "HN-", "NQ-", "#"):
        if s.startswith(prefix):
            s = s[len(prefix):]
    return int(s) if s.isdigit() else None


def _format_date_raw(val: Any) -> Optional[str]:
    if not val:
        return None
    if hasattr(val, "strftime"):
        return val.strftime("%Y-%m-%d")
    return str(val)


def _format_date_vn(val: Any) -> Optional[str]:
    if not val:
        return None
    if hasattr(val, "strftime"):
        return val.strftime("%d/%m/%Y")
    return str(val)


def _add_one_month(date_str: Optional[str]) -> Optional[str]:
    """Tính thời hạn tiêu thụ = đúng 1 tháng sau ngày thu hoạch (khớp MySQL DATE_ADD +1 MONTH)."""
    if not date_str:
        return None
    try:
        dt = datetime.strptime(str(date_str).strip()[:10], "%Y-%m-%d").date()
    except ValueError:
        return None
    year = dt.year + (1 if dt.month == 12 else 0)
    month = 1 if dt.month == 12 else dt.month + 1
    last_day = calendar.monthrange(year, month)[1]
    day = min(dt.day, last_day)
    return date(year, month, day).strftime("%Y-%m-%d")


def _is_date_expired(date_str: Optional[str]) -> bool:
    if not date_str:
        return False
    try:
        dt = datetime.strptime(str(date_str).strip()[:10], "%Y-%m-%d").date()
        return dt < date.today()
    except ValueError:
        return False


def _split_step_chunks(text: str, max_len: int = 200) -> List[str]:
    """Tách nội dung dài thành các đoạn <= 200 ký tự để phù hợp với ChiTietCamNang.noiDungBuoc VARCHAR(200)."""
    clean = (text or "").strip()
    if not clean:
        return ["Đang cập nhật quy trình chi tiết."]
    chunks: List[str] = []
    for raw_line in clean.split("\n"):
        ln = raw_line.strip()
        if not ln:
            continue
        while len(ln) > max_len:
            cut = ln.rfind(" ", 0, max_len)
            if cut < max_len // 2:
                cut = max_len
            chunks.append(ln[:cut].strip())
            ln = ln[cut:].strip()
        if ln:
            chunks.append(ln)
    return chunks or [clean[:max_len]]


class MySQLDatabase:
    """Lớp truy vấn dữ liệu trực tiếp từ cơ sở dữ liệu MySQL (tương thích hoanong_erd_1)."""

    def __init__(self):
        # Lưu tạm các phản hồi liên hệ / đăng ký nhận bản tin / phản hồi đánh giá (bảng SQL không có cột reply)
        self.contacts: List[Dict] = []
        self.subscribers: List[str] = []
        self._review_replies: Dict[int, Dict[str, str]] = {}
        self._article_views: Dict[int, int] = {}

    def ensure_default_staff_accounts(self) -> Dict[str, Any]:
        """Đảm bảo tài khoản Nhân viên bán hàng mặc định tồn tại trong bảng NguoiDung (idempotent)."""
        sales_email = "banhang@hoanongfarm.vn"
        candidate_phone = "0905888111"
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT maNguoiDung, vaiTro, hoTen, email FROM NguoiDung WHERE LOWER(email) = %s LIMIT 1",
                (sales_email,),
            )
            existing = cur.fetchone()
            if existing:
                return {"created": False, "user": existing}

            # Kiểm tra tránh trùng UNIQUE soDienThoai trong NguoiDung
            cur.execute("SELECT maNguoiDung FROM NguoiDung WHERE soDienThoai = %s LIMIT 1", (candidate_phone,))
            phone_to_use = None if cur.fetchone() else candidate_phone

            cur.execute(
                """
                INSERT INTO NguoiDung (vaiTro, hoTen, email, matKhau, soDienThoai, diaChi, trangThai)
                VALUES ('NhanVien', %s, %s, %s, %s, %s, 'HoatDong')
                """,
                (
                    "Lê Văn Bán Hàng",
                    sales_email,
                    "123",
                    phone_to_use,
                    "80 Nguyễn Văn Linh, Hải Châu, Đà Nẵng",
                ),
            )
            new_id = cur.lastrowid
        return {"created": True, "maNguoiDung": new_id, "email": sales_email}

    # ================= DANH MỤC GIỐNG CÂY =================
    def get_categories(self) -> List[Dict]:
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT d.maDanhMuc, d.tenDanhMuc, d.tenDanhMucCayGiong, d.moTa, d.trangThai,
                       (SELECT COUNT(*) FROM GiongCay g WHERE g.maDanhMuc = d.maDanhMuc) AS plantCnt
                FROM DanhMucGiongCay d
                WHERE d.trangThai = 'HienThi'
                ORDER BY d.maDanhMuc ASC
                """
            )
            rows = cur.fetchall()

        result = [{"id": "all", "name": "Tất cả giống cây", "icon": "fa-layer-group", "description": "", "plantCount": 0}]
        for r in rows:
            cat_id = r["maDanhMuc"]
            result.append({
                "id": str(cat_id),
                "maDanhMuc": cat_id,
                "name": r["tenDanhMuc"],
                "subName": r.get("tenDanhMucCayGiong") or "",
                "description": r.get("moTa") or "",
                "icon": CATEGORY_ICONS.get(cat_id, "fa-seedling"),
                "plantCount": int(r.get("plantCnt") or 0),
            })
        return result

    def create_category(self, name: str, sub_name: Optional[str] = None, description: Optional[str] = None) -> Dict:
        clean_name = (name or "").strip()
        if len(clean_name) < 2:
            raise ValueError("Tên danh mục phải có ít nhất 2 ký tự")
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO DanhMucGiongCay (tenDanhMuc, tenDanhMucCayGiong, moTa, trangThai)
                VALUES (%s, %s, %s, 'HienThi')
                """,
                (clean_name, (sub_name or clean_name).strip(), (description or f"Danh mục {clean_name}").strip()),
            )
            new_id = cur.lastrowid
        return {
            "id": str(new_id),
            "maDanhMuc": new_id,
            "name": clean_name,
            "subName": (sub_name or clean_name).strip(),
            "description": (description or f"Danh mục {clean_name}").strip(),
            "icon": CATEGORY_ICONS.get(new_id, "fa-seedling"),
            "plantCount": 0,
        }

    def update_category(
        self,
        category_id: str,
        name: str,
        sub_name: Optional[str] = None,
        description: Optional[str] = None,
    ) -> Optional[Dict]:
        cid = int(category_id) if str(category_id).isdigit() else None
        if cid is None:
            return None
        clean_name = (name or "").strip()
        if len(clean_name) < 2:
            raise ValueError("Tên danh mục phải có ít nhất 2 ký tự")
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maDanhMuc, tenDanhMucCayGiong, moTa FROM DanhMucGiongCay WHERE maDanhMuc = %s", (cid,))
            existing = cur.fetchone()
            if not existing:
                return None
            new_sub = sub_name.strip() if sub_name is not None and sub_name.strip() else (existing.get("tenDanhMucCayGiong") or clean_name)
            new_desc = description.strip() if description is not None else (existing.get("moTa") or "")
            cur.execute(
                """
                UPDATE DanhMucGiongCay
                SET tenDanhMuc = %s, tenDanhMucCayGiong = %s, moTa = %s
                WHERE maDanhMuc = %s
                """,
                (clean_name, new_sub, new_desc, cid),
            )
        return {
            "id": str(cid),
            "maDanhMuc": cid,
            "name": clean_name,
            "subName": new_sub,
            "description": new_desc,
            "icon": CATEGORY_ICONS.get(cid, "fa-seedling"),
        }

    def delete_category(self, category_id: str) -> Optional[str]:
        cid = int(category_id) if str(category_id).isdigit() else None
        if cid is None:
            return None
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT tenDanhMuc FROM DanhMucGiongCay WHERE maDanhMuc = %s", (cid,))
            row = cur.fetchone()
            if not row:
                return None
            cur.execute("SELECT COUNT(*) AS cnt FROM GiongCay WHERE maDanhMuc = %s", (cid,))
            cnt = int(cur.fetchone()["cnt"] or 0)
            if cnt > 0:
                raise ValueError(
                    f"Không thể xóa danh mục '{row['tenDanhMuc']}' vì đang có {cnt} cây giống thuộc danh mục này! Hãy chuyển hoặc xóa cây giống liên quan trước."
                )
            cur.execute("DELETE FROM DanhMucGiongCay WHERE maDanhMuc = %s", (cid,))
            return row["tenDanhMuc"]

    # ================= GIỐNG CÂY & ĐỢT GIỐNG TRỒNG (GiongCay / GiongTrong) =================
    def _sync_expired_batches(self, cur: Any) -> None:
        """Tự động chuyển các đợt giống trồng đã quá hạn tiêu thụ 1 tháng sang trạng thái HetHan."""
        cur.execute(
            """
            UPDATE GiongTrong
            SET trangThai = 'HetHan'
            WHERE thoiGianTieuThu IS NOT NULL
              AND thoiGianTieuThu < CURDATE()
              AND trangThai IN ('DangBan', 'DaThuHoach')
            """
        )

    def _product_select_sql(self) -> str:
        return """
            SELECT
                g.maGiongCay, g.maDanhMuc, g.tenGiongCay, g.xuatXu,
                g.dacDiem, g.thoiGianSinhTruong, g.muaVuTrong, g.loaiDatPhuHop,
                g.nhietDoPhuHop, g.moTa,
                g.tenTiengAnh, g.tenKhoaHoc, g.plantApiSource, g.plantApiId, g.plantSyncStatus,
                g.chuKySong, g.anhSang, g.nhuCauNuoc, g.doPhDat, g.luuYDocTinh,
                d.tenDanhMuc,
                COALESCE(
                    (SELECT gt.donGia FROM GiongTrong gt
                     WHERE gt.maGiongCay = g.maGiongCay
                     ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                               AND gt.soLuongThuHoach > 0
                               AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                              gt.maGiongTrong DESC
                     LIMIT 1),
                    0
                ) AS donGia,
                (SELECT COALESCE(SUM(gt.soLuongThuHoach), 0)
                 FROM GiongTrong gt
                 WHERE gt.maGiongCay = g.maGiongCay
                   AND gt.trangThai IN ('DangBan', 'DaThuHoach')
                   AND gt.soLuongThuHoach > 0
                   AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())
                ) AS soLuong,
                (SELECT gt.maGiongTrong FROM GiongTrong gt
                 WHERE gt.maGiongCay = g.maGiongCay
                 ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                           AND gt.soLuongThuHoach > 0
                           AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                          (gt.thoiGianTieuThu IS NULL) ASC,
                          gt.thoiGianTieuThu ASC,
                          gt.maGiongTrong DESC
                 LIMIT 1) AS activeGiongTrongId,
                COALESCE(
                    (SELECT NULLIF(TRIM(gt.hinhAnh), '') FROM GiongTrong gt
                     WHERE gt.maGiongCay = g.maGiongCay AND gt.hinhAnh IS NOT NULL AND TRIM(gt.hinhAnh) <> ''
                     ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                               AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                              gt.maGiongTrong DESC
                     LIMIT 1),
                    NULLIF(TRIM(g.hinhAnh), '')
                ) AS hinhAnh,
                (SELECT gt.thoiGianTieuThu FROM GiongTrong gt
                 WHERE gt.maGiongCay = g.maGiongCay
                 ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                           AND gt.soLuongThuHoach > 0
                           AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                          (gt.thoiGianTieuThu IS NULL) ASC,
                          gt.thoiGianTieuThu ASC,
                          gt.maGiongTrong DESC
                 LIMIT 1) AS thoiGianTieuThu,
                (SELECT gt.trangThai FROM GiongTrong gt
                 WHERE gt.maGiongCay = g.maGiongCay
                 ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                           AND gt.soLuongThuHoach > 0
                           AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                          gt.maGiongTrong DESC
                 LIMIT 1) AS loTrangThai,
                (SELECT AVG(dg.soSao)
                 FROM DanhGia dg
                 JOIN GiongTrong gt ON dg.maGiongTrong = gt.maGiongTrong
                 WHERE gt.maGiongCay = g.maGiongCay AND dg.trangThai = 'HienThi') AS avgSao,
                (SELECT COUNT(*)
                 FROM DanhGia dg
                 JOIN GiongTrong gt ON dg.maGiongTrong = gt.maGiongTrong
                 WHERE gt.maGiongCay = g.maGiongCay AND dg.trangThai = 'HienThi') AS reviewCnt,
                (SELECT COALESCE(SUM(ct.soLuong), 0)
                 FROM ChiTietDonHang ct
                 JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                 WHERE gt.maGiongCay = g.maGiongCay) AS soldCnt
            FROM GiongCay g
            LEFT JOIN DanhMucGiongCay d ON g.maDanhMuc = d.maDanhMuc
        """

    def _row_to_product(self, r: Dict, idx: int = 0, flash_map: Optional[Dict[int, Dict]] = None) -> Dict:
        pid = int(r["maGiongCay"])
        cat_id = r["maDanhMuc"]
        base_price = int(float(r.get("donGia") or 0))
        stock = int(r.get("soLuong") or 0)

        fs_info = (flash_map or {}).get(pid)
        is_flash_active = bool(fs_info and base_price > 0 and stock > 0)
        if is_flash_active:
            fs_pct = int(fs_info["discountPercent"])
            price = self._calc_discounted_price(base_price, fs_pct)
            orig_price = base_price
            fs_sold = int(fs_info.get("sold") or 0)
            fs_total = int(fs_info.get("quota") or 0)
            fs_end = fs_info.get("endAt")
        else:
            fs_pct = 0
            price = base_price
            orig_price = base_price
            fs_sold = 0
            fs_total = 0
            fs_end = None

        days = r.get("thoiGianSinhTruong")
        unit_text = "Bầu cây chuẩn F1"

        fallback_img = DEFAULT_PLANT_PLACEHOLDER
        rev_cnt = int(r.get("reviewCnt") or 0)
        rating = round(float(r["avgSao"]), 1) if (r.get("avgSao") is not None and rev_cnt > 0) else 0.0
        sold_cnt = int(r.get("soldCnt") or 0)
        consume_vn = _format_date_vn(r.get("thoiGianTieuThu"))

        parts = []
        if days:
            parts.append(f"Sinh trưởng: {days} ngày")
        if r.get("muaVuTrong"):
            parts.append(f"Mùa vụ: {r['muaVuTrong']}")
        if r.get("loaiDatPhuHop"):
            parts.append(f"Đất: {r['loaiDatPhuHop']}")
        if r.get("nhietDoPhuHop"):
            parts.append(f"Nhiệt độ: {r['nhietDoPhuHop']}")
        if consume_vn:
            parts.append(f"Hạn tiêu thụ: {consume_vn}")

        return {
            "id": pid,
            "name": r["tenGiongCay"],
            "category": str(cat_id),
            "categoryLabel": r.get("tenDanhMuc") or "Giống cây trồng",
            "price": price,
            "originalPrice": orig_price,
            "unit": unit_text,
            "rating": rating,
            "reviewsCount": rev_cnt,
            "soldCount": sold_cnt,
            "image": _resolve_image(r.get("hinhAnh"), fallback_img),
            "badge": f"Giảm -{fs_pct}%" if is_flash_active else (f"Thu hoạch {days} ngày" if days else "Chuẩn F1"),
            "badgeColor": "bg-rose-600" if is_flash_active else BADGE_COLORS[idx % len(BADGE_COLORS)],
            "isFlashSale": is_flash_active,
            "flashSaleDiscountPercent": fs_pct,
            "flashSaleSold": fs_sold,
            "flashSaleTotal": fs_total,
            "flashSaleEndAt": fs_end,
            "origin": r.get("xuatXu") or "Nông trại Hoa Nông",
            "description": r.get("dacDiem") or r.get("moTa") or "",
            "nutrition": " • ".join(parts) if parts else "Giống F1 tuyển chọn sạch bệnh",
            "stock": stock,
            "trangThai": "ConHang" if stock > 0 else "HetHang",
            "consumeDate": consume_vn,
            "thoiGianSinhTruong": days,
            "muaVuTrong": r.get("muaVuTrong"),
            "loaiDatPhuHop": r.get("loaiDatPhuHop"),
            "nhietDoPhuHop": r.get("nhietDoPhuHop"),
            "englishName": r.get("tenTiengAnh") or "",
            "scientificName": r.get("tenKhoaHoc") or "",
            "plantApiSource": r.get("plantApiSource") or "",
            "plantApiId": r.get("plantApiId") or "",
            "plantSyncStatus": r.get("plantSyncStatus") or "ChuaDongBo",
            "lifeCycle": r.get("chuKySong") or "",
            "sunlight": r.get("anhSang") or "",
            "watering": r.get("nhuCauNuoc") or "",
            "soilPh": r.get("doPhDat") or "",
            "toxicityNote": r.get("luuYDocTinh") or "",
        }

    def ensure_variety_image_schema(self) -> None:
        if getattr(self, "_variety_image_schema_ready", False):
            return
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'GiongCay' AND COLUMN_NAME = 'hinhAnh'
                """
            )
            if int((cur.fetchone() or {}).get("cnt") or 0) == 0:
                cur.execute("ALTER TABLE GiongCay ADD COLUMN hinhAnh VARCHAR(500) NULL AFTER moTa")
        self._variety_image_schema_ready = True

    def get_all_products(
        self,
        category: Optional[str] = None,
        search: Optional[str] = None,
        sort_by: Optional[str] = None,
    ) -> List[Dict]:
        self.ensure_variety_image_schema()
        _, flash_map = self._get_active_flash_sale_map()
        query = self._product_select_sql() + " WHERE 1=1"
        params: List[Any] = []
        if category and category != "all":
            if str(category).isdigit():
                query += " AND g.maDanhMuc = %s"
                params.append(int(category))
            else:
                query += " AND LOWER(d.tenDanhMuc) LIKE %s"
                params.append(f"%{category.lower()}%")

        if search:
            s = f"%{search.strip()}%"
            query += " AND (g.tenGiongCay LIKE %s OR g.dacDiem LIKE %s OR g.moTa LIKE %s OR d.tenDanhMuc LIKE %s)"
            params.extend([s, s, s, s])

        if sort_by == "name":
            query += " ORDER BY g.tenGiongCay ASC"
        else:
            query += " ORDER BY g.maGiongCay ASC"

        with db_cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()

        products = [self._row_to_product(r, idx, flash_map=flash_map) for idx, r in enumerate(rows)]
        if sort_by == "price-asc":
            products.sort(key=lambda p: (p["price"], p["id"]))
        elif sort_by == "price-desc":
            products.sort(key=lambda p: (-p["price"], p["id"]))
        return products

    def get_product_by_id(self, product_id: int) -> Optional[Dict]:
        self.ensure_variety_image_schema()
        _, flash_map = self._get_active_flash_sale_map()
        with db_cursor() as cur:
            cur.execute(
                self._product_select_sql() + " WHERE g.maGiongCay = %s",
                (product_id,),
            )
            row = cur.fetchone()
        return self._row_to_product(row, 0, flash_map=flash_map) if row else None

    # ================= ƯU ĐÃI MÙA GIỐNG (FLASH SALE THỰC TỪ MYSQL) =================
    @staticmethod
    def _calc_discounted_price(base_price: int, discount_percent: int) -> int:
        if base_price <= 0:
            return 0
        pct = max(0, min(80, int(discount_percent or 0)))
        if pct <= 0:
            return base_price
        raw = base_price * (100 - pct) / 100.0
        rounded = int(round(raw / 1000.0) * 1000)
        if rounded <= 0:
            rounded = max(1000, int(raw))
        return min(base_price, rounded)

    @staticmethod
    def _parse_dt_input(dt_str: str) -> datetime:
        s = (dt_str or "").strip().replace("T", " ")
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
            try:
                return datetime.strptime(s[:19], fmt)
            except ValueError:
                continue
        raise ValueError(f"Định dạng ngày giờ không hợp lệ: {dt_str}")

    def ensure_flash_sale_schema(self) -> None:
        if getattr(self, "_flash_sale_schema_ready", False):
            return
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS UuDaiMuaGiong (
                    maUuDai INT AUTO_INCREMENT PRIMARY KEY,
                    tenChuongTrinh VARCHAR(150) NOT NULL,
                    moTa VARCHAR(300) DEFAULT '',
                    ngayBatDau DATETIME NOT NULL,
                    ngayKetThuc DATETIME NOT NULL,
                    trangThai VARCHAR(25) NOT NULL DEFAULT 'DangDienRa',
                    ngayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS ChiTietUuDaiMuaGiong (
                    maChiTiet INT AUTO_INCREMENT PRIMARY KEY,
                    maUuDai INT NOT NULL,
                    maGiongCay INT NOT NULL,
                    phanTramGiam INT NOT NULL DEFAULT 15,
                    soLuongUuDai INT NOT NULL DEFAULT 50,
                    soLuongDaBan INT NOT NULL DEFAULT 0,
                    UNIQUE KEY uq_uudai_giongcay (maUuDai, maGiongCay),
                    CONSTRAINT fk_ct_uudai FOREIGN KEY (maUuDai) REFERENCES UuDaiMuaGiong(maUuDai) ON DELETE CASCADE,
                    CONSTRAINT fk_ct_giongcay FOREIGN KEY (maGiongCay) REFERENCES GiongCay(maGiongCay) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cur.execute("SELECT COUNT(*) AS cnt FROM UuDaiMuaGiong")
            if int((cur.fetchone() or {}).get("cnt") or 0) == 0:
                now_dt = datetime.now()
                end_dt = now_dt + timedelta(days=3)
                cur.execute(
                    """
                    INSERT INTO UuDaiMuaGiong (tenChuongTrinh, moTa, ngayBatDau, ngayKetThuc, trangThai)
                    VALUES (%s, %s, %s, %s, 'DangDienRa')
                    """,
                    (
                        "GIỜ VÀNG CÂY GIỐNG CHUẨN F1",
                        "Ưu đãi mùa giống áp dụng trực tiếp trên giá bán cho các đợt bầu ươm F1 tuyển chọn.",
                        now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        end_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    ),
                )
                camp_id = cur.lastrowid
                cur.execute(
                    """
                    SELECT g.maGiongCay
                    FROM GiongCay g
                    JOIN GiongTrong gt ON gt.maGiongCay = g.maGiongCay
                    WHERE gt.trangThai IN ('DangBan', 'DaThuHoach')
                      AND gt.soLuongThuHoach > 0
                      AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())
                    GROUP BY g.maGiongCay
                    ORDER BY g.maGiongCay ASC
                    LIMIT 4
                    """
                )
                seed_rows = cur.fetchall()
                default_discounts = [20, 15, 25, 10]
                for i, sr in enumerate(seed_rows):
                    cur.execute(
                        """
                        INSERT IGNORE INTO ChiTietUuDaiMuaGiong (maUuDai, maGiongCay, phanTramGiam, soLuongUuDai, soLuongDaBan)
                        VALUES (%s, %s, %s, %s, 0)
                        """,
                        (camp_id, int(sr["maGiongCay"]), default_discounts[i % len(default_discounts)], 50),
                    )
        self._flash_sale_schema_ready = True

    def _get_primary_campaign_row(self) -> Optional[Dict]:
        self.ensure_flash_sale_schema()
        with db_cursor() as cur:
            cur.execute("SELECT * FROM UuDaiMuaGiong ORDER BY maUuDai ASC LIMIT 1")
            return cur.fetchone()

    def _get_active_flash_sale_map(self) -> tuple:
        camp = self._get_primary_campaign_row()
        if not camp:
            return None, {}
        now_dt = datetime.now()
        start_dt = camp["ngayBatDau"]
        end_dt = camp["ngayKetThuc"]
        is_live = (
            camp.get("trangThai") == "DangDienRa"
            and start_dt is not None
            and end_dt is not None
            and start_dt <= now_dt <= end_dt
        )
        if not is_live:
            return camp, {}

        with db_cursor() as cur:
            cur.execute(
                """
                SELECT maGiongCay, phanTramGiam, soLuongUuDai, soLuongDaBan
                FROM ChiTietUuDaiMuaGiong
                WHERE maUuDai = %s AND soLuongDaBan < soLuongUuDai
                """,
                (camp["maUuDai"],),
            )
            rows = cur.fetchall()

        end_iso = end_dt.strftime("%Y-%m-%dT%H:%M:%S")
        fmap: Dict[int, Dict] = {}
        for r in rows:
            fmap[int(r["maGiongCay"])] = {
                "campaignId": int(camp["maUuDai"]),
                "discountPercent": int(r["phanTramGiam"]),
                "quota": int(r["soLuongUuDai"]),
                "sold": int(r["soLuongDaBan"]),
                "endAt": end_iso,
            }
        return camp, fmap

    def get_flash_sale_campaign(self, include_inactive: bool = False) -> Dict:
        camp = self._get_primary_campaign_row()
        if not camp:
            return {
                "id": None,
                "title": "GIỜ VÀNG CÂY GIỐNG CHUẨN F1",
                "description": "",
                "startAt": "",
                "endAt": "",
                "status": "TamDung",
                "isActive": False,
                "remainingSeconds": 0,
                "items": [],
            }
        now_dt = datetime.now()
        start_dt = camp["ngayBatDau"]
        end_dt = camp["ngayKetThuc"]
        is_running = camp.get("trangThai") == "DangDienRa"
        is_within_time = bool(start_dt and end_dt and start_dt <= now_dt <= end_dt)
        is_active = is_running and is_within_time
        remaining_sec = max(0, int((end_dt - now_dt).total_seconds())) if (end_dt and is_active) else 0

        with db_cursor() as cur:
            cur.execute(
                """
                SELECT maChiTiet, maGiongCay, phanTramGiam, soLuongUuDai, soLuongDaBan
                FROM ChiTietUuDaiMuaGiong
                WHERE maUuDai = %s
                ORDER BY maChiTiet ASC
                """,
                (camp["maUuDai"],),
            )
            detail_rows = cur.fetchall()

        all_prods = {p["id"]: p for p in self.get_all_products()}
        items = []
        for d in detail_rows:
            pid = int(d["maGiongCay"])
            prod = all_prods.get(pid)
            if not prod:
                continue
            pct = int(d["phanTramGiam"])
            quota = int(d["soLuongUuDai"])
            sold = int(d["soLuongDaBan"])
            base_price = int(prod.get("originalPrice") or prod.get("price") or 0)
            sale_price = self._calc_discounted_price(base_price, pct)
            stock = int(prod.get("stock") or 0)
            quota_left = max(0, quota - sold)
            item_active = is_active and stock > 0 and quota_left > 0 and base_price > 0
            if not include_inactive and not is_active:
                continue
            items.append({
                "detailId": int(d["maChiTiet"]),
                "id": pid,
                "name": prod["name"],
                "categoryLabel": prod.get("categoryLabel") or "",
                "image": prod["image"],
                "basePrice": base_price,
                "originalPrice": base_price,
                "price": sale_price if item_active else base_price,
                "salePrice": sale_price,
                "discountPercent": pct,
                "quota": quota,
                "sold": sold,
                "quotaRemaining": quota_left,
                "stock": stock,
                "isItemActive": item_active,
                "flashSaleSold": sold,
                "flashSaleTotal": quota,
            })

        return {
            "id": int(camp["maUuDai"]),
            "title": camp["tenChuongTrinh"],
            "description": camp.get("moTa") or "",
            "startAt": start_dt.strftime("%Y-%m-%dT%H:%M") if start_dt else "",
            "endAt": end_dt.strftime("%Y-%m-%dT%H:%M") if end_dt else "",
            "startAtIso": start_dt.strftime("%Y-%m-%dT%H:%M:%S") if start_dt else "",
            "endAtIso": end_dt.strftime("%Y-%m-%dT%H:%M:%S") if end_dt else "",
            "status": camp.get("trangThai") or "TamDung",
            "isActive": is_active,
            "isExpired": bool(end_dt and now_dt > end_dt),
            "isUpcoming": bool(start_dt and now_dt < start_dt),
            "remainingSeconds": remaining_sec,
            "items": items,
        }

    def update_flash_sale_campaign(self, payload) -> Dict:
        camp = self._get_primary_campaign_row()
        start_dt = self._parse_dt_input(payload.startAt)
        end_dt = self._parse_dt_input(payload.endAt)
        if end_dt <= start_dt:
            raise ValueError("Thời gian kết thúc phải lớn hơn thời gian bắt đầu!")
        status_val = "DangDienRa" if payload.status == "DangDienRa" else "TamDung"
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                UPDATE UuDaiMuaGiong
                SET tenChuongTrinh = %s, moTa = %s, ngayBatDau = %s, ngayKetThuc = %s, trangThai = %s
                WHERE maUuDai = %s
                """,
                (
                    payload.title.strip(),
                    (payload.description or "").strip(),
                    start_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    end_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    status_val,
                    camp["maUuDai"],
                ),
            )
        return self.get_flash_sale_campaign(include_inactive=True)

    def upsert_flash_sale_item(self, payload) -> Dict:
        camp = self._get_primary_campaign_row()
        prod = self.get_product_by_id(int(payload.productId))
        if not prod:
            raise ValueError("Không tìm thấy giống cây này trong hệ thống!")
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO ChiTietUuDaiMuaGiong (maUuDai, maGiongCay, phanTramGiam, soLuongUuDai, soLuongDaBan)
                VALUES (%s, %s, %s, %s, 0)
                ON DUPLICATE KEY UPDATE
                    phanTramGiam = VALUES(phanTramGiam),
                    soLuongUuDai = VALUES(soLuongUuDai)
                """,
                (camp["maUuDai"], int(payload.productId), int(payload.discountPercent), int(payload.quota)),
            )
        return self.get_flash_sale_campaign(include_inactive=True)

    def delete_flash_sale_item(self, product_id: int) -> Dict:
        camp = self._get_primary_campaign_row()
        with db_cursor(commit=True) as cur:
            cur.execute(
                "DELETE FROM ChiTietUuDaiMuaGiong WHERE maUuDai = %s AND maGiongCay = %s",
                (camp["maUuDai"], int(product_id)),
            )
        return self.get_flash_sale_campaign(include_inactive=True)

    def get_flash_sale_products(self) -> List[Dict]:
        return self.get_flash_sale_campaign(include_inactive=False).get("items", [])

    def add_product(self, product: Product) -> Dict:
        cat_id = int(product.category) if str(product.category).isdigit() else 1
        init_stock = max(0, int(product.stock if product.stock is not None else 50))
        batch_status = "DangBan" if init_stock > 0 else "DangGieo"
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO GiongCay
                    (maDanhMuc, tenGiongCay, xuatXu, dacDiem, thoiGianSinhTruong,
                     muaVuTrong, loaiDatPhuHop, nhietDoPhuHop, moTa)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    cat_id,
                    product.name,
                    product.origin,
                    product.description,
                    product.thoiGianSinhTruong or 45,
                    product.muaVuTrong or "Quanh năm",
                    product.loaiDatPhuHop or "Đất tơi xốp, giàu mùn",
                    product.nhietDoPhuHop or "20°C - 30°C",
                    product.unit,
                ),
            )
            new_id = cur.lastrowid

            # Tạo đợt thu hoạch ban đầu trong GiongTrong (số lượng thu hoạch = số lượng bán, hạn tiêu thụ = 1 tháng)
            cur.execute(
                """
                INSERT INTO GiongTrong
                    (maGiongCay, khuVucTrong, ngayGieo, ngayThuHoach, thoiGianTieuThu,
                     soLuongGieo, soLuongThuHoach, hinhAnh, donGia, trangThai)
                VALUES (%s, %s, CURDATE(), %s, %s,
                        %s, %s, %s, %s, %s)
                """,
                (
                    new_id,
                    "Nhà màng Hoa Nông - Đợt mới",
                    datetime.now().strftime("%Y-%m-%d") if init_stock > 0 else None,
                    _add_one_month(datetime.now().strftime("%Y-%m-%d")) if init_stock > 0 else None,
                    max(init_stock, 1),
                    init_stock,
                    product.image,
                    max(0, int(product.price)),
                    batch_status,
                ),
            )
        return self.get_product_by_id(new_id) or product.model_dump()

    # ================= NGƯỜI DÙNG & XÁC THỰC =================
    def _row_to_user(self, r: Dict) -> Dict:
        email = r.get("email") or ""
        username = email.split("@")[0] if "@" in email else f"user{r['maNguoiDung']}"
        return {
            "id": r["maNguoiDung"],
            "username": username,
            "fullName": r["hoTen"],
            "email": email,
            "phone": r.get("soDienThoai") or "",
            "address": r.get("diaChi") or "",
            "role": _map_db_role_to_app(r["vaiTro"], email),
            "dbRole": r["vaiTro"],
            "status": _map_db_status_to_app(r.get("trangThai", "HoatDong")),
            "createdAt": _format_dt(r.get("ngaySinh")) or "2026",
        }

    def get_all_users(self, role: Optional[str] = None) -> List[Dict]:
        with db_cursor() as cur:
            cur.execute("SELECT * FROM NguoiDung ORDER BY maNguoiDung ASC")
            rows = cur.fetchall()
        users = [self._row_to_user(r) for r in rows]
        if role:
            users = [u for u in users if u["role"] == role]
        return users

    def get_user_by_id(self, user_id: int) -> Optional[Dict]:
        with db_cursor() as cur:
            cur.execute("SELECT * FROM NguoiDung WHERE maNguoiDung = %s", (user_id,))
            row = cur.fetchone()
        return self._row_to_user(row) if row else None

    def find_user_row_by_identifier(self, identifier: str) -> Optional[Dict]:
        ident_raw = (identifier or "").strip()
        if not ident_raw:
            return None
        ident = ident_raw.lower()
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT * FROM NguoiDung
                WHERE LOWER(email) = %s
                   OR LOWER(SUBSTRING_INDEX(email, '@', 1)) = %s
                   OR soDienThoai = %s
                LIMIT 1
                """,
                (ident, ident, ident_raw),
            )
            return cur.fetchone()

    def authenticate_user(self, identifier: str, password: str) -> Optional[Dict]:
        from backend.services.auth_security import verify_password

        row = self.find_user_row_by_identifier(identifier)
        if not row:
            return None

        stored = row.get("matKhau") or ""
        valid = verify_password(password, stored, demo_bcrypt_hash=LARAVEL_DEMO_BCRYPT)
        return self._row_to_user(row) if valid else None

    def register_user(self, payload: Any) -> Dict:
        from backend.services.auth_security import hash_password

        email_clean = (payload.email or "").strip().lower()
        phone_clean = (payload.phone or "").strip()
        full_name_clean = (payload.fullName or "").strip()
        raw_pw = str(payload.password or "")

        if len(full_name_clean) < 2:
            raise ValueError("Họ và tên phải có ít nhất 2 ký tự")
        if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
            raise ValueError("Địa chỉ email không đúng định dạng")
        if len(raw_pw) < 6:
            raise ValueError("Mật khẩu phải có tối thiểu 6 ký tự")
        if phone_clean and (len(re.sub(r"\D", "", phone_clean)) < 9):
            raise ValueError("Số điện thoại phải có ít nhất 9 chữ số")

        hashed_pw = hash_password(raw_pw)
        with db_cursor(commit=True) as cur:
            if phone_clean:
                cur.execute(
                    "SELECT maNguoiDung, email, soDienThoai FROM NguoiDung WHERE LOWER(email) = %s OR soDienThoai = %s LIMIT 1",
                    (email_clean, phone_clean),
                )
            else:
                cur.execute(
                    "SELECT maNguoiDung, email, soDienThoai FROM NguoiDung WHERE LOWER(email) = %s LIMIT 1",
                    (email_clean,),
                )
            dup = cur.fetchone()
            if dup:
                if (dup.get("email") or "").strip().lower() == email_clean:
                    raise ValueError("Địa chỉ email này đã được đăng ký tài khoản")
                raise ValueError("Số điện thoại này đã được đăng ký tài khoản")

            cur.execute(
                """
                INSERT INTO NguoiDung (vaiTro, hoTen, email, matKhau, soDienThoai, diaChi, trangThai)
                VALUES ('KhachHang', %s, %s, %s, %s, %s, 'HoatDong')
                """,
                (
                    full_name_clean,
                    email_clean,
                    hashed_pw,
                    phone_clean or None,
                    (payload.address or "").strip(),
                ),
            )
            new_id = cur.lastrowid
        return self.get_user_by_id(new_id)  # type: ignore

    def change_user_password(self, user_id: int, current_password: str, new_password: str) -> bool:
        from backend.services.auth_security import hash_password, verify_password

        if len(new_password or "") < 6:
            raise ValueError("Mật khẩu mới phải có tối thiểu 6 ký tự")
        if current_password == new_password:
            raise ValueError("Mật khẩu mới phải khác mật khẩu hiện tại")

        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maNguoiDung, matKhau, trangThai FROM NguoiDung WHERE maNguoiDung = %s LIMIT 1", (user_id,))
            row = cur.fetchone()
            if not row:
                raise ValueError("Không tìm thấy tài khoản người dùng")
            if row.get("trangThai") == "BiKhoa":
                raise ValueError("Tài khoản đã bị khóa, không thể đổi mật khẩu")
            if not verify_password(current_password, row.get("matKhau") or "", demo_bcrypt_hash=LARAVEL_DEMO_BCRYPT):
                raise ValueError("Mật khẩu hiện tại không chính xác")
            cur.execute(
                "UPDATE NguoiDung SET matKhau = %s WHERE maNguoiDung = %s",
                (hash_password(new_password), user_id),
            )
        return True

    def reset_user_password(self, user_id: int, new_password: str) -> bool:
        from backend.services.auth_security import hash_password

        if len(new_password or "") < 6:
            raise ValueError("Mật khẩu mới phải có tối thiểu 6 ký tự")
        with db_cursor(commit=True) as cur:
            cur.execute("UPDATE NguoiDung SET matKhau = %s WHERE maNguoiDung = %s", (hash_password(new_password), user_id))
            if cur.rowcount == 0:
                raise ValueError("Không tìm thấy tài khoản cần đặt lại mật khẩu")
        return True

    def find_or_create_google_user(self, email: str, full_name: str) -> Dict:
        import secrets
        from backend.services.auth_security import hash_password

        email_clean = (email or "").strip().lower()
        name_clean = (full_name or email_clean.split("@")[0]).strip()
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT * FROM NguoiDung WHERE LOWER(email) = %s LIMIT 1", (email_clean,))
            existing = cur.fetchone()
            if existing:
                user_dict = self._row_to_user(existing)
                if user_dict.get("status") == "blocked":
                    raise ValueError("Tài khoản này đã bị khóa bởi Quản trị viên")
                return user_dict

            random_pw = hash_password(secrets.token_urlsafe(24))
            cur.execute(
                """
                INSERT INTO NguoiDung (vaiTro, hoTen, email, matKhau, soDienThoai, diaChi, trangThai)
                VALUES ('KhachHang', %s, %s, %s, NULL, '', 'HoatDong')
                """,
                (name_clean, email_clean, random_pw),
            )
            new_id = cur.lastrowid
        return self.get_user_by_id(new_id)  # type: ignore

    def update_user_status(self, user_id: int, status_val: str) -> bool:
        db_status = "BiKhoa" if status_val in ("blocked", "BiKhoa") else "HoatDong"
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maNguoiDung, vaiTro FROM NguoiDung WHERE maNguoiDung = %s", (user_id,))
            row = cur.fetchone()
            if not row:
                return False
            if row["vaiTro"] == "QuanTriVien" and db_status == "BiKhoa":
                raise ValueError("Không thể khóa tài khoản Quản trị viên!")
            cur.execute(
                "UPDATE NguoiDung SET trangThai = %s WHERE maNguoiDung = %s",
                (db_status, user_id),
            )
            return True

    def update_user_role(self, user_id: int, role_val: str) -> Optional[Dict]:
        role_map = {
            "customer": "KhachHang",
            "sales": "NhanVienBanHang",
            "guide": "NhanVienCanhTac",
            "KhachHang": "KhachHang",
            "NhanVienBanHang": "NhanVienBanHang",
            "NhanVienCanhTac": "NhanVienCanhTac",
        }
        db_role = role_map.get((role_val or "").strip())
        if not db_role:
            raise ValueError("Vai trò không hợp lệ! Chỉ hỗ trợ: Khách hàng, Nhân viên bán hàng, Nhân viên canh tác.")
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maNguoiDung, vaiTro FROM NguoiDung WHERE maNguoiDung = %s", (user_id,))
            row = cur.fetchone()
            if not row:
                return None
            if row["vaiTro"] == "QuanTriVien":
                raise ValueError("Không thể thay đổi vai trò của tài khoản Quản trị viên!")
            cur.execute(
                "UPDATE NguoiDung SET vaiTro = %s WHERE maNguoiDung = %s",
                (db_role, user_id),
            )
        return self.get_user_by_id(user_id)

    def delete_user(self, user_id: int) -> Optional[str]:
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maNguoiDung, hoTen, email, vaiTro FROM NguoiDung WHERE maNguoiDung = %s", (user_id,))
            row = cur.fetchone()
            if not row:
                return None
            if row["vaiTro"] == "QuanTriVien":
                raise ValueError("Không thể xóa tài khoản Quản trị viên!")

            cur.execute("SELECT COUNT(*) AS cnt FROM DonHang WHERE maNguoiDung = %s", (user_id,))
            ord_cnt = int(cur.fetchone()["cnt"] or 0)
            cur.execute("SELECT COUNT(*) AS cnt FROM DanhGia WHERE maNguoiDung = %s", (user_id,))
            rev_cnt = int(cur.fetchone()["cnt"] or 0)
            cur.execute("SELECT COUNT(*) AS cnt FROM BaiViet WHERE maNguoiDung = %s", (user_id,))
            art_cnt = int(cur.fetchone()["cnt"] or 0)

            reasons = []
            if ord_cnt > 0:
                reasons.append(f"{ord_cnt} đơn hàng")
            if rev_cnt > 0:
                reasons.append(f"{rev_cnt} đánh giá")
            if art_cnt > 0:
                reasons.append(f"{art_cnt} bài viết")
            if reasons:
                raise ValueError(
                    f"Không thể xóa tài khoản '{row['hoTen']}' vì đang gắn với {', '.join(reasons)} trong lịch sử hệ thống. Hãy dùng chức năng Khóa tài khoản để vô hiệu hóa thay thế!"
                )

            cur.execute("DELETE FROM NguoiDung WHERE maNguoiDung = %s", (user_id,))
            return row["hoTen"]

    def update_user_profile(self, user_id: int, payload: Any) -> Optional[Dict]:
        fields = []
        params: List[Any] = []
        if payload.fullName:
            fields.append("hoTen = %s")
            params.append(payload.fullName)
        if payload.email:
            fields.append("email = %s")
            params.append(payload.email)
        if payload.phone:
            fields.append("soDienThoai = %s")
            params.append(payload.phone)
        if payload.address is not None:
            fields.append("diaChi = %s")
            params.append(payload.address)

        if fields:
            params.append(user_id)
            with db_cursor(commit=True) as cur:
                cur.execute(f"UPDATE NguoiDung SET {', '.join(fields)} WHERE maNguoiDung = %s", params)

        return self.get_user_by_id(user_id)

    # ================= BÀI VIẾT & TIN TỨC =================
    def _attach_related_products(self, articles: List[Dict]) -> List[Dict]:
        all_ids = set()
        for a in articles:
            for pid in a.get("relatedProductIds") or []:
                all_ids.add(pid)
        if not all_ids:
            return articles
        prod_map = {p["id"]: p for p in self.get_all_products()}
        for a in articles:
            rel = []
            for pid in a.get("relatedProductIds") or []:
                p = prod_map.get(pid)
                if p:
                    rel.append({
                        "id": p["id"],
                        "name": p["name"],
                        "price": p["price"],
                        "unit": p["unit"],
                        "image": p["image"],
                        "stock": p.get("stock", 0),
                    })
            a["relatedProducts"] = rel
        return articles

    def _row_to_article(self, r: Dict, idx: int = 0) -> Dict:
        aid = r["maBaiViet"]
        content = r.get("noiDung") or ""
        meta_desc = (r.get("metaDescription") or "").strip()
        summary = meta_desc or (content[:160] + ("..." if len(content) > 160 else ""))
        fallback_img = FALLBACK_ARTICLE_IMAGES[idx % len(FALLBACK_ARTICLE_IMAGES)]
        raw_rel = (r.get("relatedProductIds") or "").strip()
        rel_ids = [int(x) for x in raw_rel.split(",") if x.strip().isdigit()] if raw_rel else []
        return {
            "id": aid,
            "title": r["tieuDe"],
            "category": r.get("loaiBaiViet") or "Tin tức",
            "summary": summary,
            "content": content,
            "author": r.get("tacGiaTen") or "Quản Trị Viên",
            "thumbnail": _resolve_image(r.get("hinhAnh"), fallback_img),
            "publishedAt": _format_dt(r.get("ngayDang")),
            "views": self._article_views.get(aid, 120 + aid * 45),
            "status": r.get("trangThai") or "HienThi",
            "sourceUrl": r.get("sourceUrl"),
            "sourceName": r.get("sourceName"),
            "metaDescription": meta_desc or None,
            "relatedProductIds": rel_ids,
            "relatedProducts": [],
        }

    def get_articles(self, category: Optional[str] = None, status_filter: Optional[str] = "HienThi") -> List[Dict]:
        query = """
            SELECT b.maBaiViet, b.maNguoiDung, b.tieuDe, b.noiDung, b.hinhAnh,
                   b.loaiBaiViet, b.ngayDang,
                   b.trangThai, b.sourceUrl, b.sourceName, b.metaDescription, b.relatedProductIds,
                   u.hoTen AS tacGiaTen
            FROM BaiViet b
            LEFT JOIN NguoiDung u ON b.maNguoiDung = u.maNguoiDung
            WHERE 1=1
        """
        params: List[Any] = []
        if status_filter and status_filter != "all":
            query += " AND b.trangThai = %s"
            params.append(status_filter)
        if category:
            query += " AND b.loaiBaiViet = %s"
            params.append(category)
        query += " ORDER BY b.ngayDang DESC, b.maBaiViet DESC"
        with db_cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()
        articles = [self._row_to_article(r, idx) for idx, r in enumerate(rows)]
        return self._attach_related_products(articles)

    def get_article_by_id(self, article_id: int) -> Optional[Dict]:
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT b.maBaiViet, b.maNguoiDung, b.tieuDe, b.noiDung, b.hinhAnh,
                       b.loaiBaiViet, b.ngayDang,
                       b.trangThai, b.sourceUrl, b.sourceName, b.metaDescription, b.relatedProductIds,
                       u.hoTen AS tacGiaTen
                FROM BaiViet b
                LEFT JOIN NguoiDung u ON b.maNguoiDung = u.maNguoiDung
                WHERE b.maBaiViet = %s
                """,
                (article_id,),
            )
            row = cur.fetchone()
        if not row:
            return None
        self._article_views[article_id] = self._article_views.get(article_id, 120 + article_id * 45) + 1
        art = self._row_to_article(row, article_id)
        return self._attach_related_products([art])[0]

    def create_article(self, payload: Any, author_id: int = 1) -> Dict:
        full_content = (payload.content or "").strip()
        summary = (payload.summary or "").strip()
        if summary and summary not in full_content:
            full_content = f"{summary}\n\n{full_content}" if full_content else summary
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO BaiViet (maNguoiDung, tieuDe, noiDung, hinhAnh, loaiBaiViet, ngayDang, trangThai, metaDescription)
                VALUES (%s, %s, %s, %s, %s, NOW(), 'HienThi', %s)
                """,
                (
                    author_id,
                    payload.title.strip(),
                    full_content,
                    (payload.thumbnail or "").strip() or FALLBACK_ARTICLE_IMAGES[0],
                    (payload.category or "Tin tức").strip(),
                    summary[:500] if summary else None,
                ),
            )
            new_id = cur.lastrowid
        return self.get_article_by_id(new_id)  # type: ignore

    def update_article(self, article_id: int, payload: Any) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT maBaiViet, tieuDe, noiDung, hinhAnh, loaiBaiViet, trangThai, metaDescription FROM BaiViet WHERE maBaiViet = %s",
                (article_id,),
            )
            existing = cur.fetchone()
            if not existing:
                return None

            new_title = payload.title.strip() if payload.title and payload.title.strip() else existing["tieuDe"]
            new_cat = payload.category.strip() if payload.category and payload.category.strip() else existing["loaiBaiViet"]
            new_thumb = payload.thumbnail.strip() if payload.thumbnail is not None and payload.thumbnail.strip() else existing["hinhAnh"]
            new_status = existing.get("trangThai") or "HienThi"
            if getattr(payload, "status", None) in ("HienThi", "ChoDuyet", "TuChoi"):
                new_status = payload.status
            new_meta = (payload.summary.strip()[:500] if payload.summary is not None and payload.summary.strip() else existing.get("metaDescription"))

            if payload.content is not None:
                body = payload.content.strip()
                new_content = body or existing["noiDung"]
            else:
                new_content = existing["noiDung"]

            cur.execute(
                """
                UPDATE BaiViet
                SET tieuDe = %s, noiDung = %s, hinhAnh = %s, loaiBaiViet = %s, trangThai = %s, metaDescription = %s
                WHERE maBaiViet = %s
                """,
                (new_title, new_content, new_thumb, new_cat, new_status, new_meta, article_id),
            )
        return self.get_article_by_id(article_id)

    def update_article_status(self, article_id: int, new_status: str) -> Optional[Dict]:
        if new_status not in ("HienThi", "ChoDuyet", "TuChoi"):
            raise ValueError("Trạng thái bài viết không hợp lệ! Chỉ chấp nhận: HienThi, ChoDuyet, TuChoi.")
        with db_cursor(commit=True) as cur:
            cur.execute("UPDATE BaiViet SET trangThai = %s WHERE maBaiViet = %s", (new_status, article_id))
            if cur.rowcount == 0:
                return None
        return self.get_article_by_id(article_id)

    def delete_article(self, article_id: int) -> Optional[str]:
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT tieuDe FROM BaiViet WHERE maBaiViet = %s", (article_id,))
            row = cur.fetchone()
            if not row:
                return None
            cur.execute("DELETE FROM BaiViet WHERE maBaiViet = %s", (article_id,))
            return row["tieuDe"]

    # ================= CẨM NANG & CHI TIẾT CẨM NANG =================
    def _build_guide(self, r: Dict, steps: List[Dict]) -> Dict:
        days = r.get("thoiGianSinhTruong")
        season = r.get("muaVuTrong") or "Quanh năm"
        growing_period = f"{days} ngày ({season})" if days else season

        if steps:
            detail_lines = [
                f"Bước {s['thuTuBuoc']} - {s['tenBuoc']}: {s['noiDungBuoc']}"
                for s in steps
            ]
            guide_detail = "\n".join(detail_lines)
        else:
            guide_detail = r.get("noiDung") or "Đang cập nhật quy trình chi tiết."

        step_items = [
            {
                "id": s["maChiTietCN"],
                "stepOrder": s["thuTuBuoc"],
                "title": s["tenBuoc"],
                "content": s["noiDungBuoc"],
                "image": _resolve_image(
                    s.get("hinhAnhBuoc"),
                    DEFAULT_PLANT_PLACEHOLDER,
                ),
            }
            for s in steps
        ]

        sci_name = (r.get("tenKhoaHoc") or "").strip()
        meta_fallback = f"{r.get('xuatXu') or 'Hoa Nông Farm'} • {r.get('tenDanhMuc') or 'Giống chuẩn F1'}"
        scientific_display = f"{sci_name} • {r.get('tenDanhMuc') or 'Giống chuẩn F1'}" if sci_name else meta_fallback

        return {
            "id": r["maCamNang"],
            "productId": r["maGiongCay"],
            "title": r["tieuDe"],
            "plantName": r.get("tenGiongCay") or r["tieuDe"],
            "englishName": (r.get("tenTiengAnh") or "").strip(),
            "scientificName": scientific_display,
            "scientificNameRaw": sci_name,
            "category": str(r.get("maDanhMuc") or "1"),
            "categoryName": r.get("tenDanhMuc") or "Giống cây trồng",
            "origin": (r.get("xuatXu") or "").strip() or "Nông trại Hoa Nông",
            "growingPeriod": growing_period,
            "lifeCycle": (r.get("chuKySong") or "").strip(),
            "soilType": r.get("loaiDatPhuHop") or "Đất tơi xốp, giàu mùn hữu cơ",
            "soilPh": (r.get("doPhDat") or "").strip(),
            "climate": r.get("nhietDoPhuHop") or "20°C - 30°C",
            "sunlight": (r.get("anhSang") or "").strip(),
            "watering": r.get("nhuCauNuoc") or "Giữ ẩm đều hàng ngày, tránh ngập úng rễ",
            "characteristics": (r.get("dacDiem") or "").strip(),
            "toxicityNote": (r.get("luuYDocTinh") or "").strip(),
            "guideSummary": r.get("moTaNgan") or r.get("noiDung") or "",
            "guideDetail": guide_detail,
            "pestManagement": r.get("noiDung") or "Sử dụng chế phẩm sinh học tỏi ớt gừng và nấm đối kháng Trichoderma định kỳ.",
            "updatedBy": r.get("tacGia") or "Kỹ sư Nông học Hoa Nông",
            "updatedAt": _format_dt(r.get("ngayDang")),
            "steps": step_items,
        }

    def get_guides(self, category: Optional[str] = None, search: Optional[str] = None) -> List[Dict]:
        query = """
            SELECT c.maCamNang, c.maGiongCay, c.tieuDe, c.moTaNgan, c.hinhAnh, c.noiDung,
                   c.tacGia, c.ngayDang, c.trangThai,
                   g.tenGiongCay, g.tenTiengAnh, g.maDanhMuc, g.xuatXu, g.thoiGianSinhTruong, g.muaVuTrong,
                   g.loaiDatPhuHop, g.nhietDoPhuHop, g.tenKhoaHoc, g.nhuCauNuoc,
                   g.chuKySong, g.anhSang, g.doPhDat, g.dacDiem, g.luuYDocTinh,
                   d.tenDanhMuc
            FROM CamNang c
            JOIN GiongCay g ON c.maGiongCay = g.maGiongCay
            LEFT JOIN DanhMucGiongCay d ON g.maDanhMuc = d.maDanhMuc
            WHERE c.trangThai = 'HienThi'
        """
        params: List[Any] = []
        if category and category != "all":
            if str(category).isdigit():
                query += " AND g.maDanhMuc = %s"
                params.append(int(category))
            else:
                query += " AND LOWER(d.tenDanhMuc) LIKE %s"
                params.append(f"%{category.lower()}%")
        if search:
            s = f"%{search.strip()}%"
            query += " AND (g.tenGiongCay LIKE %s OR c.tieuDe LIKE %s OR c.moTaNgan LIKE %s)"
            params.extend([s, s, s])
        query += " ORDER BY c.maCamNang ASC"

        with db_cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()
            cur.execute("SELECT * FROM ChiTietCamNang ORDER BY maCamNang ASC, thuTuBuoc ASC")
            all_steps = cur.fetchall()

        steps_by_guide: Dict[int, List[Dict]] = {}
        for st in all_steps:
            steps_by_guide.setdefault(st["maCamNang"], []).append(st)

        return [self._build_guide(r, steps_by_guide.get(r["maCamNang"], [])) for r in rows]

    def get_guide_by_id(self, guide_id: int) -> Optional[Dict]:
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT c.maCamNang, c.maGiongCay, c.tieuDe, c.moTaNgan, c.hinhAnh, c.noiDung,
                       c.tacGia, c.ngayDang, c.trangThai,
                       g.tenGiongCay, g.tenTiengAnh, g.maDanhMuc, g.xuatXu, g.thoiGianSinhTruong, g.muaVuTrong,
                       g.loaiDatPhuHop, g.nhietDoPhuHop, g.tenKhoaHoc, g.nhuCauNuoc,
                       g.chuKySong, g.anhSang, g.doPhDat, g.dacDiem, g.luuYDocTinh,
                       d.tenDanhMuc
                FROM CamNang c
                JOIN GiongCay g ON c.maGiongCay = g.maGiongCay
                LEFT JOIN DanhMucGiongCay d ON g.maDanhMuc = d.maDanhMuc
                WHERE c.maCamNang = %s
                """,
                (guide_id,),
            )
            row = cur.fetchone()
            if not row:
                return None
            cur.execute(
                "SELECT * FROM ChiTietCamNang WHERE maCamNang = %s ORDER BY thuTuBuoc ASC",
                (guide_id,),
            )
            steps = cur.fetchall()
        return self._build_guide(row, steps)

    def get_guide_by_product_id(self, product_id: int) -> Optional[Dict]:
        with db_cursor() as cur:
            cur.execute("SELECT maCamNang FROM CamNang WHERE maGiongCay = %s LIMIT 1", (product_id,))
            row = cur.fetchone()
        return self.get_guide_by_id(row["maCamNang"]) if row else None

    def create_guide(self, payload: Any, staff_name: str = "Kỹ sư Trần Thị Bích") -> Dict:
        with db_cursor(commit=True) as cur:
            prod_id = payload.productId
            if not prod_id:
                cat_id = int(payload.category) if str(payload.category).isdigit() else 1
                cur.execute(
                    """
                    INSERT INTO GiongCay
                        (maDanhMuc, tenGiongCay, xuatXu, dacDiem, thoiGianSinhTruong,
                         muaVuTrong, loaiDatPhuHop, nhietDoPhuHop, moTa)
                    VALUES (%s, %s, 'Nông trại Hoa Nông', %s, 45, 'Quanh năm', %s, %s, %s)
                    """,
                    (cat_id, payload.plantName, payload.guideSummary, payload.soilType, payload.climate, payload.guideSummary),
                )
                prod_id = cur.lastrowid

                cur.execute(
                    """
                    INSERT INTO GiongTrong
                        (maGiongCay, khuVucTrong, ngayGieo, ngayThuHoach, thoiGianTieuThu,
                         soLuongGieo, soLuongThuHoach, hinhAnh, donGia, trangThai)
                    VALUES (%s, 'Nhà màng Hoa Nông', CURDATE(), CURDATE(), DATE_ADD(CURDATE(), INTERVAL 1 MONTH),
                            50, 50, NULL, 45000, 'DangBan')
                    """,
                    (prod_id,),
                )

            cur.execute(
                """
                INSERT INTO CamNang (maGiongCay, tieuDe, moTaNgan, noiDung, tacGia, ngayDang, trangThai)
                VALUES (%s, %s, %s, %s, %s, NOW(), 'HienThi')
                """,
                (
                    prod_id,
                    f"Cẩm nang trồng {payload.plantName}",
                    payload.guideSummary,
                    payload.pestManagement or payload.guideSummary,
                    staff_name,
                ),
            )
            new_guide_id = cur.lastrowid

            self._save_guide_steps_from_text(cur, new_guide_id, payload.guideDetail)
        return self.get_guide_by_id(new_guide_id)  # type: ignore

    def update_guide_plant_info(
        self,
        guide_id: int,
        plant_name: Optional[str] = None,
        soil_type: Optional[str] = None,
        climate: Optional[str] = None,
        staff_name: str = "Kỹ sư Trần Thị Bích",
    ) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maGiongCay FROM CamNang WHERE maCamNang = %s", (guide_id,))
            row = cur.fetchone()
            if not row:
                return None
            ma_giong = row["maGiongCay"]
            fields = []
            params: List[Any] = []
            if plant_name:
                fields.append("tenGiongCay = %s")
                params.append(plant_name)
            if soil_type:
                fields.append("loaiDatPhuHop = %s")
                params.append(soil_type)
            if climate:
                fields.append("nhietDoPhuHop = %s")
                params.append(climate)
            if fields:
                params.append(ma_giong)
                cur.execute(f"UPDATE GiongCay SET {', '.join(fields)} WHERE maGiongCay = %s", params)
            cur.execute("UPDATE CamNang SET tacGia = %s, ngayDang = NOW() WHERE maCamNang = %s", (staff_name, guide_id))
        return self.get_guide_by_id(guide_id)

    def update_guide_handbook(self, guide_id: int, guide_summary: str, staff_name: str) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            cur.execute(
                "UPDATE CamNang SET moTaNgan = %s, tacGia = %s, ngayDang = NOW() WHERE maCamNang = %s",
                (guide_summary, staff_name, guide_id),
            )
            if cur.rowcount == 0:
                return None
        return self.get_guide_by_id(guide_id)

    def update_guide_detail(
        self,
        guide_id: int,
        guide_detail: str,
        pest_management: Optional[str],
        staff_name: str,
        guide_summary: Optional[str] = None,
        title: Optional[str] = None,
    ) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maCamNang FROM CamNang WHERE maCamNang = %s", (guide_id,))
            if not cur.fetchone():
                return None

            fields = ["tacGia = %s", "ngayDang = NOW()"]
            params: List[Any] = [staff_name]
            if title is not None and title.strip():
                fields.append("tieuDe = %s")
                params.append(title.strip()[:255])
            if guide_summary is not None:
                fields.append("moTaNgan = %s")
                params.append(guide_summary.strip()[:500])
            if pest_management is not None:
                fields.append("noiDung = %s")
                params.append(pest_management.strip())
            params.append(guide_id)
            cur.execute(f"UPDATE CamNang SET {', '.join(fields)} WHERE maCamNang = %s", params)

            # Cập nhật lại các bước trong ChiTietCamNang (hỗ trợ nội dung chi tiết nhiều dòng - TEXT)
            self._save_guide_steps_from_text(cur, guide_id, guide_detail)
        return self.get_guide_by_id(guide_id)

    # ================= CRUD CÂY GIỐNG (GiongCay) =================
    def _row_to_variety(self, r: Dict) -> Dict:
        batch_img = (r.get("batchHinhAnh") or "").strip()
        variety_img = (r.get("hinhAnh") or "").strip()
        resolved_img = _resolve_image(batch_img or variety_img, DEFAULT_PLANT_PLACEHOLDER)
        return {
            "id": r["maGiongCay"],
            "categoryId": r["maDanhMuc"],
            "categoryName": r.get("tenDanhMuc") or "Danh mục giống cây",
            "name": r["tenGiongCay"],
            "englishName": r.get("tenTiengAnh") or "",
            "scientificName": r.get("tenKhoaHoc") or "",
            "plantApiSource": r.get("plantApiSource") or "",
            "plantApiId": r.get("plantApiId") or "",
            "plantSyncStatus": r.get("plantSyncStatus") or "ChuaDongBo",
            "lifeCycle": r.get("chuKySong") or "",
            "sunlight": r.get("anhSang") or "",
            "watering": r.get("nhuCauNuoc") or "",
            "soilPh": r.get("doPhDat") or "",
            "toxicityNote": r.get("luuYDocTinh") or "",
            "origin": r.get("xuatXu") or "",
            "characteristics": r.get("dacDiem") or "",
            "growingDays": r.get("thoiGianSinhTruong"),
            "season": r.get("muaVuTrong") or "",
            "soilType": r.get("loaiDatPhuHop") or "",
            "temperature": r.get("nhietDoPhuHop") or "",
            "description": r.get("moTa") or "",
            "image": resolved_img,
            "varietyImage": variety_img,
            "guideId": r.get("maCamNang"),
            "batchCount": int(r.get("batchCnt") or 0),
        }

    def get_varieties(self, category: Optional[str] = None, search: Optional[str] = None) -> List[Dict]:
        self.ensure_variety_image_schema()
        query = """
            SELECT g.maGiongCay, g.maDanhMuc, g.tenGiongCay, g.xuatXu, g.dacDiem,
                   g.thoiGianSinhTruong, g.muaVuTrong, g.loaiDatPhuHop, g.nhietDoPhuHop, g.moTa, g.hinhAnh,
                   g.tenTiengAnh, g.tenKhoaHoc, g.plantApiSource, g.plantApiId, g.plantSyncStatus,
                   g.chuKySong, g.anhSang, g.nhuCauNuoc, g.doPhDat, g.luuYDocTinh,
                   d.tenDanhMuc,
                   (SELECT c.maCamNang FROM CamNang c WHERE c.maGiongCay = g.maGiongCay LIMIT 1) AS maCamNang,
                   (SELECT COUNT(*) FROM GiongTrong gt WHERE gt.maGiongCay = g.maGiongCay) AS batchCnt,
                   (SELECT NULLIF(TRIM(gt.hinhAnh), '') FROM GiongTrong gt
                    WHERE gt.maGiongCay = g.maGiongCay AND gt.hinhAnh IS NOT NULL AND TRIM(gt.hinhAnh) <> ''
                    ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                              AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                             gt.maGiongTrong DESC
                    LIMIT 1) AS batchHinhAnh
            FROM GiongCay g
            LEFT JOIN DanhMucGiongCay d ON g.maDanhMuc = d.maDanhMuc
            WHERE 1=1
        """
        params: List[Any] = []
        if category and category != "all":
            if str(category).isdigit():
                query += " AND g.maDanhMuc = %s"
                params.append(int(category))
            else:
                query += " AND LOWER(d.tenDanhMuc) LIKE %s"
                params.append(f"%{category.lower()}%")
        if search:
            s = f"%{search.strip()}%"
            query += " AND (g.tenGiongCay LIKE %s OR g.tenTiengAnh LIKE %s OR g.tenKhoaHoc LIKE %s OR g.xuatXu LIKE %s OR g.dacDiem LIKE %s OR g.moTa LIKE %s OR d.tenDanhMuc LIKE %s)"
            params.extend([s, s, s, s, s, s, s])
        query += " ORDER BY g.maGiongCay DESC"
        with db_cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()
        return [self._row_to_variety(r) for r in rows]

    def get_variety_by_id(self, variety_id: int) -> Optional[Dict]:
        self.ensure_variety_image_schema()
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT g.maGiongCay, g.maDanhMuc, g.tenGiongCay, g.xuatXu, g.dacDiem,
                       g.thoiGianSinhTruong, g.muaVuTrong, g.loaiDatPhuHop, g.nhietDoPhuHop, g.moTa, g.hinhAnh,
                       g.tenTiengAnh, g.tenKhoaHoc, g.plantApiSource, g.plantApiId, g.plantSyncStatus,
                       g.chuKySong, g.anhSang, g.nhuCauNuoc, g.doPhDat, g.luuYDocTinh,
                       d.tenDanhMuc,
                       (SELECT c.maCamNang FROM CamNang c WHERE c.maGiongCay = g.maGiongCay LIMIT 1) AS maCamNang,
                       (SELECT COUNT(*) FROM GiongTrong gt WHERE gt.maGiongCay = g.maGiongCay) AS batchCnt,
                       (SELECT NULLIF(TRIM(gt.hinhAnh), '') FROM GiongTrong gt
                        WHERE gt.maGiongCay = g.maGiongCay AND gt.hinhAnh IS NOT NULL AND TRIM(gt.hinhAnh) <> ''
                        ORDER BY (gt.trangThai IN ('DangBan', 'DaThuHoach')
                                  AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())) DESC,
                                 gt.maGiongTrong DESC
                        LIMIT 1) AS batchHinhAnh
                FROM GiongCay g
                LEFT JOIN DanhMucGiongCay d ON g.maDanhMuc = d.maDanhMuc
                WHERE g.maGiongCay = %s
                """,
                (variety_id,),
            )
            row = cur.fetchone()
        return self._row_to_variety(row) if row else None

    def _ensure_guide_step_text_column(self, cur: Any) -> None:
        """Tự động nâng cấp ChiTietCamNang.noiDungBuoc từ VARCHAR(200) sang TEXT (chỉ chạy 1 lần)."""
        if getattr(self, "_guide_step_text_ready", False):
            return
        cur.execute(
            """
            SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ChiTietCamNang' AND COLUMN_NAME = 'noiDungBuoc'
            """
        )
        col = cur.fetchone()
        if col and str(col.get("DATA_TYPE") or "").lower() == "varchar":
            cur.execute("ALTER TABLE ChiTietCamNang MODIFY COLUMN noiDungBuoc TEXT NOT NULL")
        self._guide_step_text_ready = True

    def _save_guide_steps_from_text(self, cur: Any, guide_id: int, detail_text: str) -> None:
        """
        Phân tách nội dung hướng dẫn nhiều bước (hỗ trợ nhiều gạch đầu dòng chi tiết trong từng bước)
        và lưu trọn vẹn vào ChiTietCamNang.noiDungBuoc (TEXT).
        """
        self._ensure_guide_step_text_column(cur)
        cur.execute("DELETE FROM ChiTietCamNang WHERE maCamNang = %s", (guide_id,))
        raw_lines = [ln.rstrip() for ln in (detail_text or "").splitlines()]
        steps: List[Dict[str, str]] = []

        for raw_ln in raw_lines:
            ln = raw_ln.strip()
            if not ln:
                continue

            is_bullet = ln.startswith(("-", "•", "+", "*"))
            is_header_line = False
            parsed_title = ""
            parsed_body = ""

            if not is_bullet and ":" in ln:
                colon_idx = ln.index(":")
                cand_title = ln[:colon_idx].strip()
                cand_body = ln[colon_idx + 1:].strip()
                # Chỉ xem là tiêu đề bước mới nếu ngắn gọn, không phải gạch đầu dòng con (VD: "Lần 1: ...")
                is_sub_item = bool(re.match(r"^(?:Lần\s*\d+|Đợt\s*\d+|Lưu ý|Ghi chú|Cách\s+bón|Lượng\s+bón|Bón\s+lót|Bón\s+thúc|Phân\s+|Đạm\s+|Lân\s+|Kali\s+|Sâu\s+hại|Bệnh\s+hại)\b", cand_title, flags=re.I))
                if 2 <= len(cand_title) <= 95 and not is_sub_item:
                    is_header_line = True
                    parsed_title = re.sub(r"^(?:Bước\s*\d+\s*[-–:\.]?\s*)", "", cand_title, flags=re.I).strip() or cand_title
                    parsed_body = cand_body

            if is_header_line:
                steps.append({"title": parsed_title[:200], "body": parsed_body})
            elif steps:
                prev_body = steps[-1]["body"]
                steps[-1]["body"] = f"{prev_body}\n{ln}" if prev_body else ln
            else:
                steps.append({"title": f"Bước {len(steps) + 1}", "body": ln})

        step_order = 1
        for st in steps:
            st_title = (st["title"] or f"Bước {step_order}")[:200]
            st_body = (st["body"] or st_title).strip()
            cur.execute(
                "INSERT INTO ChiTietCamNang (maCamNang, thuTuBuoc, tenBuoc, noiDungBuoc) VALUES (%s, %s, %s, %s)",
                (guide_id, step_order, st_title, st_body),
            )
            step_order += 1

    def create_variety(self, payload: Any, staff_name: str = "Kỹ sư Trần Thị Bích") -> Dict:
        self.ensure_variety_image_schema()
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maDanhMuc FROM DanhMucGiongCay WHERE maDanhMuc = %s", (payload.categoryId,))
            if not cur.fetchone():
                raise ValueError("Danh mục cây giống được chọn không tồn tại")

            has_prefilled_specs = any(
                (getattr(payload, f, None) or "").strip()
                for f in ("lifeCycle", "sunlight", "watering", "soilPh", "toxicityNote", "plantApiId")
            )
            sync_status = (getattr(payload, "plantSyncStatus", None) or "").strip() or (
                "DaDongBo" if has_prefilled_specs else "ChuaDongBo"
            )

            cur.execute(
                """
                INSERT INTO GiongCay
                    (maDanhMuc, tenGiongCay, tenTiengAnh, tenKhoaHoc, xuatXu, dacDiem, thoiGianSinhTruong,
                     muaVuTrong, loaiDatPhuHop, nhietDoPhuHop, moTa, hinhAnh,
                     chuKySong, anhSang, nhuCauNuoc, doPhDat, luuYDocTinh,
                     plantApiSource, plantApiId, plantSyncStatus)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    payload.categoryId,
                    payload.name.strip(),
                    (getattr(payload, "englishName", None) or "").strip() or None,
                    (getattr(payload, "scientificName", None) or "").strip() or None,
                    (payload.origin or "Nông trại Hoa Nông").strip(),
                    (payload.characteristics or "").strip() or None,
                    payload.growingDays,
                    (payload.season or "Quanh năm").strip(),
                    (payload.soilType or "Đất tơi xốp, giàu mùn").strip(),
                    (payload.temperature or "20°C - 30°C").strip(),
                    (payload.description or "").strip() or None,
                    (getattr(payload, "image", None) or "").strip()[:500] or None,
                    (getattr(payload, "lifeCycle", None) or "").strip()[:120] or None,
                    (getattr(payload, "sunlight", None) or "").strip()[:255] or None,
                    (getattr(payload, "watering", None) or "").strip()[:255] or None,
                    (getattr(payload, "soilPh", None) or "").strip()[:100] or None,
                    (getattr(payload, "toxicityNote", None) or "").strip() or None,
                    (getattr(payload, "plantApiSource", None) or "").strip()[:30] or None,
                    (getattr(payload, "plantApiId", None) or "").strip()[:64] or None,
                    sync_status,
                ),
            )
            new_id = cur.lastrowid

            # Lưu cẩm nang (ưu tiên bản nháp đã AI điền & nhân viên duyệt trực tiếp trên form)
            g_title = (getattr(payload, "guideTitle", None) or "").strip()[:255] or f"Cẩm nang trồng {payload.name.strip()}"
            g_summary = (
                (getattr(payload, "guideSummary", None) or "").strip()
                or (payload.description or payload.characteristics or f"Quy trình gieo trồng và chăm sóc {payload.name.strip()}.").strip()
            )[:500]
            g_pest = (
                (getattr(payload, "guidePestManagement", None) or "").strip()
                or "Tưới ẩm đều, bón phân hữu cơ định kỳ và phòng trừ sâu bệnh bằng chế phẩm sinh học."
            )
            cur.execute(
                """
                INSERT INTO CamNang (maGiongCay, tieuDe, moTaNgan, noiDung, tacGia, ngayDang, trangThai)
                VALUES (%s, %s, %s, %s, %s, NOW(), 'HienThi')
                """,
                (new_id, g_title, g_summary, g_pest, staff_name),
            )
            new_guide_id = cur.lastrowid
            g_detail = (getattr(payload, "guideDetail", None) or "").strip()
            if g_detail:
                self._save_guide_steps_from_text(cur, new_guide_id, g_detail)
            else:
                cur.execute(
                    """
                    INSERT INTO ChiTietCamNang (maCamNang, thuTuBuoc, tenBuoc, noiDungBuoc)
                    VALUES (%s, 1, 'Chuẩn bị giá thể và xuống giống', %s)
                    """,
                    (new_guide_id, f"Chuẩn bị đất tơi xốp ({(payload.soilType or 'giàu mùn')[:80]}), gieo giống và giữ ẩm đều."[:200]),
                )
        return self.get_variety_by_id(new_id)  # type: ignore

    def update_variety(self, variety_id: int, payload: Any, staff_name: str = "Kỹ sư Trần Thị Bích") -> Optional[Dict]:
        self.ensure_variety_image_schema()
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT * FROM GiongCay WHERE maGiongCay = %s", (variety_id,))
            existing = cur.fetchone()
            if not existing:
                return None

            if payload.categoryId is not None:
                cur.execute("SELECT maDanhMuc FROM DanhMucGiongCay WHERE maDanhMuc = %s", (payload.categoryId,))
                if not cur.fetchone():
                    raise ValueError("Danh mục cây giống không tồn tại")

            def _pick(attr: str, col: str, max_len: Optional[int] = None) -> Optional[str]:
                val = getattr(payload, attr, None)
                if val is None:
                    return existing.get(col)
                s = str(val).strip()
                if max_len:
                    s = s[:max_len]
                return s or None

            new_life = _pick("lifeCycle", "chuKySong", 120)
            new_sun = _pick("sunlight", "anhSang", 255)
            new_water = _pick("watering", "nhuCauNuoc", 255)
            new_ph = _pick("soilPh", "doPhDat", 100)
            new_tox = _pick("toxicityNote", "luuYDocTinh")
            new_src = _pick("plantApiSource", "plantApiSource", 30)
            new_api_id = _pick("plantApiId", "plantApiId", 64)
            new_sync_status = getattr(payload, "plantSyncStatus", None)
            if not new_sync_status:
                if any([new_life, new_sun, new_water, new_ph, new_api_id]):
                    new_sync_status = "DaDongBo"
                else:
                    new_sync_status = existing.get("plantSyncStatus") or "ChuaDongBo"

            cur.execute(
                """
                UPDATE GiongCay
                SET maDanhMuc = %s,
                    tenGiongCay = %s,
                    tenTiengAnh = %s,
                    tenKhoaHoc = %s,
                    xuatXu = %s,
                    dacDiem = %s,
                    thoiGianSinhTruong = %s,
                    muaVuTrong = %s,
                    loaiDatPhuHop = %s,
                    nhietDoPhuHop = %s,
                    moTa = %s,
                    hinhAnh = %s,
                    chuKySong = %s,
                    anhSang = %s,
                    nhuCauNuoc = %s,
                    doPhDat = %s,
                    luuYDocTinh = %s,
                    plantApiSource = %s,
                    plantApiId = %s,
                    plantSyncStatus = %s
                WHERE maGiongCay = %s
                """,
                (
                    payload.categoryId if payload.categoryId is not None else existing["maDanhMuc"],
                    payload.name.strip() if payload.name is not None else existing["tenGiongCay"],
                    _pick("englishName", "tenTiengAnh", 200),
                    _pick("scientificName", "tenKhoaHoc", 200),
                    payload.origin.strip() if payload.origin is not None else existing["xuatXu"],
                    payload.characteristics.strip() if payload.characteristics is not None else existing["dacDiem"],
                    payload.growingDays if payload.growingDays is not None else existing["thoiGianSinhTruong"],
                    payload.season.strip() if payload.season is not None else existing["muaVuTrong"],
                    payload.soilType.strip() if payload.soilType is not None else existing["loaiDatPhuHop"],
                    payload.temperature.strip() if payload.temperature is not None else existing["nhietDoPhuHop"],
                    payload.description.strip() if payload.description is not None else existing["moTa"],
                    _pick("image", "hinhAnh", 500),
                    new_life,
                    new_sun,
                    new_water,
                    new_ph,
                    new_tox,
                    new_src,
                    new_api_id,
                    new_sync_status,
                    variety_id,
                ),
            )

            # Nếu form gửi kèm cẩm nang đã chỉnh sửa / AI điền trước -> cập nhật đồng thời CamNang & ChiTietCamNang
            g_title = (getattr(payload, "guideTitle", None) or "").strip()
            g_summary = (getattr(payload, "guideSummary", None) or "").strip()
            g_detail = (getattr(payload, "guideDetail", None) or "").strip()
            g_pest = (getattr(payload, "guidePestManagement", None) or "").strip()
            if any([g_title, g_summary, g_detail, g_pest]):
                cur.execute("SELECT maCamNang, tieuDe, moTaNgan, noiDung FROM CamNang WHERE maGiongCay = %s LIMIT 1", (variety_id,))
                cn = cur.fetchone()
                if cn:
                    cn_id = int(cn["maCamNang"])
                    cur.execute(
                        """
                        UPDATE CamNang
                        SET tieuDe = %s, moTaNgan = %s, noiDung = %s, tacGia = %s, ngayDang = NOW(), trangThai = 'HienThi'
                        WHERE maCamNang = %s
                        """,
                        (
                            (g_title or cn["tieuDe"])[:255],
                            (g_summary or cn["moTaNgan"] or "")[:500],
                            g_pest or cn["noiDung"] or "",
                            staff_name,
                            cn_id,
                        ),
                    )
                else:
                    cur.execute(
                        """
                        INSERT INTO CamNang (maGiongCay, tieuDe, moTaNgan, noiDung, tacGia, ngayDang, trangThai)
                        VALUES (%s, %s, %s, %s, %s, NOW(), 'HienThi')
                        """,
                        (
                            variety_id,
                            (g_title or f"Cẩm nang trồng {payload.name or existing['tenGiongCay']}")[:255],
                            g_summary[:500],
                            g_pest or "Tưới ẩm đều, bón phân hữu cơ định kỳ và phòng trừ sâu bệnh sinh học.",
                            staff_name,
                        ),
                    )
                    cn_id = cur.lastrowid
                if g_detail:
                    self._save_guide_steps_from_text(cur, cn_id, g_detail)
        return self.get_variety_by_id(variety_id)

    def delete_variety(self, variety_id: int) -> bool:
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maGiongCay FROM GiongCay WHERE maGiongCay = %s", (variety_id,))
            if not cur.fetchone():
                return False
            cur.execute("SELECT COUNT(*) AS cnt FROM GiongTrong WHERE maGiongCay = %s", (variety_id,))
            if int(cur.fetchone()["cnt"]) > 0:
                raise ValueError(
                    "Không thể xóa cây giống này vì đang có dữ liệu cây trồng (GiongTrong) liên kết! Hãy xóa hoặc xử lý cây trồng liên quan trước."
                )
            try:
                cur.execute("DELETE FROM CamNang WHERE maGiongCay = %s", (variety_id,))
                cur.execute("DELETE FROM GiongCay WHERE maGiongCay = %s", (variety_id,))
                return cur.rowcount > 0
            except pymysql.err.IntegrityError:
                raise ValueError("Không thể xóa cây giống này vì đang được dữ liệu khác tham chiếu!")

    # ================= ĐỢT GIỐNG TRỒNG / THU HOẠCH (GiongTrong) =================
    def _row_to_batch(self, r: Dict) -> Dict:
        sown_qty = int(r["soLuongGieo"] or 0)
        harvest_qty = int(r["soLuongThuHoach"] or 0)
        rate = round((harvest_qty / sown_qty) * 100, 1) if sown_qty > 0 else 0.0
        sown_raw = _format_date_raw(r.get("ngayGieo")) or ""
        harvest_raw = _format_date_raw(r.get("ngayThuHoach"))
        consume_raw = _format_date_raw(r.get("thoiGianTieuThu"))
        sown_vn = _format_date_vn(r.get("ngayGieo")) or sown_raw
        harvest_vn = _format_date_vn(r.get("ngayThuHoach"))
        consume_vn = _format_date_vn(r.get("thoiGianTieuThu"))
        pid = r["maGiongCay"]
        fallback_img = DEFAULT_PLANT_PLACEHOLDER
        return {
            "id": r["maGiongTrong"],
            "batchCode": f"GT-{r['maGiongTrong']:02d}",
            "productId": pid,
            "plantName": r["tenGiongCay"],
            "currentStock": int(r.get("tonKhoHienTai") or 0),
            "area": r["khuVucTrong"],
            "sownDate": sown_vn,
            "sownDateRaw": sown_raw,
            "harvestDate": harvest_vn,
            "harvestDateRaw": harvest_raw,
            "consumeDate": consume_vn,
            "consumeDateRaw": consume_raw,
            "isExpired": _is_date_expired(consume_raw),
            "sownQty": sown_qty,
            "harvestQty": harvest_qty,
            "survivalRate": rate,
            "price": int(float(r.get("donGia") or 0)),
            "image": _resolve_image(r.get("hinhAnh"), fallback_img),
            "imageRaw": r.get("hinhAnh") or "",
            "note": "",
            "status": _normalize_batch_status(r["trangThai"]),
        }

    def get_batches(self, product_id: Optional[int] = None, status_filter: Optional[str] = None) -> List[Dict]:
        query = """
            SELECT gt.maGiongTrong, gt.maGiongCay, gt.khuVucTrong, gt.ngayGieo, gt.ngayThuHoach,
                   gt.thoiGianTieuThu, gt.soLuongGieo, gt.soLuongThuHoach,
                   gt.hinhAnh, gt.donGia, gt.trangThai,
                   g.tenGiongCay,
                   (SELECT COALESCE(SUM(gt2.soLuongThuHoach), 0)
                    FROM GiongTrong gt2
                    WHERE gt2.maGiongCay = gt.maGiongCay
                      AND gt2.trangThai IN ('DangBan', 'DaThuHoach')
                      AND gt2.soLuongThuHoach > 0
                      AND (gt2.thoiGianTieuThu IS NULL OR gt2.thoiGianTieuThu >= CURDATE())
                   ) AS tonKhoHienTai
            FROM GiongTrong gt
            JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
            WHERE 1=1
        """
        params: List[Any] = []
        if product_id:
            query += " AND gt.maGiongCay = %s"
            params.append(product_id)
        if status_filter and status_filter != "all":
            query += " AND gt.trangThai = %s"
            params.append(status_filter)
        query += " ORDER BY gt.maGiongTrong DESC"
        with db_cursor(commit=True) as cur:
            self._sync_expired_batches(cur)
            cur.execute(query, params)
            rows = cur.fetchall()
        return [self._row_to_batch(r) for r in rows]

    def get_batch_by_id(self, batch_id: int) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            self._sync_expired_batches(cur)
            cur.execute(
                """
                SELECT gt.maGiongTrong, gt.maGiongCay, gt.khuVucTrong, gt.ngayGieo, gt.ngayThuHoach,
                       gt.thoiGianTieuThu, gt.soLuongGieo, gt.soLuongThuHoach,
                       gt.hinhAnh, gt.donGia, gt.trangThai,
                       g.tenGiongCay,
                       (SELECT COALESCE(SUM(gt2.soLuongThuHoach), 0)
                        FROM GiongTrong gt2
                        WHERE gt2.maGiongCay = gt.maGiongCay
                          AND gt2.trangThai IN ('DangBan', 'DaThuHoach')
                          AND gt2.soLuongThuHoach > 0
                          AND (gt2.thoiGianTieuThu IS NULL OR gt2.thoiGianTieuThu >= CURDATE())
                       ) AS tonKhoHienTai
                FROM GiongTrong gt
                JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
                WHERE gt.maGiongTrong = %s
                """,
                (batch_id,),
            )
            row = cur.fetchone()
        return self._row_to_batch(row) if row else None

    def create_batch(self, payload: Any) -> Dict:
        status_val = _normalize_batch_status(payload.status) if payload.status in ALLOWED_BATCH_STATUSES else "DangGieo"
        harvest_date = (payload.harvestDate or "").strip() or None
        if status_val in ("DaThuHoach", "DangBan") and not harvest_date:
            harvest_date = datetime.now().strftime("%Y-%m-%d")
        if harvest_date and payload.sownDate and harvest_date < payload.sownDate:
            raise ValueError("Ngày thu hoạch không được nhỏ hơn ngày gieo")

        # Thời gian tiêu thụ cố định = đúng 1 tháng sau ngày thu hoạch (quá 1 tháng giống cây sẽ hỏng)
        consume_date = _add_one_month(harvest_date) if harvest_date else None
        if consume_date and _is_date_expired(consume_date) and status_val in SELLABLE_BATCH_STATUSES:
            status_val = "HetHan"

        harvest_qty = max(0, int(payload.harvestQty or 0))
        if status_val == "DangBan" and harvest_qty <= 0:
            status_val = "HetHang"
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maGiongCay FROM GiongCay WHERE maGiongCay = %s", (payload.productId,))
            if not cur.fetchone():
                raise ValueError("Giống cây trồng được chọn không tồn tại")

            # Nếu không truyền đơn giá, tự lấy đơn giá gần nhất của giống đó
            price_val = payload.price
            if price_val is None:
                cur.execute(
                    "SELECT donGia FROM GiongTrong WHERE maGiongCay = %s ORDER BY maGiongTrong DESC LIMIT 1",
                    (payload.productId,),
                )
                prev_lot = cur.fetchone()
                price_val = int(float(prev_lot["donGia"])) if prev_lot else 30000

            image_val = (payload.image or "").strip() or None
            if not image_val:
                cur.execute(
                    "SELECT hinhAnh FROM GiongTrong WHERE maGiongCay = %s AND hinhAnh IS NOT NULL AND hinhAnh <> '' ORDER BY maGiongTrong DESC LIMIT 1",
                    (payload.productId,),
                )
                prev_img = cur.fetchone()
                image_val = prev_img["hinhAnh"] if prev_img else None

            cur.execute(
                """
                INSERT INTO GiongTrong
                    (maGiongCay, khuVucTrong, ngayGieo, ngayThuHoach, thoiGianTieuThu,
                     soLuongGieo, soLuongThuHoach, hinhAnh, donGia, trangThai)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    payload.productId,
                    payload.area.strip(),
                    payload.sownDate,
                    harvest_date,
                    consume_date,
                    payload.sownQty,
                    harvest_qty,
                    image_val,
                    max(0, int(price_val)),
                    status_val,
                ),
            )
            new_id = cur.lastrowid

        return self.get_batch_by_id(new_id)  # type: ignore

    def update_batch(self, batch_id: int, payload: Any) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT * FROM GiongTrong WHERE maGiongTrong = %s", (batch_id,))
            existing = cur.fetchone()
            if not existing:
                return None

            new_product_id = payload.productId if payload.productId is not None else existing["maGiongCay"]
            new_area = payload.area.strip() if payload.area is not None else existing["khuVucTrong"]
            old_sown_str = _format_date_raw(existing["ngayGieo"]) or ""
            new_sown_date = payload.sownDate if payload.sownDate else old_sown_str

            new_status = _normalize_batch_status(payload.status) if payload.status in ALLOWED_BATCH_STATUSES else _normalize_batch_status(existing["trangThai"])
            old_harvest_str = _format_date_raw(existing["ngayThuHoach"])
            if payload.harvestDate is not None:
                new_harvest_date = payload.harvestDate.strip() or None
            else:
                new_harvest_date = old_harvest_str

            old_consume_str = _format_date_raw(existing["thoiGianTieuThu"])
            if payload.consumeDate is not None:
                new_consume_date = payload.consumeDate.strip() or None
            else:
                new_consume_date = old_consume_str

            if new_status in ("DaThuHoach", "DangBan") and not new_harvest_date:
                new_harvest_date = datetime.now().strftime("%Y-%m-%d")

            if new_harvest_date and new_sown_date and new_harvest_date < new_sown_date:
                raise ValueError("Ngày thu hoạch không được nhỏ hơn ngày gieo")

            # Hạn tiêu thụ luôn là đúng 1 tháng sau ngày thu hoạch
            new_consume_date = _add_one_month(new_harvest_date) if new_harvest_date else None
            if new_consume_date and _is_date_expired(new_consume_date) and new_status in SELLABLE_BATCH_STATUSES:
                new_status = "HetHan"

            new_sown_qty = payload.sownQty if payload.sownQty is not None else int(existing["soLuongGieo"])
            old_harvest_qty = int(existing["soLuongThuHoach"] or 0)
            new_harvest_qty = payload.harvestQty if payload.harvestQty is not None else old_harvest_qty
            new_price = max(0, int(payload.price)) if payload.price is not None else int(float(existing["donGia"] or 0))
            if payload.image is not None:
                new_image = payload.image.strip() or existing["hinhAnh"]
            else:
                new_image = existing["hinhAnh"]

            # Nếu số lượng thu hoạch = 0 khi đang DangBan -> tự chuyển sang HetHang
            if new_status == "DangBan" and new_harvest_qty <= 0:
                new_status = "HetHang"

            old_sellable = old_harvest_qty if (existing["trangThai"] in SELLABLE_BATCH_STATUSES and not _is_date_expired(old_consume_str)) else 0
            new_sellable = new_harvest_qty if (new_status in SELLABLE_BATCH_STATUSES and not _is_date_expired(new_consume_date)) else 0
            stock_delta = new_sellable - old_sellable if new_product_id == existing["maGiongCay"] else new_sellable

            cur.execute(
                """
                UPDATE GiongTrong
                SET maGiongCay = %s, khuVucTrong = %s, ngayGieo = %s, ngayThuHoach = %s,
                    thoiGianTieuThu = %s, soLuongGieo = %s, soLuongThuHoach = %s,
                    hinhAnh = %s, donGia = %s, trangThai = %s
                WHERE maGiongTrong = %s
                """,
                (
                    new_product_id,
                    new_area,
                    new_sown_date,
                    new_harvest_date,
                    new_consume_date,
                    new_sown_qty,
                    new_harvest_qty,
                    new_image,
                    new_price,
                    new_status,
                    batch_id,
                ),
            )

        updated = self.get_batch_by_id(batch_id)
        if updated:
            updated["stockDelta"] = stock_delta
        return updated

    def delete_batch(self, batch_id: int) -> bool:
        try:
            with db_cursor(commit=True) as cur:
                cur.execute("DELETE FROM GiongTrong WHERE maGiongTrong = %s", (batch_id,))
                return cur.rowcount > 0
        except pymysql.err.IntegrityError:
            raise ValueError(
                "Không thể xóa đợt giống trồng này vì đã có đơn hàng hoặc đánh giá liên kết! Hãy chuyển trạng thái sang 'Hết hàng' hoặc 'Đã hủy'."
            )

    # ================= ĐÁNH GIÁ (FK -> GiongTrong.maGiongTrong) =================
    @staticmethod
    def _encode_review_content(comment: str, media: Optional[List[Any]] = None) -> str:
        clean_comment = (comment or "").strip()
        clean_media = []
        for m in (media or []):
            if isinstance(m, dict):
                url = (m.get("url") or "").strip()
                mtype = (m.get("type") or "image").strip().lower()
            else:
                url = (getattr(m, "url", "") or "").strip()
                mtype = (getattr(m, "type", "image") or "image").strip().lower()
            if url:
                clean_media.append({"url": url, "type": "video" if mtype == "video" else "image"})
        if not clean_media:
            return clean_comment
        return f"{clean_comment}\n[MEDIA_JSON:{json.dumps(clean_media, ensure_ascii=False)}]"

    @staticmethod
    def _decode_review_content(raw_text: Optional[str]) -> tuple:
        txt = raw_text or ""
        marker = "\n[MEDIA_JSON:"
        if marker not in txt:
            return txt, []
        comment_part, rest = txt.split(marker, 1)
        if rest.endswith("]"):
            json_str = rest[:-1]
            try:
                parsed = json.loads(json_str)
                if isinstance(parsed, list):
                    valid_media = [
                        {"url": str(item.get("url")), "type": "video" if item.get("type") == "video" else "image"}
                        for item in parsed
                        if isinstance(item, dict) and item.get("url")
                    ]
                    return comment_part.strip(), valid_media
            except Exception:
                pass
        return txt, []

    def get_reviews(self, product_id: Optional[int] = None) -> List[Dict]:
        query = """
            SELECT dg.maDanhGia, dg.maNguoiDung, dg.maGiongTrong, dg.noiDung,
                   dg.ngayDanhGia, dg.trangThai, dg.soSao,
                   u.hoTen AS tenKhachHang, g.maGiongCay, g.tenGiongCay AS tenSanPham
            FROM DanhGia dg
            JOIN NguoiDung u ON dg.maNguoiDung = u.maNguoiDung
            JOIN GiongTrong gt ON dg.maGiongTrong = gt.maGiongTrong
            JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
            WHERE dg.trangThai = 'HienThi'
        """
        params: List[Any] = []
        if product_id:
            query += " AND (g.maGiongCay = %s OR dg.maGiongTrong = %s)"
            params.extend([product_id, product_id])
        query += " ORDER BY dg.ngayDanhGia DESC, dg.maDanhGia DESC"

        with db_cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()

        result = []
        for r in rows:
            rid = r["maDanhGia"]
            rep = self._review_replies.get(rid, {})
            clean_comment, media_list = self._decode_review_content(r.get("noiDung"))
            result.append({
                "id": rid,
                "productId": r["maGiongCay"],
                "giongTrongId": r["maGiongTrong"],
                "productName": r["tenSanPham"],
                "customerId": r["maNguoiDung"],
                "customerName": r["tenKhachHang"],
                "rating": int(r["soSao"]),
                "comment": clean_comment,
                "media": media_list,
                "createdAt": _format_dt(r["ngayDanhGia"]),
                "reply": rep.get("reply"),
                "repliedBy": rep.get("repliedBy"),
                "repliedAt": rep.get("repliedAt"),
            })
        return result

    def create_review(self, payload: Any, customer_id: int) -> Dict:
        with db_cursor(commit=True) as cur:
            # Ưu tiên lấy đúng maGiongTrong mà khách đã mua trong đơn Giao thành công
            cur.execute(
                """
                SELECT ct.maGiongTrong
                FROM ChiTietDonHang ct
                JOIN DonHang dh ON ct.maDonHang = dh.maDonHang
                JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                WHERE dh.maNguoiDung = %s
                  AND gt.maGiongCay = %s
                  AND dh.trangThai = 'HoanThanh'
                ORDER BY dh.maDonHang DESC
                LIMIT 1
                """,
                (customer_id, payload.productId),
            )
            lot_row = cur.fetchone()
            if not lot_row:
                cur.execute(
                    "SELECT maGiongTrong FROM GiongTrong WHERE maGiongCay = %s ORDER BY maGiongTrong DESC LIMIT 1",
                    (payload.productId,),
                )
                lot_row = cur.fetchone()
            if not lot_row:
                raise ValueError("Không tìm thấy đợt giống trồng tương ứng để gửi đánh giá")

            ma_giong_trong = int(lot_row["maGiongTrong"])
            encoded_content = self._encode_review_content(
                payload.comment,
                getattr(payload, "media", None),
            )
            cur.execute(
                """
                INSERT INTO DanhGia (maNguoiDung, maGiongTrong, noiDung, ngayDanhGia, trangThai, soSao)
                VALUES (%s, %s, %s, NOW(), 'HienThi', %s)
                """,
                (customer_id, ma_giong_trong, encoded_content, payload.rating),
            )
            new_id = cur.lastrowid
        reviews = self.get_reviews(payload.productId)
        for r in reviews:
            if r["id"] == new_id:
                return r
        return reviews[0]

    def reply_review(self, review_id: int, reply_text: str, staff_name: str) -> bool:
        with db_cursor() as cur:
            cur.execute("SELECT maDanhGia FROM DanhGia WHERE maDanhGia = %s", (review_id,))
            if not cur.fetchone():
                return False
        self._review_replies[review_id] = {
            "reply": reply_text,
            "repliedBy": staff_name,
            "repliedAt": datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
        }
        return True

    # ================= THẺ GIẢM GIÁ (VOUCHER) =================
    _coupon_schema_ready: bool = False

    def ensure_coupon_schema(self) -> None:
        if self._coupon_schema_ready:
            return
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'TheGiamGia' AND COLUMN_NAME = 'donToiThieu'
                """
            )
            if int(cur.fetchone()["cnt"] or 0) == 0:
                cur.execute("ALTER TABLE TheGiamGia ADD COLUMN donToiThieu INT NOT NULL DEFAULT 0 AFTER khuyenMai")
                # Đồng bộ mức đơn tối thiểu cho các mã mẫu đã nêu rõ trong mô tả
                cur.execute("UPDATE TheGiamGia SET donToiThieu = 100000 WHERE UPPER(maGiamGia) = 'HOANONG10' AND donToiThieu = 0")
                cur.execute("UPDATE TheGiamGia SET donToiThieu = 250000 WHERE UPPER(maGiamGia) = 'CHAOHE30' AND donToiThieu = 0")
                cur.execute("UPDATE TheGiamGia SET donToiThieu = 500000 WHERE UPPER(maGiamGia) = 'VIP50K' AND donToiThieu = 0")
        self._coupon_schema_ready = True

    def get_coupons(self) -> List[Dict]:
        self.ensure_coupon_schema()
        with db_cursor() as cur:
            cur.execute("SELECT * FROM TheGiamGia ORDER BY maTheGiamGia ASC")
            rows = cur.fetchall()
        result = []
        for r in rows:
            km = int(r["khuyenMai"])
            qty = int(r["soLuong"])
            min_order = max(0, int(r.get("donToiThieu") or 0))
            is_percent = km <= 100
            result.append({
                "id": r["maTheGiamGia"],
                "code": r["maGiamGia"],
                "discountPercent": km if is_percent else 0,
                "maxDiscount": 100000 if is_percent else km,
                "discountAmount": km,
                "minOrderValue": min_order,
                "quantity": qty,
                "isActive": qty > 0,
                "description": r.get("moTa") or (f"Giảm {km}%" if is_percent else f"Giảm {km:,}đ"),
            })
        return result

    def calculate_coupon_discount(self, code: Optional[str], subtotal: int) -> Dict:
        self.ensure_coupon_schema()
        if not code:
            return {"valid": False, "code": "", "discount": 0, "couponId": None, "message": ""}
        code_upper = code.strip().upper()
        with db_cursor() as cur:
            cur.execute("SELECT * FROM TheGiamGia WHERE UPPER(maGiamGia) = %s LIMIT 1", (code_upper,))
            row = cur.fetchone()
        if not row:
            return {
                "valid": False,
                "code": code_upper,
                "discount": 0,
                "couponId": None,
                "message": "Mã giảm giá không tồn tại. Thử: HOANONG10, VUONXANH20, FREESHIP15",
            }
        if int(row["soLuong"]) <= 0:
            return {
                "valid": False,
                "code": code_upper,
                "discount": 0,
                "couponId": None,
                "message": f"Mã giảm giá {code_upper} đã hết lượt sử dụng",
            }
        min_order = max(0, int(row.get("donToiThieu") or 0))
        if min_order > 0 and subtotal < min_order:
            missing = min_order - subtotal
            return {
                "valid": False,
                "code": row["maGiamGia"],
                "discount": 0,
                "couponId": None,
                "message": f"Đơn hàng từ {min_order:,}đ trở lên mới dùng được mã {row['maGiamGia']} (cần mua thêm {missing:,}đ)".replace(",", "."),
            }
        km = int(row["khuyenMai"])
        discount = int(subtotal * km / 100) if km <= 100 else min(km, subtotal)
        return {
            "valid": True,
            "code": row["maGiamGia"],
            "discount": discount,
            "couponId": row["maTheGiamGia"],
            "message": f"Áp dụng {row['maGiamGia']} thành công! {row.get('moTa') or f'Giảm {discount:,}đ'}",
        }

    def save_coupon(self, payload: Any) -> Dict:
        self.ensure_coupon_schema()
        code_upper = payload.code.strip().upper()
        if payload.discountPercent > 0 and payload.maxDiscount <= 100:
            km = min(payload.discountPercent, 100)
        elif payload.maxDiscount > 100:
            km = payload.maxDiscount
        else:
            km = max(payload.discountPercent, 1)
        qty = payload.quantity if payload.isActive else 0
        min_order = max(0, int(getattr(payload, "minOrderValue", 0) or 0))
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maTheGiamGia FROM TheGiamGia WHERE UPPER(maGiamGia) = %s", (code_upper,))
            existing = cur.fetchone()
            if existing:
                cur.execute(
                    "UPDATE TheGiamGia SET soLuong = %s, khuyenMai = %s, donToiThieu = %s, moTa = %s WHERE maTheGiamGia = %s",
                    (qty, km, min_order, payload.description, existing["maTheGiamGia"]),
                )
            else:
                cur.execute(
                    "INSERT INTO TheGiamGia (maGiamGia, soLuong, khuyenMai, donToiThieu, moTa) VALUES (%s, %s, %s, %s, %s)",
                    (code_upper, qty, km, min_order, payload.description),
                )
        for c in self.get_coupons():
            if c["code"].upper() == code_upper:
                return c
        return payload.model_dump()

    def toggle_coupon(self, code: str) -> Optional[Dict]:
        code_upper = code.strip().upper()
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maTheGiamGia, soLuong FROM TheGiamGia WHERE UPPER(maGiamGia) = %s", (code_upper,))
            row = cur.fetchone()
            if not row:
                return None
            new_qty = 0 if int(row["soLuong"]) > 0 else 50
            cur.execute("UPDATE TheGiamGia SET soLuong = %s WHERE maTheGiamGia = %s", (new_qty, row["maTheGiamGia"]))
        return {"code": code_upper, "isActive": new_qty > 0, "quantity": new_qty}

    # ================= TỒN KHO THEO ĐỢT THU HOẠCH (GiongTrong.soLuongThuHoach) =================
    def _deduct_product_stock(self, cur: Any, product_id: int, qty: int, strict: bool = True) -> List[tuple]:
        """
        Trừ số lượng bán trực tiếp từ các đợt thu hoạch đang mở bán (ưu tiên hạn tiêu thụ gần nhất).
        Trả về danh sách [(maGiongTrong, soLuongDaTru), ...] để lưu chính xác vào ChiTietDonHang.maGiongTrong.
        Khi strict=True, chặn đặt mua nếu hết đợt thu hoạch hoặc vượt quá số lượng còn lại.
        """
        remaining = max(0, int(qty))
        if remaining <= 0:
            return []
        self._sync_expired_batches(cur)
        cur.execute(
            """
            SELECT gt.maGiongTrong, gt.soLuongThuHoach, g.tenGiongCay
            FROM GiongTrong gt
            JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
            WHERE gt.maGiongCay = %s
              AND gt.trangThai IN ('DangBan', 'DaThuHoach')
              AND gt.soLuongThuHoach > 0
              AND (gt.thoiGianTieuThu IS NULL OR gt.thoiGianTieuThu >= CURDATE())
            ORDER BY (gt.thoiGianTieuThu IS NULL) ASC, gt.thoiGianTieuThu ASC, gt.maGiongTrong ASC
            FOR UPDATE
            """,
            (product_id,),
        )
        batches = cur.fetchall()
        total_avail = sum(int(b["soLuongThuHoach"] or 0) for b in batches)
        if strict:
            if total_avail <= 0:
                cur.execute("SELECT tenGiongCay FROM GiongCay WHERE maGiongCay = %s", (product_id,))
                g_row = cur.fetchone()
                plant_name = g_row["tenGiongCay"] if g_row else f"Giống #{product_id}"
                cur.execute(
                    """
                    SELECT maGiongTrong FROM GiongTrong
                    WHERE maGiongCay = %s AND (trangThai = 'HetHan' OR (thoiGianTieuThu IS NOT NULL AND thoiGianTieuThu < CURDATE()))
                    LIMIT 1
                    """,
                    (product_id,),
                )
                if cur.fetchone():
                    raise ValueError(
                        f"Đợt thu hoạch của giống '{plant_name}' đã quá thời hạn tiêu thụ 1 tháng (hỏng), vui lòng chờ đợt thu hoạch tiếp theo!"
                    )
                raise ValueError(
                    f"Giống '{plant_name}' đã hết hàng đợt thu hoạch hiện tại, vui lòng chờ đợt thu hoạch tiếp theo!"
                )
            if remaining > total_avail:
                plant_name = batches[0]["tenGiongCay"]
                raise ValueError(
                    f"Giống '{plant_name}' chỉ còn {total_avail} sản phẩm trong đợt thu hoạch hiện tại (bạn chọn {remaining})!"
                )

        allocations: List[tuple] = []
        for b in batches:
            if remaining <= 0:
                break
            avail = int(b["soLuongThuHoach"] or 0)
            take = min(avail, remaining)
            new_qty = avail - take
            next_status = "HetHang" if new_qty <= 0 else "DangBan"
            cur.execute(
                "UPDATE GiongTrong SET soLuongThuHoach = %s, trangThai = %s WHERE maGiongTrong = %s",
                (new_qty, next_status, b["maGiongTrong"]),
            )
            allocations.append((int(b["maGiongTrong"]), take))
            remaining -= take
        return allocations

    def _restore_batch_stock(self, cur: Any, ma_giong_trong: int, qty: int) -> None:
        """Hoàn trả số lượng trực tiếp về đúng đợt thu hoạch GiongTrong.maGiongTrong (chỉ mở bán lại nếu còn hạn 1 tháng)."""
        add_qty = max(0, int(qty))
        if add_qty <= 0:
            return
        cur.execute(
            """
            UPDATE GiongTrong
            SET soLuongThuHoach = COALESCE(soLuongThuHoach, 0) + %s,
                trangThai = CASE
                    WHEN thoiGianTieuThu IS NOT NULL AND thoiGianTieuThu < CURDATE() THEN 'HetHan'
                    ELSE 'DangBan'
                END
            WHERE maGiongTrong = %s
            """,
            (add_qty, ma_giong_trong),
        )

    def _restore_product_stock(self, cur: Any, product_id: int, qty: int) -> None:
        """Hoàn trả số lượng vào đợt thu hoạch gần nhất của giống cây (maGiongCay)."""
        add_qty = max(0, int(qty))
        if add_qty <= 0:
            return
        cur.execute(
            """
            SELECT maGiongTrong
            FROM GiongTrong
            WHERE maGiongCay = %s
            ORDER BY (trangThai IN ('DangBan', 'HetHang', 'DaThuHoach')) DESC, maGiongTrong DESC
            LIMIT 1
            """,
            (product_id,),
        )
        lot = cur.fetchone()
        if lot:
            self._restore_batch_stock(cur, int(lot["maGiongTrong"]), add_qty)

    def get_inventory(self) -> List[Dict]:
        products = self.get_all_products()
        result = []
        for p in products:
            stock = int(p.get("stock") or 0)
            st = "in_stock"
            if stock <= 0:
                st = "out_of_stock"
            elif stock < 20:
                st = "low_stock"
            result.append({
                "productId": p["id"],
                "productName": p["name"],
                "stock": stock,
                "safetyStock": 15,
                "unit": p["unit"],
                "status": st,
            })
        return result

    def update_stock(self, product_id: int, new_stock: int) -> Optional[Dict]:
        target_stock = max(0, int(new_stock))
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maGiongCay FROM GiongCay WHERE maGiongCay = %s", (product_id,))
            if not cur.fetchone():
                return None

            cur.execute(
                """
                SELECT maGiongTrong, soLuongThuHoach, trangThai
                FROM GiongTrong
                WHERE maGiongCay = %s
                  AND trangThai IN ('DangBan', 'DaThuHoach')
                  AND (thoiGianTieuThu IS NULL OR thoiGianTieuThu >= CURDATE())
                ORDER BY maGiongTrong DESC
                """,
                (product_id,),
            )
            active_batches = cur.fetchall()
            current_total = sum(int(b["soLuongThuHoach"] or 0) for b in active_batches)
            delta = target_stock - current_total

            if delta > 0:
                if active_batches:
                    newest = active_batches[0]
                    cur.execute(
                        """
                        UPDATE GiongTrong
                        SET soLuongThuHoach = COALESCE(soLuongThuHoach, 0) + %s,
                            trangThai = 'DangBan'
                        WHERE maGiongTrong = %s
                        """,
                        (delta, newest["maGiongTrong"]),
                    )
                else:
                    cur.execute(
                        """
                        SELECT maGiongTrong FROM GiongTrong
                        WHERE maGiongCay = %s
                          AND (thoiGianTieuThu IS NULL OR thoiGianTieuThu >= CURDATE())
                        ORDER BY maGiongTrong DESC LIMIT 1
                        """,
                        (product_id,),
                    )
                    any_lot = cur.fetchone()
                    if any_lot:
                        cur.execute(
                            """
                            UPDATE GiongTrong
                            SET soLuongThuHoach = %s,
                                ngayThuHoach = COALESCE(ngayThuHoach, CURDATE()),
                                thoiGianTieuThu = DATE_ADD(COALESCE(ngayThuHoach, CURDATE()), INTERVAL 1 MONTH),
                                trangThai = 'DangBan'
                            WHERE maGiongTrong = %s
                            """,
                            (target_stock, any_lot["maGiongTrong"]),
                        )
                    else:
                        cur.execute(
                            """
                            INSERT INTO GiongTrong
                                (maGiongCay, khuVucTrong, ngayGieo, ngayThuHoach, thoiGianTieuThu,
                                 soLuongGieo, soLuongThuHoach, hinhAnh, donGia, trangThai)
                            VALUES (%s, 'Kho giống Hoa Nông', CURDATE(), CURDATE(),
                                    DATE_ADD(CURDATE(), INTERVAL 1 MONTH), %s, %s, NULL, 30000, 'DangBan')
                            """,
                            (product_id, max(target_stock, 1), target_stock),
                        )
            elif delta < 0:
                self._deduct_product_stock(cur, product_id, -delta, strict=False)

        return self.get_product_by_id(product_id)

    # ================= ĐƠN HÀNG, CHI TIẾT ĐƠN HÀNG & ĐỊA CHỈ GIAO HÀNG =================
    def _fetch_orders(self, where_sql: str = "", params: tuple = ()) -> List[Dict]:
        self.ensure_variety_image_schema()
        query = f"""
            SELECT
                dh.maDonHang, dh.maNguoiDung, dh.maDiaChiGiao, dh.maTheGiamGia, dh.ngayDat,
                dh.tongTien, dh.trangThai, dh.phuongThucThanhToan, dh.ghiChu,
                u.hoTen AS userHoTen, u.soDienThoai AS userSdt, u.diaChi AS userDiaChi,
                dc.tenNguoiNhan, dc.soDienThoai AS shipSdt, dc.diaChi AS shipDiaChi,
                t.maGiamGia, t.khuyenMai
            FROM DonHang dh
            LEFT JOIN NguoiDung u ON dh.maNguoiDung = u.maNguoiDung
            LEFT JOIN DiaChiGiaoHang dc
                ON (dh.maDiaChiGiao = dc.maDiaChiGiao OR (dh.maDiaChiGiao IS NULL AND dh.maDonHang = dc.maDonHang))
            LEFT JOIN TheGiamGia t ON dh.maTheGiamGia = t.maTheGiamGia
            {where_sql}
            ORDER BY dh.ngayDat DESC, dh.maDonHang DESC
        """
        with db_cursor() as cur:
            cur.execute(query, params)
            order_rows = cur.fetchall()
            if not order_rows:
                return []

            order_ids = [r["maDonHang"] for r in order_rows]
            placeholders = ",".join(["%s"] * len(order_ids))
            cur.execute(
                f"""
                SELECT ct.maDonHang, ct.maGiongTrong, ct.soLuong, ct.donGia,
                       gt.maGiongCay,
                       COALESCE(
                           NULLIF(TRIM(gt.hinhAnh), ''),
                           (
                               SELECT gt2.hinhAnh
                               FROM GiongTrong gt2
                               WHERE gt2.maGiongCay = gt.maGiongCay
                                 AND gt2.hinhAnh IS NOT NULL
                                 AND TRIM(gt2.hinhAnh) <> ''
                               ORDER BY gt2.maGiongTrong DESC
                               LIMIT 1
                           ),
                           NULLIF(TRIM(g.hinhAnh), '')
                       ) AS hinhAnh,
                       g.tenGiongCay, g.moTa, g.maDanhMuc
                FROM ChiTietDonHang ct
                LEFT JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                LEFT JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
                WHERE ct.maDonHang IN ({placeholders})
                """,
                order_ids,
            )
            item_rows = cur.fetchall()

        items_by_order: Dict[int, List[Dict]] = {}
        for it in item_rows:
            pid = it.get("maGiongCay") or it["maGiongTrong"]
            fallback_img = DEFAULT_PLANT_PLACEHOLDER
            items_by_order.setdefault(it["maDonHang"], []).append({
                "id": pid,
                "giongTrongId": it["maGiongTrong"],
                "name": it.get("tenGiongCay") or f"Giống #{pid}",
                "price": int(float(it["donGia"])),
                "unit": (it.get("moTa") or "Gói giống F1")[:45],
                "qty": int(it["soLuong"]),
                "image": _resolve_image(it.get("hinhAnh"), fallback_img),
            })

        result = []
        for r in order_rows:
            oid = r["maDonHang"]
            items = items_by_order.get(oid, [])
            subtotal = sum(i["price"] * i["qty"] for i in items)
            final_total = int(float(r["tongTien"]))
            km = int(r["khuyenMai"]) if r.get("khuyenMai") is not None else 0
            discount = int(subtotal * km / 100) if 0 < km <= 100 else km
            shipping_fee = max(0, final_total - max(0, subtotal - discount))

            note_str = r.get("ghiChu") or ""
            pm_raw = r.get("phuongThucThanhToan") or "COD"
            pm_up = pm_raw.strip().upper()
            is_online_pm = pm_up in ("CHUYENKHOAN", "BANK_QR", "VIETQR", "MOMO", "VNPAY")
            cod_paid = (not is_online_pm) and ("[Đã nhận tiền COD" in note_str)
            online_paid = is_online_pm and (
                r["trangThai"] in ("DaXacNhan", "HoanThanh")
                or "[Đã thanh toán VietQR" in note_str
            )
            is_paid_flag = online_paid if is_online_pm else (cod_paid or r["trangThai"] == "HoanThanh")
            result.append({
                "orderId": f"DH-{oid}",
                "dbId": oid,
                "customerId": r["maNguoiDung"],
                "customerName": r.get("tenNguoiNhan") or r.get("userHoTen") or "Khách hàng",
                "customerPhone": r.get("shipSdt") or r.get("userSdt") or "",
                "customerAddress": r.get("shipDiaChi") or r.get("userDiaChi") or "",
                "deliveryNote": note_str,
                "paymentMethod": pm_raw,
                "subtotal": subtotal,
                "discount": discount,
                "shippingFee": shipping_fee,
                "finalTotal": final_total,
                "status": DB_TO_UI_ORDER_STATUS.get(r["trangThai"], r["trangThai"]),
                "paymentConfirmed": is_paid_flag,
                "isPaid": is_paid_flag,
                "codPaidConfirmed": cod_paid,
                "customerConfirmedReceived": "[Khách đã xác nhận nhận hàng]" in note_str,
                "createdAt": _format_dt(r["ngayDat"]),
                "createdAtRaw": r["ngayDat"].strftime("%Y-%m-%d %H:%M:%S") if hasattr(r["ngayDat"], "strftime") else str(r["ngayDat"] or ""),
                "items": items,
            })
        return result

    def get_all_orders(self) -> List[Dict]:
        return self._fetch_orders()

    def get_orders_by_customer(self, customer_id: int) -> List[Dict]:
        return self._fetch_orders("WHERE dh.maNguoiDung = %s", (customer_id,))

    def get_order(self, order_id: str) -> Optional[Dict]:
        oid = _parse_order_id(order_id)
        if oid is None:
            return None
        rows = self._fetch_orders("WHERE dh.maDonHang = %s", (oid,))
        return rows[0] if rows else None

    def create_order(self, order_data: OrderCreate, customer_id: Optional[int] = None) -> OrderResponse:
        uid = customer_id or order_data.customerId or 3  # Mặc định khách hàng đầu tiên trong hoanong_farm
        active_camp, active_flash_map = self._get_active_flash_sale_map()

        # Tính lại đơn giá thực từ DB (áp dụng giá Ưu đãi mùa giống nếu còn hiệu lực & còn suất)
        resolved_prices: Dict[int, int] = {}
        flash_used_items: List[tuple] = []
        for item in order_data.items:
            live_prod = self.get_product_by_id(item.id)
            unit_price = int(live_prod["price"]) if (live_prod and int(live_prod.get("price") or 0) > 0) else int(item.price)
            resolved_prices[item.id] = unit_price
            item.price = unit_price
            if item.id in active_flash_map and live_prod and live_prod.get("isFlashSale"):
                flash_used_items.append((active_flash_map[item.id]["campaignId"], item.id, int(item.qty)))

        subtotal = sum(resolved_prices.get(item.id, item.price) * item.qty for item in order_data.items)
        coupon_info = self.calculate_coupon_discount(order_data.couponCode, subtotal)
        discount = coupon_info["discount"] if coupon_info["valid"] else 0
        coupon_id = coupon_info["couponId"] if coupon_info["valid"] else None

        is_freeship = subtotal >= 300000 or (order_data.couponCode and "FREESHIP" in order_data.couponCode.upper())
        shipping_fee = 0 if is_freeship else 30000
        final_total = max(0, subtotal - discount + shipping_fee)

        pm = order_data.paymentMethod
        initial_status = "ChoXacNhan"
        if pm in ("BANK_QR", "ChuyenKhoan", "VietQR", "MoMo"):
            pm = "ChuyenKhoan"

        with db_cursor(commit=True) as cur:
            # Đảm bảo maNguoiDung tồn tại
            cur.execute("SELECT maNguoiDung FROM NguoiDung WHERE maNguoiDung = %s", (uid,))
            if not cur.fetchone():
                cur.execute("SELECT maNguoiDung FROM NguoiDung WHERE vaiTro = 'KhachHang' ORDER BY maNguoiDung ASC LIMIT 1")
                fallback_user = cur.fetchone()
                uid = fallback_user["maNguoiDung"] if fallback_user else 1

            cur.execute(
                """
                INSERT INTO DonHang (maNguoiDung, maDiaChiGiao, maTheGiamGia, ngayDat, tongTien, trangThai, phuongThucThanhToan, ghiChu)
                VALUES (%s, NULL, %s, NOW(), %s, %s, %s, %s)
                """,
                (uid, coupon_id, final_total, initial_status, pm, order_data.deliveryNote or ""),
            )
            new_order_id = cur.lastrowid

            cur.execute(
                """
                INSERT INTO DiaChiGiaoHang (maDonHang, diaChi, soDienThoai, tenNguoiNhan)
                VALUES (%s, %s, %s, %s)
                """,
                (new_order_id, order_data.customerAddress, order_data.customerPhone, order_data.customerName),
            )
            new_addr_id = cur.lastrowid

            cur.execute(
                "UPDATE DonHang SET maDiaChiGiao = %s WHERE maDonHang = %s",
                (new_addr_id, new_order_id),
            )

            for item in order_data.items:
                # Trừ tồn trực tiếp trên các đợt thu hoạch GiongTrong đang mở bán (chặn nếu hết đợt / vượt số lượng)
                allocations = self._deduct_product_stock(cur, item.id, item.qty, strict=True)
                unit_p = resolved_prices.get(item.id, item.price)
                for ma_giong_trong, taken_qty in allocations:
                    cur.execute(
                        """
                        INSERT INTO ChiTietDonHang (maDonHang, maGiongTrong, soLuong, donGia)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (new_order_id, ma_giong_trong, taken_qty, unit_p),
                    )

            for camp_id, pid, qty_used in flash_used_items:
                cur.execute(
                    """
                    UPDATE ChiTietUuDaiMuaGiong
                    SET soLuongDaBan = LEAST(soLuongUuDai, soLuongDaBan + %s)
                    WHERE maUuDai = %s AND maGiongCay = %s
                    """,
                    (qty_used, camp_id, pid),
                )

            if coupon_id:
                cur.execute(
                    "UPDATE TheGiamGia SET soLuong = GREATEST(0, soLuong - 1) WHERE maTheGiamGia = %s",
                    (coupon_id,),
                )

        saved = self.get_order(f"DH-{new_order_id}")
        return OrderResponse(
            orderId=f"DH-{new_order_id}",
            customerId=uid,
            customerName=order_data.customerName,
            customerPhone=order_data.customerPhone,
            customerAddress=order_data.customerAddress,
            deliveryNote=order_data.deliveryNote,
            paymentMethod=pm,
            subtotal=subtotal,
            discount=discount,
            shippingFee=shipping_fee,
            finalTotal=final_total,
            status=saved["status"] if saved else "Chờ xử lý",
            createdAt=saved["createdAt"] if saved else datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
            items=order_data.items,
        )

    def update_order_status(self, order_id: str, new_status: str) -> Optional[Dict]:
        oid = _parse_order_id(order_id)
        if oid is None:
            return None
        db_status = UI_TO_DB_ORDER_STATUS.get(new_status, "ChoXacNhan")
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT trangThai, phuongThucThanhToan, ghiChu FROM DonHang WHERE maDonHang = %s",
                (oid,),
            )
            existing = cur.fetchone()
            if not existing:
                return None

            if db_status in ("DangGiao", "HoanThanh") and existing["trangThai"] != db_status:
                pm = (existing.get("phuongThucThanhToan") or "COD").strip().upper()
                note = existing.get("ghiChu") or ""
                is_online = pm in ("CHUYENKHOAN", "BANK_QR", "VIETQR", "MOMO", "VNPAY")
                if is_online and existing["trangThai"] != "DaXacNhan" and "[Đã thanh toán VietQR" not in note:
                    raise ValueError(
                        "Đơn chuyển khoản QR chưa được SePay (hoặc Admin đối soát SePay) xác nhận nhận tiền, chưa thể chuyển sang Đang vận chuyển / Giao thành công!"
                    )
                if db_status == "HoanThanh" and not is_online and "[Đã nhận tiền COD" not in note:
                    raise ValueError(
                        "Đơn hàng COD bắt buộc phải bấm 'Xác nhận đã nhận tiền (COD)' trước khi chuyển sang 'Giao thành công'!"
                    )

            cur.execute("UPDATE DonHang SET trangThai = %s WHERE maDonHang = %s", (db_status, oid))
        return self.get_order(f"DH-{oid}")

    def cancel_order(self, order_id: str) -> Optional[Dict]:
        """Hủy đơn chưa hoàn thành và hoàn trả số lượng về đúng đợt thu hoạch GiongTrong."""
        oid = _parse_order_id(order_id)
        if oid is None:
            return None
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT trangThai FROM DonHang WHERE maDonHang = %s", (oid,))
            row = cur.fetchone()
            if not row:
                return None
            if row["trangThai"] == "DaHuy":
                return self.get_order(f"DH-{oid}")
            if row["trangThai"] == "HoanThanh":
                raise ValueError("Đơn hàng đã giao thành công, không thể hủy đơn")

            cur.execute(
                """
                SELECT ct.maGiongTrong, ct.soLuong, gt.maGiongCay
                FROM ChiTietDonHang ct
                LEFT JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                WHERE ct.maDonHang = %s
                """,
                (oid,),
            )
            for it in cur.fetchall():
                self._restore_batch_stock(cur, int(it["maGiongTrong"]), int(it["soLuong"]))
                if it.get("maGiongCay") and getattr(self, "_flash_sale_schema_ready", False):
                    cur.execute(
                        "UPDATE ChiTietUuDaiMuaGiong SET soLuongDaBan = GREATEST(0, soLuongDaBan - %s) WHERE maGiongCay = %s",
                        (int(it["soLuong"]), int(it["maGiongCay"])),
                    )

            cur.execute("UPDATE DonHang SET trangThai = 'DaHuy' WHERE maDonHang = %s", (oid,))
        return self.get_order(f"DH-{oid}")

    def confirm_order_received(self, order_id: str, customer_id: Optional[int] = None) -> Dict[str, Any]:
        """Khách hàng bấm 'Xác nhận đã nhận hàng' sau khi đơn đã ở trạng thái Giao thành công."""
        oid = _parse_order_id(order_id)
        if oid is None:
            return {"ok": False, "error": "Mã đơn hàng không hợp lệ", "code": 404}
        tag = "[Khách đã xác nhận nhận hàng]"
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT maNguoiDung, trangThai, ghiChu FROM DonHang WHERE maDonHang = %s",
                (oid,),
            )
            row = cur.fetchone()
            if not row:
                return {"ok": False, "error": "Không tìm thấy đơn hàng", "code": 404}
            if customer_id is not None and int(row["maNguoiDung"]) != int(customer_id):
                return {"ok": False, "error": "Đơn hàng này không thuộc tài khoản của bạn", "code": 403}
            if row["trangThai"] != "HoanThanh":
                return {
                    "ok": False,
                    "error": "Chỉ có thể xác nhận đã nhận hàng sau khi Nhân viên bán hàng cập nhật đơn sang 'Giao thành công'!",
                    "code": 400,
                }
            old_note = (row.get("ghiChu") or "").strip()
            if tag not in old_note:
                new_note = f"{old_note} | {tag}" if old_note else tag
                cur.execute(
                    "UPDATE DonHang SET ghiChu = %s WHERE maDonHang = %s",
                    (new_note[:500], oid),
                )
        return {"ok": True, "order": self.get_order(f"DH-{oid}")}

    def get_customer_review_quota(self, customer_id: int, product_id: int) -> Dict[str, Any]:
        """Tính hạn mức đánh giá của khách cho 1 giống cây: mỗi đơn đã xác nhận nhận hàng = 1 lượt đánh giá."""
        orders = self.get_orders_by_customer(customer_id)
        purchased_count = sum(
            1
            for o in orders
            if o.get("status") == "Giao thành công"
            and o.get("customerConfirmedReceived")
            and any(int(it["id"]) == int(product_id) for it in o.get("items", []))
        )
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT COUNT(*) AS cnt
                FROM DanhGia dg
                JOIN GiongTrong gt ON dg.maGiongTrong = gt.maGiongTrong
                WHERE dg.maNguoiDung = %s AND gt.maGiongCay = %s
                """,
                (customer_id, product_id),
            )
            reviewed_count = int((cur.fetchone() or {}).get("cnt") or 0)
        remaining = max(0, purchased_count - reviewed_count)
        return {
            "purchasedCount": purchased_count,
            "reviewedCount": reviewed_count,
            "remainingCount": remaining,
            "canReview": remaining > 0,
        }

    def can_customer_review_product(self, customer_id: int, product_id: int) -> bool:
        """Kiểm tra khách còn lượt đánh giá hợp lệ (số đơn đã xác nhận nhận hàng > số lượt đã đánh giá)."""
        return bool(self.get_customer_review_quota(customer_id, product_id)["canReview"])

    def cancel_pending_payment_order(self, order_id: str) -> Optional[Dict]:
        """Hủy đơn đang Chờ thanh toán QR và hoàn trả lại tồn kho đã trừ."""
        oid = _parse_order_id(order_id)
        if oid is None:
            return None
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT trangThai, ghiChu FROM DonHang WHERE maDonHang = %s", (oid,))
            row = cur.fetchone()
            if not row:
                return None
            note_str = row.get("ghiChu") or ""
            if row["trangThai"] not in ("ChoThanhToan", "ChoXacNhan") or "[Đã thanh toán VietQR" in note_str:
                return self.get_order(f"DH-{oid}")

            # Hoàn lại số lượng bán về đúng đợt thu hoạch GiongTrong cho đơn chưa thanh toán
            cur.execute(
                """
                SELECT ct.maGiongTrong, ct.soLuong, gt.maGiongCay
                FROM ChiTietDonHang ct
                LEFT JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                WHERE ct.maDonHang = %s
                """,
                (oid,),
            )
            items = cur.fetchall()
            for it in items:
                self._restore_batch_stock(cur, int(it["maGiongTrong"]), int(it["soLuong"]))
                if it.get("maGiongCay") and getattr(self, "_flash_sale_schema_ready", False):
                    cur.execute(
                        "UPDATE ChiTietUuDaiMuaGiong SET soLuongDaBan = GREATEST(0, soLuongDaBan - %s) WHERE maGiongCay = %s",
                        (int(it["soLuong"]), int(it["maGiongCay"])),
                    )

            cur.execute(
                "UPDATE DonHang SET trangThai = 'DaHuy' WHERE maDonHang = %s AND trangThai IN ('ChoThanhToan', 'ChoXacNhan')",
                (oid,),
            )
        return self.get_order(f"DH-{oid}")

    def is_order_paid_for_guide(self, order: Optional[Dict]) -> bool:
        """
        Kiểm tra quyền mở khóa cẩm nang gieo trồng của đơn hàng:
        - Đã hủy: luôn khóa.
        - Bắt buộc đơn hàng đã ở trạng thái 'Giao thành công' (HoanThanh)
          VÀ khách hàng đã bấm 'Xác nhận đã nhận hàng' mới được xem cẩm nang.
        """
        if not order:
            return False
        st = (order.get("status") or "").strip()
        if not st or st == "Đã hủy" or "hủy" in st.lower() or st == "DaHuy":
            return False
        if st not in ("Giao thành công", "HoanThanh"):
            return False
        note = order.get("deliveryNote") or ""
        return bool(order.get("customerConfirmedReceived")) or ("[Khách đã xác nhận nhận hàng]" in note)

    def is_tx_ref_used(self, tx_ref: str, exclude_order_id: Optional[int] = None) -> bool:
        """Kiểm tra mã tham chiếu giao dịch ngân hàng (tx_ref) đã được gắn cho đơn hàng nào khác chưa."""
        ref = (tx_ref or "").strip()
        if not ref:
            return False
        with db_cursor() as cur:
            if exclude_order_id is not None:
                cur.execute(
                    "SELECT maDonHang FROM DonHang WHERE ghiChu LIKE %s AND maDonHang <> %s LIMIT 1",
                    (f"%#{ref}%", exclude_order_id),
                )
            else:
                cur.execute(
                    "SELECT maDonHang FROM DonHang WHERE ghiChu LIKE %s LIMIT 1",
                    (f"%#{ref}%",),
                )
            return cur.fetchone() is not None

    def mark_order_paid(self, order_id: str, tx_ref: str = "", amount: Optional[int] = None) -> Optional[Dict]:
        oid = _parse_order_id(order_id)
        if oid is None:
            return None
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT ghiChu, trangThai, phuongThucThanhToan FROM DonHang WHERE maDonHang = %s", (oid,))
            row = cur.fetchone()
            if not row:
                return None
            if row["trangThai"] == "DaHuy":
                return self.get_order(f"DH-{oid}")

            old_note = (row.get("ghiChu") or "").strip()
            pm = (row.get("phuongThucThanhToan") or "COD").strip().upper()

            if pm == "COD":
                note_tag = f"[Đã nhận tiền COD{f' - {amount:,}đ' if amount else ''}]"
                new_note = old_note if "[Đã nhận tiền COD" in old_note else (f"{old_note} | {note_tag}" if old_note else note_tag)
                # Chỉ ghi nhận đã nhận tiền COD (không tự nhảy sang HoanThanh để NV bán hàng chủ động bấm Giao thành công)
                cur.execute(
                    """
                    UPDATE DonHang
                    SET ghiChu = %s
                    WHERE maDonHang = %s AND trangThai <> 'DaHuy'
                    """,
                    (new_note[:500], oid),
                )
            else:
                note_tag = f"[Đã thanh toán VietQR{f' #{tx_ref}' if tx_ref else ''}{f' - {amount:,}đ' if amount else ''}]"
                new_note = old_note if "[Đã thanh toán VietQR" in old_note else (f"{old_note} | {note_tag}" if old_note else note_tag)
                next_status = "ChoXacNhan" if row["trangThai"] in ("ChoThanhToan", "ChoXacNhan", "DaXacNhan") else row["trangThai"]
                cur.execute(
                    """
                    UPDATE DonHang
                    SET trangThai = %s, ghiChu = %s
                    WHERE maDonHang = %s AND trangThai <> 'DaHuy'
                    """,
                    (next_status, new_note[:500], oid),
                )
        return self.get_order(f"DH-{oid}")

    # ================= BÁO CÁO DOANH THU =================
    def get_revenue_report(self) -> Dict:
        all_orders = self.get_all_orders()

        valid_orders = [o for o in all_orders if o["status"] != "Đã hủy"]
        completed_list = [o for o in all_orders if o["status"] == "Giao thành công"]
        cancelled_list = [o for o in all_orders if o["status"] == "Đã hủy"]
        processing_list = [o for o in valid_orders if o["status"] != "Giao thành công"]

        # Doanh thu thực nhận = đơn Giao thành công + đơn đã thanh toán VietQR / đã nhận COD (không hủy)
        confirmed_revenue = sum(
            int(o.get("finalTotal") or 0)
            for o in valid_orders
            if o["status"] == "Giao thành công" or bool(o.get("isPaid"))
        )
        total_revenue = sum(int(o.get("finalTotal") or 0) for o in valid_orders)
        pending_revenue = max(0, total_revenue - confirmed_revenue)
        cancelled_revenue = sum(int(o.get("finalTotal") or 0) for o in cancelled_list)

        # Thống kê theo trạng thái
        status_map: Dict[str, Dict[str, Any]] = {}
        for o in all_orders:
            st = o.get("status") or "Khác"
            entry = status_map.setdefault(st, {"status": st, "count": 0, "revenue": 0})
            entry["count"] += 1
            entry["revenue"] += int(o.get("finalTotal") or 0)
        status_order = ["Giao thành công", "Đang vận chuyển", "Chờ xử lý", "Đã hủy"]
        status_breakdown = sorted(
            status_map.values(),
            key=lambda x: status_order.index(x["status"]) if x["status"] in status_order else 99,
        )

        # Thống kê theo phương thức thanh toán (trên các đơn không hủy)
        pm_map: Dict[str, Dict[str, Any]] = {}
        for o in valid_orders:
            pm = (o.get("paymentMethod") or "COD").upper()
            label = "Chuyển khoản VietQR" if pm in ("CHUYENKHOAN", "VIETQR", "BANK", "CK") else "Thanh toán khi nhận hàng (COD)"
            entry = pm_map.setdefault(label, {"method": label, "count": 0, "revenue": 0})
            entry["count"] += 1
            entry["revenue"] += int(o.get("finalTotal") or 0)
        payment_breakdown = list(pm_map.values())

        with db_cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM NguoiDung WHERE vaiTro = 'KhachHang'")
            customer_count = int(cur.fetchone()["cnt"] or 0)
            cur.execute("SELECT COUNT(*) AS cnt FROM NguoiDung")
            total_users = int(cur.fetchone()["cnt"] or 0)
            cur.execute(
                """
                SELECT COALESCE(SUM(ct.soLuong), 0) AS total_sold
                FROM ChiTietDonHang ct
                JOIN DonHang dh ON ct.maDonHang = dh.maDonHang
                WHERE dh.trangThai <> 'DaHuy'
                """
            )
            total_sold_qty = int(cur.fetchone()["total_sold"] or 0)
            cur.execute(
                """
                SELECT g.maGiongCay AS productId,
                       g.tenGiongCay AS name,
                       COALESCE(SUM(ct.soLuong), 0) AS sold,
                       COALESCE(SUM(ct.soLuong * ct.donGia), 0) AS revenue
                FROM ChiTietDonHang ct
                JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
                JOIN DonHang dh ON ct.maDonHang = dh.maDonHang
                WHERE dh.trangThai <> 'DaHuy'
                GROUP BY g.maGiongCay, g.tenGiongCay
                ORDER BY sold DESC, revenue DESC
                LIMIT 5
                """
            )
            top_rows = cur.fetchall()

        top_products = [
            {
                "productId": int(r["productId"]),
                "name": r["name"],
                "sold": int(r["sold"]),
                "revenue": int(float(r["revenue"])),
            }
            for r in top_rows
        ]
        return {
            "totalRevenue": total_revenue,
            "confirmedRevenue": confirmed_revenue,
            "pendingRevenue": pending_revenue,
            "cancelledRevenue": cancelled_revenue,
            "totalOrders": len(all_orders),
            "completedOrders": len(completed_list),
            "processingOrders": len(processing_list),
            "cancelledOrders": len(cancelled_list),
            "totalCustomers": customer_count,
            "totalUsers": total_users,
            "totalSoldQuantity": total_sold_qty,
            "topSellingProducts": top_products,
            "statusBreakdown": status_breakdown,
            "paymentBreakdown": payment_breakdown,
            "recentOrders": all_orders[:8],
        }

    # ================= LIÊN HỆ & BẢN TIN =================
    def add_contact(self, contact: Dict):
        contact["created_at"] = datetime.now().isoformat()
        self.contacts.append(contact)

    def add_subscriber(self, email: str) -> bool:
        if email not in self.subscribers:
            self.subscribers.append(email)
            return True
        return False


db = MySQLDatabase()
