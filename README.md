# HOA NÔNG SEEDLINGS — Hệ Thống Quản Lý & Thương Mại Điện Tử Cây Giống Chuẩn F1

> Đồ án tốt nghiệp (`DATN_TNQ_2237`) xây dựng nền tảng thương mại điện tử và quản trị trung tâm giống cây trồng **HOA NÔNG SEEDLINGS**, áp dụng kiến trúc **FastAPI Modular Routers**, cơ sở dữ liệu quan hệ **MySQL (`hoanong_erd_2`)**, thanh toán trực tuyến **VietQR + SePay**, và **2 luồng tự động hóa AI** (biên tập tin tức nông nghiệp RSS & nhận diện ảnh cây con / tra cứu thông số nông học Việt Nam).

---

## 1. Tiến Độ Thực Hiện Đồ Án (Milestones)

| Giai đoạn / Nhánh | Hạng mục đã hoàn thành | Trạng thái |
|:---|:---|:---:|
| **`DEMO_1`** | Khởi tạo kiến trúc Modular Routers theo 5 tác nhân, giao diện cửa hàng & Swagger UI | Hoàn thành |
| **`DEMO_2`** | Kết nối MySQL (`hoanong_erd_2`), thanh toán **VietQR + SePay** đối soát tự động, **COD 2 bước**, mở khóa cẩm nang sau khi nhận hàng, phân hệ Nhân viên Bán hàng | Hoàn thành |
| **`UPDATE_3`** | Phân hệ **Nhân viên Canh tác**: quản lý giống cây (`GiongCay`), đợt cây trồng (`GiongTrong` kèm hạn tiêu thụ 1 tháng), cẩm nang (`CamNang` & `ChiTietCamNang`), tải ảnh/video đánh giá thực tế | Hoàn thành |
| **`UPDATE_4`** | Triển khai **2 luồng tự động hóa AI**: (1) Quét RSS báo nông nghiệp Việt Nam + biên tập SEO bằng Gemini AI + lập lịch tự động; (2) Tự động tạo thông số sinh trưởng & cẩm nang 4 bước (Dual-Output) | Hoàn thành |
| **`Develop` + `PR #1`** | Thiết lập quy trình Git nhánh `Develop`, PR template & GitHub Actions CI (`pr-check.yml`); đại tu trang chủ & trang **Chi tiết cây giống toàn màn hình** (có sản phẩm liên quan, bán chạy nhất); chuẩn hóa **7 danh mục giống cây**; bỏ tab tồn kho tay thừa ở NV Bán hàng | Hoàn thành |
| **`Develop` + `PR #2`** | Chuyển nguồn dữ liệu cây trồng ưu tiên **Việt Nam** (`camnangcaytrong.com` + `khuyennongvn.gov.vn`); thêm **nhận diện ảnh cây con bằng Gemini Vision** (kéo-thả / `Ctrl+V`) & **gợi ý mở rộng toàn bộ cây trồng VN** tự xếp vào danh mục MySQL; giữ cố định **3 thanh đầu trang** xuyên suốt mọi trang, chuẩn hóa UI & đồng bộ khoảng cách 5 phân hệ | Hoàn thành |

---

## 2. Kiến Trúc Tác Nhân & Chức Năng Hệ Thống

```mermaid
flowchart TD
    subgraph ACTORS ["5 Tác Nhân Trong Hệ Thống"]
        A["A) Quản Trị Viên (Admin)"]
        B["B) Khách Hàng (Customer)"]
        C["C) Nhân Viên Bán Hàng (Sales)"]
        D["D) Nhân Viên Canh Tác (Cultivation)"]
        E["E) Khách Vãng Lai (Guest)"]
    end

    subgraph SYSTEM ["Hệ Thống Hoa Nông Seedlings (FastAPI + MySQL + AI)"]
        F1["Người dùng, 7 Danh mục giống, Duyệt tin RSS AI, SePay, Doanh thu"]
        F2["Hồ sơ cá nhân, Mua hàng VietQR/COD 2 bước, Cẩm nang đã mở khóa, Đánh giá ảnh/video"]
        F3["Xử lý đơn hàng, Quản lý Voucher, Phản hồi đánh giá khách hàng"]
        F4["Quản lý Cây giống & Cẩm nang (AI Vision + Nguồn VN), Cập nhật đợt Cây trồng"]
        F5["Đăng ký tài khoản, Tra cứu cây giống, Đọc tin tức & đánh giá công khai"]
    end

    A --> F1
    B --> F2
    C --> F3
    D --> F4
    E --> F5
```

### A) Quản trị viên (Admin)
1. **Quản lý tài khoản người dùng:** Xem danh sách theo vai trò, khóa/mở khóa trạng thái hoạt động.
2. **Quản lý danh mục giống cây (`DanhMucGiongCay`):** Chuẩn hóa 7 danh mục không chồng lấn (*Rau ăn lá, Rau ăn quả, Cây dây leo & Bầu bí dưa, Rau ăn củ, Cây ăn trái, Hoa & Cây cảnh, Gia vị & Thảo mộc*).
3. **Quản trị tin tức & Luồng RSS AI:** Quản lý nguồn RSS báo nông nghiệp Việt Nam, chạy quét thủ công hoặc theo lịch (`scheduler.py`), xem trước toàn màn hình và duyệt đăng bài viết đã biên tập SEO (ẩn thông tin người duyệt ở giao diện công khai).
4. **Cấu hình thanh toán SePay & Báo cáo doanh thu:** Theo dõi doanh thu thực thu (chỉ tính đơn đã hoàn thành/xác nhận), lịch sử đối soát giao dịch SePay, thống kê đơn hàng và top giống cây bán chạy.

### B) Khách hàng (Customer)
1. **Hồ sơ cá nhân:** Cập nhật họ tên, số điện thoại, email, địa chỉ giao hàng mặc định.
2. **Xem chi tiết cây giống toàn màn hình:** Xem thông số sinh trưởng chuẩn nông học (đơn vị chuẩn `Bầu cây chuẩn F1`), đợt thu hoạch hiện tại, cây giống liên quan và top bán chạy.
3. **Đặt hàng & Thanh toán:** Giỏ hàng, áp dụng voucher, chọn **COD (xác nhận 2 bước)** hoặc **Chuyển khoản VietQR 24/7 (SePay tự động kiểm tra)**.
4. **Theo dõi đơn hàng & Mở khóa cẩm nang:** Xác nhận đã nhận hàng để hoàn tất đơn COD và tự động mở khóa cẩm nang trồng trọt chi tiết cho đúng giống cây đã mua.
5. **Đánh giá thực tế:** Chấm 1–5 sao kèm tải lên hình ảnh hoặc video thực tế (`POST /api/uploads/media`).

### C) Nhân viên bán hàng (Sales Staff)
1. **Xử lý & cập nhật trạng thái đơn hàng:** Chuyển trạng thái đơn (*Chờ xác nhận → Đang chuẩn bị → Đang giao → Đã giao / Đã hủy*); tồn kho được đồng bộ tự động theo đợt thu hoạch (`GiongTrong`) của bộ phận Canh tác.
2. **Quản lý thẻ giảm giá (Vouchers):** Tạo mới, chỉnh sửa điều kiện đơn tối thiểu / mức giảm và bật/tắt mã khuyến mãi.
3. **Chăm sóc & phản hồi đánh giá:** Xem toàn bộ đánh giá của khách hàng và gửi phản hồi trực tiếp dưới từng bình luận.

### D) Nhân viên canh tác (Cultivation Staff)
1. **Quản lý Cây giống & Cẩm nang (gộp chung 1 quy trình):**
   - **Nhận diện ảnh cây con bằng AI (`Gemini Vision`):** Chọn ảnh, kéo-thả hoặc dán trực tiếp (`Ctrl+V`) để AI nhận diện loài cây con, tự xếp danh mục và tự điền bản nháp toàn bộ thông số + cẩm nang 4 bước.
   - **Gợi ý mở rộng toàn bộ cây trồng Việt Nam:** Gõ tên tiếng Việt bất kỳ (không giới hạn danh sách cố định), hệ thống gợi ý các giống phổ biến tại VN kèm tên khoa học và danh mục khớp MySQL.
   - **Tra cứu nguồn nông học Việt Nam xem trước (không tự ghi DB):** Ưu tiên `camnangcaytrong.com` + `khuyennongvn.gov.vn` (dự phòng Perenual/GBIF/VN AI) để tổng hợp 11 thông số sinh trưởng và cẩm nang 4 bước (*Chuẩn bị đất & Gieo ươm → Chăm sóc ánh sáng & Tưới nước → Bón phân & Tạo tán → Thu hoạch & Bảo quản*), cho phép kỹ sư rà soát/chỉnh sửa trước khi lưu.
2. **Cập nhật đợt Cây trồng (`GiongTrong`):** Quản lý số lượng thu hoạch/bán theo từng đợt, trạng thái canh tác (*Đang gieo, Đang chăm sóc, Đã thu hoạch, Đang bán, Hết hàng, Hết hạn, Đã hủy*) và cơ chế theo dõi hạn tiêu thụ 1 tháng nội bộ.

### E) Khách vãng lai (Guest)
- Đăng ký tài khoản mới, duyệt danh mục & xem chi tiết cây giống, đọc tin tức nông nghiệp toàn màn hình kèm thanh chuyển bài nhanh, và tham khảo đánh giá từ khách đã mua.

---

## 3. Ma Trận Phân Quyền (RBAC)

| STT | Chức Năng | A) Admin | B) Khách hàng | C) NV Bán hàng | D) NV Canh tác | E) Khách vãng lai |
|:---:|:---|:---:|:---:|:---:|:---:|:---:|
| **1** | Đăng ký tài khoản mới | - | - | - | - | Có |
| **2** | Quản lý người dùng (Khóa/Mở) | Có | - | - | - | - |
| **3** | Cập nhật thông tin cá nhân | Có | Có | Có | Có | - |
| **4** | Xem cây giống, tin tức & đánh giá công khai | Có | Có | Có | Có | Có |
| **5** | Đặt hàng (VietQR/SePay & COD 2 bước) & Voucher | - | Có | - | - | - |
| **6** | Xem lịch sử đơn, xác nhận nhận hàng & mở khóa cẩm nang | - | Có | - | - | - |
| **7** | Đánh giá sản phẩm (kèm ảnh/video) | - | Có | - | - | - |
| **8** | Cập nhật trạng thái đơn hàng & Quản lý Voucher | - | - | Có | - | - |
| **9** | Phản hồi đánh giá khách hàng | - | - | Có | - | - |
| **10**| Quản lý 7 danh mục giống cây (`DanhMucGiongCay`) | Có | - | - | - | - |
| **11**| Quản lý Cây giống & Cẩm nang + AI Vision / Nguồn VN | - | - | - | Có | - |
| **12**| Quản lý & cập nhật đợt Cây trồng (`GiongTrong`) | - | - | - | Có | - |
| **13**| Đăng tin, quét & duyệt tin RSS tự động bằng AI | Có | - | - | - | - |
| **14**| Quản trị SePay & Báo cáo doanh thu | Có | - | - | - | - |

---

## 4. Điểm Nhấn Tự Động Hóa AI & Thanh Toán

### Luồng 1 — Tự động thu thập & biên tập Tin tức Nông nghiệp (`rss_news_service.py` + `scheduler.py`)
- Quét định kỳ RSS từ các nguồn tin nông nghiệp Việt Nam, tự động lọc trùng theo URL/tiêu đề và loại bỏ nội dung ngoài phạm vi.
- Trích xuất toàn văn bài gốc và dùng **Gemini AI** biên tập lại chuẩn SEO tiếng Việt (bảo toàn số liệu/sự thật, trích dẫn rõ nguồn bài gốc).
- Đưa vào hàng chờ kiểm duyệt (`ChoDuyet`) để Quản trị viên đọc duyệt 1-click trên trình đọc toàn màn hình.

### Luồng 2 — Nhận diện Ảnh Cây Con & Tự động hóa Hồ sơ Cây giống (`plant_api_service.py` + `ai_client.py`)
- **Đầu vào linh hoạt:** Thả/dán ảnh cây con (`Gemini Vision`) hoặc gõ trực tiếp tên tiếng Việt bất kỳ kèm gợi ý mở rộng toàn bộ cây trồng VN.
- **Tự xếp danh mục động:** Đọc trực tiếp bảng `DanhMucGiongCay` từ MySQL để phân loại tự động mọi loài cây (kể cả giống ngoài danh sách phổ thông).
- **Nguồn dữ liệu ưu tiên Việt Nam:** Bóc tách nội dung thực tế từ `camnangcaytrong.com` (hồ sơ loài + kỹ thuật canh tác) và API tìm kiếm chính thức của `khuyennongvn.gov.vn` (Trung tâm Khuyến nông Quốc gia); chỉ dự phòng sang Perenual/GBIF/VN AI khi cần.
- **Chế độ Xem trước & Dual-Output:** Trả bản nháp lên form cho nhân viên rà soát trước (không tự ghi DB); khi bấm Lưu mới ghi đồng bộ vào `GiongCay`, `CamNang` và `ChiTietCamNang`.

### Thanh toán VietQR + SePay & COD 2 bước (`payment.py`)
- Tạo mã **VietQR** động theo nội dung chuyển khoản chuẩn hóa và tự động đối soát giao dịch qua API **SePay**.
- Với đơn **COD**, doanh thu và trạng thái hoàn tất chỉ được chốt sau khi hoàn thành quy trình xác nhận giao & khách xác nhận đã nhận hàng.

---

## 5. Cấu Trúc Dự Án

```text
DATN_TNQ_2237/
├── .github/
│   ├── pull_request_template.md    # Mẫu mô tả Pull Request chuẩn
│   └── workflows/
│       └── pr-check.yml            # GitHub Actions CI: chặn .env, py_compile, node --check, kiểm tra <div>
├── backend/
│   ├── __init__.py
│   ├── main.py                     # Khởi tạo FastAPI, CORS, upload ảnh/video, startup scheduler
│   ├── db_mysql.py                 # Kết nối MySQL (PyMySQL + DictCursor) đọc từ .env
│   ├── database.py                 # Facade tổng hợp 6 Repository truy vấn MySQL (hoanong_erd_2)
│   ├── models.py                   # Pydantic Schemas 1-1 Tiếng Việt cho toàn bộ 5 tác nhân & Luồng AI
│   ├── repositories/               # Tách gọn câu SQL theo từng nhóm bảng ERD
│   │   ├── common.py               # Hằng số & hàm chuẩn hóa ngày/ảnh/trạng thái dùng chung
│   │   ├── user_repository.py      # Bảng NguoiDung (đăng nhập, đăng ký, Google OAuth, phân quyền)
│   │   ├── plant_repository.py     # DanhMucGiongCay, GiongCay, GiongTrong, CamNang, ChiTietCamNang
│   │   ├── promotion_repository.py # UuDaiMuaGiong, ChiTietUuDaiMuaGiong, TheGiamGia
│   │   ├── content_repository.py   # BaiViet, DanhGia
│   │   ├── order_repository.py     # DonHang, ChiTietDonHang, DiaChiGiaoHang & trừ/hoàn kho
│   │   └── report_repository.py    # Thống kê tồn kho & báo cáo doanh thu
│   ├── routers/
│   │   ├── auth.py                 # API Xác thực: Đăng nhập, Đăng ký, Google OAuth, OTP Gmail SMTP
│   │   ├── admin.py                # API Tác nhân A: Users, Danh mục, Tin tức, RSS AI, Doanh thu
│   │   ├── customer.py             # API Tác nhân B: Hồ sơ, Đơn cá nhân, Hủy/Nhận hàng, Cẩm nang, Đánh giá
│   │   ├── sales.py                # API Tác nhân C: Đơn hàng, Voucher, Ưu đãi mùa giống, Phản hồi đánh giá
│   │   ├── guides.py               # API Tác nhân D: GiongCay, GiongTrong, CamNang, AI Suggest/Preview/Vision
│   │   ├── guest.py                # API Tác nhân E: Tin tức & Đánh giá công khai
│   │   ├── products.py             # API Gian hàng giống cây, Danh mục & Ưu đãi mùa giống
│   │   ├── orders.py               # API Áp mã giảm giá, Tạo & Tra cứu Đơn hàng
│   │   └── payment.py              # API VietQR, đối soát SePay & xác nhận thủ công (chỉ Admin)
│   └── services/
│       ├── auth_security.py        # PBKDF2-SHA256, Token HMAC, Google ID Token, OTP Gmail SMTP
│       ├── ai_client.py            # Gemini REST Client (Vision, gợi ý cây VN, chuẩn hóa nông học, viết lại SEO)
│       ├── plant_api_service.py    # Crawler nguồn VN (camnangcaytrong + khuyennongvn) + fallback & Dual-Output
│       ├── rss_news_service.py     # Quét RSS nông nghiệp VN, lọc trùng & lưu bài chờ duyệt
│       └── scheduler.py            # Bộ lập lịch nền chạy tự động luồng RSS
├── database/
│   └── schema.sql                  # Lược đồ MySQL (17 bảng 100% Tiếng Việt chuẩn utf8mb4 của hoanong_erd_2)
├── frontend/                       # Toàn bộ giao diện người dùng (HTML, CSS, Ảnh & 10 module JS)
│   ├── index.html                  # Giao diện chính SPA nạp CSS & 10 module JS từ /static/
│   ├── css/
│   │   └── styles.css              # CSS tùy chỉnh giao diện (hiệu ứng slideshow, nhấp nháy ưu đãi, layout)
│   ├── images/                     # Ảnh dùng chung (logo placeholder, avatar)
│   └── js/                         # 10 module JS chia theo 3 nhóm rõ nghĩa
│       ├── core/                   # 1. Nền tảng & Tài khoản
│       │   ├── app_core.js         # Biến trạng thái chung, kết nối API, điều hướng URL, Toast & tiện ích
│       │   └── auth_account.js     # Đăng nhập, Đăng ký, Google OAuth, Quên mật khẩu OTP & Hồ sơ cá nhân
│       ├── store/                  # 2. Gian hàng, Giỏ hàng, Thanh toán & Đọc bài
│       │   ├── product_store.js    # Gian hàng, Bộ lọc, Tìm kiếm, Ưu đãi mùa giống, Yêu thích & Chi tiết cây
│       │   ├── shopping_cart.js    # Giỏ hàng (lưu localStorage theo tài khoản & thao tác ngăn kéo giỏ)
│       │   ├── order_checkout.js   # Mã giảm giá, Thanh toán, Đặt hàng, Đặt lại đơn hủy & VietQR SePay
│       │   └── article_guide_viewer.js # Trình đọc Tin tức toàn màn hình & Cẩm nang canh tác (khóa/mở theo đơn)
│       └── actors/                 # 3. 4 Không gian làm việc theo Tác nhân
│           ├── customer_workspace.js    # Tác nhân B (Khách hàng): Trạng thái đơn, Lịch sử mua & Đánh giá
│           ├── sales_workspace.js       # Tác nhân C (NV Bán hàng): Xử lý đơn, Voucher, Ưu đãi & Phản hồi
│           ├── cultivation_workspace.js # Tác nhân D (NV Trồng trọt): Giống cây & Cẩm nang + AI, Đợt giống trồng
│           └── admin_workspace.js       # Tác nhân A (Admin): Users, Danh mục, Tin RSS, Doanh thu & Đối soát SePay
├── uploads/                        # Lưu trữ ảnh/video tải lên (vườn ươm, giống cây, đánh giá)
├── .env.example                    # Mẫu cấu hình biến môi trường (sao chép thành .env, không chứa key thật)
├── requirements.txt                # Thư viện Python cần thiết
├── run_server.py                   # Script khởi động Uvicorn
├── start.bat                       # Chạy nhanh 1-click trên Windows
└── README.md                       # Tài liệu tổng quan đồ án
```

---

## 6. Các Nhóm API Endpoints Chính

- **Hệ thống & Tải tệp (`main.py`):**
  - `GET /api/health` — Kiểm tra trạng thái máy chủ & kết nối MySQL.
  - `POST /api/uploads/image` | `POST /api/uploads/media` — Tải ảnh (≤ 10MB) / ảnh & video đánh giá (≤ 30MB).
- **Quản trị viên (`admin.py`):**
  - `GET/PUT /api/admin/users...`, `POST/PUT/DELETE /api/admin/categories...`
  - `GET/POST/PUT/DELETE /api/admin/articles...`, duyệt bài & quản lý luồng RSS AI (`/api/admin/rss/...`)
  - `GET /api/admin/reports/revenue`
- **Khách hàng (`customer.py`) & Thanh toán (`payment.py`):**
  - `GET/PUT /api/customer/profile`, `GET/POST /api/customer/orders`, xác nhận đã nhận hàng, `POST /api/customer/reviews`
  - Tạo VietQR & tự động kiểm tra giao dịch SePay (`/api/payment/...`)
- **Nhân viên bán hàng (`sales.py`):**
  - `GET/PUT /api/sales/orders...`, `GET/POST/PUT /api/sales/coupons...`, `GET/POST /api/sales/reviews/{review_id}/reply`
- **Nhân viên canh tác (`guides.py`):**
  - `GET/POST/PUT/DELETE /api/guides/varieties...` — Quản lý giống cây (`GiongCay`) kèm cẩm nang
  - `GET/POST/PUT/DELETE /api/guides/batches...` — Quản lý đợt cây trồng (`GiongTrong`)
  - `GET /api/guides/plant-api/suggest` — Gợi ý mở rộng cây trồng Việt Nam kèm danh mục
  - `POST /api/guides/plant-api/preview` — Tra cứu nguồn VN + AI điền bản nháp xem trước (chưa ghi DB)
  - `POST /api/guides/plant-api/identify-image` — Nhận diện ảnh cây con bằng Gemini Vision & tự điền form
  - `POST /api/guides/varieties/{variety_id}/auto-sync` & `POST /api/guides/varieties/batch-sync`
- **Gian hàng & Khách vãng lai (`products.py`, `guest.py`, `cart.py`, `contact.py`):**
  - `GET /api/products`, `GET /api/products/{id}`, `GET /api/categories`
  - `POST /api/guest/register`, `GET /api/guest/articles`, `GET /api/guest/reviews`, `GET /api/guest/plant-varieties`

---

## 7. Cài Đặt, Cấu Hình & Khởi Chạy

### Bước 1: Cài đặt thư viện Python & Khởi tạo MySQL
```powershell
pip install -r requirements.txt
```
Nhập file [`database/schema.sql`](database/schema.sql) vào MySQL 8 để tạo đầy đủ 15 bảng của cơ sở dữ liệu `hoanong_erd_2`.

### Bước 2: Cấu hình file `.env` tại thư mục gốc (không commit lên Git)
Sao chép [`.env.example`](.env.example) thành `.env` rồi điền mật khẩu MySQL và API key của bạn:
```env
# Cơ sở dữ liệu MySQL
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=hoanong_erd_2

# Google Gemini AI (Biên tập RSS, chuẩn hóa nông học & nhận diện ảnh cây con)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

# Dự phòng quốc tế (tùy chọn)
PERENUAL_API_KEY=

# Thanh toán SePay / VietQR (tùy chọn)
SEPAY_API_TOKEN=
```

### Bước 3: Khởi động máy chủ
- **Cách 1 (1-Click trên Windows):** Nhấp đúp [`start.bat`](start.bat).
- **Cách 2 (Terminal / PowerShell):**
  ```powershell
  python run_server.py
  ```

### Địa chỉ truy cập sau khi chạy
- **Giao diện Web:** [http://127.0.0.1:8000](http://127.0.0.1:8000)
- **Swagger UI (API Docs):** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)

---

## 8. Quy Trình Phát Triển Git & Kiểm Tra Tự Động (CI)

- Nhánh tích hợp chính: **`Develop`** (không push trực tiếp vào `Develop`).
- Mỗi tính năng hoặc bản sửa lỗi được tách nhánh mới dạng `feat/...` hoặc `fix/...` từ `Develop` và mở Pull Request về `Develop`.
- Mọi Pull Request đều được kiểm tra tự động qua GitHub Actions ([`.github/workflows/pr-check.yml`](.github/workflows/pr-check.yml)):
  1. Đảm bảo tệp `.env` không bị commit lên Git.
  2. Kiểm tra cú pháp toàn bộ mã nguồn Python trong `backend/` (`py_compile`).
  3. Kiểm tra cú pháp JavaScript inline (`node --check`) và cân bằng thẻ `<div>` (`depth = 0`) trong `index.html`.
