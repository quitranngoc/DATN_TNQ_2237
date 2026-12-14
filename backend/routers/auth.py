from typing import Optional
from fastapi import APIRouter, Header, HTTPException, status

from backend.database import db
from backend.models import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    GoogleLoginRequest,
    LoginResponse,
    ResetPasswordRequest,
    UserLogin,
    UserRegister,
    UserResponse,
)
from backend.services.auth_security import (
    create_access_token,
    create_password_reset_otp,
    get_google_client_id,
    send_password_reset_otp_email,
    verify_access_token,
    verify_and_consume_reset_otp,
    verify_google_id_token,
)

router = APIRouter(
    prefix="/api/auth",
    tags=["Xác Thực & Bảo Mật Tài Khoản (Auth / OAuth / OTP)"],
)


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization:
        return ""
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return authorization.strip()


def _require_current_user(authorization: Optional[str]) -> dict:
    token = _extract_bearer_token(authorization)
    payload = verify_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status_code=401, detail="Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại!")
    user = db.get_user_by_id(int(payload["sub"]))
    if not user:
        raise HTTPException(status_code=401, detail="Tài khoản không còn tồn tại trong hệ thống.")
    if user.get("trangThai") == "BiKhoa":
        raise HTTPException(status_code=403, detail="Tài khoản của bạn đã bị khóa bởi Quản trị viên.")
    return user


def _mask_email(email: str) -> str:
    if "@" not in email:
        return email
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked = local[0] + "*"
    else:
        masked = local[:2] + "*" * min(5, len(local) - 2) + local[-1]
    return f"{masked}@{domain}"


@router.get("/config", summary="Cấu hình đăng nhập phía client (trạng thái Google Sign-In)")
def get_auth_public_config():
    google_client_id = get_google_client_id()
    return {
        "googleEnabled": bool(google_client_id),
        "googleClientId": google_client_id,
    }


@router.post("/login", response_model=LoginResponse, summary="Đăng nhập bằng Email/SĐT & cấp Access Token ký số")
def auth_login(payload: UserLogin):
    user = db.authenticate_user(payload.taiKhoan, payload.matKhau)
    if not user:
        raise HTTPException(status_code=401, detail="Email/số điện thoại hoặc mật khẩu không chính xác")
    if user.get("trangThai") == "BiKhoa":
        raise HTTPException(status_code=403, detail="Tài khoản này đã bị khóa bởi Quản trị viên")

    token_info = create_access_token(user["maNguoiDung"], user["vaiTro"], remember_me=payload.ghiNhoDangNhap)
    return LoginResponse(
        success=True,
        message=f"Đăng nhập thành công! Chào mừng {user['hoTen']}.",
        user=UserResponse(**user),
        vaiTro=user["vaiTro"],
        accessToken=token_info["accessToken"],
        expiresAt=token_info["expiresAt"],
    )


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED, summary="Đăng ký tài khoản mới (băm PBKDF2-SHA256) & tự đăng nhập")
def auth_register(payload: UserRegister):
    try:
        user = db.register_user(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    token_info = create_access_token(user["maNguoiDung"], user["vaiTro"], remember_me=True)
    return LoginResponse(
        success=True,
        message=f"Đăng ký thành công! Chào mừng {user['hoTen']} đến với HOA NÔNG SEEDLINGS.",
        user=UserResponse(**user),
        vaiTro=user["vaiTro"],
        accessToken=token_info["accessToken"],
        expiresAt=token_info["expiresAt"],
    )


@router.post("/google", response_model=LoginResponse, summary="Đăng nhập / Đăng ký nhanh bằng tài khoản Google (OAuth 2.0 ID Token)")
def auth_google_login(payload: GoogleLoginRequest):
    try:
        g_info = verify_google_id_token(payload.idToken)
        user = db.find_or_create_google_user(email=g_info["email"], full_name=g_info["fullName"])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    token_info = create_access_token(user["maNguoiDung"], user["vaiTro"], remember_me=payload.ghiNhoDangNhap)
    return LoginResponse(
        success=True,
        message=f"Đăng nhập Google thành công! Chào mừng {user['hoTen']}.",
        user=UserResponse(**user),
        vaiTro=user["vaiTro"],
        accessToken=token_info["accessToken"],
        expiresAt=token_info["expiresAt"],
    )


@router.get("/me", summary="Xác thực phiên đăng nhập hiện tại từ Bearer Access Token")
def auth_me(authorization: Optional[str] = Header(default=None)):
    user = _require_current_user(authorization)
    return {
        "authenticated": True,
        "user": UserResponse(**user),
    }


@router.post("/change-password", summary="Đổi mật khẩu cho tài khoản đang đăng nhập")
def auth_change_password(
    payload: ChangePasswordRequest,
    authorization: Optional[str] = Header(default=None),
):
    user = _require_current_user(authorization)
    try:
        db.change_user_password(
            user_id=int(user["maNguoiDung"]),
            current_password=payload.matKhauHienTai,
            new_password=payload.matKhauMoi,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "success": True,
        "message": "Đã đổi mật khẩu thành công! Mật khẩu mới đã được mã hóa bảo mật.",
    }


@router.post("/forgot-password", summary="Bước 1 Quên mật khẩu: Tạo mã OTP 6 số (hiệu lực 10 phút)")
def auth_forgot_password(payload: ForgotPasswordRequest):
    row = db.find_user_row_by_identifier(payload.taiKhoan)
    if not row:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản khớp với Email hoặc Số điện thoại này.")
    if row.get("trangThai") == "BiKhoa":
        raise HTTPException(status_code=403, detail="Tài khoản này đang bị khóa, vui lòng liên hệ Quản trị viên.")

    email = str(row.get("email") or "").strip().lower()
    otp_info = create_password_reset_otp(int(row["maNguoiDung"]), email)
    try:
        send_password_reset_otp_email(
            to_email=email,
            full_name=str(row.get("hoTen") or ""),
            otp=otp_info["otp"],
        )
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    masked = _mask_email(email)
    return {
        "success": True,
        "email": email,
        "maskedEmail": masked,
        "expiresIn": otp_info["expiresIn"],
        "emailSent": True,
        "message": f"Đã gửi mã xác thực OTP 6 số đến hộp thư {masked} (hiệu lực 10 phút). Vui lòng kiểm tra Hộp thư đến hoặc Thư rác!",
    }


@router.post("/reset-password", summary="Bước 2 Quên mật khẩu: Xác minh OTP 6 số & cập nhật mật khẩu mới")
def auth_reset_password(payload: ResetPasswordRequest):
    user_id = verify_and_consume_reset_otp(payload.email, payload.otp)
    if not user_id:
        raise HTTPException(status_code=400, detail="Mã OTP không đúng hoặc đã hết hạn (quá 10 phút). Vui lòng yêu cầu mã mới!")
    try:
        db.reset_user_password(user_id=user_id, new_password=payload.matKhauMoi)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "success": True,
        "message": "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.",
    }
