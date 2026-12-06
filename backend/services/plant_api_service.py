import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

from backend.db_mysql import db_cursor
from backend.services.ai_client import ai_client

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)

# ================= CÁCH 2: THƯ VIỆN ~45 LOÀI CÂY TRỒNG PHỔ BIẾN VIỆT NAM =================
# Giúp nhân viên chỉ cần gõ tên tiếng Việt là điền sẵn Tên tiếng Anh + Tên khoa học chuẩn (0 lượt AI)
VN_PLANT_PRESETS: List[Dict[str, Any]] = [
    # Rau ăn lá
    {"viName": "Cải ngọt", "enName": "Choy Sum", "scientificName": "Brassica rapa", "group": "Rau ăn lá", "aliases": ["cai ngot", "cải ngọt"]},
    {"viName": "Cải thìa (Cải chip)", "enName": "Bok Choy", "scientificName": "Brassica rapa subsp. chinensis", "group": "Rau ăn lá", "aliases": ["cai thia", "cải thìa", "cai chip", "bok choy"]},
    {"viName": "Cải thảo", "enName": "Napa Cabbage", "scientificName": "Brassica rapa subsp. pekinensis", "group": "Rau ăn lá", "aliases": ["cai thao", "cải thảo"]},
    {"viName": "Cải xoăn Kale", "enName": "Kale", "scientificName": "Brassica oleracea var. sabellica", "group": "Rau ăn lá", "aliases": ["cai xoan", "kale", "cải xoăn"]},
    {"viName": "Cải bó xôi (Rau chân vịt)", "enName": "Spinach", "scientificName": "Spinacia oleracea", "group": "Rau ăn lá", "aliases": ["cai bo xoi", "cải bó xôi", "chan vit", "spinach"]},
    {"viName": "Bắp cải", "enName": "Cabbage", "scientificName": "Brassica oleracea var. capitata", "group": "Rau ăn lá", "aliases": ["bap cai", "bắp cải"]},
    {"viName": "Xà lách mỡ / Xà lách", "enName": "Butterhead Lettuce", "scientificName": "Lactuca sativa", "group": "Rau ăn lá", "aliases": ["xa lach", "xà lách", "lettuce"]},
    {"viName": "Rau muống", "enName": "Water Spinach", "scientificName": "Ipomoea aquatica", "group": "Rau ăn lá", "aliases": ["rau muong", "rau muống"]},
    {"viName": "Mồng tơi", "enName": "Malabar Spinach", "scientificName": "Basella alba", "group": "Rau ăn lá", "aliases": ["mong toi", "mồng tơi"]},
    {"viName": "Rau dền", "enName": "Amaranth", "scientificName": "Amaranthus tricolor", "group": "Rau ăn lá", "aliases": ["rau den", "rau dền"]},
    {"viName": "Súp lơ xanh (Bông cải xanh)", "enName": "Broccoli", "scientificName": "Brassica oleracea var. italica", "group": "Rau ăn lá", "aliases": ["sup lo", "súp lơ", "bong cai", "bông cải"]},

    # Rau ăn quả & Dây leo
    {"viName": "Cà chua bi / Cà chua", "enName": "Cherry Tomato", "scientificName": "Solanum lycopersicum", "group": "Rau ăn quả", "aliases": ["ca chua", "cà chua", "tomato"]},
    {"viName": "Dưa lưới", "enName": "Cantaloupe Melon", "scientificName": "Cucumis melo", "group": "Dây leo", "aliases": ["dua luoi", "dưa lưới", "melon"]},
    {"viName": "Dưa leo (Dưa chuột)", "enName": "Cucumber", "scientificName": "Cucumis sativus", "group": "Dây leo", "aliases": ["dua leo", "dưa leo", "dua chuot", "dưa chuột"]},
    {"viName": "Dưa hấu", "enName": "Watermelon", "scientificName": "Citrullus lanatus", "group": "Dây leo", "aliases": ["dua hau", "dưa hấu"]},
    {"viName": "Dâu tây", "enName": "Strawberry", "scientificName": "Fragaria × ananassa", "group": "Cây ăn quả", "aliases": ["dau tay", "dâu tây", "strawberry"]},
    {"viName": "Ớt chuông", "enName": "Bell Pepper", "scientificName": "Capsicum annuum", "group": "Rau ăn quả", "aliases": ["ot chuong", "ớt chuông", "bell pepper"]},
    {"viName": "Ớt chỉ thiên / Ớt cay", "enName": "Chili Pepper", "scientificName": "Capsicum frutescens", "group": "Rau ăn quả", "aliases": ["ot chi thien", "ớt chỉ thiên", "ot cay", "ớt cay", "chili"]},
    {"viName": "Đậu bắp", "enName": "Okra", "scientificName": "Abelmoschus esculentus", "group": "Rau ăn quả", "aliases": ["dau bap", "đậu bắp"]},
    {"viName": "Cà tím", "enName": "Eggplant", "scientificName": "Solanum melongena", "group": "Rau ăn quả", "aliases": ["ca tim", "cà tím"]},
    {"viName": "Bí đỏ (Bí ngô)", "enName": "Pumpkin", "scientificName": "Cucurbita moschata", "group": "Dây leo", "aliases": ["bi do", "bí đỏ", "bi ngo", "bí ngô"]},
    {"viName": "Bí đao (Bí xanh)", "enName": "Winter Melon", "scientificName": "Benincasa hispida", "group": "Dây leo", "aliases": ["bi dao", "bí đao", "bi xanh", "bí xanh"]},
    {"viName": "Khổ qua (Mướp đắng)", "enName": "Bitter Melon", "scientificName": "Momordica charantia", "group": "Dây leo", "aliases": ["kho qua", "khổ qua", "muop dang", "mướp đắng"]},
    {"viName": "Mướp hương", "enName": "Loofah", "scientificName": "Luffa cylindrica", "group": "Dây leo", "aliases": ["muop huong", "mướp hương", "mướp"]},
    {"viName": "Đậu cô ve", "enName": "Green Bean", "scientificName": "Phaseolus vulgaris", "group": "Dây leo", "aliases": ["dau co ve", "đậu cô ve", "đậu que"]},
    {"viName": "Cà rốt", "enName": "Carrot", "scientificName": "Daucus carota", "group": "Củ quả", "aliases": ["ca rot", "cà rốt"]},
    {"viName": "Củ cải trắng", "enName": "Daikon Radish", "scientificName": "Raphanus sativus", "group": "Củ quả", "aliases": ["cu cai", "củ cải"]},

    # Hoa cảnh
    {"viName": "Hoa hướng dương", "enName": "Sunflower", "scientificName": "Helianthus annuus", "group": "Hoa cảnh", "aliases": ["huong duong", "hướng dương", "sunflower"]},
    {"viName": "Hoa dạ yến thảo", "enName": "Petunia", "scientificName": "Petunia × atkinsiana", "group": "Hoa cảnh", "aliases": ["da yen thao", "dạ yến thảo", "petunia"]},
    {"viName": "Hoa cúc mâm xôi / Hoa cúc", "enName": "Chrysanthemum", "scientificName": "Chrysanthemum × morifolium", "group": "Hoa cảnh", "aliases": ["cuc mam xoi", "cúc mâm xôi", "hoa cuc", "hoa cúc"]},
    {"viName": "Hoa hồng leo / Hoa hồng", "enName": "Climbing Rose", "scientificName": "Rosa chinensis", "group": "Hoa cảnh", "aliases": ["hoa hong", "hoa hồng", "hong leo", "hồng leo"]},
    {"viName": "Hoa vạn thọ", "enName": "Marigold", "scientificName": "Tagetes erecta", "group": "Hoa cảnh", "aliases": ["van tho", "vạn thọ", "marigold"]},
    {"viName": "Hoa cẩm tú cầu", "enName": "Hydrangea", "scientificName": "Hydrangea macrophylla", "group": "Hoa cảnh", "aliases": ["cam tu cau", "cẩm tú cầu", "hydrangea"]},
    {"viName": "Hoa oải hương (Lavender)", "enName": "Lavender", "scientificName": "Lavandula angustifolia", "group": "Hoa cảnh", "aliases": ["oai huong", "oải hương", "lavender"]},
    {"viName": "Lan hồ điệp", "enName": "Moth Orchid", "scientificName": "Phalaenopsis amabilis", "group": "Hoa cảnh", "aliases": ["lan ho diep", "lan hồ điệp", "orchid"]},

    # Cây ăn trái
    {"viName": "Sầu riêng", "enName": "Durian", "scientificName": "Durio zibethinus", "group": "Cây ăn trái", "aliases": ["sau rieng", "sầu riêng", "durian"]},
    {"viName": "Bưởi da xanh / Bưởi", "enName": "Pomelo", "scientificName": "Citrus maxima", "group": "Cây ăn trái", "aliases": ["buoi", "bưởi", "pomelo"]},
    {"viName": "Bơ sáp / Bơ", "enName": "Avocado", "scientificName": "Persea americana", "group": "Cây ăn trái", "aliases": ["bo sap", "bơ sáp", "cây bơ", "avocado"]},
    {"viName": "Mít ruột đỏ / Mít", "enName": "Jackfruit", "scientificName": "Artocarpus heterophyllus", "group": "Cây ăn trái", "aliases": ["mit", "mít", "jackfruit"]},
    {"viName": "Xoài", "enName": "Mango", "scientificName": "Mangifera indica", "group": "Cây ăn trái", "aliases": ["xoai", "xoài", "mango"]},
    {"viName": "Ổi lê / Ổi", "enName": "Guava", "scientificName": "Psidium guajava", "group": "Cây ăn trái", "aliases": ["oi le", "ổi lê", "cây ổi", "ổi", "guava"]},
    {"viName": "Chanh dây", "enName": "Passion Fruit", "scientificName": "Passiflora edulis", "group": "Cây ăn trái", "aliases": ["chanh day", "chanh dây", "chanh leo"]},
    {"viName": "Đu đủ", "enName": "Papaya", "scientificName": "Carica papaya", "group": "Cây ăn trái", "aliases": ["du du", "đu đủ", "papaya"]},
    {"viName": "Thanh long", "enName": "Dragon Fruit", "scientificName": "Selenicereus undatus", "group": "Cây ăn trái", "aliases": ["thanh long", "dragon fruit"]},

    # Gia vị & Thảo mộc
    {"viName": "Húng quế", "enName": "Sweet Basil", "scientificName": "Ocimum basilicum", "group": "Gia vị & Thảo mộc", "aliases": ["hung que", "húng quế", "basil"]},
    {"viName": "Ngò rí (Rau mùi)", "enName": "Coriander", "scientificName": "Coriandrum sativum", "group": "Gia vị & Thảo mộc", "aliases": ["ngo ri", "ngò rí", "rau mui", "rau mùi", "cilantro"]},
    {"viName": "Bạc hà", "enName": "Peppermint", "scientificName": "Mentha × piperita", "group": "Gia vị & Thảo mộc", "aliases": ["bac ha", "bạc hà", "mint"]},
    {"viName": "Hương thảo (Rosemary)", "enName": "Rosemary", "scientificName": "Salvia rosmarinus", "group": "Gia vị & Thảo mộc", "aliases": ["huong thao", "hương thảo", "rosemary"]},
    {"viName": "Hành lá", "enName": "Green Onion", "scientificName": "Allium fistulosum", "group": "Gia vị & Thảo mộc", "aliases": ["hanh la", "hành lá", "scallion"]},
    {"viName": "Sả chanh", "enName": "Lemongrass", "scientificName": "Cymbopogon citratus", "group": "Gia vị & Thảo mộc", "aliases": ["sa chanh", "sả chanh", "cây sả", "lemongrass"]},
]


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


def _split_step_chunks_local(text: str, max_len: int = 200) -> List[str]:
    clean = (text or "").strip()
    if not clean:
        return ["Đang cập nhật quy trình chi tiết."]
    chunks: List[str] = []
    for raw_line in clean.split("\n"):
        ln = raw_line.strip()
        if not ln:
            continue
        while len(ln) > max_len:
            cut = ln.rfind(" ", 0, max_len)
            if cut < max_len // 2:
                cut = max_len
            chunks.append(ln[:cut].strip())
            ln = ln[cut:].strip()
        if ln:
            chunks.append(ln)
    return chunks or [clean[:max_len]]


class PlantApiService:
    """
    Dịch vụ Luồng 2:
    - Cách 2: Thư viện gợi ý nhanh ~50 loài cây trồng phổ biến Việt Nam.
    - Nguồn Plant API ưu tiên: Perenual API v2 -> Trefle API (nếu có token) -> GBIF Open Botanical API (bổ trợ miễn phí).
    - Cách 3: Thẻ xác nhận 1-click khi trả về nhiều loài gần nhau (tránh sai kỹ thuật trồng).
    - Bản địa hóa nông học bằng Gemini AI & Dual-Output Sync (GiongCay + CamNang/ChiTietCamNang).
    """

    def _keys(self) -> Tuple[str, str]:
        load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)
        return (
            os.getenv("PERENUAL_API_KEY", "").strip(),
            os.getenv("TREFLE_API_TOKEN", "").strip(),
        )

    def ensure_schema(self) -> None:
        with db_cursor(commit=True) as cur:
            cols = [
                ("tenTiengAnh", "VARCHAR(200) NULL"),
                ("tenKhoaHoc", "VARCHAR(200) NULL"),
                ("plantApiSource", "VARCHAR(30) NULL"),
                ("plantApiId", "VARCHAR(64) NULL"),
                ("plantSyncStatus", "VARCHAR(30) NOT NULL DEFAULT 'ChuaDongBo'"),
                ("chuKySong", "VARCHAR(120) NULL"),
                ("anhSang", "VARCHAR(255) NULL"),
                ("nhuCauNuoc", "VARCHAR(255) NULL"),
                ("doPhDat", "VARCHAR(100) NULL"),
                ("luuYDocTinh", "TEXT NULL"),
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

    def get_presets(self, q: Optional[str] = None) -> List[Dict[str, Any]]:
        if not q or not q.strip():
            return VN_PLANT_PRESETS
        low = q.strip().lower()
        out = []
        for p in VN_PLANT_PRESETS:
            hay = f"{p['viName']} {p['enName']} {p['scientificName']} {p['group']} {' '.join(p['aliases'])}".lower()
            if low in hay:
                out.append(p)
        return out

    def match_presets_from_vn_name(self, vn_name: str) -> List[Dict[str, Any]]:
        low = (vn_name or "").strip().lower()
        if not low:
            return []
        matches = []
        for p in VN_PLANT_PRESETS:
            for alias in p["aliases"]:
                if alias in low:
                    matches.append((len(alias), p))
                    break
        matches.sort(key=lambda x: -x[0])
        # Loại trùng preset
        seen = set()
        result = []
        for _, p in matches:
            if p["scientificName"] not in seen:
                seen.add(p["scientificName"])
                result.append(p)
        return result

    # ================= TRA CỨU PERENUAL / TREFLE / GBIF =================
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

    def _search_trefle(self, query: str, token: str) -> List[Dict[str, Any]]:
        if not token or not query:
            return []
        q_enc = urllib.parse.quote(query.strip())
        data = _http_get_json(f"https://trefle.io/api/v1/plants/search?token={urllib.parse.quote(token)}&q={q_enc}")
        if not data or not isinstance(data.get("data"), list):
            return []
        out = []
        for it in data["data"][:5]:
            if not it.get("id"):
                continue
            out.append({
                "apiId": str(it["id"]),
                "source": "trefle",
                "commonName": it.get("common_name") or it.get("scientific_name") or query,
                "scientificName": it.get("scientific_name") or "",
                "family": it.get("family") or "",
                "thumbnail": it.get("image_url") or "",
                "isFreeDetail": True,
            })
        return out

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
        """Tìm ứng viên loài cho Cách 3 (ưu tiên Perenual -> Trefle -> GBIF)."""
        perenual_key, trefle_token = self._keys()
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

        # 2. Bổ sung Trefle nếu có token
        if trefle_token and len(candidates) < 5:
            for c in self._search_trefle(scientific_hint or query, trefle_token):
                add_cand(c)

        # 3. Bổ sung GBIF nếu chưa có ứng viên free hoặc khớp tên khoa học chính xác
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

    # ================= ĐỒNG BỘ DUAL-OUTPUT CHO 1 GIỐNG CÂY =================
    def sync_variety(
        self,
        variety_id: int,
        query: Optional[str] = None,
        selected_api_id: Optional[str] = None,
        selected_source: Optional[str] = None,
        selected_scientific_name: Optional[str] = None,
        selected_english_name: Optional[str] = None,
        force: bool = False,
    ) -> Dict[str, Any]:
        self.ensure_schema()
        perenual_key, trefle_token = self._keys()

        with db_cursor() as cur:
            cur.execute("SELECT * FROM GiongCay WHERE maGiongCay = %s", (variety_id,))
            var_row = cur.fetchone()
        if not var_row:
            raise ValueError(f"Không tìm thấy cây giống #{variety_id}")

        vn_name = var_row["tenGiongCay"]
        cur_en = (selected_english_name or var_row.get("tenTiengAnh") or "").strip()
        cur_sci = (selected_scientific_name or var_row.get("tenKhoaHoc") or "").strip()
        existing_api_id = (var_row.get("plantApiId") or "").strip()
        existing_source = (var_row.get("plantApiSource") or "").strip()

        # 1. Cache hit: đã lưu plantApiId và không ép chạy lại -> tiết kiệm quota 100%
        if existing_api_id and not force and not selected_api_id:
            return {
                "success": True,
                "status": "cached",
                "varietyId": variety_id,
                "plantApiSource": existing_source,
                "plantApiId": existing_api_id,
                "scientificName": cur_sci,
                "message": f"Giống '{vn_name}' đã được đồng bộ trước đó (#{existing_api_id} • {existing_source}). Không cần gọi lại Plant API!",
            }

        # 2. Nếu chưa có tên tiếng Anh / khoa học -> đối chiếu Cách 2 (Thư viện preset VN)
        preset_matches: List[Dict[str, Any]] = []
        if not cur_sci and not cur_en and not query:
            preset_matches = self.match_presets_from_vn_name(vn_name)
            if len(preset_matches) == 1:
                cur_en = preset_matches[0]["enName"]
                cur_sci = preset_matches[0]["scientificName"]
            elif len(preset_matches) > 1:
                # Nhiều preset khớp tên tiếng Việt -> đánh dấu Cần nhập tay & trả thẻ chọn 1-click (Cách 3)
                with db_cursor(commit=True) as cur:
                    cur.execute("UPDATE GiongCay SET plantSyncStatus = 'CanNhapTay' WHERE maGiongCay = %s", (variety_id,))
                return {
                    "success": False,
                    "status": "ambiguous",
                    "varietyId": variety_id,
                    "message": f"Tên '{vn_name}' khớp nhiều loài gần nhau. Vui lòng chọn đúng 1 loài bên dưới để tạo thông số chính xác!",
                    "candidates": [
                        {
                            "apiId": "",
                            "source": "preset",
                            "commonName": f"{p['viName']} ({p['enName']})",
                            "scientificName": p["scientificName"],
                            "englishName": p["enName"],
                            "family": p["group"],
                            "thumbnail": "",
                        }
                        for p in preset_matches[:5]
                    ],
                }

        search_q = (query or cur_en or cur_sci or "").strip()
        matched_detail: Optional[Dict[str, Any]] = None

        # 3. Nếu nhân viên đã chọn đích danh 1 ứng viên từ Thẻ xác nhận (Cách 3)
        if selected_api_id and selected_source:
            if selected_source == "perenual" and perenual_key:
                matched_detail = self._fetch_perenual_detail(selected_api_id, perenual_key)
                if not matched_detail:
                    # Fallback thông tin cơ bản nếu ID > 3000 paywall
                    matched_detail = {
                        "apiId": selected_api_id,
                        "source": "perenual",
                        "commonName": cur_en or vn_name,
                        "scientificName": cur_sci or search_q,
                        "family": "",
                    }
            elif selected_source == "gbif":
                matched_detail = {
                    "apiId": selected_api_id,
                    "source": "gbif",
                    "commonName": cur_en or vn_name,
                    "scientificName": cur_sci or search_q,
                    "family": "",
                }
            else:
                matched_detail = {
                    "apiId": selected_api_id,
                    "source": selected_source,
                    "commonName": cur_en or vn_name,
                    "scientificName": cur_sci or search_q,
                    "family": "",
                }
        else:
            # 4. Tìm kiếm ứng viên qua Perenual -> Trefle -> GBIF
            if not search_q:
                with db_cursor(commit=True) as cur:
                    cur.execute("UPDATE GiongCay SET plantSyncStatus = 'CanNhapTay' WHERE maGiongCay = %s", (variety_id,))
                return {
                    "success": False,
                    "status": "needs_manual",
                    "varietyId": variety_id,
                    "message": f"Chưa có tên tiếng Anh hoặc tên khoa học cho '{vn_name}'. Hãy chọn nhanh loài trong danh sách gợi ý hoặc nhập tên tiếng Anh (VD: Cherry Tomato)!",
                    "candidates": [],
                }

            hint_for_search = (selected_scientific_name or "").strip() if query else cur_sci
            candidates = self.search_candidates(search_q, scientific_hint=hint_for_search)
            chosen = self._pick_exact_single_match(candidates, expected_sci=hint_for_search, expected_en=query or cur_en or search_q)

            if not chosen:
                with db_cursor(commit=True) as cur:
                    cur.execute("UPDATE GiongCay SET plantSyncStatus = 'CanNhapTay' WHERE maGiongCay = %s", (variety_id,))
                if candidates:
                    return {
                        "success": False,
                        "status": "ambiguous",
                        "varietyId": variety_id,
                        "message": f"Plant API trả về {len(candidates)} loài gần nhau cho '{search_q}'. Hãy chọn đúng 1 loài bên dưới để tránh sai kỹ thuật trồng!",
                        "candidates": candidates,
                    }
                return {
                    "success": False,
                    "status": "needs_manual",
                    "varietyId": variety_id,
                    "message": f"Không tìm thấy loài '{search_q}' trên Plant API. Đã đánh dấu 'Cần nhập tay' để bạn bổ sung hoặc chọn lại tên loài chuẩn.",
                    "candidates": [],
                }

            if chosen["source"] == "perenual" and perenual_key:
                matched_detail = self._fetch_perenual_detail(chosen["apiId"], perenual_key) or chosen
            else:
                matched_detail = chosen

        # 5. Bản địa hóa nông học bằng Gemini AI (2 đầu ra: specs + guide 4 phần)
        final_sci = matched_detail.get("scientificName") or cur_sci or search_q
        final_en = cur_en or matched_detail.get("commonName") or search_q
        final_source = matched_detail.get("source") or "perenual"
        final_api_id = str(matched_detail.get("apiId") or "")

        localized = ai_client.localize_plant_guide(
            vietnamese_name=vn_name,
            scientific_name=final_sci,
            english_name=final_en,
            raw_attributes=matched_detail,
            api_source=final_source,
        )
        specs = localized.get("specs") or {}
        guide = localized.get("guide") or {}

        # 6. Dual-Output Sync vào MySQL (GiongCay + CamNang + ChiTietCamNang)
        growing_days = specs.get("thoiGianSinhTruong")
        try:
            growing_days_int = int(growing_days) if growing_days else (var_row.get("thoiGianSinhTruong") or 45)
            if growing_days_int <= 0:
                growing_days_int = 45
        except Exception:
            growing_days_int = var_row.get("thoiGianSinhTruong") or 45

        with db_cursor(commit=True) as cur:
            # Đầu ra 1: Cập nhật bảng GiongCay (Thông số sinh trưởng + cache plantApiId)
            cur.execute(
                """
                UPDATE GiongCay
                SET tenTiengAnh = %s,
                    tenKhoaHoc = %s,
                    plantApiSource = %s,
                    plantApiId = %s,
                    plantSyncStatus = 'DaDongBo',
                    chuKySong = %s,
                    anhSang = %s,
                    nhuCauNuoc = %s,
                    doPhDat = %s,
                    loaiDatPhuHop = %s,
                    nhietDoPhuHop = %s,
                    muaVuTrong = %s,
                    thoiGianSinhTruong = %s,
                    dacDiem = %s,
                    luuYDocTinh = %s
                WHERE maGiongCay = %s
                """,
                (
                    final_en[:200],
                    final_sci[:200],
                    final_source[:30],
                    final_api_id[:64],
                    str(specs.get("chuKySong") or "")[:120],
                    str(specs.get("anhSang") or "")[:255],
                    str(specs.get("nhuCauNuoc") or "")[:255],
                    str(specs.get("doPhDat") or "")[:100],
                    str(specs.get("loaiDatPhuHop") or var_row.get("loaiDatPhuHop") or "")[:255],
                    str(specs.get("nhietDoPhuHop") or var_row.get("nhietDoPhuHop") or "")[:100],
                    str(specs.get("muaVuTrong") or var_row.get("muaVuTrong") or "")[:255],
                    growing_days_int,
                    str(specs.get("dacDiem") or var_row.get("dacDiem") or ""),
                    str(specs.get("luuYDocTinh") or ""),
                    variety_id,
                ),
            )

            # Đầu ra 2: Tạo mới hoặc cập nhật CamNang + 4 phần ChiTietCamNang
            guide_title = str(guide.get("title") or f"Cẩm nang trồng và chăm sóc {vn_name}")[:255]
            guide_summary = str(guide.get("summary") or "")[:500]
            guide_pest = str(guide.get("pestManagement") or "")
            author_label = f"Nông học AI ({final_source.upper()} + Gemini)"

            cur.execute("SELECT maCamNang FROM CamNang WHERE maGiongCay = %s LIMIT 1", (variety_id,))
            cn_row = cur.fetchone()
            if cn_row:
                ma_cam_nang = int(cn_row["maCamNang"])
                cur.execute(
                    """
                    UPDATE CamNang
                    SET tieuDe = %s, moTaNgan = %s, noiDung = %s, tacGia = %s, ngayDang = NOW(), trangThai = 'HienThi'
                    WHERE maCamNang = %s
                    """,
                    (guide_title, guide_summary, guide_pest, author_label[:150], ma_cam_nang),
                )
            else:
                cur.execute(
                    """
                    INSERT INTO CamNang (maGiongCay, tieuDe, moTaNgan, noiDung, tacGia, ngayDang, trangThai)
                    VALUES (%s, %s, %s, %s, %s, NOW(), 'HienThi')
                    """,
                    (variety_id, guide_title, guide_summary, guide_pest, author_label[:150]),
                )
                ma_cam_nang = cur.lastrowid

            # Lưu chuẩn 4 phần vào ChiTietCamNang (an toàn <= 200 ký tự/bước)
            cur.execute("DELETE FROM ChiTietCamNang WHERE maCamNang = %s", (ma_cam_nang,))
            raw_steps = guide.get("steps") if isinstance(guide.get("steps"), list) else []
            step_order = 1
            for st_item in raw_steps:
                st_title = str(st_item.get("title") or f"Bước {step_order}")[:200]
                st_content = str(st_item.get("content") or "").strip()
                if not st_content:
                    continue
                for chunk in _split_step_chunks_local(st_content, max_len=200):
                    cur.execute(
                        """
                        INSERT INTO ChiTietCamNang (maCamNang, thuTuBuoc, tenBuoc, noiDungBuoc)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (ma_cam_nang, step_order, st_title, chunk),
                    )
                    step_order += 1

            # Ghi nhật ký vào AutomationLog
            cur.execute(
                """
                INSERT INTO AutomationLog
                    (luong, kichHoat, cheDoXuatBan, trangThai, soLuongQuet, soLuongTaoMoi, soLuongTrung, soLuongLocBo, chiTiet)
                VALUES ('PLANT_GUIDE', 'manual', 'DualOutput', 'ThanhCong', 1, 1, 0, 0, %s)
                """,
                (f"Đồng bộ giống #{variety_id} ({vn_name}) -> {final_sci} [{final_source} #{final_api_id}]",),
            )

        return {
            "success": True,
            "status": "synced",
            "varietyId": variety_id,
            "guideId": ma_cam_nang,
            "source": final_source,
            "apiId": final_api_id,
            "plantApiSource": final_source,
            "plantApiId": final_api_id,
            "scientificName": final_sci,
            "englishName": final_en,
            "usedAI": bool(localized.get("usedAI")),
            "specs": specs,
            "guideTitle": guide_title,
            "message": f"Đã đồng bộ thông số sinh trưởng & cẩm nang 4 phần cho '{vn_name}' ({final_sci} • {final_source.upper()})!",
        }

    def batch_sync_missing(self, max_items: int = 3) -> Dict[str, Any]:
        """Quét hàng loạt các giống cây chưa đồng bộ (ChuaDongBo) tối đa max_items giống/lượt."""
        self.ensure_schema()
        limit_n = max(1, min(10, int(max_items)))
        with db_cursor() as cur:
            cur.execute(
                """
                SELECT maGiongCay, tenGiongCay
                FROM GiongCay
                WHERE plantSyncStatus = 'ChuaDongBo' OR plantApiId IS NULL OR plantApiId = ''
                ORDER BY maGiongCay ASC
                LIMIT %s
                """,
                (limit_n,),
            )
            rows = cur.fetchall()

        synced_list = []
        manual_list = []
        for r in rows:
            res = self.sync_variety(int(r["maGiongCay"]))
            if res.get("status") in ("synced", "cached"):
                synced_list.append(res)
            else:
                manual_list.append(res)

        return {
            "success": True,
            "scanned": len(rows),
            "synced": len(synced_list),
            "needsManual": len(manual_list),
            "results": synced_list + manual_list,
            "message": f"Đã quét {len(rows)} giống cây: đồng bộ thành công {len(synced_list)} giống, cần chọn/nhập tay {len(manual_list)} giống.",
        }


plant_api_service = PlantApiService()
