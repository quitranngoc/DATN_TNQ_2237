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


__all__ = [
    "calendar",
    "json",
    "re",
    "List",
    "Dict",
    "Optional",
    "Any",
    "datetime",
    "date",
    "timedelta",
    "pymysql",
    "db_cursor",
    "Product",
    "OrderResponse",
    "OrderCreate",
    "OrderItem",
    "DEFAULT_PLANT_PLACEHOLDER",
    "FALLBACK_PRODUCT_IMAGES",
    "FALLBACK_CATEGORY_IMAGES",
    "FALLBACK_ARTICLE_IMAGES",
    "CATEGORY_ICONS",
    "SELLABLE_BATCH_STATUSES",
    "ALLOWED_BATCH_STATUSES",
    "BATCH_STATUS_NORMALIZE_MAP",
    "BADGE_COLORS",
    "DB_TO_UI_ORDER_STATUS",
    "UI_TO_DB_ORDER_STATUS",
    "LARAVEL_DEMO_BCRYPT",
    "_normalize_batch_status",
    "_resolve_image",
    "_format_dt",
    "_map_db_role_to_app",
    "_map_db_status_to_app",
    "_parse_order_id",
    "_format_date_raw",
    "_format_date_vn",
    "_add_one_month",
    "_is_date_expired",
    "_split_step_chunks",
]

