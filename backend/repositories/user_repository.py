from backend.repositories.base_repository import *  # noqa: F401, F403


class UserRepository:
    """Truy vấn bảng NguoiDung: đăng nhập, đăng ký, Google OAuth, hồ sơ và phân quyền."""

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

            from backend.services.auth_service import hash_password
            cur.execute(
                """
                INSERT INTO NguoiDung (vaiTro, hoTen, email, matKhau, soDienThoai, diaChi, trangThai)
                VALUES ('NhanVienBanHang', %s, %s, %s, %s, %s, 'HoatDong')
                """,
                (
                    "Nhân viên bán hàng",
                    sales_email,
                    hash_password("123"),
                    phone_to_use,
                    "80 Nguyễn Văn Linh, Hải Châu, Đà Nẵng",
                ),
            )
            new_id = cur.lastrowid
        return {"created": True, "maNguoiDung": new_id, "email": sales_email}

    def _row_to_user(self, r: Dict) -> Dict:
        email = r.get("email") or ""
        ten_dang_nhap = email.split("@")[0] if "@" in email else f"user{r['maNguoiDung']}"
        return {
            "maNguoiDung": r["maNguoiDung"],
            "tenDangNhap": ten_dang_nhap,
            "hoTen": r["hoTen"],
            "email": email,
            "soDienThoai": r.get("soDienThoai") or "",
            "diaChi": r.get("diaChi") or "",
            "vaiTro": _map_db_role_to_app(r["vaiTro"], email),
            "vaiTroDb": r["vaiTro"],
            "trangThai": "BiKhoa" if r.get("trangThai") in ("BiKhoa", "blocked") else "HoatDong",
            "ngaySinh": _format_dt(r.get("ngaySinh")) or "",
        }

    def get_all_users(self, role: Optional[str] = None) -> List[Dict]:
        with db_cursor() as cur:
            cur.execute("SELECT * FROM NguoiDung ORDER BY maNguoiDung ASC")
            rows = cur.fetchall()
        users = [self._row_to_user(r) for r in rows]
        if role:
            users = [u for u in users if u["vaiTro"] == role]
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
        from backend.services.auth_service import verify_password

        row = self.find_user_row_by_identifier(identifier)
        if not row:
            return None

        stored = row.get("matKhau") or ""
        valid = verify_password(password, stored, demo_bcrypt_hash=LARAVEL_DEMO_BCRYPT)
        return self._row_to_user(row) if valid else None

    def register_user(self, payload: Any) -> Dict:
        from backend.services.auth_service import hash_password

        email_clean = (payload.email or "").strip().lower()
        phone_clean = (payload.soDienThoai or "").strip()
        full_name_clean = (payload.hoTen or "").strip()
        raw_pw = str(payload.matKhau or "")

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
                    (payload.diaChi or "").strip(),
                ),
            )
            new_id = cur.lastrowid
        return self.get_user_by_id(new_id)  # type: ignore

    def admin_create_user(self, payload: Any) -> Dict:
        from backend.services.auth_service import hash_password

        role_map = {
            "customer": "KhachHang",
            "sales": "NhanVienBanHang",
            "guide": "NhanVienCanhTac",
            "admin": "QuanTriVien",
            "KhachHang": "KhachHang",
            "NhanVienBanHang": "NhanVienBanHang",
            "NhanVienCanhTac": "NhanVienCanhTac",
            "QuanTriVien": "QuanTriVien",
        }
        db_role = role_map.get((getattr(payload, "vaiTro", "") or "").strip())
        if not db_role:
            raise ValueError("Vai trò không hợp lệ! Chỉ hỗ trợ: Khách hàng, NV Bán hàng, NV Canh tác, Quản trị viên.")

        email_clean = (payload.email or "").strip().lower()
        phone_clean = (payload.soDienThoai or "").strip()
        full_name_clean = (payload.hoTen or "").strip()
        raw_pw = str(payload.matKhau or "")

        if len(full_name_clean) < 2:
            raise ValueError("Họ và tên phải có ít nhất 2 ký tự")
        if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
            raise ValueError("Địa chỉ email không đúng định dạng")
        if len(raw_pw) < 6:
            raise ValueError("Mật khẩu phải có tối thiểu 6 ký tự")
        if phone_clean and len(re.sub(r"\D", "", phone_clean)) < 9:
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
                    raise ValueError("Địa chỉ email này đã tồn tại trong hệ thống")
                raise ValueError("Số điện thoại này đã được sử dụng cho tài khoản khác")

            cur.execute(
                """
                INSERT INTO NguoiDung (vaiTro, hoTen, email, matKhau, soDienThoai, diaChi, trangThai)
                VALUES (%s, %s, %s, %s, %s, %s, 'HoatDong')
                """,
                (
                    db_role,
                    full_name_clean,
                    email_clean,
                    hashed_pw,
                    phone_clean or None,
                    (payload.diaChi or "").strip(),
                ),
            )
            new_id = cur.lastrowid
        return self.get_user_by_id(new_id)  # type: ignore

    def change_user_password(self, user_id: int, current_password: str, new_password: str) -> bool:
        from backend.services.auth_service import hash_password, verify_password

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
        from backend.services.auth_service import hash_password

        if len(new_password or "") < 6:
            raise ValueError("Mật khẩu mới phải có tối thiểu 6 ký tự")
        with db_cursor(commit=True) as cur:
            cur.execute("UPDATE NguoiDung SET matKhau = %s WHERE maNguoiDung = %s", (hash_password(new_password), user_id))
            if cur.rowcount == 0:
                raise ValueError("Không tìm thấy tài khoản cần đặt lại mật khẩu")
        return True

    def find_or_create_google_user(self, email: str, full_name: str) -> Dict:
        import secrets
        from backend.services.auth_service import hash_password

        email_clean = (email or "").strip().lower()
        name_clean = (full_name or email_clean.split("@")[0]).strip()
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT * FROM NguoiDung WHERE LOWER(email) = %s LIMIT 1", (email_clean,))
            existing = cur.fetchone()
            if existing:
                user_dict = self._row_to_user(existing)
                if user_dict.get("trangThai") == "BiKhoa":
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
        return self.get_user_by_id(new_id)  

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
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM TinNhanHoTro WHERE maKhachHang = %s OR maNguoiGui = %s",
                (user_id, user_id),
            )
            chat_cnt = int(cur.fetchone()["cnt"] or 0)

            reasons = []
            if ord_cnt > 0:
                reasons.append(f"{ord_cnt} đơn hàng")
            if rev_cnt > 0:
                reasons.append(f"{rev_cnt} đánh giá")
            if art_cnt > 0:
                reasons.append(f"{art_cnt} bài viết")
            if chat_cnt > 0:
                reasons.append(f"{chat_cnt} tin nhắn hỗ trợ")
            if reasons:
                raise ValueError(
                    f"Không thể xóa tài khoản '{row['hoTen']}' vì đang gắn với {', '.join(reasons)} trong lịch sử hệ thống. Hãy dùng chức năng Khóa tài khoản để vô hiệu hóa thay thế!"
                )

            cur.execute("UPDATE NhatKyTuDong SET maNguoiThucHien = NULL WHERE maNguoiThucHien = %s", (user_id,))
            cur.execute("UPDATE CauHinhTuDong SET maNguoiCapNhat = NULL WHERE maNguoiCapNhat = %s", (user_id,))
            cur.execute("DELETE FROM NguoiDung WHERE maNguoiDung = %s", (user_id,))
            return row["hoTen"]

    def update_user_profile(self, user_id: int, payload: Any) -> Optional[Dict]:
        fields = []
        params: List[Any] = []
        email_clean = (payload.email or "").strip().lower() if payload.email else ""
        phone_clean = (payload.soDienThoai or "").strip() if payload.soDienThoai else ""

        if email_clean and ("@" not in email_clean or "." not in email_clean.split("@")[-1]):
            raise ValueError("Địa chỉ email không đúng định dạng!")
        if phone_clean and len(re.sub(r"\D", "", phone_clean)) < 9:
            raise ValueError("Số điện thoại phải có ít nhất 9 chữ số!")

        with db_cursor(commit=True) as cur:
            if email_clean:
                cur.execute(
                    "SELECT maNguoiDung FROM NguoiDung WHERE LOWER(email) = %s AND maNguoiDung <> %s LIMIT 1",
                    (email_clean, user_id),
                )
                if cur.fetchone():
                    raise ValueError("Địa chỉ email này đã được sử dụng bởi tài khoản khác!")
            if phone_clean:
                cur.execute(
                    "SELECT maNguoiDung FROM NguoiDung WHERE soDienThoai = %s AND maNguoiDung <> %s LIMIT 1",
                    (phone_clean, user_id),
                )
                if cur.fetchone():
                    raise ValueError("Số điện thoại này đã được sử dụng bởi tài khoản khác!")

            if payload.hoTen and payload.hoTen.strip():
                fields.append("hoTen = %s")
                params.append(payload.hoTen.strip())
            if email_clean:
                fields.append("email = %s")
                params.append(email_clean)
            if payload.soDienThoai is not None:
                fields.append("soDienThoai = %s")
                params.append(phone_clean or None)
            if payload.diaChi is not None:
                fields.append("diaChi = %s")
                params.append(payload.diaChi.strip())

            if fields:
                params.append(user_id)
                cur.execute(f"UPDATE NguoiDung SET {', '.join(fields)} WHERE maNguoiDung = %s", params)

        return self.get_user_by_id(user_id)

