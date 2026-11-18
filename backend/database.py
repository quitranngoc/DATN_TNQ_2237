from typing import List, Dict, Optional
from datetime import datetime
import random
from backend.models import Product, OrderResponse, OrderCreate

# Dữ liệu cây giống cho danh mục và cây giống của TRUNG TÂM GIỐNG CÂY TRỒNG HOA NÔNG (HOANONG SEEDLINGS)
INITIAL_PRODUCTS: List[Dict] = [
    {
        "id": 1,
        "name": "Cây Giống Sầu Riêng Ri6 Đầu Dòng Chuẩn F1",
        "category": "giong-an-qua",
        "categoryLabel": "Cây giống ăn quả",
        "price": 120000,
        "originalPrice": 150000,
        "unit": "Bầu ươm ghép cao 60-80cm",
        "rating": 5.0,
        "reviewsCount": 164,
        "image": "https://images.unsplash.com/photo-1546484475-7f7bd55792da?auto=format&fit=crop&w=600&q=80",
        "badge": "Cây ghép bo",
        "badgeColor": "bg-brand-600",
        "isFlashSale": True,
        "flashSaleSold": 84,
        "flashSaleTotal": 100,
        "origin": "Viện Cây Giống Nông Nghiệp Hoa Nông - Vườn ươm Bến Tre",
        "description": "Cây giống sầu riêng Ri6 được ghép từ mắt bo cây mẹ đầu dòng thuần chủng. Bộ rễ cọc khỏe mạnh, khả năng kháng bệnh nấm Phytophthora vượt trội. Cây sinh trưởng nhanh, cho bói sau 3 năm canh tác.",
        "nutrition": "Đặc tính: Tỷ lệ sống >98%, ghép mắt chuẩn, sạch sâu bệnh, tán lá xanh dày."
    },
    {
        "id": 2,
        "name": "Cây Giống Cải Kale Khủng Hữu Cơ (Dinosaur Kale)",
        "category": "cay-giong-rau",
        "categoryLabel": "Cây giống rau màu",
        "price": 35000,
        "originalPrice": 45000,
        "unit": "Khay 20 cây giống ươm bầu",
        "rating": 4.9,
        "reviewsCount": 210,
        "image": "https://images.unsplash.com/photo-1606585333304-a7fa1ca4376c?auto=format&fit=crop&w=600&q=80",
        "badge": "Cây giống F1",
        "badgeColor": "bg-emerald-600",
        "isFlashSale": True,
        "flashSaleSold": 120,
        "flashSaleTotal": 150,
        "origin": "Vườn ươm công nghệ cao Hoa Nông Seedlings",
        "description": "Cây giống cải xoăn Kale Lacinato ươm bầu sẵn xanh mướt, kháng sâu bệnh, rễ cám ăn kín bầu ươm. Tiện lợi trồng vào chậu hoặc luống đất sân vườn, bén rễ siêu nhanh, cho thu hoạch lá liên tục.",
        "nutrition": "Quy cách: Cây giống cao 12-15cm, 4-5 lá thật, rễ bám chắc giá thể vi sinh."
    },
    {
        "id": 3,
        "name": "Cây Giống Cà Chua Bi Cherry Đỏ Ngọt F1",
        "category": "cay-giong-rau",
        "categoryLabel": "Cây giống rau màu",
        "price": 40000,
        "originalPrice": 50000,
        "unit": "Bầu ươm cây giống (cao 20-25cm)",
        "rating": 4.8,
        "reviewsCount": 98,
        "image": "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80",
        "badge": "Cây giống F1",
        "badgeColor": "bg-rose-500",
        "isFlashSale": True,
        "flashSaleSold": 67,
        "flashSaleTotal": 80,
        "origin": "Trung tâm Khảo nghiệm Giống Cây Trồng Hoa Nông",
        "description": "Cây giống cà chua bi cherry F1 ươm bầu chuẩn quy cách vườn ươm, thân mập mạp, rễ trắng khỏe mạnh, kháng héo xanh vi khuẩn, sai trĩu chùm quả đỏ ngọt lịm.",
        "nutrition": "Quy cách: Thân mập đường kính 5mm, cây giống sạch bệnh, sẵn sàng ra luống/chậu."
    },
    {
        "id": 4,
        "name": "Cây Giống Bưởi Da Xanh Chiết Cành F1",
        "category": "giong-an-qua",
        "categoryLabel": "Cây giống ăn quả",
        "price": 85000,
        "originalPrice": 110000,
        "unit": "Bầu ươm rễ nhiều, cành cấp 1",
        "rating": 5.0,
        "reviewsCount": 145,
        "image": "https://images.unsplash.com/photo-1611080626919-7cf5a9dbab5b?auto=format&fit=crop&w=600&q=80",
        "badge": "Chiết cành",
        "badgeColor": "bg-earth-600",
        "isFlashSale": True,
        "flashSaleSold": 45,
        "flashSaleTotal": 50,
        "origin": "Vườn thực nghiệm giống cây ăn trái Hoa Nông",
        "description": "Cây giống chiết từ cành bưởi da xanh bánh tẻ khỏe mạnh, không sâu đục thân, rễ cám mọc phủ kín bầu đất. Trồng cây giống chiết cành nhanh cho trái hơn, giữ nguyên 100% phẩm chất cây giống mẹ.",
        "nutrition": "Thời gian cho quả: 2-2.5 năm; Trọng lượng quả bình quân 1.5 - 2kg."
    },
    {
        "id": 5,
        "name": "Cây Giống Bơ Sáp 034 Ghép Cành Siêu Trái",
        "category": "giong-an-qua",
        "categoryLabel": "Cây giống ăn quả",
        "price": 75000,
        "originalPrice": 95000,
        "unit": "Bầu đất ươm sẵn cao 50-70cm",
        "rating": 4.9,
        "reviewsCount": 85,
        "image": "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80",
        "badge": "Chính gốc Lâm Đồng",
        "badgeColor": "bg-brand-700",
        "isFlashSale": False,
        "origin": "Trại giống bơ cao nguyên Lâm Đồng",
        "description": "Giống bơ 034 đầu dòng trái dài 25-35cm, cơm vàng sáp dẻo không xơ. Cây ghép bo chọn lọc, thích nghi rộng rãi với khí hậu Tây Nguyên, Đông Nam Bộ và miền Trung.",
        "nutrition": "Khả năng ra quả 2 vụ/năm; Năng suất đạt 40-50 tấn/ha khi trưởng thành."
    },
    {
        "id": 6,
        "name": "Cây Giống Dưa Lưới Ruột Cam Hoàng Kim F1",
        "category": "giong-day-leo",
        "categoryLabel": "Cây giống dây leo",
        "price": 55000,
        "originalPrice": 70000,
        "unit": "Bầu ươm cây giống chuẩn xuất vườn",
        "rating": 4.9,
        "reviewsCount": 110,
        "image": "https://images.unsplash.com/photo-1571575173700-afb9492e6a50?auto=format&fit=crop&w=600&q=80",
        "badge": "Cây giống F1",
        "badgeColor": "bg-earth-500",
        "isFlashSale": False,
        "origin": "Nhà Màng Công Nghệ Cao Hoa Nông Seedlings",
        "description": "Cây giống dưa lưới ruột cam lai Israel ươm bầu xơ dừa dinh dưỡng, 2-3 lá thật, thân cứng, mang về trồng bám đất nhanh, sinh trưởng khỏe, kháng nấm phấn trắng.",
        "nutrition": "Quy cách: Bầu xơ dừa vi sinh, rễ non phát triển mạnh, cây cao 10-15cm."
    },
    {
        "id": 7,
        "name": "Cây Giống Dâu Tây Giống Nhật Hana Cấy Mô",
        "category": "giong-day-leo",
        "categoryLabel": "Cây giống dây leo",
        "price": 60000,
        "originalPrice": 80000,
        "unit": "Vỉ 10 cây con cấy mô sạch bệnh",
        "rating": 4.8,
        "reviewsCount": 190,
        "image": "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=600&q=80",
        "badge": "Cấy mô sạch virus",
        "badgeColor": "bg-pink-600",
        "isFlashSale": False,
        "origin": "Phòng nuôi cấy mô thực vật Hoa Nông Lab Đà Lạt",
        "description": "Cây giống dâu tây Hana nguồn gốc Nhật Bản được nhân giống bằng kỹ thuật cấy mô meristem sạch virus. Cây con đồng đều, phát triển rễ cực mạnh, chịu nhiệt tốt hơn giống cũ.",
        "nutrition": "Tỷ lệ sống đạt 99%; Bắt đầu cho quả sau 75-80 ngày trồng vào chậu/giàn."
    },
    {
        "id": 8,
        "name": "Cây Giống Mít Ruột Đỏ Indo Lá Bầu Ghép Cành",
        "category": "giong-an-qua",
        "categoryLabel": "Cây giống ăn quả",
        "price": 95000,
        "originalPrice": 125000,
        "unit": "Bầu ươm ghép cao 60cm",
        "rating": 4.9,
        "reviewsCount": 78,
        "image": "https://images.unsplash.com/photo-1595974482597-4b8da8879bc5?auto=format&fit=crop&w=600&q=80",
        "badge": "Mít Indo chuẩn",
        "badgeColor": "bg-amber-600",
        "isFlashSale": False,
        "origin": "Vườn ươm giống cây nhập khẩu Hoa Nông",
        "description": "Mít ruột đỏ xơ đỏ Malaysia - Indonesia cho múi dày giòn, màu cam đỏ bắt mắt và thơm mùi dầu chuối. Cây ghép bo phát triển siêu nhanh, cho quả sau 18 tháng.",
        "nutrition": "Trọng lượng trái trung bình 9-14kg; Ít mủ, múi khô ráo, giá trị kinh tế cao."
    },
    {
        "id": 9,
        "name": "Cây Giống Xoài Cát Hòa Lộc Ghép Cành F1",
        "category": "giong-an-qua",
        "categoryLabel": "Cây giống ăn quả",
        "price": 65000,
        "originalPrice": 85000,
        "unit": "Bầu ươm gốc ghép to khỏe",
        "rating": 4.8,
        "reviewsCount": 115,
        "image": "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=600&q=80",
        "badge": "Đầu dòng F1",
        "badgeColor": "bg-yellow-600",
        "isFlashSale": False,
        "origin": "Vườn ươm Tiền Giang thuộc Hoa Nông Seedlings",
        "description": "Cây giống xoài Cát Hòa Lộc ghép cành đảm bảo đúng giống 100%, không bị thoái hóa biến dị. Quả khi chín có màu vàng tươi, thịt chắc dẻo mịn thơm lừng.",
        "nutrition": "Thời gian cho quả sau 2 năm; Cây chịu hạn tốt, ít sâu đục ngọn."
    },
    {
        "id": 10,
        "name": "Cây Giống Ớt Chuông Ngọt F1 Đa Sắc",
        "category": "cay-giong-rau",
        "categoryLabel": "Cây giống rau màu",
        "price": 38000,
        "originalPrice": 48000,
        "unit": "Bầu ươm cây giống (cao 15-20cm)",
        "rating": 4.8,
        "reviewsCount": 64,
        "image": "https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?auto=format&fit=crop&w=600&q=80",
        "badge": "Cây giống F1",
        "badgeColor": "bg-rose-600",
        "isFlashSale": False,
        "origin": "Vườn Ươm Công Nghệ Cao Hoa Nông",
        "description": "Cây giống ớt chuông ngọt Hà Lan F1 ươm bầu sinh học, thân cứng cáp khỏe mạnh, không sâu bệnh, cho quả to vuông vức, thịt dày giòn ngọt không hăng cay.",
        "nutrition": "Quy cách: Cây giống 35-40 ngày tuổi, 5-6 lá thật, rễ bám kín bầu."
    },
    {
        "id": 11,
        "name": "Cây Giống Bắp Ngọt F1 Tinh Khôi Siêu Ngọt",
        "category": "cay-giong-rau",
        "categoryLabel": "Cây giống rau màu",
        "price": 30000,
        "originalPrice": 40000,
        "unit": "Khay 24 bầu cây giống bắp ngọt",
        "rating": 4.8,
        "reviewsCount": 92,
        "image": "https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=600&q=80",
        "badge": "Cây giống F1",
        "badgeColor": "bg-yellow-500",
        "isFlashSale": False,
        "origin": "Vườn Thực Nghiệm Giống Cây Trồng Hoa Nông",
        "description": "Cây giống ngô ngọt lai F1 ươm khay sẵn mầm lá khỏe, tiện lợi trồng ngay, tỷ lệ sống 100%, bắp thon dài mẩy hạt, siêu ngọt ăn tươi giòn tan.",
        "nutrition": "Quy cách: Cây con 12-15cm, 3 lá thật, rễ khỏe không bị đứt khi ra bầu."
    },
    {
        "id": 12,
        "name": "Cây Giống Hoa Hồng Cổ Sa Pa Chiết Cành",
        "category": "giong-hoa-canh",
        "categoryLabel": "Cây giống hoa & cảnh",
        "price": 70000,
        "originalPrice": 90000,
        "unit": "Bầu cây cao 50cm có nụ hoa",
        "rating": 5.0,
        "reviewsCount": 178,
        "image": "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=600&q=80",
        "badge": "Hồng cổ thuần",
        "badgeColor": "bg-pink-500",
        "isFlashSale": False,
        "origin": "Vườn ươm giống hoa Sa Pa Hoa Nông",
        "description": "Giống hồng cổ Sa Pa hoa cánh kép phớt hồng phấn, hương trà cổ điển thơm quyến rũ. Cây chiết cành rễ khỏe mạnh, hoa nở quanh năm và kháng bệnh nấm đốm đen tốt.",
        "nutrition": "Đặc tính: Cây thuần khí hậu Việt Nam, dễ trồng ban công, hoa lặp 4-5 tuần/lứa."
    }
]

# Database bộ nhớ trong (In-memory Storage)
class Database:
    def __init__(self):
        self.products: List[Dict] = list(INITIAL_PRODUCTS)
        self.orders: Dict[str, Dict] = {}
        self.contacts: List[Dict] = []
        self.subscribers: List[str] = []

        # ================= SEED DATA: 4 TÀI KHOẢN NGƯỜI DÙNG PHÂN QUYỀN =================
        self.users: List[Dict] = [
            {
                "id": 1,
                "username": "admin",
                "password": "123",
                "fullName": "Quản Trị Viên Hệ Thống",
                "email": "admin@hoanongseedlings.vn",
                "phone": "0988111222",
                "address": "Văn phòng Viện Giống Cây Trồng Hoa Nông, Đà Lạt",
                "role": "admin",
                "status": "active",
                "createdAt": "01/01/2026 08:00:00"
            },
            {
                "id": 2,
                "username": "khachhang01",
                "password": "123",
                "fullName": "Nguyễn Thị Mai",
                "email": "mainguyen@gmail.com",
                "phone": "0909333444",
                "address": "123 Nguyễn Thị Minh Khai, Q.1, TP.HCM",
                "role": "customer",
                "status": "active",
                "createdAt": "10/01/2026 09:30:00"
            },
            {
                "id": 3,
                "username": "banhang01",
                "password": "123",
                "fullName": "Lê Văn Bán Hàng",
                "email": "sales@hoanongseedlings.vn",
                "phone": "0912555666",
                "address": "Chi nhánh phân phối Giống Cây Hoa Nông",
                "role": "sales",
                "status": "active",
                "createdAt": "05/01/2026 08:30:00"
            },
            {
                "id": 4,
                "username": "huongdan01",
                "password": "123",
                "fullName": "Kỹ sư Nông học Trần Minh",
                "email": "guide@hoanongseedlings.vn",
                "phone": "0977888999",
                "address": "Khu nghiên cứu & vườn ươm giống Hoa Nông",
                "role": "guide",
                "status": "active",
                "createdAt": "05/01/2026 08:30:00"
            }
        ]

        # ================= SEED DATA: BÀI VIẾT & TIN TỨC (ĐĂNG TIN) =================
        self.articles: List[Dict] = [
            {
                "id": 1,
                "title": "Kỹ thuật trồng cây giống cải Kale hữu cơ đạt năng suất cao tại nhà",
                "category": "Kỹ thuật canh tác",
                "summary": "Hướng dẫn chi tiết từ khâu chọn cây giống khỏe, chuẩn bị giá thể xơ dừa vi sinh đến quy trình tưới tiêu nhỏ giọt cho cây cải xoăn.",
                "content": "Cải kale là loại cây ưa khí hậu mát mẻ từ 15-28 độ C. Khi trồng cây giống tại nhà, cần chuẩn bị đất tơi xốp, thoát nước tốt và bổ sung phân trùn quế định kỳ 10 ngày một lần...",
                "author": "Quản Trị Viên",
                "thumbnail": "https://images.unsplash.com/photo-1524179091875-bf99a9a6fa57?auto=format&fit=crop&w=600&q=80",
                "publishedAt": "15/02/2026 09:00:00",
                "views": 420
            },
            {
                "id": 2,
                "title": "Hoa Nông Seedlings đạt chứng nhận cơ sở sản xuất giống cây trồng chuẩn quốc gia 2026",
                "category": "Tin tức vườn ươm",
                "summary": "Toàn bộ 50 hecta vườn ươm tại Lâm Đồng chính thức hoàn tất kỳ đánh giá độc lập về kiểm định giống đầu dòng, sạch bệnh và truy xuất nguồn gốc.",
                "content": "Sáng nay, đại diện cơ quan quản lý giống cây trồng đã trao chứng nhận chuẩn quốc gia cho toàn bộ các phân khu ươm cây ăn quả, cây giống rau củ ghép bo và cấy mô F1 của Hoa Nông Seedlings...",
                "author": "Quản Trị Viên",
                "thumbnail": "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=600&q=80",
                "publishedAt": "20/02/2026 14:15:00",
                "views": 680
            }
        ]

        # ================= SEED DATA: CẨM NANG & GIỐNG CÂY TRỒNG (12 LOẠI GIỐNG CÂY) =================
        self.guides: List[Dict] = [
            {
                "id": 1,
                "productId": 1,
                "plantName": "Cây Giống Sầu Riêng Ri6 Đầu Dòng Chuẩn F1",
                "scientificName": "Durio zibethinus cv. Ri6",
                "category": "giong-an-qua",
                "growingPeriod": "3 năm cho bói đầu, chu kỳ kinh doanh 25-30 năm",
                "soilType": "Đất thịt pha cát hoặc đất đỏ bazan thoát nước tốt, tầng canh tác dày >1m, pH 5.5 - 6.5",
                "climate": "Khí hậu nhiệt đới gió mùa, nhiệt độ 24 - 32°C, độ ẩm cao",
                "watering": "Tưới giữ ẩm thường xuyên giai đoạn cây con, xiết nước giai đoạn kích hoa",
                "guideSummary": "Cây giống ghép từ mắt bo cây giống mẹ thuần chủng, bộ rễ cọc khỏe, kháng nấm Phytophthora, cơm vàng hạt lép thơm béo.",
                "guideDetail": "1. Đào hố 60x60x60cm trước khi trồng 1 tháng, đắp mô cao 0.6m, bón lót phân chuồng ủ hoai và lân nung chảy. 2. Xé túi bầu nilon cẩn thận không làm vỡ bầu đất, đặt cây giống thẳng đứng ngang mặt mô đất. 3. Cắm cọc chéo chữ X cố định thân chống gió lay rễ. 4. Che bóng 50% trong 2 tháng đầu và phủ gốc bằng rơm rạ giữ ẩm.",
                "pestManagement": "Quét vôi gốc phòng nấm xì mủ; xử lý nấm đối kháng Trichoderma định kỳ vào đầu và cuối mùa mưa.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "01/03/2026 09:00:00"
            },
            {
                "id": 2,
                "productId": 2,
                "plantName": "Cây Giống Cải Kale Khủng Hữu Cơ (Dinosaur Kale)",
                "scientificName": "Brassica oleracea var. sabellica",
                "category": "cay-giong-rau",
                "growingPeriod": "60 - 75 ngày thu hoạch lá liên tục",
                "soilType": "Đất thịt nhẹ, giàu mùn hữu cơ, pH 6.0 - 7.5",
                "climate": "Khí hậu mát mẻ 15 - 28°C, có nắng tán xạ",
                "watering": "Tưới giữ ẩm 1-2 lần/ngày vào sáng sớm hoặc chiều mát",
                "guideSummary": "Cây giống F1 thuần chủng ươm sẵn bầu, lá dày xoăn màu xanh đậm, hàm lượng canxi và vitamin C vượt trội.",
                "guideDetail": "1. Tháo nhẹ bầu ươm tránh đứt rễ non. 2. Trồng cây giống vào khay hoặc luống đất trộn xơ dừa trùn quế với khoảng cách 30x30cm. 3. Tưới đẫm nước sau khi trồng và che nắng nhẹ 2 ngày đầu. 4. Bón thúc phân hữu cơ rong biển hoặc trùn quế 15 ngày/lần. Thu hoạch tỉa dần lá già từ gốc lên.",
                "pestManagement": "Bẫy dính màu vàng ngừa bọ nhảy; phun dung dịch tỏi ớt gừng sinh học khi có rệp mềm.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "01/03/2026 10:00:00"
            },
            {
                "id": 3,
                "productId": 3,
                "plantName": "Cây Giống Cà Chua Bi Cherry Đỏ Ngọt F1",
                "scientificName": "Solanum lycopersicum var. cerasiforme",
                "category": "cay-giong-rau",
                "growingPeriod": "70 - 85 ngày (cho trái liên tục 3-4 tháng)",
                "soilType": "Đất cát pha hoặc đất phù sa thoát nước nhanh, pH 6.0 - 6.8",
                "climate": "Ưa sáng hoàn toàn, nhiệt độ lý tưởng 20 - 30°C",
                "watering": "Tưới nhỏ giọt vào gốc, tránh tưới ướt tán lá lúc chiều tối",
                "guideSummary": "Cây giống cà chua bi F1 sinh trưởng vô hạn, chùm sai trĩu 20-30 quả, độ ngọt brix cao.",
                "guideDetail": "1. Trồng cây giống sâu ngập đến cặp lá mầm kích rễ phụ. 2. Làm giàn đỡ hình chữ A hoặc cọc chữ X khi cây cao 30cm. 3. Tỉa bớt nhánh phụ (chồi nách), chỉ giữ thân chính và nhánh cấp 1 khỏe nhất. 4. Bổ sung Canxi Bo chống nứt quả.",
                "pestManagement": "Xử lý nấm Trichoderma định kỳ vào gốc phòng héo xanh vi khuẩn; bẫy dính vàng bắt ruồi trắng.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "05/03/2026 15:30:00"
            },
            {
                "id": 4,
                "productId": 4,
                "plantName": "Cây Giống Bưởi Da Xanh Chiết Cành F1",
                "scientificName": "Citrus maxima cv. Da Xanh",
                "category": "giong-an-qua",
                "growingPeriod": "2 - 2.5 năm bắt đầu cho quả bói, bền cây 20 năm",
                "soilType": "Đất phù sa bồi, đất thịt nhẹ thoát nước tốt, đắp mô cao 0.6m",
                "climate": "Nhiệt độ 23 - 32°C, độ ẩm vừa phải, tránh úng nước rễ",
                "watering": "Tưới ẩm 2-3 ngày/lần, phủ gốc giữ ẩm bằng rơm rạ mục",
                "guideSummary": "Cành chiết bánh tẻ thuần chủng Bến Tre, rễ cám ăn kín bầu, tôm hồng giòn mọng nước, vị ngọt thanh.",
                "guideDetail": "1. Lên mô cao 0.5-0.8m, bón lót phân chuồng hoai mục + lân hữu cơ. 2. Bóc bầu cẩn thận, đặt cây nghiêng 45 độ theo luồng gió hoặc thẳng đứng. 3. Cắm cọc chéo giữ cây chống gió lay. 4. Bấm ngọn khi cây cao 70cm để tạo 3-4 cành cấp 1 cân đối.",
                "pestManagement": "Phun dầu khoáng sinh học phòng sâu vẽ bùa đọt non; nuôi kiến vàng trong vườn để diệt bọ xít.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "02/03/2026 08:30:00"
            },
            {
                "id": 5,
                "productId": 5,
                "plantName": "Cây Giống Bơ Sáp 034 Ghép Cành Siêu Trái",
                "scientificName": "Persea americana cv. 034",
                "category": "giong-an-qua",
                "growingPeriod": "2.5 - 3 năm bắt đầu cho thu hoạch, ra hoa 2 vụ/năm",
                "soilType": "Đất đỏ bazan hoặc đất cát pha thoát nước nhanh, tầng đất dày >1.5m",
                "climate": "Nhiệt độ 18 - 30°C, thích hợp đất cao nguyên và Đông Nam Bộ",
                "watering": "Tưới vừa đủ ẩm, tuyệt đối không để ứ đọng nước quanh gốc",
                "guideSummary": "Bơ sáp 034 Bảo Lộc trái dài 25-35cm, cơm vàng dẻo béo không xơ, hạt bé, năng suất 40 tấn/ha.",
                "guideDetail": "1. Đào hố 70x70x70cm, bón lót phân vi sinh ủ hoai. 2. Đặt cây ngang mặt hố, không vùi lấp mối ghép mắt. 3. Cắm cọc cố định thân chống gió ngã. 4. Tỉa bỏ cành la sát đất, tạo bộ tán nón ngược thông thoáng hứng nắng.",
                "pestManagement": "Quét thuốc gốc đồng phòng nấm xì mủ Phytophthora; tỉa cành thông thoáng ngừa bọ xít muỗi chích đọt non.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "03/03/2026 09:15:00"
            },
            {
                "id": 6,
                "productId": 6,
                "plantName": "Cây Giống Dưa Lưới Ruột Cam Hoàng Kim F1",
                "scientificName": "Cucumis melo var. reticulatus",
                "category": "giong-day-leo",
                "growingPeriod": "65 - 72 ngày từ lúc xuống bầu đến khi thu hoạch quả",
                "soilType": "Giá thể xơ dừa vi sinh trộn trùn quế tỉ lệ 7:3, pH 6.0 - 6.8",
                "climate": "Nắng nhiều, nhiệt độ 26 - 35°C, độ ẩm không khí thấp 60-70%",
                "watering": "Tưới nhỏ giọt bổ sung dinh dưỡng hữu cơ AB theo từng thời kỳ",
                "guideSummary": "Giống lai Israel ruột cam giòn ngọt lịm, độ brix 14-15%, vân lưới nổi đều đẹp, kháng phấn trắng.",
                "guideDetail": "1. Trồng cây giống vào chậu hoặc luống phủ bạt màng nông nghiệp. 2. Treo dây dẫn ngọn leo thẳng đứng, tỉa bỏ toàn bộ nhánh phụ từ nách lá 1 đến 9. 3. Thụ phấn hoa cái từ nách lá 10 đến 13 vào buổi sáng 7h-9h. 4. Tuyển chọn 1 quả đẹp nhất/dây để nuôi lớn, dùng dây treo cuống quả chịu lực.",
                "pestManagement": "Phun phòng nấm Trichoderma định kỳ vào gốc; đặt bẫy dính màu vàng ngừa bọ phấn trắng và bọ trĩ.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "03/03/2026 11:00:00"
            },
            {
                "id": 7,
                "productId": 7,
                "plantName": "Cây Giống Dâu Tây Giống Nhật Hana Cấy Mô",
                "scientificName": "Fragaria × ananassa cv. Tochiotome",
                "category": "giong-day-leo",
                "growingPeriod": "75 - 80 ngày bắt đầu cho thu hoạch lứa dâu đầu tiên",
                "soilType": "Đất mùn tơi xốp trộn xơ dừa rửa chát, đá perlite và phân trùn quế",
                "climate": "Khí hậu mát mẻ 16 - 25°C, cần ánh sáng tán xạ, tránh nắng trưa gay gắt",
                "watering": "Tưới giữ ẩm gốc mỗi ngày, không tưới đọng nước trên hoa và quả non",
                "guideSummary": "Cây cấy mô sạch virus 100%, quả đỏ mọng hình nón, thơm mùi kẹo ngọt, vị ngọt thanh tự nhiên.",
                "guideDetail": "1. Trồng trên giàn máng treo cách đất 1m hoặc luống phủ rơm để quả không chạm đất. 2. Đặt cây thẳng, giữ cổ rễ ngang mặt giá thể (không chôn lấp ngọn sinh trưởng). 3. Tỉa bỏ ngó con trong giai đoạn nuôi hoa để quả đạt kích thước tối đa. 4. Bón dịch chuối vi sinh định kỳ 7 ngày/lần.",
                "pestManagement": "Dùng thảo mộc tỏi ớt phòng bọ trĩ; rải vôi bột quanh chân giàn máng ngăn ốc sên cắn quả chín.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "04/03/2026 14:00:00"
            },
            {
                "id": 8,
                "productId": 8,
                "plantName": "Cây Giống Mít Ruột Đỏ Indo Lá Bầu Ghép Cành",
                "scientificName": "Artocarpus heterophyllus cv. Red Indo",
                "category": "giong-an-qua",
                "growingPeriod": "18 - 24 tháng bắt đầu cho trái bói, chu kỳ kinh doanh dài",
                "soilType": "Đất thịt pha sét, đất phù sa bãi bồi, thoát nước tốt, tránh ngập úng",
                "climate": "Nhiệt độ 25 - 32°C, thích hợp với mọi miền khí hậu Việt Nam",
                "watering": "Tưới ẩm 2-3 ngày/lần giai đoạn cây con, tưới định kỳ theo tuần khi cây lớn",
                "guideSummary": "Mít ruột đỏ lá bầu Indonesia cho múi dày khô ráo, màu cam đỏ cà rốt, ít mủ, thơm mùi dầu chuối ngọt thanh.",
                "guideDetail": "1. Đào hố 60x60cm, bón lót phân chuồng hoai mục + lân nung chảy. 2. Rạch túi bầu nhẹ nhàng, lấp đất nén chặt xung quanh gốc. 3. Tỉa cành tạo tán cân đối 4 phía, hãm ngọn ở độ cao 2.5-3m để tiện chăm sóc và bao trái. 4. Khi cây ra hoa kết trái, tỉa bỏ quả đèo vẹo, giữ quả mập sát thân chính.",
                "pestManagement": "Bao trái bằng túi lưới chuyên dụng khi quả bằng cổ tay ngăn ruồi vàng đục quả và sâu đục thân triệt để.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "04/03/2026 16:30:00"
            },
            {
                "id": 9,
                "productId": 9,
                "plantName": "Cây Giống Xoài Cát Hòa Lộc Ghép Cành F1",
                "scientificName": "Mangifera indica cv. Cat Hoa Loc",
                "category": "giong-an-qua",
                "growingPeriod": "2 - 2.5 năm bắt đầu cho bói quả đầu tiên",
                "soilType": "Đất phù sa ven sông, đất thịt pha cát thoát nước nhanh",
                "climate": "Khí hậu nhiệt đới nắng nhiều, có mùa khô để phân hóa mầm hoa",
                "watering": "Tưới đủ ẩm cho cây con, xiết nước 1-2 tháng trước mùa xử lý ra hoa",
                "guideSummary": "Đệ nhất danh xoài Nam Bộ, thịt chắc dẻo mịn không xơ, vị ngọt thanh tao, vỏ chín vàng ươm thơm lừng.",
                "guideDetail": "1. Đắp mô đất cao ráo, đặt bầu cây con, lấp đất và cắm cọc giữ thân. 2. Cắt tỉa tạo tán tròn xòe hình mâm xôi để ánh nắng rọi đều toàn tán. 3. Bón thúc đợt 1 sau thu hoạch bằng phân hữu cơ vi sinh; đợt 2 trước trổ hoa bón giàu lân và kali. 4. Bao trái bằng túi chuyên dụng sau đậu quả 35 ngày.",
                "pestManagement": "Phun phòng bệnh thán thư bằng chế phẩm sinh học đồng đỏ lúc nhú hoa và sau các cơn mưa chuyển mùa.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "05/03/2026 10:00:00"
            },
            {
                "id": 10,
                "productId": 10,
                "plantName": "Cây Giống Ớt Chuông Ngọt F1 Đa Sắc",
                "scientificName": "Capsicum annuum var. grossum",
                "category": "cay-giong-rau",
                "growingPeriod": "65 - 75 ngày thu hoạch trái, kéo dài 5-6 tháng liên tục",
                "soilType": "Đất mùn hữu cơ phối trộn xơ dừa, trùn quế và đá perlite",
                "climate": "Nhiệt độ 20 - 28°C, che lưới cắt nắng 30% vào ngày hè oi bức",
                "watering": "Tưới nhỏ giọt 1-2 lần/ngày, giữ ẩm đất ổn định không để khô hạn",
                "guideSummary": "Ớt chuông ngọt Hà Lan F1 cho quả to vuông vức, thịt dày giòn ngọt không hăng cay, sắc đỏ, vàng, cam rực rỡ.",
                "guideDetail": "1. Trồng từ bầu ươm vào chậu lớn hoặc luống đất với khoảng cách 40x45cm. 2. Cắm cọc đỡ từng nhánh vì cành ớt chuông rất giòn, quả nặng dễ gãy. 3. Tỉa bỏ bông hoa ở chạc chữ V đầu tiên để cây tập trung nuôi bộ khung to khỏe. 4. Bón bổ sung canxi và kali hữu cơ định kỳ giúp vỏ quả bóng giòn ngọt.",
                "pestManagement": "Treo bẫy dính màu vàng ngừa bọ trĩ; phun nước vòi sương mặt dưới lá để làm trôi nhện đỏ sinh học.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "05/03/2026 11:30:00"
            },
            {
                "id": 11,
                "productId": 11,
                "plantName": "Cây Giống Bắp Ngọt F1 Tinh Khôi Siêu Ngọt",
                "scientificName": "Zea mays var. saccharata",
                "category": "cay-giong-rau",
                "growingPeriod": "65 - 70 ngày từ lúc xuống bầu cây con đến khi thu hoạch bắp tươi",
                "soilType": "Đất thịt pha cát, đất phù sa bãi bồi tơi xốp, giữ ẩm tốt",
                "climate": "Nhiệt độ 22 - 32°C, cần nhiều ánh sáng mặt trời đầy đủ cả ngày",
                "watering": "Tưới rãnh hoặc tưới phun mưa giữ ẩm đất, không để thiếu nước giai đoạn trổ cờ phun râu",
                "guideSummary": "Ngô ngọt lai F1 ươm bầu sẵn cây con mập mạp, tỷ lệ sống 100%, bắp to đều hạt đóng kín chóp, ngọt tan giòn béo.",
                "guideDetail": "1. Lên luống rộng 1.2m, trồng hàng đôi với khoảng cách cây 25cm, hàng 65cm. 2. Tháo nhẹ bầu đất trồng cây thẳng đứng, lấp đất ngang cổ rễ. 3. Bón thúc đợt 1 khi cây 4-5 lá thật, vun cao gốc chống đổ ngã. 4. Bón thúc đợt 2 lúc cây xoắn nõn chuẩn bị trổ cờ. Giữ lại 1 bắp to nhất trên mỗi thân cây.",
                "pestManagement": "Thả ong mắt đỏ ký sinh trứng sâu đục thân; ngắt bỏ râu bắp héo sau thụ phấn để tránh sâu đục bắp sinh học.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "05/03/2026 14:00:00"
            },
            {
                "id": 12,
                "productId": 12,
                "plantName": "Cây Giống Hoa Hồng Cổ Sa Pa Chiết Cành",
                "scientificName": "Rosa damascena var. Sa Pa",
                "category": "giong-hoa-canh",
                "growingPeriod": "Ra hoa liên tục lứa mới sau mỗi 35-45 ngày, bền cây 15-20 năm",
                "soilType": "Đất thịt pha sét nhẹ trộn trùn quế, vỏ trấu hun và xơ dừa vi sinh, pH 6.0 - 6.5",
                "climate": "Ưa nắng sáng từ 5-6 tiếng/ngày, thông gió tốt, chịu rét và chịu nhiệt đều tốt",
                "watering": "Tưới đẫm vào gốc mỗi buổi sáng, tránh tưới ướt cánh hoa và lá lúc trời tối",
                "guideSummary": "Hồng cổ thuần chủng Sa Pa hoa form hoa trà xếp cánh kép 40-50 lớp, hương thơm tự nhiên nồng nàn, hoa nở quanh năm.",
                "guideDetail": "1. Sang cây từ bầu ươm vào chậu lớn đáy có lót xỉ than hoặc đất nung thoát nước. 2. Cắt tỉa toàn bộ hoa tàn sâu xuống 2-3 nách lá sau mỗi lứa hoa để kích thích chồi lộc mới bật mầm hoa. 3. Bón phân hữu cơ đậu tương ngâm hoặc trùn quế định kỳ 15 ngày/lần. 4. Đặt nơi thoáng gió, nhận trọn vẹn nắng sáng.",
                "pestManagement": "Phun phòng dung dịch baking soda loãng ngừa đốm đen phấn trắng; phun tinh dầu neem oil sinh học phòng bọ trĩ.",
                "updatedBy": "Kỹ sư Nông học Trần Minh",
                "updatedAt": "05/03/2026 16:00:00"
            }
        ]

        # ================= SEED DATA: ĐÁNH GIÁ & PHẢN HỒI =================
        self.reviews: List[Dict] = [
            {
                "id": 1,
                "productId": 1,
                "productName": "Cây Giống Sầu Riêng Ri6 Đầu Dòng Chuẩn F1",
                "customerId": 2,
                "customerName": "Nguyễn Thị Mai",
                "rating": 5,
                "comment": "Cây giống sầu riêng Ri6 gốc ghép to khỏe, bầu đất chắc nịch và rễ cám phát triển rất tốt. Vườn ươm đóng gói thùng gỗ rất kỹ càng!",
                "createdAt": "02/03/2026 11:20:00",
                "reply": "Cảm ơn chị Mai đã tin tưởng chọn cây giống của Hoa Nông Seedlings ạ! Kỹ sư của trung tâm sẽ hỗ trợ kỹ thuật định kỳ cho vườn nhà mình.",
                "repliedBy": "Lê Văn Bán Hàng",
                "repliedAt": "02/03/2026 13:40:00"
            },
            {
                "id": 2,
                "productId": 2,
                "productName": "Cây Giống Cải Kale Khủng Hữu Cơ (Dinosaur Kale)",
                "customerId": 2,
                "customerName": "Nguyễn Thị Mai",
                "rating": 5,
                "comment": "Cây giống cải kale đóng bầu rất chắc chắn, cây tươi rói, trồng xuống đất 2 ngày đã bén rễ ra đọt non mơn mởn, tỷ lệ sống 100%!",
                "createdAt": "05/03/2026 16:10:00",
                "reply": "Dạ cảm ơn chị nhiều! Chúc chị thu hoạch được những lứa rau cải xoăn xanh tốt ạ.",
                "repliedBy": "Lê Văn Bán Hàng",
                "repliedAt": "05/03/2026 17:00:00"
            }
        ]

        # ================= SEED DATA: TỒN KHO & THẺ GIẢM GIÁ =================
        self.inventory: Dict[int, int] = {
            1: 150,  # Cây giống Sầu riêng Ri6
            2: 300,  # Cây giống kale
            3: 200,  # Cây giống cà chua bi
            4: 85,   # Cây giống bưởi da xanh
            5: 90,   # Cây giống bơ 034
            6: 120,  # Cây giống dưa lưới
            7: 150,  # Cây giống dâu tây cấy mô
            8: 60,   # Cây giống mít ruột đỏ
            9: 75,   # Cây giống xoài Cát Hòa Lộc
            10: 180, # Cây giống ớt chuông
            11: 250, # Cây giống bắp ngọt
            12: 80   # Cây giống hồng cổ Sa Pa
        }

        self.coupons: Dict[str, Dict] = {
            "HOANONG10": {
                "code": "HOANONG10",
                "discountPercent": 10,
                "maxDiscount": 100000,
                "minOrderValue": 0,
                "isActive": True,
                "description": "Giảm 10% cho toàn bộ đơn hàng cây giống chuẩn F1"
            },
            "FREESHIP": {
                "code": "FREESHIP",
                "discountPercent": 100,
                "maxDiscount": 30000,
                "minOrderValue": 0,
                "isActive": True,
                "description": "Miễn phí vận chuyển bảo đảm 30.000đ"
            },
            "HOANONG50K": {
                "code": "HOANONG50K",
                "discountPercent": 20,
                "maxDiscount": 50000,
                "minOrderValue": 200000,
                "isActive": True,
                "description": "Tặng voucher 50k cho thành viên đăng ký mới"
            }
        }

        # Seed sẵn 2 đơn hàng mẫu để kiểm tra tính năng báo cáo doanh thu & lịch sử mua hàng
        self.orders["HN-88231"] = {
            "orderId": "HN-88231",
            "customerId": 2,
            "customerName": "Nguyễn Thị Mai",
            "customerPhone": "0909333444",
            "customerAddress": "123 Nguyễn Thị Minh Khai, Q.1, TP.HCM",
            "deliveryNote": "Giao giờ hành chính, bọc kỹ bầu cây giống",
            "paymentMethod": "COD",
            "subtotal": 310000,
            "discount": 31000,
            "shippingFee": 0,
            "finalTotal": 279000,
            "status": "Giao thành công",
            "createdAt": "01/03/2026 10:15:00",
            "items": [
                {"id": 1, "name": "Cây Giống Sầu Riêng Ri6 Đầu Dòng Chuẩn F1", "price": 120000, "unit": "Bầu ươm ghép cao 60-80cm", "qty": 2, "image": ""},
                {"id": 2, "name": "Cây Giống Cải Kale Khủng Hữu Cơ (Dinosaur Kale)", "price": 35000, "unit": "Khay 20 cây giống ươm bầu", "qty": 2, "image": ""}
            ]
        }
        self.orders["HN-88232"] = {
            "orderId": "HN-88232",
            "customerId": 2,
            "customerName": "Nguyễn Thị Mai",
            "customerPhone": "0909333444",
            "customerAddress": "123 Nguyễn Thị Minh Khai, Q.1, TP.HCM",
            "deliveryNote": "Gọi trước khi giao",
            "paymentMethod": "BANK_QR",
            "subtotal": 240000,
            "discount": 0,
            "shippingFee": 30000,
            "finalTotal": 270000,
            "status": "Đang vận chuyển",
            "createdAt": "05/03/2026 14:00:00",
            "items": [
                {"id": 4, "name": "Cây Giống Bưởi Da Xanh Chiết Cành F1", "price": 85000, "unit": "Bầu ươm rễ nhiều", "qty": 2, "image": ""},
                {"id": 12, "name": "Cây Giống Hoa Hồng Cổ Sa Pa Chiết Cành", "price": 70000, "unit": "Bầu cây cao 50cm có nụ hoa", "qty": 1, "image": ""}
            ]
        }
        self.orders["HN-88233"] = {
            "orderId": "HN-88233",
            "customerId": 2,
            "customerName": "Nguyễn Thị Mai",
            "customerPhone": "0909333444",
            "customerAddress": "123 Nguyễn Thị Minh Khai, Q.1, TP.HCM",
            "deliveryNote": "Đã hủy do đặt nhầm số lượng",
            "paymentMethod": "COD",
            "subtotal": 130000,
            "discount": 0,
            "shippingFee": 30000,
            "finalTotal": 160000,
            "status": "Đã hủy",
            "createdAt": "06/03/2026 09:30:00",
            "items": [
                {"id": 5, "name": "Cây Giống Bơ Sáp 034 Ghép Cành Siêu Trái", "price": 75000, "unit": "Bầu đất ươm sẵn cao 50-70cm", "qty": 1, "image": ""},
                {"id": 6, "name": "Cây Giống Dưa Lưới Ruột Cam Hoàng Kim F1", "price": 55000, "unit": "Bầu ươm cây giống chuẩn xuất vườn", "qty": 1, "image": ""}
            ]
        }


    def get_all_products(self, category: Optional[str] = None, search: Optional[str] = None, sort_by: Optional[str] = None) -> List[Dict]:
        items = self.products
        if category and category != 'all':
            items = [p for p in items if p["category"] == category]
        
        if search:
            s = search.lower()
            items = [p for p in items if s in p["name"].lower() or s in p["description"].lower() or s in p["categoryLabel"].lower()]
        
        if sort_by == 'price-asc':
            items = sorted(items, key=lambda x: x["price"])
        elif sort_by == 'price-desc':
            items = sorted(items, key=lambda x: x["price"], reverse=True)
        elif sort_by == 'name':
            items = sorted(items, key=lambda x: x["name"])
            
        return items

    def get_product_by_id(self, product_id: int) -> Optional[Dict]:
        for p in self.products:
            if p["id"] == product_id:
                return p
        return None

    def get_flash_sale_products(self) -> List[Dict]:
        return [p for p in self.products if p.get("isFlashSale", False)]

    def create_order(self, order_data: OrderCreate) -> OrderResponse:
        order_num = random.randint(10000, 99999)
        order_id = f"HN-{order_num}"
        
        subtotal = sum(item.price * item.qty for item in order_data.items)
        
        discount = 0
        if order_data.couponCode in ["HOANONG10", "NGOCQUI10"]:
            discount = int(subtotal * 0.1)
        elif order_data.couponCode == "FREESHIP":
            discount = 30000

        shipping_fee = 0 if subtotal >= 300000 or order_data.couponCode == "FREESHIP" else 30000
        final_total = max(0, subtotal - discount + shipping_fee)

        new_order = OrderResponse(
            orderId=order_id,
            customerName=order_data.customerName,
            customerPhone=order_data.customerPhone,
            customerAddress=order_data.customerAddress,
            deliveryNote=order_data.deliveryNote,
            paymentMethod=order_data.paymentMethod,
            subtotal=subtotal,
            discount=discount,
            shippingFee=shipping_fee,
            finalTotal=final_total,
            status="Đang thu hoạch tươi & chuẩn bị giao",
            createdAt=datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
            items=order_data.items
        )

        self.orders[order_id] = new_order.model_dump()
        return new_order

    def get_order(self, order_id: str) -> Optional[Dict]:
        return self.orders.get(order_id)

    def add_contact(self, contact: Dict):
        contact["created_at"] = datetime.now().isoformat()
        self.contacts.append(contact)

    def add_subscriber(self, email: str) -> bool:
        if email not in self.subscribers:
            self.subscribers.append(email)
            return True
        return False

    def authenticate_user(self, username: str, password: str) -> Optional[Dict]:
        """Xác thực đăng nhập tài khoản người dùng"""
        for user in self.users:
            if user["username"].lower() == username.lower() and user["password"] == password:
                return user
        return None


db = Database()
