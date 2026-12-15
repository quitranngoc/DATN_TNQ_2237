from backend.repositories.base_repository import *  # noqa: F401, F403


class ReportRepository:
    """Thống kê tồn kho theo giống cây và báo cáo doanh thu tổng hợp."""

    def get_inventory(self) -> List[Dict]:
        products = self.get_all_products()
        result = []
        for p in products:
            stock = int(p.get("soLuongTon") or 0)
            st = "ConHang"
            if stock <= 0:
                st = "HetHang"
            elif stock < 20:
                st = "SapHet"
            result.append({
                "maGiongCay": p["maGiongCay"],
                "tenGiongCay": p["tenGiongCay"],
                "soLuongTon": stock,
                "tonKhoAnToan": 15,
                "donVi": p["donVi"],
                "trangThai": st,
            })
        return result


    # ================= BÁO CÁO DOANH THU (1-1 Tiếng Việt) =================
    def get_revenue_report(self) -> Dict:
        all_orders = self.get_all_orders()

        valid_orders = [o for o in all_orders if o["trangThai"] != "Đã hủy"]
        completed_list = [o for o in all_orders if o["trangThai"] == "Giao thành công"]
        cancelled_list = [o for o in all_orders if o["trangThai"] == "Đã hủy"]
        processing_list = [o for o in valid_orders if o["trangThai"] != "Giao thành công"]

        # Doanh thu thực nhận = đơn Giao thành công + đơn đã thanh toán VietQR / đã nhận COD (không hủy)
        confirmed_revenue = sum(
            int(o.get("tongTien") or 0)
            for o in valid_orders
            if o["trangThai"] == "Giao thành công" or bool(o.get("daThanhToan"))
        )
        total_revenue = sum(int(o.get("tongTien") or 0) for o in valid_orders)
        pending_revenue = max(0, total_revenue - confirmed_revenue)
        cancelled_revenue = sum(int(o.get("tongTien") or 0) for o in cancelled_list)

        # Thống kê theo trạng thái
        status_map: Dict[str, Dict[str, Any]] = {}
        for o in all_orders:
            st = o.get("trangThai") or "Khác"
            entry = status_map.setdefault(st, {"trangThai": st, "soDon": 0, "doanhThu": 0})
            entry["soDon"] += 1
            entry["doanhThu"] += int(o.get("tongTien") or 0)
        status_order = ["Giao thành công", "Đang vận chuyển", "Chờ xử lý", "Đã hủy"]
        status_breakdown = sorted(
            status_map.values(),
            key=lambda x: status_order.index(x["trangThai"]) if x["trangThai"] in status_order else 99,
        )

        # Thống kê theo phương thức thanh toán (trên các đơn không hủy)
        pm_map: Dict[str, Dict[str, Any]] = {}
        for o in valid_orders:
            pm = (o.get("phuongThucThanhToan") or "COD").upper()
            label = "Chuyển khoản VietQR" if pm in ("CHUYENKHOAN", "VIETQR", "BANK", "CK") else "Thanh toán khi nhận hàng (COD)"
            entry = pm_map.setdefault(label, {"phuongThuc": label, "soDon": 0, "doanhThu": 0})
            entry["soDon"] += 1
            entry["doanhThu"] += int(o.get("tongTien") or 0)
        payment_breakdown = list(pm_map.values())

        with db_cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM NguoiDung WHERE vaiTro = 'KhachHang'")
            customer_count = int(cur.fetchone()["cnt"] or 0)
            cur.execute("SELECT COUNT(*) AS cnt FROM NguoiDung")
            total_users = int(cur.fetchone()["cnt"] or 0)
            cur.execute(
                """
                SELECT COALESCE(SUM(ct.soLuong), 0) AS total_sold
                FROM ChiTietDonHang ct
                JOIN DonHang dh ON ct.maDonHang = dh.maDonHang
                WHERE dh.trangThai <> 'DaHuy'
                """
            )
            total_sold_qty = int(cur.fetchone()["total_sold"] or 0)
            cur.execute(
                """
                SELECT g.maGiongCay AS maGiongCay,
                       g.tenGiongCay AS tenGiongCay,
                       COALESCE(SUM(ct.soLuong), 0) AS soLuongBan,
                       COALESCE(SUM(ct.soLuong * ct.donGia), 0) AS doanhThu
                FROM ChiTietDonHang ct
                JOIN GiongTrong gt ON ct.maGiongTrong = gt.maGiongTrong
                JOIN GiongCay g ON gt.maGiongCay = g.maGiongCay
                JOIN DonHang dh ON ct.maDonHang = dh.maDonHang
                WHERE dh.trangThai <> 'DaHuy'
                GROUP BY g.maGiongCay, g.tenGiongCay
                ORDER BY soLuongBan DESC, doanhThu DESC
                LIMIT 5
                """
            )
            top_rows = cur.fetchall()

        top_products = [
            {
                "maGiongCay": int(r["maGiongCay"]),
                "tenGiongCay": r["tenGiongCay"],
                "soLuongBan": int(r["soLuongBan"]),
                "doanhThu": int(float(r["doanhThu"])),
            }
            for r in top_rows
        ]
        return {
            "tongDoanhThu": total_revenue,
            "doanhThuThucNhan": confirmed_revenue,
            "doanhThuChoThu": pending_revenue,
            "doanhThuDaHuy": cancelled_revenue,
            "tongDonHang": len(all_orders),
            "donHoanThanh": len(completed_list),
            "donDangXuLy": len(processing_list),
            "donDaHuy": len(cancelled_list),
            "tongKhachHang": customer_count,
            "tongNguoiDung": total_users,
            "tongSoLuongDaBan": total_sold_qty,
            "sanPhamBanChay": top_products,
            "thongKeTrangThai": status_breakdown,
            "thongKeThanhToan": payment_breakdown,
            "donHangGanDay": all_orders[:8],
        }

