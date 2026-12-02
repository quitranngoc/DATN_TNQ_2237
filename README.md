# 🌱 HOA NÔNG SEEDLINGS - Hệ Thống Quản Lý Cây Giống Chuẩn F1

> Hệ thống website thương mại điện tử và quản lý giống cây trồng chuyên nghiệp cho **Trung Tâm Giống Cây Trồng HOA NÔNG SEEDLINGS**, được thiết kế theo kiến trúc **Modular Routers Architecture** kết hợp phân quyền chặt chẽ theo **5 Tác nhân (Actors)** và 4 tài khoản đăng nhập chuyên biệt.

---


## 👥 PHÂN TÍCH TÁC NHÂN & CHỨC NĂNG HỆ THỐNG

```mermaid
flowchart TD
    subgraph ACTORS ["5 Tác Nhân Trong Hệ Thống"]
        A["A) Quản Trị Viên (Admin)"]
        B["B) Khách Hàng (Customer)"]
        C["C) Nhân Viên Bán Hàng (Sales)"]
        D["D) Nhân Viên Hướng Dẫn (Guide)"]
        E["E) Khách Vãng Lai (Guest)"]
    end

    subgraph SYSTEM ["Hệ Thống Hoa Nông Seedlings"]
        F1["Quản lý người dùng, Danh mục giống, Đăng tin, Doanh thu"]
        F2["Thông tin cá nhân, Xem sản phẩm, Đặt hàng, Lịch sử, Đánh giá"]
        F3["Tồn kho, Cập nhật đơn hàng, Voucher, Phản hồi đánh giá"]
        F4["Giống cây trồng, Cẩm nang, Chi tiết cẩm nang canh tác"]
        F5["Đăng ký tài khoản, Xem bài viết, Đánh giá, Giống cây"]
    end

    A --> F1
    B --> F2
    C --> F3
    D --> F4
    E --> F5
```

---

### A) Quản trị viên (Admin)
Quản trị viên là người nắm toàn quyền điều hành, thiết lập nền tảng và theo dõi hoạt động kinh doanh của nông trại:
1. **Quản lý tài khoản người dùng:**
   - Xem toàn bộ danh sách tài khoản theo từng vai trò (*Admin, Khách hàng, Nhân viên bán hàng, Nhân viên hướng dẫn*).
   - Khóa (`blocked`) hoặc mở khóa (`active`) tài khoản người dùng khi vi phạm hoặc có yêu cầu.
2. **Cập nhật danh mục giống cây trồng:**
   - Thêm mới danh mục giống cây (*Rau xanh lá, Củ & Quả, Trái cây hữu cơ, Giống cây đặc sản...*).
   - Đổi tên danh mục, cập nhật icon hiển thị và cấu trúc phân loại.
3. **Đăng tin:**
   - Soạn thảo, xuất bản tin tức trang trại, thông báo mùa vụ, thành tựu nông nghiệp sạch.
   - Quản lý và xóa các bài viết không còn phù hợp.
4. **Xem báo cáo, doanh thu:**
   - Xem tổng doanh thu bán hàng thực tế và doanh thu tạm tính.
   - Thống kê tổng số đơn hàng, tỷ lệ đơn hoàn thành, số lượng khách hàng đã đăng ký.
   - Bảng xếp hạng các mặt hàng / giống cây bán chạy nhất.

---

### B) Khách hàng (Customer)
Khách hàng là người đã có tài khoản thành viên trong hệ thống để mua sắm và tương tác:
1. **Cập nhật thông tin cá nhân:**
   - Xem và chỉnh sửa hồ sơ: Họ tên, số điện thoại, email, địa chỉ giao hàng mặc định.
2. **Xem thông tin sản phẩm:**
   - Xem danh sách nông sản & giống cây trồng, hình ảnh độ phân giải cao, giá bán, giá niêm yết.
   - Tra cứu nguồn gốc xuất xứ trang trại, giá trị dinh dưỡng và hướng dẫn bảo quản.
3. **Đặt hàng:**
   - Tạo đơn hàng từ giỏ hàng đã chọn, áp dụng mã giảm giá / voucher freeship.
   - Lựa chọn phương thức thanh toán: COD (thanh toán khi nhận hàng) hoặc Chuyển khoản VietQR 24/7.
4. **Xem lịch sử mua hàng:**
   - Xem lại toàn bộ danh sách các đơn hàng đã đặt trong quá khứ kèm chi tiết sản phẩm và tổng tiền.
5. **Xem trạng thái đơn hàng:**
   - Tra cứu tiến trình xử lý đơn hàng theo thời gian thực (*Chờ xử lý, Đang thu hoạch tươi, Đang vận chuyển, Giao thành công*).
6. **Đánh giá và phản hồi:**
   - Chấm điểm sao (1 - 5 sao) và để lại nhận xét, phản hồi chất lượng nông sản sau khi nhận hàng.

---

### C) Nhân viên bán hàng (Sales Staff)
Nhân viên phụ trách vận hành kho hàng, xử lý đơn đặt hàng và chăm sóc khách hàng:
1. **Xem chi tiết sản phẩm:**
   - Tra cứu thông số sản phẩm, quy cách đóng gói, giá vốn, giá bán khuyến mãi.
2. **Xem số lượng tồn kho:**
   - Quản lý số lượng tồn kho theo thời gian thực của từng mặt hàng.
   - Cảnh báo sản phẩm sắp hết hàng (`low_stock`) hoặc đã hết hàng (`out_of_stock`).
   - Cập nhật số lượng nhập kho mới khi kiểm kê.
3. **Cập nhật trạng thái đơn hàng:**
   - Tiếp nhận đơn mới, chuyển trạng thái: *Chờ xử lý ➔ Đã xác nhận ➔ Đang thu hoạch tươi & chuẩn bị giao ➔ Đang vận chuyển ➔ Giao thành công / Đã hủy*.
4. **Cập nhật thẻ giảm giá (Vouchers):**
   - Thiết lập mã voucher mới, % giảm giá, giá trị giảm tối đa, điều kiện đơn tối thiểu.
   - Bật / tắt kích hoạt các chương trình khuyến mãi theo từng thời điểm.
5. **Xem phản hồi của khách hàng:**
   - Tổng hợp tất cả đánh giá, phản ánh và bình luận từ khách hàng trên toàn bộ sản phẩm.
6. **Phản hồi đánh giá:**
   - Soạn câu trả lời chăm sóc khách hàng trực tiếp bên dưới từng đánh giá.

---

### D) Nhân viên hướng dẫn (Instructor / Guide Staff)
Kỹ sư nông học / chuyên gia phụ trách xây dựng tài liệu kỹ thuật, chuyển giao kinh nghiệm trồng trọt:
1. **Cập nhật thông tin giống cây trồng:**
   - Quản lý hồ sơ giống cây: Tên giống, tên khoa học, chu kỳ sinh trưởng (ngày), loại đất thích hợp, khí hậu và nhiệt độ lý tưởng.
2. **Cập nhật cẩm nang:**
   - Biên soạn tóm tắt quy trình gieo trồng, chuẩn bị giá thể ươm giống, nhu cầu ánh sáng và lịch tưới nước.
3. **Cập nhật chi tiết cẩm nang:**
   - Hướng dẫn chi tiết từng bước: Xuống bầu cây giống, cấy dặm cây con, kỹ thuật bón thúc phân hữu cơ vi sinh.
   - Phác đồ phòng ngừa sâu bệnh sinh học (bẫy dính, nấm Trichoderma, dung dịch tỏi ớt gừng).

---

### E) Khách vãng lai (Guest)
Người dùng truy cập tự do chưa đăng nhập tài khoản:
1. **Đăng ký tài khoản:**
   - Điền biểu mẫu đăng ký thành viên mới (Tên đăng nhập, Mật khẩu, Họ tên, Email, Số điện thoại, Địa chỉ).
2. **Xem bài viết:**
   - Đọc các tin tức nông nghiệp hữu cơ, câu chuyện nông trại và mẹo sống xanh miễn phí.
3. **Xem đánh giá:**
   - Tham khảo phản hồi thực tế, hình ảnh đánh giá và số sao của các khách hàng đã mua trước đó.
4. **Xem giống cây trồng:**
   - Duyệt xem danh mục, xuất xứ và đặc tính các giống cây trồng hữu cơ được công khai trên gian hàng.

---

## 📊 MA TRẬN PHÂN QUYỀN (RBAC MATRIX)

| STT | Chức Năng | A) Quản trị viên | B) Khách hàng | C) NV Bán hàng | D) NV Hướng dẫn | E) Khách vãng lai |
|:---:|:---|:---:|:---:|:---:|:---:|:---:|
| **1** | Đăng ký tài khoản mới | - | - | - | - | ✅ |
| **2** | Quản lý tài khoản người dùng (Khóa/Mở) | ✅ | - | - | - | - |
| **3** | Cập nhật thông tin cá nhân | - | ✅ | - | - | - |
| **4** | Xem thông tin sản phẩm / giống cây | ✅ | ✅ | ✅ | ✅ | ✅ |
| **5** | Đặt hàng & Áp dụng voucher | - | ✅ | - | - | - |
| **6** | Xem lịch sử mua hàng cá nhân | - | ✅ | - | - | - |
| **7** | Xem trạng thái đơn hàng (Tracking) | - | ✅ | ✅ | - | - |
| **8** | Cập nhật trạng thái đơn hàng | - | - | ✅ | - | - |
| **9** | Xem chi tiết tồn kho & Cập nhật kho | - | - | ✅ | - | - |
| **10**| Quản lý thẻ giảm giá (Vouchers) | - | - | ✅ | - | - |
| **11**| Gửi đánh giá và phản hồi | - | ✅ | - | - | - |
| **12**| Xem đánh giá của khách hàng | ✅ | ✅ | ✅ | ✅ | ✅ |
| **13**| Phản hồi câu trả lời đánh giá | - | - | ✅ | - | - |
| **14**| Cập nhật danh mục giống cây | ✅ | - | - | - | - |
| **15**| Cập nhật thông tin giống cây trồng | - | - | - | ✅ | - |
| **16**| Cập nhật cẩm nang & Chi tiết cẩm nang | - | - | - | ✅ | - |
| **17**| Đăng tin bài viết / Tin tức | ✅ | - | - | - | - |
| **18**| Xem bài viết / Tin tức | ✅ | ✅ | ✅ | ✅ | ✅ |
| **19**| Xem báo cáo doanh thu & Thống kê | ✅ | - | - | - | - |

---

## 📁 CẤU TRÚC DỰ ÁN SAU KHI PHÂN TÁCH

```
DEMO_Antygravity/
├── backend/
│   ├── __init__.py
│   ├── main.py                  # Khởi tạo FastAPI, CORS & Đăng ký (Mount) các Routers theo 5 Tác Nhân
│   ├── models.py                # Pydantic Schemas đầy đủ cho Users, Orders, Inventory, Guides, Reviews, Reports
│   ├── database.py              # Kho dữ liệu cây giống F1 & phương thức xử lý cho từng tác nhân
│   └── routers/                 # 📂 CÁC ROUTER CHỨC NĂNG CHUYÊN BIỆT:
│       ├── __init__.py
│       ├── admin.py             # 👑 API TÁC NHÂN A: Quản trị viên (Users, Categories, Đăng tin, Doanh thu)
│       ├── customer.py          # 🛒 API TÁC NHÂN B: Khách hàng (Hồ sơ, Đặt hàng, Lịch sử, Đánh giá)
│       ├── sales.py             # 📦 API TÁC NHÂN C: Nhân viên bán hàng (Tồn kho, Đơn hàng, Voucher, Trả lời review)
│       ├── guides.py            # 🌾 API TÁC NHÂN D: Nhân viên hướng dẫn (Giống cây, Cẩm nang chi tiết)
│       ├── guest.py             # 🌐 API TÁC NHÂN E: Khách vãng lai (Đăng ký, Đọc bài, Xem đánh giá, Xem giống)
│       ├── products.py          # 🥦 API Sản phẩm, Giờ vàng & Danh mục gian hàng
│       ├── cart.py              # 🧮 API Tính toán giỏ hàng, Voucher & Tạo đơn
│       └── contact.py           # 📞 API Liên hệ tư vấn & Đăng ký bản tin
├── index.html                   # Giao diện web bán hàng & tra cứu (Tailwind CSS, Icons, Responsive)
├── run_server.py                # Script Python khởi động Uvicorn server nhanh chóng
├── start.bat                    # File chạy 1-click cho môi trường Windows
├── requirements.txt             # Danh sách thư viện Python cần thiết (fastapi, uvicorn, pydantic)
└── README.md                    # Tài liệu đặc tả tác nhân, chức năng và hướng dẫn toàn diện
```

---

## 🧩 CHI TIẾT CÁC API ENDPOINTS THEO TÁC NHÂN

### 1. `backend/routers/admin.py` (Quản Trị Viên)
- `GET /api/admin/users`: Xem danh sách tài khoản người dùng (lọc theo `role`).
- `PUT /api/admin/users/{user_id}/status`: Khóa hoặc kích hoạt lại tài khoản.
- `POST /api/admin/categories`: Thêm mới danh mục giống cây trồng.
- `PUT /api/admin/categories/{category_id}`: Cập nhật thông tin danh mục.
- `POST /api/admin/articles`: Đăng tin tức, bài viết nông trại mới.
- `DELETE /api/admin/articles/{article_id}`: Xóa bài viết.
- `GET /api/admin/reports/revenue`: Báo cáo tổng doanh thu, số đơn hoàn thành, khách hàng và top sản phẩm bán chạy.

### 2. `backend/routers/customer.py` (Khách Hàng)
- `GET /api/customer/profile`: Xem thông tin tài khoản cá nhân.
- `PUT /api/customer/profile`: Cập nhật họ tên, điện thoại, email, địa chỉ giao hàng.
- `GET /api/customer/products`: Xem thông tin sản phẩm và nông sản sạch.
- `POST /api/customer/orders`: Đặt hàng từ giỏ hàng.
- `GET /api/customer/orders`: Xem lịch sử các đơn hàng đã mua.
- `GET /api/customer/orders/{order_id}/status`: Tra cứu trạng thái và tiến trình đơn hàng.
- `POST /api/customer/reviews`: Gửi đánh giá sao (1-5★) và phản hồi sản phẩm.

### 3. `backend/routers/sales.py` (Nhân Viên Bán Hàng)
- `GET /api/sales/products/{product_id}`: Tra cứu chi tiết sản phẩm và trạng thái bán.
- `GET /api/sales/inventory`: Xem số lượng tồn kho toàn bộ sản phẩm và cảnh báo hết hàng.
- `PUT /api/sales/inventory/{product_id}`: Cập nhật số lượng tồn kho khi nhập hàng.
- `GET /api/sales/orders`: Danh sách các đơn hàng cần xử lý.
- `PUT /api/sales/orders/{order_id}/status`: Chuyển đổi trạng thái đơn hàng.
- `GET /api/sales/coupons`: Danh sách thẻ giảm giá đang kích hoạt.
- `POST /api/sales/coupons`: Tạo mới hoặc cập nhật thông số thẻ giảm giá.
- `PUT /api/sales/coupons/{code}/toggle`: Bật / Tắt thẻ giảm giá.
- `GET /api/sales/reviews`: Xem toàn bộ phản hồi từ khách hàng.
- `POST /api/sales/reviews/{review_id}/reply`: Phản hồi bình luận / chăm sóc khách hàng.

### 4. `backend/routers/guides.py` (Nhân Viên Hướng Dẫn)
- `GET /api/guides`: Xem danh sách giống cây trồng và cẩm nang.
- `GET /api/guides/{guide_id}`: Xem chi tiết cẩm nang giống cây trồng.
- `POST /api/guides`: Thêm mới hồ sơ giống cây trồng và cẩm nang.
- `PUT /api/guides/{guide_id}/plant-info`: Cập nhật thông tin nông học giống cây trồng.
- `PUT /api/guides/{guide_id}/handbook`: Cập nhật nội dung tóm tắt cẩm nang canh tác.
- `PUT /api/guides/{guide_id}/detail`: Cập nhật chi tiết các bước gieo trồng và phòng trừ sâu bệnh.

### 5. `backend/routers/guest.py` (Khách Vãng Lai)
- `POST /api/guest/register`: Đăng ký tài khoản thành viên mới.
- `GET /api/guest/articles`: Xem danh sách tin tức và bài viết công khai.
- `GET /api/guest/articles/{article_id}`: Đọc chi tiết bài viết (tự động tăng lượt xem).
- `GET /api/guest/reviews`: Xem các đánh giá của khách hàng khác.
- `GET /api/guest/plant-varieties`: Tra cứu thông tin giống cây trồng của nông trại.

---

## ⚡ HƯỚNG DẪN KHỞI CHẠY & KIỂM THỬ

### Cách 1: Chạy 1-Click trên Windows
Nhấp đúp chuột vào file [`start.bat`](file:///c:/Users/Admin/Downloads/DEMO_Antygravity/start.bat).

### Cách 2: Chạy bằng Command Prompt (CMD) hoặc PowerShell
Tại thư mục `c:\Users\Admin\Downloads\DEMO_Antygravity`:
```cmd
pip install -r requirements.txt
python run_server.py
```

### 🌐 Các Địa Chỉ Truy Cập Sau Khi Máy Chủ Chạy:
* 🌐 **Giao diện người dùng (Web UI):** [http://127.0.0.1:8000](http://127.0.0.1:8000)
* 📑 **Tài liệu API tương tác trực quan (Swagger UI):** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
  > Tại trang Swagger UI, toàn bộ các API đã được phân nhóm chuẩn chỉ theo 5 tác nhân: **A) Quản Trị Viên**, **B) Khách Hàng**, **C) Nhân Viên Bán Hàng**, **D) Nhân Viên Hướng Dẫn**, **E) Khách Vãng Lai** để dễ dàng chạy thử và kiểm tra chức năng trực tiếp.
* 📚 **Tài liệu ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)
