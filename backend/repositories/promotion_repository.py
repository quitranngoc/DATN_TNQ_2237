from backend.repositories.base_repository import *  # noqa: F401, F403


class PromotionRepository:
    """Truy vấn UuDaiMuaGiong, ChiTietUuDaiMuaGiong và TheGiamGia."""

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
                "maUuDai": int(camp["maUuDai"]),
                "phanTramGiam": int(r["phanTramGiam"]),
                "soLuongUuDai": int(r["soLuongUuDai"]),
                "soLuongDaBan": int(r["soLuongDaBan"]),
                "ngayKetThuc": end_iso,
            }
        return camp, fmap

    def get_flash_sale_campaign(self, include_inactive: bool = False) -> Dict:
        camp = self._get_primary_campaign_row()
        if not camp:
            return {
                "maUuDai": None,
                "tenChuongTrinh": "GIỜ VÀNG CÂY GIỐNG CHUẨN F1",
                "moTa": "",
                "ngayBatDau": "",
                "ngayKetThuc": "",
                "ngayBatDauIso": "",
                "ngayKetThucIso": "",
                "trangThai": "TamDung",
                "dangHoatDong": False,
                "daHetHan": False,
                "sapDienRa": False,
                "soGiayConLai": 0,
                "danhSachSanPham": [],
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

        all_prods = {p["maGiongCay"]: p for p in self.get_all_products()}
        items = []
        for d in detail_rows:
            pid = int(d["maGiongCay"])
            prod = all_prods.get(pid)
            if not prod:
                continue
            pct = int(d["phanTramGiam"])
            quota = int(d["soLuongUuDai"])
            sold = int(d["soLuongDaBan"])
            base_price = int(prod.get("giaGoc") or prod.get("donGia") or 0)
            sale_price = self._calc_discounted_price(base_price, pct)
            stock = int(prod.get("soLuongTon") or 0)
            quota_left = max(0, quota - sold)
            item_active = is_active and stock > 0 and quota_left > 0 and base_price > 0
            if not include_inactive and not is_active:
                continue
            items.append({
                "maChiTiet": int(d["maChiTiet"]),
                "maGiongCay": pid,
                "tenGiongCay": prod["tenGiongCay"],
                "tenDanhMuc": prod.get("tenDanhMuc") or "",
                "hinhAnh": prod["hinhAnh"],
                "giaGoc": base_price,
                "giaUuDai": sale_price,
                "donGia": sale_price if item_active else base_price,
                "phanTramGiam": pct,
                "soLuongUuDai": quota,
                "soLuongDaBan": sold,
                "soLuongConLai": quota_left,
                "soLuongTon": stock,
                "dangApDung": item_active,
            })

        return {
            "maUuDai": int(camp["maUuDai"]),
            "tenChuongTrinh": camp["tenChuongTrinh"],
            "moTa": camp.get("moTa") or "",
            "ngayBatDau": start_dt.strftime("%Y-%m-%dT%H:%M") if start_dt else "",
            "ngayKetThuc": end_dt.strftime("%Y-%m-%dT%H:%M") if end_dt else "",
            "ngayBatDauIso": start_dt.strftime("%Y-%m-%dT%H:%M:%S") if start_dt else "",
            "ngayKetThucIso": end_dt.strftime("%Y-%m-%dT%H:%M:%S") if end_dt else "",
            "trangThai": camp.get("trangThai") or "TamDung",
            "dangHoatDong": is_active,
            "daHetHan": bool(end_dt and now_dt > end_dt),
            "sapDienRa": bool(start_dt and now_dt < start_dt),
            "soGiayConLai": remaining_sec,
            "danhSachSanPham": items,
        }

    def update_flash_sale_campaign(self, payload) -> Dict:
        camp = self._get_primary_campaign_row()
        start_dt = self._parse_dt_input(payload.ngayBatDau)
        end_dt = self._parse_dt_input(payload.ngayKetThuc)
        if end_dt <= start_dt:
            raise ValueError("Thời gian kết thúc phải lớn hơn thời gian bắt đầu!")
        status_val = "DangDienRa" if payload.trangThai == "DangDienRa" else "TamDung"
        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                UPDATE UuDaiMuaGiong
                SET tenChuongTrinh = %s, moTa = %s, ngayBatDau = %s, ngayKetThuc = %s, trangThai = %s
                WHERE maUuDai = %s
                """,
                (
                    payload.tenChuongTrinh.strip(),
                    (payload.moTa or "").strip(),
                    start_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    end_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    status_val,
                    camp["maUuDai"],
                ),
            )
        return self.get_flash_sale_campaign(include_inactive=True)

    def upsert_flash_sale_item(self, payload) -> Dict:
        camp = self._get_primary_campaign_row()
        prod = self.get_product_by_id(int(payload.maGiongCay))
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
                (camp["maUuDai"], int(payload.maGiongCay), int(payload.phanTramGiam), int(payload.soLuongUuDai)),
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
                "maTheGiamGia": r["maTheGiamGia"],
                "maGiamGia": r["maGiamGia"],
                "khuyenMai": km,
                "phanTramGiam": km if is_percent else 0,
                "giamToiDa": 100000 if is_percent else km,
                "donToiThieu": min_order,
                "soLuong": qty,
                "dangHoatDong": qty > 0,
                "moTa": r.get("moTa") or (f"Giảm {km}%" if is_percent else f"Giảm {km:,}đ"),
            })
        return result

    def calculate_coupon_discount(self, code: Optional[str], subtotal: int) -> Dict:
        self.ensure_coupon_schema()
        if not code:
            return {"hopLe": False, "maGiamGia": "", "soTienGiam": 0, "maTheGiamGia": None, "thongBao": ""}
        code_upper = code.strip().upper()
        with db_cursor() as cur:
            cur.execute("SELECT * FROM TheGiamGia WHERE UPPER(maGiamGia) = %s LIMIT 1", (code_upper,))
            row = cur.fetchone()
        if not row:
            return {
                "hopLe": False,
                "maGiamGia": code_upper,
                "soTienGiam": 0,
                "maTheGiamGia": None,
                "thongBao": "Mã giảm giá không tồn tại. Thử: HOANONG10, VUONXANH20, FREESHIP15",
            }
        if int(row["soLuong"]) <= 0:
            return {
                "hopLe": False,
                "maGiamGia": code_upper,
                "soTienGiam": 0,
                "maTheGiamGia": None,
                "thongBao": f"Mã giảm giá {code_upper} đã hết lượt sử dụng",
            }
        min_order = max(0, int(row.get("donToiThieu") or 0))
        if min_order > 0 and subtotal < min_order:
            missing = min_order - subtotal
            return {
                "hopLe": False,
                "maGiamGia": row["maGiamGia"],
                "soTienGiam": 0,
                "maTheGiamGia": None,
                "thongBao": f"Đơn hàng từ {min_order:,}đ trở lên mới dùng được mã {row['maGiamGia']} (cần mua thêm {missing:,}đ)".replace(",", "."),
            }
        km = int(row["khuyenMai"])
        discount = int(subtotal * km / 100) if km <= 100 else min(km, subtotal)
        return {
            "hopLe": True,
            "maGiamGia": row["maGiamGia"],
            "soTienGiam": discount,
            "maTheGiamGia": row["maTheGiamGia"],
            "thongBao": f"Áp dụng {row['maGiamGia']} thành công! {row.get('moTa') or f'Giảm {discount:,}đ'}",
        }

    def save_coupon(self, payload: Any) -> Dict:
        self.ensure_coupon_schema()
        code_upper = payload.maGiamGia.strip().upper()
        if payload.phanTramGiam > 0 and payload.giamToiDa <= 100:
            km = min(payload.phanTramGiam, 100)
        elif payload.giamToiDa > 100:
            km = payload.giamToiDa
        else:
            km = max(payload.phanTramGiam, 1)
        qty = payload.soLuong if payload.dangHoatDong else 0
        min_order = max(0, int(getattr(payload, "donToiThieu", 0) or 0))
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maTheGiamGia FROM TheGiamGia WHERE UPPER(maGiamGia) = %s", (code_upper,))
            existing = cur.fetchone()
            if existing:
                cur.execute(
                    "UPDATE TheGiamGia SET soLuong = %s, khuyenMai = %s, donToiThieu = %s, moTa = %s WHERE maTheGiamGia = %s",
                    (qty, km, min_order, payload.moTa, existing["maTheGiamGia"]),
                )
            else:
                cur.execute(
                    "INSERT INTO TheGiamGia (maGiamGia, soLuong, khuyenMai, donToiThieu, moTa) VALUES (%s, %s, %s, %s, %s)",
                    (code_upper, qty, km, min_order, payload.moTa),
                )
        for c in self.get_coupons():
            if c["maGiamGia"].upper() == code_upper:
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
        return {"maGiamGia": code_upper, "dangHoatDong": new_qty > 0, "soLuong": new_qty}

