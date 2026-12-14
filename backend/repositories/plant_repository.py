from backend.repositories.common import *  # noqa: F401, F403


class PlantRepository:
    """Truy vấn DanhMucGiongCay, GiongCay, GiongTrong, CamNang và ChiTietCamNang."""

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

        result = [{"maDanhMuc": "all", "tenDanhMuc": "Tất cả giống cây", "tenDanhMucCayGiong": "", "moTa": "", "soLuongGiong": 0}]
        for r in rows:
            cat_id = r["maDanhMuc"]
            result.append({
                "maDanhMuc": cat_id,
                "tenDanhMuc": r["tenDanhMuc"],
                "tenDanhMucCayGiong": r.get("tenDanhMucCayGiong") or "",
                "moTa": r.get("moTa") or "",
                "soLuongGiong": int(r.get("plantCnt") or 0),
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
            "maDanhMuc": new_id,
            "tenDanhMuc": clean_name,
            "tenDanhMucCayGiong": (sub_name or clean_name).strip(),
            "moTa": (description or f"Danh mục {clean_name}").strip(),
            "soLuongGiong": 0,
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
            "maDanhMuc": cid,
            "tenDanhMuc": clean_name,
            "tenDanhMucCayGiong": new_sub,
            "moTa": new_desc,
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
                g.tenTiengAnh, g.tenKhoaHoc, g.nguonDuLieu, g.maNguonDuLieu, g.trangThaiDongBo,
                g.chuKySong, g.anhSang, g.nhuCauNuoc, g.doPhDat, g.luuYDocTinh,
                g.duongDanThongSo, g.duongDanCamNang,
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
            fs_pct = int(fs_info["phanTramGiam"])
            price = self._calc_discounted_price(base_price, fs_pct)
            orig_price = base_price
            fs_sold = int(fs_info.get("soLuongDaBan") or 0)
            fs_total = int(fs_info.get("soLuongUuDai") or 0)
            fs_end = fs_info.get("ngayKetThuc")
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
            "maGiongCay": pid,
            "tenGiongCay": r["tenGiongCay"],
            "maDanhMuc": str(cat_id),
            "tenDanhMuc": r.get("tenDanhMuc") or "Giống cây trồng",
            "donGia": price,
            "giaGoc": orig_price,
            "donVi": unit_text,
            "soSaoTrungBinh": rating,
            "soLuotDanhGia": rev_cnt,
            "soLuongDaBan": sold_cnt,
            "hinhAnh": _resolve_image(r.get("hinhAnh"), fallback_img),
            "nhanHienThi": f"Giảm -{fs_pct}%" if is_flash_active else (f"Thu hoạch {days} ngày" if days else "Chuẩn F1"),
            "mauNhan": "bg-rose-600" if is_flash_active else BADGE_COLORS[idx % len(BADGE_COLORS)],
            "dangUuDai": is_flash_active,
            "phanTramGiam": fs_pct,
            "soLuongUuDaiDaBan": fs_sold,
            "soLuongUuDai": fs_total,
            "ngayKetThucUuDai": fs_end,
            "xuatXu": r.get("xuatXu") or "Nông trại Hoa Nông",
            "moTa": r.get("dacDiem") or r.get("moTa") or "",
            "dinhDuong": " • ".join(parts) if parts else "Giống F1 tuyển chọn sạch bệnh",
            "soLuongTon": stock,
            "trangThai": "ConHang" if stock > 0 else "HetHang",
            "thoiGianTieuThu": consume_vn,
            "thoiGianSinhTruong": days,
            "muaVuTrong": r.get("muaVuTrong"),
            "loaiDatPhuHop": r.get("loaiDatPhuHop"),
            "nhietDoPhuHop": r.get("nhietDoPhuHop"),
            "tenTiengAnh": r.get("tenTiengAnh") or "",
            "tenKhoaHoc": r.get("tenKhoaHoc") or "",
            "nguonDuLieu": r.get("nguonDuLieu") or "",
            "maNguonDuLieu": r.get("maNguonDuLieu") or "",
            "trangThaiDongBo": r.get("trangThaiDongBo") or "ChuaDongBo",
            "chuKySong": r.get("chuKySong") or "",
            "anhSang": r.get("anhSang") or "",
            "nhuCauNuoc": r.get("nhuCauNuoc") or "",
            "doPhDat": r.get("doPhDat") or "",
            "luuYDocTinh": r.get("luuYDocTinh") or "",
            "duongDanThongSo": r.get("duongDanThongSo") or "",
            "duongDanCamNang": r.get("duongDanCamNang") or "",
        }

    def ensure_variety_image_schema(self) -> None:
        if getattr(self, "_variety_image_schema_ready", False):
            return
        with db_cursor(commit=True) as cur:
            extra_cols = [
                ("hinhAnh", "VARCHAR(500) NULL AFTER moTa"),
                ("duongDanThongSo", "VARCHAR(500) NULL"),
                ("duongDanCamNang", "VARCHAR(500) NULL"),
            ]
            for col_name, col_def in extra_cols:
                cur.execute(
                    """
                    SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'GiongCay' AND COLUMN_NAME = %s
                    """,
                    (col_name,),
                )
                if int((cur.fetchone() or {}).get("cnt") or 0) == 0:
                    cur.execute(f"ALTER TABLE GiongCay ADD COLUMN {col_name} {col_def}")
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
            products.sort(key=lambda p: (p["donGia"], p["maGiongCay"]))
        elif sort_by == "price-desc":
            products.sort(key=lambda p: (-p["donGia"], p["maGiongCay"]))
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


    def add_product(self, product: Product) -> Dict:
        cat_id = int(product.maDanhMuc) if str(product.maDanhMuc).isdigit() else 1
        init_stock = max(0, int(product.soLuongTon if product.soLuongTon is not None else 50))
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
                    product.tenGiongCay,
                    product.xuatXu,
                    product.moTa,
                    product.thoiGianSinhTruong or 45,
                    product.muaVuTrong or "Quanh năm",
                    product.loaiDatPhuHop or "Đất tơi xốp, giàu mùn",
                    product.nhietDoPhuHop or "20°C - 30°C",
                    product.donVi,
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
                    product.hinhAnh,
                    max(0, int(product.donGia)),
                    batch_status,
                ),
            )
        return self.get_product_by_id(new_id) or product.model_dump()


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
                "maChiTietCN": s["maChiTietCN"],
                "thuTuBuoc": s["thuTuBuoc"],
                "tenBuoc": s["tenBuoc"],
                "noiDungBuoc": s["noiDungBuoc"],
                "hinhAnhBuoc": _resolve_image(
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
            "maCamNang": r["maCamNang"],
            "maGiongCay": r["maGiongCay"],
            "tieuDe": r["tieuDe"],
            "tenGiongCay": r.get("tenGiongCay") or r["tieuDe"],
            "tenTiengAnh": (r.get("tenTiengAnh") or "").strip(),
            "tenKhoaHoc": sci_name,
            "tenKhoaHocHienThi": scientific_display,
            "maDanhMuc": str(r.get("maDanhMuc") or "1"),
            "tenDanhMuc": r.get("tenDanhMuc") or "Giống cây trồng",
            "xuatXu": (r.get("xuatXu") or "").strip() or "Nông trại Hoa Nông",
            "thoiGianSinhTruongHienThi": growing_period,
            "chuKySong": (r.get("chuKySong") or "").strip(),
            "loaiDatPhuHop": r.get("loaiDatPhuHop") or "Đất tơi xốp, giàu mùn hữu cơ",
            "doPhDat": (r.get("doPhDat") or "").strip(),
            "nhietDoPhuHop": r.get("nhietDoPhuHop") or "20°C - 30°C",
            "anhSang": (r.get("anhSang") or "").strip(),
            "nhuCauNuoc": r.get("nhuCauNuoc") or "Giữ ẩm đều hàng ngày, tránh ngập úng rễ",
            "dacDiem": (r.get("dacDiem") or "").strip(),
            "luuYDocTinh": (r.get("luuYDocTinh") or "").strip(),
            "duongDanThongSo": (r.get("duongDanThongSo") or "").strip(),
            "duongDanCamNang": (r.get("duongDanCamNang") or "").strip(),
            "moTaNgan": r.get("moTaNgan") or r.get("noiDung") or "",
            "noiDungChiTiet": guide_detail,
            "noiDung": r.get("noiDung") or "Sử dụng chế phẩm sinh học tỏi ớt gừng và nấm đối kháng Trichoderma định kỳ.",
            "tacGia": r.get("tacGia") or "Kỹ sư Nông học Hoa Nông",
            "ngayDang": _format_dt(r.get("ngayDang")),
            "cacBuoc": step_items,
        }

    def get_guides(self, category: Optional[str] = None, search: Optional[str] = None) -> List[Dict]:
        self.ensure_variety_image_schema()
        query = """
            SELECT c.maCamNang, c.maGiongCay, c.tieuDe, c.moTaNgan, c.hinhAnh, c.noiDung,
                   c.tacGia, c.ngayDang, c.trangThai,
                   g.tenGiongCay, g.tenTiengAnh, g.maDanhMuc, g.xuatXu, g.thoiGianSinhTruong, g.muaVuTrong,
                   g.loaiDatPhuHop, g.nhietDoPhuHop, g.tenKhoaHoc, g.nhuCauNuoc,
                   g.chuKySong, g.anhSang, g.doPhDat, g.dacDiem, g.luuYDocTinh,
                   g.duongDanThongSo, g.duongDanCamNang,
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
        self.ensure_variety_image_schema()
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT c.maCamNang, c.maGiongCay, c.tieuDe, c.moTaNgan, c.hinhAnh, c.noiDung,
                       c.tacGia, c.ngayDang, c.trangThai,
                       g.tenGiongCay, g.tenTiengAnh, g.maDanhMuc, g.xuatXu, g.thoiGianSinhTruong, g.muaVuTrong,
                       g.loaiDatPhuHop, g.nhietDoPhuHop, g.tenKhoaHoc, g.nhuCauNuoc,
                       g.chuKySong, g.anhSang, g.doPhDat, g.dacDiem, g.luuYDocTinh,
                       g.duongDanThongSo, g.duongDanCamNang,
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

    # ================= CRUD CÂY GIỐNG (GiongCay — 1-1 Tiếng Việt) =================
    def _row_to_variety(self, r: Dict) -> Dict:
        batch_img = (r.get("batchHinhAnh") or "").strip()
        variety_img = (r.get("hinhAnh") or "").strip()
        resolved_img = _resolve_image(batch_img or variety_img, DEFAULT_PLANT_PLACEHOLDER)
        return {
            "maGiongCay": r["maGiongCay"],
            "maDanhMuc": r["maDanhMuc"],
            "tenDanhMuc": r.get("tenDanhMuc") or "Danh mục giống cây",
            "tenGiongCay": r["tenGiongCay"],
            "tenTiengAnh": r.get("tenTiengAnh") or "",
            "tenKhoaHoc": r.get("tenKhoaHoc") or "",
            "nguonDuLieu": r.get("nguonDuLieu") or "",
            "maNguonDuLieu": r.get("maNguonDuLieu") or "",
            "trangThaiDongBo": r.get("trangThaiDongBo") or "ChuaDongBo",
            "chuKySong": r.get("chuKySong") or "",
            "anhSang": r.get("anhSang") or "",
            "nhuCauNuoc": r.get("nhuCauNuoc") or "",
            "doPhDat": r.get("doPhDat") or "",
            "luuYDocTinh": r.get("luuYDocTinh") or "",
            "duongDanThongSo": r.get("duongDanThongSo") or "",
            "duongDanCamNang": r.get("duongDanCamNang") or "",
            "xuatXu": r.get("xuatXu") or "",
            "dacDiem": r.get("dacDiem") or "",
            "thoiGianSinhTruong": r.get("thoiGianSinhTruong"),
            "muaVuTrong": r.get("muaVuTrong") or "",
            "loaiDatPhuHop": r.get("loaiDatPhuHop") or "",
            "nhietDoPhuHop": r.get("nhietDoPhuHop") or "",
            "moTa": r.get("moTa") or "",
            "hinhAnh": resolved_img,
            "hinhAnhGiong": variety_img,
            "maCamNang": r.get("maCamNang"),
            "soLuongDotTrong": int(r.get("batchCnt") or 0),
        }

    def get_varieties(self, category: Optional[str] = None, search: Optional[str] = None) -> List[Dict]:
        self.ensure_variety_image_schema()
        query = """
            SELECT g.maGiongCay, g.maDanhMuc, g.tenGiongCay, g.xuatXu, g.dacDiem,
                   g.thoiGianSinhTruong, g.muaVuTrong, g.loaiDatPhuHop, g.nhietDoPhuHop, g.moTa, g.hinhAnh,
                   g.tenTiengAnh, g.tenKhoaHoc, g.nguonDuLieu, g.maNguonDuLieu, g.trangThaiDongBo,
                   g.chuKySong, g.anhSang, g.nhuCauNuoc, g.doPhDat, g.luuYDocTinh,
                   g.duongDanThongSo, g.duongDanCamNang,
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
                       g.tenTiengAnh, g.tenKhoaHoc, g.nguonDuLieu, g.maNguonDuLieu, g.trangThaiDongBo,
                       g.chuKySong, g.anhSang, g.nhuCauNuoc, g.doPhDat, g.luuYDocTinh,
                       g.duongDanThongSo, g.duongDanCamNang,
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
            cur.execute("SELECT maDanhMuc FROM DanhMucGiongCay WHERE maDanhMuc = %s", (payload.maDanhMuc,))
            if not cur.fetchone():
                raise ValueError("Danh mục cây giống được chọn không tồn tại")

            has_prefilled_specs = any(
                (getattr(payload, f, None) or "").strip()
                for f in ("chuKySong", "anhSang", "nhuCauNuoc", "doPhDat", "luuYDocTinh", "maNguonDuLieu")
            )
            sync_status = (getattr(payload, "trangThaiDongBo", None) or "").strip() or (
                "DaDongBo" if has_prefilled_specs else "ChuaDongBo"
            )

            cur.execute(
                """
                INSERT INTO GiongCay
                    (maDanhMuc, tenGiongCay, tenTiengAnh, tenKhoaHoc, xuatXu, dacDiem, thoiGianSinhTruong,
                     muaVuTrong, loaiDatPhuHop, nhietDoPhuHop, moTa, hinhAnh,
                     chuKySong, anhSang, nhuCauNuoc, doPhDat, luuYDocTinh,
                     nguonDuLieu, maNguonDuLieu, trangThaiDongBo,
                     duongDanThongSo, duongDanCamNang)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    payload.maDanhMuc,
                    payload.tenGiongCay.strip(),
                    (getattr(payload, "tenTiengAnh", None) or "").strip() or None,
                    (getattr(payload, "tenKhoaHoc", None) or "").strip() or None,
                    (payload.xuatXu or "Nông trại Hoa Nông").strip(),
                    (payload.dacDiem or "").strip() or None,
                    payload.thoiGianSinhTruong,
                    (payload.muaVuTrong or "Quanh năm").strip(),
                    (payload.loaiDatPhuHop or "Đất tơi xốp, giàu mùn").strip(),
                    (payload.nhietDoPhuHop or "20°C - 30°C").strip(),
                    (payload.moTa or "").strip() or None,
                    (getattr(payload, "hinhAnh", None) or "").strip()[:500] or None,
                    (getattr(payload, "chuKySong", None) or "").strip()[:120] or None,
                    (getattr(payload, "anhSang", None) or "").strip()[:255] or None,
                    (getattr(payload, "nhuCauNuoc", None) or "").strip()[:255] or None,
                    (getattr(payload, "doPhDat", None) or "").strip()[:100] or None,
                    (getattr(payload, "luuYDocTinh", None) or "").strip() or None,
                    (getattr(payload, "nguonDuLieu", None) or "").strip()[:30] or None,
                    (getattr(payload, "maNguonDuLieu", None) or "").strip()[:64] or None,
                    sync_status,
                    (getattr(payload, "duongDanThongSo", None) or "").strip()[:500] or None,
                    (getattr(payload, "duongDanCamNang", None) or "").strip()[:500] or None,
                ),
            )
            new_id = cur.lastrowid

            # Lưu cẩm nang (ưu tiên bản nháp đã AI điền & nhân viên duyệt trực tiếp trên form)
            g_title = (getattr(payload, "tieuDeCamNang", None) or "").strip()[:255] or f"Cẩm nang trồng {payload.tenGiongCay.strip()}"
            g_summary = (
                (getattr(payload, "moTaNganCamNang", None) or "").strip()
                or (payload.moTa or payload.dacDiem or f"Quy trình gieo trồng và chăm sóc {payload.tenGiongCay.strip()}.").strip()
            )[:500]
            g_pest = (
                (getattr(payload, "noiDungSauBenh", None) or "").strip()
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
            g_detail = (getattr(payload, "noiDungChiTietCamNang", None) or "").strip()
            if g_detail:
                self._save_guide_steps_from_text(cur, new_guide_id, g_detail)
            else:
                cur.execute(
                    """
                    INSERT INTO ChiTietCamNang (maCamNang, thuTuBuoc, tenBuoc, noiDungBuoc)
                    VALUES (%s, 1, 'Chuẩn bị giá thể và xuống giống', %s)
                    """,
                    (new_guide_id, f"Chuẩn bị đất tơi xốp ({(payload.loaiDatPhuHop or 'giàu mùn')[:80]}), gieo giống và giữ ẩm đều."[:200]),
                )
        return self.get_variety_by_id(new_id)  # type: ignore

    def update_variety(self, variety_id: int, payload: Any, staff_name: str = "Kỹ sư Trần Thị Bích") -> Optional[Dict]:
        self.ensure_variety_image_schema()
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT * FROM GiongCay WHERE maGiongCay = %s", (variety_id,))
            existing = cur.fetchone()
            if not existing:
                return None

            if payload.maDanhMuc is not None:
                cur.execute("SELECT maDanhMuc FROM DanhMucGiongCay WHERE maDanhMuc = %s", (payload.maDanhMuc,))
                if not cur.fetchone():
                    raise ValueError("Danh mục cây giống không tồn tại")

            def _pick(col: str, max_len: Optional[int] = None) -> Optional[str]:
                val = getattr(payload, col, None)
                if val is None:
                    return existing.get(col)
                s = str(val).strip()
                if max_len:
                    s = s[:max_len]
                return s or None

            new_life = _pick("chuKySong", 120)
            new_sun = _pick("anhSang", 255)
            new_water = _pick("nhuCauNuoc", 255)
            new_ph = _pick("doPhDat", 100)
            new_tox = _pick("luuYDocTinh")
            new_src = _pick("nguonDuLieu", 30)
            new_api_id = _pick("maNguonDuLieu", 64)
            new_sync_status = getattr(payload, "trangThaiDongBo", None)
            if not new_sync_status:
                if any([new_life, new_sun, new_water, new_ph, new_api_id]):
                    new_sync_status = "DaDongBo"
                else:
                    new_sync_status = existing.get("trangThaiDongBo") or "ChuaDongBo"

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
                    nguonDuLieu = %s,
                    maNguonDuLieu = %s,
                    trangThaiDongBo = %s,
                    duongDanThongSo = %s,
                    duongDanCamNang = %s
                WHERE maGiongCay = %s
                """,
                (
                    payload.maDanhMuc if payload.maDanhMuc is not None else existing["maDanhMuc"],
                    payload.tenGiongCay.strip() if payload.tenGiongCay is not None else existing["tenGiongCay"],
                    _pick("tenTiengAnh", 200),
                    _pick("tenKhoaHoc", 200),
                    payload.xuatXu.strip() if payload.xuatXu is not None else existing["xuatXu"],
                    payload.dacDiem.strip() if payload.dacDiem is not None else existing["dacDiem"],
                    payload.thoiGianSinhTruong if payload.thoiGianSinhTruong is not None else existing["thoiGianSinhTruong"],
                    payload.muaVuTrong.strip() if payload.muaVuTrong is not None else existing["muaVuTrong"],
                    payload.loaiDatPhuHop.strip() if payload.loaiDatPhuHop is not None else existing["loaiDatPhuHop"],
                    payload.nhietDoPhuHop.strip() if payload.nhietDoPhuHop is not None else existing["nhietDoPhuHop"],
                    payload.moTa.strip() if payload.moTa is not None else existing["moTa"],
                    _pick("hinhAnh", 500),
                    new_life,
                    new_sun,
                    new_water,
                    new_ph,
                    new_tox,
                    new_src,
                    new_api_id,
                    new_sync_status,
                    _pick("duongDanThongSo", 500),
                    _pick("duongDanCamNang", 500),
                    variety_id,
                ),
            )

            # Nếu form gửi kèm cẩm nang đã chỉnh sửa / AI điền trước -> cập nhật đồng thời CamNang & ChiTietCamNang
            g_title = (getattr(payload, "tieuDeCamNang", None) or "").strip()
            g_summary = (getattr(payload, "moTaNganCamNang", None) or "").strip()
            g_detail = (getattr(payload, "noiDungChiTietCamNang", None) or "").strip()
            g_pest = (getattr(payload, "noiDungSauBenh", None) or "").strip()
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
            "maGiongTrong": r["maGiongTrong"],
            "maLoHienThi": f"GT-{r['maGiongTrong']:02d}",
            "maGiongCay": pid,
            "tenGiongCay": r["tenGiongCay"],
            "tonKhoHienTai": int(r.get("tonKhoHienTai") or 0),
            "khuVucTrong": r["khuVucTrong"],
            "ngayGieoHienThi": sown_vn,
            "ngayGieo": sown_raw,
            "ngayThuHoachHienThi": harvest_vn,
            "ngayThuHoach": harvest_raw,
            "thoiGianTieuThuHienThi": consume_vn,
            "thoiGianTieuThu": consume_raw,
            "daHetHan": _is_date_expired(consume_raw),
            "soLuongGieo": sown_qty,
            "soLuongThuHoach": harvest_qty,
            "tiLeSong": rate,
            "donGia": int(float(r.get("donGia") or 0)),
            "hinhAnh": _resolve_image(r.get("hinhAnh"), fallback_img),
            "hinhAnhGoc": r.get("hinhAnh") or "",
            "trangThai": _normalize_batch_status(r["trangThai"]),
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
        status_val = _normalize_batch_status(payload.trangThai) if payload.trangThai in ALLOWED_BATCH_STATUSES else "DangGieo"
        harvest_date = (payload.ngayThuHoach or "").strip() or None
        if status_val in ("DaThuHoach", "DangBan") and not harvest_date:
            harvest_date = datetime.now().strftime("%Y-%m-%d")
        if harvest_date and payload.ngayGieo and harvest_date < payload.ngayGieo:
            raise ValueError("Ngày thu hoạch không được nhỏ hơn ngày gieo")

        # Thời gian tiêu thụ cố định = đúng 1 tháng sau ngày thu hoạch (quá 1 tháng giống cây sẽ hỏng)
        consume_date = _add_one_month(harvest_date) if harvest_date else None
        if consume_date and _is_date_expired(consume_date) and status_val in SELLABLE_BATCH_STATUSES:
            status_val = "HetHan"

        harvest_qty = max(0, int(payload.soLuongThuHoach or 0))
        if status_val == "DangBan" and harvest_qty <= 0:
            status_val = "HetHang"
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maGiongCay FROM GiongCay WHERE maGiongCay = %s", (payload.maGiongCay,))
            if not cur.fetchone():
                raise ValueError("Giống cây trồng được chọn không tồn tại")

            # Nếu không truyền đơn giá, tự lấy đơn giá gần nhất của giống đó
            price_val = payload.donGia
            if price_val is None:
                cur.execute(
                    "SELECT donGia FROM GiongTrong WHERE maGiongCay = %s ORDER BY maGiongTrong DESC LIMIT 1",
                    (payload.maGiongCay,),
                )
                prev_lot = cur.fetchone()
                price_val = int(float(prev_lot["donGia"])) if prev_lot else 30000

            image_val = (payload.hinhAnh or "").strip() or None
            if not image_val:
                cur.execute(
                    "SELECT hinhAnh FROM GiongTrong WHERE maGiongCay = %s AND hinhAnh IS NOT NULL AND hinhAnh <> '' ORDER BY maGiongTrong DESC LIMIT 1",
                    (payload.maGiongCay,),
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
                    payload.maGiongCay,
                    payload.khuVucTrong.strip(),
                    payload.ngayGieo,
                    harvest_date,
                    consume_date,
                    payload.soLuongGieo,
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

            new_product_id = payload.maGiongCay if payload.maGiongCay is not None else existing["maGiongCay"]
            new_area = payload.khuVucTrong.strip() if payload.khuVucTrong is not None else existing["khuVucTrong"]
            old_sown_str = _format_date_raw(existing["ngayGieo"]) or ""
            new_sown_date = payload.ngayGieo if payload.ngayGieo else old_sown_str

            new_status = _normalize_batch_status(payload.trangThai) if payload.trangThai in ALLOWED_BATCH_STATUSES else _normalize_batch_status(existing["trangThai"])
            old_harvest_str = _format_date_raw(existing["ngayThuHoach"])
            if payload.ngayThuHoach is not None:
                new_harvest_date = payload.ngayThuHoach.strip() or None
            else:
                new_harvest_date = old_harvest_str

            old_consume_str = _format_date_raw(existing["thoiGianTieuThu"])
            if payload.thoiGianTieuThu is not None:
                new_consume_date = payload.thoiGianTieuThu.strip() or None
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

            new_sown_qty = payload.soLuongGieo if payload.soLuongGieo is not None else int(existing["soLuongGieo"])
            old_harvest_qty = int(existing["soLuongThuHoach"] or 0)
            new_harvest_qty = payload.soLuongThuHoach if payload.soLuongThuHoach is not None else old_harvest_qty
            new_price = max(0, int(payload.donGia)) if payload.donGia is not None else int(float(existing["donGia"] or 0))
            if payload.hinhAnh is not None:
                new_image = payload.hinhAnh.strip() or existing["hinhAnh"]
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

