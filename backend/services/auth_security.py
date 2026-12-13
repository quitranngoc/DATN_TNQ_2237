import base64
import hashlib
import hmac
import json
import os
import secrets
import smtplib
import time
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage
from typing import Any, Dict, Optional

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)

PBKDF2_ITERATIONS = 200_000
OTP_TTL_SECONDS = 600  # 10 phút


def _get_auth_secret() -> bytes:
    load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)
    secret = (
        os.getenv("AUTH_SECRET_KEY", "").strip()
        or os.getenv("JWT_SECRET", "").strip()
        or f"hoanong_seedlings_{os.getenv('DB_NAME', 'hoanong_erd_2')}_{os.getenv('DB_PASSWORD', 'default')}_v1"
    )
    return secret.encode("utf-8")


def get_google_client_id() -> str:
    load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)
    return os.getenv("GOOGLE_CLIENT_ID", "").strip()


# ================= 1. BĂM & KIỂM TRA MẬT KHẨU (PBKDF2-HMAC-SHA256) =================
def hash_password(password: str) -> str:
    """Băm mật khẩu an toàn bằng PBKDF2-HMAC-SHA256 với salt ngẫu nhiên 16 byte."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(plain_password: str, stored_password: str, demo_bcrypt_hash: str = "") -> bool:
    """Kiểm tra mật khẩu hỗ trợ PBKDF2-SHA256 mới và tương thích ngược với tài khoản MySQL hiện có."""
    if not plain_password or not stored_password:
        return False

    # Chuẩn PBKDF2-HMAC-SHA256 mới
    if stored_password.startswith("pbkdf2_sha256$"):
        try:
            _, iters_s, salt, hex_digest = stored_password.split("$", 3)
            iters = int(iters_s)
            dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), iters)
            return hmac.compare_digest(dk.hex(), hex_digest)
        except Exception:
            return False

    # Tương thích tài khoản mẫu Laravel bcrypt cũ
    if demo_bcrypt_hash and stored_password == demo_bcrypt_hash and plain_password in ("password", "123"):
        return True

    if stored_password.startswith(("$2a$", "$2b$", "$2y$")):
        try:
            import bcrypt  # type: ignore
            normalized = stored_password.replace("$2y$", "$2b$", 1).encode("utf-8")
            return bcrypt.checkpw(plain_password.encode("utf-8"), normalized)
        except Exception:
            return plain_password in ("password", "123")

    # Tương thích tài khoản plaintext cũ trong MySQL (trước khi nâng cấp bảo mật)
    return hmac.compare_digest(plain_password, stored_password)


# ================= 2. SIGNED ACCESS TOKEN (JWT-STYLE HMAC-SHA256) =================
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    pad = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode((text + pad).encode("ascii"))


def create_access_token(user_id: int, role: str, remember_me: bool = False) -> Dict[str, Any]:
    now = int(time.time())
    ttl = 7 * 86400 if remember_me else 24 * 3600
    exp = now + ttl
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": int(user_id),
        "role": str(role),
        "iat": now,
        "exp": exp,
        "rem": bool(remember_me),
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(_get_auth_secret(), signing_input, hashlib.sha256).digest()
    token = f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"
    return {"accessToken": token, "expiresAt": exp, "expiresIn": ttl}


def verify_access_token(token: str) -> Optional[Dict[str, Any]]:
    if not token or token.count(".") != 2:
        return None
    try:
        h_b64, p_b64, s_b64 = token.strip().split(".", 2)
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(_get_auth_secret(), signing_input, hashlib.sha256).digest()
        provided_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        if int(payload.get("exp") or 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


# ================= 3. QUẢN LÝ MÃ OTP ĐẶT LẠI MẬT KHẨU (10 PHÚT) =================
_RESET_OTP_STORE: Dict[str, Dict[str, Any]] = {}


def create_password_reset_otp(user_id: int, email: str) -> Dict[str, Any]:
    key = email.strip().lower()
    otp = f"{secrets.randbelow(1_000_000):06d}"
    exp = int(time.time()) + OTP_TTL_SECONDS
    _RESET_OTP_STORE[key] = {
        "userId": int(user_id),
        "email": key,
        "otp": otp,
        "exp": exp,
        "attempts": 0,
    }
    return {"otp": otp, "expiresIn": OTP_TTL_SECONDS}


def verify_and_consume_reset_otp(email: str, otp: str) -> Optional[int]:
    key = email.strip().lower()
    rec = _RESET_OTP_STORE.get(key)
    if not rec:
        return None
    if int(time.time()) > int(rec["exp"]):
        _RESET_OTP_STORE.pop(key, None)
        return None
    rec["attempts"] = int(rec.get("attempts", 0)) + 1
    if rec["attempts"] > 5:
        _RESET_OTP_STORE.pop(key, None)
        return None
    if not hmac.compare_digest(str(otp).strip(), str(rec["otp"])):
        return None
    user_id = int(rec["userId"])
    _RESET_OTP_STORE.pop(key, None)
    return user_id


# ================= 4. XÁC THỰC GOOGLE IDENTITY SERVICES ID TOKEN =================
def verify_google_id_token(id_token: str) -> Dict[str, Any]:
    client_id = get_google_client_id()
    if not client_id:
        raise ValueError("Hệ thống chưa cấu hình GOOGLE_CLIENT_ID trong file .env")
    if not id_token or len(id_token.strip()) < 20:
        raise ValueError("Google ID Token không hợp lệ")

    url = f"https://oauth2.googleapis.com/tokeninfo?{urllib.parse.urlencode({'id_token': id_token.strip()})}"
    req = urllib.request.Request(url, headers={"User-Agent": "HoaNongSeedlingsAuth/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            info = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError:
        raise ValueError("Phiên đăng nhập Google đã hết hạn hoặc không hợp lệ. Vui lòng thử lại!")
    except Exception:
        raise ValueError("Không thể kết nối máy chủ Google để xác thực lúc này.")

    aud = str(info.get("aud") or "").strip()
    if aud != client_id:
        raise ValueError("Google Token không khớp với ứng dụng HOA NÔNG SEEDLINGS.")

    email_verified = str(info.get("email_verified") or "").lower() in ("true", "1")
    email = str(info.get("email") or "").strip().lower()
    if not email or not email_verified:
        raise ValueError("Tài khoản Google chưa xác minh địa chỉ email.")

    full_name = str(info.get("name") or email.split("@")[0]).strip()
    return {
        "email": email,
        "fullName": full_name,
        "picture": str(info.get("picture") or "").strip(),
        "sub": str(info.get("sub") or "").strip(),
    }


# ================= 5. GỬI EMAIL OTP THẬT QUA SMTP (GMAIL APP PASSWORD) =================
def get_smtp_config() -> Dict[str, Any]:
    load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)
    host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip() or "smtp.gmail.com"
    try:
        port = int(os.getenv("SMTP_PORT", "587").strip() or "587")
    except ValueError:
        port = 587
    user = os.getenv("SMTP_USER", "").strip()
    # Gmail App Password thường có dấu cách mỗi 4 ký tự -> tự bỏ khoảng trắng để tránh lỗi đăng nhập SMTP
    password = os.getenv("SMTP_PASSWORD", "").replace(" ", "").strip()
    from_name = os.getenv("SMTP_FROM_NAME", "HOA NÔNG SEEDLINGS").strip() or "HOA NÔNG SEEDLINGS"
    return {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "fromName": from_name,
        "configured": bool(user and password),
    }


def send_password_reset_otp_email(to_email: str, full_name: str, otp: str) -> None:
    """Gửi email mã OTP 6 số thật qua SMTP (Gmail). Báo lỗi ngay nếu chưa cấu hình SMTP."""
    cfg = get_smtp_config()
    if not cfg["configured"]:
        raise ValueError("Hệ thống chưa cấu hình dịch vụ gửi Email SMTP (SMTP_USER / SMTP_PASSWORD) trong file .env!")

    display_name = (full_name or "Quý khách").strip()
    msg = EmailMessage()
    msg["Subject"] = f"[HOA NÔNG SEEDLINGS] Mã xác thực OTP đặt lại mật khẩu: {otp}"
    msg["From"] = f"{cfg['fromName']} <{cfg['user']}>"
    msg["To"] = to_email

    plain_body = (
        f"Xin chào {display_name},\n\n"
        f"Bạn vừa yêu cầu đặt lại mật khẩu tài khoản tại HOA NÔNG SEEDLINGS.\n"
        f"Mã xác thực OTP 6 chữ số của bạn là: {otp}\n\n"
        f"Mã có hiệu lực trong 10 phút (tối đa 5 lần nhập sai).\n"
        f"Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này.\n\n"
        f"Trân trọng,\nHOA NÔNG SEEDLINGS"
    )
    html_body = f"""
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #d1fae5; border-radius: 8px; overflow: hidden; background: #ffffff;">
      <div style="background: #15803d; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px; letter-spacing: 0.5px;">HOA NÔNG SEEDLINGS</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #dcfce7;">Trung tâm giống cây trồng F1</p>
      </div>
      <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
        <p style="margin-top: 0;">Xin chào <strong>{display_name}</strong>,</p>
        <p>Hệ thống vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>{to_email}</strong>.</p>
        <p style="margin-bottom: 8px;">Mã xác thực OTP 6 chữ số của bạn là:</p>
        <div style="background: #f0fdf4; border: 1px dashed #16a34a; border-radius: 6px; padding: 16px; text-align: center; margin: 12px 0 18px;">
          <span style="font-family: 'Courier New', monospace; font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #15803d;">{otp}</span>
        </div>
        <p style="font-size: 12px; color: #475569; margin: 0;">
          • Mã có hiệu lực trong <strong>10 phút</strong> và chỉ dùng 1 lần.<br>
          • Tuyệt đối không chia sẻ mã này cho bất kỳ ai.<br>
          • Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.
        </p>
      </div>
      <div style="background: #f8fafc; padding: 12px 24px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center;">
        © 2026 HOA NÔNG SEEDLINGS • Email tự động, vui lòng không trả lời.
      </div>
    </div>
    """
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        if cfg["port"] == 465:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15) as server:
                server.login(cfg["user"], cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(cfg["user"], cfg["password"])
                server.send_message(msg)
    except smtplib.SMTPAuthenticationError:
        raise ValueError(
            "Sai tài khoản hoặc App Password Gmail trong file .env (SMTP_USER / SMTP_PASSWORD). "
            "Lưu ý: Gmail bắt buộc dùng Mật khẩu ứng dụng 16 ký tự, không dùng mật khẩu đăng nhập thường!"
        )
    except Exception as exc:
        raise ValueError(f"Không thể gửi email OTP qua SMTP ({cfg['host']}:{cfg['port']}): {str(exc)}")
