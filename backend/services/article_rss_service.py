import hashlib
import html
import json
import os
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

# Thư viện ảnh dự phòng nội bộ theo chuyên mục (Lớp 3 - Image Quality Gate)
CATEGORY_FALLBACK_IMAGES: Dict[str, str] = {
    "Kỹ thuật canh tác": "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80",
    "Kỹ thuật giống cây": "https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=800&q=80",
    "Thị trường nông sản": "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80",
    "Tin tức trang trại": "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80",
    "Thông báo mùa vụ": "https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=800&q=80",
    "Tin tức": "https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?auto=format&fit=crop&w=800&q=80",
}

# Lớp 2 - Danh sách đen (tin không liên quan nông nghiệp)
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

# Lớp 2 - Từ khóa chuyên ngành nông nghiệp & cây trồng (Whitelist)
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

# Từ điển từ khóa phụ trợ giúp Smart Cross-linking nhận diện giống cây chuẩn hơn
PRODUCT_KEYWORD_SYNONYMS: Dict[str, List[str]] = {
    "cải ngọt": ["cải ngọt", "rau cải", "rau ăn lá", "rau màu", "rau xanh"],
    "cà chua": ["cà chua", "cà chua bi", "nhà màng"],
    "hướng dương": ["hướng dương", "hoa hướng dương", "hoa cắt cành"],
    "dạ yến thảo": ["dạ yến thảo", "hoa ban công", "hoa cảnh"],
    "dưa lưới": ["dưa lưới", "dưa lê", "nhà màng", "công nghệ cao"],
    "xà lách": ["xà lách", "rau xà lách", "thủy canh", "rau ăn lá"],
    "dưa leo": ["dưa leo", "dưa chuột", "dây leo"],
    "cúc mâm xôi": ["cúc mâm xôi", "hoa cúc", "hoa tết", "làng hoa"],
    "hoa hồng": ["hoa hồng", "hồng leo", "hoa cảnh"],
    "dâu tây": ["dâu tây", "đà lạt", "trái cây ôn đới", "cấy mô"],
}


def _strip_html(raw_html: str) -> str:
    """Làm sạch toàn bộ mã HTML rác, entity và khoảng trắng thừa."""
    if not raw_html:
        return ""
    txt = html.unescape(raw_html)
    # Xóa script/style nếu có
    txt = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", txt, flags=re.S | re.I)
    # Chuyển br/p thành khoảng trắng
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

    def ensure_schema(self) -> None:
        """Đảm bảo các cột mở rộng của BaiViet và bảng NguonTinRss, CauHinhTuDong, NhatKyTuDong tồn tại."""
        with db_cursor(commit=True) as cur:
            cols = [
                ("trangThai", "VARCHAR(25) NOT NULL DEFAULT 'HienThi'"),
                ("maDinhDanhNguon", "VARCHAR(64) NULL"),
                ("duongDanNguon", "VARCHAR(1000) NULL"),
                ("tenNguonTin", "VARCHAR(150) NULL"),
                ("moTaTomTat", "VARCHAR(500) NULL"),
                ("danhSachMaGiong", "VARCHAR(255) NULL"),
            ]
            for col_name, col_def in cols:
                cur.execute(
                    """
                    SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'BaiViet' AND COLUMN_NAME = %s
                    """,
                    (col_name,),
                )
                if int(cur.fetchone()["cnt"] or 0) == 0:
                    cur.execute(f"ALTER TABLE BaiViet ADD COLUMN {col_name} {col_def}")

            cur.execute(
                """
                SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.STATISTICS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'BaiViet' AND INDEX_NAME = 'uq_baiviet_source_guid'
                """
            )
            if int(cur.fetchone()["cnt"] or 0) == 0:
                cur.execute("ALTER TABLE BaiViet ADD UNIQUE INDEX uq_baiviet_source_guid (maDinhDanhNguon)")

            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS NguonTinRss (
                    maNguon INT AUTO_INCREMENT PRIMARY KEY,
                    tenNguon VARCHAR(150) NOT NULL,
                    duongDanRss VARCHAR(500) NOT NULL UNIQUE,
                    chuyenMuc VARCHAR(100) NOT NULL DEFAULT 'Tin tức trang trại',
                    dangBat TINYINT(1) NOT NULL DEFAULT 1,
                    lanQuetCuoi DATETIME NULL,
                    ngayTao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS CauHinhTuDong (
                    khoaCauHinh VARCHAR(80) PRIMARY KEY,
                    giaTriCauHinh VARCHAR(500) NOT NULL,
                    ngayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS NhatKyTuDong (
                    maNhatKy INT AUTO_INCREMENT PRIMARY KEY,
                    luong VARCHAR(40) NOT NULL,
                    kichHoat VARCHAR(30) NOT NULL DEFAULT 'ThuCong',
                    cheDoXuatBan VARCHAR(30) NOT NULL DEFAULT 'ChoDuyet',
                    trangThai VARCHAR(30) NOT NULL DEFAULT 'ThanhCong',
                    soLuongQuet INT NOT NULL DEFAULT 0,
                    soLuongTaoMoi INT NOT NULL DEFAULT 0,
                    soLuongTrung INT NOT NULL DEFAULT 0,
                    soLuongLocBo INT NOT NULL DEFAULT 0,
                    chiTiet TEXT NULL,
                    thoiGian DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )

            default_sources = [
                ("Báo Nông nghiệp VN - Trồng trọt", "https://nongnghiep.vn/trong-trot.rss", "Kỹ thuật canh tác"),
                ("Báo Nông nghiệp VN - Khuyến nông", "https://nongnghiep.vn/khuyen-nong.rss", "Kỹ thuật giống cây"),
                ("Báo Nông nghiệp VN - Thị trường nông sản", "https://nongnghiep.vn/thi-truong.rss", "Thị trường nông sản"),
                ("Báo Dân Việt - Nhà nông", "https://danviet.vn/rss/nha-nong-1009.rss", "Tin tức trang trại"),
            ]
            for name, url, cat in default_sources:
                cur.execute(
                    "INSERT IGNORE INTO NguonTinRss (tenNguon, duongDanRss, chuyenMuc, dangBat) VALUES (%s, %s, %s, 1)",
                    (name, url, cat),
                )

            default_cfgs = [
                ("tuDongQuetTin", os.getenv("RSS_AUTO_ENABLED", "true")),
                ("gioQuetTuDong", os.getenv("RSS_SCHEDULE_HOURS", "7,12,17")),
                ("cheDoXuatBanTin", os.getenv("RSS_DEFAULT_PUBLISH_STATE", "ChoDuyet")),
                ("soBaiToiDaMoiLuot", "3"),
            ]
            for k, v in default_cfgs:
                cur.execute(
                    "INSERT IGNORE INTO CauHinhTuDong (khoaCauHinh, giaTriCauHinh) VALUES (%s, %s)",
                    (k, v),
                )

    # ================= QUẢN LÝ CẤU HÌNH & NGUỒN RSS =================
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
                        INSERT INTO CauHinhTuDong (khoaCauHinh, giaTriCauHinh)
                        VALUES (%s, %s)
                        ON DUPLICATE KEY UPDATE giaTriCauHinh = VALUES(giaTriCauHinh)
                        """,
                        (k, v),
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

    # ================= BƯỚC 1: BÓC TÁCH RSS =================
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

        # Hỗ trợ RSS 2.0 (<item>) và Atom (<entry>)
        entries = root.findall(".//item")
        is_atom = False
        if not entries:
            entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")
            is_atom = True

        for elem in entries[:max_items]:
            if not is_atom:
                raw_title = elem.findtext("title") or ""
                raw_desc = elem.findtext("description") or ""
                # Một số RSS chứa content:encoded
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

    # ================= BƯỚC 2: BỘ LỌC 3 LỚP =================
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
        fallback = CATEGORY_FALLBACK_IMAGES.get(category) or CATEGORY_FALLBACK_IMAGES["Tin tức"]
        return fallback, True

    # ================= BƯỚC 4: SMART CROSS-LINKING =================
    def find_related_products(self, text: str, max_products: int = 3) -> List[int]:
        hay = (text or "").lower()
        with db_cursor() as cur:
            cur.execute("SELECT maGiongCay, tenGiongCay, moTa FROM GiongCay ORDER BY maGiongCay ASC")
            plants = cur.fetchall()

        scored: List[Tuple[int, int]] = []
        for p in plants:
            pid = int(p["maGiongCay"])
            name_low = (p["tenGiongCay"] or "").lower()
            score = 0

            # Khớp tên đầy đủ hoặc phần tên chính (bỏ F1, giống...)
            core_name = re.sub(r"\b(f1|giống|cây|hạt|chuẩn|siêu|chịu nhiệt|đỏ|vàng|xanh)\b", "", name_low).strip()
            core_name = re.sub(r"\s+", " ", core_name)
            if name_low and name_low in hay:
                score += 10
            elif len(core_name) >= 4 and core_name in hay:
                score += 7

            # Khớp từ điển từ khóa đồng nghĩa
            for key_phrase, syns in PRODUCT_KEYWORD_SYNONYMS.items():
                if key_phrase in name_low:
                    for syn in syns:
                        if syn in hay:
                            score += 4 if syn == key_phrase else 2
                            break

            if score > 0:
                scored.append((score, pid))

        scored.sort(key=lambda x: (-x[0], x[1]))
        return [pid for _, pid in scored[:max_products]]

    # ================= CHẠY TOÀN BỘ PIPELINE LUỒNG 1 =================
    def run_rss_pipeline(
        self,
        trigger: str = "ThuCong",
        publish_mode_override: Optional[str] = None,
        max_articles_override: Optional[int] = None,
        source_id_filter: Optional[int] = None,
        custom_items: Optional[List[Dict[str, str]]] = None,
        use_ai: bool = True,
    ) -> Dict[str, Any]:
        self.ensure_schema()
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

                # Lớp 2: Lọc đúng chủ đề nông nghiệp & loại blacklist
                ok_topic, reason = self.check_topic_quality(item["title"], item["summary"])
                if not ok_topic:
                    filtered_out += 1
                    notes.append(f"Lọc bỏ '{item['title'][:45]}...': {reason}")
                    continue

                # Bóc tách toàn văn & og:image chất lượng cao từ trang gốc (chỉ cho bài đạt Lớp 1 & Lớp 2)
                full_body_text = ""
                candidate_thumb = item.get("thumbnail")
                if custom_items is None:
                    fetched_text, og_img = fetch_full_article_content(link)
                    if fetched_text:
                        full_body_text = fetched_text
                    if og_img:
                        candidate_thumb = og_img

                # Lớp 3: Kiểm tra hình ảnh & gán ảnh fallback nội bộ
                thumb_url, used_fallback_img = self.resolve_thumbnail(candidate_thumb, category)

                # Bước 3: Biên tập SEO đầy đủ bằng Gemini AI (hoặc fallback nếu tắt/lỗi)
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

                # Bước 4: Smart Cross-linking sản phẩm liên quan
                related_ids = self.find_related_products(f"{edited['title']} {edited['content']}", max_products=3)
                related_str = ",".join(str(pid) for pid in related_ids) if related_ids else None

                # Bước 5: Lưu vào BaiViet theo nhánh xuất bản (ChoDuyet hoặc HienThi)
                try:
                    with db_cursor(commit=True) as cur:
                        cur.execute(
                            """
                            INSERT INTO BaiViet
                                (maNguoiDung, tieuDe, noiDung, hinhAnh, loaiBaiViet, ngayDang,
                                 trangThai, maDinhDanhNguon, duongDanNguon, tenNguonTin, moTaTomTat, danhSachMaGiong)
                            VALUES (1, %s, %s, %s, %s, NOW(), %s, %s, %s, %s, %s, %s)
                            """,
                            (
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
                    (luong, kichHoat, cheDoXuatBan, trangThai, soLuongQuet, soLuongTaoMoi, soLuongTrung, soLuongLocBo, chiTiet)
                VALUES ('TinTucRss', %s, %s, 'ThanhCong', %s, %s, %s, %s, %s)
                """,
                ("TuDong" if trigger in ("scheduled", "TuDong") else "ThuCong", publish_mode, scanned, created, duplicates, filtered_out, detail_msg[:2000]),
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
