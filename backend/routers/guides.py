from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    PlantGuide,
    PlantGuideCreate,
    PlantVarietyCreate,
    PlantVarietyUpdate,
    GuideFullUpdate,
    CultivationBatchCreate,
    CultivationBatchUpdate,
)
from backend.database import db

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


@router.post("/varieties", status_code=status.HTTP_201_CREATED, summary="Thêm mới cây giống vào bảng GiongCay")
def create_plant_variety(payload: PlantVarietyCreate, staff_name: str = Query("Kỹ sư Trần Thị Bích")):
    try:
        variety = db.create_variety(payload, staff_name=staff_name)
        return {
            "success": True,
            "message": f"Đã thêm cây giống '{variety['name']}' vào cơ sở dữ liệu thành công!",
            "data": variety,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/varieties/{variety_id}", summary="Cập nhật thông tin cây giống trong bảng GiongCay")
def update_plant_variety(variety_id: int, payload: PlantVarietyUpdate):
    try:
        updated = db.update_variety(variety_id, payload)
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
