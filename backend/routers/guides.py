from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    PlantGuide,
    PlantGuideCreate,
    CultivationBatchCreate,
    CultivationBatchUpdate,
)
from backend.database import db

router = APIRouter(
    prefix="/api/guides",
    tags=["D) Nhân Viên Canh Tác (Cultivation Staff)"]
)


@router.get("", response_model=List[PlantGuide], summary="Danh sách cẩm nang canh tác từ bảng CamNang & ChiTietCamNang")
def list_plant_guides(category: Optional[str] = Query(None, description="Lọc theo mã danh mục")):
    return db.get_guides(category=category)


# ================= QUẢN LÝ & CẬP NHẬT LÔ SẢN PHẨM (LoSanPham) =================
@router.get("/batches", summary="Danh sách lô sản phẩm từ bảng LoSanPham")
def list_cultivation_batches(
    productId: Optional[int] = Query(None, description="Lọc theo mã giống cây"),
    batchStatus: Optional[str] = Query(None, description="Lọc theo trạng thái: DangGieo, DangChamSoc, DaThuHoach, DangBan, HetHang, DaHuy"),
):
    return db.get_batches(product_id=productId, status_filter=batchStatus)


@router.post("/batches", status_code=status.HTTP_201_CREATED, summary="Tạo mới lô sản phẩm vào bảng LoSanPham")
def create_cultivation_batch(payload: CultivationBatchCreate):
    try:
        batch = db.create_batch(payload)
        return {
            "success": True,
            "message": f"Đã tạo lô sản phẩm #{batch['batchCode']} ({batch['plantName']}) thành công!",
            "data": batch,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/batches/{batch_id}", summary="Cập nhật lô sản phẩm trong bảng LoSanPham (số lượng thu hoạch là số lượng bán)")
def update_cultivation_batch(batch_id: int, payload: CultivationBatchUpdate):
    try:
        updated = db.update_batch(batch_id, payload)
        if not updated:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô sản phẩm với mã này")
        delta = updated.get("stockDelta", 0)
        extra = f" (số lượng bán thay đổi {delta:+d})" if delta != 0 else ""
        return {
            "success": True,
            "message": f"Đã cập nhật lô #{updated['batchCode']} thành công{extra}!",
            "data": updated,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/batches/{batch_id}", summary="Xóa lô sản phẩm khỏi bảng LoSanPham")
def delete_cultivation_batch(batch_id: int):
    ok = db.delete_batch(batch_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy lô sản phẩm để xóa")
    return {"success": True, "message": f"Đã xóa lô sản phẩm #LO-{batch_id:02d} thành công!"}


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


@router.put("/{guide_id}/detail", summary="Cập nhật chi tiết từng bước cẩm nang vào ChiTietCamNang")
def update_handbook_detail(
    guide_id: int,
    guideDetail: str,
    pestManagement: Optional[str] = None,
    staff_name: str = Query("Kỹ sư Trần Thị Bích")
):
    updated = db.update_guide_detail(
        guide_id=guide_id,
        guide_detail=guideDetail,
        pest_management=pestManagement,
        staff_name=staff_name,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang cần cập nhật chi tiết")
    return {
        "success": True,
        "guideId": guide_id,
        "message": f"Đã cập nhật chi tiết cẩm nang cho '{updated['plantName']}'",
        "data": updated
    }
