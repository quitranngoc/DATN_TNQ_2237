from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from backend.models import (
    PlantGuide,
    PlantVarietyCreate,
    PlantVarietyUpdate,
    PlantPreviewRequest,
    PlantImageImportRequest,
    CultivationBatchCreate,
    CultivationBatchUpdate,
)
from backend.database import db
from backend.dependencies import require_roles, save_uploaded_image
from backend.services.cultivation_ai_service import (
    plant_api_service,
    search_serper_plant_images,
    download_and_save_variety_image,
)

router = APIRouter(
    prefix="/api/guides",
    tags=["D) Nhân Viên Canh Tác (Cultivation Staff)"]
)

_guide_guard = Depends(require_roles("guide", "admin"))


@router.get("", response_model=List[PlantGuide], summary="Danh sách cẩm nang canh tác từ bảng CamNang & ChiTietCamNang")
def list_plant_guides(
    category: Optional[str] = Query(None, description="Lọc theo mã danh mục"),
    search: Optional[str] = Query(None, description="Tìm kiếm theo tên cây giống / tiêu đề"),
):
    return db.get_guides(category=category, search=search)


@router.get("/analytics", dependencies=[_guide_guard], summary="Thống kê canh tác: cây quá hạn/sắp hết hạn, bán chạy nhất, bán chậm nhất")
def get_cultivation_analytics(
    days: Optional[int] = Query(None, ge=1, le=3650, description="Khoảng ngày thống kê đơn bán (bỏ trống = toàn thời gian)"),
    category: Optional[str] = Query(None, description="Lọc theo mã danh mục (maDanhMuc)"),
):
    return db.get_cultivation_analytics(days=days, category=category)


@router.get("/varieties", dependencies=[_guide_guard], summary="Danh sách cây giống từ bảng GiongCay (có lọc & tìm kiếm)")
def list_plant_varieties(
    category: Optional[str] = Query(None, description="Lọc theo mã danh mục (maDanhMuc)"),
    search: Optional[str] = Query(None, description="Tìm kiếm theo tên, xuất xứ, đặc điểm"),
):
    return db.get_varieties(category=category, search=search)


@router.post("/upload-image", dependencies=[_guide_guard], summary="Tải ảnh đại diện cây giống lên thư mục uploads/varieties")
async def upload_variety_image(file: UploadFile = File(...)):
    saved = await save_uploaded_image(file, subdir="varieties", filename_prefix="variety")
    return {
        "success": True,
        "url": saved["url"],
        "filename": saved["filename"],
    }


@router.get("/plant-api/images", dependencies=[_guide_guard], summary="Tìm 6 ảnh thực tế từ Google Images tiếng Việt qua Serper API")
def search_variety_clean_images(
    q: str = Query("", description="Tên cây giống tiếng Việt"),
    en: str = Query("", description="Tên tiếng Anh của giống cây"),
    limit: int = Query(6, ge=1, le=10),
    page: int = Query(1, ge=1, le=5),
):
    if not any(str(x or "").strip() for x in (q, en)):
        raise HTTPException(status_code=400, detail="Vui lòng cung cấp tên giống cây để tìm ảnh thực tế")
    res = search_serper_plant_images(vn_name=q, english_name=en, limit=limit, page=page)
    candidates = res.get("anhUngVien") or []
    return {
        "success": len(candidates) > 0,
        "nguonAnh": "Google Images",
        "anhUngVien": candidates,
        "soLuong": len(candidates),
        "loiAnh": res.get("loiAnh"),
    }


@router.post("/import-image-url", dependencies=[_guide_guard], summary="Chuẩn hóa 800x600 (4:3) và lưu ảnh bầu ươm đã chọn vào uploads/varieties")
def import_variety_image_from_url(payload: PlantImageImportRequest):
    try:
        saved = download_and_save_variety_image(
            image_url=payload.imageUrl,
            fallback_url=payload.fallbackUrl or "",
        )
        return {
            "success": True,
            "url": saved["url"],
            "filename": saved.get("filename", ""),
            "width": saved.get("width", 800),
            "height": saved.get("height", 600),
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/varieties", status_code=status.HTTP_201_CREATED, dependencies=[_guide_guard], summary="Thêm mới cây giống vào bảng GiongCay")
def create_plant_variety(payload: PlantVarietyCreate, staff_name: str = Query("Kỹ sư Hoa Nông")):
    try:
        raw_img = str(payload.hinhAnh or "").strip()
        if raw_img.startswith(("http://", "https://", "data:image/")):
            try:
                saved = download_and_save_variety_image(raw_img)
                payload.hinhAnh = saved["url"]
            except Exception as img_exc:
                print(f"[VarietyImg] Không thể tự lưu cục bộ khi tạo mới: {img_exc}")
        variety = db.create_variety(payload, staff_name=staff_name)
        return {
            "success": True,
            "message": f"Đã thêm cây giống '{variety['tenGiongCay']}' vào cơ sở dữ liệu thành công!",
            "data": variety,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/plant-api/suggest", dependencies=[_guide_guard], summary="Gợi ý tên loài & giống cây trồng thực tế tại VN theo cơ chế Google Suggest")
def suggest_vn_plant_species(
    q: str = Query(..., min_length=2, description="Từ khóa tên giống cây đang gõ"),
    limit: int = Query(6, ge=1, le=10),
):
    return {
        "tuKhoa": q,
        "goiY": plant_api_service.suggest_species(query=q, limit=limit),
    }


@router.post("/plant-api/preview", dependencies=[_guide_guard], summary="Cào camnangcaytrong.com theo tên & AI chuẩn hóa thông số + cẩm nang 4 bước (CHƯA lưu DB)")
def preview_plant_variety_ai(payload: PlantPreviewRequest):
    return plant_api_service.preview_variety_data(
        vn_name=payload.tenGiongCay,
        english_name=payload.tenTiengAnh,
        scientific_name=payload.tenKhoaHoc,
    )


@router.put("/varieties/{variety_id}", dependencies=[_guide_guard], summary="Cập nhật thông tin cây giống trong bảng GiongCay")
def update_plant_variety(variety_id: int, payload: PlantVarietyUpdate, staff_name: str = Query("Kỹ sư Hoa Nông")):
    try:
        raw_img = str(payload.hinhAnh or "").strip()
        if raw_img.startswith(("http://", "https://", "data:image/")):
            try:
                saved = download_and_save_variety_image(raw_img)
                payload.hinhAnh = saved["url"]
            except Exception as img_exc:
                print(f"[VarietyImg] Không thể tự lưu cục bộ khi cập nhật: {img_exc}")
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


@router.delete("/varieties/{variety_id}", dependencies=[_guide_guard], summary="Xóa cây giống khỏi bảng GiongCay")
def delete_plant_variety(variety_id: int):
    try:
        ok = db.delete_variety(variety_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy cây giống để xóa")
    return {"success": True, "message": f"Đã xóa cây giống #{variety_id} thành công!"}


@router.get("/batches", dependencies=[_guide_guard], summary="Danh sách cây trồng từ bảng GiongTrong")
def list_cultivation_batches(
    productId: Optional[int] = Query(None, description="Lọc theo mã giống cây (maGiongCay)"),
    batchStatus: Optional[str] = Query(None, description="Lọc theo trạng thái: DangGieo, DangChamSoc, DaThuHoach, DangBan, HetHang, HetHan, DaHuy"),
):
    return db.get_batches(product_id=productId, status_filter=batchStatus)


@router.post("/batches", status_code=status.HTTP_201_CREATED, dependencies=[_guide_guard], summary="Tạo mới cây trồng vào bảng GiongTrong")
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


@router.put("/batches/{batch_id}", dependencies=[_guide_guard], summary="Cập nhật cây trồng trong bảng GiongTrong (số lượng thu hoạch là số lượng bán)")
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


@router.delete("/batches/{batch_id}", dependencies=[_guide_guard], summary="Xóa cây trồng khỏi bảng GiongTrong")
def delete_cultivation_batch(batch_id: int):
    try:
        ok = db.delete_batch(batch_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy cây trồng để xóa")
    return {"success": True, "message": f"Đã xóa cây trồng #GT-{batch_id:02d} thành công!"}


@router.get("/{guide_id}", response_model=PlantGuide, summary="Xem chi tiết cẩm nang giống cây trồng")
def get_plant_guide_detail(guide_id: int):
    guide = db.get_guide_by_id(guide_id)
    if not guide:
        raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang giống cây trồng này")
    return guide
