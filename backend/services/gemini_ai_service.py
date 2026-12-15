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
        cats = categories or []
        lines = []
        valid_ids = set()
        for c in cats:
            try:
                cid = int(c.get("maDanhMuc") or c.get("id"))
            except Exception:
                continue
            cname = str(c.get("tenDanhMuc") or c.get("name") or "").strip()
            cdesc = str(c.get("moTa") or c.get("description") or "").strip()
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

DANH MỤC HIỆN CÓ CỦA HỆ THỐNG:
{cats_block}

QUY TẮC PHÂN LOẠI DANH MỤC:
- Nếu loài cây phù hợp rõ ràng với 1 danh mục ở trên -> điền mã số vào "suggestedCategoryId", để "newCategoryName": null và "newCategoryDescription": null.
- Nếu loài cây KHÔNG phù hợp với bất kỳ danh mục nào ở trên (VD: cây công nghiệp như cà phê/cao su/hồ tiêu/điều, cây lâm nghiệp/gỗ quý, cây lương thực như lúa/ngô/sắn, cây dược liệu chuyên biệt, cây thủy sinh, nấm ăn...) -> đặt "suggestedCategoryId": null, điền tên danh mục mới ngắn gọn chuẩn nông nghiệp VN vào "newCategoryName" (VD: "Cây công nghiệp", "Cây lâm nghiệp", "Cây lương thực", "Cây dược liệu") và mô tả ngắn vào "newCategoryDescription".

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
  "newCategoryName": null,
  "newCategoryDescription": null,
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
        new_cat_name = str(res.get("newCategoryName") or "").strip()
        res["newCategoryName"] = new_cat_name[:100] if (not res["suggestedCategoryId"] and new_cat_name) else None
        new_cat_desc = str(res.get("newCategoryDescription") or "").strip()
        res["newCategoryDescription"] = new_cat_desc[:255] if res["newCategoryName"] else None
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
            body = (source_body or raw_summary or raw_title).strip()

        citation = f"\n\n---\nNguồn tham khảo: {source_name}\nĐường dẫn bài gốc: {source_url}"
        if source_url and source_url not in body:
            body = body.rstrip() + citation

        return {
            "title": title,
            "metaDescription": meta_desc,
            "content": body,
            "usedAI": used_ai,
            "model": self.model if used_ai else "rss-raw",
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
        - Dữ liệu gốc cào trực tiếp từ camnangcaytrong.com (hồ sơ loài & bài kỹ thuật canh tác).
        - Tự động phân loại vào danh mục có sẵn trong DanhMucGiongCay (hoặc đề xuất danh mục mới).
        """
        cats_block, valid_ids = self._format_categories_block(categories)
        raw_json_str = json.dumps(raw_attributes, ensure_ascii=False)[:1800]
        vn_ref = (vn_reference_text or "").strip()[:15500]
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
DANH MỤC HIỆN CÓ CỦA HỆ THỐNG:
{cats_block}

QUY TẮC PHÂN LOẠI DANH MỤC:
- Nếu loài cây phù hợp rõ ràng với 1 danh mục ở trên -> chọn mã số vào "suggestedCategoryId", để "newCategoryName": null và "newCategoryDescription": null.
- Nếu loài cây KHÔNG phù hợp với bất kỳ danh mục nào hiện có (VD: cây công nghiệp, cây lâm nghiệp/gỗ, cây lương thực, cây dược liệu chuyên biệt, cây thủy sinh, nấm ăn...) -> đặt "suggestedCategoryId": null, điền tên danh mục mới chuẩn nông nghiệp VN vào "newCategoryName" và mô tả ngắn vào "newCategoryDescription".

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
5. PHÁC ĐỒ PHÒNG TRỪ SÂU BỆNH ("pestManagement") — khai thác ĐẦY ĐỦ từ phần `[Sâu hại & Bệnh hại + Biện pháp phòng trừ từ camnangcaytrong.com]` (nếu có trong tài liệu), trình bày rõ ràng bằng gạch đầu dòng (dùng "- " và "\\n", khoảng 450 - 1200 ký tự):
   - Sâu hại chính & Biện pháp phòng trừ: nêu rõ tên sâu + tên khoa học, triệu chứng/tác hại đặc trưng, biện pháp canh tác/thủ công/sinh học (bao trái, bẫy dẫn dụ, vệ sinh vườn...) và tên thuốc/hoạt chất đặc trị khi mật độ cao.
   - Bệnh hại chính & Biện pháp phòng trừ: nêu rõ tên bệnh + tác nhân/tên khoa học, triệu chứng nhận biết trên lá/thân/trái, biện pháp canh tác phòng ngừa và tên thuốc/hoạt chất đặc trị (như gốc đồng, Metalaxyl...) cùng thời gian cách ly an toàn tối thiểu (ngày).

Trả về DUY NHẤT 1 JSON object đúng cấu trúc:
{{
  "suggestedCategoryId": 1,
  "newCategoryName": null,
  "newCategoryDescription": null,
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
            new_cat_name = str(ai_res.get("newCategoryName") or "").strip()
            ai_res["newCategoryName"] = new_cat_name[:100] if (not ai_res["suggestedCategoryId"] and new_cat_name) else None
            new_cat_desc = str(ai_res.get("newCategoryDescription") or "").strip()
            ai_res["newCategoryDescription"] = new_cat_desc[:255] if ai_res["newCategoryName"] else None
            return {**ai_res, "usedAI": True, "model": self.model}

        return {
            "usedAI": False,
            "error": "Không thể kết nối Gemini AI để tổng hợp thông số & cẩm nang. Vui lòng kiểm tra GEMINI_API_KEY hoặc thử lại.",
        }


ai_client = GeminiAIClient()
