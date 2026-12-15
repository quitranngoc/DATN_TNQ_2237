import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Query, Request, status

from backend.database import db
from backend.models import OrderCreate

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
        "bankId": bank_id,
        "bankName": bank_name,
        "accountNo": account_no,
        "accountName": account_name,
        "apiToken": api_token,
        "sepayConfigured": bool(api_token),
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


def _matches_order_transfer_content(tx_content: str, order_id: str) -> bool:
    """So khớp chính xác mã đơn trong nội dung chuyển khoản (tránh DH1 khớp nhầm DH12)."""
    digits = re.sub(r"\D", "", str(order_id))
    content_up = (tx_content or "").upper()
    if digits:
        pattern = rf"HOANONG[\s\-_]*DH[\s\-_]*0*{int(digits)}(?!\d)"
        return re.search(pattern, content_up) is not None
    expected_norm = _normalize_code(_build_transfer_content(order_id))
    return expected_norm in _normalize_code(content_up)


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
    digits = re.sub(r"\D", "", str(order_id))
    return f"HOANONG DH{digits}" if digits else f"HOANONG {order_id}"


def _build_vietqr_url(cfg: Dict[str, Any], amount: int, transfer_content: str) -> str:
    params = urllib.parse.urlencode({
        "amount": max(0, int(amount)),
        "addInfo": transfer_content,
        "accountName": cfg["accountName"],
    })
    return f"https://img.vietqr.io/image/{cfg['bankId']}-{cfg['accountNo']}-compact2.png?{params}"


def _fetch_sepay_transactions(cfg: Dict[str, Any], limit: int = 20) -> List[Dict[str, Any]]:
    token = cfg.get("apiToken") or ""
    if not token:
        return []
    query = urllib.parse.urlencode({
        "account_number": cfg["accountNo"],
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
        "bankId": cfg["bankId"],
        "bankName": cfg["bankName"],
        "accountNo": cfg["accountNo"],
        "accountName": cfg["accountName"],
        "sepayConfigured": cfg["sepayConfigured"],
    }


@router.get("/sepay-transactions", summary="Lấy lịch sử giao dịch SePay & đối soát đơn hàng cho Admin")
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
    if not cfg["sepayConfigured"]:
        return {
            "connected": False,
            "bankName": cfg["bankName"],
            "accountNo": cfg["accountNo"],
            "accountName": cfg["accountName"],
            "error": "Chưa cấu hình SEPAY_API_TOKEN trong file .env",
            "summary": {"totalCount": 0, "totalIn": 0, "totalOut": 0, "matchedCount": 0},
            "transactions": [],
        }

    safe_limit = max(1, min(int(limit or 50), 100))
    try:
        raw_txs = _fetch_sepay_transactions(cfg, limit=safe_limit)
    except urllib.error.HTTPError as http_err:
        return {
            "connected": False,
            "bankName": cfg["bankName"],
            "accountNo": cfg["accountNo"],
            "accountName": cfg["accountName"],
            "error": f"SePay API trả về lỗi HTTP {http_err.code}",
            "summary": {"totalCount": 0, "totalIn": 0, "totalOut": 0, "matchedCount": 0},
            "transactions": [],
        }
    except Exception as exc:
        return {
            "connected": False,
            "bankName": cfg["bankName"],
            "accountNo": cfg["accountNo"],
            "accountName": cfg["accountName"],
            "error": f"Không thể kết nối SePay API: {str(exc)}",
            "summary": {"totalCount": 0, "totalIn": 0, "totalOut": 0, "matchedCount": 0},
            "transactions": [],
        }

    # Lấy toàn bộ đơn hàng trong MySQL để tự động đối soát theo mã DH...
    all_orders = db.get_all_orders()
    orders_by_id = {str(o["maDonHang"]).upper(): o for o in all_orders}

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

        # Tự động đối soát xem nội dung chuyển khoản có chứa mã đơn DH<số>
        matched_order = None
        m = re.search(r"DH[\s\-]?(\d+)", content, flags=re.IGNORECASE)
        if m:
            candidate_id = f"DH-{int(m.group(1))}"
            matched_order = orders_by_id.get(candidate_id)

        if is_in:
            total_in += amount_in
        else:
            total_out += amount_out
        if matched_order:
            matched_count += 1

        items.append({
            "id": tx.get("id"),
            "bankBrandName": tx.get("bank_brand_name") or cfg["bankName"],
            "accountNumber": tx.get("account_number") or cfg["accountNo"],
            "transactionDate": tx_date,
            "amountIn": amount_in,
            "amountOut": amount_out,
            "direction": tx_dir,
            "content": content,
            "referenceNumber": ref_no,
            "accumulated": int(float(tx.get("accumulated") or 0)) if tx.get("accumulated") is not None else None,
            "matchedOrderId": matched_order["maDonHang"] if matched_order else None,
            "matchedOrderStatus": matched_order["trangThai"] if matched_order else None,
            "matchedOrderPaid": bool(matched_order.get("daXacNhanThanhToan")) if matched_order else False,
            "matchedOrderTotal": matched_order["tongTien"] if matched_order else None,
            "matchedCustomerName": matched_order["tenNguoiNhan"] if matched_order else None,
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
        "connected": True,
        "bankName": cfg["bankName"],
        "accountNo": cfg["accountNo"],
        "accountName": cfg["accountName"],
        "summary": {
            "totalCount": len(items),
            "totalIn": total_in,
            "totalOut": total_out,
            "matchedCount": matched_count,
            "pendingQrCount": len(pending_qr_orders),
        },
        "pendingQrOrders": pending_qr_orders,
        "transactions": items,
    }


@router.post("/create-qr", status_code=status.HTTP_201_CREATED, summary="Tạo đơn hàng và sinh mã VietQR động")
def create_vietqr_order(order_data: OrderCreate):
    """
    Tạo đơn hàng ở trạng thái Chờ thanh toán (ChoThanhToan) trong MySQL
    và sinh mã VietQR động (quét được bằng App MoMo và mọi app ngân hàng).
    """
    cfg = _get_payment_config()
    order_data.phuongThucThanhToan = "ChuyenKhoan"
    try:
        order = db.create_order(order_data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Không thể tạo đơn hàng thanh toán QR: {str(exc)}")

    transfer_content = _build_transfer_content(order.maDonHang)
    qr_url = _build_vietqr_url(cfg, order.tongTien, transfer_content)

    return {
        "order": order.model_dump(),
        "payment": {
            "maDonHang": order.maDonHang,
            "soTien": order.tongTien,
            "noiDungChuyenKhoan": transfer_content,
            "bankId": cfg["bankId"],
            "bankName": cfg["bankName"],
            "accountNo": cfg["accountNo"],
            "accountName": cfg["accountName"],
            "qrUrl": qr_url,
            "sepayConfigured": cfg["sepayConfigured"],
        },
    }


@router.get("/{order_id}/check", summary="Tự động kiểm tra giao dịch chuyển khoản qua SePay API")
def check_payment_status(order_id: str):
    """
    Kiểm tra xem đơn hàng đã được thanh toán chưa:
    1. Nếu MySQL đã ở trạng thái đã thanh toán -> trả về paid=True ngay.
    2. Nếu đang Chờ thanh toán -> gọi SePay API tra cứu giao dịch nhận tiền khớp số tiền & nội dung.
    """
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")

    if order["trangThai"] == "Đã hủy":
        return {
            "paid": False,
            "cancelled": True,
            "order": order,
            "message": "Đơn hàng đã bị hủy.",
        }

    if order.get("daXacNhanThanhToan"):
        return {
            "paid": True,
            "order": order,
            "source": "database",
            "message": "Đơn hàng đã được thanh toán thành công!",
        }

    cfg = _get_payment_config()
    if not cfg["sepayConfigured"]:
        return {
            "paid": False,
            "order": order,
            "sepayConfigured": False,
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
            "paid": False,
            "order": order,
            "sepayError": f"SePay HTTP {http_err.code}",
            "message": "Đang kết nối lại tới SePay để kiểm tra giao dịch...",
        }
    except Exception as exc:
        return {
            "paid": False,
            "order": order,
            "sepayError": str(exc),
            "message": "Tạm thời chưa gọi được SePay, hệ thống sẽ tự thử lại...",
        }

    for tx in transactions:
        amount_in = float(tx.get("amount_in") or 0)
        tx_content = str(tx.get("transaction_content") or "")
        tx_date = str(tx.get("transaction_date") or "")
        tx_ref = str(tx.get("reference_number") or tx.get("id") or "")

        if amount_in < expected_amount:
            continue
        if not _matches_order_transfer_content(tx_content, order["maDonHang"]):
            continue
        # Bắt buộc giao dịch phải xảy ra SAU khi tạo đơn hàng (chặn khớp nhầm giao dịch cũ từ ngày trước / DB cũ)
        if not _is_tx_after_order(tx_date, order_created_raw):
            continue
        # Chặn dùng lại 1 mã tham chiếu giao dịch cho nhiều đơn hàng
        if tx_ref and db.is_tx_ref_used(tx_ref, exclude_order_id=order_db_id):
            continue

        updated = db.mark_order_paid(order["maDonHang"], tx_ref=tx_ref, amount=int(amount_in))
        return {
            "paid": True,
            "order": updated or order,
            "source": "sepay",
            "transaction": {
                "id": tx.get("id"),
                "referenceNumber": tx_ref,
                "amountIn": int(amount_in),
                "content": tx_content,
                "transactionDate": tx_date,
            },
            "message": f"Đã nhận {int(amount_in):,}đ qua {cfg['bankName']}! Thanh toán thành công.",
        }

    return {
        "paid": False,
        "order": order,
        "checkedCount": len(transactions),
        "expectedContent": expected_content,
        "expectedAmount": expected_amount,
        "message": "Đang chờ nhận tiền từ TPBank / MoMo...",
    }


@router.post("/sepay-webhook", summary="Nhận Webhook tự động từ SePay (khi deploy online)")
async def sepay_webhook(request: Request):
    """Endpoint dự phòng khi bạn triển khai web lên internet và cấu hình Webhook trên SePay."""
    body = await request.json()
    transfer_type = str(body.get("transferType") or "in").lower()
    if transfer_type != "in":
        return {"success": True, "ignored": True}

    amount = int(float(body.get("transferAmount") or 0))
    content = str(body.get("content") or "")
    ref_code = str(body.get("referenceCode") or body.get("id") or "")
    tx_date = str(body.get("transactionDate") or "")

    match = re.search(r"DH[\s\-]?(\d+)(?!\d)", content, flags=re.IGNORECASE)
    if not match:
        return {"success": True, "matched": False, "message": "Không tìm thấy mã đơn hàng trong nội dung"}

    order_id = f"DH-{int(match.group(1))}"
    order = db.get_order(order_id)
    if not order:
        return {"success": True, "matched": False, "message": f"Không tìm thấy đơn {order_id}"}

    if order.get("trangThai") == "Đã hủy":
        return {"success": True, "matched": False, "message": f"Đơn {order_id} đã bị hủy"}

    if tx_date and not _is_tx_after_order(tx_date, order.get("ngayDatGoc") or order.get("ngayDat")):
        return {"success": True, "matched": False, "message": "Giao dịch diễn ra trước thời điểm tạo đơn hàng"}

    if ref_code and db.is_tx_ref_used(ref_code, exclude_order_id=order.get("maDonHangSo")):
        return {"success": True, "matched": False, "message": "Mã tham chiếu giao dịch đã được sử dụng cho đơn khác"}

    if amount >= int(order["tongTien"]):
        updated = db.mark_order_paid(order_id, tx_ref=ref_code, amount=amount)
        return {"success": True, "matched": True, "maDonHang": order_id, "order": updated}

    return {"success": True, "matched": False, "message": "Số tiền chuyển nhỏ hơn tổng đơn hàng"}


@router.post("/{order_id}/confirm-manual", summary="Xác nhận nhận tiền: COD (NV Bán hàng/Admin) hoặc đối soát QR SePay (chỉ Admin)")
def confirm_payment_manual(
    order_id: str,
    actor_id: Optional[int] = Query(None, description="ID tài khoản thực hiện xác nhận"),
    tx_ref: Optional[str] = Query(None, description="Mã tham chiếu giao dịch SePay (nếu Admin đối soát)"),
):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    if order.get("trangThai") == "Đã hủy":
        raise HTTPException(status_code=400, detail="Đơn hàng đã bị hủy, không thể xác nhận thanh toán!")

    is_cod = (order.get("phuongThucThanhToan") or "COD").strip().upper() == "COD"
    actor = db.get_user_by_id(actor_id) if actor_id is not None else None
    actor_role = (actor.get("vaiTro") if actor else "") or ""

    if not is_cod:
        if actor_role != "admin":
            raise HTTPException(
                status_code=403,
                detail="Nhân viên bán hàng không được phép xác nhận thủ công đơn chuyển khoản QR! Vui lòng chờ SePay tự động xác nhận hoặc liên hệ Quản trị viên đối soát trên lịch sử giao dịch SePay.",
            )
    else:
        if actor is not None and actor_role not in ("admin", "sales"):
            raise HTTPException(
                status_code=403,
                detail="Chỉ Nhân viên bán hàng hoặc Quản trị viên mới có quyền xác nhận đã nhận tiền COD!",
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
        "paid": True,
        "order": updated,
        "source": "manual_cod" if is_cod else "admin_sepay_reconcile",
        "message": msg,
    }


@router.post("/{order_id}/cancel", summary="Hủy đơn đang chờ thanh toán QR và hoàn tồn kho")
def cancel_pending_qr_order(order_id: str):
    order = db.get_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    if order.get("daXacNhanThanhToan") or order["trangThai"] not in ("Chờ xử lý", "Chờ thanh toán", "ChoThanhToan", "ChoXacNhan"):
        return {"cancelled": False, "order": order, "message": "Đơn hàng không còn ở trạng thái chờ thanh toán"}
    updated = db.cancel_pending_payment_order(order["maDonHang"])
    return {
        "cancelled": True,
        "order": updated,
        "message": f"Đã hủy giao dịch đơn #{order['maDonHang']} và giữ nguyên giỏ hàng của bạn.",
    }
