import json
import os
import re
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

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
        self.refresh_env()
        if not self.api_key:
            return None

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.api_key}"
        )
        body = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, Exception) as exc:
            print(f"[GeminiAI] Lỗi gọi API ({self.model}): {exc}")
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
        api_source: str = "perenual",
    ) -> Dict[str, Any]:
        """
        Luồng 2 — Bản địa hóa nông học bằng Gemini AI:
        1. Dịch thuật ngữ thực vật học quốc tế sang ngôn ngữ nhà nông Việt Nam.
        2. Quy đổi điều kiện khí hậu Âu-Mỹ (USDA Zones) sang mùa vụ & nhiệt độ nhiệt đới Việt Nam.
        3. Chuẩn hóa đúng 2 đầu ra:
           - specs: bảng Thông số sinh trưởng ngắn gọn (GiongCay)
           - guide: bài cẩm nang chuẩn 4 phần (Đặc điểm giống -> Chuẩn bị đất & Gieo -> Chăm sóc -> Thu hoạch)
        """
        raw_json_str = json.dumps(raw_attributes, ensure_ascii=False)
        prompt = f"""Bạn là Kỹ sư Nông học Việt Nam giàu kinh nghiệm tại trung tâm giống cây trồng "HOA NÔNG SEEDLINGS".
Hãy bản địa hóa dữ liệu thực vật học quốc tế sau sang tiếng Việt chuẩn nông học và điều kiện khí hậu Việt Nam.

THÔNG TIN LOÀI ĐÃ XÁC THỰC:
- Tên giống cây bán tại VN: {vietnamese_name}
- Tên tiếng Anh: {english_name or 'Chưa rõ'}
- Tên khoa học: {scientific_name}
- Nguồn dữ liệu thực vật: {api_source}
- Thông số thô từ Plant API (JSON): {raw_json_str}

QUY TẮC BẮT BUỘC:
1. DỊCH SANG NGÔN NGỮ NHÀ NÔNG: Chuyển các khái niệm tiếng Anh sang câu tiếng Việt dễ áp dụng thực tế (VD: Full sun -> "Ưa nắng toàn phần (6-8 tiếng nắng trực tiếp/ngày)", Frequent -> "Tưới giữ ẩm đều 1-2 lần/ngày, tránh úng rễ").
2. QUY ĐỔI KHÍ HẬU VIỆT NAM: TUYỆT ĐỐI KHÔNG dùng cụm "USDA Hardiness Zone". Quy đổi sang nhiệt độ (°C) và mùa vụ phù hợp khí hậu Việt Nam (VD: Quanh năm, Đông Xuân, Thu Đông, khí hậu mát Đà Lạt...).
3. CHUẨN HÓA BỐ CỤC 4 PHẦN cho cẩm nang (steps):
   - Phần 1: "Đặc điểm giống"
   - Phần 2: "Chuẩn bị đất & Gieo trồng"
   - Phần 3: "Chăm sóc (Nước, Ánh sáng & Dinh dưỡng)"
   - Phần 4: "Thu hoạch & Bảo quản"
   Mỗi phần viết súc tích, thực tế (120 - 190 ký tự/phần, văn bản thuần không dùng markdown).

Trả về DUY NHẤT 1 JSON object đúng cấu trúc:
{{
  "specs": {{
    "chuKySong": "VD: Cây hằng năm (ngắn ngày)",
    "anhSang": "VD: Ưa nắng toàn phần (6-8 tiếng nắng/ngày)",
    "nhuCauNuoc": "VD: Tưới giữ ẩm đều 1-2 lần/ngày, thoát nước tốt",
    "loaiDatPhuHop": "VD: Đất thịt nhẹ giàu mùn hữu cơ, tơi xốp",
    "doPhDat": "VD: pH 6.0 - 6.8",
    "nhietDoPhuHop": "VD: 18°C - 30°C",
    "muaVuTrong": "VD: Quanh năm (tốt nhất vụ Đông Xuân)",
    "thoiGianSinhTruong": 60,
    "dacDiem": "2 câu ngắn mô tả đặc điểm sinh trưởng, thân lá quả/hoa nổi bật",
    "luuYDocTinh": "Lưu ý sâu bệnh thường gặp và mức độ an toàn với người/vật nuôi"
  }},
  "guide": {{
    "title": "Cẩm nang trồng và chăm sóc {vietnamese_name} chuẩn năng suất",
    "summary": "Tóm tắt ngắn gọn 1-2 câu về quy trình trồng và thu hoạch (<= 220 ký tự)",
    "pestManagement": "Phác đồ phòng trừ sâu bệnh sinh học cụ thể (<= 400 ký tự)",
    "steps": [
      {{"title": "Đặc điểm giống", "content": "..."}},
      {{"title": "Chuẩn bị đất & Gieo trồng", "content": "..."}},
      {{"title": "Chăm sóc (Nước, Ánh sáng & Dinh dưỡng)", "content": "..."}},
      {{"title": "Thu hoạch & Bảo quản", "content": "..."}}
    ]
  }}
}}"""

        ai_res = self.generate_json(prompt, temperature=0.25, timeout=45)
        if ai_res and isinstance(ai_res.get("specs"), dict) and isinstance(ai_res.get("guide"), dict):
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
        sun_vn = "Ưa nắng toàn phần (6-8 tiếng nắng/ngày)" if "full sun" in raw_sun.lower() else ("Ánh sáng bán phần (4-6 tiếng nắng nhẹ/ngày)" if "shade" in raw_sun.lower() else "Ưa sáng tự nhiên, tránh nắng gắt trưa")
        water_vn = water_map.get(raw_water, "Tưới giữ ẩm đều hàng ngày, đất thoát nước tốt")
        cycle_vn = cycle_map.get(raw_cycle, "Cây trồng nông nghiệp chuẩn giống")
        poison_vn = "Cần để xa tầm tay trẻ nhỏ và vật nuôi." if raw_attributes.get("poisonous_to_humans") else "An toàn với người trồng và môi trường vườn nhà."

        return {
            "usedAI": False,
            "model": "rule-based-fallback",
            "specs": {
                "chuKySong": cycle_vn,
                "anhSang": sun_vn,
                "nhuCauNuoc": water_vn,
                "loaiDatPhuHop": "Đất thịt nhẹ giàu mùn hữu cơ, tơi xốp và thoát nước tốt",
                "doPhDat": raw_attributes.get("ph") or "pH 6.0 - 6.8",
                "nhietDoPhuHop": "20°C - 30°C",
                "muaVuTrong": "Quanh năm (thuận lợi nhất vụ Đông Xuân & Thu Đông)",
                "thoiGianSinhTruong": 60,
                "dacDiem": f"{vietnamese_name} ({scientific_name}) sinh trưởng khỏe, thích nghi tốt với điều kiện canh tác Việt Nam.",
                "luuYDocTinh": f"Theo dõi sâu ăn lá, rệp sáp định kỳ. {poison_vn}",
            },
            "guide": {
                "title": f"Cẩm nang trồng và chăm sóc {vietnamese_name}",
                "summary": f"Quy trình trồng {vietnamese_name} ({scientific_name}) 4 bước chuẩn nông học phù hợp khí hậu Việt Nam.",
                "pestManagement": "Phun phòng định kỳ chế phẩm sinh học Neem oil, tỏi ớt gừng và bổ sung nấm đối kháng Trichoderma vào gốc.",
                "steps": [
                    {"title": "Đặc điểm giống", "content": f"{vietnamese_name} ({scientific_name}) thuộc nhóm {cycle_vn.lower()}, sinh trưởng khỏe và dễ chăm sóc."},
                    {"title": "Chuẩn bị đất & Gieo trồng", "content": "Trộn đất tơi xốp với phân trùn quế, xơ dừa xử lý chát và Trichoderma (pH 6.0-6.8), xuống bầu nhẹ tay."},
                    {"title": "Chăm sóc (Nước, Ánh sáng & Dinh dưỡng)", "content": f"{sun_vn}. {water_vn}. Bón bổ sung phân hữu cơ mỗi 10-15 ngày."},
                    {"title": "Thu hoạch & Bảo quản", "content": "Thu hoạch vào sáng sớm khi cây/quả đạt độ chín chuẩn, bảo quản nơi thoáng mát để giữ độ tươi ngon."},
                ],
            },
        }


ai_client = GeminiAIClient()
