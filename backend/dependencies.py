import os
import uuid
from datetime import datetime
from typing import Any, Callable, Dict, Optional

from fastapi import Depends, HTTPException, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.database import db
from backend.services.auth_service import verify_access_token

bearer_scheme = HTTPBearer(auto_error=False)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"}
MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024


def _resolve_user_from_token(token: str) -> Optional[Dict[str, Any]]:
    payload = verify_access_token(token)
    if not payload or not payload.get("sub"):
        return None
    user = db.get_user_by_id(int(payload["sub"]))
    if not user:
        return None
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[Dict[str, Any]]:
    """Trả về thông tin người dùng nếu có Bearer JWT hợp lệ và chưa bị khóa, ngược lại trả None."""
    if not credentials or not credentials.credentials:
        return None
    user = _resolve_user_from_token(credentials.credentials)
    if not user or user.get("trangThai") == "BiKhoa":
        return None
    return user


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Dict[str, Any]:
    """Xác thực bắt buộc bằng Bearer JWT (kiểm tra chữ ký, hạn exp, tồn tại DB và trạng thái BiKhoa)."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=401,
            detail="Vui lòng đăng nhập để sử dụng chức năng này!",
        )
    payload = verify_access_token(credentials.credentials)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=401,
            detail="Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại!",
        )
    user = db.get_user_by_id(int(payload["sub"]))
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Tài khoản không còn tồn tại trong hệ thống.",
        )
    if user.get("trangThai") == "BiKhoa":
        raise HTTPException(
            status_code=403,
            detail="Tài khoản của bạn đã bị khóa bởi Quản trị viên.",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[..., Dict[str, Any]]:
    """Dependency kiểm tra phân quyền vai trò (RBAC) dựa trên vaiTro thực tế trong MySQL."""
    allowed_set = set(allowed_roles)

    def _checker(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        role = str(current_user.get("vaiTro") or "")
        if role not in allowed_set:
            raise HTTPException(
                status_code=403,
                detail="Bạn không có quyền truy cập chức năng này!",
            )
        return current_user

    return _checker


async def save_uploaded_image(
    file: UploadFile,
    subdir: str = "",
    filename_prefix: str = "img",
) -> Dict[str, Any]:
    """Hàm dùng chung kiểm tra MIME/dung lượng ≤10MB và lưu ảnh vào thư mục uploads/."""
    orig_name = file.filename or "upload.jpg"
    ext = os.path.splitext(orig_name)[1].lower()
    content_type = (file.content_type or "").lower().split(";")[0].strip()

    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        mime_ext_map = {
            "image/png": ".png",
            "image/webp": ".webp",
            "image/gif": ".gif",
            "image/jpeg": ".jpg",
            "image/jpg": ".jpg",
        }
        if content_type in mime_ext_map:
            ext = mime_ext_map[content_type]
        elif content_type.startswith("image/"):
            ext = ".jpg"
        else:
            raise HTTPException(
                status_code=400,
                detail="Định dạng tệp không hợp lệ! Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF.",
            )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Tệp ảnh trống, vui lòng chọn tệp khác!")
    if len(raw_bytes) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="Kích thước ảnh vượt quá 10MB, vui lòng chọn ảnh nhẹ hơn!")

    clean_sub = subdir.strip("/\\")
    target_dir = os.path.join(UPLOADS_DIR, clean_sub) if clean_sub else UPLOADS_DIR
    os.makedirs(target_dir, exist_ok=True)

    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    saved_name = f"{filename_prefix}_{ts}_{uuid.uuid4().hex[:8]}{ext}"
    save_path = os.path.join(target_dir, saved_name)
    with open(save_path, "wb") as f:
        f.write(raw_bytes)

    url_path = f"/uploads/{clean_sub}/{saved_name}" if clean_sub else f"/uploads/{saved_name}"
    return {
        "success": True,
        "filename": saved_name,
        "url": url_path,
        "mediaType": "image",
        "size": len(raw_bytes),
        "message": "Đã tải hình ảnh lên hệ thống thành công!",
    }
