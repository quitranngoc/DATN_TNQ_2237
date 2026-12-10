import os
import uuid
from typing import List, Optional
from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status

from backend.models import (
    PlantGuide,
    PlantGuideCreate,
    PlantVarietyCreate,
    PlantVarietyUpdate,
    PlantAutoSyncRequest,
    PlantPreviewRequest,
    GuideFullUpdate,
    CultivationBatchCreate,
    CultivationBatchUpdate,
)
from backend.database import db
from backend.services.plant_api_service import plant_api_service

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


@router.post("/varieties", status_code=status.HTTP_201_CREATED, summary="Thêm mới cây giống vào bảng GiongCay (hỗ trợ tự đồng bộ Plant API)")
def create_plant_variety(payload: PlantVarietyCreate, staff_name: str = Query("Kỹ sư Trần Thị Bích")):
    try:
        variety = db.create_variety(payload, staff_name=staff_name)
        sync_res = None
        if payload.autoSyncPlant:
            sync_res = plant_api_service.sync_variety(
                variety_id=variety["id"],
                selected_english_name=payload.englishName,
                selected_scientific_name=payload.scientificName,
            )
            variety = db.get_variety_by_id(variety["id"]) or variety
        return {
            "success": True,
            "message": f"Đã thêm cây giống '{variety['name']}' vào cơ sở dữ liệu thành công!",
            "data": variety,
            "syncResult": sync_res,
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


@router.get("/plant-api/presets", summary="Endpoint tương thích cũ (trả danh sách gợi ý nếu cần)")
def list_plant_presets(q: Optional[str] = Query(None, description="Từ khóa tìm kiếm tên Việt / Anh / Khoa học")):
    if q and len(q.strip()) >= 2:
        return plant_api_service.suggest_species(query=q, limit=8)
    return plant_api_service.get_presets(q=q)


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


@router.post("/varieties/batch-sync", summary="Quét hàng loạt các giống cây chưa đồng bộ Plant API")
def batch_sync_missing_varieties(maxItems: int = Query(3, ge=1, le=10)):
    return plant_api_service.batch_sync_missing(max_items=maxItems)


@router.post("/varieties/{variety_id}/auto-sync", summary="Đồng bộ thông số sinh trưởng & cẩm nang 4 phần cho 1 cây giống (Luồng 2)")
def auto_sync_plant_variety(variety_id: int, payload: Optional[PlantAutoSyncRequest] = None):
    try:
        req_obj = payload or PlantAutoSyncRequest()
        res = plant_api_service.sync_variety(
            variety_id=variety_id,
            query=req_obj.query,
            selected_api_id=req_obj.selectedApiId,
            selected_source=req_obj.selectedSource,
            selected_scientific_name=req_obj.selectedScientificName,
            selected_english_name=req_obj.selectedEnglishName,
            force=req_obj.force,
        )
        res["variety"] = db.get_variety_by_id(variety_id)
        return res
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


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
        "message": f"Đã cập nhật cây giống '{updated['name']}' thành công!",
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
            "message": f"Đã tạo cây trồng #{batch['batchCode']} ({batch['plantName']}) thành công!",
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
            "message": f"Đã cập nhật cây trồng #{updated['batchCode']} thành công{extra}!",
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


# ================= CHI TIẾT & CẬP NHẬT CẨM NANG =================
@router.get("/{guide_id}", response_model=PlantGuide, summary="Xem chi tiết cẩm nang giống cây trồng")
def get_plant_guide_detail(guide_id: int):
    guide = db.get_guide_by_id(guide_id)
    if not guide:
        raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang giống cây trồng này")
    return guide


@router.post("", response_model=PlantGuide, status_code=status.HTTP_201_CREATED, summary="Thêm mới cẩm nang vào MySQL")
def create_plant_guide(payload: PlantGuideCreate, staff_name: str = Query("Kỹ sư Trần Thị Bích")):
    return db.create_guide(payload, staff_name=staff_name)


@router.put("/{guide_id}/plant-info", summary="Cập nhật thông tin giống cây trồng")
def update_plant_variety_info(
    guide_id: int,
    plantName: Optional[str] = None,
    scientificName: Optional[str] = None,
    growingPeriod: Optional[str] = None,
    soilType: Optional[str] = None,
    climate: Optional[str] = None,
    staff_name: str = Query("Kỹ sư Trần Thị Bích")
):
    updated = db.update_guide_plant_info(
        guide_id=guide_id,
        plant_name=plantName,
        soil_type=soilType,
        climate=climate,
        staff_name=staff_name,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy giống cây trồng")
    return {
        "success": True,
        "guideId": guide_id,
        "message": f"Đã cập nhật thông tin giống cây '{updated['plantName']}' thành công",
        "data": updated
    }


@router.put("/{guide_id}/handbook", summary="Cập nhật tóm tắt cẩm nang canh tác")
def update_handbook_summary(
    guide_id: int,
    guideSummary: str,
    watering: Optional[str] = None,
    staff_name: str = Query("Kỹ sư Trần Thị Bích")
):
    updated = db.update_guide_handbook(guide_id=guide_id, guide_summary=guideSummary, staff_name=staff_name)
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang cần cập nhật")
    return {
        "success": True,
        "guideId": guide_id,
        "message": f"Đã cập nhật cẩm nang canh tác cho '{updated['plantName']}'",
        "data": updated
    }


@router.put("/{guide_id}/detail", summary="Cập nhật chi tiết từng bước cẩm nang vào CamNang & ChiTietCamNang")
def update_handbook_detail(
    guide_id: int,
    guideDetail: Optional[str] = Query(None),
    pestManagement: Optional[str] = Query(None),
    guideSummary: Optional[str] = Query(None),
    title: Optional[str] = Query(None),
    staff_name: str = Query("Kỹ sư Trần Thị Bích"),
    payload: Optional[GuideFullUpdate] = None,
):
    detail_val = payload.guideDetail if payload is not None else (guideDetail or "")
    if not detail_val.strip():
        raise HTTPException(status_code=400, detail="Nội dung hướng dẫn chi tiết không được để trống")
    updated = db.update_guide_detail(
        guide_id=guide_id,
        guide_detail=detail_val,
        pest_management=payload.pestManagement if payload is not None else pestManagement,
        staff_name=(payload.staffName or staff_name) if payload is not None else staff_name,
        guide_summary=payload.guideSummary if payload is not None else guideSummary,
        title=payload.title if payload is not None else title,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang cần cập nhật chi tiết")
    return {
        "success": True,
        "guideId": guide_id,
        "message": f"Đã cập nhật cẩm nang cho '{updated['plantName']}' thành công!",
        "data": updated
    }
