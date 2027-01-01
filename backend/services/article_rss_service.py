import hashlib
import html
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from typing import Any, Dict, List, Optional, Tuple

from backend.db_mysql import db_cursor
from backend.services.gemini_ai_service import ai_client

DEFAULT_ARTICLE_PLACEHOLDER = "/static/images/hoanong-placeholder.svg"

BLACKLIST_KEYWORDS: List[str] = [
    "tai nạn giao thông",
    "án mạng",
    "giết người",
    "khởi tố",
    "bắt tạm giam",
    "ma túy",
    "đánh bạc",
    "showbiz",
    "hoa hậu",
    "ca sĩ",
    "diễn viên",
    "bóng đá",
    "world cup",
    "ngoại hạng anh",
    "xổ số",
    "vietlott",
    "lô đề",
    "vàng sjc",
    "tỷ giá usd",
    "chứng khoán mỹ",
    "warren buffett",
    "bitcoin",
    "crypto",
    "tử vong do tai nạn",
]

AGRI_WHITELIST_KEYWORDS: List[str] = [
    "nông nghiệp",
    "nông sản",
    "nông dân",
    "trồng trọt",
    "cây giống",
    "hạt giống",
    "giống cây",
    "khuyến nông",
    "vườn ươm",
    "nhà màng",
    "nhà kính",
    "thu hoạch",
    "mùa vụ",
    "phân bón",
    "sâu bệnh",
    "hữu cơ",
    "rau màu",
    "rau xanh",
    "rau sạch",
    "cây ăn trái",
    "cây ăn quả",
    "cà chua",
    "dưa lưới",
    "dưa leo",
    "dưa hấu",
    "dâu tây",
    "xà lách",
    "cải ngọt",
    "cải thảo",
    "bắp cải",
    "hoa hồng",
    "hoa cúc",
    "hướng dương",
    "hoa cảnh",
    "cây trồng",
    "lúa gạo",
    "sầu riêng",
    "cà phê",
    "hồ tiêu",
    "chè",
    "trang trại",
    "hợp tác xã",
    "canh tác",
    "thổ nhưỡng",
    "tưới tiêu",
    "xuất khẩu nông",
    "giá rau",
    "giá trái cây",
    "sinh học",
    "vi sinh",
    "vietgap",
    "globalgap",
    "nảy mầm",
    "ghép cành",
    "cấy mô",
]


def _strip_html(raw_html: str) -> str:
    """Làm sạch toàn bộ mã HTML rác, entity và khoảng trắng thừa."""
    if not raw_html:
        return ""
    txt = html.unescape(raw_html)
    txt = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", txt, flags=re.S | re.I)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def _extract_img_from_html(raw_html: str) -> Optional[str]:
    if not raw_html:
        return None
    unescaped = html.unescape(raw_html)
    m = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', unescaped, flags=re.I)
    if m:
        url = m.group(1).strip()
        if url.startswith("http://") or url.startswith("https://"):
            return url
    return None


def _normalize_url(url: str) -> str:
    clean = (url or "").strip()
    if not clean:
        return ""
    parsed = urllib.parse.urlsplit(clean)
    # Bỏ UTM params để chống trùng hiệu quả hơn
    qs = [
        (k, v)
        for k, v in urllib.parse.parse_qsl(parsed.query)
        if not k.lower().startswith("utm_")
    ]
    return urllib.parse.urlunsplit((
        parsed.scheme.lower() or "https",
        parsed.netloc.lower(),
        parsed.path.rstrip("/"),
        urllib.parse.urlencode(qs),
        "",
    ))


def compute_source_guid(source_url: str) -> str:
    norm = _normalize_url(source_url)
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def _parse_pub_date(raw_date: Optional[str]) -> str:
    if not raw_date:
        return datetime.now().strftime("%d/%m/%Y %H:%M")
    try:
        dt = parsedate_to_datetime(raw_date.strip())
        return dt.strftime("%d/%m/%Y %H:%M")
    except Exception:
        return raw_date.strip()[:30]


BOILERPLATE_PARAGRAPH_PATTERNS: List[str] = [
    "bản quyền thuộc",
    "tòa soạn:",
    "tổng biên tập",
    "phó tổng biên tập",
    "giấy phép hoạt động",
    "đường dây nóng",
    "hotline:",
    "liên hệ quảng cáo",
    "cơ quan chủ quản",
    "báo điện tử của trung ương",
    "chịu trách nhiệm xuất bản",
    "cấm sao chép",
    "đăng ký nhận tin",
    "xem thêm:",
    ">>",
]


class _ArticleHtmlExtractor(HTMLParser):
    """Trích toàn văn các đoạn <p> nội dung chính và ảnh og:image từ trang bài gốc."""

    def __init__(self) -> None:
        super().__init__()
        self.og_image: Optional[str] = None
        self.skip_depth = 0
        self.in_p = False
        self.cur_p: List[str] = []
        self.paragraphs: List[str] = []
        self.skip_tags = {
            "script", "style", "nav", "header", "footer",
            "aside", "noscript", "iframe", "form", "button", "figcaption",
        }

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        attr_map = dict(attrs)
        if t == "meta":
            prop = (attr_map.get("property") or attr_map.get("name") or "").lower()
            if prop == "og:image" and attr_map.get("content") and not self.og_image:
                val = attr_map["content"].strip()
                if val.startswith("http://") or val.startswith("https://"):
                    self.og_image = val
        if t in self.skip_tags:
            self.skip_depth += 1
            return
        if self.skip_depth == 0 and t == "p":
            self.in_p = True
            self.cur_p = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.skip_tags and self.skip_depth > 0:
            self.skip_depth -= 1
            return
        if t == "p" and self.in_p:
            self.in_p = False
            txt = re.sub(r"\s+", " ", html.unescape("".join(self.cur_p))).strip()
            low = txt.lower()
            if len(txt) >= 45 and not any(bp in low for bp in BOILERPLATE_PARAGRAPH_PATTERNS):
                self.paragraphs.append(txt)

    def handle_data(self, data: str) -> None:
        if self.skip_depth == 0 and self.in_p:
            self.cur_p.append(data)


def fetch_full_article_content(url: str, max_chars: int = 5500) -> Tuple[str, Optional[str]]:
    """Tải trang bài báo gốc để bóc tách toàn văn sạch và og:image chất lượng cao."""
    if not url or not (url.startswith("http://") or url.startswith("https://")):
        return "", None
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
            "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status >= 400:
                return "", None
            raw_html = resp.read().decode("utf-8", errors="ignore")
        extractor = _ArticleHtmlExtractor()
        extractor.feed(raw_html)
        full_text = "\n\n".join(extractor.paragraphs)[:max_chars].strip()
        return full_text, extractor.og_image
    except Exception:
        return "", None


def _is_image_url_reachable(url: Optional[str]) -> bool:
    if not url or not (url.startswith("http://") or url.startswith("https://")):
        return False
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (HoaNongSeedlings/1.0)"},
        method="HEAD",
    )
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            return resp.status < 400 and ("image" in ctype or ctype == "")
    except Exception:
        # Một số CDN báo chặn HEAD, thử GET nhẹ Range 0-128
        try:
            req_get = urllib.request.Request(
                url,
                headers={"User-Agent": "Mozilla/5.0 (HoaNongSeedlings/1.0)", "Range": "bytes=0-128"},
                method="GET",
            )
            with urllib.request.urlopen(req_get, timeout=4) as resp:
                ctype = (resp.headers.get("Content-Type") or "").lower()
                return resp.status < 400 and ("image" in ctype or ctype == "")
        except Exception:
            return False


class RssNewsService:
    """Dịch vụ Luồng 1: Tự động quét RSS -> Lọc 3 lớp -> AI SEO -> Smart Cross-linking -> Xuất bản/Kiểm duyệt."""

    def get_config(self) -> Dict[str, Any]:
        with db_cursor() as cur:
            cur.execute("SELECT khoaCauHinh, giaTriCauHinh FROM CauHinhTuDong")
            rows = {r["khoaCauHinh"]: r["giaTriCauHinh"] for r in cur.fetchall()}

        hours_raw = rows.get("gioQuetTuDong", "7,12,17")
        hours = []
        for p in hours_raw.split(","):
            p = p.strip()
            if p.isdigit() and 0 <= int(p) <= 23:
                hours.append(int(p))
        if not hours:
            hours = [7, 12, 17]

        return {
            "tuDongQuetTin": str(rows.get("tuDongQuetTin", "true")).lower() in ("1", "true", "yes"),
            "gioQuetTuDong": sorted(set(hours)),
            "cheDoXuatBanTin": rows.get("cheDoXuatBanTin", "ChoDuyet") if rows.get("cheDoXuatBanTin") in ("ChoDuyet", "HienThi") else "ChoDuyet",
            "soBaiToiDaMoiLuot": max(1, min(15, int(rows.get("soBaiToiDaMoiLuot", "3") or 3))),
            "daCauHinhAi": ai_client.is_configured,
            "moHinhAi": ai_client.model,
        }

    def update_config(
        self,
        auto_enabled: Optional[bool] = None,
        schedule_hours: Optional[List[int]] = None,
        publish_mode: Optional[str] = None,
        max_per_run: Optional[int] = None,
        updated_by: Optional[int] = None,
    ) -> Dict[str, Any]:
        updates: List[Tuple[str, str]] = []
        if auto_enabled is not None:
            updates.append(("tuDongQuetTin", "true" if auto_enabled else "false"))
        if schedule_hours is not None:
            valid = sorted({int(h) for h in schedule_hours if 0 <= int(h) <= 23})
            if not valid:
                raise ValueError("Khung giờ chạy phải nằm trong khoảng 0 đến 23!")
            updates.append(("gioQuetTuDong", ",".join(str(h) for h in valid)))
        if publish_mode is not None:
            if publish_mode not in ("ChoDuyet", "HienThi"):
                raise ValueError("Chế độ xuất bản chỉ chấp nhận 'ChoDuyet' hoặc 'HienThi'!")
            updates.append(("cheDoXuatBanTin", publish_mode))
        if max_per_run is not None:
            updates.append(("soBaiToiDaMoiLuot", str(max(1, min(15, int(max_per_run))))))

        if updates:
            with db_cursor(commit=True) as cur:
                for k, v in updates:
                    cur.execute(
                        """
                        INSERT INTO CauHinhTuDong (khoaCauHinh, giaTriCauHinh, maNguoiCapNhat)
                        VALUES (%s, %s, %s)
                        ON DUPLICATE KEY UPDATE
                            giaTriCauHinh = VALUES(giaTriCauHinh),
                            maNguoiCapNhat = COALESCE(VALUES(maNguoiCapNhat), maNguoiCapNhat)
                        """,
                        (k, v, updated_by),
                    )
        return self.get_config()

    def get_sources(self) -> List[Dict[str, Any]]:
        with db_cursor() as cur:
            cur.execute("SELECT * FROM NguonTinRss ORDER BY maNguon ASC")
            rows = cur.fetchall()
        return [
            {
                "maNguon": r["maNguon"],
                "tenNguon": r["tenNguon"],
                "duongDanRss": r["duongDanRss"],
                "chuyenMuc": r["chuyenMuc"],
                "dangBat": bool(r["dangBat"]),
                "lanQuetCuoi": r["lanQuetCuoi"].strftime("%d/%m/%Y %H:%M:%S") if r.get("lanQuetCuoi") else None,
            }
            for r in rows
        ]

    def create_source(self, name: str, url: str, category: str = "Kỹ thuật canh tác", enabled: bool = True) -> Dict[str, Any]:
        clean_name = (name or "").strip()
        clean_url = (url or "").strip()
        if len(clean_name) < 2:
            raise ValueError("Tên nguồn RSS phải có ít nhất 2 ký tự")
        if not (clean_url.startswith("http://") or clean_url.startswith("https://")):
            raise ValueError("Đường dẫn RSS phải bắt đầu bằng http:// hoặc https://")
        with db_cursor(commit=True) as cur:
            cur.execute("SELECT maNguon FROM NguonTinRss WHERE duongDanRss = %s", (clean_url,))
            if cur.fetchone():
                raise ValueError("Đường dẫn RSS này đã tồn tại trong hệ thống!")
            cur.execute(
                "INSERT INTO NguonTinRss (tenNguon, duongDanRss, chuyenMuc, dangBat) VALUES (%s, %s, %s, %s)",
                (clean_name, clean_url, (category or "Kỹ thuật canh tác").strip(), 1 if enabled else 0),
            )
            new_id = cur.lastrowid
        return next(s for s in self.get_sources() if s["maNguon"] == new_id)

    def toggle_source(self, source_id: int, enabled: bool) -> Optional[Dict[str, Any]]:
        with db_cursor(commit=True) as cur:
            cur.execute("UPDATE NguonTinRss SET dangBat = %s WHERE maNguon = %s", (1 if enabled else 0, source_id))
            if cur.rowcount == 0:
                return None
        return next((s for s in self.get_sources() if s["maNguon"] == source_id), None)

    def delete_source(self, source_id: int) -> bool:
        with db_cursor(commit=True) as cur:
            cur.execute("DELETE FROM NguonTinRss WHERE maNguon = %s", (source_id,))
            return cur.rowcount > 0

    def get_logs(self, limit: int = 20) -> List[Dict[str, Any]]:
        with db_cursor() as cur:
            cur.execute("SELECT * FROM NhatKyTuDong ORDER BY maNhatKy DESC LIMIT %s", (max(1, min(100, limit)),))
            rows = cur.fetchall()
        return [
            {
                "maNhatKy": r["maNhatKy"],
                "luong": r["luong"],
                "kichHoat": r["kichHoat"],
                "cheDoXuatBan": r["cheDoXuatBan"],
                "trangThai": r["trangThai"],
                "soLuongQuet": int(r["soLuongQuet"] or 0),
                "soLuongTaoMoi": int(r["soLuongTaoMoi"] or 0),
                "soLuongTrung": int(r["soLuongTrung"] or 0),
                "soLuongLocBo": int(r["soLuongLocBo"] or 0),
                "chiTiet": r.get("chiTiet") or "",
                "thoiGian": r["thoiGian"].strftime("%d/%m/%Y %H:%M:%S") if r.get("thoiGian") else "",
            }
            for r in rows
        ]

    def fetch_rss_items(self, rss_url: str, max_items: int = 12) -> List[Dict[str, str]]:
        req = urllib.request.Request(
            rss_url,
            headers={"User-Agent": "Mozilla/5.0 (HoaNongSeedlingsRSS/1.0)"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw_xml = resp.read()
        return self.parse_rss_xml(raw_xml, max_items=max_items)

    def parse_rss_xml(self, raw_xml: bytes, max_items: int = 12) -> List[Dict[str, str]]:
        root = ET.fromstring(raw_xml)
        items_out: List[Dict[str, str]] = []

        entries = root.findall(".//item")
        is_atom = False
        if not entries:
            entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")
            is_atom = True

        for elem in entries[:max_items]:
            if not is_atom:
                raw_title = elem.findtext("title") or ""
                raw_desc = elem.findtext("description") or ""
                for child in elem:
                    if child.tag.endswith("encoded") and child.text and len(child.text) > len(raw_desc):
                        raw_desc = child.text
                link = (elem.findtext("link") or "").strip()
                pub_date = elem.findtext("pubDate") or ""

                img_url = None
                enclosure = elem.find("enclosure")
                if enclosure is not None and enclosure.attrib.get("url"):
                    img_url = enclosure.attrib.get("url")
                if not img_url:
                    for child in elem:
                        if child.tag.endswith("content") or child.tag.endswith("thumbnail"):
                            if child.attrib.get("url"):
                                img_url = child.attrib.get("url")
                                break
                if not img_url:
                    img_url = _extract_img_from_html(raw_desc)
            else:
                ns = "{http://www.w3.org/2005/Atom}"
                raw_title = elem.findtext(f"{ns}title") or ""
                raw_desc = elem.findtext(f"{ns}summary") or elem.findtext(f"{ns}content") or ""
                link_el = elem.find(f"{ns}link")
                link = (link_el.attrib.get("href") if link_el is not None else "") or ""
                pub_date = elem.findtext(f"{ns}updated") or elem.findtext(f"{ns}published") or ""
                img_url = _extract_img_from_html(raw_desc)

            clean_title = _strip_html(raw_title)
            clean_summary = _strip_html(raw_desc)
            if not clean_title or not link:
                continue

            items_out.append({
                "title": clean_title,
                "summary": clean_summary,
                "link": link.strip(),
                "thumbnail": (img_url or "").strip(),
                "publishedAt": _parse_pub_date(pub_date),
            })
        return items_out

    def _exists_guid(self, guid: str) -> bool:
        with db_cursor() as cur:
            cur.execute("SELECT maBaiViet FROM BaiViet WHERE maDinhDanhNguon = %s LIMIT 1", (guid,))
            return cur.fetchone() is not None

    def check_topic_quality(self, title: str, summary: str) -> Tuple[bool, str]:
        hay = f"{title} {summary}".lower()
        for bad in BLACKLIST_KEYWORDS:
            if bad in hay:
                return False, f"Chứa từ khóa danh sách đen: '{bad}'"
        for good in AGRI_WHITELIST_KEYWORDS:
            if good in hay:
                return True, f"Khớp chủ đề nông nghiệp: '{good}'"
        return False, "Thiếu từ khóa chuyên ngành nông nghiệp / cây trồng"

    def resolve_thumbnail(self, raw_url: Optional[str], category: str) -> Tuple[str, bool]:
        if raw_url and _is_image_url_reachable(raw_url):
            return raw_url, False
        return DEFAULT_ARTICLE_PLACEHOLDER, True

    def find_related_products(self, text: str, max_products: int = 3) -> List[int]:
        hay = (text or "").lower()
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT g.maGiongCay, g.tenGiongCay, d.tenDanhMuc
                FROM GiongCay g
                LEFT JOIN DanhMucGiongCay d ON g.maDanhMuc = d.maDanhMuc
                ORDER BY g.maGiongCay ASC
                """
            )
            plants = cur.fetchall()

        scored: List[Tuple[int, int]] = []
        for p in plants:
            pid = int(p["maGiongCay"])
            name_low = (p["tenGiongCay"] or "").lower()
            cat_low = (p.get("tenDanhMuc") or "").lower()
            score = 0

            core_name = re.sub(r"\b(f1|giống|cây|hạt|chuẩn|siêu|chịu nhiệt|đỏ|vàng|xanh)\b", "", name_low).strip()
            core_name = re.sub(r"\s+", " ", core_name)
            if name_low and name_low in hay:
                score += 10
            elif len(core_name) >= 4 and core_name in hay:
                score += 7
            elif len(cat_low) >= 4 and cat_low in hay:
                score += 2

            if score > 0:
                scored.append((score, pid))

        scored.sort(key=lambda x: (-x[0], x[1]))
        return [pid for _, pid in scored[:max_products]]

    def run_rss_pipeline(
        self,
        trigger: str = "ThuCong",
        publish_mode_override: Optional[str] = None,
        max_articles_override: Optional[int] = None,
        source_id_filter: Optional[int] = None,
        custom_items: Optional[List[Dict[str, str]]] = None,
        use_ai: bool = True,
        actor_user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        cfg = self.get_config()
        publish_mode = publish_mode_override if publish_mode_override in ("ChoDuyet", "HienThi") else cfg["cheDoXuatBanTin"]
        max_new = max(1, min(15, int(max_articles_override or cfg["soBaiToiDaMoiLuot"] or 3)))

        scanned = 0
        created = 0
        duplicates = 0
        filtered_out = 0
        created_articles: List[Dict[str, Any]] = []
        notes: List[str] = []

        if custom_items is not None:
            source_batches = [
                {"maNguon": None, "tenNguon": "Nguồn kiểm thử RSS", "chuyenMuc": "Kỹ thuật canh tác", "items": custom_items}
            ]
        else:
            sources = [s for s in self.get_sources() if s["dangBat"]]
            if source_id_filter is not None:
                sources = [s for s in sources if s["maNguon"] == source_id_filter]
            source_batches = []
            for src in sources:
                try:
                    items = self.fetch_rss_items(src["duongDanRss"], max_items=10)
                    source_batches.append({**src, "items": items})
                    with db_cursor(commit=True) as cur:
                        cur.execute("UPDATE NguonTinRss SET lanQuetCuoi = NOW() WHERE maNguon = %s", (src["maNguon"],))
                except Exception as exc:
                    notes.append(f"Lỗi đọc {src['tenNguon']}: {str(exc)[:100]}")

        for batch in source_batches:
            if created >= max_new:
                break
            src_name = batch["tenNguon"]
            category = batch["chuyenMuc"]

            for item in batch["items"]:
                if created >= max_new:
                    break
                scanned += 1
                link = item["link"]
                guid = compute_source_guid(link)

                # Lớp 1: Chống trùng lặp bằng GUID trước khi gọi AI
                if self._exists_guid(guid):
                    duplicates += 1
                    continue

                ok_topic, reason = self.check_topic_quality(item["title"], item["summary"])
                if not ok_topic:
                    filtered_out += 1
                    notes.append(f"Lọc bỏ '{item['title'][:45]}...': {reason}")
                    continue

                full_body_text = ""
                candidate_thumb = item.get("thumbnail")
                if custom_items is None:
                    fetched_text, og_img = fetch_full_article_content(link)
                    if fetched_text:
                        full_body_text = fetched_text
                    if og_img:
                        candidate_thumb = og_img

                thumb_url, used_fallback_img = self.resolve_thumbnail(candidate_thumb, category)

                if use_ai:
                    edited = ai_client.rewrite_rss_article(
                        raw_title=item["title"],
                        raw_summary=item["summary"],
                        source_name=src_name,
                        source_url=link,
                        category=category,
                        published_at=item.get("publishedAt", ""),
                        full_text=full_body_text,
                    )
                else:
                    raw_full = full_body_text or item["summary"] or item["title"]
                    edited = {
                        "title": item["title"][:240],
                        "metaDescription": (item["summary"] or item["title"])[:180],
                        "content": f"{raw_full}\n\n---\nNguồn tham khảo: {src_name}\nĐường dẫn bài gốc: {link}",
                        "usedAI": False,
                        "model": "no-ai",
                    }

                related_ids = self.find_related_products(f"{edited['title']} {edited['content']}", max_products=3)
                related_str = ",".join(str(pid) for pid in related_ids) if related_ids else None

                try:
                    from backend.repositories.base_repository import _resolve_default_user_id
                    with db_cursor(commit=True) as cur:
                        resolved_actor = actor_user_id or _resolve_default_user_id(cur, "QuanTriVien")
                        cur.execute(
                            """
                            INSERT INTO BaiViet
                                (maNguoiDung, maNguon, tieuDe, noiDung, hinhAnh, loaiBaiViet, ngayDang,
                                 trangThai, maDinhDanhNguon, duongDanNguon, tenNguonTin, moTaTomTat, danhSachMaGiong)
                            VALUES (%s, %s, %s, %s, %s, %s, NOW(), %s, %s, %s, %s, %s, %s)
                            """,
                            (
                                resolved_actor,
                                batch.get("maNguon"),
                                edited["title"],
                                edited["content"],
                                thumb_url,
                                category,
                                publish_mode,
                                guid,
                                link[:1000],
                                src_name[:150],
                                edited["metaDescription"][:500],
                                related_str,
                            ),
                        )
                        new_id = cur.lastrowid
                    created += 1
                    created_articles.append({
                        "maBaiViet": new_id,
                        "tieuDe": edited["title"],
                        "loaiBaiViet": category,
                        "trangThai": publish_mode,
                        "dungAi": edited["usedAI"],
                        "dungAnhDuPhong": used_fallback_img,
                        "danhSachMaGiong": related_ids,
                        "tenNguonTin": src_name,
                        "duongDanNguon": link,
                    })
                except Exception as exc:
                    if "Duplicate" in str(exc):
                        duplicates += 1
                    else:
                        notes.append(f"Lỗi lưu bài '{edited['title'][:40]}': {str(exc)[:100]}")

        detail_msg = (
            f"Quét {scanned} tin → Tạo mới {created} bài ({publish_mode}), "
            f"bỏ qua {duplicates} tin trùng, lọc bỏ {filtered_out} tin ngoài chủ đề."
        )
        if notes:
            detail_msg += " | " + " ; ".join(notes[:5])

        with db_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO NhatKyTuDong
                    (maNguoiThucHien, luong, kichHoat, cheDoXuatBan, trangThai, soLuongQuet, soLuongTaoMoi, soLuongTrung, soLuongLocBo, chiTiet)
                VALUES (%s, 'TinTucRss', %s, %s, 'ThanhCong', %s, %s, %s, %s, %s)
                """,
                (actor_user_id, "TuDong" if trigger in ("scheduled", "TuDong") else "ThuCong", publish_mode, scanned, created, duplicates, filtered_out, detail_msg[:2000]),
            )

        return {
            "success": True,
            "kichHoat": trigger,
            "cheDoXuatBan": publish_mode,
            "soLuongQuet": scanned,
            "soLuongTaoMoi": created,
            "soLuongTrung": duplicates,
            "soLuongLocBo": filtered_out,
            "danhSachBaiViet": created_articles,
            "message": detail_msg,
        }


rss_news_service = RssNewsService()
