from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.database import db
from backend.dependencies import get_current_user, require_roles
from backend.models import ChatMessageCreate

router = APIRouter(
    prefix="/api/chat",
    tags=["Chat Hỗ Trợ Khách Hàng & Người Bán"],
)


def _is_chat_staff(user: dict) -> bool:
    return user.get("vaiTro") in ("sales", "admin")


@router.get("/threads", summary="Danh sách cuộc trò chuyện của khách hàng (cho NV Bán hàng / Admin)")
def list_chat_threads(_staff: dict = Depends(require_roles("sales", "admin"))):
    threads = db.get_chat_threads()
    total_unread = sum(int(t.get("soTinChuaDoc") or 0) for t in threads)
    return {
        "danhSachHoiThoai": threads,
        "tongChuaDoc": total_unread,
    }


@router.get("/messages", summary="Lấy lịch sử tin nhắn giữa 1 khách hàng và người bán")
def list_chat_messages(
    maKhachHang: int = Query(..., gt=0, description="Mã tài khoản khách hàng"),
    vaiTroXem: Optional[str] = Query(None, description="'KhachHang', 'NhanVienBanHang' hoặc 'QuanTriVien' để tự đánh dấu đã đọc"),
    limit: int = Query(120, ge=1, le=300),
    current_user: dict = Depends(get_current_user),
):
    if not _is_chat_staff(current_user) and int(current_user["maNguoiDung"]) != int(maKhachHang):
        raise HTTPException(status_code=403, detail="Bạn không có quyền xem hội thoại của khách hàng khác!")
    msgs = db.get_chat_messages(ma_khach_hang=maKhachHang, viewer_role=vaiTroXem, limit=limit)
    return {
        "maKhachHang": maKhachHang,
        "tinNhan": msgs,
    }


@router.get("/unread-count", summary="Đếm số tin nhắn chưa đọc")
def get_unread_count(
    vaiTroXem: str = Query("KhachHang", description="'KhachHang', 'NhanVienBanHang' hoặc 'QuanTriVien'"),
    maKhachHang: Optional[int] = Query(None, gt=0),
    current_user: dict = Depends(get_current_user),
):
    is_staff = _is_chat_staff(current_user)
    if not is_staff:
        maKhachHang = int(current_user["maNguoiDung"])
        vaiTroXem = "KhachHang"
    cnt = db.get_unread_chat_count(viewer_role=vaiTroXem, ma_khach_hang=maKhachHang)
    return {"soTinChuaDoc": cnt}


@router.post("/messages", status_code=status.HTTP_201_CREATED, summary="Gửi tin nhắn hỗ trợ mới")
def send_chat_message(
    payload: ChatMessageCreate,
    current_user: dict = Depends(get_current_user),
):
    is_staff = _is_chat_staff(current_user)
    auth_uid = int(current_user["maNguoiDung"])
    if not is_staff and int(payload.maKhachHang) != auth_uid:
        raise HTTPException(status_code=403, detail="Bạn chỉ có thể gửi tin nhắn trong hội thoại của chính mình!")
    role_map = {"admin": "QuanTriVien", "sales": "NhanVienBanHang"}
    resolved_role = role_map.get(current_user.get("vaiTro") or "", "KhachHang") if is_staff else "KhachHang"
    try:
        msg = db.send_chat_message(
            ma_khach_hang=payload.maKhachHang if is_staff else auth_uid,
            ma_nguoi_gui=auth_uid,
            vai_tro_gui=resolved_role,
            noi_dung=payload.noiDung,
            ma_don_hang=payload.maDonHang,
        )
        return {"success": True, "tinNhan": msg}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Không thể gửi tin nhắn: {str(exc)}")
