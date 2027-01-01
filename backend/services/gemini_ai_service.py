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

    def _call_gemini_json(
        self,
        parts: List[Dict[str, Any]],
        temperature: float = 0.35,
        timeout: int = 30,
        disable_thinking: bool = False,
    ) -> Optional[Dict[str, Any]]:
        self.refresh_env()
        if not self.api_key:
            return None

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.api_key}"
        )
        gen_cfg: Dict[str, Any] = {
            "temperature": temperature,
            "responseMimeType": "application/json",
        }
        use_thinking_cfg = disable_thinking and ("2.5" in self.model.lower()) and (self.model not in getattr(self, "_no_thinking_cfg_models", set()))
        if use_thinking_cfg:
            gen_cfg["thinkingConfig"] = {"thinkingBudget": 0}

        body = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": gen_cfg,
        }
        payload_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")
        raw = None
        backoffs = (1.2, 2.5)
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
                if exc.code == 400 and "thinkingConfig" in gen_cfg:
                    if not hasattr(self, "_no_thinking_cfg_models"):
                        self._no_thinking_cfg_models = set()
                    self._no_thinking_cfg_models.add(self.model)
                    gen_cfg.pop("thinkingConfig", None)
                    payload_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")
                    continue
                if attempt < len(backoffs) and exc.code in (429, 500, 502, 503, 504):
                    time.sleep(backoffs[attempt])
                    continue
                return None
            except (urllib.error.URLError, TimeoutError, Exception) as exc:
                print(f"[GeminiAI] Lỗi gọi API ({self.model}, lần {attempt + 1}): {exc}")
                if attempt == 0:
                    time.sleep(0.8)
                    continue
                return None

        if not raw:
            return None

        try:
            text = raw["candidates"][0]["content"]["parts"][0]["text"].strip()
        except Exception:
            return None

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

    _STANDARD_VN_AGRI_CATEGORIES = """HỆ THỐNG PHÂN LOẠI NHÓM THỰC VẬT CHUẨN NÔNG HỌC (BẮT BUỘC PHÂN LOẠI ĐÚNG NHÓM THỰC VẬT HỌC):
1. ƯU TIÊN TUYỆT ĐỐI chọn ĐÚNG tên 1 trong các danh mục hiện có trong CSDL của trang trại nếu loài cây thuộc nhóm đó (TUYỆT ĐỐI KHÔNG tự chế tên cũ như "Rau ăn lá", "Rau ăn quả", "Cây ăn trái", "Hoa & Cây cảnh" gây trùng lặp):
   - "Cây thân thảo ăn lá": Rau thân thảo trồng lấy lá, ngọn, bẹ, búp (cải bó xôi, cải thìa, cải ngọt, cải bẹ xanh, bắp cải, xà lách, rau muống, rau dền, rau mồng tơi, rau ngót, cần tây, tần ô/cải cúc...).
   - "Họ Cà (Solanaceae)": Các loài cây trồng thuộc họ Cà (cà chua, cà chua bi, ớt hiểm, ớt chuông, ớt sừng, cà tím, cà pháo, khoai tây, tầm bóp...).
   - "Họ Bầu bí (Cucurbitaceae)": Các loài thân leo giàn hoặc bò đất họ Bầu bí (bí đao, bí đỏ, khổ qua/mướp đắng, dưa lưới, dưa leo/dưa chuột, dưa hấu, bầu, mướp hương, gấc, su su...).
   - "Cây thân gỗ ăn quả": Cây ăn quả thân gỗ lâu năm (sầu riêng, xoài, ổi, bơ, cam, bưởi, chanh, quýt, mít, nhãn, vải, chôm chôm, vú sữa, mận/roi, mãng cầu/na, táo, lựu, khế, sung Mỹ...).
   - "Cây hoa thân thảo & bụi": Các loài hoa thân thảo, hoa bụi, hoa chậu/cắt cành (hoa hồng, hoa cúc, hoa hướng dương, vạn thọ, đồng tiền, dạ yến thảo, hoa ly, hoa lan, cẩm tú cầu...).
2. CHỈ ĐỀ XUẤT 1 nhóm thực vật mới (đặt tên theo chuẩn thực vật học, ngắn gọn) KHI VÀ CHỈ KHI loài cây thực sự KHÔNG thuộc bất kỳ nhóm nào ở trên:
   - "Cây lấy củ & rễ" (cà rốt, củ cải trắng, củ dền, khoai lang, khoai môn, củ đậu/sắn nước, gừng, nghệ...).
   - "Họ Đậu (Fabaceae)" (đậu cô ve, đậu đũa, đậu Hà Lan, đậu bắp tách riêng hoặc đậu tương/đậu nành, đậu xanh, đậu phộng/lạc...).
   - "Cây gia vị & thảo mộc" (hành lá, hẹ, tỏi, ngò rí, ngò gai, húng quế, bạc hà, tía tô, kinh giới, diếp cá, sả, hương thảo...).
   - "Cây ăn quả thân thảo & leo" (dâu tây, dứa/thơm, chuối, đu đủ, thanh long, chanh dây, nho...).
   - "Cây lương thực" (lúa, ngô/bắp, sắn/khoai mì...).
   - "Cây công nghiệp" (cà phê, hồ tiêu, chè/trà, ca cao, điều, cao su...).
   - "Cây dược liệu" (đinh lăng, atiso, sâm Ngọc Linh, trà hoa vàng, xạ đen...)."""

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

    def extract_variety_specs_from_source(
        self,
        vietnamese_name: str,
        scientific_name: str,
        english_name: str,
        vn_reference_text: str,
        existing_categories: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Trích xuất chính xác 1-1 các ô thông số bảng GiongCay từ tài liệu thực tế vừa cào trên camnangcaytrong.com.
        - KHÔNG viết lại cẩm nang / sâu bệnh (đã bóc nguyên văn 1-1 bằng HTML parser).
        - KHÔNG tự bịa số liệu: thông số nào tài liệu không nêu thì trả chuỗi rỗng "" (hoặc null cho số ngày).
        """
        vn_ref = (vn_reference_text or "").strip()[:16000]
        if not vn_ref:
            return {
                "dungAi": False,
                "loi": "Không có văn bản tài liệu gốc từ camnangcaytrong.com để trích xuất thông số.",
            }

        db_cat_lines = []
        for c in (existing_categories or []):
            cname = str(c.get("tenDanhMuc") or "").strip()
            cdesc = str(c.get("moTa") or "").strip()
            if cname:
                db_cat_lines.append(f'  - "{cname}"' + (f" ({cdesc[:110]})" if cdesc else ""))
        db_cat_block = (
            "\nDANH MỤC NHÓM THỰC VẬT ĐANG CÓ TRONG CSDL (PHẢI CHỌN ĐÚNG NGUYÊN VĂN TÊN TRONG DANH SÁCH NÀY NẾU LOÀI CÂY THUỘC NHÓM ĐÓ):\n"
            + "\n".join(db_cat_lines)
            + "\n"
            if db_cat_lines
            else ""
        )

        prompt = f"""Bạn là hệ thống trích xuất dữ liệu cấu trúc chính xác 1-1 từ tài liệu thực tế camnangcaytrong.com.

LOÀI / GIỐNG ĐANG TRA:
- Tên nhập vào: {vietnamese_name}

TÀI LIỆU GỐC VỪA CÀO TỪ CAMNANGCAYTRONG.COM:
{vn_ref}
{db_cat_block}
{self._STANDARD_VN_AGRI_CATEGORIES}

QUY TẮC TRÍCH XUẤT 1-1 TUYỆT ĐỐI (CẤM BỊA ĐẶT):
1. CHỈ LẤY THÔNG SỐ CÓ THẬT TRONG TÀI LIỆU GỐC Ở TRÊN — giữ nguyên con số chính xác (°C, tháng/vụ, số ngày/tháng quy đổi ra ngày nguyên, nguồn gốc, loại đất, ánh sáng, nước tưới, đặc điểm đúng giống "{vietnamese_name}" nếu tài liệu có mục riêng cho giống đó).
2. TRƯỜNG NÀO TÀI LIỆU KHÔNG NÊU RÕ: trả chuỗi rỗng "" (hoặc null cho "thoiGianSinhTruong") để kỹ sư tự điền — TUYỆT ĐỐI KHÔNG tự đoán hay bịa số liệu trái với trang gốc.
3. Không dùng markdown (** hay #). Mỗi trường ngắn gọn, đúng 1 ý:
   - "nhietDoPhuHop": chỉ khoảng °C có trong tài liệu (VD: "20°C - 33°C").
   - "thoiGianSinhTruong": số nguyên ngày thu hoạch lứa đầu quy đổi đúng từ tài liệu (VD: "1 năm" -> 365, "8-12 tháng" -> 240, "60 ngày" -> 60; nếu tài liệu không ghi rõ thì trả null).
   - "dacDiem": 1-2 câu tóm lược đúng đặc điểm thực tế nêu trong tài liệu cho giống "{vietnamese_name}".

Trả về DUY NHẤT 1 JSON object đúng cấu trúc:
{{
  "tenDanhMucChuan": "ĐÚNG nguyên văn 1 tên nhóm thực vật trong CSDL nếu thuộc nhóm đó, hoặc 1 nhóm thực vật chuẩn mới nếu chưa có",
  "moTaDanhMucChuan": "1 câu ngắn mô tả nhóm thực vật này",
  "thongSo": {{
    "xuatXu": "Nguồn gốc / vùng trồng trích đúng từ tài liệu (hoặc '')",
    "nhietDoPhuHop": "Khoảng nhiệt độ °C nêu trong tài liệu (hoặc '')",
    "muaVuTrong": "Thời vụ / mùa trồng nêu trong tài liệu (hoặc '')",
    "anhSang": "Nhu cầu ánh sáng nêu trong tài liệu (hoặc '')",
    "nhuCauNuoc": "Nhu cầu nước / chịu hạn / chịu úng nêu trong tài liệu (hoặc '')",
    "loaiDatPhuHop": "Loại đất phù hợp nêu trong tài liệu (hoặc '')",
    "thoiGianSinhTruong": 365,
    "dacDiem": "Đặc điểm nổi bật trích đúng từ tài liệu (hoặc '')"
  }}
}}"""

        ai_res = self._call_gemini_json(
            parts=[{"text": prompt}],
            temperature=0.0,
            timeout=30,
            disable_thinking=True,
        )
        if ai_res and isinstance(ai_res.get("thongSo"), dict):
            ai_res["tenDanhMucChuan"] = str(ai_res.get("tenDanhMucChuan") or "").strip()[:100]
            ai_res["moTaDanhMucChuan"] = str(ai_res.get("moTaDanhMucChuan") or "").strip()[:255]
            return {**ai_res, "dungAi": True, "moHinhAi": self.model}

        return {
            "dungAi": False,
            "loi": "Không thể kết nối Gemini AI để trích xuất thông số từ tài liệu nguồn. Vui lòng kiểm tra GEMINI_API_KEY hoặc thử lại.",
        }


ai_client = GeminiAIClient()
