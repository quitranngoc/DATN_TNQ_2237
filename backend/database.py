"""
Lớp tổng hợp truy vấn CSDL MySQL (hoanong_erd_2 — chuẩn 1-1 Tiếng Việt ERD).
Các truy vấn được tách gọn theo nhóm bảng trong backend/repositories/:
  - user_repository.py           : NguoiDung
  - plant_repository.py          : DanhMucGiongCay, GiongCay, GiongTrong, CamNang, ChiTietCamNang
  - promotion_repository.py      : UuDaiMuaGiong, ChiTietUuDaiMuaGiong, TheGiamGia
  - article_review_repository.py : BaiViet, DanhGia
  - order_repository.py          : DonHang, ChiTietDonHang, DiaChiGiaoHang
  - chat_repository.py           : TinNhanHoTro
  - report_repository.py         : Báo cáo doanh thu & tồn kho
"""

from typing import Dict

from backend.repositories.base_repository import *  # noqa: F401, F403
from backend.repositories import (
    UserRepository,
    PlantRepository,
    PromotionRepository,
    ContentRepository,
    OrderRepository,
    ReportRepository,
    ChatRepository,
)


class MySQLDatabase(
    UserRepository,
    PlantRepository,
    PromotionRepository,
    ContentRepository,
    OrderRepository,
    ReportRepository,
    ChatRepository,
):
    """Lớp truy vấn dữ liệu tổng hợp từ MySQL (kế thừa 7 Repository theo từng nhóm nghiệp vụ)."""

    def __init__(self):
        self._review_replies: Dict[int, Dict[str, str]] = {}
        self._article_views: Dict[int, int] = {}


db = MySQLDatabase()
