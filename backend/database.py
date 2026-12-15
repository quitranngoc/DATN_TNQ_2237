"""
Lớp tổng hợp truy vấn CSDL MySQL (hoanong_erd_2 — chuẩn 1-1 Tiếng Việt ERD).
Toàn bộ câu SQL đã được tách gọn theo từng nhóm bảng trong thư mục backend/repositories/:
  - user_repository.py      : NguoiDung
  - plant_repository.py     : DanhMucGiongCay, GiongCay, GiongTrong, CamNang, ChiTietCamNang
  - promotion_repository.py : UuDaiMuaGiong, ChiTietUuDaiMuaGiong, TheGiamGia
  - content_repository.py   : BaiViet, DanhGia
  - order_repository.py     : DonHang, ChiTietDonHang, DiaChiGiaoHang
  - report_repository.py    : Báo cáo doanh thu & tồn kho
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
)


class MySQLDatabase(
    UserRepository,
    PlantRepository,
    PromotionRepository,
    ContentRepository,
    OrderRepository,
    ReportRepository,
):
    """Lớp truy vấn dữ liệu tổng hợp từ MySQL (kế thừa 6 Repository theo từng nhóm nghiệp vụ)."""

    def __init__(self):
        # Bộ đệm nhẹ lưu phản hồi đánh giá và lượt xem bài viết (cột mở rộng nhẹ không ảnh hưởng ERD)
        self._review_replies: Dict[int, Dict[str, str]] = {}
        self._article_views: Dict[int, int] = {}


db = MySQLDatabase()
