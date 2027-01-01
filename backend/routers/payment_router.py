import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from backend.database import db
from backend.dependencies import get_current_user, require_roles
from backend.models import OrderCreate
from backend.services.realtime_bus import realtime_bus

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(BASE_DIR, ".env"))

router = APIRouter(
    prefix="/api/payments",
    tags=["Thanh Toán VietQR & SePay"]
)


def _get_payment_config() -> Dict[str, Any]:
    # Tải lại .env nếu người dùng vừa cập nhật token mà chưa restart
    load_dotenv(os.path.join(BASE_DIR, ".env"), override=False)
    bank_id = os.getenv("VIETQR_BANK_ID", "TPB").strip()
    bank_name = os.getenv("VIETQR_BANK_NAME", "TPBank").strip()
    account_no = os.getenv("VIETQR_ACCOUNT_NO", "93171828888").strip()
    account_name = os.getenv("VIETQR_ACCOUNT_NAME", "TRAN NGOC QUI").strip()
    api_token = os.getenv("SEPAY_API_TOKEN", "").strip()
    return {
        "maNganHang": bank_id,
        "tenNganHang": bank_name,
        "soTaiKhoan": account_no,
        "tenChuTaiKhoan": account_name,
        "maTokenSepay": api_token,
        "daCauHinhSepay": bool(api_token),
    }


def _normalize_code(text: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (text or "").upper())


def _parse_datetime_safe(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    s = str(val).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%d/%m/%Y %H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(s[:19], fmt)
        except ValueError:
            continue
    return None


def _matches_order_transfer_content(tx_content: str, order_id: str, order_db_id: Optional[int] = None) -> bool:
    """So khớp chính xác mã đơn số nguyên cấu trúc (VD: HOANONG DH261223002), tránh khớp nhầm tiền tố."""
    digits = str(order_db_id) if order_db_id is not None else re.sub(r"\D", "", str(order_id or ""))
    content_up = (tx_content or "").upper()
    if digits:
        pattern = rf"HOANONG[\s\-_]*DH[\s\-_]*0*{int(digits)}(?!\d)"
        return re.search(pattern, content_up) is not None
    expected_norm = _normalize_code(_build_transfer_content(order_id))
    return bool(expected_norm and expected_norm in _normalize_code(content_up))


def _is_tx_after_order(tx_date_str: Optional[str], order_created_raw: Optional[str], tolerance_minutes: int = 5) -> bool:
    """Chỉ chấp nhận giao dịch ngân hàng diễn ra sau thời điểm tạo đơn hàng (cho phép lệch đồng hồ tối đa 5 phút)."""
    order_dt = _parse_datetime_safe(order_created_raw)
    tx_dt = _parse_datetime_safe(tx_date_str)
    if order_dt is None:
        return True
    if tx_dt is None:
        return False
    return tx_dt >= (order_dt - timedelta(minutes=tolerance_minutes))


def _build_transfer_content(order_id: str) -> str:
    digits = re.sub(r"\D", "", str(order_id or ""))
    return f"HOANONG DH{digits}" if digits else f"HOANONG {order_id}"


def _build_vietqr_url(cfg: Dict[str, Any], amount: int, transfer_content: str) -> str:
    params = urllib.parse.urlencode({
        "amount": max(0, int(amount)),
        "addInfo": transfer_content,
        "accountName": cfg["tenChuTaiKhoan"],
    })
    return f"https://img.vietqr.io/image/{cfg['maNganHang']}-{cfg['soTaiKhoan']}-compact2.png?{params}"


def _fetch_sepay_transactions(cfg: Dict[str, Any], limit: int = 20) -> List[Dict[str, Any]]:
    token = cfg.get("maTokenSepay") or ""
    if not token:
        return []
    query = urllib.parse.urlencode({
        "account_number": cfg["soTaiKhoan"],
        "limit": limit,
    })
    url = f"https://my.sepay.vn/userapi/transactions/list?{query}"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "HoaNongSeedlings/3.0",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=8) as resp:
        raw = resp.read().decode("utf-8")
        data = json.loads(raw)
        if isinstance(data, dict):
            return data.get("transactions") or []
        return []


@router.get("/config", summary="Lấy thông tin ngân hàng VietQR (không lộ API Token)")
def get_public_payment_config():
    cfg = _get_payment_config()
    return {
        "maNganHang": cfg["maNganHang"],
        "tenNganHang": cfg["tenNganHang"],
        "soTaiKhoan": cfg["soTaiKhoan"],
        "tenChuTaiKhoan": cfg["tenChuTaiKhoan"],
        "daCauHinhSepay": cfg["daCauHinhSepay"],
    }


@router.get("/sepay-transactions", dependencies=[Depends(require_roles("admin"))], summary="Lấy lịch sử giao dịch SePay & đối soát đơn hàng cho Admin")
def get_sepay_transactions_for_admin(
    limit: int = 50,
    tx_type: str = "all",
    search: Optional[str] = None,
):
    """
    Gọi SePay API lấy lịch sử giao dịch ngân hàng thực tế của tài khoản đang kết nối
    và tự động đối soát với bảng DonHang trong MySQL.
    """
    cfg = _get_payment_config()
    if not cfg["daCauHinhSepay"]:
        return {
            "daKetNoi": False,
            "tenNganHang": cfg["tenNganHang"],
            "soTaiKhoan": cfg["soTaiKhoan"],
            "tenChuTaiKhoan": cfg["tenChuTaiKhoan"],
            "loi": "Chưa cấu hình SEPAY_API_TOKEN trong file .env",
            "tongQuan": {"tongSoGiaoDich": 0, "tongTienVao": 0, "tongTienRa": 0, "soDonKhop": 0, "soDonChoQr": 0},
            "donChoQr": [],
            "giaoDich": [],
        }

    safe_limit = max(1, min(int(limit or 50), 100))
    try:
        raw_txs = _fetch_sepay_transactions(cfg, limit=safe_limit)
    except urllib.error.HTTPError as http_err:
        return {
            "daKetNoi": False,
            "tenNganHang": cfg["tenNganHang"],
            "soTaiKhoan": cfg["soTaiKhoan"],
            "tenChuTaiKhoan": cfg["tenChuTaiKhoan"],
            "loi": f"SePay API trả về lỗi HTTP {http_err.code}",
            "tongQuan": {"tongSoGiaoDich": 0, "tongTienVao": 0, "tongTienRa": 0, "soDonKhop": 0, "soDonChoQr": 0},
            "donChoQr": [],
            "giaoDich": [],
        }
    except Exception as exc:
        return {
            "daKetNoi": False,
            "tenNganHang": cfg["tenNganHang"],
            "soTaiKhoan": cfg["soTaiKhoan"],
            "tenChuTaiKhoan": cfg["tenChuTaiKhoan"],
            "loi": f"Không thể kết nối SePay API: {str(exc)}",
            "tongQuan": {"tongSoGiaoDich": 0, "tongTienVao": 0, "tongTienRa": 0, "soDonKhop": 0, "soDonChoQr": 0},
            "donChoQr": [],
            "giaoDich": [],
        }

    all_orders = db.get_all_orders()
    orders_by_code = {str(o["maDonHang"]).upper(): o for o in all_orders}
    orders_by_compact = {_normalize_code(o["maDonHang"]): o for o in all_orders}
    orders_by_num = {int(o["maDonHangSo"]): o for o in all_orders if o.get("maDonHangSo") is not None}

    items: List[Dict[str, Any]] = []
    total_in = 0
    total_out = 0
    matched_count = 0
    search_clean = (search or "").strip().lower()

    for tx in raw_txs:
        amount_in = int(float(tx.get("amount_in") or 0))
        amount_out = int(float(tx.get("amount_out") or 0))
        is_in = amount_in > 0
        tx_dir = "in" if is_in else "out"

        if tx_type == "in" and not is_in:
            continue
        if tx_type == "out" and is_in:
            continue

        content = str(tx.get("transaction_content") or "")
        ref_no = str(tx.get("reference_number") or tx.get("id") or "")
        tx_date = str(tx.get("transaction_date") or "")

        if search_clean:
            haystack = f"{content} {ref_no} {tx_date}".lower()
            if search_clean not in haystack:
                continue

        matched_order = None
        m = re.search(r"DH[\s\-]?(\d+)(?!\d)", content, flags=re.IGNORECASE)
        if m:
            raw_digits = m.group(1)
            matched_order = orders_by_num.get(int(raw_digits)) or orders_by_code.get(f"DH-{raw_digits}")

        if is_in:
            total_in += amount_in
        else:
            total_out += amount_out
        if matched_order:
            matched_count += 1

        items.append({
            "maGiaoDich": tx.get("id"),
            "tenNganHang": tx.get("bank_brand_name") or cfg["tenNganHang"],
            "soTaiKhoan": tx.get("account_number") or cfg["soTaiKhoan"],
            "ngayGiaoDich": tx_date,
            "soTienVao": amount_in,
            "soTienRa": amount_out,
            "loaiGiaoDich": tx_dir,
            "noiDung": content,
            "maThamChieu": ref_no,
            "soDuLuyKe": int(float(tx.get("accumulated") or 0)) if tx.get("accumulated") is not None else None,
            "maDonKhop": matched_order["maDonHang"] if matched_order else None,
            "trangThaiDonKhop": matched_order["trangThai"] if matched_order else None,
            "daThanhToanDonKhop": bool(matched_order.get("daXacNhanThanhToan")) if matched_order else False,
            "tongTienDonKhop": matched_order["tongTien"] if matched_order else None,
            "tenKhachDonKhop": matched_order["tenNguoiNhan"] if matched_order else None,
        })

    pending_qr_orders = [
        {
            "maDonHang": o["maDonHang"],
            "tenNguoiNhan": o.get("tenNguoiNhan") or "",
            "soDienThoai": o.get("soDienThoai") or "",
            "tongTien": int(o.get("tongTien") or 0),
            "ngayDat": o.get("ngayDat") or "",
            "trangThai": o.get("trangThai") or "Chờ xử lý",
            "noiDungChuyenKhoan": _build_transfer_content(o["maDonHang"]),
        }
        for o in all_orders
        if (o.get("phuongThucThanhToan") or "").strip().upper() in ("CHUYENKHOAN", "BANK_QR", "VIETQR", "MOMO", "VNPAY")
        and o.get("trangThai") != "Đã hủy"
        and not bool(o.get("daXacNhanThanhToan"))
    ]

    return {
        "daKetNoi": True,
        "tenNganHang": cfg["tenNganHang"],
        "soTaiKhoan": cfg["soTaiKhoan"],
        "tenChuTaiKhoan": cfg["tenChuTaiKhoan"],
        "tongQuan": {
            "tongSoGiaoDich": len(items),
            "tongTienVao": total_in,
            "tongTienRa": total_out,
            "soDonKhop": matched_count,
            "soDonChoQr": len(pending_qr_orders),
        },
        "donChoQr": pending_qr_orders,
        "giaoDich": items,
    }


@router.post("/create-qr", status_code=status.HTTP_201_CREATED, summary="Tạo đơn hàng và sinh mã VietQR động")
def create_vietqr_order(order_data: OrderCreate, current_user: dict = Depends(get_current_user)):
    """
    Tạo đơn hàng ở trạng thái Chờ thanh toán (ChoThanhToan) trong MySQL
    và sinh mã VietQR động (quét được bằng mọi app ngân hàng hỗ trợ VietQR).
    """
    cfg = _get_payment_config()
    order_data.phuongThucThanhToan = "ChuyenKhoan"
    try:
        order = db.create_order(order_data, customer_id=int(current_user["maNguoiDung"]))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Không thể tạo đơn hàng thanh toán QR: {str(exc)}")

    transfer_content = _build_transfer_content(order.maDonHang)
    qr_url = _build_vietqr_url(cfg, order.tongTien, transfer_content)

    return {
        "donHang": order.model_dump(),
        "thanhToan": {
            "maDonHang": order.maDonHang,
            "soTien": order.tongTien,
            "noiDungChuyenKhoan": transfer_content,
            "maNganHang": cfg["maNganHang"],
            "tenNganHang": cfg["tenNganHang"],
            "soTaiKhoan": cfg["soTaiKhoan"],
            "tenChuTaiKhoan": cfg["tenChuTaiKhoan"],
            "duongDanQr": qr_url,
            "daCauHinhSepay": cfg["daCauHinhSepay"],
        },
    }


def _ensure_order_owner_or_staff(order: dict, current_user: dict) -> None:
    if current_user.get("vaiTro") not in ("admin", "sales") and int(order.get("maNguoiDung") or 0) != int(current_user["maNguoiDung"]):
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập giao dịch đơn hàng của người khác!")


@router.get("/{order_id}/check", summary="Tự động kiểm tra giao dịch chuyển khoản qua SePay API")
def check_payment_status(order_id: str, current_user: dict = Depends(get_current_user)):
    """
    Kiểm tra xem đơn hàng đã được thanh toán chưa:
    1. Nếu MySQL đã ở trạng thái đã thanh toán -> trả về daThanhToan=True ngay.
    2. Nếu đang Chờ thanh toán -> gọi SePay API tra cứu giao dịch nhận tiền khớp số tiền & nội dung.
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    _ensure_order_owner_or_staff(order, current_user)

    if order["trangThai"] == "Đã hủy":
        return {
            "daThanhToan": False,
            "daHuy": True,
            "donHang": order,
            "message": "Đơn hàng đã bị hủy.",
        }

    if order.get("daXacNhanThanhToan"):
        return {
            "daThanhToan": True,
            "donHang": order,
            "nguonXacNhan": "database",
            "message": "Đơn hàng đã được thanh toán thành công!",
        }

    cfg = _get_payment_config()
    if not cfg["daCauHinhSepay"]:
        return {
            "daThanhToan": False,
            "donHang": order,
            "daCauHinhSepay": False,
            "message": "Chưa cấu hình SEPAY_API_TOKEN trong file .env",
        }

    expected_content = _build_transfer_content(order["maDonHang"])
    expected_amount = int(order["tongTien"])
    order_created_raw = order.get("ngayDatGoc") or order.get("ngayDat")
    order_db_id = order.get("maDonHangSo")

    try:
        transactions = _fetch_sepay_transactions(cfg, limit=50)
    except urllib.error.HTTPError as http_err:
        return {
            "daThanhToan": False,
            "donHang": order,
            "loiSepay": f"SePay HTTP {http_err.code}",
            "message": "Đang kết nối lại tới SePay để kiểm tra giao dịch...",
        }
    except Exception as exc:
        return {
            "daThanhToan": False,
            "donHang": order,
            "loiSepay": str(exc),
            "message": "Tạm thời chưa gọi được SePay, hệ thống sẽ tự thử lại...",
        }

    for tx in transactions:
        amount_in = float(tx.get("amount_in") or 0)
        tx_content = str(tx.get("transaction_content") or "")
        tx_date = str(tx.get("transaction_date") or "")
        tx_ref = str(tx.get("reference_number") or tx.get("id") or "")

        if amount_in < expected_amount:
            continue
        if not _matches_order_transfer_content(tx_content, order["maDonHang"], order_db_id=order_db_id):
            continue
        # Bắt buộc giao dịch phải xảy ra SAU khi tạo đơn hàng (chặn khớp nhầm giao dịch cũ từ ngày trước / DB cũ)
        if not _is_tx_after_order(tx_date, order_created_raw):
            continue
        # Chặn dùng lại 1 mã tham chiếu giao dịch cho nhiều đơn hàng
        if tx_ref and db.is_tx_ref_used(tx_ref, exclude_order_id=order_db_id):
            continue

        updated = db.mark_order_paid(order["maDonHang"], tx_ref=tx_ref, amount=int(amount_in))
        realtime_bus.publish(["orders", "plants", "inventory", "analytics"], source="sepay_check")
        return {
            "daThanhToan": True,
            "donHang": updated or order,
            "nguonXacNhan": "sepay",
            "giaoDich": {
                "maGiaoDich": tx.get("id"),
                "maThamChieu": tx_ref,
                "soTienVao": int(amount_in),
                "noiDung": tx_content,
                "ngayGiaoDich": tx_date,
            },
            "message": f"Đã nhận {int(amount_in):,}đ qua {cfg['tenNganHang']}! Thanh toán thành công.",
        }

    return {
        "daThanhToan": False,
        "donHang": order,
        "soGiaoDichDaKiemTra": len(transactions),
        "noiDungCanKhop": expected_content,
        "soTienCanKhop": expected_amount,
        "message": "Đang chờ nhận tiền từ TPBank / MoMo...",
    }


@router.post("/sepay-webhook", summary="Nhận Webhook tự động từ SePay (khi deploy online)")
async def sepay_webhook(request: Request):
    """Endpoint dự phòng khi bạn triển khai web lên internet và cấu hình Webhook trên SePay."""
    webhook_secret = (os.getenv("SEPAY_WEBHOOK_API_KEY") or os.getenv("SEPAY_WEBHOOK_SECRET") or "").strip()
    if webhook_secret:
        auth_hdr = (request.headers.get("Authorization") or "").strip()
        provided = re.sub(r"^(Apikey|Bearer)\s+", "", auth_hdr, flags=re.I).strip()
        if provided != webhook_secret:
            raise HTTPException(status_code=401, detail="Unauthorized SePay webhook signature")
    body = await request.json()
    transfer_type = str(body.get("transferType") or "in").lower()
    if transfer_type != "in":
        return {"success": True, "boQua": True}

    amount = int(float(body.get("transferAmount") or 0))
    content = str(body.get("content") or "")
    ref_code = str(body.get("referenceCode") or body.get("id") or "")
    tx_date = str(body.get("transactionDate") or "")

    match = re.search(r"DH[\s\-]?(\d+)(?!\d)", content, flags=re.IGNORECASE)
    if not match:
        return {"success": True, "daKhop": False, "message": "Không tìm thấy mã đơn hàng trong nội dung"}
    order_id = f"DH-{int(match.group(1))}"
    order = db.get_order(order_id)
    if not order:
        return {"success": True, "daKhop": False, "message": f"Không tìm thấy đơn {order_id}"}

    if order.get("trangThai") == "Đã hủy":
        return {"success": True, "daKhop": False, "message": f"Đơn {order_id} đã bị hủy"}

    if tx_date and not _is_tx_after_order(tx_date, order.get("ngayDatGoc") or order.get("ngayDat")):
        return {"success": True, "daKhop": False, "message": "Giao dịch diễn ra trước thời điểm tạo đơn hàng"}

    if ref_code and db.is_tx_ref_used(ref_code, exclude_order_id=order.get("maDonHangSo")):
        return {"success": True, "daKhop": False, "message": "Mã tham chiếu giao dịch đã được sử dụng cho đơn khác"}

    if amount >= int(order["tongTien"]):
        updated = db.mark_order_paid(order_id, tx_ref=ref_code, amount=amount)
        return {"success": True, "daKhop": True, "maDonHang": order_id, "donHang": updated}

    return {"success": True, "daKhop": False, "message": "Số tiền chuyển nhỏ hơn tổng đơn hàng"}


@router.post("/{order_id}/confirm-manual", summary="Xác nhận nhận tiền: COD (NV Bán hàng/Admin) hoặc đối soát QR SePay (chỉ Admin)")
def confirm_payment_manual(
    order_id: str,
    actor_id: Optional[int] = Query(None, description="(Không còn dùng trực tiếp, ưu tiên JWT hiện tại)"),
    tx_ref: Optional[str] = Query(None, description="Mã tham chiếu giao dịch SePay (nếu Admin đối soát)"),
    current_user: dict = Depends(require_roles("sales", "admin")),
):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    if order.get("trangThai") == "Đã hủy":
        raise HTTPException(status_code=400, detail="Đơn hàng đã bị hủy, không thể xác nhận thanh toán!")

    is_cod = (order.get("phuongThucThanhToan") or "COD").strip().upper() == "COD"
    actor_role = str(current_user.get("vaiTro") or "")

    if not is_cod and actor_role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Nhân viên bán hàng không được phép xác nhận thủ công đơn chuyển khoản QR! Vui lòng chờ SePay tự động xác nhận hoặc liên hệ Quản trị viên đối soát trên lịch sử giao dịch SePay.",
        )

    clean_ref = (tx_ref or "").strip()
    ref_to_save = "COD_CONFIRMED" if is_cod else (clean_ref or "ADMIN_SEPAY")
    updated = db.mark_order_paid(order["maDonHang"], tx_ref=ref_to_save, amount=int(order["tongTien"]))
    msg = (
        f"Đã xác nhận đã nhận tiền COD cho đơn #{order['maDonHang']}! Bây giờ bạn có thể chuyển đơn sang 'Giao thành công'."
        if is_cod
        else f"Quản trị viên đã đối soát SePay và chuyển đơn #{order['maDonHang']} sang 'Đã thanh toán - Chờ xử lý'!"
    )
    return {
        "daThanhToan": True,
        "donHang": updated,
        "nguonXacNhan": "manual_cod" if is_cod else "admin_sepay_reconcile",
        "message": msg,
    }


@router.post("/{order_id}/cancel", summary="Hủy đơn đang chờ thanh toán QR và hoàn tồn kho")
def cancel_pending_qr_order(order_id: str, current_user: dict = Depends(get_current_user)):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    _ensure_order_owner_or_staff(order, current_user)
    if order.get("daXacNhanThanhToan") or order["trangThai"] not in ("Chờ xử lý", "Chờ thanh toán", "ChoThanhToan", "ChoXacNhan"):
        return {"daHuy": False, "donHang": order, "message": "Đơn hàng không còn ở trạng thái chờ thanh toán"}
    updated = db.cancel_pending_payment_order(order["maDonHang"])
    return {
        "daHuy": True,
        "donHang": updated,
        "message": f"Đã hủy giao dịch đơn #{order['maDonHang']} và giữ nguyên giỏ hàng của bạn.",
    }
