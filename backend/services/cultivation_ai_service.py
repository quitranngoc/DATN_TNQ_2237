from concurrent.futures import ThreadPoolExecutor
import base64
import html as html_lib
import io
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageOps

from backend.db_mysql import db_cursor
from backend.repositories.base_repository import _strip_vn_accents
from backend.services.gemini_ai_service import ai_client

_BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VARIETY_UPLOAD_DIR = os.path.join(_BASE_DIR, "uploads", "varieties")


_AMBIGUOUS_SINGLE_TOKENS = {
    "cay", "rau", "hoa", "cu", "qua", "trai", "hat", "giong", "la", "bong", "nam",
    "dau", "cai", "dua", "khoai", "bau", "bi", "hanh", "ca", "mang", "sau", "thanh",
    "chom", "vu", "ma", "do", "xanh", "vang", "tim", "trang", "den", "hong", "ngot",
    "chua", "dang", "thom", "luoi", "leo", "bo", "lun", "cao", "nhat", "thai", "my",
    "ngo", "tan", "tang", "mui", "hung", "xa", "tia",
}

_VN_CROP_SYNONYMS: Dict[str, List[str]] = {
    "tang o": ["cải cúc", "tần ô"],
    "tan o": ["cải cúc"],
    "cai cuc": ["tần ô"],
    "ngo ri": ["rau mùi"],
    "rau mui": ["ngò rí"],
    "ngo gai": ["mùi tàu"],
    "mui tau": ["ngò gai"],
    "cai thia": ["cải chíp", "cải xanh"],
    "cai chip": ["cải thìa", "cải xanh"],
    "dua leo": ["dưa chuột"],
    "dua chuot": ["dưa leo"],
    "bong cai": ["súp lơ"],
    "sup lo": ["bông cải"],
    "kho qua": ["mướp đắng"],
    "muop dang": ["khổ qua"],
    "dau phong": ["lạc"],
    "dau nanh": ["đậu tương"],
    "dau tuong": ["đậu nành"],
    "trai thom": ["dứa"],
    "mang cau ta": ["na"],
    "cu san": ["củ đậu"],
    "xa lach": ["rau xà lách"],
}

_NON_CULTIVATION_SLUGS = (
    "gia-", "thi-truong", "xuat-khau", "nhap-khau", "tac-dung", "cong-dung",
    "loi-ich", "mon-ngon", "che-bien", "chua-benh", "lam-dep", "uong-nuoc",
    "an-nhieu", "co-tot-khong", "phong-thuy", "y-nghia", "cach-an", "lam-mut",
    "nuoc-ep", "sinh-to", "giam-can", "ba-bau", "tre-em", "mua-o-dau", "bao-nhieu-tien",
)

_CULTIVATION_PRIORITY_SLUGS = (
    "ky-thuat-trong", "cach-trong", "ky-thuat-cham-soc", "trong-va-cham-soc",
    "huong-dan-trong", "quy-trinh-trong", "cham-soc", "bon-phan", "trong-",
)

_STANDARD_STEP_TITLES = (
    "Chuẩn bị đất, làm luống & Mật độ gieo trồng",
    "Tưới nước, ánh sáng & Chăm sóc sinh trưởng",
    "Lượng phân bón & Lịch bón lót - bón thúc",
    "Thu hoạch & Bảo quản",
)


def _clean_plain_text(text: Any) -> str:
    """Loại bỏ ký tự markdown thừa (** / __ / ###) để hiển thị văn bản thuần sạch sẽ."""
    s = str(text or "").strip()
    if not s:
        return ""
    s = re.sub(r"\*\*(.*?)\*\*", r"\1", s)
    s = re.sub(r"__(.*?)__", r"\1", s)
    s = re.sub(r"(?m)^\s*#{1,6}\s+", "", s)
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def _http_get_html(url: str, timeout: int = 12) -> str:
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9",
    }
    for attempt in range(2):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status >= 400:
                    return ""
                return resp.read().decode("utf-8", errors="ignore")
        except urllib.error.HTTPError as exc:
            if attempt == 0 and exc.code in (500, 502, 503, 504):
                time.sleep(0.8)
                continue
            print(f"[PlantVN] GET HTML failed ({url[:75]}): {exc}")
            return ""
        except Exception as exc:
            print(f"[PlantVN] GET HTML failed ({url[:75]}): {exc}")
            return ""
    return ""


_SERPER_IMG_CACHE: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}

_BLOCKED_IMG_DOMAINS = (
    "pngtree.com", "shutterstock.com", "istockphoto.com", "alamy.com",
    "gettyimages.com", "dreamstime.com", "123rf.com", "depositphotos.com",
    "vecteezy.com", "freepik.com", "lovepik.com", "pikbest.com",
    "wikimedia.org", "wikipedia.org", "tiktok.com", "youtube.com",
    "youtu.be", "facebook.com", "fbcdn.net", "shopee.vn", "lazada.vn",
)


def _is_clean_google_photo(url: str, domain: str = "", title: str = "") -> bool:
    u = str(url or "").strip().lower()
    if not u.startswith(("http://", "https://")):
        return False
    path = u.split("?", 1)[0]
    if any(path.endswith(ext) for ext in (".svg", ".gif", ".ico", ".bmp", ".tif", ".tiff")):
        return False
    blob = f"{u} {str(domain or '').lower()}"
    if any(bad in blob for bad in _BLOCKED_IMG_DOMAINS):
        return False
    t_low = _strip_vn_accents(f"{title} {path}").lower()
    if any(k in t_low for k in ("vector", "clipart", "illustration", "drawing", "sketch", "tranh ve", "to mau", "logo", "icon", "banner")):
        return False
    return True


def _build_serper_image_query(vn_name: str = "", english_name: str = "") -> str:
    clean_vn = re.sub(r"\s+", " ", str(vn_name or "").strip())
    if clean_vn:
        folded = _strip_vn_accents(clean_vn).lower()
        if folded.startswith(("cay ", "hat giong ")):
            return clean_vn
        return f"cây {clean_vn}"
    clean_en = re.sub(r"\s+", " ", str(english_name or "").strip())
    return f"{clean_en} plant" if clean_en else ""


def search_serper_plant_images(
    vn_name: str = "",
    english_name: str = "",
    limit: int = 6,
    page: int = 1,
) -> Dict[str, Any]:
    """
    Nguồn ảnh duy nhất: Serper Google Images API (gl=vn, hl=vi — trả ảnh thực tế tiếng Việt, lọc watermark, KHÔNG fallback ngầm).
    """
    limit = max(1, min(int(limit or 6), 10))
    page = max(1, min(int(page or 1), 5))
    ai_client.refresh_env()
    api_key = os.getenv("SERPER_API_KEY", "").strip()
    if not api_key:
        return {
            "anhUngVien": [],
            "nguonAnh": "Google Images",
            "loiAnh": "Chưa cấu hình SERPER_API_KEY trong file .env (đăng ký miễn phí 2.500 lượt tại serper.dev hoặc tải ảnh trực tiếp từ máy).",
        }

    query = _build_serper_image_query(vn_name, english_name)
    if not query:
        return {
            "anhUngVien": [],
            "nguonAnh": "Google Images",
            "loiAnh": "Vui lòng nhập Tên cây giống để tìm ảnh thực tế trên Google Images.",
        }

    cache_key = f"{query.lower()}|{limit}|{page}"
    cached = _SERPER_IMG_CACHE.get(cache_key)
    if cached and (time.time() - cached[0]) < 1800:
        return {"anhUngVien": list(cached[1]), "nguonAnh": "Google Images", "loiAnh": None}

    payload = json.dumps({
        "q": query,
        "gl": "vn",
        "hl": "vi",
        "num": 20,
        "page": page,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://google.serper.dev/images",
        data=payload,
        headers={
            "X-API-KEY": api_key,
            "Content-Type": "application/json",
            "User-Agent": "HoaNongSeedlings/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            return {"anhUngVien": [], "nguonAnh": "Google Images", "loiAnh": f"SERPER_API_KEY không hợp lệ hoặc hết hạn mức (HTTP {exc.code})."}
        if exc.code == 429:
            return {"anhUngVien": [], "nguonAnh": "Google Images", "loiAnh": "Serper API tạm chạm giới hạn tốc độ (HTTP 429). Vui lòng thử lại sau ít giây."}
        return {"anhUngVien": [], "nguonAnh": "Google Images", "loiAnh": f"Serper Google Images trả lỗi HTTP {exc.code}."}
    except Exception as exc:
        return {"anhUngVien": [], "nguonAnh": "Google Images", "loiAnh": f"Không thể kết nối Serper Google Images ({exc})."}

    out: List[Dict[str, Any]] = []
    seen_urls = set()
    for item in data.get("images") or []:
        if not isinstance(item, dict):
            continue
        img_url = str(item.get("imageUrl") or "").strip()
        thumb_url = str(item.get("thumbnailUrl") or img_url).strip()
        domain = str(item.get("domain") or item.get("source") or "").strip()
        title = str(item.get("title") or query).strip()
        if not img_url or img_url in seen_urls:
            continue
        if not _is_clean_google_photo(img_url, domain=domain, title=title):
            continue
        w = int(item.get("imageWidth") or 0)
        h = int(item.get("imageHeight") or 0)
        if w > 0 and h > 0:
            if w < 360 or h < 260:
                continue
            ratio = w / h
            if ratio < 0.65 or ratio > 2.3:
                continue
        seen_urls.add(img_url)
        clean_dom = re.sub(r"^www\.", "", domain.lower())[:28] or "Google"
        out.append({
            "url": img_url[:500],
            "thumbUrl": thumb_url[:500],
            "nguon": clean_dom,
            "tacGia": str(item.get("source") or clean_dom).strip()[:80],
            "tieuDe": title[:120],
            "width": w or 800,
            "height": h or 600,
        })
        if len(out) >= limit:
            break

    if out:
        if len(_SERPER_IMG_CACHE) >= 150:
            _SERPER_IMG_CACHE.clear()
        _SERPER_IMG_CACHE[cache_key] = (time.time(), list(out))
        return {"anhUngVien": out, "nguonAnh": "Google Images", "loiAnh": None}

    return {
        "anhUngVien": [],
        "nguonAnh": "Google Images",
        "loiAnh": f"Không tìm thấy ảnh phù hợp trên Google Images cho '{query}'. Bạn hãy tải ảnh trực tiếp từ máy.",
    }


def download_and_save_variety_image(image_url: str, fallback_url: str = "") -> Dict[str, Any]:
    """
    Tải ảnh đã chọn từ Google Images (hoặc base64), chuẩn hóa 800x600 (4:3 JPEG) bằng Pillow
    và lưu cục bộ vào uploads/varieties/ để không bị chết link ngoài.
    """
    raw_url = str(image_url or "").strip()
    if not raw_url:
        raise ValueError("URL hoặc dữ liệu ảnh không được để trống")
    if raw_url.startswith("/uploads/"):
        return {"url": raw_url, "filename": os.path.basename(raw_url), "localized": False}

    img_bytes: Optional[bytes] = None
    if raw_url.startswith("data:image/"):
        try:
            b64_part = raw_url.split(",", 1)[1]
            img_bytes = base64.b64decode(b64_part)
        except Exception as exc:
            raise ValueError(f"Dữ liệu ảnh base64 không hợp lệ ({exc})")
    else:
        urls_to_try = [u for u in dict.fromkeys([raw_url, str(fallback_url or "").strip()]) if re.match(r"^https?://", u, flags=re.I)]
        if not urls_to_try:
            raise ValueError("URL ảnh không hợp lệ (cần bắt đầu bằng data:image/ hoặc http(s)://)")

        last_err = ""
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        }
        for candidate_url in urls_to_try:
            req = urllib.request.Request(candidate_url, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=12) as resp:
                    if resp.status >= 400:
                        last_err = f"HTTP {resp.status}"
                        continue
                    data = resp.read(10 * 1024 * 1024 + 1)
                    if len(data) > 10 * 1024 * 1024:
                        last_err = "Ảnh vượt quá giới hạn 10MB"
                        continue
                    if len(data) < 2048:
                        last_err = "Dữ liệu ảnh quá nhỏ hoặc không hợp lệ"
                        continue
                    img_bytes = data
                    break
            except Exception as exc:
                last_err = str(exc)
                continue

        if not img_bytes:
            raise ValueError(f"Không thể tải ảnh từ nguồn ngoài ({last_err or 'lỗi kết nối'})")

    try:
        with Image.open(io.BytesIO(img_bytes)) as im:
            im_rgb = im.convert("RGB")
            im_fit = ImageOps.fit(im_rgb, (800, 600), method=Image.Resampling.LANCZOS)
            os.makedirs(_VARIETY_UPLOAD_DIR, exist_ok=True)
            filename = f"variety_{uuid.uuid4().hex[:12]}.jpg"
            dest_path = os.path.join(_VARIETY_UPLOAD_DIR, filename)
            im_fit.save(dest_path, "JPEG", quality=88, optimize=True, progressive=True)
    except Exception as exc:
        raise ValueError(f"File ảnh không hợp lệ ({exc})")

    return {
        "url": f"/uploads/varieties/{filename}",
        "filename": filename,
        "width": 800,
        "height": 600,
        "localized": True,
    }


def _strip_cnct_footer_and_noise(raw_html: str) -> str:
    """Loại bỏ thẻ nhiễu và cắt đứt ngay trước phần Bài liên quan / Từ khóa / Bản quyền cuối trang."""
    if not raw_html:
        return ""
    cleaned = re.sub(
        r"<(script|style|noscript|header|footer|nav|aside|iframe)[^>]*>.*?</\1>",
        " ",
        raw_html,
        flags=re.S | re.I,
    )
    cleaned = re.sub(
        r'<section[^>]+id=["\']bai-viet["\'][^>]*>.*?</section>',
        " ",
        cleaned,
        flags=re.S | re.I,
    )
    # Cắt cứng ngay tại mốc kết thúc bài viết chính trên camnangcaytrong.com
    cutoff_patterns = (
        r"<h[23][^>]*>\s*(?:Bài\s+liên\s+quan|Bài\s+viết\s+liên\s+quan|Tin\s+liên\s+quan|Xem\s+thêm)\b",
        r"(?:&copy;|©)\s*Cẩm\s+nang\s+cây\s+trồng",
        r">\s*Từ\s+khóa\s*:",
    )
    earliest = len(cleaned)
    for pat in cutoff_patterns:
        m = re.search(pat, cleaned, flags=re.I)
        if m and m.start() < earliest:
            earliest = m.start()
    return cleaned[:earliest]


def _tables_to_p_blocks(cleaned_html: str) -> str:
    """Chuyển bảng HTML (<table>) thành các dòng <p>• [Bảng] ...</p> giữ nguyên toàn bộ số liệu."""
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
                row_blocks.append(f"<p>• [Bảng] {' | '.join(clean_cells)}</p>")
        return "\n".join(row_blocks)

    out = re.sub(r"<table[^>]*>.*?</table>", _table_to_paragraphs, cleaned_html, flags=re.S | re.I)
    return re.sub(r"<br\s*/?>", "\n", out, flags=re.I)


_CNCT_SKIP_LINES = (
    "bản quyền", "copyright", "liên hệ quảng cáo", "tổng biên tập", "giấy phép",
    "đăng nhập", "đăng ký", "chia sẻ bài viết", "cookie", "hotline", "fanpage",
    "xem thêm:", "bài viết liên quan", "cẩm nang cây trồng không chịu trách nhiệm",
    "tin tức liên quan", "bình luận của bạn", "gửi bình luận", "in bài viết",
    "trong bài này có", "hi vọng những thông tin", "hy vọng những thông tin",
    "bài viết dưới đây, cẩm nang cây trồng",
)


def _extract_cnct_sections_1to1(raw_html: str) -> Dict[str, Any]:
    """
    Bóc tách 1-1 nguyên văn từng mục <h2> (kèm tiểu mục <h3>, đoạn văn <p>/<li>, bảng số liệu)
    từ trang camnangcaytrong.com — KHÔNG tóm tắt, KHÔNG ép cứng 4 bước, cắt sạch bài liên quan.
    """
    if not raw_html:
        return {"tieuDe": "", "moTaNgan": "", "cacBuoc": [], "noiDungSauBenh": ""}

    cleaned = _tables_to_p_blocks(_strip_cnct_footer_and_noise(raw_html))

    m_h1 = re.search(r"<h1[^>]*>(.*?)</h1>", cleaned, flags=re.S | re.I)
    page_title = ""
    if m_h1:
        page_title = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", " ", m_h1.group(1)))).strip()

    # Tách theo đúng ranh giới thẻ <h2>
    h2_matches = list(re.finditer(r"<h2[^>]*>(.*?)</h2>", cleaned, flags=re.S | re.I))

    def _extract_block_lines(fragment: str) -> List[str]:
        tokens = re.findall(r"<(h3|h4|p|li|dt|dd)[^>]*>(.*?)</\1>", fragment, flags=re.S | re.I)
        lines: List[str] = []
        seen = set()
        for tag, inner in tokens:
            raw_txt = html_lib.unescape(re.sub(r"<[^>]+>", " ", inner))
            for sub in raw_txt.splitlines():
                txt = re.sub(r"\s+", " ", sub).strip()
                if not txt or txt.startswith("{") or txt.startswith("[{"):
                    continue
                low = txt.lower()
                if any(sw in low for sw in _CNCT_SKIP_LINES):
                    continue
                if tag.lower() in ("h3", "h4"):
                    if len(txt) < 3:
                        continue
                    formatted = f"• {txt}"
                else:
                    is_table = txt.startswith("• [Bảng]") or txt.startswith("[Bảng]")
                    is_bullet_line = bool(re.match(r"^(?:\d+[\.\)]\s+|\+|-|•|\*|[IVX]+\.\s+)", txt))
                    if len(txt) < (6 if (is_table or is_bullet_line) else 16):
                        continue
                    if txt.startswith(("-", "•", "+", "*")):
                        formatted = txt
                    else:
                        formatted = f"- {txt}"
                key = formatted.lower()[:100]
                if key in seen:
                    continue
                seen.add(key)
                lines.append(formatted)
        return lines

    intro_html = cleaned[: h2_matches[0].start()] if h2_matches else cleaned
    intro_lines = _extract_block_lines(intro_html)
    intro_plain = " ".join(ln.lstrip("-•+* ").strip() for ln in intro_lines[:2]).strip()[:280]

    guide_steps: List[Dict[str, str]] = []
    pest_blocks: List[str] = []
    skip_headings = ("bai lien quan", "bai viet lien quan", "nguon tham khao", "tu khoa", "muc luc")

    for i, m in enumerate(h2_matches):
        h_title = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", " ", m.group(1)))).strip().rstrip(":")
        if not h_title:
            continue
        h_norm = _strip_vn_accents(h_title).lower()
        if any(sh in h_norm for sh in skip_headings):
            continue
        start_pos = m.end()
        end_pos = h2_matches[i + 1].start() if i + 1 < len(h2_matches) else len(cleaned)
        sec_lines = _extract_block_lines(cleaned[start_pos:end_pos])
        if not sec_lines:
            continue
        sec_body = "\n".join(sec_lines).strip()
        is_pest_sec = any(pk in h_norm for pk in ("sau benh", "sau hai", "benh hai", "phong tru sau", "phong tru benh"))
        if is_pest_sec:
            pest_blocks.append(f"{h_title}:\n{sec_body}")
        else:
            guide_steps.append({
                "tenBuoc": h_title[:180],
                "noiDungBuoc": sec_body,
            })

    # Nếu trang không có thẻ <h2> rõ ràng, vẫn gom đoạn văn chính làm 1 mục
    if not guide_steps and intro_lines:
        guide_steps.append({
            "tenBuoc": page_title[:180] or "Hướng dẫn kỹ thuật canh tác",
            "noiDungBuoc": "\n".join(intro_lines),
        })

    return {
        "tieuDe": page_title,
        "moTaNgan": intro_plain,
        "cacBuoc": guide_steps,
        "noiDungSauBenh": "\n\n".join(pest_blocks).strip(),
    }


def _extract_vn_paragraphs(raw_html: str, max_chars: int = 12000, keep_tail: bool = False) -> str:
    """
    Trích xuất trọn vẹn nội dung kỹ thuật nông học từ HTML tiếng Việt (đã cắt sạch bài liên quan cuối trang),
    BẢO TOÀN bảng định lượng phân bón (<table>), tiêu đề mục và các gạch đầu dòng.
    """
    if not raw_html:
        return ""
    cleaned = _tables_to_p_blocks(_strip_cnct_footer_and_noise(raw_html))

    blocks = re.findall(r"<(?:p|li|h1|h2|h3|h4|dt|dd)[^>]*>(.*?)</(?:p|li|h1|h2|h3|h4|dt|dd)>", cleaned, flags=re.S | re.I)
    out: List[str] = []
    seen = set()
    hard_cap = max_chars * 2 if keep_tail else max_chars
    total = 0
    for b in blocks:
        raw_txt = html_lib.unescape(re.sub(r"<[^>]+>", " ", b))
        for subline in raw_txt.splitlines():
            txt = re.sub(r"\s+", " ", subline).strip()
            if not txt or txt.startswith("{") or txt.startswith("[{"):
                continue
            is_table_row = txt.startswith("[Bảng]") or txt.startswith("• [Bảng]")
            is_structured_line = bool(re.match(r"^(?:\d+[\.\)]\s+|\+|-|•|\*|[IVX]+\.\s+)", txt))
            min_len = 8 if (is_table_row or is_structured_line) else 18
            if len(txt) < min_len:
                continue
            low = txt.lower()
            if any(sw in low for sw in _CNCT_SKIP_LINES):
                continue
            key = low[:90]
            if key in seen:
                continue
            seen.add(key)
            out.append(txt)
            total += len(txt) + 1
            if total >= hard_cap:
                break
        if total >= hard_cap:
            break

    joined = "\n".join(out)
    if len(joined) <= max_chars:
        return joined
    if keep_tail:
        head_len = int(max_chars * 0.68)
        tail_len = max_chars - head_len - 5
        return joined[:head_len].rstrip() + "\n...\n" + joined[-tail_len:].lstrip()
    return joined[:max_chars]


def _clean_base_vn_crop_name(vn_name: str) -> str:
    """Rút gọn tên thương mại/giống (VD: 'Cà chua bi đỏ lùn F1 HN-01') về tên cây gần gốc để tìm chính xác."""
    s = (vn_name or "").strip()
    if not s:
        return ""
    s = re.sub(
        r"\b(?:f1|f2|hn-\d+|tl\d+|vn\d+|st\d+|giống|cây giống|hạt giống|đầu dòng|chuẩn|"
        r"cao sản|siêu ngọt|chịu nhiệt|không hạt|ghép|chiết|lai|lùn|thấp cây|"
        r"đà lạt|sapa|nhật bản|nhật|thái lan|thái|đài loan|mỹ|hà lan|úc|nhập khẩu)\b",
        " ",
        s,
        flags=re.I,
    )
    s = re.sub(r"\s+", " ", s).strip(" -–—,/()")
    return s or vn_name.strip()


def _build_crawl_queries(vn_name: str) -> List[str]:
    """
    Sinh danh sách truy vấn theo thứ tự từ cụ thể -> tên loài gốc:
    VD: 'Ổi nữ hoàng' -> ['Ổi nữ hoàng', 'Ổi']
        'Xoài cát Hòa Lộc' -> ['Xoài cát Hòa Lộc', 'Xoài cát', 'Xoài']
        'Cà chua bi đỏ F1 HN-01' -> ['Cà chua bi đỏ', 'Cà chua bi', 'Cà chua'] (không rút về 'Cà' mơ hồ)
        'Khoai tây Atlantic' -> ['Khoai tây Atlantic', 'Khoai tây']
    """
    raw = re.sub(r"\s+", " ", (vn_name or "").strip())
    if len(raw) < 2:
        return []
    cleaned = _clean_base_vn_crop_name(raw)
    candidates: List[str] = []

    def _add(q: str) -> None:
        q = re.sub(r"\s+", " ", q).strip(" -–—,/()")
        if len(q) < 2:
            return
        norm = _strip_vn_accents(q)
        if not any(_strip_vn_accents(x) == norm for x in candidates):
            candidates.append(q)

    _add(cleaned)
    if _strip_vn_accents(raw) != _strip_vn_accents(cleaned):
        _add(raw)

    base_for_prefix = re.sub(r"^(?:cây|giống|hạt|rau)\s+", "", cleaned, flags=re.I).strip() or cleaned
    _add(base_for_prefix)

    # Mở rộng từ đồng nghĩa Bắc - Trung - Nam (VD: rau tầng ô -> cải cúc, ngò rí -> rau mùi, cải thìa -> cải chíp)
    for seed_q in list(candidates):
        s_norm = _strip_vn_accents(seed_q)
        for syn_key, syn_vals in _VN_CROP_SYNONYMS.items():
            if s_norm == syn_key or f" {syn_key} " in f" {s_norm} ":
                for sv in syn_vals:
                    _add(sv)

    words = base_for_prefix.split()
    for n in (3, 2):
        if len(words) > n:
            _add(" ".join(words[:n]))

    if len(words) >= 2:
        first_word = words[0]
        first_norm = _strip_vn_accents(first_word)
        if len(first_norm) >= 2 and first_norm not in _AMBIGUOUS_SINGLE_TOKENS:
            _add(first_word)

    return candidates


class PlantApiService:
    """
    Dịch vụ Luồng 2 — Tra cứu thực vật & Chuẩn hóa nông học Việt Nam theo tên giống cây:
    - Gợi ý mở rộng các loài/giống cây trồng VN kèm danh mục chuẩn nông nghiệp.
    - Cào dữ liệu thực tế từ camnangcaytrong.com (hồ sơ loài -ctd*.html + bài kỹ thuật -nd*.html + sâu bệnh -sd/-bd).
    - Chuẩn hóa qua Gemini AI kèm hậu kiểm dữ liệu, trả bản nháp xem trước để nhân viên duyệt trước khi lưu.
    """

    def _get_db_categories(self) -> List[Dict[str, Any]]:
        """Đọc danh sách danh mục đang hiển thị từ bảng DanhMucGiongCay để đối chiếu hoặc tự tạo danh mục chuẩn."""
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
            return [
                {
                    "maDanhMuc": int(r["maDanhMuc"]),
                    "tenDanhMuc": str(r["tenDanhMuc"] or "").strip(),
                    "moTa": str(r.get("moTa") or "").strip(),
                }
                for r in rows
                if r.get("maDanhMuc") is not None
            ]
        except Exception as exc:
            print(f"[PlantAPI] Không đọc được DanhMucGiongCay: {exc}")
        return []

    def _find_matching_category(
        self,
        standard_name: str,
        categories: List[Dict[str, Any]],
    ) -> Tuple[Optional[int], str]:
        """Khớp chính xác hoặc theo nhóm đồng nghĩa thực vật học với DanhMucGiongCay (chỉ đọc, chưa ghi DB)."""
        clean_name = re.sub(r"\s+", " ", str(standard_name or "")).strip()[:100]
        if not clean_name:
            return None, ""
        norm_target = _strip_vn_accents(clean_name)

        # 1. Khớp chính xác
        for c in categories:
            existing_name = str(c.get("tenDanhMuc") or "").strip()
            if existing_name and _strip_vn_accents(existing_name) == norm_target:
                return int(c["maDanhMuc"]), existing_name

        # 2. Khớp theo tên đồng nghĩa / tên cũ -> nhóm thực vật hiện hành trong DB
        alias_groups = [
            (("rau an la", "cay than thao an la", "rau cai", "rau la"), ("than thao an la", "rau an la")),
            (("ho ca", "solanaceae", "ca chua", "ot"), ("ho ca", "solanaceae")),
            (("ho bau bi", "cucurbitaceae", "cay day leo & bau bi dua", "bau bi dua", "day leo"), ("ho bau bi", "cucurbitaceae")),
            (("cay an trai", "cay an qua", "cay than go an qua", "cay an qua lau nam"), ("than go an qua", "cay an trai")),
            (("hoa & cay canh", "hoa kieng", "cay hoa", "cay hoa than thao & bui", "hoa than thao"), ("cay hoa", "hoa & cay canh")),
        ]
        for input_keys, db_keys in alias_groups:
            if any(k in norm_target for k in input_keys):
                for c in categories:
                    existing_name = str(c.get("tenDanhMuc") or "").strip()
                    norm_db = _strip_vn_accents(existing_name)
                    if existing_name and any(dk in norm_db for dk in db_keys):
                        return int(c["maDanhMuc"]), existing_name
        return None, ""

    def _fetch_google_autocomplete(self, query_str: str) -> List[str]:
        url = (
            "https://suggestqueries.google.com/complete/search"
            f"?client=firefox&hl=vi&gl=vn&q={urllib.parse.quote(query_str)}"
        )
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
                "Accept-Language": "vi-VN,vi;q=0.9",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                if resp.status != 200:
                    return []
                data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                if isinstance(data, list) and len(data) > 1 and isinstance(data[1], list):
                    return [str(x).strip() for x in data[1] if str(x).strip()]
        except Exception as exc:
            print(f"[GoogleSuggest] Failed ({query_str}): {exc}")
        return []

    def _search_google_plant_suggestions(self, vn_query: str, limit: int = 6) -> List[Dict[str, Any]]:
        """
        Gợi ý tên cây giống theo cơ chế Google Suggest tiếng Việt:
        - Chạy song song 3 ngữ cảnh nông nghiệp ('cây giống', 'hạt giống', 'giống') + fallback sửa chính tả tự động từ Google.
        - Làm sạch tiền tố/hậu tố hỏi đáp & chặn nhiễu game/phim/địa phương để trả tên giống cây thực tế tại VN.
        """
        q = re.sub(r"\s+", " ", (vn_query or "").strip())
        if len(q) < 2:
            return []

        q_clean = re.sub(r"^(?:cây\s+giống|hạt\s+giống|rau\s+giống|giống)\s+", "", q, flags=re.I).strip() or q
        q_norm = _strip_vn_accents(q_clean)
        queries = [f"cây giống {q_clean}", f"hạt giống {q_clean}", f"giống {q_clean}"]

        raw_groups: List[Tuple[str, List[str]]] = []
        with ThreadPoolExecutor(max_workers=3) as ex:
            futures = [(qq, ex.submit(self._fetch_google_autocomplete, qq)) for qq in queries]
            for qq, fut in futures:
                raw_groups.append((qq, fut.result()))

        total_hits = sum(len(lst) for _, lst in raw_groups)
        if total_hits < 2:
            raw_groups.append((q_clean, self._fetch_google_autocomplete(q_clean)))

        noise_substrings = (
            "palworld", "minecraft", "roblox", "genshin", "stardew", "hay day",
            "audio", "phim", "tap 1", "truyen", "nhac", "bai hat", "cai luong",
            "cai cach", "game", "wiki", "pdf", "youtube", "tiktok", "facebook",
            "shopee", "lazada", "tiki", "bach hoa xanh", " bhx", "dien may",
            "mua o dau", "ban o dau", "dia chi mua", "cua hang", "cong ty",
            "nha vuon", "vuon uom", "sieu thi", "cho dau moi",
        )

        leading_prefix_re = re.compile(
            r"^(?:mua\s+|bán\s+|giá\s+|cách\s+(?:trồng|ngâm|gieo|ươm|chọn|chăm\s+sóc)\s+|"
            r"hướng\s+dẫn\s+trồng\s+|kỹ\s+thuật\s+trồng\s+)?"
            r"(?:cây\s+giống|hạt\s+giống|rau\s+giống|giống\s+cây|giống\s+rau|giống)\s+",
            flags=re.I,
        )
        trailing_cut_re = re.compile(
            r"\s+(?:giá\s+bao\s+nhiêu|giá\s+rẻ|giá\s+sỉ|bao\s+nhiêu|là\s+gì|nấu\s+gì|nấu\s+canh|"
            r"nấu\s+với|nấu\s+nước|xào|luộc|làm\s+gì|tiếng\s+anh|tại\s+nhà|trong\s+chậu|"
            r"trong\s+thùng|bằng\s+hạt|bằng\s+gốc|từ\s+gốc|bằng\s+cách|mua\s+ở\s+đâu|"
            r"ở\s+đâu|ở\s+miền|miền\s+bắc|miền\s+nam|miền\s+trung|hà\s+nội|đà\s+nẵng|"
            r"tphcm|tp\s+hcm|sài\s+gòn|cần\s+thơ|nghệ\s+an|lâm\s+đồng|đắk\s+lắk|bến\s+tre|"
            r"ngon\s+nhất|tốt\s+nhất|mới\s+nhất|nào\s+ngon|nào\s+tốt|loại\s+nào|"
            r"có\s+tốt\s+không|ăn\s+tốt\s+không|có\s+ăn\s+được|ăn\s+được\s+không|bầu\s+ăn\s+được|"
            r"có\s+tác\s+dụng|có\s+lợi\s+ích|có\s+trị|có\s+cần|đúng\s+cách|sai\s+quả|"
            r"ra\s+quả|năng\s+suất|chịu\s+nhiệt\s+tốt|hiện\s+nay|mới\b|cũ\b|"
            r"1\s*kg|1kg|2\s+năm|1\s+năm|năm\s+tuổi|rạng\s+đông|f1\s+rạng|trồng\s+ở|"
            r"trồng\s+tại|làm\s+cảnh|thủy\s+canh|leo\s+giàn|trên\s+sân|sân\s+thượng|"
            r"dễ\s+trồng|nhanh\s+thu|bao\s+lâu|mấy\s+tháng|bhx)\b.*$",
            flags=re.I,
        )

        # Từ khóa câu hỏi chung chung không phải tên giống (VD: "rau gì giống ngò rí")
        question_start_re = re.compile(r"^(?:rau\s+gì|cây\s+gì|loại\s+gì|quả\s+gì|cách\s+|tại\s+sao|vì\s+sao)\b", flags=re.I)

        out: List[Dict[str, Any]] = []
        seen_keys = set()

        def _try_push(raw_s: str) -> None:
            s_norm_raw = _strip_vn_accents(raw_s)
            if any(bad in s_norm_raw for bad in noise_substrings):
                return
            if question_start_re.search(raw_s.strip()):
                return

            cleaned = leading_prefix_re.sub("", raw_s.strip()).strip()
            cleaned = re.sub(r"^(?:cây|hạt)\s+(?=(?:ngò|cải|rau|cà|dưa|xà|mãng|sầu|ổi|xoài|bưởi|mít|khoai))", "", cleaned, flags=re.I).strip()
            cleaned = trailing_cut_re.sub("", cleaned).strip(" -–—,:;.!?")
            cleaned = re.sub(r"\s+", " ", cleaned).strip()
            if len(cleaned) < 2 or len(cleaned.split()) > 6:
                return

            c_norm = _strip_vn_accents(cleaned)
            # Loại các cụm thừa còn sót kiểu "gì", "nào", "giá" ở cuối
            if re.search(r"\b(?:gi|nao|gia|mua|ban|nau|an|uong|tri|benh|chua|cach|trong|cho|de|va|tai|o)\s*$", c_norm):
                return

            # Phải có sự liên quan rõ ràng tới từ khóa người dùng (cho phép lệch chính tả nhẹ như tầng/tần)
            q_words = [w for w in re.sub(r"[^a-z0-9]+", " ", q_norm).split() if w and w not in ("cay", "rau", "giong", "hat")]
            c_words = set(re.sub(r"[^a-z0-9]+", " ", c_norm).split())
            if q_words:
                matched_cnt = sum(
                    1 for qw in q_words
                    if any(cw == qw or cw.startswith(qw) or (len(qw) >= 3 and cw.startswith(qw[:3])) for cw in c_words)
                )
                if matched_cnt == 0:
                    return

            display = cleaned[0].upper() + cleaned[1:]
            key = re.sub(r"[^a-z0-9]+", "", c_norm)
            if not key or key in seen_keys:
                return
            seen_keys.add(key)
            out.append({
                "tenGiongCay": display,
                "tenTiengAnh": "",
                "tenKhoaHoc": "",
                "maDanhMuc": None,
                "tenDanhMuc": "",
                "tenDanhMucMoi": "",
                "nguonDuLieu": "google_suggest",
            })

        for _, suggs in raw_groups:
            for item in suggs:
                _try_push(item)
                if len(out) >= limit:
                    return out

        return out[:limit]

    def suggest_species(self, query: str, limit: int = 6) -> List[Dict[str, Any]]:
        """Gợi ý tên loài & giống cây trồng thực tế tại VN theo cơ chế Google Suggest (không gọi AI)."""
        q = (query or "").strip()
        if len(q) < 2:
            return []
        cache_key = f"{_strip_vn_accents(q)}::{limit}"
        cache = getattr(self, "_suggest_cache", None)
        if cache is None:
            self._suggest_cache: Dict[str, List[Dict[str, Any]]] = {}
            cache = self._suggest_cache
        if cache_key in cache:
            return cache[cache_key]

        items = self._search_google_plant_suggestions(q, limit=limit)
        if items:
            if len(cache) >= 150:
                cache.clear()
            cache[cache_key] = items
        return items

    def _fetch_camnangcaytrong(self, vn_query: str) -> Optional[Dict[str, Any]]:
        """
        Tra cứu 2 pha tách biệt trên camnangcaytrong.com:
        - Pha 1 (-ctd*.html): Luôn tìm được hồ sơ từ điển loài gốc (kể cả khi nhập tên giống cụ thể như 'Ổi nữ hoàng').
        - Pha 2 (-nd*.html): Ưu tiên bài kỹ thuật trồng cụ thể nhất, lọc bỏ bài giá cả/thị trường/ẩm thực;
          nếu chưa có thì tự tìm bổ sung 'kỹ thuật trồng <loài>'.
        - Tải song song trang hồ sơ & bài kỹ thuật, rồi cào song song sâu hại (-sd) & bệnh hại (-bd).
        """
        queries_to_try = _build_crawl_queries(vn_query)
        if not queries_to_try:
            return None

        search_cache: Dict[str, List[str]] = {}

        def _search_links(query_str: str) -> List[str]:
            key = _strip_vn_accents(query_str)
            if key in search_cache:
                return search_cache[key]
            search_url = f"https://camnangcaytrong.com/tim-kiem?q={urllib.parse.quote(query_str)}"
            html = _http_get_html(search_url, timeout=6)
            links = list(dict.fromkeys(re.findall(r'href="(/[a-z0-9\-]+-(?:ctd|nd)\d+\.html)"', html, flags=re.I))) if html else []
            search_cache[key] = links
            return links

        def _tokenize_core(query_str: str) -> Tuple[List[str], str]:
            norm_tokens = [t for t in re.sub(r"[^a-z0-9]+", " ", _strip_vn_accents(query_str)).split() if t]
            core = [t for t in norm_tokens if t not in ("cay", "giong", "hat")] or norm_tokens
            return core, "-".join(core)

        def _matches_query(path: str, core_tokens: List[str], phrase_slug: str) -> bool:
            if not core_tokens:
                return False
            slug = re.sub(r"-(?:ctd|nd)\d+\.html$", "", path.lstrip("/").lower())
            padded = f"-{slug}-"
            if phrase_slug and f"-{phrase_slug}-" in padded:
                return True
            slug_words = set(slug.split("-"))
            return all(tk in slug_words for tk in core_tokens)

        def _is_noise_nd(path: str) -> bool:
            slug = re.sub(r"-nd\d+\.html$", "", path.lstrip("/").lower())
            return any(noise in slug for noise in _NON_CULTIVATION_SLUGS)

        def _score_profile(path: str, phrase_slug: str) -> int:
            slug = re.sub(r"-ctd\d+\.html$", "", path.lstrip("/").lower())
            score = 0
            if slug in (phrase_slug, f"cay-{phrase_slug}", f"hoa-{phrase_slug}", f"rau-{phrase_slug}", f"cu-{phrase_slug}"):
                score += 60
            elif phrase_slug and f"-{phrase_slug}-" in f"-{slug}-":
                score += 35
            score -= len(slug.split("-"))
            return score

        def _score_guide(path: str, phrase_slug: str, specificity_bonus: int = 0) -> int:
            slug = re.sub(r"-nd\d+\.html$", "", path.lstrip("/").lower())
            score = specificity_bonus
            if phrase_slug and f"-{phrase_slug}-" in f"-{slug}-":
                score += 30
            for idx, kw in enumerate(_CULTIVATION_PRIORITY_SLUGS):
                if kw in slug:
                    score += max(10, 40 - idx * 4)
                    break
            return score

        profile_path: Optional[str] = None
        profile_query: str = queries_to_try[0]
        profile_phrase: str = ""
        guide_candidates: List[Tuple[int, str, str]] = []

        parallel_queries = queries_to_try[:4]
        if len(parallel_queries) > 1:
            with ThreadPoolExecutor(max_workers=len(parallel_queries)) as ex:
                prefetched = list(ex.map(_search_links, parallel_queries))
            for cur_q, links_res in zip(parallel_queries, prefetched):
                search_cache[_strip_vn_accents(cur_q)] = links_res

        for q_idx, cur_q in enumerate(queries_to_try):
            all_links = _search_links(cur_q)
            if not all_links:
                continue
            core_tokens, phrase_slug = _tokenize_core(cur_q)
            specificity_bonus = max(0, 20 - q_idx * 5)

            if not profile_path:
                ctd_links = [p for p in all_links if "-ctd" in p.lower() and _matches_query(p, core_tokens, phrase_slug)]
                if ctd_links:
                    ctd_links.sort(key=lambda p: _score_profile(p, phrase_slug), reverse=True)
                    profile_path = ctd_links[0]
                    profile_query = cur_q
                    profile_phrase = phrase_slug

            nd_links = [
                p for p in all_links
                if "-nd" in p.lower() and not _is_noise_nd(p) and _matches_query(p, core_tokens, phrase_slug)
            ]
            for p in nd_links:
                guide_candidates.append((_score_guide(p, phrase_slug, specificity_bonus), p, phrase_slug))

            if profile_path and any(sc >= 40 for sc, _, _ in guide_candidates):
                break

        guide_path: Optional[str] = None
        if guide_candidates:
            guide_candidates.sort(key=lambda x: x[0], reverse=True)
            best_score, best_path, _ = guide_candidates[0]
            if best_score >= 30 or any(kw in best_path.lower() for kw in _CULTIVATION_PRIORITY_SLUGS):
                guide_path = best_path

        if not guide_path:
            target_q = profile_query if profile_path else queries_to_try[-1]
            core_tokens, phrase_slug = _tokenize_core(target_q)
            tech_links = _search_links(f"kỹ thuật trồng {target_q}")
            nd_tech = [
                p for p in tech_links
                if "-nd" in p.lower() and not _is_noise_nd(p) and _matches_query(p, core_tokens, phrase_slug)
            ]
            if nd_tech:
                nd_tech.sort(key=lambda p: _score_guide(p, phrase_slug, 15), reverse=True)
                guide_path = nd_tech[0]

        if not profile_path and not guide_path:
            return None

        u_prof = f"https://camnangcaytrong.com{profile_path}" if profile_path else ""
        u_guide = f"https://camnangcaytrong.com{guide_path}" if guide_path else ""

        prof_html = ""
        guide_html = ""
        if u_prof and u_guide:
            with ThreadPoolExecutor(max_workers=2) as ex:
                f_prof = ex.submit(_http_get_html, u_prof, 7)
                f_guide = ex.submit(_http_get_html, u_guide, 7)
                prof_html = f_prof.result()
                guide_html = f_guide.result()
        elif u_prof:
            prof_html = _http_get_html(u_prof, timeout=7)
        elif u_guide:
            guide_html = _http_get_html(u_guide, timeout=7)

        chosen_urls: List[str] = []
        spec_url = ""
        guide_url = ""
        pest_url = ""
        image_url = ""
        text_parts: List[str] = []
        sci_found = ""
        en_found = ""
        api_id = ""

        if prof_html and u_prof:
            chosen_urls.append(u_prof)
            spec_url = u_prof
            m_id = re.search(r"-(ctd\d+)\.html", profile_path or "", flags=re.I)
            if m_id:
                api_id = m_id.group(1)
            plain_prof = html_lib.unescape(re.sub(r"<[^>]+>", " ", prof_html))
            plain_prof = re.sub(r"\s+", " ", plain_prof)
            m_sci = re.search(
                r"Danh pháp hai phần\s*:\s*([A-Z][a-z]+\s+[a-z×\-]+(?:\s+(?:subsp\.|var\.)\s+[a-z]+)?)",
                plain_prof,
            )
            if m_sci:
                sci_found = m_sci.group(1).strip()
            m_en = re.search(r"Cẩm nang cây[^:(]{1,50}\(([A-Za-z][A-Za-z\s\-]{2,40})\)", plain_prof)
            if m_en:
                en_found = m_en.group(1).strip()
            prof_text = _extract_vn_paragraphs(prof_html, max_chars=9000, keep_tail=False)
            if prof_text:
                text_parts.append(f"[Hồ sơ thực vật camnangcaytrong.com ({u_prof})]\n{prof_text}")

        if guide_html and u_guide:
            chosen_urls.append(u_guide)
            guide_url = u_guide
            if not api_id:
                m_id = re.search(r"-(nd\d+)\.html", guide_path or "", flags=re.I)
                if m_id:
                    api_id = m_id.group(1)
            guide_text = _extract_vn_paragraphs(guide_html, max_chars=12000, keep_tail=False)
            if guide_text:
                text_parts.append(f"[Kỹ thuật canh tác camnangcaytrong.com ({u_guide})]\n{guide_text}")

        # Bóc 1-1 nguyên văn các mục <h2> từ bài kỹ thuật chính (ưu tiên guide_html khớp đúng duongDanCamNang, fallback prof_html nếu không có bài -nd)
        primary_guide_html = guide_html if (guide_html and u_guide) else prof_html
        sections_1to1 = _extract_cnct_sections_1to1(primary_guide_html) if primary_guide_html else {
            "tieuDe": "", "moTaNgan": "", "cacBuoc": [], "noiDungSauBenh": ""
        }

        pest_info = self._extract_pest_and_disease_data(
            prof_html=prof_html,
            profile_url=spec_url,
            crop_query=profile_query,
            used_phrase=profile_phrase,
        )
        pest_parts: List[str] = []
        if sections_1to1.get("noiDungSauBenh"):
            pest_parts.append(sections_1to1["noiDungSauBenh"])
        if pest_info:
            if pest_info.get("duongDanSauBenh"):
                pest_url = pest_info["duongDanSauBenh"]
                if pest_url not in chosen_urls:
                    chosen_urls.append(pest_url)
            if pest_info.get("noiDung"):
                text_parts.append(pest_info["noiDung"])
                if not pest_parts:
                    pest_parts.append(pest_info["noiDung"])

        if not text_parts:
            return None

        return {
            "nguonDuLieu": "camnangcaytrong",
            "maNguonDuLieu": api_id or "vn",
            "tenKhoaHoc": sci_found,
            "tenTiengAnh": en_found,
            "danhSachDuongDanNguon": chosen_urls,
            "duongDanThongSo": spec_url or guide_url,
            "duongDanCamNang": guide_url or spec_url,
            "duongDanSauBenh": pest_url or (f"{spec_url}#sau-benh" if spec_url and "-ctd" in spec_url.lower() else ""),
            "noiDung": "\n\n".join(text_parts),
            "tieuDeCamNang1To1": sections_1to1.get("tieuDe") or "",
            "moTaNganCamNang1To1": sections_1to1.get("moTaNgan") or "",
            "cacBuoc1To1": sections_1to1.get("cacBuoc") or [],
            "noiDungSauBenh1To1": "\n\n".join(pest_parts).strip(),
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
        trên camnangcaytrong.com, cào song song triệu chứng & biện pháp phòng trừ (tối đa 3 sâu + 3 bệnh),
        và gắn link gốc (#sau-benh hoặc bài sâu bệnh -nd*.html).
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
            for href, lbl in pests[:2]:
                targets.append(("Sâu hại", lbl, f"https://camnangcaytrong.com{href}"))
            for href, lbl in diseases[:2]:
                targets.append(("Bệnh hại", lbl, f"https://camnangcaytrong.com{href}"))

            def _fetch_one(item: Tuple[str, str, str]) -> Optional[str]:
                kind, lbl, full_url = item
                h = _http_get_html(full_url, timeout=6)
                if not h:
                    return None
                snippet = _extract_control_focused(h, max_chars=720)
                if not snippet:
                    return None
                return f"--- {kind}: {lbl} ({full_url}) ---\n{snippet}"

            with ThreadPoolExecutor(max_workers=min(4, max(1, len(targets)))) as ex:
                for block in ex.map(_fetch_one, targets):
                    if block:
                        lines.append(block)

            return {
                "duongDanSauBenh": pest_url,
                "noiDung": "\n".join(lines)[:3600],
            }

        if crop_query:
            q_pest = f"sâu bệnh {crop_query}"
            h_search = _http_get_html(f"https://camnangcaytrong.com/tim-kiem?q={urllib.parse.quote(q_pest)}", timeout=6)
            if h_search:
                cand_links = list(dict.fromkeys(re.findall(r'href="(/[a-z0-9\-]+-nd\d+\.html)"', h_search, flags=re.I)))
                raw_tokens = [t for t in re.sub(r"[^a-z0-9]+", " ", _strip_vn_accents(crop_query)).split() if t]
                core_tokens = [t for t in raw_tokens if t not in ("cay", "giong", "hat", "rau")]
                if len(core_tokens) == 1 and core_tokens[0] in _AMBIGUOUS_SINGLE_TOKENS:
                    core_tokens = [t for t in raw_tokens if t not in ("cay", "giong", "hat")] or raw_tokens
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
                                "duongDanSauBenh": art_url,
                                "noiDung": f"[Sâu hại & Bệnh hại + Biện pháp phòng trừ từ camnangcaytrong.com ({art_url})]\n{art_txt}",
                            }
        return None

    def fetch_vn_primary_data(self, vn_name: str) -> Optional[Dict[str, Any]]:
        """Cào dữ liệu thực tế từ camnangcaytrong.com theo tên tiếng Việt."""
        if len((vn_name or "").strip()) < 2:
            return None

        cn_data = self._fetch_camnangcaytrong(vn_name)
        if not cn_data:
            return None

        urls = list(cn_data.get("danhSachDuongDanNguon") or [])
        spec_url = cn_data.get("duongDanThongSo") or (urls[0] if urls else "")
        guide_url = cn_data.get("duongDanCamNang") or spec_url
        pest_url = cn_data.get("duongDanSauBenh") or ""
        return {
            "nguonDuLieu": "camnangcaytrong",
            "maNguonDuLieu": cn_data.get("maNguonDuLieu") or "vn",
            "tenKhoaHoc": cn_data.get("tenKhoaHoc") or "",
            "tenTiengAnh": cn_data.get("tenTiengAnh") or "",
            "danhSachDuongDanNguon": urls,
            "duongDanThongSo": spec_url,
            "duongDanCamNang": guide_url,
            "duongDanSauBenh": pest_url,
            "noiDungThamKhaoVn": str(cn_data.get("noiDung") or "")[:18000],
            "tieuDeCamNang1To1": cn_data.get("tieuDeCamNang1To1") or "",
            "moTaNganCamNang1To1": cn_data.get("moTaNganCamNang1To1") or "",
            "cacBuoc1To1": cn_data.get("cacBuoc1To1") or [],
            "noiDungSauBenh1To1": cn_data.get("noiDungSauBenh1To1") or "",
        }

    def _resolve_source_urls(self, matched_detail: Optional[Dict[str, Any]] = None) -> Tuple[str, str, str]:
        """Tách rõ 3 đường link gốc trên camnangcaytrong.com: (duongDanThongSo, duongDanCamNang, duongDanSauBenh)."""
        det = matched_detail or {}
        spec_url = str(det.get("duongDanThongSo") or "").strip()
        guide_url = str(det.get("duongDanCamNang") or "").strip()
        pest_url = str(det.get("duongDanSauBenh") or "").strip()
        raw_urls = [str(u).strip() for u in (det.get("danhSachDuongDanNguon") or []) if str(u).strip()]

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
        """Cào dữ liệu từ camnangcaytrong.com theo tên & chuẩn hóa qua Gemini AI kèm hậu kiểm dữ liệu."""
        vn_clean = (vn_name or "").strip()
        cur_en = (english_name or "").strip()
        cur_sci = (scientific_name or "").strip()
        if not vn_clean and not cur_en and not cur_sci:
            return {
                "success": False,
                "trangThai": "can_nhap_thu_cong",
                "message": "Vui lòng nhập tên cây giống tiếng Việt để hệ thống tra cứu!",
            }

        categories = self._get_db_categories()

        preview_cache = getattr(self, "_preview_cache", None)
        if preview_cache is None:
            self._preview_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
            preview_cache = self._preview_cache
        p_cache_key = f"{_strip_vn_accents(vn_clean)}|{_strip_vn_accents(cur_en)}|{_strip_vn_accents(cur_sci)}"
        cached_entry = preview_cache.get(p_cache_key)
        if cached_entry and (time.time() - cached_entry[0]) < 900:
            cached_res = dict(cached_entry[1])
            std_name = str(cached_res.get("tenDanhMucMoi") or cached_res.get("tenDanhMucDeXuat") or "").strip()
            if std_name:
                m_id, m_name = self._find_matching_category(std_name, categories)
                cached_res["maDanhMucDeXuat"] = m_id
                cached_res["tenDanhMucDeXuat"] = m_name or std_name
                cached_res["canTaoDanhMucMoi"] = bool(not m_id and std_name)
                cached_res["tenDanhMucMoi"] = std_name if not m_id else ""
            return cached_res

        vn_primary = self.fetch_vn_primary_data(vn_clean) if vn_clean else None
        if not vn_primary:
            return {
                "success": False,
                "trangThai": "khong_tim_thay_nguon",
                "message": (
                    f"Không tìm thấy bài kỹ thuật gốc cho '{vn_clean or cur_en}' trên camnangcaytrong.com. "
                    "Hệ thống không dùng dữ liệu sơ cua — hãy thử tên loài phổ thông hơn hoặc nhập thủ công!"
                ),
            }

        vn_ref_text = vn_primary["noiDungThamKhaoVn"]
        source_urls = vn_primary["danhSachDuongDanNguon"]
        matched_detail = {
            "maNguonDuLieu": vn_primary["maNguonDuLieu"],
            "nguonDuLieu": "camnangcaytrong",
            "tenTiengAnh": cur_en or vn_primary.get("tenTiengAnh") or "",
            "tenKhoaHoc": cur_sci or vn_primary.get("tenKhoaHoc") or "",
            "danhSachDuongDanNguon": source_urls,
            "duongDanThongSo": vn_primary.get("duongDanThongSo") or "",
            "duongDanCamNang": vn_primary.get("duongDanCamNang") or "",
            "duongDanSauBenh": vn_primary.get("duongDanSauBenh") or "",
        }

        final_sci = (matched_detail.get("tenKhoaHoc") or cur_sci or "").strip()
        final_en = (matched_detail.get("tenTiengAnh") or cur_en or "").strip()
        final_source = "camnangcaytrong"
        final_api_id = str(matched_detail.get("maNguonDuLieu") or "")
        spec_source_url, guide_source_url, pest_source_url = self._resolve_source_urls(matched_detail)
        if not source_urls:
            source_urls = [u for u in dict.fromkeys([spec_source_url, guide_source_url, pest_source_url]) if u]

        with ThreadPoolExecutor(max_workers=2) as ex:
            f_ai = ex.submit(
                ai_client.extract_variety_specs_from_source,
                vietnamese_name=vn_clean or final_en,
                scientific_name=final_sci,
                english_name=final_en,
                vn_reference_text=vn_ref_text,
                existing_categories=categories,
            )
            f_imgs = ex.submit(search_serper_plant_images, vn_clean, final_en, 6, 1)
            localized = f_ai.result()
            img_res = f_imgs.result()

        if not localized.get("dungAi"):
            return {
                "success": False,
                "trangThai": "loi_ai",
                "message": localized.get("loi") or "Không thể trích xuất thông số từ tài liệu nguồn qua Gemini AI. Vui lòng thử lại.",
            }

        std_cat_name = re.sub(r"\s+", " ", str(localized.get("tenDanhMucChuan") or "")).strip()[:100]
        std_cat_desc = _clean_plain_text(localized.get("moTaDanhMucChuan"))[:255] or (
            f"Danh mục giống {std_cat_name} chuẩn nông nghiệp Việt Nam" if std_cat_name else ""
        )
        matched_cat_id, matched_cat_name = self._find_matching_category(std_cat_name, categories)
        needs_new_category = bool(not matched_cat_id and std_cat_name)
        suggested_cat_name = matched_cat_name or std_cat_name
        if not final_sci and localized.get("tenKhoaHoc"):
            final_sci = _clean_plain_text(localized.get("tenKhoaHoc"))
        if not final_en and localized.get("tenTiengAnh"):
            final_en = _clean_plain_text(localized.get("tenTiengAnh"))

        image_candidates = img_res.get("anhUngVien") or []
        image_error = img_res.get("loiAnh")
        image_url = str(image_candidates[0].get("url") or "").strip() if image_candidates else ""

        specs = localized.get("thongSo") or {}

        # Cẩm nang kỹ thuật & Sâu bệnh: dùng TRỰC TIẾP 1-1 các mục đã cào từ camnangcaytrong.com (không qua AI viết lại!)
        raw_steps_1to1 = vn_primary.get("cacBuoc1To1") or []
        clean_steps: List[Dict[str, str]] = []
        steps_lines: List[str] = []
        for src_step in raw_steps_1to1:
            if not isinstance(src_step, dict):
                continue
            st_title = _clean_plain_text(src_step.get("tenBuoc")).rstrip(":")
            st_content = _clean_plain_text(src_step.get("noiDungBuoc"))
            if st_title and st_content:
                clean_steps.append({"tenBuoc": st_title, "noiDungBuoc": st_content})
                steps_lines.append(f"{st_title}:\n{st_content}")

        guide_title_1to1 = _clean_plain_text(vn_primary.get("tieuDeCamNang1To1")) or f"Kỹ thuật trồng và chăm sóc {vn_clean}"
        guide_intro_1to1 = _clean_plain_text(vn_primary.get("moTaNganCamNang1To1"))
        guide_pest_1to1 = _clean_plain_text(vn_primary.get("noiDungSauBenh1To1"))

        life_cycle = _clean_plain_text(specs.get("chuKySong"))
        growing_days = specs.get("thoiGianSinhTruong")
        growing_days_int: Optional[int] = None
        try:
            if isinstance(growing_days, str):
                m_num = re.search(r"\d+", growing_days)
                growing_days_int = int(m_num.group(0)) if m_num else None
            elif growing_days is not None:
                growing_days_int = int(growing_days)
            if growing_days_int is not None and (growing_days_int <= 0 or growing_days_int > 3650):
                growing_days_int = None
        except Exception:
            growing_days_int = None

        readable_source = "Cẩm nang Cây trồng (camnangcaytrong.com)"

        result_payload = {
            "success": True,
            "trangThai": "ban_nhap",
            "coNguonThamKhaoThucTe": True,
            "nguonDuLieu": final_source,
            "nhanNguonDuLieu": readable_source,
            "danhSachDuongDanNguon": source_urls,
            "duongDanThongSo": spec_source_url,
            "duongDanCamNang": guide_source_url,
            "duongDanSauBenh": pest_source_url,
            "maNguonDuLieu": final_api_id,
            "tenKhoaHoc": "",
            "tenTiengAnh": "",
            "hinhAnh": image_url,
            "anhUngVien": image_candidates,
            "loiAnh": image_error,
            "maDanhMucDeXuat": matched_cat_id,
            "tenDanhMucDeXuat": suggested_cat_name,
            "tenDanhMucMoi": std_cat_name if needs_new_category else "",
            "moTaDanhMucMoi": std_cat_desc if needs_new_category else "",
            "canTaoDanhMucMoi": needs_new_category,
            "dungAi": True,
            "thongSo": {
                "xuatXu": _clean_plain_text(specs.get("xuatXu")),
                "thoiGianSinhTruong": growing_days_int,
                "muaVuTrong": _clean_plain_text(specs.get("muaVuTrong")),
                "loaiDatPhuHop": _clean_plain_text(specs.get("loaiDatPhuHop")),
                "nhietDoPhuHop": _clean_plain_text(specs.get("nhietDoPhuHop")),
                "dacDiem": _clean_plain_text(specs.get("dacDiem")),
                "moTa": guide_intro_1to1 or _clean_plain_text(specs.get("dacDiem")),
                "chuKySong": "",
                "anhSang": _clean_plain_text(specs.get("anhSang")),
                "nhuCauNuoc": _clean_plain_text(specs.get("nhuCauNuoc")),
                "doPhDat": "",
                "luuYDocTinh": "",
            },
            "camNang": {
                "tieuDe": guide_title_1to1,
                "moTaNgan": guide_intro_1to1,
                "noiDungChiTiet": "\n\n".join(steps_lines),
                "noiDungSauBenh": guide_pest_1to1,
                "cacBuoc": clean_steps,
            },
            "message": (
                f"Đã cào nguyên bản 1-1 ({len(clean_steps)} mục kỹ thuật) cho '{vn_clean}' từ {readable_source}"
                + (
                    f" • Danh mục mới: {suggested_cat_name}"
                    if needs_new_category
                    else (f" • Danh mục: {suggested_cat_name}" if suggested_cat_name else "")
                )
            ),
        }
        if len(preview_cache) >= 80:
            preview_cache.clear()
        preview_cache[p_cache_key] = (time.time(), result_payload)
        return result_payload


plant_api_service = PlantApiService()
