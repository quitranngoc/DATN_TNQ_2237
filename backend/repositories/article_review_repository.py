from backend.repositories.base_repository import *  # noqa: F401, F403


class ContentRepository:
    """Truy vấn BaiViet và DanhGia."""

    def _attach_related_products(self, articles: List[Dict]) -> List[Dict]:
        all_ids = set()
        for a in articles:
            for pid in a.get("danhSachMaGiong") or []:
                all_ids.add(pid)
        if not all_ids:
            return articles
        prod_map = {p["maGiongCay"]: p for p in self.get_all_products()}
        for a in articles:
            rel = []
            for pid in a.get("danhSachMaGiong") or []:
                p = prod_map.get(pid)
                if p:
                    rel.append({
                        "maGiongCay": p["maGiongCay"],
                        "tenGiongCay": p["tenGiongCay"],
                        "donGia": p["donGia"],
                        "donVi": p["donVi"],
                        "hinhAnh": p["hinhAnh"],
                        "soLuongTon": p.get("soLuongTon", 0),
                    })
            a["giongLienQuan"] = rel
        return articles

    def _row_to_article(self, r: Dict, idx: int = 0) -> Dict:
        aid = r["maBaiViet"]
        content = r.get("noiDung") or ""
        meta_desc = (r.get("moTaTomTat") or "").strip()
        summary = meta_desc or (content[:160] + ("..." if len(content) > 160 else ""))
        raw_rel = (r.get("danhSachMaGiong") or "").strip()
        rel_ids = [int(x) for x in raw_rel.split(",") if x.strip().isdigit()] if raw_rel else []
        return {
            "maBaiViet": aid,
            "tieuDe": r["tieuDe"],
            "loaiBaiViet": r.get("loaiBaiViet") or "Tin tức",
            "moTaTomTat": summary,
            "noiDung": content,
            "tacGia": r.get("tacGiaTen") or "Quản Trị Viên",
            "hinhAnh": _resolve_image(r.get("hinhAnh"), DEFAULT_PLANT_PLACEHOLDER),
            "ngayDang": _format_dt(r.get("ngayDang")),
            "luotXem": self._article_views.get(aid, 120 + aid * 45),
            "trangThai": r.get("trangThai") or "HienThi",
            "duongDanNguon": r.get("duongDanNguon"),
            "tenNguonTin": r.get("tenNguonTin"),
            "danhSachMaGiong": rel_ids,
            "giongLienQuan": [],
        }

    def get_articles(self, category: Optional[str] = None, status_filter: Optional[str] = "HienThi") -> List[Dict]:
        query = """
            SELECT b.maBaiViet, b.maNguoiDung, b.tieuDe, b.noiDung, b.hinhAnh,
                   b.loaiBaiViet, b.ngayDang,
                   b.trangThai, b.duongDanNguon, b.tenNguonTin, b.moTaTomTat, b.danhSachMaGiong,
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

    def get_article_by_id(self, article_id: int, public_only: bool = False) -> Optional[Dict]:
        query = """
            SELECT b.maBaiViet, b.maNguoiDung, b.tieuDe, b.noiDung, b.hinhAnh,
                   b.loaiBaiViet, b.ngayDang,
                   b.trangThai, b.duongDanNguon, b.tenNguonTin, b.moTaTomTat, b.danhSachMaGiong,
                   u.hoTen AS tacGiaTen
            FROM BaiViet b
            LEFT JOIN NguoiDung u ON b.maNguoiDung = u.maNguoiDung
            WHERE b.maBaiViet = %s
        """
        if public_only:
            query += " AND b.trangThai = 'HienThi'"
        with db_cursor() as cur:
            cur.execute(query, (article_id,))
            row = cur.fetchone()
        if not row:
            return None
        self._article_views[article_id] = self._article_views.get(article_id, 120 + article_id * 45) + 1
        art = self._row_to_article(row, article_id)
        return self._attach_related_products([art])[0]

    def create_article(self, payload: Any, author_id: Optional[int] = None) -> Dict:
        full_content = (payload.noiDung or "").strip()
        summary = (payload.moTaTomTat or "").strip()
        if summary and summary not in full_content:
            full_content = f"{summary}\n\n{full_content}" if full_content else summary
        with db_cursor(commit=True) as cur:
            resolved_author = author_id
            if resolved_author:
                cur.execute("SELECT maNguoiDung FROM NguoiDung WHERE maNguoiDung = %s", (resolved_author,))
                if not cur.fetchone():
                    resolved_author = _resolve_default_user_id(cur, "QuanTriVien")
            else:
                resolved_author = _resolve_default_user_id(cur, "QuanTriVien")
            cur.execute(
                """
                INSERT INTO BaiViet (maNguoiDung, tieuDe, noiDung, hinhAnh, loaiBaiViet, ngayDang, trangThai, moTaTomTat)
                VALUES (%s, %s, %s, %s, %s, NOW(), 'HienThi', %s)
                """,
                (
                    resolved_author,
                    payload.tieuDe.strip(),
                    full_content,
                    (payload.hinhAnh or "").strip() or DEFAULT_PLANT_PLACEHOLDER,
                    (payload.loaiBaiViet or "Tin tức").strip(),
                    summary[:500] if summary else None,
                ),
            )
            new_id = cur.lastrowid
        return self.get_article_by_id(new_id)  # type: ignore

    def update_article(self, article_id: int, payload: Any) -> Optional[Dict]:
        with db_cursor(commit=True) as cur:
            cur.execute(
                "SELECT maBaiViet, tieuDe, noiDung, hinhAnh, loaiBaiViet, trangThai, moTaTomTat FROM BaiViet WHERE maBaiViet = %s",
                (article_id,),
            )
            existing = cur.fetchone()
            if not existing:
                return None

            new_title = payload.tieuDe.strip() if payload.tieuDe and payload.tieuDe.strip() else existing["tieuDe"]
            new_cat = payload.loaiBaiViet.strip() if payload.loaiBaiViet and payload.loaiBaiViet.strip() else existing["loaiBaiViet"]
            new_thumb = payload.hinhAnh.strip() if payload.hinhAnh is not None and payload.hinhAnh.strip() else existing["hinhAnh"]
            new_status = existing.get("trangThai") or "HienThi"
            if getattr(payload, "trangThai", None) in ("HienThi", "ChoDuyet", "TuChoi"):
                new_status = payload.trangThai
            new_meta = (payload.moTaTomTat.strip()[:500] if payload.moTaTomTat is not None and payload.moTaTomTat.strip() else existing.get("moTaTomTat"))

            if payload.noiDung is not None:
                body = payload.noiDung.strip()
                new_content = body or existing["noiDung"]
            else:
                new_content = existing["noiDung"]

            cur.execute(
                """
                UPDATE BaiViet
                SET tieuDe = %s, noiDung = %s, hinhAnh = %s, loaiBaiViet = %s, trangThai = %s, moTaTomTat = %s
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


    @staticmethod
    def _encode_review_content(
        comment: str,
        media: Optional[List[Any]] = None,
        reply: Optional[Dict[str, Any]] = None,
    ) -> str:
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
        parts = [clean_comment]
        if clean_media:
            parts.append(f"[MEDIA_JSON:{json.dumps(clean_media, ensure_ascii=False)}]")
        if reply and (reply.get("phanHoi") or "").strip():
            clean_reply = {
                "phanHoi": str(reply.get("phanHoi") or "").strip(),
                "nguoiPhanHoi": str(reply.get("nguoiPhanHoi") or "Nhân viên bán hàng").strip(),
                "ngayPhanHoi": str(reply.get("ngayPhanHoi") or datetime.now().strftime("%d/%m/%Y %H:%M:%S")),
            }
            parts.append(f"[SHOP_REPLY_JSON:{json.dumps(clean_reply, ensure_ascii=False)}]")
        return "\n".join(parts)

    @staticmethod
    def _decode_review_content(raw_text: Optional[str]) -> tuple:
        txt = raw_text or ""
        reply_obj: Dict[str, Any] = {}
        media_list: List[Dict[str, str]] = []

        reply_marker = "\n[SHOP_REPLY_JSON:"
        if reply_marker in txt:
            before_reply, rest_reply = txt.split(reply_marker, 1)
            if rest_reply.endswith("]"):
                try:
                    parsed_r = json.loads(rest_reply[:-1])
                    if isinstance(parsed_r, dict) and parsed_r.get("phanHoi"):
                        reply_obj = {
                            "phanHoi": str(parsed_r.get("phanHoi")),
                            "nguoiPhanHoi": str(parsed_r.get("nguoiPhanHoi") or "Nhân viên bán hàng"),
                            "ngayPhanHoi": str(parsed_r.get("ngayPhanHoi") or ""),
                        }
                        txt = before_reply
                except Exception:
                    pass

        media_marker = "\n[MEDIA_JSON:"
        if media_marker in txt:
            comment_part, rest_media = txt.split(media_marker, 1)
            if rest_media.endswith("]"):
                try:
                    parsed_m = json.loads(rest_media[:-1])
                    if isinstance(parsed_m, list):
                        media_list = [
                            {"url": str(item.get("url")), "type": "video" if item.get("type") == "video" else "image"}
                            for item in parsed_m
                            if isinstance(item, dict) and item.get("url")
                        ]
                        txt = comment_part
                except Exception:
                    pass

        return txt.strip(), media_list, reply_obj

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
            clean_comment, media_list, db_reply = self._decode_review_content(r.get("noiDung"))
            rep = db_reply or self._review_replies.get(rid, {})
            result.append({
                "maDanhGia": rid,
                "maGiongCay": r["maGiongCay"],
                "maGiongTrong": r["maGiongTrong"],
                "tenGiongCay": r["tenSanPham"],
                "maNguoiDung": r["maNguoiDung"],
                "hoTen": r["tenKhachHang"],
                "soSao": int(r["soSao"]),
                "noiDung": clean_comment,
                "hinhAnhVideo": media_list,
                "ngayDanhGia": _format_dt(r["ngayDanhGia"]),
                "phanHoi": rep.get("phanHoi"),
                "nguoiPhanHoi": rep.get("nguoiPhanHoi"),
                "ngayPhanHoi": rep.get("ngayPhanHoi"),
            })
        return result

    def create_review(self, payload: Any, customer_id: int) -> Dict:
        with db_cursor(commit=True) as cur:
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
                (customer_id, payload.maGiongCay),
            )
            lot_row = cur.fetchone()
            if not lot_row:
                cur.execute(
                    "SELECT maGiongTrong FROM GiongTrong WHERE maGiongCay = %s ORDER BY maGiongTrong DESC LIMIT 1",
                    (payload.maGiongCay,),
                )
                lot_row = cur.fetchone()
            if not lot_row:
                raise ValueError("Không tìm thấy đợt giống trồng tương ứng để gửi đánh giá")

            ma_giong_trong = int(lot_row["maGiongTrong"])
            encoded_content = self._encode_review_content(
                payload.noiDung,
                getattr(payload, "hinhAnhVideo", None),
            )
            cur.execute(
                """
                INSERT INTO DanhGia (maNguoiDung, maGiongTrong, noiDung, ngayDanhGia, trangThai, soSao)
                VALUES (%s, %s, %s, NOW(), 'HienThi', %s)
                """,
                (customer_id, ma_giong_trong, encoded_content, payload.soSao),
            )
            new_id = cur.lastrowid
        reviews = self.get_reviews(payload.maGiongCay)
        for r in reviews:
            if r["maDanhGia"] == new_id:
                return r
        return reviews[0]

    def reply_review(self, review_id: int, reply_text: str, staff_name: str) -> bool:
        now_str = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
        reply_obj = {
            "phanHoi": (reply_text or "").strip(),
            "nguoiPhanHoi": (staff_name or "Nhân viên bán hàng").strip(),
            "ngayPhanHoi": now_str,
        }
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maDanhGia, noiDung FROM DanhGia WHERE maDanhGia = %s FOR UPDATE", (review_id,))
            row = cur.fetchone()
            if not row:
                return False
            clean_comment, media_list, _ = self._decode_review_content(row.get("noiDung"))
            encoded = self._encode_review_content(clean_comment, media_list, reply_obj)
            cur.execute("UPDATE DanhGia SET noiDung = %s WHERE maDanhGia = %s", (encoded, review_id))
        self._review_replies[review_id] = reply_obj
        return True

