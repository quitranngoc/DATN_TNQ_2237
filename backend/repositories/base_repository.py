import calendar
import json
import re
import unicodedata
from typing import List, Dict, Optional, Any
from datetime import datetime, date, timedelta
import pymysql
from backend.db_mysql import db_cursor
from backend.models import Product, OrderResponse, OrderCreate, OrderItem

DEFAULT_PLANT_PLACEHOLDER = "/static/images/hoanong-placeholder.svg"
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


def _strip_vn_accents(s: str) -> str:
    nfd = unicodedata.normalize("NFD", str(s or "").strip().lower().replace("đ", "d"))
    return re.sub(r"\s+", " ", "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn"))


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


def _parse_order_id(order_id: str) -> Optional[int]:
    s = str(order_id or "").strip().upper().lstrip("#")
    for prefix in ("DH-", "HN-", "NQ-", "DH", "HN", "NQ"):
        if s.startswith(prefix):
            s = s[len(prefix):]
            break
    return int(s) if s.isdigit() else None


def _resolve_default_user_id(cur: Any, preferred_role: str = "QuanTriVien") -> int:
    cur.execute(
        "SELECT maNguoiDung FROM NguoiDung WHERE vaiTro = %s ORDER BY maNguoiDung ASC LIMIT 1",
        (preferred_role,),
    )
    row = cur.fetchone()
    if row:
        return int(row["maNguoiDung"])
    cur.execute("SELECT maNguoiDung FROM NguoiDung ORDER BY maNguoiDung ASC LIMIT 1")
    row = cur.fetchone()
    return int(row["maNguoiDung"]) if row else 1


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


__all__ = [
    "calendar",
    "json",
    "re",
    "unicodedata",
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
    "SELLABLE_BATCH_STATUSES",
    "ALLOWED_BATCH_STATUSES",
    "BATCH_STATUS_NORMALIZE_MAP",
    "BADGE_COLORS",
    "DB_TO_UI_ORDER_STATUS",
    "UI_TO_DB_ORDER_STATUS",
    "LARAVEL_DEMO_BCRYPT",
    "_strip_vn_accents",
    "_normalize_batch_status",
    "_resolve_image",
    "_format_dt",
    "_map_db_role_to_app",
    "_parse_order_id",
    "_resolve_default_user_id",
    "_format_date_raw",
    "_format_date_vn",
    "_add_one_month",
    "_is_date_expired",
]

