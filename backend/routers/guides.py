from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, HTTPException, Query, status

from backend.models import (
    PlantGuide,
    PlantGuideCreate
)
from backend.database import db

router = APIRouter(
    prefix="/api/guides",
    tags=["D) Nhân Viên Hướng Dẫn (Instructor)"]
)


# ================= XEM DANH SÁCH GIỐNG CÂY TRỒNG & CẨM NANG =================
@router.get("", response_model=List[PlantGuide], summary="Danh sách giống cây trồng & cẩm nang canh tác")
def list_plant_guides(category: Optional[str] = Query(None, description="Lọc theo nhóm cây: rau-la, cu-qua, trai-cay")):
    """
    Xem danh sách tất cả các giống cây trồng đi kèm sổ tay kỹ thuật gieo trồng.
    """
    guides = db.guides
    if category:
        guides = [g for g in guides if g.get("category") == category]
    return guides


@router.get("/{guide_id}", response_model=PlantGuide, summary="Xem chi tiết cẩm nang giống cây trồng")
def get_plant_guide_detail(guide_id: int):
    """
    Tra cứu chi tiết đặc tính giống, chu kỳ sinh trưởng, kỹ thuật ươm mầm, tưới tiêu và phòng trừ sâu bệnh.
    """
    for g in db.guides:
        if g["id"] == guide_id:
            return g
    raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang giống cây trồng này")


# ================= 1. CẬP NHẬT THÔNG TIN GIỐNG CÂY TRỒNG =================
@router.post("", response_model=PlantGuide, status_code=status.HTTP_201_CREATED, summary="Thêm mới giống cây trồng & cẩm nang")
def create_plant_guide(payload: PlantGuideCreate, staff_name: str = Query("Kỹ sư Nông học Trần Minh")):
    """
    Nhân viên hướng dẫn tạo hồ sơ giống cây trồng mới kèm hướng dẫn canh tác cơ bản.
    """
    new_id = len(db.guides) + 1
    new_guide = {
        "id": new_id,
        "plantName": payload.plantName,
        "scientificName": payload.scientificName,
        "category": payload.category,
        "growingPeriod": payload.growingPeriod,
        "soilType": payload.soilType,
        "climate": payload.climate,
        "watering": payload.watering,
        "guideSummary": payload.guideSummary,
        "guideDetail": payload.guideDetail,
        "pestManagement": payload.pestManagement,
        "updatedBy": staff_name,
        "updatedAt": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    }
    db.guides.append(new_guide)
    return new_guide


@router.put("/{guide_id}/plant-info", summary="Cập nhật thông tin giống cây trồng")
def update_plant_variety_info(
    guide_id: int,
    plantName: Optional[str] = None,
    scientificName: Optional[str] = None,
    growingPeriod: Optional[str] = None,
    soilType: Optional[str] = None,
    climate: Optional[str] = None,
    staff_name: str = Query("Kỹ sư Nông học Trần Minh")
):
    """
    Nhân viên hướng dẫn chỉnh sửa các thông số nông học: tên khoa học, chu kỳ sinh trưởng, đất trồng, khí hậu phù hợp.
    """
    for g in db.guides:
        if g["id"] == guide_id:
            if plantName:
                g["plantName"] = plantName
            if scientificName:
                g["scientificName"] = scientificName
            if growingPeriod:
                g["growingPeriod"] = growingPeriod
            if soilType:
                g["soilType"] = soilType
            if climate:
                g["climate"] = climate
            g["updatedBy"] = staff_name
            g["updatedAt"] = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
            return {
                "success": True,
                "guideId": guide_id,
                "message": f"Đã cập nhật thông tin giống cây '{g['plantName']}' thành công",
                "data": g
            }
    raise HTTPException(status_code=404, detail="Không tìm thấy giống cây trồng")


# ================= 2. CẬP NHẬT CẨM NANG =================
@router.put("/{guide_id}/handbook", summary="Cập nhật tóm tắt cẩm nang canh tác")
def update_handbook_summary(
    guide_id: int,
    guideSummary: str,
    watering: Optional[str] = None,
    staff_name: str = Query("Kỹ sư Nông học Trần Minh")
):
    """
    Nhân viên hướng dẫn cập nhật thông điệp chính, tóm tắt quy trình gieo trồng và chế độ nước tưới.
    """
    for g in db.guides:
        if g["id"] == guide_id:
            g["guideSummary"] = guideSummary
            if watering:
                g["watering"] = watering
            g["updatedBy"] = staff_name
            g["updatedAt"] = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
            return {
                "success": True,
                "guideId": guide_id,
                "message": f"Đã cập nhật cẩm nang canh tác cho '{g['plantName']}'",
                "data": g
            }
    raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang cần cập nhật")


# ================= 3. CẬP NHẬT CHI TIẾT CẨM NANG =================
@router.put("/{guide_id}/detail", summary="Cập nhật chi tiết từng bước cẩm nang & phòng sâu bệnh")
def update_handbook_detail(
    guide_id: int,
    guideDetail: str,
    pestManagement: Optional[str] = None,
    staff_name: str = Query("Kỹ sư Nông học Trần Minh")
):
    """
    Nhân viên hướng dẫn viết chi tiết các bước từ xuống bầu cây giống, tỉa cành, bón phân đến biện pháp phòng trừ sâu bệnh sinh học.
    """
    for g in db.guides:
        if g["id"] == guide_id:
            g["guideDetail"] = guideDetail
            if pestManagement:
                g["pestManagement"] = pestManagement
            g["updatedBy"] = staff_name
            g["updatedAt"] = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
            return {
                "success": True,
                "guideId": guide_id,
                "message": f"Đã cập nhật chi tiết cẩm nang & phác đồ quản lý sâu bệnh cho '{g['plantName']}'",
                "data": g
            }
    raise HTTPException(status_code=404, detail="Không tìm thấy cẩm nang cần cập nhật chi tiết")
