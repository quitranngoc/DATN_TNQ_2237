from backend.repositories.base_repository import *  # noqa: F401, F403


def _normalize_chat_role(role: Optional[str]) -> str:
    raw = (role or "").strip()
    low = raw.lower()
    if low in ("khachhang", "customer"):
        return "KhachHang"
    if low in ("nhanvienbanhang", "sales"):
        return "NhanVienBanHang"
    if low in ("quantrivien", "admin"):
        return "QuanTriVien"
    return "KhachHang"


class ChatRepository:
    """Truy vấn tin nhắn hỗ trợ 2 chiều (TinNhanHoTro) giữa Khách hàng và Nhân viên bán hàng."""

    def get_chat_threads(self) -> List[Dict[str, Any]]:
        """Danh sách cuộc trò chuyện của khách hàng (sắp xếp theo tin nhắn mới nhất) cho NV Bán hàng / Admin."""
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT
                    t.maKhachHang,
                    u.hoTen AS tenKhachHang,
                    u.soDienThoai,
                    u.email,
                    t.maTinNhan AS maTinNhanCuoi,
                    t.noiDung AS tinNhanCuoi,
                    t.vaiTroGui AS vaiTroGuiCuoi,
                    t.maDonHang AS maDonHangCuoi,
                    t.ngayGui AS ngayGuiCuoi,
                    (
                        SELECT COUNT(*)
                        FROM TinNhanHoTro t2
                        WHERE t2.maKhachHang = t.maKhachHang
                          AND t2.vaiTroGui = 'KhachHang'
                          AND t2.daDoc = 0
                    ) AS soTinChuaDoc
                FROM TinNhanHoTro t
                JOIN (
                    SELECT maKhachHang, MAX(maTinNhan) AS maxId
                    FROM TinNhanHoTro
                    GROUP BY maKhachHang
                ) latest ON t.maTinNhan = latest.maxId
                JOIN NguoiDung u ON t.maKhachHang = u.maNguoiDung
                ORDER BY t.maTinNhan DESC
                """
            )
            rows = cur.fetchall()

        return [
            {
                "maKhachHang": int(r["maKhachHang"]),
                "tenKhachHang": r.get("tenKhachHang") or f"Khách #{r['maKhachHang']}",
                "soDienThoai": r.get("soDienThoai") or "",
                "email": r.get("email") or "",
                "tinNhanCuoi": r.get("tinNhanCuoi") or "",
                "vaiTroGuiCuoi": _normalize_chat_role(r.get("vaiTroGuiCuoi")),
                "maDonHangCuoi": f"DH-{r['maDonHangCuoi']}" if r.get("maDonHangCuoi") else None,
                "ngayGuiCuoi": _format_dt(r.get("ngayGuiCuoi")),
                "soTinChuaDoc": int(r.get("soTinChuaDoc") or 0),
            }
            for r in rows
        ]

    def get_chat_messages(
        self,
        ma_khach_hang: int,
        viewer_role: Optional[str] = None,
        limit: int = 120,
    ) -> List[Dict[str, Any]]:
        """Lấy lịch sử tin nhắn của 1 khách hàng và tự động đánh dấu đã đọc phía người đối diện."""
        safe_limit = max(1, min(300, int(limit or 120)))

        if viewer_role:
            role_norm = _normalize_chat_role(viewer_role)
            with db_cursor(commit=True) as cur:
                if role_norm == "KhachHang":
                    cur.execute(
                        "UPDATE TinNhanHoTro SET daDoc = 1 WHERE maKhachHang = %s AND vaiTroGui <> 'KhachHang' AND daDoc = 0",
                        (ma_khach_hang,),
                    )
                else:
                    cur.execute(
                        "UPDATE TinNhanHoTro SET daDoc = 1 WHERE maKhachHang = %s AND vaiTroGui = 'KhachHang' AND daDoc = 0",
                        (ma_khach_hang,),
                    )

        with db_cursor() as cur:
            cur.execute(
                """
                SELECT * FROM (
                    SELECT t.maTinNhan, t.maKhachHang, t.maNguoiGui, t.vaiTroGui,
                           t.maDonHang, t.noiDung, t.daDoc, t.ngayGui,
                           u.hoTen AS tenNguoiGui
                    FROM TinNhanHoTro t
                    LEFT JOIN NguoiDung u ON t.maNguoiGui = u.maNguoiDung
                    WHERE t.maKhachHang = %s
                    ORDER BY t.maTinNhan DESC
                    LIMIT %s
                ) sub
                ORDER BY sub.maTinNhan ASC
                """,
                (ma_khach_hang, safe_limit),
            )
            rows = cur.fetchall()

        return [
            {
                "maTinNhan": int(r["maTinNhan"]),
                "maKhachHang": int(r["maKhachHang"]),
                "maNguoiGui": int(r["maNguoiGui"]),
                "tenNguoiGui": r.get("tenNguoiGui") or ("Người bán" if _normalize_chat_role(r.get("vaiTroGui")) != "KhachHang" else "Khách hàng"),
                "vaiTroGui": _normalize_chat_role(r.get("vaiTroGui")),
                "maDonHang": f"DH-{r['maDonHang']}" if r.get("maDonHang") else None,
                "noiDung": r.get("noiDung") or "",
                "daDoc": bool(r.get("daDoc")),
                "ngayGui": _format_dt(r.get("ngayGui")),
            }
            for r in rows
        ]

    def get_unread_chat_count(self, viewer_role: str = "KhachHang", ma_khach_hang: Optional[int] = None) -> int:
        role_norm = _normalize_chat_role(viewer_role)
        with db_cursor() as cur:
            if role_norm == "KhachHang":
                if not ma_khach_hang:
                    return 0
                cur.execute(
                    "SELECT COUNT(*) AS cnt FROM TinNhanHoTro WHERE maKhachHang = %s AND vaiTroGui <> 'KhachHang' AND daDoc = 0",
                    (ma_khach_hang,),
                )
            else:
                cur.execute(
                    "SELECT COUNT(*) AS cnt FROM TinNhanHoTro WHERE vaiTroGui = 'KhachHang' AND daDoc = 0"
                )
            row = cur.fetchone()
        return int((row or {}).get("cnt") or 0)

    def send_chat_message(
        self,
        ma_khach_hang: int,
        ma_nguoi_gui: int,
        vai_tro_gui: str,
        noi_dung: str,
        ma_don_hang: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Gửi tin nhắn mới và lưu vào bảng TinNhanHoTro."""
        clean_text = (noi_dung or "").strip()
        if not clean_text:
            raise ValueError("Nội dung tin nhắn không được để trống")
        role_norm = _normalize_chat_role(vai_tro_gui)
        oid = _parse_order_id(ma_don_hang) if ma_don_hang else None

        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO TinNhanHoTro (maKhachHang, maNguoiGui, vaiTroGui, maDonHang, noiDung, daDoc, ngayGui)
                VALUES (%s, %s, %s, %s, %s, 0, NOW())
                """,
                (int(ma_khach_hang), int(ma_nguoi_gui), role_norm, oid, clean_text[:2000]),
            )
            new_id = cur.lastrowid
            cur.execute(
                """
                SELECT t.maTinNhan, t.maKhachHang, t.maNguoiGui, t.vaiTroGui,
                       t.maDonHang, t.noiDung, t.daDoc, t.ngayGui,
                       u.hoTen AS tenNguoiGui
                FROM TinNhanHoTro t
                LEFT JOIN NguoiDung u ON t.maNguoiGui = u.maNguoiDung
                WHERE t.maTinNhan = %s
                """,
                (new_id,),
            )
            r = cur.fetchone()

        return {
            "maTinNhan": int(r["maTinNhan"]),
            "maKhachHang": int(r["maKhachHang"]),
            "maNguoiGui": int(r["maNguoiGui"]),
            "tenNguoiGui": r.get("tenNguoiGui") or ("Người bán" if role_norm != "KhachHang" else "Khách hàng"),
            "vaiTroGui": _normalize_chat_role(r.get("vaiTroGui")),
            "maDonHang": f"DH-{r['maDonHang']}" if r.get("maDonHang") else None,
            "noiDung": r.get("noiDung") or clean_text,
            "daDoc": bool(r.get("daDoc")),
            "ngayGui": _format_dt(r.get("ngayGui")),
        }
