import html as html_lib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

from backend.db_mysql import db_cursor
from backend.services.gemini_ai_service import ai_client

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)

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


def _http_get_json(url: str, timeout: int = 12) -> Optional[Dict[str, Any]]:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (HoaNongSeedlingsPlantAPI/1.0)", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status >= 400:
                return None
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"[PlantAPI] GET failed ({url.split('?')[0]}): {exc}")
        return None


def _is_upgrade_placeholder(val: Any) -> bool:
    if isinstance(val, str):
        return "upgrade plans" in val.lower()
    if isinstance(val, list):
        return any("upgrade plans" in str(x).lower() for x in val)
    return False


class PlantApiService:
    """
    Dịch vụ Luồng 2 — Tra cứu thực vật & Chuẩn hóa nông học Việt Nam:
    - Gợi ý mở rộng toàn bộ cây trồng VN (Gemini AI + camnangcaytrong.com) theo danh mục động MySQL.
    - Nhận diện ảnh cây con bằng Gemini Vision.
    - Ưu tiên nguồn Việt Nam (camnangcaytrong.com + khuyennongvn.gov.vn), dự phòng Perenual API / GBIF.
    - Trả bản nháp xem trước (preview) để nhân viên duyệt trước khi lưu vào GiongCay + CamNang.
    """

    def _get_perenual_key(self) -> str:
        load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)
        return os.getenv("PERENUAL_API_KEY", "").strip()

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

    # ================= TRA CỨU PERENUAL / GBIF (DỰ PHÒNG) =================
    # ================= NGUỒN CHÍNH VIỆT NAM: CAMNANGCAYTRONG.COM + KHUYENNONGVN.GOV.VN =================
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
                prof_text = _extract_vn_paragraphs(prof_html, max_chars=3200)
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
                guide_text = _extract_vn_paragraphs(guide_html, max_chars=4500)
                if guide_text:
                    text_parts.append(f"[Kỹ thuật canh tác camnangcaytrong.com]\n{guide_text}")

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
            "text": "\n\n".join(text_parts),
        }

    def _fetch_khuyennongvn(self, vn_query: str) -> Optional[Dict[str, Any]]:
        """Tra cứu quy trình kỹ thuật chính thống từ Trung tâm Khuyến nông Quốc gia (khuyennongvn.gov.vn)."""
        q = (vn_query or "").strip()
        if len(q) < 2:
            return None

        # Tìm trực tiếp theo tên cây trước (bắt được cả "Kỹ thuật trồng rau mồng tơi an toàn"),
        # sau đó bổ sung truy vấn "kỹ thuật trồng {q}" nếu cần để không sót bài kỹ thuật.
        all_hits: List[Dict[str, Any]] = []
        seen_urls = set()
        for search_term in (q, f"kỹ thuật trồng {q}"):
            params = urllib.parse.urlencode({
                "action": "search",
                "q": search_term,
                "type": "new",
                "mode": "4",
                "cat": "0",
                "range": "all",
                "page": "1",
            })
            data = _http_get_json(f"https://khuyennongvn.gov.vn/Services/home/timkiem.ashx?{params}", timeout=12)
            hits = (data or {}).get("hits") if isinstance(data, dict) else None
            if hits and isinstance(hits, list):
                for h in hits[:12]:
                    u = str(h.get("url") or "").strip()
                    if u and u not in seen_urls:
                        seen_urls.add(u)
                        all_hits.append(h)
            if all_hits and search_term == q:
                # Nếu đã có bài có tiêu đề chứa tên cây + "kỹ thuật"/"quy trình" -> không cần gọi truy vấn thứ 2
                q_norm = self._strip_vn_accents(q)
                if any(
                    q_norm in self._strip_vn_accents(str(h.get("title") or ""))
                    and any(k in self._strip_vn_accents(str(h.get("title") or "")) for k in ("ky thuat", "quy trinh", "cham soc", "huong dan"))
                    for h in all_hits
                ):
                    break

        if not all_hits:
            return None

        norm_tokens = [
            t for t in re.sub(r"[^a-z0-9]+", " ", self._strip_vn_accents(q)).split()
            if t and t not in ("cay", "giong")
        ]
        phrase = " ".join(norm_tokens)

        non_guide_url_parts = (
            "/guong-san-xuat-gioi/",
            "/hoat-dong-khuyen-nong/",
            "/su-kien-khuyen-nong/",
            "/diem-tin-",
            "/thong-tin-huan-luyen/",
            "/30-nam-hoat-dong-",
            "/tin-tuc-",
            "/thong-tin-thi-truong/",
            "/chinh-sach-",
        )
        tech_url_parts = (
            "/ky-thuat-trong-trot/",
            "/thu-vien-sach-kn/",
            "/tu-van-khuyen-nong/",
            "/khcn-trong-nuoc/",
        )
        tech_title_keywords = (
            "ky thuat trong",
            "ky thuat cham soc",
            "ky thuat canh tac",
            "ky thuat gieo",
            "ky thuat uom",
            "quy trinh trong",
            "quy trinh san xuat",
            "quy trinh ky thuat",
            "huong dan trong",
            "huong dan ky thuat",
            "cach trong",
            "bien phap ky thuat",
            "cham soc cay",
        )
        news_title_keywords = (
            "hoi thao",
            "toa dam",
            "tham quan",
            "tap huan",
            "khuyen khich nong dan",
            "hieu qua kinh te cao",
            "diem tin",
            "hoc tap kinh nghiem",
        )

        def _hit_matches_crop(h: Dict[str, Any]) -> bool:
            u_clean = re.sub(r"\s+", "", str(h.get("url") or "")).lower()
            if any(bad in u_clean for bad in non_guide_url_parts):
                return False

            t_norm = re.sub(r"[^a-z0-9]+", " ", self._strip_vn_accents(str(h.get("title") or "")))
            if any(bad_t in t_norm for bad_t in news_title_keywords):
                return False

            # Bắt buộc phải là bài hướng dẫn kỹ thuật thật (chuyên mục kỹ thuật hoặc tiêu đề kỹ thuật)
            is_tech_guide = any(tp in u_clean for tp in tech_url_parts) or any(kw in t_norm for kw in tech_title_keywords)
            if not is_tech_guide:
                return False

            hay = re.sub(
                r"[^a-z0-9]+",
                " ",
                self._strip_vn_accents(f"{h.get('title') or ''} {h.get('summary') or ''}"),
            )
            padded = f" {hay} "
            if phrase and f" {phrase} " in padded:
                return True
            return bool(norm_tokens) and all(f" {tk} " in padded for tk in norm_tokens)

        def _score_hit(h: Dict[str, Any]) -> int:
            t_low = re.sub(r"[^a-z0-9]+", " ", self._strip_vn_accents(str(h.get("title") or "")))
            u_low = re.sub(r"\s+", "", str(h.get("url") or "")).lower()
            sc = 0
            if phrase and f" {phrase} " in f" {t_low} ":
                sc += 60
            sc += sum(12 for tk in norm_tokens if f" {tk} " in f" {t_low} ")
            if any(k in t_low for k in tech_title_keywords):
                sc += 35
            if "ky-thuat-trong-trot" in u_low or "thu-vien-sach-kn" in u_low:
                sc += 25
            elif "khcn-trong-nuoc" in u_low or "tu-van-khuyen-nong" in u_low:
                sc += 12
            return sc

        relevant_hits = [h for h in all_hits if _hit_matches_crop(h)]
        ranked_hits = sorted(relevant_hits, key=_score_hit, reverse=True)
        top = ranked_hits[0] if ranked_hits else None
        if not top or not top.get("url"):
            return None

        art_url = re.sub(r"\s+", "", str(top["url"] or ""))
        if art_url.startswith("/"):
            art_url = f"https://khuyennongvn.gov.vn{art_url}"
        art_html = _http_get_html(art_url, timeout=14)
        art_text = _extract_vn_paragraphs(art_html, max_chars=7500) if art_html else ""
        summary = str(top.get("summary") or "").strip()
        combined = f"Tiêu đề: {top.get('title', '')}\n{summary}\n{art_text}".strip()
        if len(combined) < 250:
            return None

        return {
            "source": "khuyennongvn",
            "apiId": f"kn{top.get('id', '')}",
            "urls": [art_url],
            "guideUrl": art_url,
            "text": f"[Khuyến nông Quốc gia - khuyennongvn.gov.vn]\n{combined[:7800]}",
        }

    def _strip_vn_accents(self, s: str) -> str:
        import unicodedata
        nfd = unicodedata.normalize("NFD", str(s or "").lower().replace("đ", "d"))
        return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")

    def fetch_vn_primary_data(self, vn_name: str) -> Optional[Dict[str, Any]]:
        """Kết hợp nguồn #1 (camnangcaytrong.com) và nguồn #2 (khuyennongvn.gov.vn) theo tên tiếng Việt."""
        base_q = _clean_base_vn_crop_name(vn_name)
        if len(base_q) < 2:
            return None

        cn_data = self._fetch_camnangcaytrong(base_q)
        kn_data = self._fetch_khuyennongvn(base_q)

        if not cn_data and not kn_data:
            return None

        parts: List[str] = []
        urls: List[str] = []
        sources: List[str] = []
        api_id = ""
        sci_name = ""
        en_name = ""

        # Ưu tiên đặt bài Khuyến nông Quốc gia lên trước vì chứa số liệu định lượng kỹ thuật chi tiết nhất
        if kn_data:
            parts.append(kn_data["text"])
            urls.extend(kn_data["urls"])
            sources.append("khuyennongvn")
            api_id = kn_data.get("apiId") or ""

        if cn_data:
            parts.append(cn_data["text"])
            urls.extend(cn_data["urls"])
            sources.append("camnangcaytrong")
            if not api_id:
                api_id = cn_data.get("apiId") or ""
            sci_name = cn_data.get("scientificName") or ""
            en_name = cn_data.get("englishName") or ""

        source_tag = "+".join(sources)[:30]
        spec_url = (
            (cn_data.get("specUrl") if cn_data else "")
            or (kn_data.get("guideUrl") if kn_data else "")
            or (urls[0] if urls else "")
        )
        guide_url = (
            (kn_data.get("guideUrl") if kn_data else "")
            or (cn_data.get("guideUrl") if cn_data else "")
            or spec_url
        )
        return {
            "source": source_tag,
            "apiId": api_id or "vn",
            "scientificName": sci_name,
            "englishName": en_name,
            "urls": urls,
            "specSourceUrl": spec_url,
            "guideSourceUrl": guide_url,
            "vnReferenceText": "\n\n".join(parts)[:12000],
        }

    def _resolve_source_urls(self, source: str, api_id: str, matched_detail: Optional[Dict[str, Any]] = None) -> Tuple[str, str]:
        """Tách rõ 2 đường link gốc: (specSourceUrl, guideSourceUrl) từ nguồn VN hoặc nguồn quốc tế."""
        det = matched_detail or {}
        spec_url = str(det.get("specSourceUrl") or "").strip()
        guide_url = str(det.get("guideSourceUrl") or "").strip()
        raw_urls = [str(u).strip() for u in (det.get("urls") or []) if str(u).strip()]

        if not spec_url and raw_urls:
            spec_url = next((u for u in raw_urls if "-ctd" in u.lower()), raw_urls[0])
        if not guide_url and raw_urls:
            guide_url = next(
                (u for u in raw_urls if "khuyennongvn.gov.vn" in u.lower() or "-nd" in u.lower()),
                raw_urls[-1],
            )

        src_low = str(source or "").lower()
        clean_id = str(api_id or "").strip()
        if not spec_url and clean_id:
            if src_low == "perenual" and clean_id.isdigit():
                spec_url = f"https://perenual.com/plant-species-database-search-finder/species/{clean_id}"
            elif src_low == "gbif" and clean_id.isdigit():
                spec_url = f"https://www.gbif.org/species/{clean_id}"
            elif src_low == "trefle":
                spec_url = f"https://trefle.io/plants/{urllib.parse.quote(clean_id)}"
        if not guide_url and spec_url:
            guide_url = spec_url
        return spec_url[:500], guide_url[:500]

    def _search_perenual(self, query: str, api_key: str) -> List[Dict[str, Any]]:
        if not api_key or not query:
            return []
        q_enc = urllib.parse.quote(query.strip())
        data = _http_get_json(f"https://perenual.com/api/v2/species-list?key={urllib.parse.quote(api_key)}&q={q_enc}")
        if not data or not isinstance(data.get("data"), list):
            return []
        candidates: List[Dict[str, Any]] = []
        for it in data["data"][:8]:
            pid = it.get("id")
            if not pid:
                continue
            # Trên gói free Perenual, ID > 3000 thường bị khóa paywall ở chi tiết
            is_free_tier = int(pid) <= 3000 and not _is_upgrade_placeholder(it.get("watering"))
            sci_list = it.get("scientific_name") or []
            sci_name = sci_list[0] if isinstance(sci_list, list) and sci_list else str(sci_list or "")
            img_obj = it.get("default_image") or {}
            thumb = img_obj.get("thumbnail") or img_obj.get("small_url") or img_obj.get("regular_url") or ""
            if "upgrade_access" in str(thumb):
                thumb = ""
            candidates.append({
                "apiId": str(pid),
                "source": "perenual",
                "commonName": it.get("common_name") or query,
                "scientificName": sci_name,
                "family": it.get("family") or "",
                "cycle": None if _is_upgrade_placeholder(it.get("cycle")) else it.get("cycle"),
                "watering": None if _is_upgrade_placeholder(it.get("watering")) else it.get("watering"),
                "sunlight": [] if _is_upgrade_placeholder(it.get("sunlight")) else (it.get("sunlight") or []),
                "thumbnail": thumb,
                "isFreeDetail": is_free_tier,
            })
        # Ưu tiên đưa các loài gói free lên đầu
        candidates.sort(key=lambda c: (0 if c["isFreeDetail"] else 1))
        return candidates

    def _fetch_perenual_detail(self, species_id: str, api_key: str) -> Optional[Dict[str, Any]]:
        if not api_key or not species_id:
            return None
        det = _http_get_json(f"https://perenual.com/api/v2/species/details/{urllib.parse.quote(str(species_id))}?key={urllib.parse.quote(api_key)}")
        if not det or det.get("error"):
            return None
        # Nếu trả về chuỗi Upgrade Plans thì coi như paywall
        if _is_upgrade_placeholder(det.get("watering")) and _is_upgrade_placeholder(det.get("cycle")):
            return None
        sci_list = det.get("scientific_name") or []
        sci_name = sci_list[0] if isinstance(sci_list, list) and sci_list else str(sci_list or "")
        return {
            "apiId": str(species_id),
            "source": "perenual",
            "commonName": det.get("common_name") or "",
            "scientificName": sci_name,
            "family": det.get("family") or "",
            "cycle": None if _is_upgrade_placeholder(det.get("cycle")) else det.get("cycle"),
            "watering": None if _is_upgrade_placeholder(det.get("watering")) else det.get("watering"),
            "sunlight": [] if _is_upgrade_placeholder(det.get("sunlight")) else (det.get("sunlight") or []),
            "soil": [] if _is_upgrade_placeholder(det.get("soil")) else (det.get("soil") or []),
            "edible_fruit": det.get("edible_fruit"),
            "edible_leaf": det.get("edible_leaf"),
            "poisonous_to_humans": det.get("poisonous_to_humans"),
            "pest_susceptibility": det.get("pest_susceptibility") or [],
            "harvest_season": det.get("harvest_season"),
            "hardiness": det.get("hardiness"),
        }

    def _match_gbif(self, query: str) -> List[Dict[str, Any]]:
        """Tra cứu định danh thực vật học chuẩn quốc tế từ GBIF (miễn phí, không cần key, dùng làm bổ trợ khi Perenual free không có loài rau/hoa)."""
        if not query or len(query.strip()) < 3:
            return []
        q_enc = urllib.parse.quote(query.strip())
        data = _http_get_json(f"https://api.gbif.org/v1/species/match?name={q_enc}&kingdom=Plantae")
        if not data:
            return []
        match_type = (data.get("matchType") or "NONE").upper()
        confidence = int(data.get("confidence") or 0)
        if match_type in ("EXACT", "FUZZY") and confidence >= 80 and data.get("usageKey") and (data.get("kingdom") == "Plantae"):
            return [{
                "apiId": str(data["usageKey"]),
                "source": "gbif",
                "commonName": data.get("canonicalName") or data.get("scientificName") or query,
                "scientificName": data.get("canonicalName") or data.get("scientificName") or "",
                "family": data.get("family") or "",
                "genus": data.get("genus") or "",
                "confidence": confidence,
                "thumbnail": "",
                "isFreeDetail": True,
            }]
        return []

    def search_candidates(self, query: str, scientific_hint: str = "") -> List[Dict[str, Any]]:
        """Tìm ứng viên loài (ưu tiên Perenual -> GBIF)."""
        perenual_key = self._get_perenual_key()
        candidates: List[Dict[str, Any]] = []
        seen_sci = set()

        def add_cand(c: Dict[str, Any]) -> None:
            key = (c.get("source"), (c.get("scientificName") or c.get("apiId") or "").lower())
            if key not in seen_sci:
                seen_sci.add(key)
                candidates.append(c)

        # 1. Thử Perenual với tên khoa học trước (chính xác nhất), sau đó tên tiếng Anh
        if perenual_key:
            if scientific_hint:
                for c in self._search_perenual(scientific_hint, perenual_key):
                    add_cand(c)
            if query and query.lower() != scientific_hint.lower():
                for c in self._search_perenual(query, perenual_key):
                    add_cand(c)

        # 2. Bổ sung GBIF nếu chưa có ứng viên free hoặc khớp tên khoa học chính xác
        free_perenual = [c for c in candidates if c["source"] == "perenual" and c.get("isFreeDetail")]
        if not free_perenual:
            for c in self._match_gbif(scientific_hint or query):
                add_cand(c)

        return candidates[:6]

    def _pick_exact_single_match(
        self,
        candidates: List[Dict[str, Any]],
        expected_sci: str = "",
        expected_en: str = "",
    ) -> Optional[Dict[str, Any]]:
        """Chỉ trả về 1 loài duy nhất khi độ khớp rõ ràng; nếu mơ hồ nhiều chi khác nhau -> trả None (Cách 3)."""
        if not candidates:
            return None

        exp_sci_low = (expected_sci or "").strip().lower()
        exp_en_low = (expected_en or "").strip().lower()
        exp_genus = exp_sci_low.split()[0] if exp_sci_low else ""

        # Ưu tiên khớp chính xác tên khoa học trên Perenual/GBIF free trước
        if exp_sci_low:
            for c in candidates:
                c_sci = (c.get("scientificName") or "").strip().lower()
                if c.get("isFreeDetail") and (exp_sci_low == c_sci or exp_sci_low in c_sci or c_sci in exp_sci_low):
                    return c
            # Nếu ứng viên khớp CHÍNH XÁC tên khoa học hai phần (dù ID Perenual > 3000) -> vẫn chọn chuẩn 100%
            for c in candidates:
                c_sci = (c.get("scientificName") or "").strip().lower()
                if c_sci == exp_sci_low:
                    return c
            # Khớp cùng chi (genus) trên Perenual free
            if exp_genus and len(exp_genus) >= 4:
                same_genus = [
                    c for c in candidates
                    if c.get("isFreeDetail") and (c.get("scientificName") or "").lower().startswith(exp_genus)
                ]
                if len(same_genus) == 1:
                    return same_genus[0]

        # Nếu chỉ có đúng 1 ứng viên duy nhất (và là free)
        free_cands = [c for c in candidates if c.get("isFreeDetail")]
        if len(free_cands) == 1:
            return free_cands[0]

        # Khớp chính xác tên phổ thông trên Perenual free
        if exp_en_low:
            exact_common = [
                c for c in free_cands
                if (c.get("commonName") or "").strip().lower() == exp_en_low
            ]
            if len(exact_common) == 1:
                return exact_common[0]

        # Nếu tất cả ứng viên free đều thuộc cùng 1 chi (genus) -> lấy ứng viên đầu tiên
        genera = {
            (c.get("scientificName") or "").strip().lower().split()[0]
            for c in free_cands
            if (c.get("scientificName") or "").strip()
        }
        if len(genera) == 1 and free_cands:
            return free_cands[0]

        # Mơ hồ nhiều loài khác chi -> trả None để hiện Thẻ xác nhận 1-click (Cách 3)!
        return None

    def preview_variety_data(
        self,
        vn_name: str,
        english_name: Optional[str] = None,
        scientific_name: Optional[str] = None,
        query: Optional[str] = None,
        selected_api_id: Optional[str] = None,
        selected_source: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Tra cứu nguồn Việt Nam (camnangcaytrong.com + khuyennongvn.gov.vn) & Gemini AI trả bản nháp xem trước (CHƯA ghi MySQL)."""
        perenual_key = self._get_perenual_key()
        vn_clean = (vn_name or "").strip()
        cur_en = (english_name or "").strip()
        cur_sci = (scientific_name or "").strip()
        categories = self._get_db_categories()
        cat_name_map = {c["id"]: c["name"] for c in categories}
        suggested_cat_id: Optional[int] = None

        search_q = (query or cur_en or cur_sci or "").strip()
        matched_detail: Optional[Dict[str, Any]] = None
        vn_ref_text = ""
        source_urls: List[str] = []

        # 1. Ưu tiên tra cứu trực tiếp bằng tiếng Việt trên camnangcaytrong.com + khuyennongvn.gov.vn
        if not (selected_api_id and selected_source in ("perenual", "trefle", "gbif")) and vn_clean:
            vn_primary = self.fetch_vn_primary_data(vn_clean)
            if vn_primary:
                vn_ref_text = vn_primary["vnReferenceText"]
                source_urls = vn_primary["urls"]
                matched_detail = {
                    "apiId": vn_primary["apiId"],
                    "source": vn_primary["source"],
                    "commonName": cur_en or vn_primary.get("englishName") or "",
                    "scientificName": cur_sci or vn_primary.get("scientificName") or "",
                    "urls": source_urls,
                    "specSourceUrl": vn_primary.get("specSourceUrl") or "",
                    "guideSourceUrl": vn_primary.get("guideSourceUrl") or "",
                }

        # 2. Nếu nhân viên chọn đích danh nguồn quốc tế hoặc 2 trang VN chưa có bài -> thử Perenual/GBIF hoặc Gemini AI nông học VN
        if matched_detail is None and selected_api_id and selected_source:
            if selected_source == "perenual" and perenual_key:
                matched_detail = self._fetch_perenual_detail(selected_api_id, perenual_key)
            if not matched_detail:
                matched_detail = {
                    "apiId": selected_api_id,
                    "source": selected_source,
                    "commonName": cur_en or vn_clean,
                    "scientificName": cur_sci or search_q,
                    "family": "",
                }
        elif matched_detail is None and search_q:
            hint_for_search = cur_sci if not query else (scientific_name or "").strip()
            candidates = self.search_candidates(search_q, scientific_hint=hint_for_search)
            chosen = self._pick_exact_single_match(candidates, expected_sci=hint_for_search, expected_en=query or cur_en or search_q)
            if chosen:
                if chosen["source"] == "perenual" and perenual_key:
                    matched_detail = self._fetch_perenual_detail(chosen["apiId"], perenual_key) or chosen
                else:
                    matched_detail = chosen

        # 3. Nếu giống cây đặc thù VN chưa có bài riêng trên 2 trang VN/Plant API -> vẫn cho Gemini AI chuẩn hóa (không báo lỗi bó hẹp 50 loài)
        if matched_detail is None:
            if not vn_clean and not search_q:
                return {
                    "success": False,
                    "status": "needs_manual",
                    "message": "Vui lòng nhập tên cây giống tiếng Việt hoặc tải ảnh cây con để AI tra cứu!",
                    "candidates": [],
                }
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
        spec_source_url, guide_source_url = self._resolve_source_urls(final_source, final_api_id, matched_detail)
        if not source_urls:
            source_urls = [u for u in dict.fromkeys([spec_source_url, guide_source_url]) if u]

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
            "khuyennongvn+camnangcaytrong": "Khuyến nông Quốc gia + Cẩm nang Cây trồng VN",
            "camnangcaytrong+khuyennongvn": "Cẩm nang Cây trồng + Khuyến nông Quốc gia",
            "camnangcaytrong": "Cẩm nang Cây trồng VN",
            "khuyennongvn": "Khuyến nông Quốc gia",
            "vn_ai": "Nông học AI Việt Nam",
            "perenual": "Perenual Plant API",
            "gbif": "GBIF Botanical API",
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
