from typing import List
from fastapi import APIRouter, HTTPException, status

from backend.models import ContactRequest, NewsletterRequest
from backend.database import db

router = APIRouter(
    prefix="/api",
    tags=["Liên Hệ & Bản Tin"]
)


@router.post("/contact", summary="Gửi yêu cầu tư vấn nông sản sạch")
def submit_contact(payload: ContactRequest):
    """
    Tiếp nhận thông tin liên hệ và nhu cầu đặt hàng từ khách hàng (gia đình, nhà hàng, đại lý).
    """
    if not payload.name or not payload.phone:
        raise HTTPException(status_code=400, detail="Vui lòng cung cấp đầy đủ họ tên và số điện thoại")

    db.add_contact(payload.model_dump())
    return {
        "success": True,
        "message": f"Cảm ơn {payload.name}! Nông trại HOA NÔNG sẽ liên hệ tư vấn trong 15 phút."
    }


@router.get("/contact", summary="Danh sách yêu cầu tư vấn (Dành cho Quản trị)")
def list_contacts():
    """
    Lấy danh sách các yêu cầu liên hệ tư vấn từ khách hàng.
    """
    return db.contacts


@router.post("/newsletter", summary="Đăng ký nhận bản tin & voucher 50k")
def subscribe_newsletter(payload: NewsletterRequest):
    """
    Khách hàng đăng ký email nhận thực đơn dinh dưỡng định kỳ và nhận mã voucher giảm 50.000đ.
    """
    if not payload.email or "@" not in payload.email:
        raise HTTPException(status_code=400, detail="Địa chỉ email không hợp lệ")

    is_new = db.add_subscriber(payload.email)
    return {
        "success": True,
        "isNew": is_new,
        "message": f"Đăng ký thành công! Mã voucher 50.000đ đã được gửi tới {payload.email}."
    }


@router.get("/newsletter", summary="Danh sách email nhận bản tin (Dành cho Quản trị)")
def list_subscribers():
    """
    Lấy danh sách các email đã đăng ký nhận bản tin của nông trại.
    """
    return db.subscribers
