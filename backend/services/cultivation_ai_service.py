from concurrent.futures import ThreadPoolExecutor
import html as html_lib
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from backend.db_mysql import db_cursor
from backend.services.gemini_ai_service import ai_client

def _http_get_html(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "vi-VN,vi;q=0.9",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status >= 400:
                return ""
            return resp.read().decode("utf-8", errors="ignore")
    except Exception as exc:
        print(f"[PlantVN] GET HTML failed ({url[:75]}): {exc}")
        return ""


def _extract_vn_paragraphs(raw_html: str, max_chars: int = 7500) -> str:
    """
    Trích xuất trọn vẹn nội dung kỹ thuật nông học từ HTML tiếng Việt,
    BẢO TOÀN cả bảng định lượng phân bón (<table>), tiêu đề mục (1., 2., 3...) và các gạch đầu dòng ngắn.
    """
    if not raw_html:
        return ""
    cleaned = re.sub(
        r"<(script|style|noscript|header|footer|nav|aside|iframe)[^>]*>.*?</\1>",
        " ",
        raw_html,
        flags=re.S | re.I,
    )
    # Loại bỏ khối "Bài viết liên quan" cuối trang để tránh nhiễu nội dung từ cây khác
    cleaned = re.sub(
        r'<section[^>]+id=["\']bai-viet["\'][^>]*>.*?</section>',
        " ",
        cleaned,
        flags=re.S | re.I,
    )

    # 1. Chuyển toàn bộ <table> thành các thẻ <p> dạng dòng bảng có phân tách " | " theo đúng thứ tự văn bản
    def _table_to_paragraphs(match: re.Match) -> str:
        tbl_html = match.group(0)
        rows_html = re.findall(r"<tr[^>]*>(.*?)</tr>", tbl_html, flags=re.S | re.I)
        row_blocks: List[str] = []
        for r_html in rows_html:
            cells = re.findall(r"<(?:th|td)[^>]*>(.*?)</(?:th|td)>", r_html, flags=re.S | re.I)
            clean_cells = []
            for c in cells:
                ct = html_lib.unescape(re.sub(r"<[^>]+>", " ", c))
                ct = re.sub(r"\s+", " ", ct).strip()
                if ct:
                    clean_cells.append(ct)
            if clean_cells:
                row_blocks.append(f"<p>[Bảng] {' | '.join(clean_cells)}</p>")
        return "\n".join(row_blocks)

    cleaned = re.sub(r"<table[^>]*>.*?</table>", _table_to_paragraphs, cleaned, flags=re.S | re.I)

    # 2. Thay <br> bằng xuống dòng để giữ danh sách gạch đầu dòng trong cùng 1 thẻ <p>
    cleaned = re.sub(r"<br\s*/?>", "\n", cleaned, flags=re.I)

    blocks = re.findall(r"<(?:p|li|h1|h2|h3|h4)[^>]*>(.*?)</(?:p|li|h1|h2|h3|h4)>", cleaned, flags=re.S | re.I)
    skip_words = (
        "bản quyền", "copyright", "liên hệ quảng cáo", "tổng biên tập", "giấy phép",
        "đăng nhập", "đăng ký", "chia sẻ bài viết", "cookie", "hotline", "fanpage",
        "xem thêm:", "bài viết liên quan", "cẩm nang cây trồng không chịu trách nhiệm",
        "tin tức liên quan", "bình luận của bạn", "gửi bình luận", "in bài viết",
    )
    out: List[str] = []
    seen = set()
    total = 0
    for b in blocks:
        raw_txt = html_lib.unescape(re.sub(r"<[^>]+>", " ", b))
        for subline in raw_txt.splitlines():
            txt = re.sub(r"\s+", " ", subline).strip()
            if not txt or txt.startswith("{") or txt.startswith("[{"):
                continue
            is_table_row = txt.startswith("[Bảng]")
            is_structured_line = bool(re.match(r"^(?:\d+[\.\)]\s+|\+|-|•|\*|[IVX]+\.\s+)", txt))
            min_len = 8 if (is_table_row or is_structured_line) else 18
            if len(txt) < min_len:
                continue
            low = txt.lower()
            if any(sw in low for sw in skip_words):
                continue
            key = low[:90]
            if key in seen:
                continue
            seen.add(key)
            out.append(txt)
            total += len(txt) + 1
            if total >= max_chars:
                break
        if total >= max_chars:
            break
    return "\n".join(out)[:max_chars]


def _clean_base_vn_crop_name(vn_name: str) -> str:
    """Rút gọn tên thương mại/giống (VD: 'Cà chua bi đỏ lùn F1 HN-01') về tên cây gốc để tìm chính xác trên trang VN."""
    s = (vn_name or "").strip()
    if not s:
        return ""
    # Bỏ hậu tố thương mại F1, mã giống, vùng miền phổ biến để tìm chính xác tên cây gốc
    s = re.sub(r"\b(?:f1|f2|hn-\d+|tl\d+|vn\d+|giống|cây giống|hạt giống|đầu dòng|chuẩn|chịu nhiệt|đà lạt|nhật bản|nhật|thái lan|mỹ|hà lan)\b", " ", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip(" -–—,/()")
    return s or vn_name.strip()


class PlantApiService:
    """
    Dịch vụ Luồng 2 — Tra cứu thực vật & Chuẩn hóa nông học Việt Nam:
    - Gợi ý mở rộng toàn bộ cây trồng VN (Gemini AI + camnangcaytrong.com) theo danh mục động MySQL.
    - Nhận diện ảnh cây con bằng Gemini Vision.
    - Cào dữ liệu trực tiếp từ camnangcaytrong.com (hồ sơ loài -ctd*.html + bài kỹ thuật -nd*.html).
    - Trả bản nháp xem trước (preview) để nhân viên duyệt trước khi lưu vào GiongCay + CamNang.
    """

    def _get_db_categories(self) -> List[Dict[str, Any]]:
        """Đọc danh sách danh mục đang hiển thị từ bảng DanhMucGiongCay (tự động thích ứng khi thêm/sửa danh mục)."""
        try:
            with db_cursor() as cur:
                cur.execute(
                    """
                    SELECT maDanhMuc, tenDanhMuc, moTa
                    FROM DanhMucGiongCay
                    WHERE trangThai = 'HienThi'
                    ORDER BY maDanhMuc ASC
                    """
                )
                rows = cur.fetchall()
            cats = [
                {
                    "id": int(r["maDanhMuc"]),
                    "name": str(r["tenDanhMuc"] or "").strip(),
                    "description": str(r.get("moTa") or "").strip(),
                }
                for r in rows
                if r.get("maDanhMuc") is not None
            ]
            if cats:
                return cats
        except Exception as exc:
            print(f"[PlantAPI] Không đọc được DanhMucGiongCay: {exc}")
        return []

    def _ensure_or_create_category(
        self,
        suggested_id: Optional[int],
        new_name: Optional[str],
        new_desc: Optional[str],
        categories: List[Dict[str, Any]],
    ) -> Tuple[Optional[int], str, bool]:
        """
        Nếu loài cây đã khớp 1 danh mục có sẵn -> trả (maDanhMuc, tenDanhMuc, False).
        Nếu không thuộc danh mục nào và AI đề xuất new_name -> chống trùng tên, tự INSERT vào DanhMucGiongCay
        và trả (maDanhMucMoi, tenDanhMucMoi, True).
        """
        cat_map = {int(c["id"]): str(c["name"]) for c in categories if c.get("id") is not None}
        if suggested_id is not None:
            try:
                sid = int(suggested_id)
                if sid in cat_map:
                    return sid, cat_map[sid], False
            except Exception:
                pass

        clean_name = re.sub(r"\s+", " ", str(new_name or "")).strip()[:100]
        if not clean_name:
            return None, "", False

        # Chống trùng tên danh mục hiện có (không phân biệt hoa/thường & dấu)
        norm_new = self._strip_vn_accents(clean_name).lower()
        for c in categories:
            existing_name = str(c.get("name") or "").strip()
            if existing_name and self._strip_vn_accents(existing_name).lower() == norm_new:
                return int(c["id"]), existing_name, False

        clean_desc = str(new_desc or "").strip()[:255] or f"Danh mục giống {clean_name} (tự động phân loại bởi AI)"
        try:
            from backend.database import db
            created = db.create_category(
                name=clean_name,
                sub_name=f"Giống {clean_name}",
                description=clean_desc,
            )
            new_id = int(created["maDanhMuc"])
            categories.append({"id": new_id, "name": clean_name, "description": clean_desc})
            return new_id, clean_name, True
        except Exception as exc:
            print(f"[PlantAPI] Không thể tự động thêm danh mục '{clean_name}': {exc}")
            return None, "", False

    def _search_camnangcaytrong_titles(self, vn_query: str, limit: int = 6) -> List[Dict[str, Any]]:
        """Fallback nhẹ: lấy nhanh tên loài thực tế từ camnangcaytrong.com (-ctd*.html) khi AI gợi ý không phản hồi."""
        q = (vn_query or "").strip()
        if len(q) < 2:
            return []
        html = _http_get_html(f"https://camnangcaytrong.com/tim-kiem?q={urllib.parse.quote(q)}", timeout=8)
        if not html:
            return []
        norm_tokens = [
            t for t in re.sub(r"[^a-z0-9]+", " ", self._strip_vn_accents(q)).split()
            if t and t not in ("cay", "giong", "hat")
        ]
        links = re.findall(r'<a[^>]+href="(/[a-z0-9\-]+-ctd\d+\.html)"[^>]*>(.*?)</a>', html, flags=re.S | re.I)
        out: List[Dict[str, Any]] = []
        seen = set()
        for href, raw_txt in links:
            title = html_lib.unescape(re.sub(r"<[^>]+>", " ", raw_txt))
            title = re.sub(r"\s+", " ", title).strip()
            if len(title) < 3 or href in seen:
                continue
            slug = re.sub(r"-ctd\d+\.html$", "", href.lstrip("/").lower())
            slug_words = set(slug.split("-"))
            if norm_tokens and not any(tk in slug_words or any(w.startswith(tk) for w in slug_words) for tk in norm_tokens):
                continue
            seen.add(href)
            clean_name = re.sub(r"^cây\s+", "", title, flags=re.I).strip() or title
            out.append({
                "vietnameseName": clean_name,
                "englishName": "",
                "scientificName": "",
                "categoryId": None,
                "categoryName": "",
                "source": "camnangcaytrong",
            })
            if len(out) >= limit:
                break
        return out

    def suggest_species(self, query: str, limit: int = 6) -> List[Dict[str, Any]]:
        """Gợi ý mở rộng các loài/giống cây trồng phổ biến tại Việt Nam (không giới hạn 50 loài) kèm danh mục có sẵn."""
        q = (query or "").strip()
        if len(q) < 2:
            return []
        cache_key = f"{q.lower()}::{limit}"
        cache = getattr(self, "_suggest_cache", None)
        if cache is None:
            self._suggest_cache: Dict[str, List[Dict[str, Any]]] = {}
            cache = self._suggest_cache
        if cache_key in cache:
            return cache[cache_key]

        categories = self._get_db_categories()
        cat_name_map = {c["id"]: c["name"] for c in categories}

        items = ai_client.suggest_vn_plants(query=q, categories=categories, limit=limit)
        if not items:
            items = self._search_camnangcaytrong_titles(q, limit=limit)

        enriched: List[Dict[str, Any]] = []
        for it in items[:limit]:
            cid = it.get("categoryId")
            enriched.append({
                "vietnameseName": it.get("vietnameseName") or "",
                "englishName": it.get("englishName") or "",
                "scientificName": it.get("scientificName") or "",
                "categoryId": cid,
                "categoryName": cat_name_map.get(cid, "") if cid else "",
                "source": it.get("source") or "ai_suggest",
            })

        if enriched:
            if len(cache) >= 150:
                cache.clear()
            cache[cache_key] = enriched
        return enriched

    def ensure_schema(self) -> None:
        with db_cursor(commit=True) as cur:
            cols = [
                ("tenTiengAnh", "VARCHAR(200) NULL"),
                ("tenKhoaHoc", "VARCHAR(200) NULL"),
                ("nguonDuLieu", "VARCHAR(30) NULL"),
                ("maNguonDuLieu", "VARCHAR(64) NULL"),
                ("trangThaiDongBo", "VARCHAR(30) NOT NULL DEFAULT 'ChuaDongBo'"),
                ("chuKySong", "VARCHAR(120) NULL"),
                ("anhSang", "VARCHAR(255) NULL"),
                ("nhuCauNuoc", "VARCHAR(255) NULL"),
                ("doPhDat", "VARCHAR(100) NULL"),
                ("luuYDocTinh", "TEXT NULL"),
                ("duongDanThongSo", "VARCHAR(500) NULL"),
                ("duongDanCamNang", "VARCHAR(500) NULL"),
                ("duongDanSauBenh", "VARCHAR(500) NULL"),
            ]
            for col_name, col_def in cols:
                cur.execute(
                    """
                    SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'GiongCay' AND COLUMN_NAME = %s
                    """,
                    (col_name,),
                )
                if int(cur.fetchone()["cnt"] or 0) == 0:
                    cur.execute(f"ALTER TABLE GiongCay ADD COLUMN {col_name} {col_def}")

            # Nâng cấp ChiTietCamNang.noiDungBuoc từ VARCHAR(200) -> TEXT để lưu đầy đủ quy trình kỹ thuật chuyên sâu
            cur.execute(
                """
                SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ChiTietCamNang' AND COLUMN_NAME = 'noiDungBuoc'
                """
            )
            col_info = cur.fetchone()
            if col_info and str(col_info.get("DATA_TYPE") or "").lower() == "varchar":
                cur.execute("ALTER TABLE ChiTietCamNang MODIFY COLUMN noiDungBuoc TEXT NOT NULL")

    # ================= NGUỒN DỮ LIỆU VIỆT NAM: CAMNANGCAYTRONG.COM =================
    def _fetch_camnangcaytrong(self, vn_query: str) -> Optional[Dict[str, Any]]:
        """Tra cứu trực tiếp bằng tiếng Việt trên camnangcaytrong.com (hồ sơ từ điển -ctd*.html + bài kỹ thuật -nd*.html)."""
        q = (vn_query or "").strip()
        if len(q) < 2:
            return None

        # Xây danh sách truy vấn thử: tên gốc trước, nếu >=3 từ thì thử thêm cụm 2 từ gốc (VD: 'Cà chua bi' -> 'Cà chua')
        queries_to_try = [q]
        words_q = q.split()
        if len(words_q) >= 3:
            shorter = " ".join(words_q[:2]).strip()
            if len(shorter) >= 3 and shorter.lower() != q.lower():
                queries_to_try.append(shorter)

        matched: List[str] = []
        used_phrase = ""
        for cur_q in queries_to_try:
            search_url = f"https://camnangcaytrong.com/tim-kiem?q={urllib.parse.quote(cur_q)}"
            html = _http_get_html(search_url, timeout=12)
            if not html:
                continue
            all_links = list(dict.fromkeys(re.findall(r'href="(/[a-z0-9\-]+-(?:ctd|nd)\d+\.html)"', html, flags=re.I)))
            if not all_links:
                continue

            norm_tokens = [t for t in re.sub(r"[^a-z0-9]+", " ", self._strip_vn_accents(cur_q)).split() if t]
            if not norm_tokens:
                continue
            # Bỏ tiền tố phân loại chung chỉ khi còn lại >=1 từ định danh rõ
            core_tokens = [t for t in norm_tokens if t not in ("cay", "giong", "hat")]
            if not core_tokens:
                core_tokens = norm_tokens
            phrase_slug = "-".join(core_tokens)

            def _is_relevant_link(path: str) -> bool:
                slug = re.sub(r"-(?:ctd|nd)\d+\.html$", "", path.lstrip("/").lower())
                padded = f"-{slug}-"
                if f"-{phrase_slug}-" in padded:
                    return True
                slug_words = set(slug.split("-"))
                # Bắt buộc khớp TOÀN BỘ từ khóa lõi theo ranh giới từ (tránh 'bi' khớp nhầm 'binh'/'chuan-bi')
                return all(tk in slug_words for tk in core_tokens)

            rel_links = [p for p in all_links if _is_relevant_link(p)]
            if rel_links:
                matched = rel_links
                used_phrase = phrase_slug
                break

        if not matched:
            return None

        def _score_link(path: str) -> int:
            slug = re.sub(r"-(?:ctd|nd)\d+\.html$", "", path.lstrip("/").lower())
            score = 0
            if used_phrase and f"-{used_phrase}-" in f"-{slug}-":
                score += 30
            if "-ctd" in path.lower():
                score += 20  # Ưu tiên trang hồ sơ từ điển loài chuẩn
                # Ưu tiên slug ngắn sát tên loài (VD: cay-ca-chua-ctd...)
                if slug in (used_phrase, f"cay-{used_phrase}", f"hoa-{used_phrase}"):
                    score += 25
            if "ky-thuat-trong" in slug or "cach-trong" in slug:
                score += 12
            return score

        ranked = sorted(matched, key=_score_link, reverse=True)
        profile_path = next((p for p in ranked if "-ctd" in p.lower()), None)
        guide_path = next((p for p in ranked if "-nd" in p.lower() and ("ky-thuat" in p.lower() or "cach-trong" in p.lower() or "trong-" in p.lower())), None)
        if not guide_path:
            guide_path = next((p for p in ranked if "-nd" in p.lower()), None)

        chosen_urls: List[str] = []
        spec_url = ""
        guide_url = ""
        pest_url = ""
        prof_html = ""
        text_parts: List[str] = []
        sci_found = ""
        en_found = ""
        api_id = ""

        if profile_path:
            u_prof = f"https://camnangcaytrong.com{profile_path}"
            prof_html = _http_get_html(u_prof, timeout=12)
            if prof_html:
                chosen_urls.append(u_prof)
                spec_url = u_prof
                m_id = re.search(r"-(ctd\d+)\.html", profile_path, flags=re.I)
                if m_id:
                    api_id = m_id.group(1)
                # Trích xuất Danh pháp hai phần & Tên tiếng Anh từ trang hồ sơ
                plain_prof = html_lib.unescape(re.sub(r"<[^>]+>", " ", prof_html))
                plain_prof = re.sub(r"\s+", " ", plain_prof)
                m_sci = re.search(r"Danh pháp hai phần\s*:\s*([A-Z][a-z]+\s+[a-z×\-]+(?:\s+(?:subsp\.|var\.)\s+[a-z]+)?)", plain_prof)
                if m_sci:
                    sci_found = m_sci.group(1).strip()
                m_en = re.search(r"Cẩm nang cây[^:(]{1,50}\(([A-Za-z][A-Za-z\s\-]{2,40})\)", plain_prof)
                if m_en:
                    en_found = m_en.group(1).strip()
                prof_text = _extract_vn_paragraphs(prof_html, max_chars=3400)
                if prof_text:
                    text_parts.append(f"[Hồ sơ camnangcaytrong.com]\n{prof_text}")

        if guide_path:
            u_guide = f"https://camnangcaytrong.com{guide_path}"
            guide_html = _http_get_html(u_guide, timeout=12)
            if guide_html:
                chosen_urls.append(u_guide)
                guide_url = u_guide
                if not api_id:
                    m_id = re.search(r"-(nd\d+)\.html", guide_path, flags=re.I)
                    if m_id:
                        api_id = m_id.group(1)
                guide_text = _extract_vn_paragraphs(guide_html, max_chars=5600)
                if guide_text:
                    text_parts.append(f"[Kỹ thuật canh tác camnangcaytrong.com]\n{guide_text}")

        # 3. Khai thác sâu bệnh & biện pháp phòng trừ từ camnangcaytrong.com (-sd*.html, -bd*.html hoặc bài sâu bệnh -nd*.html)
        pest_info = self._extract_pest_and_disease_data(
            prof_html=prof_html,
            profile_url=spec_url,
            crop_query=q,
            used_phrase=used_phrase,
        )
        if pest_info:
            if pest_info.get("pestUrl"):
                pest_url = pest_info["pestUrl"]
                if pest_url not in chosen_urls:
                    chosen_urls.append(pest_url)
            if pest_info.get("text"):
                text_parts.append(pest_info["text"])

        if not text_parts:
            return None

        return {
            "source": "camnangcaytrong",
            "apiId": api_id or "vn",
            "scientificName": sci_found,
            "englishName": en_found,
            "urls": chosen_urls,
            "specUrl": spec_url or guide_url,
            "guideUrl": guide_url or spec_url,
            "pestUrl": pest_url or (f"{spec_url}#sau-benh" if spec_url and "-ctd" in spec_url.lower() else ""),
            "text": "\n\n".join(text_parts),
        }

    def _extract_pest_and_disease_data(
        self,
        prof_html: str,
        profile_url: str,
        crop_query: str,
        used_phrase: str = "",
    ) -> Optional[Dict[str, Any]]:
        """
        Khai thác trực tiếp danh sách Sâu hại (-sd*.html) và Bệnh hại (-bd*.html) từ trang hồ sơ loài
        trên camnangcaytrong.com, cào song song chi tiết triệu chứng & biện pháp phòng trừ của tối đa
        3 sâu hại + 3 bệnh hại tiêu biểu, và gắn đường link gốc (#sau-benh hoặc bài sâu bệnh -nd*.html).
        """
        def _clean_anchor(raw: str) -> str:
            return re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", " ", raw))).strip()

        def _extract_unique_items(html_src: str, pattern: str) -> List[Tuple[str, str]]:
            items: List[Tuple[str, str]] = []
            seen = set()
            for href, label_raw in re.findall(pattern, html_src, flags=re.S | re.I):
                if href in seen:
                    continue
                label = _clean_anchor(label_raw)
                if len(label) < 2:
                    continue
                seen.add(href)
                items.append((href, label))
            return items

        def _extract_control_focused(detail_html: str, max_chars: int = 1050) -> str:
            full = _extract_vn_paragraphs(detail_html, max_chars=5000)
            if not full:
                return ""
            low = full.lower()
            # Ưu tiên giữ phần triệu chứng ngắn ở đầu + phần biện pháp phòng trừ / quản lý cụ thể
            ctrl_pos = -1
            for kw in ("biện pháp phòng trừ", "biện pháp quản lý", "phòng trừ", "phòng trị", "cách trị", "biện pháp"):
                idx = low.find(kw)
                if idx >= 0:
                    ctrl_pos = idx
                    break
            if ctrl_pos > 360:
                symptom_part = full[:340].rstrip()
                control_part = full[max(0, ctrl_pos - 20): ctrl_pos + (max_chars - 360)].strip()
                return f"{symptom_part}...\n{control_part}"
            return full[:max_chars]

        diseases: List[Tuple[str, str]] = []
        pests: List[Tuple[str, str]] = []
        if prof_html:
            diseases = _extract_unique_items(prof_html, r'<a[^>]+href="(/[a-z0-9\-]+-bd\d+\.html)"[^>]*>(.*?)</a>')
            pests = _extract_unique_items(prof_html, r'<a[^>]+href="(/[a-z0-9\-]+-sd\d+\.html)"[^>]*>(.*?)</a>')

        if diseases or pests:
            pest_url = f"{profile_url}#sau-benh" if (profile_url and 'id="sau-benh"' in prof_html.lower()) else (
                f"https://camnangcaytrong.com{(diseases or pests)[0][0]}"
            )
            lines: List[str] = ["[Sâu hại & Bệnh hại + Biện pháp phòng trừ từ camnangcaytrong.com]"]
            if pests:
                lines.append("Danh sách sâu hại chính: " + "; ".join(lbl for _, lbl in pests[:12]))
            if diseases:
                lines.append("Danh sách bệnh hại chính: " + "; ".join(lbl for _, lbl in diseases[:12]))

            targets: List[Tuple[str, str, str]] = []
            for href, lbl in pests[:3]:
                targets.append(("Sâu hại", lbl, f"https://camnangcaytrong.com{href}"))
            for href, lbl in diseases[:3]:
                targets.append(("Bệnh hại", lbl, f"https://camnangcaytrong.com{href}"))

            def _fetch_one(item: Tuple[str, str, str]) -> Optional[str]:
                kind, lbl, full_url = item
                h = _http_get_html(full_url, timeout=10)
                if not h:
                    return None
                snippet = _extract_control_focused(h, max_chars=950)
                if not snippet:
                    return None
                return f"--- {kind}: {lbl} ({full_url}) ---\n{snippet}"

            with ThreadPoolExecutor(max_workers=min(6, max(1, len(targets)))) as ex:
                for block in ex.map(_fetch_one, targets):
                    if block:
                        lines.append(block)

            return {
                "pestUrl": pest_url,
                "text": "\n".join(lines)[:6200],
            }

        # Trường hợp loài chưa có trang hồ sơ -ctd*.html -> tìm bài viết sâu bệnh riêng (-nd*.html) trên camnangcaytrong.com
        if crop_query:
            q_pest = f"sâu bệnh {crop_query}"
            h_search = _http_get_html(f"https://camnangcaytrong.com/tim-kiem?q={urllib.parse.quote(q_pest)}", timeout=10)
            if h_search:
                cand_links = list(dict.fromkeys(re.findall(r'href="(/[a-z0-9\-]+-nd\d+\.html)"', h_search, flags=re.I)))
                core_tokens = [
                    t for t in re.sub(r"[^a-z0-9]+", " ", self._strip_vn_accents(crop_query)).split()
                    if t and t not in ("cay", "giong", "hat", "rau")
                ]
                pest_kw = ("sau-benh", "phong-tru", "benh-hai", "sau-hai", "sau-an", "benh-tren")
                for path in cand_links:
                    slug = re.sub(r"-nd\d+\.html$", "", path.lstrip("/").lower())
                    slug_words = set(slug.split("-"))
                    has_crop = (used_phrase and f"-{used_phrase}-" in f"-{slug}-") or (
                        bool(core_tokens) and all(tk in slug_words for tk in core_tokens)
                    )
                    if has_crop and any(pk in slug for pk in pest_kw):
                        art_url = f"https://camnangcaytrong.com{path}"
                        art_html = _http_get_html(art_url, timeout=10)
                        art_txt = _extract_vn_paragraphs(art_html, max_chars=4000) if art_html else ""
                        if art_txt:
                            return {
                                "pestUrl": art_url,
                                "text": f"[Sâu hại & Bệnh hại + Biện pháp phòng trừ từ camnangcaytrong.com ({art_url})]\n{art_txt}",
                            }
        return None

    def _strip_vn_accents(self, s: str) -> str:
        import unicodedata
        nfd = unicodedata.normalize("NFD", str(s or "").lower().replace("đ", "d"))
        return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")

    def fetch_vn_primary_data(self, vn_name: str) -> Optional[Dict[str, Any]]:
        """Cào dữ liệu thực tế từ camnangcaytrong.com theo tên tiếng Việt."""
        base_q = _clean_base_vn_crop_name(vn_name)
        if len(base_q) < 2:
            return None

        cn_data = self._fetch_camnangcaytrong(base_q)
        if not cn_data:
            return None

        urls = list(cn_data.get("urls") or [])
        spec_url = cn_data.get("specUrl") or (urls[0] if urls else "")
        guide_url = cn_data.get("guideUrl") or spec_url
        pest_url = cn_data.get("pestUrl") or ""
        return {
            "source": "camnangcaytrong",
            "apiId": cn_data.get("apiId") or "vn",
            "scientificName": cn_data.get("scientificName") or "",
            "englishName": cn_data.get("englishName") or "",
            "urls": urls,
            "specSourceUrl": spec_url,
            "guideSourceUrl": guide_url,
            "pestSourceUrl": pest_url,
            "vnReferenceText": str(cn_data.get("text") or "")[:15500],
        }

    def _resolve_source_urls(self, matched_detail: Optional[Dict[str, Any]] = None) -> Tuple[str, str, str]:
        """Tách rõ 3 đường link gốc trên camnangcaytrong.com: (specSourceUrl, guideSourceUrl, pestSourceUrl)."""
        det = matched_detail or {}
        spec_url = str(det.get("specSourceUrl") or "").strip()
        guide_url = str(det.get("guideSourceUrl") or "").strip()
        pest_url = str(det.get("pestSourceUrl") or "").strip()
        raw_urls = [str(u).strip() for u in (det.get("urls") or []) if str(u).strip()]

        if not spec_url and raw_urls:
            spec_url = next((u for u in raw_urls if "-ctd" in u.lower()), raw_urls[0])
        if not guide_url and raw_urls:
            guide_url = next((u for u in raw_urls if "-nd" in u.lower()), raw_urls[-1])
        if not guide_url and spec_url:
            guide_url = spec_url
        if not pest_url and raw_urls:
            pest_url = next((u for u in raw_urls if "#sau-benh" in u.lower() or "-bd" in u.lower() or "-sd" in u.lower()), "")
        return spec_url[:500], guide_url[:500], pest_url[:500]

    def preview_variety_data(
        self,
        vn_name: str,
        english_name: Optional[str] = None,
        scientific_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Cào dữ liệu từ camnangcaytrong.com & chuẩn hóa qua Gemini AI trả bản nháp xem trước (CHƯA ghi MySQL)."""
        vn_clean = (vn_name or "").strip()
        cur_en = (english_name or "").strip()
        cur_sci = (scientific_name or "").strip()
        if not vn_clean and not cur_en and not cur_sci:
            return {
                "success": False,
                "status": "needs_manual",
                "message": "Vui lòng nhập tên cây giống tiếng Việt hoặc tải ảnh cây con để AI tra cứu!",
            }

        categories = self._get_db_categories()
        cat_name_map = {c["id"]: c["name"] for c in categories}
        suggested_cat_id: Optional[int] = None

        matched_detail: Optional[Dict[str, Any]] = None
        vn_ref_text = ""
        source_urls: List[str] = []

        # 1. Cào trực tiếp bằng tiếng Việt từ camnangcaytrong.com
        if vn_clean:
            vn_primary = self.fetch_vn_primary_data(vn_clean)
            if vn_primary:
                vn_ref_text = vn_primary["vnReferenceText"]
                source_urls = vn_primary["urls"]
                matched_detail = {
                    "apiId": vn_primary["apiId"],
                    "source": "camnangcaytrong",
                    "commonName": cur_en or vn_primary.get("englishName") or "",
                    "scientificName": cur_sci or vn_primary.get("scientificName") or "",
                    "urls": source_urls,
                    "specSourceUrl": vn_primary.get("specSourceUrl") or "",
                    "guideSourceUrl": vn_primary.get("guideSourceUrl") or "",
                    "pestSourceUrl": vn_primary.get("pestSourceUrl") or "",
                }

        # 2. Nếu giống cây đặc thù chưa có bài trên camnangcaytrong.com -> Gemini AI tổng hợp kiến thức nông học VN
        if matched_detail is None:
            matched_detail = {
                "apiId": "vn_ai",
                "source": "vn_ai",
                "commonName": cur_en or "",
                "scientificName": cur_sci or "",
            }

        final_sci = (matched_detail.get("scientificName") or cur_sci or "").strip()
        final_en = (cur_en or matched_detail.get("commonName") or "").strip()
        final_source = matched_detail.get("source") or "camnangcaytrong"
        final_api_id = str(matched_detail.get("apiId") or "")
        spec_source_url, guide_source_url, pest_source_url = self._resolve_source_urls(matched_detail)
        if not source_urls:
            source_urls = [u for u in dict.fromkeys([spec_source_url, guide_source_url, pest_source_url]) if u]

        localized = ai_client.localize_plant_guide(
            vietnamese_name=vn_clean or final_en,
            scientific_name=final_sci,
            english_name=final_en,
            raw_attributes=matched_detail,
            api_source=final_source,
            vn_reference_text=vn_ref_text,
            categories=categories,
        )
        if not localized.get("usedAI"):
            return {
                "success": False,
                "status": "ai_error",
                "message": localized.get("error") or "Không thể tổng hợp dữ liệu từ Gemini AI. Vui lòng thử lại.",
            }
        # Tự động gán danh mục có sẵn hoặc TỰ ĐỘNG THÊM DANH MỤC MỚI vào DanhMucGiongCay nếu chưa thuộc nhóm nào
        suggested_cat_id, suggested_cat_name, category_auto_created = self._ensure_or_create_category(
            suggested_id=localized.get("suggestedCategoryId"),
            new_name=localized.get("newCategoryName"),
            new_desc=localized.get("newCategoryDescription"),
            categories=categories,
        )
        if suggested_cat_id and suggested_cat_name:
            cat_name_map[suggested_cat_id] = suggested_cat_name
        if not final_sci and localized.get("scientificName"):
            final_sci = str(localized.get("scientificName")).strip()
        if not final_en and localized.get("englishName"):
            final_en = str(localized.get("englishName")).strip()

        specs = localized.get("specs") or {}
        guide = localized.get("guide") or {}
        raw_steps = guide.get("steps") if isinstance(guide.get("steps"), list) else []
        steps_lines = []
        for idx, st in enumerate(raw_steps, 1):
            st_title = str(st.get("title") or f"Phần {idx}").strip()
            st_content = str(st.get("content") or "").strip()
            if st_content:
                if "\n" in st_content:
                    steps_lines.append(f"{st_title}:\n{st_content}")
                else:
                    steps_lines.append(f"{st_title}: {st_content}")

        growing_days = specs.get("thoiGianSinhTruong")
        try:
            growing_days_int = int(growing_days) if growing_days else 45
            if growing_days_int <= 0:
                growing_days_int = 45
        except Exception:
            growing_days_int = 45

        source_label_map = {
            "camnangcaytrong": "Cẩm nang Cây trồng (camnangcaytrong.com)",
            "vn_ai": "Gemini AI Nông học VN",
        }
        readable_source = source_label_map.get(final_source, final_source.upper())
        suggested_cat_name = cat_name_map.get(suggested_cat_id, "") if suggested_cat_id else ""

        return {
            "success": True,
            "status": "preview",
            "source": final_source,
            "sourceLabel": readable_source,
            "sourceUrls": source_urls,
            "specSourceUrl": spec_source_url,
            "guideSourceUrl": guide_source_url,
            "pestSourceUrl": pest_source_url,
            "apiId": final_api_id,
            "plantApiSource": final_source,
            "plantApiId": final_api_id,
            "scientificName": final_sci,
            "englishName": final_en,
            "suggestedCategoryId": suggested_cat_id,
            "suggestedCategoryName": suggested_cat_name,
            "categoryAutoCreated": category_auto_created,
            "usedAI": bool(localized.get("usedAI")),
            "specs": {
                "growingDays": growing_days_int,
                "season": specs.get("muaVuTrong") or "Quanh năm",
                "soilType": specs.get("loaiDatPhuHop") or "Đất tơi xốp, giàu mùn hữu cơ",
                "temperature": specs.get("nhietDoPhuHop") or "20°C - 30°C",
                "characteristics": specs.get("dacDiem") or "",
                "description": guide.get("summary") or specs.get("dacDiem") or "",
                "lifeCycle": specs.get("chuKySong") or "",
                "sunlight": specs.get("anhSang") or "",
                "watering": specs.get("nhuCauNuoc") or "",
                "soilPh": specs.get("doPhDat") or "",
                "toxicityNote": specs.get("luuYDocTinh") or "",
            },
            "guide": {
                "title": guide.get("title") or f"Cẩm nang trồng và chăm sóc {vn_clean}",
                "summary": guide.get("summary") or "",
                "detail": "\n\n".join(steps_lines),
                "pestManagement": guide.get("pestManagement") or "",
                "steps": raw_steps,
            },
            "message": (
                f"AI đã điền sẵn thông số & cẩm nang 4 bước cho '{vn_clean}' từ {readable_source}"
                + (f" • Tự xếp danh mục: {suggested_cat_name}" if suggested_cat_name else "")
                + ". Hãy kiểm tra lại rồi bấm Lưu!"
            ),
        }

    def identify_and_preview_image(self, image_bytes: bytes, mime_type: str = "image/jpeg") -> Dict[str, Any]:
        """Nhận diện ảnh cây con bằng Gemini Vision (phạm vi mở rộng toàn bộ cây trồng VN), tự động xếp danh mục & điền form."""
        categories = self._get_db_categories()
        cat_name_map = {c["id"]: c["name"] for c in categories}

        vision = ai_client.identify_plant_from_image(image_bytes, mime_type=mime_type, categories=categories)
        if not vision:
            return {
                "success": False,
                "status": "vision_error",
                "message": "Không thể phân tích ảnh lúc này (kiểm tra kết nối Gemini AI). Bạn có thể thử lại hoặc nhập tên cây trực tiếp.",
            }

        if vision.get("isPlant") is False:
            return {
                "success": False,
                "status": "not_a_plant",
                "message": "Ảnh tải lên không giống cây trồng hoặc cây giống. Vui lòng chụp rõ lá/thân cây con rồi thử lại!",
                "identification": vision,
            }

        vn_name = str(vision.get("vietnameseName") or "").strip()
        en_name = str(vision.get("englishName") or "").strip()
        sci_name = str(vision.get("scientificName") or "").strip()
        confidence = str(vision.get("confidence") or "trung_binh").strip().lower()
        reasoning = str(vision.get("reasoning") or "").strip()
        cat_id, cat_name, vision_cat_created = self._ensure_or_create_category(
            suggested_id=vision.get("suggestedCategoryId"),
            new_name=vision.get("newCategoryName"),
            new_desc=vision.get("newCategoryDescription"),
            categories=categories,
        )
        if cat_id and cat_name:
            cat_name_map[cat_id] = cat_name

        raw_cands = vision.get("candidates") if isinstance(vision.get("candidates"), list) else []
        norm_cands = []
        seen_names = set()
        for c in raw_cands[:4]:
            if not isinstance(c, dict):
                continue
            cname = str(c.get("vietnameseName") or "").strip()
            if not cname or cname.lower() in seen_names:
                continue
            seen_names.add(cname.lower())
            cid = c.get("categoryId")
            try:
                cid = int(cid) if cid is not None and int(cid) in cat_name_map else cat_id
            except Exception:
                cid = cat_id
            norm_cands.append({
                "vietnameseName": cname,
                "englishName": str(c.get("englishName") or "").strip(),
                "scientificName": str(c.get("scientificName") or "").strip(),
                "categoryId": cid,
                "categoryName": cat_name_map.get(cid, "") if cid else "",
                "confidence": str(c.get("confidence") or "trung_binh").strip().lower(),
                "reason": str(c.get("reason") or "").strip(),
            })

        if vn_name and vn_name.lower() not in seen_names:
            norm_cands.insert(0, {
                "vietnameseName": vn_name,
                "englishName": en_name,
                "scientificName": sci_name,
                "categoryId": cat_id,
                "categoryName": cat_name_map.get(cat_id, "") if cat_id else "",
                "confidence": confidence,
                "reason": reasoning,
            })

        identification = {
            "vietnameseName": vn_name,
            "englishName": en_name,
            "scientificName": sci_name,
            "suggestedCategoryId": cat_id,
            "suggestedCategoryName": cat_name_map.get(cat_id, "") if cat_id else "",
            "categoryAutoCreated": vision_cat_created,
            "confidence": confidence,
            "reasoning": reasoning,
            "candidates": norm_cands[:4],
        }

        # Nếu độ tin cậy cao -> tự động tra cứu nguồn Việt Nam và điền trọn bộ dữ liệu luôn!
        if confidence == "cao" and vn_name:
            preview_res = self.preview_variety_data(
                vn_name=vn_name,
                english_name=en_name or None,
                scientific_name=sci_name or None,
            )
            if preview_res.get("status") == "preview":
                if not preview_res.get("suggestedCategoryId") and cat_id:
                    preview_res["suggestedCategoryId"] = cat_id
                    preview_res["suggestedCategoryName"] = cat_name_map.get(cat_id, "")
                if vision_cat_created:
                    preview_res["categoryAutoCreated"] = True
                auto_cat_note = (
                    f" • Đã tự thêm danh mục mới: {preview_res.get('suggestedCategoryName')}"
                    if preview_res.get("categoryAutoCreated") and preview_res.get("suggestedCategoryName")
                    else (f" • Danh mục: {preview_res.get('suggestedCategoryName')}" if preview_res.get("suggestedCategoryName") else "")
                )
                return {
                    "success": True,
                    "status": "identified_and_filled",
                    "identification": identification,
                    "preview": preview_res,
                    "message": (
                        f"AI nhận diện: {vn_name} ({sci_name}) và đã tự điền toàn bộ thông số + cẩm nang từ {preview_res.get('sourceLabel', 'nguồn VN')}"
                        + auto_cat_note
                        + ". Hãy kiểm tra lại rồi bấm Lưu!"
                    ),
                }

        # Nếu cây con còn nhỏ / độ tin cậy trung bình-thấp -> trả 3-4 gợi ý để nhân viên bấm 1-click chọn chuẩn
        return {
            "success": True,
            "status": "needs_confirmation",
            "identification": identification,
            "preview": None,
            "message": f"AI dự đoán gần nhất là '{vn_name}' (độ tin cậy: {confidence}). Hãy bấm chọn 1 loài đúng nhất bên dưới để tự điền dữ liệu & xếp danh mục!",
        }

plant_api_service = PlantApiService()
