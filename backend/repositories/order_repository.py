from backend.repositories.base_repository import *  # noqa: F401, F403

class OrderRepository:
    """Truy vấn DonHang, ChiTietDonHang, DiaChiGiaoHang và trừ/hoàn kho GiongTrong."""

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

    def _fetch_orders(self, where_sql: str = "", params: tuple = ()) -> List[Dict]:
        query = f"""
            SELECT
                dh.maDonHang, dh.maNguoiDung, dh.maDiaChiGiao, dh.maTheGiamGia, dh.ngayDat,
                dh.tongTien, dh.trangThai, dh.phuongThucThanhToan, dh.ghiChu,
                dh.trangThaiTraHang, dh.trangThaiHoanTien, dh.lyDoTraHang,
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
                       NULLIF(TRIM(g.hinhAnh), '') AS hinhAnh,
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
                "maGiongCay": pid,
                "maGiongTrong": it["maGiongTrong"],
                "tenGiongCay": it.get("tenGiongCay") or f"Giống #{pid}",
                "donGia": int(float(it["donGia"])),
                "donVi": "Bầu cây chuẩn F1",
                "soLuong": int(it["soLuong"]),
                "hinhAnh": _resolve_image(it.get("hinhAnh"), fallback_img),
            })

        result = []
        for r in order_rows:
            oid = r["maDonHang"]
            items = items_by_order.get(oid, [])
            subtotal = sum(i["donGia"] * i["soLuong"] for i in items)
            final_total = int(float(r["tongTien"]))
            km = int(r["khuyenMai"]) if r.get("khuyenMai") is not None else 0
            discount = int(subtotal * km / 100) if 0 < km <= 100 else min(km, subtotal)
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
                "maDonHang": f"DH-{oid}",
                "maDonHangSo": oid,
                "maNguoiDung": r["maNguoiDung"],
                "tenNguoiNhan": r.get("tenNguoiNhan") or r.get("userHoTen") or "Khách hàng",
                "soDienThoai": r.get("shipSdt") or r.get("userSdt") or "",
                "diaChi": r.get("shipDiaChi") or r.get("userDiaChi") or "",
                "ghiChu": note_str,
                "phuongThucThanhToan": pm_raw,
                "tamTinh": subtotal,
                "soTienGiam": discount,
                "phiVanChuyen": shipping_fee,
                "tongTien": final_total,
                "trangThai": DB_TO_UI_ORDER_STATUS.get(r["trangThai"], r["trangThai"]),
                "daXacNhanThanhToan": is_paid_flag,
                "daThanhToan": is_paid_flag,
                "daThuTienCod": cod_paid,
                "khachDaXacNhanNhanHang": "[Khách đã xác nhận nhận hàng]" in note_str,
                "trangThaiTraHang": r.get("trangThaiTraHang") or "Khong",
                "trangThaiHoanTien": r.get("trangThaiHoanTien") or "ChuaHoan",
                "lyDoTraHang": r.get("lyDoTraHang") or "",
                "ngayDat": _format_dt(r["ngayDat"]),
                "ngayDatGoc": r["ngayDat"].strftime("%Y-%m-%d %H:%M:%S") if hasattr(r["ngayDat"], "strftime") else str(r["ngayDat"] or ""),
                "chiTietDonHang": items,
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
        uid = customer_id or order_data.maNguoiDung
        active_camp, active_flash_map = self._get_active_flash_sale_map()

        resolved_prices: Dict[int, int] = {}
        flash_used_items: List[tuple] = []
        for item in order_data.chiTietDonHang:
            live_prod = self.get_product_by_id(item.maGiongCay)
            unit_price = int(live_prod["donGia"]) if (live_prod and int(live_prod.get("donGia") or 0) > 0) else int(item.donGia)
            resolved_prices[item.maGiongCay] = unit_price
            item.donGia = unit_price
            if item.maGiongCay in active_flash_map and live_prod and live_prod.get("dangUuDai"):
                flash_used_items.append((active_flash_map[item.maGiongCay]["maUuDai"], item.maGiongCay, int(item.soLuong)))

        subtotal = sum(resolved_prices.get(item.maGiongCay, item.donGia) * item.soLuong for item in order_data.chiTietDonHang)
        coupon_info = self.calculate_coupon_discount(order_data.maGiamGia, subtotal)
        discount = coupon_info["soTienGiam"] if coupon_info["hopLe"] else 0
        coupon_id = coupon_info["maTheGiamGia"] if coupon_info["hopLe"] else None

        is_freeship = subtotal >= 300000 or (order_data.maGiamGia and "FREESHIP" in order_data.maGiamGia.upper())
        shipping_fee = 0 if is_freeship else 30000
        final_total = max(0, subtotal - discount + shipping_fee)

        pm = order_data.phuongThucThanhToan
        initial_status = "ChoXacNhan"
        if pm in ("BANK_QR", "ChuyenKhoan", "VietQR", "MoMo"):
            pm = "ChuyenKhoan"

        with db_cursor(commit=True) as cur:
            if uid:
                cur.execute("SELECT maNguoiDung FROM NguoiDung WHERE maNguoiDung = %s", (uid,))
                if not cur.fetchone():
                    uid = _resolve_default_user_id(cur, "KhachHang")
            else:
                uid = _resolve_default_user_id(cur, "KhachHang")

            cur.execute(
                """
                INSERT INTO DonHang (maNguoiDung, maDiaChiGiao, maTheGiamGia, ngayDat, tongTien, trangThai, phuongThucThanhToan, ghiChu)
                VALUES (%s, NULL, %s, NOW(), %s, %s, %s, %s)
                """,
                (uid, coupon_id, final_total, initial_status, pm, order_data.ghiChu or ""),
            )
            new_order_id = cur.lastrowid

            cur.execute(
                """
                INSERT INTO DiaChiGiaoHang (maDonHang, diaChi, soDienThoai, tenNguoiNhan)
                VALUES (%s, %s, %s, %s)
                """,
                (new_order_id, order_data.diaChi, order_data.soDienThoai, order_data.tenNguoiNhan),
            )
            new_addr_id = cur.lastrowid

            cur.execute(
                "UPDATE DonHang SET maDiaChiGiao = %s WHERE maDonHang = %s",
                (new_addr_id, new_order_id),
            )

            for item in order_data.chiTietDonHang:
                allocations = self._deduct_product_stock(cur, item.maGiongCay, item.soLuong, strict=True)
                unit_p = resolved_prices.get(item.maGiongCay, item.donGia)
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

        order_code = f"DH-{new_order_id}"
        saved = self.get_order(order_code)
        return OrderResponse(
            maDonHang=order_code,
            maDonHangSo=new_order_id,
            maNguoiDung=uid,
            tenNguoiNhan=order_data.tenNguoiNhan,
            soDienThoai=order_data.soDienThoai,
            diaChi=order_data.diaChi,
            ghiChu=order_data.ghiChu,
            phuongThucThanhToan=pm,
            tamTinh=subtotal,
            soTienGiam=discount,
            phiVanChuyen=shipping_fee,
            tongTien=final_total,
            trangThai=saved["trangThai"] if saved else "Chờ xử lý",
            ngayDat=saved["ngayDat"] if saved else datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
            ngayDatGoc=saved.get("ngayDatGoc") if saved else datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            chiTietDonHang=order_data.chiTietDonHang,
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

            existing_note = existing.get("ghiChu") or ""
            both_confirmed = existing["trangThai"] == "HoanThanh" and "[Khách đã xác nhận nhận hàng]" in existing_note
            if both_confirmed and db_status != "HoanThanh":
                raise ValueError(
                    "Đơn hàng đã giao thành công và khách hàng đã xác nhận nhận hàng, không thể hủy hoặc chuyển ngược trạng thái!"
                )
            if existing["trangThai"] == "HoanThanh" and db_status == "DaHuy":
                raise ValueError("Đơn hàng đã giao thành công, không thể hủy đơn!")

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
                if it.get("maGiongCay"):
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

    def request_order_return(self, order_id: str, customer_id: int, ly_do: str) -> Dict[str, Any]:
        """Khách hàng gửi yêu cầu trả hàng / hoàn tiền sau khi đơn đã giao thành công và khách đã xác nhận nhận hàng."""
        oid = _parse_order_id(order_id)
        if oid is None:
            return {"ok": False, "error": "Mã đơn hàng không hợp lệ", "code": 404}
        clean_reason = (ly_do or "").strip()[:500]
        if len(clean_reason) < 3:
            return {"ok": False, "error": "Vui lòng nhập lý do trả hàng (ít nhất 3 ký tự)", "code": 400}
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT maNguoiDung, trangThai, ghiChu, trangThaiTraHang FROM DonHang WHERE maDonHang = %s",
                (oid,),
            )
            row = cur.fetchone()
            if not row:
                return {"ok": False, "error": "Không tìm thấy đơn hàng", "code": 404}
            if int(row["maNguoiDung"]) != int(customer_id):
                return {"ok": False, "error": "Đơn hàng này không thuộc tài khoản của bạn", "code": 403}
            note = row.get("ghiChu") or ""
            if row["trangThai"] != "HoanThanh" or "[Khách đã xác nhận nhận hàng]" not in note:
                return {
                    "ok": False,
                    "error": "Chỉ có thể yêu cầu trả hàng / hoàn tiền sau khi đơn đã giao thành công và bạn đã xác nhận nhận hàng!",
                    "code": 400,
                }
            if (row.get("trangThaiTraHang") or "Khong") != "Khong":
                return {"ok": False, "error": "Đơn hàng này đã gửi yêu cầu trả hàng trước đó", "code": 400}
            cur.execute(
                """
                UPDATE DonHang
                SET trangThaiTraHang = 'YeuCauTraHang',
                    trangThaiHoanTien = 'ChuaHoan',
                    lyDoTraHang = %s
                WHERE maDonHang = %s
                """,
                (clean_reason, oid),
            )
        return {"ok": True, "order": self.get_order(f"DH-{oid}")}

    def update_order_return_status(
        self,
        order_id: str,
        trang_thai_tra_hang: Optional[str] = None,
        trang_thai_hoan_tien: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Nhân viên bán hàng cập nhật trạng thái đã nhận hàng hoàn và trạng thái đã/chưa hoàn tiền.
        Khi ĐÃ nhận được đơn hoàn trả (DaNhanHangHoan) VÀ ĐÃ hoàn tiền (DaHoan):
        -> Tự động chuyển DonHang.trangThai = 'DaHuy' và hoàn trả số lượng giống về lại GiongTrong.
        """
        oid = _parse_order_id(order_id)
        if oid is None:
            return {"ok": False, "error": "Mã đơn hàng không hợp lệ", "code": 404}
        restored_stock = False
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT trangThai, trangThaiTraHang, trangThaiHoanTien FROM DonHang WHERE maDonHang = %s FOR UPDATE",
                (oid,),
            )
            row = cur.fetchone()
            if not row:
                return {"ok": False, "error": "Không tìm thấy đơn hàng", "code": 404}
            cur_status = row.get("trangThai") or ""
            cur_ret = row.get("trangThaiTraHang") or "Khong"
            cur_refund = row.get("trangThaiHoanTien") or "ChuaHoan"
            if cur_ret == "Khong":
                return {"ok": False, "error": "Đơn hàng này chưa có yêu cầu trả hàng từ khách hàng", "code": 400}

            if cur_status == "DaHuy" and cur_ret == "DaNhanHangHoan" and cur_refund == "DaHoan":
                return {
                    "ok": False,
                    "error": "Đơn hoàn trả này đã hoàn tất hoàn tiền, hủy đơn và hoàn kho trước đó — không thể thay đổi lại!",
                    "code": 400,
                }

            next_ret = cur_ret
            if trang_thai_tra_hang is not None:
                if trang_thai_tra_hang not in ("YeuCauTraHang", "DaNhanHangHoan"):
                    return {"ok": False, "error": "Trạng thái trả hàng không hợp lệ", "code": 400}
                next_ret = trang_thai_tra_hang

            next_refund = cur_refund
            if trang_thai_hoan_tien is not None:
                if trang_thai_hoan_tien not in ("ChuaHoan", "DaHoan"):
                    return {"ok": False, "error": "Trạng thái hoàn tiền không hợp lệ", "code": 400}
                next_refund = trang_thai_hoan_tien

            next_status = cur_status
            if next_ret == "DaNhanHangHoan" and next_refund == "DaHoan" and cur_status != "DaHuy":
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
                    if it.get("maGiongTrong"):
                        self._restore_batch_stock(cur, int(it["maGiongTrong"]), int(it["soLuong"]))
                    if it.get("maGiongCay"):
                        cur.execute(
                            "UPDATE ChiTietUuDaiMuaGiong SET soLuongDaBan = GREATEST(0, soLuongDaBan - %s) WHERE maGiongCay = %s",
                            (int(it["soLuong"]), int(it["maGiongCay"])),
                        )
                next_status = "DaHuy"
                restored_stock = True

            cur.execute(
                """
                UPDATE DonHang
                SET trangThai = %s, trangThaiTraHang = %s, trangThaiHoanTien = %s
                WHERE maDonHang = %s
                """,
                (next_status, next_ret, next_refund, oid),
            )
        return {"ok": True, "order": self.get_order(f"DH-{oid}"), "daHoanKho": restored_stock}

    def get_customer_review_quota(self, customer_id: int, product_id: int) -> Dict[str, Any]:
        """Tính hạn mức đánh giá của khách cho 1 giống cây: mỗi đơn đã xác nhận nhận hàng = 1 lượt đánh giá."""
        orders = self.get_orders_by_customer(customer_id)
        purchased_count = sum(
            1
            for o in orders
            if o.get("trangThai") == "Giao thành công"
            and o.get("khachDaXacNhanNhanHang")
            and any(int(it["maGiongCay"]) == int(product_id) for it in o.get("chiTietDonHang", []))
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
            "soLuotDaMua": purchased_count,
            "soLuotDaDanhGia": reviewed_count,
            "soLuotConLai": remaining,
            "coTheDanhGia": remaining > 0,
        }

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
                if it.get("maGiongCay"):
                    cur.execute(
                        "UPDATE ChiTietUuDaiMuaGiong SET soLuongDaBan = GREATEST(0, soLuongDaBan - %s) WHERE maGiongCay = %s",
                        (int(it["soLuong"]), int(it["maGiongCay"])),
                    )

            cur.execute(
                "UPDATE DonHang SET trangThai = 'DaHuy' WHERE maDonHang = %s AND trangThai IN ('ChoThanhToan', 'ChoXacNhan')",
                (oid,),
            )
        return self.get_order(f"DH-{oid}")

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

