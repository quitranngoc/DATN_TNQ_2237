import base64
import json
import os
import re
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)


class GeminiAIClient:
    """Client gọi trực tiếp Google Gemini REST API (không cần SDK nặng, có fallback an toàn)."""

    def __init__(self) -> None:
        self.api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

    def refresh_env(self) -> None:
        load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)
        self.api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

    @property
    def is_configured(self) -> bool:
        self.refresh_env()
        return bool(self.api_key)

    def generate_json(self, prompt: str, temperature: float = 0.35, timeout: int = 30) -> Optional[Dict[str, Any]]:
        return self._call_gemini_json(
            parts=[{"text": prompt}],
            temperature=temperature,
            timeout=timeout,
        )

    def generate_json_with_image(
        self,
        prompt: str,
        image_bytes: bytes,
        mime_type: str = "image/jpeg",
        temperature: float = 0.15,
        timeout: int = 40,
    ) -> Optional[Dict[str, Any]]:
        b64 = base64.b64encode(image_bytes).decode("ascii")
        return self._call_gemini_json(
            parts=[
                {"text": prompt},
                {"inline_data": {"mime_type": mime_type or "image/jpeg", "data": b64}},
            ],
            temperature=temperature,
            timeout=timeout,
        )

    def _call_gemini_json(
        self,
        parts: List[Dict[str, Any]],
        temperature: float = 0.35,
        timeout: int = 30,
    ) -> Optional[Dict[str, Any]]:
        self.refresh_env()
        if not self.api_key:
            return None

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.api_key}"
        )
        body = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        payload_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")
        raw = None
        backoffs = (2.0, 3.5)
        for attempt in range(3):
            req = urllib.request.Request(
                url,
                data=payload_bytes,
                headers={"Content-Type": "application/json; charset=utf-8"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as exc:
                print(f"[GeminiAI] Lỗi gọi API ({self.model}, lần {attempt + 1}): HTTP {exc.code}")
                if attempt < len(backoffs) and exc.code in (429, 500, 502, 503, 504):
                    time.sleep(backoffs[attempt])
                    continue
                return None
            except (urllib.error.URLError, TimeoutError, Exception) as exc:
                print(f"[GeminiAI] Lỗi gọi API ({self.model}, lần {attempt + 1}): {exc}")
                if attempt == 0:
                    time.sleep(1.2)
                    continue
                return None

        if not raw:
            return None

        try:
            text = raw["candidates"][0]["content"]["parts"][0]["text"].strip()
        except Exception:
            return None

        # Gỡ markdown code fence nếu model trả bọc ```json ... ```
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.S).strip()
        try:
            parsed = json.loads(cleaned)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            match = re.search(r"\{.*\}", cleaned, flags=re.S)
            if match:
                try:
                    parsed = json.loads(match.group(0))
                    return parsed if isinstance(parsed, dict) else None
                except Exception:
                    return None
            return None

    def _format_categories_block(
        self,
        categories: Optional[List[Dict[str, Any]]] = None,
    ) -> tuple:
        default_cats = [
            {"id": 1, "name": "Rau ăn lá", "description": "Các loại cải, xà lách, rau muống, mồng tơi, rau dền, rau ngót, chùm ngây, măng tây..."},
            {"id": 2, "name": "Rau ăn quả", "description": "Cà chua, ớt các loại, đậu bắp, cà tím, cà pháo, bắp ngọt..."},
            {"id": 3, "name": "Cây dây leo & Bầu bí dưa", "description": "Dưa lưới, dưa leo, dưa hấu, bí đỏ, bí đao, khổ qua, mướp, bầu, đậu leo, bông thiên lý..."},
            {"id": 4, "name": "Rau ăn củ", "description": "Cà rốt, củ cải, khoai lang, khoai tây, củ dền, su hào, gừng, nghệ..."},
            {"id": 5, "name": "Cây ăn trái", "description": "Dâu tây, sầu riêng, bưởi, bơ, mít, xoài, ổi, chanh, tắc, khế, mãng cầu, na, nhãn, vải, đu đủ, thanh long..."},
            {"id": 6, "name": "Hoa & Cây cảnh", "description": "Hoa hồng, cúc, hướng dương, dạ yến thảo, vạn thọ, lan, mai, đào, sen đá, cây cảnh nội thất..."},
            {"id": 7, "name": "Gia vị & Thảo mộc", "description": "Húng quế, ngò rí, bạc hà, hương thảo, hành, tỏi, sả, tía tô, kinh giới, lá lốt, diếp cá, đinh lăng..."},
        ]
        cats = categories if categories else default_cats
        lines = []
        valid_ids = set()
        for c in cats:
            try:
                cid = int(c.get("id") or c.get("maDanhMuc"))
            except Exception:
                continue
            cname = str(c.get("name") or c.get("tenDanhMuc") or "").strip()
            cdesc = str(c.get("description") or c.get("moTa") or "").strip()
            if not cname:
                continue
            valid_ids.add(cid)
            lines.append(f"{cid} = {cname}" + (f" ({cdesc})" if cdesc else ""))
        return "\n".join(lines), valid_ids

    def suggest_vn_plants(
        self,
        query: str,
        categories: Optional[List[Dict[str, Any]]] = None,
        limit: int = 6,
    ) -> List[Dict[str, Any]]:
        """Gợi ý mở rộng các giống/loài cây trồng phổ biến tại Việt Nam theo từ khóa đang gõ (không giới hạn 50 loài)."""
        q = (query or "").strip()
        if len(q) < 2:
            return []
        cats_block, valid_ids = self._format_categories_block(categories)
        prompt = f"""Bạn là Kỹ sư Nông học Việt Nam. Người dùng đang gõ từ khóa "{q}" để tìm tên giống cây trồng (có thể là tên đầy đủ, tên ngắn hoặc gõ dở không dấu).
Hãy gợi ý {limit} loài/giống cây trồng THẬT, PHỔ BIẾN tại Việt Nam khớp gần nhất với "{q}" (phạm vi MỞ RỘNG toàn bộ các loài cây trồng ở Việt Nam, KHÔNG bị giới hạn trong danh sách nhỏ).

DANH MỤC HIỆN CÓ CỦA HỆ THỐNG (chọn đúng 1 mã số phù hợp nhất cho từng loài):
{cats_block}

Trả về DUY NHẤT 1 JSON object:
{{
  "suggestions": [
    {{
      "vietnameseName": "Tên giống cây ngắn gọn, phổ thông tại VN (VD: Măng tây xanh, Cây chùm ngây, Bông thiên lý, Cà chua bi)",
      "englishName": "Tên tiếng Anh",
      "scientificName": "Tên khoa học Latinh 2 phần",
      "categoryId": 1
    }}
  ]
}}"""
        res = self.generate_json(prompt, temperature=0.2, timeout=20)
        raw_list = res.get("suggestions") if isinstance(res, dict) and isinstance(res.get("suggestions"), list) else []
        out: List[Dict[str, Any]] = []
        seen = set()
        for item in raw_list:
            if not isinstance(item, dict):
                continue
            vn = str(item.get("vietnameseName") or "").strip()
            if not vn or vn.lower() in seen:
                continue
            seen.add(vn.lower())
            cid = item.get("categoryId")
            try:
                cid = int(cid) if cid is not None and int(cid) in valid_ids else None
            except Exception:
                cid = None
            out.append({
                "vietnameseName": vn,
                "englishName": str(item.get("englishName") or "").strip(),
                "scientificName": str(item.get("scientificName") or "").strip(),
                "categoryId": cid,
                "source": "ai_suggest",
            })
            if len(out) >= limit:
                break
        return out

    def identify_plant_from_image(
        self,
        image_bytes: bytes,
        mime_type: str = "image/jpeg",
        categories: Optional[List[Dict[str, Any]]] = None,
    ) -> Optional[Dict[str, Any]]:
        """Nhận diện loài cây con / cây giống từ hình ảnh bằng Gemini Vision (phạm vi mở rộng toàn bộ cây trồng VN & quốc tế)."""
        cats_block, valid_ids = self._format_categories_block(categories)
        prompt = f"""Bạn là Kỹ sư Nông học Việt Nam chuyên nhận diện cây giống và cây con tại vườn ươm.
Hãy quan sát kỹ hình ảnh (lá mầm, lá thật, mép lá, gân lá, thân, hoa, quả, bầu ươm) để nhận diện chính xác loài cây trồng.
Phạm vi nhận diện MỞ RỘNG cho MỌI loài cây trồng phổ biến tại Việt Nam và thế giới (rau ăn lá, rau ăn quả, dây leo, củ, cây ăn trái, hoa cảnh, gia vị, thảo mộc, dược liệu như chùm ngây, măng tây, bông thiên lý, rau ngót, lá lốt, đinh lăng, khế, mãng cầu, chanh, tắc...).

DANH MỤC HIỆN CÓ CỦA HỆ THỐNG (bắt buộc xếp mỗi loài vào đúng 1 mã số phù hợp nhất):
{cats_block}

QUY TẮC ĐÁNH GIÁ ĐỘ TIN CẬY:
- "cao": Nhìn rõ đặc điểm đặc trưng của loài (lá thật rõ ràng, hoa/quả rõ, hoặc hình thái rất dễ nhận biết).
- "trung_binh": Cây con còn nhỏ có 2-3 loài cùng họ nhìn khá giống nhau (VD: cây con cà chua vs ớt, dưa leo vs bí đỏ).
- "thap": Ảnh mờ, quá nhỏ chỉ mới có 2 lá mầm, hoặc không chắc chắn.
- Nếu ảnh KHÔNG phải cây trồng / thực vật (VD: người, đồ vật, xe cộ, chữ...), đặt "isPlant": false.
- LUÔN trả về 3-4 loài gợi ý trong "candidates" (gồm loài chính #1 và 2-3 giống/loài họ hàng gần giống nhất tại VN) để nhân viên dễ bấm chọn đúng giống nếu cần.

Trả về DUY NHẤT 1 JSON object đúng cấu trúc:
{{
  "isPlant": true,
  "vietnameseName": "Tên cây trồng phổ thông ngắn gọn bằng tiếng Việt",
  "englishName": "Tên tiếng Anh phổ thông",
  "scientificName": "Tên khoa học Latinh 2 phần",
  "suggestedCategoryId": 2,
  "confidence": "cao",
  "reasoning": "1 câu ngắn mô tả đặc điểm lá/thân/hoa/quả nhìn thấy trong ảnh giúp nhận diện",
  "candidates": [
    {{
      "vietnameseName": "Loài khả nghi #1 (giống loài chính)",
      "englishName": "...",
      "scientificName": "...",
      "categoryId": 2,
      "confidence": "cao",
      "reason": "Đặc điểm nhận dạng ngắn gọn"
    }},
    {{
      "vietnameseName": "Loài khả nghi #2 (giống/loài gần giống tại VN)",
      "englishName": "...",
      "scientificName": "...",
      "categoryId": 2,
      "confidence": "trung_binh",
      "reason": "Đặc điểm tương đồng"
    }},
    {{
      "vietnameseName": "Loài khả nghi #3 (giống/loài họ hàng khác nếu có)",
      "englishName": "...",
      "scientificName": "...",
      "categoryId": 2,
      "confidence": "thap",
      "reason": "Đặc điểm tương đồng"
    }}
  ]
}}"""
        res = self.generate_json_with_image(
            prompt=prompt,
            image_bytes=image_bytes,
            mime_type=mime_type,
            temperature=0.15,
            timeout=45,
        )
        if not res:
            return None
        try:
            scid = res.get("suggestedCategoryId")
            res["suggestedCategoryId"] = int(scid) if scid is not None and int(scid) in valid_ids else None
        except Exception:
            res["suggestedCategoryId"] = None
        return res

    def rewrite_rss_article(
        self,
        raw_title: str,
        raw_summary: str,
        source_name: str,
        source_url: str,
        category: str,
        published_at: str = "",
        full_text: str = "",
    ) -> Dict[str, Any]:
        """
        Biên tập bài tin RSS theo đúng 3 quy tắc bắt buộc:
        1. Bảo toàn sự thật (số liệu, giá cả, địa danh, nhân vật — tuyệt đối không bịa đặt).
        2. Tái cấu trúc SEO đầy đủ, chuyên sâu (tiêu đề hấp dẫn, 3-5 mục có tiêu đề phụ ▸, Meta Description).
        3. Ghi nguồn đầy đủ ở cuối bài.
        """
        source_body = (full_text or "").strip()
        if len(source_body) < len((raw_summary or "").strip()):
            source_body = (raw_summary or raw_title).strip()
        # Giữ tối đa 5.500 ký tự thông tin thật để Gemini có đủ dữ liệu viết sâu mà vẫn nhanh
        source_body = source_body[:5500]
        has_rich_body = len(source_body) >= 600

        depth_instruction = (
            "Viết bài báo ĐẦY ĐỦ, CHI TIẾT, CHUYÊN SÂU (khoảng 450 - 750 từ), chia thành 3 - 5 mục rõ ràng với tiêu đề phụ bắt đầu bằng '▸ ' (mỗi mục 1 - 2 đoạn đầy đủ bối cảnh, số liệu, nhận định, giải pháp kỹ thuật hoặc diễn biến thị trường từ bài gốc)."
            if has_rich_body
            else "Viết bài rõ ràng, mạch lạc, chia thành 2 - 3 mục có tiêu đề phụ bắt đầu bằng '▸ ' dựa đúng trên thông tin nguồn."
        )

        prompt = f"""Bạn là biên tập viên nông nghiệp chuẩn SEO cho website thương mại điện tử cây giống "HOA NÔNG SEEDLINGS".
Hãy biên tập lại bài báo gốc sau thành bài tin tức nông nghiệp chất lượng cao, dễ đọc bằng tiếng Việt.

THÔNG TIN GỐC:
- Chuyên mục: {category}
- Nguồn báo: {source_name}
- Ngày đăng gốc: {published_at or 'Hôm nay'}
- Tiêu đề gốc: {raw_title}
- Tóm tắt gốc: {raw_summary}
- Toàn văn bài gốc:
{source_body}

QUY TẮC BẮT BUỘC:
1. BẢO TOÀN SỰ THẬT: Giữ đầy đủ và chính xác các số liệu, giá cả, diện tích, sản lượng, tỷ lệ %, tên địa danh, tên cơ quan/chuyên gia có trong bài gốc. KHÔNG rút gọn quá sơ sài làm mất thông tin quan trọng, và TUYỆT ĐỐI KHÔNG tự bịa thêm số liệu hay sự kiện không có trong bài gốc.
2. TÁI CẤU TRÚC SEO & CHUYÊN NGHIỆP:
   - Viết lại tiêu đề (title) thu hút, chuẩn SEO (<= 115 ký tự, không gắn thêm hậu tố '| HOA NÔNG').
   - Viết đoạn tóm tắt mở đầu (metaDescription) cô đọng, hấp dẫn (130 - 180 ký tự).
   - Nội dung (content) dùng văn bản thuần (KHÔNG dùng thẻ HTML, KHÔNG dùng dấu ** markdown): {depth_instruction}
   - Kết bài có 1 đoạn ngắn "▸ Gợi ý cho nhà nông & người trồng cây" liên hệ thiết thực với thực tế canh tác / chọn giống.
3. GHI NGUỒN: Không cần tự chèn link, hệ thống sẽ tự gắn trích dẫn nguồn chính xác.

Trả về DUY NHẤT 1 JSON object có đúng 3 trường:
{{
  "title": "...",
  "metaDescription": "...",
  "content": "..."
}}"""

        ai_result = self.generate_json(prompt, temperature=0.3, timeout=45)
        used_ai = False
        if ai_result and ai_result.get("title") and ai_result.get("content"):
            used_ai = True
            title = str(ai_result["title"]).strip()[:240]
            meta_desc = str(ai_result.get("metaDescription") or raw_summary).strip()[:450]
            body = str(ai_result["content"]).strip()
        else:
            title = raw_title.strip()[:240]
            meta_desc = (raw_summary or raw_title).strip()[:200]
            body = (
                f"▸ Diễn biến chi tiết\n"
                f"{source_body or raw_summary or raw_title}\n\n"
                f"▸ Gợi ý cho nhà nông & người trồng cây\n"
                f"Bà con và người trồng cây nên theo dõi sát diễn biến mùa vụ, kỹ thuật canh tác và nhu cầu thị trường để chủ động lựa chọn giống cây chất lượng cao."
            )

        citation = f"\n\n---\nNguồn tham khảo: {source_name}\nĐường dẫn bài gốc: {source_url}"
        if source_url and source_url not in body:
            body = body.rstrip() + citation

        return {
            "title": title,
            "metaDescription": meta_desc,
            "content": body,
            "usedAI": used_ai,
            "model": self.model if used_ai else "rule-based-fallback",
        }

    def localize_plant_guide(
        self,
        vietnamese_name: str,
        scientific_name: str,
        english_name: str,
        raw_attributes: Dict[str, Any],
        api_source: str = "camnangcaytrong",
        vn_reference_text: str = "",
        categories: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Luồng 2 — Tổng hợp & chuẩn hóa nông học Việt Nam bằng Gemini AI:
        - Ưu tiên dữ liệu thực tế tiếng Việt từ camnangcaytrong.com & khuyennongvn.gov.vn.
        - Dự phòng bản địa hóa từ Perenual/GBIF hoặc kiến thức nông học VN khi cần.
        - Tự động phân loại vào đúng danh mục có sẵn trong DanhMucGiongCay.
        """
        cats_block, valid_ids = self._format_categories_block(categories)
        raw_json_str = json.dumps(raw_attributes, ensure_ascii=False)[:1800]
        vn_ref = (vn_reference_text or "").strip()[:12000]
        ref_block = (
            f"\nTÀI LIỆU KỸ THUẬT TIẾNG VIỆT THAM KHẢO (BẮT BUỘC GIỮ NGUYÊN SỐ LIỆU, BẢNG PHÂN BÓN, KHOẢNG CÁCH, TÊN THUỐC & THỜI GIAN CÁCH LY TỪ ĐÂY):\n{vn_ref}\n"
            if vn_ref
            else f"\nTHÔNG SỐ THÔ THAM KHẢO (JSON):\n{raw_json_str}\n"
        )
        prompt = f"""Bạn là Kỹ sư Nông học Việt Nam giàu kinh nghiệm tại trung tâm giống cây trồng "HOA NÔNG SEEDLINGS".
Hãy tổng hợp và chuẩn hóa dữ liệu kỹ thuật sau thành hồ sơ thông số sinh trưởng + cẩm nang canh tác CHUYÊN SÂU, CHI TIẾT ĐẦY ĐỦ SỐ LIỆU chuẩn Khuyến nông Việt Nam, đồng thời xếp loài cây này vào đúng 1 danh mục hiện có của hệ thống.

THÔNG TIN LOÀI CÂY:
- Tên giống cây bán tại VN: {vietnamese_name}
- Tên tiếng Anh: {english_name or 'Hãy điền tên tiếng Anh phổ thông chính xác'}
- Tên khoa học: {scientific_name or 'Hãy điền tên khoa học Latinh 2 phần chính xác'}
- Nguồn dữ liệu: {api_source}
{ref_block}
DANH MỤC HIỆN CÓ CỦA HỆ THỐNG (bắt buộc chọn đúng 1 mã số phù hợp nhất vào "suggestedCategoryId"):
{cats_block}

QUY TẮC BẮT BUỘC (BẢO TOÀN SỐ LIỆU CHI TIẾT — TUYỆT ĐỐI KHÔNG VIẾT CHUNG CHUNG):
1. DỊCH SANG NGÔN NGỮ NHÀ NÔNG: Trực diện, chuyên sâu, giữ nguyên MỌI con số kỹ thuật có trong tài liệu tham khảo (kích thước luống rộng/rãnh/cao, khoảng cách hàng × cây, mật độ vạn cây/ha, lượng hạt/bầu, từng loại phân bón + kg/ha + kg/sào + % bón lót + lịch bón thúc từng lần sau bao nhiêu ngày, độ ẩm đất %, tên khoa học sâu/bệnh, tên thuốc/chế phẩm đặc trị và thời gian cách ly tối thiểu).
2. QUY ĐỔI KHÍ HẬU VIỆT NAM: TUYỆT ĐỐI KHÔNG dùng cụm "USDA Hardiness Zone". Quy đổi sang nhiệt độ (°C) và mùa vụ Việt Nam.
3. MỖI TRƯỜNG CHỈ NÓI ĐÚNG 1 THÔNG TIN, KHÔNG LẶP Ý:
   - "loaiDatPhuHop": Chỉ nêu loại đất/giá thể, KHÔNG ghi chỉ số pH (vì đã có trường "doPhDat" riêng).
   - "luuYDocTinh": Chỉ ghi 1 câu ngắn (<= 110 ký tự) về mức độ an toàn với người/vật nuôi, KHÔNG viết sâu bệnh (vì đã có "pestManagement" riêng).
   - "dacDiem": 1-2 câu súc tích mô tả hình thái thân lá, hoa/quả và ưu điểm nổi bật của giống.
4. CẨM NANG 4 BƯỚC CHUYÊN SÂU ("steps") — trình bày bằng gạch đầu dòng ngắn gọn (dùng ký tự "- " và xuống dòng "\\n", KHÔNG dùng markdown ** hay #), KHÔNG giới hạn 200 ký tự, viết ĐẦY ĐỦ số liệu thực tế (thường 350 - 900 ký tự/bước):
   * Bước 1: "Chuẩn bị đất, làm luống & Mật độ gieo trồng" -> Nêu rõ loại đất, pH, cày bừa/luân canh, kích thước luống (rộng, rãnh, cao), cách gieo/tuổi cây cấy (mấy lá thật), khoảng cách hàng × cây và mật độ cây/ha.
   * Bước 2: "Tưới nước, ánh sáng & Chăm sóc sinh trưởng" -> Nêu rõ nguồn nước tưới, độ ẩm đất (%), ánh sáng, kỹ thuật xới xáo, vun gốc, làm cỏ, làm giàn hoặc bấm ngọn tạo tán (nếu có).
   * Bước 3: "Lượng phân bón & Lịch bón lót - bón thúc" -> Liệt kê ĐẦY ĐỦ từng loại phân bón (phân chuồng hoai mục / hữu cơ sinh học, Đạm urê, Lân supe, Kali sulfat/clorua...) kèm tổng lượng (kg/ha, kg/sào hoặc g/gốc), tỷ lệ bón lót (%) và lịch bón thúc từng lần (Lần 1 sau trồng mấy ngày, Lần 2, Lần 3...), kèm lưu ý an toàn (tuyệt đối không dùng phân tươi, thời gian cách ly phân bón trước thu hoạch).
   * Bước 4: "Thu hoạch & Bảo quản" -> Thời điểm thu hoạch (sau trồng bao nhiêu ngày), cách cắt/hái đúng lứa để cây tiếp tục ra nhánh/quả, thời gian cách ly tối thiểu phân đạm & thuốc BVTV, cách bảo quản sau thu hoạch.
5. PHÁC ĐỒ PHÒNG TRỪ SÂU BỆNH ("pestManagement") — trình bày 2 gạch đầu dòng rõ ràng (dùng "- " và "\\n", khoảng 300 - 900 ký tự):
   - Sâu hại: nêu tên sâu + tên khoa học (nếu có trong nguồn), biện pháp thủ công/sinh học trước, tên thuốc/chế phẩm đặc trị khi mật độ cao.
   - Bệnh hại: nêu tên bệnh + tên khoa học (nếu có trong nguồn), biện pháp canh tác phòng ngừa, tên thuốc đặc trị khi bệnh nặng và thời gian cách ly tối thiểu (ngày).

Trả về DUY NHẤT 1 JSON object đúng cấu trúc:
{{
  "suggestedCategoryId": 1,
  "scientificName": "Tên khoa học Latinh 2 phần chính xác",
  "englishName": "Tên tiếng Anh phổ thông",
  "specs": {{
    "chuKySong": "VD: Cây hằng năm (ngắn ngày)",
    "anhSang": "VD: Ưa nắng toàn phần (6-8 tiếng/ngày)",
    "nhuCauNuoc": "VD: Tưới nước sạch giữ độ ẩm đất 75-80%, tránh ngập úng",
    "loaiDatPhuHop": "VD: Đất thịt nhẹ, thịt trung bình, đất cát pha giàu mùn và thoát nước tốt",
    "doPhDat": "VD: 6.0 - 6.7",
    "nhietDoPhuHop": "VD: 20°C - 32°C",
    "muaVuTrong": "VD: Quanh năm (tốt nhất vụ Xuân Hè và Hè Thu)",
    "thoiGianSinhTruong": 45,
    "dacDiem": "1-2 câu ngắn mô tả hình thái thân lá, quả/hoa và ưu điểm nổi bật",
    "luuYDocTinh": "1 câu ngắn về mức độ an toàn với người và vật nuôi"
  }},
  "guide": {{
    "title": "Cẩm nang trồng và chăm sóc {vietnamese_name} chuẩn kỹ thuật",
    "summary": "1-2 câu tóm tắt trọng tâm quy trình kỹ thuật và thời gian thu hoạch (<= 220 ký tự)",
    "pestManagement": "- Sâu hại: ...\\n- Bệnh hại: ...",
    "steps": [
      {{"title": "Chuẩn bị đất, làm luống & Mật độ gieo trồng", "content": "- ...\\n- ..."}},
      {{"title": "Tưới nước, ánh sáng & Chăm sóc sinh trưởng", "content": "- ...\\n- ..."}},
      {{"title": "Lượng phân bón & Lịch bón lót - bón thúc", "content": "- ...\\n- ..."}},
      {{"title": "Thu hoạch & Bảo quản", "content": "- ...\\n- ..."}}
    ]
  }}
}}"""

        ai_res = self.generate_json(prompt, temperature=0.2, timeout=60)
        if ai_res and isinstance(ai_res.get("specs"), dict) and isinstance(ai_res.get("guide"), dict):
            try:
                scid = ai_res.get("suggestedCategoryId")
                ai_res["suggestedCategoryId"] = int(scid) if scid is not None and int(scid) in valid_ids else None
            except Exception:
                ai_res["suggestedCategoryId"] = None
            return {**ai_res, "usedAI": True, "model": self.model}

        # Fallback từ điển chuẩn khi không gọi được Gemini
        cycle_map = {"annual": "Cây hằng năm", "perennial": "Cây lâu năm", "biennial": "Cây hai năm"}
        water_map = {
            "frequent": "Tưới giữ ẩm thường xuyên 1-2 lần/ngày, tránh ngập úng",
            "average": "Tưới đều 1 lần/ngày vào sáng sớm hoặc chiều mát",
            "minimum": "Nhu cầu nước ít, tưới khi mặt đất se khô",
        }
        raw_cycle = str(raw_attributes.get("cycle") or "").lower()
        raw_water = str(raw_attributes.get("watering") or "").lower()
        raw_sun = ", ".join(raw_attributes.get("sunlight") or []) if isinstance(raw_attributes.get("sunlight"), list) else str(raw_attributes.get("sunlight") or "")
        sun_vn = "Ưa nắng toàn phần (6-8 tiếng/ngày)" if "full sun" in raw_sun.lower() else ("Ánh sáng bán phần (4-6 tiếng nắng nhẹ/ngày)" if "shade" in raw_sun.lower() else "Ưa sáng tự nhiên, tránh nắng gắt trưa")
        water_vn = water_map.get(raw_water, "Tưới giữ ẩm đều hàng ngày, tránh úng rễ")
        cycle_vn = cycle_map.get(raw_cycle, "Cây trồng ngắn ngày")
        poison_vn = "Có nhựa/độc nhẹ, nên để xa tầm tay trẻ nhỏ và vật nuôi." if raw_attributes.get("poisonous_to_humans") else "An toàn với người trồng, trẻ nhỏ và vật nuôi."

        # Fallback phân loại danh mục thông minh theo từ khóa nếu Gemini tạm mất kết nối
        hay_cat = f"{vietnamese_name} {vn_ref[:400]}".lower()
        fallback_cat = None
        cat_rules = [
            (7, ("húng", "ngò", "mùi", "bạc hà", "hương thảo", "hành", "tỏi", "sả", "tía tô", "kinh giới", "lá lốt", "diếp cá", "đinh lăng", "gia vị", "thảo mộc", "dược liệu")),
            (6, ("hoa ", "lan ", "cúc ", "hồng ", "sen đá", "bonsai", "cây cảnh", "mai ", "đào ", "vạn thọ", "hướng dương", "oải hương")),
            (3, ("dây leo", "bầu", "bí ", "dưa ", "khổ qua", "mướp", "thiên lý", "đậu cô ve", "đậu đũa", "gấc", "su su")),
            (4, ("củ ", "cà rốt", "khoai", "su hào", "gừng", "nghệ", "củ cải", "củ dền")),
            (5, ("cây ăn trái", "cây ăn quả", "xoài", "bưởi", "cam ", "chanh", "tắc", "ổi", "mít", "sầu riêng", "bơ ", "khế", "mãng cầu", "na ", "nhãn", "vải", "chôm chôm", "măng cụt", "đu đủ", "thanh long", "dâu tây", "táo", "lê ", "nho")),
            (2, ("cà chua", "ớt", "đậu bắp", "cà tím", "cà pháo", "bắp ngọt", "ngô ngọt")),
            (1, ("rau ", "cải", "xà lách", "mồng tơi", "dền", "ngót", "chùm ngây", "măng tây", "súp lơ", "bắp cải")),
        ]
        for cid_rule, kws in cat_rules:
            if cid_rule in valid_ids and any(kw in hay_cat for kw in kws):
                fallback_cat = cid_rule
                break

        return {
            "usedAI": False,
            "model": "rule-based-fallback",
            "suggestedCategoryId": fallback_cat,
            "specs": {
                "chuKySong": cycle_vn,
                "anhSang": sun_vn,
                "nhuCauNuoc": water_vn,
                "loaiDatPhuHop": "Đất thịt nhẹ giàu mùn hữu cơ, tơi xốp và thoát nước tốt",
                "doPhDat": raw_attributes.get("ph") or "6.0 - 6.8",
                "nhietDoPhuHop": "20°C - 30°C",
                "muaVuTrong": "Quanh năm (thuận lợi nhất vụ Đông Xuân & Thu Đông)",
                "thoiGianSinhTruong": 60,
                "dacDiem": f"{vietnamese_name} ({scientific_name}) sinh trưởng khỏe, rễ bám tốt và thích nghi khí hậu Việt Nam.",
                "luuYDocTinh": poison_vn,
            },
            "guide": {
                "title": f"Cẩm nang trồng và chăm sóc {vietnamese_name}",
                "summary": f"Quy trình 4 bước gieo ươm, chăm sóc và thu hoạch {vietnamese_name} chuẩn kỹ thuật.",
                "pestManagement": "Phun phòng định kỳ chế phẩm sinh học Neem oil, tỏi ớt gừng và bổ sung nấm đối kháng Trichoderma vào gốc.",
                "steps": [
                    {"title": "Chuẩn bị đất & Gieo ươm", "content": "Trộn đất tơi xốp với phân trùn quế, xơ dừa xử lý chát và nấm Trichoderma, xuống bầu nhẹ tay rồi tưới đẫm giữ ẩm."},
                    {"title": "Chăm sóc ánh sáng & Tưới nước", "content": f"Đặt cây nơi thoáng gió đủ sáng. {water_vn}, kết hợp che mát nhẹ khi trưa nắng gắt."},
                    {"title": "Bón phân & Tạo tán", "content": "Bón thúc phân hữu cơ hoai mục hoặc dịch chuối mỗi 10-15 ngày, tỉa bỏ lá già gốc để tán thông thoáng."},
                    {"title": "Thu hoạch & Bảo quản", "content": "Thu hoạch vào sáng sớm khi cây/quả đạt độ chín chuẩn, bảo quản nơi thoáng mát để giữ độ tươi ngon."},
                ],
            },
        }


ai_client = GeminiAIClient()
