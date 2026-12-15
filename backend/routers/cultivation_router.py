import os
import uuid
from typing import List, Optional
from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status

from backend.models import (
    PlantGuide,
    PlantVarietyCreate,
    PlantVarietyUpdate,
    PlantPreviewRequest,
    CultivationBatchCreate,
    CultivationBatchUpdate,
)
from backend.database import db
from backend.services.cultivation_ai_service import plant_api_service

router = APIRouter(
    prefix="/api/guides",
    tags=["D) Nhân Viên Canh Tác (Cultivation Staff)"]
)


@router.get("", response_model=List[PlantGuide], summary="Danh sách cẩm nang canh tác từ bảng CamNang & ChiTietCamNang")
def list_plant_guides(
    category: Optional[str] = Query(None, description="Lọc theo mã danh mục"),
    search: Optional[str] = Query(None, description="Tìm kiếm theo tên cây giống / tiêu đề"),
):
    return db.get_guides(category=category, search=search)


# ================= QUẢN LÝ & CẬP NHẬT CÂY GIỐNG (GiongCay) =================
@router.get("/varieties", summary="Danh sách cây giống từ bảng GiongCay (có lọc & tìm kiếm)")
def list_plant_varieties(
    category: Optional[str] = Query(None, description="Lọc theo mã danh mục (maDanhMuc)"),
    search: Optional[str] = Query(None, description="Tìm kiếm theo tên, xuất xứ, đặc điểm"),
):
    return db.get_varieties(category=category, search=search)


@router.post("/upload-image", summary="Tải ảnh đại diện cây giống lên thư mục uploads/varieties")
async def upload_variety_image(file: UploadFile = File(...)):
    allowed_mimes = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"}
    mime = (file.content_type or "image/jpeg").lower().split(";")[0].strip()
    if mime not in allowed_mimes:
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ file ảnh JPG, PNG, WEBP hoặc GIF!")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="File ảnh trống!")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Dung lượng ảnh tối đa 10MB!")

    ext_map = {
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }
    ext = ext_map.get(mime, ".jpg")
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    upload_dir = os.path.join(base_dir, "uploads", "varieties")
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"variety_{uuid.uuid4().hex[:12]}{ext}"
    file_path = os.path.join(upload_dir, filename)
    with open(file_path, "wb") as f:
        f.write(data)
    return {
        "success": True,
        "url": f"/uploads/varieties/{filename}",
        "filename": filename,
    }


@router.post("/varieties", status_code=status.HTTP_201_CREATED, summary="Thêm mới cây giống vào bảng GiongCay")
def create_plant_variety(payload: PlantVarietyCreate, staff_name: str = Query("Kỹ sư Trần Thị Bích")):
    try:
        variety = db.create_variety(payload, staff_name=staff_name)
        return {
            "success": True,
            "message": f"Đã thêm cây giống '{variety['tenGiongCay']}' vào cơ sở dữ liệu thành công!",
            "data": variety,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ================= LUỒNG 2: TỰ ĐỘNG TẠO THÔNG SỐ & CẨM NANG TỪ NGUỒN VN + GEMINI AI =================
@router.get("/plant-api/suggest", summary="Gợi ý mở rộng các loài/giống cây trồng VN khi gõ tên (không giới hạn 50 loài, kèm danh mục có sẵn)")
def suggest_vn_plant_species(
    q: str = Query(..., min_length=2, description="Từ khóa tên giống cây đang gõ"),
    limit: int = Query(6, ge=1, le=10),
):
    return {
        "query": q,
        "suggestions": plant_api_service.suggest_species(query=q, limit=limit),
    }


@router.get("/plant-api/search", summary="Tra cứu ứng viên loài trực tiếp trên Perenual / Trefle / GBIF")
def search_plant_api_species(
    q: str = Query(..., min_length=2, description="Tên tiếng Anh hoặc tên khoa học loài cây"),
    scientificHint: str = Query("", description="Gợi ý tên khoa học (nếu có)"),
):
    return {
        "query": q,
        "candidates": plant_api_service.search_candidates(q, scientific_hint=scientificHint),
    }


@router.post("/plant-api/preview", summary="AI điền sẵn thông số sinh trưởng & cẩm nang 4 phần để xem trước (CHƯA lưu DB)")
def preview_plant_variety_ai(payload: PlantPreviewRequest):
    return plant_api_service.preview_variety_data(
        vn_name=payload.name,
        english_name=payload.englishName,
        scientific_name=payload.scientificName,
        query=payload.query,
        selected_api_id=payload.selectedApiId,
        selected_source=payload.selectedSource,
    )


@router.post("/plant-api/identify-image", summary="Nhận diện ảnh cây con bằng Gemini Vision & tự điền toàn bộ dữ liệu chuẩn VN (CHƯA lưu DB)")
async def identify_seedling_image_ai(file: UploadFile = File(...)):
    allowed_mimes = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"}
    mime = (file.content_type or "image/jpeg").lower().split(";")[0].strip()
    if mime not in allowed_mimes:
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ file ảnh JPG, PNG, WEBP hoặc GIF.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="File ảnh rỗng, vui lòng chọn lại.")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Ảnh vượt quá dung lượng tối đa 10MB.")
    return plant_api_service.identify_and_preview_image(image_bytes=data, mime_type=mime)


@router.put("/varieties/{variety_id}", summary="Cập nhật thông tin cây giống trong bảng GiongCay")
def update_plant_variety(variety_id: int, payload: PlantVarietyUpdate, staff_name: str = Query("Kỹ sư Trần Thị Bích")):
    try:
        updated = db.update_variety(variety_id, payload, staff_name=staff_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy cây giống để cập nhật")
    return {
        "success": True,
        "message": f"Đã cập nhật cây giống '{updated['tenGiongCay']}' thành công!",
        "data": updated,
    }


@router.delete("/varieties/{variety_id}", summary="Xóa cây giống khỏi bảng GiongCay")
def delete_plant_variety(variety_id: int):
    try:
        ok = db.delete_variety(variety_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy cây giống để xóa")
    return {"success": True, "message": f"Đã xóa cây giống #{variety_id} thành công!"}


# ================= QUẢN LÝ & CẬP NHẬT CÂY TRỒNG (GiongTrong) =================
@router.get("/batches", summary="Danh sách cây trồng từ bảng GiongTrong")
def list_cultivation_batches(
    productId: Optional[int] = Query(None, description="Lọc theo mã giống cây (maGiongCay)"),
    batchStatus: Optional[str] = Query(None, description="Lọc theo trạng thái: DangGieo, DangChamSoc, DaThuHoach, DangBan, HetHang, HetHan, DaHuy"),
):
    return db.get_batches(product_id=productId, status_filter=batchStatus)


@router.post("/batches", status_code=status.HTTP_201_CREATED, summary="Tạo mới cây trồng vào bảng GiongTrong")
def create_cultivation_batch(payload: CultivationBatchCreate):
    try:
        batch = db.create_batch(payload)
        return {
            "success": True,
            "message": f"Đã tạo cây trồng #{batch['maLoHienThi']} ({batch['tenGiongCay']}) thành công!",
            "data": batch,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/batches/{batch_id}", summary="Cập nhật cây trồng trong bảng GiongTrong (số lượng thu hoạch là số lượng bán)")
def update_cultivation_batch(batch_id: int, payload: CultivationBatchUpdate):
    try:
        updated = db.update_batch(batch_id, payload)
        if not updated:
            raise HTTPException(status_code=404, detail="Không tìm thấy cây trồng với mã này")
        delta = updated.get("stockDelta", 0)
        extra = f" (số lượng bán thay đổi {delta:+d})" if delta != 0 else ""
        return {
            "success": True,
            "message": f"Đã cập nhật cây trồng #{updated['maLoHienThi']} thành công{extra}!",
            "data": updated,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/batches/{batch_id}", summary="Xóa cây trồng khỏi bảng GiongTrong")
def delete_cultivation_batch(batch_id: int):
    try:
        ok = db.delete_batch(batch_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy cây trồng để xóa")
    return {"success": True, "message": f"Đã xóa cây trồng #GT-{batch_id:02d} thành công!"}


# ================= CHI TIẾT CẨM NANG =================
@router.get("/{guide_id}", response_model=PlantGuide, summary="Xem chi tiết cẩm nang giống cây trồng")
def get_plant_guide_detail(guide_id: int):
    guide = db.get_guide_by_id(guide_id)
    if not guide:
        raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang giống cây trồng này")
    return guide
